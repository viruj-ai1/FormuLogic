import React, { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import type { DoeFactor, DoeResponse } from '../api/client';
import { SHOW_WARNINGS } from '../config/featureFlags';
import { NumericInput } from './ui/NumericInput';

export interface FittedResponseModel {
  response_code: string;
  coefficients: Array<{ term: string; estimate: number }>;
  rmse: number;
}

export function evaluatePolynomial(
  coefficients: Array<{ term: string; estimate: number }>,
  coded: Record<string, number>
): number {
  let y = 0;
  for (const c of coefficients) {
    const term = c.term.trim();
    if (term === 'Intercept') {
      y += c.estimate;
    } else if (term.includes('^2')) {
      const code = term.replace('^2', '').trim();
      const x = coded[code] ?? 0;
      y += c.estimate * x * x;
    } else if (term.includes('*')) {
      const parts = term.split('*').map((p) => p.trim());
      const prod = parts.reduce((acc, code) => acc * (coded[code] ?? 0), 1);
      y += c.estimate * prod;
    } else {
      const x = coded[term] ?? 0;
      y += c.estimate * x;
    }
  }
  return y;
}

function computeIndividualDesirability(resp: DoeResponse, val: number): number {
  const goal = (resp.goal || 'Maximize').toLowerCase();
  const lo = resp.lower_spec ?? val - 10;
  const hi = resp.upper_spec ?? val + 10;
  const span = Math.max(1e-6, hi - lo);

  if (goal.includes('min')) {
    if (resp.upper_spec != null && val > resp.upper_spec) return 0;
    if (resp.lower_spec != null && val <= resp.lower_spec) return 1;
    return Math.max(0, Math.min(1, (hi - val) / span));
  }
  if (goal.includes('target') && resp.target_value != null) {
    const t = resp.target_value;
    if (val <= lo || val >= hi) return 0;
    if (val <= t) return Math.max(0, Math.min(1, (val - lo) / Math.max(1e-6, t - lo)));
    return Math.max(0, Math.min(1, (hi - val) / Math.max(1e-6, hi - t)));
  }
  // Maximize
  if (resp.lower_spec != null && val < resp.lower_spec) return 0;
  if (resp.upper_spec != null && val >= resp.upper_spec) return 1;
  return Math.max(0, Math.min(1, (val - lo) / span));
}

function getSpecStatus(
  resp: DoeResponse,
  val: number
): 'In Specification' | 'Below Specification' | 'Above Specification' {
  if (!SHOW_WARNINGS) return 'In Specification';
  if (resp.lower_spec != null && val < resp.lower_spec) return 'Below Specification';
  if (resp.upper_spec != null && val > resp.upper_spec) return 'Above Specification';
  return 'In Specification';
}

function codedToActual(f: DoeFactor, codedVal: number): number {
  if (f.low_level == null || f.high_level == null) return codedVal;
  const mid = (f.low_level + f.high_level) / 2;
  const half = (f.high_level - f.low_level) / 2;
  return mid + codedVal * half;
}

function actualToCoded(f: DoeFactor, actualVal: number): number {
  if (f.low_level == null || f.high_level == null) return actualVal;
  const mid = (f.low_level + f.high_level) / 2;
  const half = (f.high_level - f.low_level) / 2;
  if (half <= 0) return 0;
  return Math.max(-1, Math.min(1, (actualVal - mid) / half));
}

interface PredictionProfilerGridProps {
  factors: DoeFactor[];
  responses: DoeResponse[];
  models: FittedResponseModel[];
  coded: Record<string, number>;
  backendPredictions: Record<string, number>;
  onChangeCoded: (next: Record<string, number>) => void;
  onSetOptimalConditions: () => Promise<void>;
  snapping?: boolean;
}

export const PredictionProfilerGrid: React.FC<PredictionProfilerGridProps> = ({
  factors,
  responses,
  models,
  coded,
  backendPredictions,
  onChangeCoded,
  onSetOptimalConditions,
  snapping = false,
}) => {
  const [draggingFactor, setDraggingFactor] = useState<string | null>(null);

  const modelMap = useMemo(() => {
    const m = new Map<string, FittedResponseModel>();
    models.forEach((mod) => {
      if (!m.has(mod.response_code)) m.set(mod.response_code, mod);
    });
    return m;
  }, [models]);

  const activeResponses = useMemo(() => {
    if (responses.length > 0) return responses;
    return models.map((m, idx) => ({
      id: idx + 1,
      study_id: 0,
      name: m.response_code,
      code: m.response_code,
      unit: '',
      analytical_method: '',
      lower_spec: null,
      upper_spec: null,
      target_value: null,
      goal: 'Maximize',
      weight: 5,
      cqa_id: null,
      measurement_type: 'Continuous',
      goal_justification: '',
      created_at: '',
    }));
  }, [responses, models]);

  const currentPredictions = useMemo(() => {
    const out: Record<string, { val: number; ci: number }> = {};
    activeResponses.forEach((resp) => {
      const mod = modelMap.get(resp.code);
      const ci = mod ? 1.96 * (mod.rmse || 0) : 0;
      if (backendPredictions[resp.code] !== undefined) {
        out[resp.code] = { val: backendPredictions[resp.code], ci };
      } else if (mod) {
        out[resp.code] = {
          val: evaluatePolynomial(mod.coefficients, coded),
          ci,
        };
      }
    });
    return out;
  }, [activeResponses, modelMap, coded, backendPredictions]);

  const overallDesirability = useMemo(() => {
    const entries = activeResponses
      .filter((r) => currentPredictions[r.code] !== undefined)
      .map((r) => ({
        d: computeIndividualDesirability(r, currentPredictions[r.code].val),
        w: Math.max(1, r.weight || 1),
      }));
    if (entries.length === 0) return null;
    const totalW = entries.reduce((acc, e) => acc + e.w, 0);
    const prod = entries.reduce((acc, e) => acc * Math.pow(Math.max(1e-4, e.d), e.w), 1);
    return Math.pow(prod, 1 / totalW);
  }, [activeResponses, currentPredictions]);

  const updateFactorFromSvg = (
    e: React.MouseEvent<SVGSVGElement>,
    factorCode: string
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const nextVal = Number((-1 + rel * 2).toFixed(2));
    onChangeCoded({ ...coded, [factorCode]: nextVal });
  };

  if (factors.length === 0) {
    return (
      <div className="text-xs text-[var(--text-secondary)]">
        Add factors in Step 9 to use the Prediction Profiler.
      </div>
    );
  }

  const tooltipText =
    overallDesirability !== null
      ? `Sets all process parameters to the predicted optimum from the response-surface model. Predicted overall desirability: ${overallDesirability.toFixed(2)}`
      : 'Sets all process parameters to the predicted optimum from the response-surface model.';

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
      {/* Merged Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--surface-canvas)] border-b border-[var(--border)]">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Process Parameters &amp; Predicted Responses
        </h3>
        <button
          type="button"
          onClick={onSetOptimalConditions}
          disabled={snapping}
          title={tooltipText}
          className="btn-press min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer shadow-sm shadow-[var(--shadow-xs)] disabled:opacity-60"
        >
          {snapping ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {snapping ? 'Setting Optimal Conditions…' : 'Set Optimal Conditions'}
        </button>
      </div>

      {/* JMP-style Profiler Matrix with integrated factor controls */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse tabular-nums">
          <thead>
            <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)]">
              <th className="sticky left-0 z-10 bg-[var(--surface-canvas)] py-3 px-3 text-left align-top text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] min-w-[170px]">
                CQA Response
              </th>
              {factors.map((f) => {
                const hasBounds = f.low_level != null && f.high_level != null;
                const minVal = hasBounds ? (f.low_level as number) : -1;
                const maxVal = hasBounds ? (f.high_level as number) : 1;
                const cVal = coded[f.code] ?? 0;
                const actualVal = codedToActual(f, cVal);
                const stepVal = hasBounds
                  ? Number(((maxVal - minVal) / 100).toPrecision(3)) || 0.01
                  : 0.05;

                return (
                  <th
                    key={f.id}
                    className="py-2.5 px-3 text-left align-top font-normal min-w-[190px] border-l border-[var(--border)]"
                  >
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                        {f.code} · {f.name}
                      </div>
                      <div className="flex items-center gap-1">
                        <NumericInput
                          allowNegative={minVal < 0}
                          min={minVal}
                          max={maxVal}
                          aria-label={`${f.name} value`}
                          value={Number(actualVal.toFixed(2))}
                          onChange={(valStr) => {
                            const raw = Number(valStr);
                            if (valStr === '' || valStr === '.' || valStr === '-' || !Number.isFinite(raw)) return;
                            const nextCoded = hasBounds
                              ? actualToCoded(f, raw)
                              : Math.max(-1, Math.min(1, raw));
                            onChangeCoded({ ...coded, [f.code]: Number(nextCoded.toFixed(4)) });
                          }}
                          className="w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2 py-1 text-right font-mono text-xs font-semibold text-[var(--color-primary)] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                        />
                        {f.unit && (
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            {f.unit}
                          </span>
                        )}
                      </div>
                      {(f.factor_type === 'Categorical' || f.factor_type === 'Discrete') &&
                      Array.isArray(f.levels_json) &&
                      f.levels_json.length > 0 ? (
                        <select
                          aria-label={`${f.name} categorical selector`}
                          value={(() => {
                            const m = f.levels_json.length;
                            if (m === 1) return f.levels_json[0];
                            const cur = coded[f.code] ?? 0;
                            let bestIdx = 0;
                            let bestDist = Infinity;
                            for (let i = 0; i < m; i++) {
                              const target = -1 + (2 * i) / (m - 1);
                              const d = Math.abs(cur - target);
                              if (d < bestDist) {
                                bestDist = d;
                                bestIdx = i;
                              }
                            }
                            return f.levels_json[bestIdx];
                          })()}
                          onChange={(e) => {
                            const m = f.levels_json.length;
                            const idx = f.levels_json.indexOf(e.target.value);
                            const nextCoded = m <= 1 ? 0 : -1 + (2 * Math.max(0, idx)) / (m - 1);
                            onChangeCoded({ ...coded, [f.code]: Number(nextCoded.toFixed(4)) });
                          }}
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2 py-1.5 text-xs font-semibold text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] cursor-pointer"
                        >
                          {f.levels_json.map((lvl: string) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="range"
                          min={minVal}
                          max={maxVal}
                          step={stepVal}
                          aria-label={`${f.name} actual range slider`}
                          value={actualVal}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const nextCoded = hasBounds
                              ? actualToCoded(f, raw)
                              : Math.max(-1, Math.min(1, raw));
                            onChangeCoded({ ...coded, [f.code]: Number(nextCoded.toFixed(4)) });
                          }}
                          className="w-full min-h-[28px] sm:min-h-0 accent-[var(--color-primary)] cursor-pointer"
                        />
                      )}
                      <div className="flex items-center justify-between text-[10px] font-medium text-[var(--text-secondary)] tabular-nums">
                        <span>
                          Min: {minVal}
                          {f.unit ? ` ${f.unit}` : ''}
                        </span>
                        <span>
                          Max: {maxVal}
                          {f.unit ? ` ${f.unit}` : ''}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                        Coded: {cVal.toFixed(2)}
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border)]/80">
            {activeResponses.map((resp) => {
              const mod = modelMap.get(resp.code);
              const pred = currentPredictions[resp.code];
              const specStatus = pred ? getSpecStatus(resp, pred.val) : 'In Specification';
              const passing = specStatus === 'In Specification';

              return (
                <tr key={resp.code} className="bg-[var(--surface-card)]">
                  {/* Response Readout + Pass/Fail Badge */}
                  <td className="sticky left-0 z-10 bg-[var(--surface-card)] p-3 align-middle">
                    <div className="font-semibold text-[var(--text-primary)]">
                      {resp.code} · {resp.name}
                    </div>
                    {pred ? (
                      <div className="mt-1 space-y-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-base font-bold text-[var(--color-primary)]">
                            {pred.val.toFixed(2)}
                          </span>
                          {resp.unit && (
                            <span className="text-[11px] text-[var(--text-secondary)]">{resp.unit}</span>
                          )}
                          {pred.ci > 0 && (
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              ±{pred.ci.toFixed(2)} (95% CI)
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            passing
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : 'bg-rose-50 text-rose-700 border-rose-200/80'
                          }`}
                        >
                          {passing ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> In Specification
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" /> {specStatus}
                            </>
                          )}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                        Fit model in Step 20–26
                      </div>
                    )}
                  </td>

                  {/* Mini Response Curves per Factor */}
                  {factors.map((f) => {
                    const xCur = coded[f.code] ?? 0;
                    const w = 150;
                    const h = 76;
                    const pad = 8;

                    if (!mod) {
                      return (
                        <td
                          key={f.id}
                          className="p-2 text-center text-[11px] text-[var(--text-secondary)] border-l border-[var(--border)]"
                        >
                          —
                        </td>
                      );
                    }

                    const xs = Array.from({ length: 21 }, (_, idx) => -1 + idx * 0.1);
                    const ys = xs.map((xv) =>
                      evaluatePolynomial(mod.coefficients, { ...coded, [f.code]: xv })
                    );
                    const ci = 1.96 * (mod.rmse || 0);
                    const minY = Math.min(...ys.map((y) => y - ci));
                    const maxY = Math.max(...ys.map((y) => y + ci));
                    const ySpan = maxY - minY || 1;

                    const sx = (xv: number) => pad + ((xv + 1) / 2) * (w - 2 * pad);
                    const sy = (yv: number) => h - pad - ((yv - minY) / ySpan) * (h - 2 * pad);

                    const linePath = xs
                      .map((xv, i) => `${i === 0 ? 'M' : 'L'}${sx(xv).toFixed(1)},${sy(ys[i]).toFixed(1)}`)
                      .join(' ');

                    const bandPath =
                      ci > 0
                        ? [
                            ...xs.map((xv, i) => `${i === 0 ? 'M' : 'L'}${sx(xv).toFixed(1)},${sy(ys[i] + ci).toFixed(1)}`),
                            ...[...xs]
                              .reverse()
                              .map((xv, i) => `L${sx(xv).toFixed(1)},${sy(ys[xs.length - 1 - i] - ci).toFixed(1)}`),
                            'Z',
                          ].join(' ')
                        : '';

                    const curY = evaluatePolynomial(mod.coefficients, coded);

                    return (
                      <td key={f.id} className="p-2 border-l border-[var(--border)] align-middle">
                        <svg
                          viewBox={`0 0 ${w} ${h}`}
                          className="w-full h-20 cursor-ew-resize select-none"
                          onMouseDown={(e) => {
                            setDraggingFactor(f.code);
                            updateFactorFromSvg(e, f.code);
                          }}
                          onMouseMove={(e) => {
                            if (draggingFactor === f.code && e.buttons === 1) {
                              updateFactorFromSvg(e, f.code);
                            }
                          }}
                          onMouseUp={() => setDraggingFactor(null)}
                          onMouseLeave={() => {
                            if (draggingFactor === f.code) setDraggingFactor(null);
                          }}
                        >
                          {/* Subtle Slate Gridline */}
                          <line
                            x1={pad}
                            y1={h / 2}
                            x2={w - pad}
                            y2={h / 2}
                            stroke="#DBE3EF"
                            strokeWidth="1"
                          />
                          {/* 95% Confidence Band */}
                          {bandPath && (
                            <path d={bandPath} fill="#1D4ED8" fillOpacity="0.14" />
                          )}
                          {/* Prediction Curve */}
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#1D4ED8"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          {/* Draggable Vertical Crosshair */}
                          <line
                            x1={sx(xCur)}
                            y1={pad}
                            x2={sx(xCur)}
                            y2={h - pad}
                            stroke="#000000"
                            strokeOpacity="0.65"
                            strokeWidth="1.25"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx={sx(xCur)}
                            cy={sy(curY)}
                            r="3.5"
                            fill="#1D4ED8"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          />
                        </svg>
                      </td>
                    );
                  })}
                </tr>
              );
            })}

          </tbody>
        </table>
      </div>
    </div>
  );
};
