import React, { useMemo, useState } from 'react';
import { CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import type { DoeFactor, DoeResponse } from '../api/client';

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

function isResponsePassing(resp: DoeResponse, val: number): boolean {
  if (resp.lower_spec != null && val < resp.lower_spec) return false;
  if (resp.upper_spec != null && val > resp.upper_spec) return false;
  return true;
}

interface PredictionProfilerGridProps {
  factors: DoeFactor[];
  responses: DoeResponse[];
  models: FittedResponseModel[];
  coded: Record<string, number>;
  backendPredictions: Record<string, number>;
  onChangeCoded: (next: Record<string, number>) => void;
  onSnapToSweetSpot: () => Promise<void>;
  snapping?: boolean;
}

export const PredictionProfilerGrid: React.FC<PredictionProfilerGridProps> = ({
  factors,
  responses,
  models,
  coded,
  backendPredictions,
  onChangeCoded,
  onSnapToSweetSpot,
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
      if (mod) {
        out[resp.code] = {
          val: evaluatePolynomial(mod.coefficients, coded),
          ci: 1.96 * (mod.rmse || 0),
        };
      } else if (backendPredictions[resp.code] !== undefined) {
        out[resp.code] = { val: backendPredictions[resp.code], ci: 0 };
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
      <div className="text-xs text-slate-500">
        Add factors in Step 9 to use the Prediction Profiler.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Profiler Header: Desirability Meter + Snap to Sweet Spot */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50/80 border border-slate-200/80 p-3.5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Overall Desirability (D)
            </div>
            <div className="flex items-center gap-2.5 mt-0.5 tabular-nums">
              <span className="text-xl font-bold text-indigo-700">
                {overallDesirability !== null ? overallDesirability.toFixed(2) : '—'}
              </span>
              <div className="w-28 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-150"
                  style={{
                    width: `${overallDesirability !== null ? Math.round(overallDesirability * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSnapToSweetSpot}
          disabled={snapping}
          className="btn-press min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-semibold cursor-pointer shadow-sm shadow-indigo-500/20 disabled:opacity-60"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {snapping ? 'Snapping…' : 'Snap to Sweet Spot'}
        </button>
      </div>

      {/* JMP-style Profiler Matrix */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white">
        <table className="w-full text-xs border-collapse tabular-nums">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200">
              <th className="py-2.5 px-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 min-w-[160px]">
                CQA Response
              </th>
              {factors.map((f) => (
                <th
                  key={f.id}
                  className="py-2.5 px-3 text-center text-[11px] font-semibold text-slate-700 min-w-[160px] border-l border-slate-200/70"
                >
                  <div>
                    {f.code} · {f.name}
                  </div>
                  <div className="text-[10px] font-mono text-indigo-700 mt-0.5">
                    {(coded[f.code] ?? 0).toFixed(2)}
                    {f.low_level != null && f.high_level != null && (
                      <span className="text-slate-500 font-normal ml-1">
                        (
                        {(
                          (f.low_level + f.high_level) / 2 +
                          (coded[f.code] ?? 0) * ((f.high_level - f.low_level) / 2)
                        ).toFixed(1)}
                        {f.unit ? ` ${f.unit}` : ''})
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80">
            {activeResponses.map((resp) => {
              const mod = modelMap.get(resp.code);
              const pred = currentPredictions[resp.code];
              const passing = pred ? isResponsePassing(resp, pred.val) : true;

              return (
                <tr key={resp.code} className="bg-white">
                  {/* Response Readout + Pass/Fail Badge */}
                  <td className="p-3 align-middle">
                    <div className="font-semibold text-slate-900">
                      {resp.code} · {resp.name}
                    </div>
                    {pred ? (
                      <div className="mt-1 space-y-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-base font-bold text-indigo-700">
                            {pred.val.toFixed(2)}
                          </span>
                          {resp.unit && (
                            <span className="text-[11px] text-slate-500">{resp.unit}</span>
                          )}
                          {pred.ci > 0 && (
                            <span className="text-[10px] text-slate-400">
                              ±{pred.ci.toFixed(2)}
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
                              <CheckCircle2 className="w-3 h-3" /> In Spec
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" /> Out of Spec
                            </>
                          )}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 mt-1">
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
                          className="p-2 text-center text-[11px] text-slate-300 border-l border-slate-200/70"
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
                      <td key={f.id} className="p-2 border-l border-slate-200/70 align-middle">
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
                            stroke="#e2e8f0"
                            strokeWidth="1"
                          />
                          {/* 95% Confidence Band */}
                          {bandPath && (
                            <path d={bandPath} fill="#6366f1" fillOpacity="0.14" />
                          )}
                          {/* Prediction Curve */}
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#4f46e5"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          {/* Draggable Vertical Crosshair */}
                          <line
                            x1={sx(xCur)}
                            y1={pad}
                            x2={sx(xCur)}
                            y2={h - pad}
                            stroke="#0f172a"
                            strokeOpacity="0.65"
                            strokeWidth="1.25"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx={sx(xCur)}
                            cy={sy(curY)}
                            r="3.5"
                            fill="#4f46e5"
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

            {/* Bottom Factor Sliders Row */}
            <tr className="bg-slate-50/70">
              <td className="p-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Factor Sliders
              </td>
              {factors.map((f) => (
                <td key={f.id} className="p-3 border-l border-slate-200/70">
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    aria-label={`${f.code} ${f.name} slider`}
                    value={coded[f.code] ?? 0}
                    onChange={(e) =>
                      onChangeCoded({ ...coded, [f.code]: Number(e.target.value) })
                    }
                    className="w-full min-h-[36px] sm:min-h-0 accent-indigo-600 cursor-pointer"
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
