import React, { useMemo, useState } from 'react';
import type { DoeFactor, DoeRun } from '../api/client';

function approxTCrit05(df: number): number {
  const d = Math.max(1, df);
  if (d === 1) return 12.706;
  if (d === 2) return 4.303;
  if (d === 3) return 3.182;
  if (d === 4) return 2.776;
  if (d === 5) return 2.571;
  return Number((1.96 + 2.37 / d + 2.82 / (d * d)).toFixed(2));
}

export interface CoefficientItem {
  term: string;
  estimate: number;
  std_error: number;
  t_value: number;
  p_value: number;
}

export const ParetoEffectsChart: React.FC<{
  coefficients: CoefficientItem[];
  dfResidual?: number;
}> = ({ coefficients, dfResidual = 6 }) => {
  const [hoveredTerm, setHoveredTerm] = useState<CoefficientItem | null>(null);

  const items = useMemo(() => {
    return coefficients
      .filter((c) => c.term !== 'Intercept')
      .sort((a, b) => Math.abs(b.t_value) - Math.abs(a.t_value));
  }, [coefficients]);

  if (items.length === 0) return null;

  const tCrit = approxTCrit05(dfResidual);
  const maxT = Math.max(tCrit * 1.15, ...items.map((c) => Math.abs(c.t_value)), 1);
  const critPct = Math.min(96, (tCrit / maxT) * 100);

  return (
    <div className="card-surface p-5 relative">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Pareto Chart of Standardized Effects (|t-value|)
          </h4>
          <p className="text-xs text-slate-500">
            Sorted by impact magnitude · Dashed line marks statistical significance (p = 0.05)
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Positive Effect
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
            Negative Effect
          </span>
        </div>
      </div>

      <div className="relative space-y-2.5">
        {items.map((c) => {
          const absT = Math.abs(c.t_value);
          const widthPct = Math.max(2, (absT / maxT) * 100);
          const isPositive = c.estimate >= 0;
          const isSignificant = c.p_value < 0.05;

          return (
            <div
              key={c.term}
              onMouseEnter={() => setHoveredTerm(c)}
              onMouseLeave={() => setHoveredTerm(null)}
              className="grid grid-cols-12 items-center gap-3 group cursor-default"
            >
              <div className="col-span-3 sm:col-span-2 text-xs font-medium text-slate-700 truncate text-right">
                {c.term}
              </div>
              <div className="col-span-9 sm:col-span-10 relative h-7 bg-slate-50 rounded-md border border-slate-200/70 flex items-center overflow-hidden">
                {/* Slate gridlines */}
                <div className="absolute inset-0 flex justify-between pointer-events-none px-[25%]">
                  <span className="w-px h-full bg-slate-200/60" />
                  <span className="w-px h-full bg-slate-200/60" />
                </div>

                {/* Significance threshold dashed line */}
                <div
                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-indigo-500/80 z-10 pointer-events-none"
                  style={{ left: `${critPct}%` }}
                />

                {/* Horizontal Bar */}
                <div
                  className={`h-4.5 rounded-r-md transition-all duration-200 ml-0.5 ${
                    isPositive
                      ? isSignificant
                        ? 'bg-emerald-500 group-hover:bg-emerald-600'
                        : 'bg-emerald-300/80 group-hover:bg-emerald-400'
                      : isSignificant
                        ? 'bg-rose-500 group-hover:bg-rose-600'
                        : 'bg-rose-300/80 group-hover:bg-rose-400'
                  }`}
                  style={{ width: `${widthPct}%` }}
                />

                <span className="ml-2 text-[11px] font-mono tabular-nums text-slate-600 font-medium z-10">
                  {absT.toFixed(2)}
                </span>
              </div>
            </div>
          );
        })}

        {/* Threshold caption */}
        <div className="grid grid-cols-12 gap-3 pt-1">
          <div className="col-span-3 sm:col-span-2" />
          <div className="col-span-9 sm:col-span-10 relative h-4 text-[11px] text-indigo-700 font-medium tabular-nums">
            <span
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${critPct}%` }}
            >
              p = 0.05 (|t| = {tCrit})
            </span>
          </div>
        </div>
      </div>

      {/* Frosted-Glass Hover Tooltip */}
      {hoveredTerm && (
        <div className="mt-3 backdrop-blur-md bg-white/90 border border-slate-200/90 shadow-lg rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums">
          <div className="font-semibold text-slate-900">Term: {hoveredTerm.term}</div>
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <span>
              Estimate:{' '}
              <strong className={hoveredTerm.estimate >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {hoveredTerm.estimate >= 0 ? '+' : ''}
                {hoveredTerm.estimate}
              </strong>
            </span>
            <span>
              |t|: <strong className="text-slate-900">{Math.abs(hoveredTerm.t_value).toFixed(3)}</strong>
            </span>
            <span>
              p-value:{' '}
              <strong className={hoveredTerm.p_value < 0.05 ? 'text-emerald-700' : 'text-slate-700'}>
                {hoveredTerm.p_value}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export interface DiagnosticPoint {
  x: number;
  y: number;
  runId?: string;
  actual?: number;
  predicted?: number;
  residual?: number;
  factorSummary?: string;
}

export const InteractiveScatterPlot: React.FC<{
  title: string;
  xLabel: string;
  yLabel: string;
  points: DiagnosticPoint[];
  diagonal?: boolean;
  zeroLine?: boolean;
}> = ({ title, xLabel, yLabel, points, diagonal, zeroLine }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) return null;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const rawMinX = Math.min(...xs);
  const rawMaxX = Math.max(...xs);
  const rawMinY = Math.min(...ys);
  const rawMaxY = Math.max(...ys);

  const padX = (rawMaxX - rawMinX || 1) * 0.08;
  const padY = (rawMaxY - rawMinY || 1) * 0.1;
  const minX = rawMinX - padX;
  const maxX = rawMaxX + padX;
  const minY = rawMinY - padY;
  const maxY = rawMaxY + padY;

  const w = 320;
  const h = 220;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 34;

  const sx = (v: number) => padL + ((v - minX) / (maxX - minX || 1)) * (w - padL - padR);
  const sy = (v: number) => h - padB - ((v - minY) / (maxY - minY || 1)) * (h - padT - padB);

  const xTicks = [minX, (minX + maxX) / 2, maxX];
  const yTicks = [minY, (minY + maxY) / 2, maxY];

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative bg-slate-50/80 rounded-xl border border-slate-200/80 p-3.5">
      <div className="text-xs font-semibold text-slate-900 mb-2">{title}</div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-52 bg-white rounded-lg border border-slate-200/80"
        >
          {/* Slate Gridlines */}
          {xTicks.map((t, i) => (
            <g key={`x-${i}`}>
              <line
                x1={sx(t)}
                y1={padT}
                x2={sx(t)}
                y2={h - padB}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={sx(t)}
                y={h - padB + 13}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          {yTicks.map((t, i) => (
            <g key={`y-${i}`}>
              <line
                x1={padL}
                y1={sy(t)}
                x2={w - padR}
                y2={sy(t)}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={sy(t) + 3}
                textAnchor="end"
                fontSize="9"
                fill="#64748b"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t.toFixed(1)}
              </text>
            </g>
          ))}

          {/* Reference Lines */}
          {zeroLine && minY < 0 && maxY > 0 && (
            <line
              x1={padL}
              y1={sy(0)}
              x2={w - padR}
              y2={sy(0)}
              stroke="#94a3b8"
              strokeWidth="1.25"
              strokeDasharray="4 3"
            />
          )}
          {diagonal && (
            <line
              x1={padL}
              y1={h - padB}
              x2={w - padR}
              y2={padT}
              stroke="#6366f1"
              strokeOpacity="0.6"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Data Points */}
          {points.map((p, i) => {
            const isHovered = hoveredIdx === i;
            return (
              <g
                key={i}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle cx={sx(p.x)} cy={sy(p.y)} r={9} fill="transparent" />
                <circle
                  cx={sx(p.x)}
                  cy={sy(p.y)}
                  r={isHovered ? 5.5 : 4}
                  fill={isHovered ? '#4338ca' : '#4f46e5'}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  className="transition-all duration-150"
                />
              </g>
            );
          })}

          {/* Axis Labels */}
          <text
            x={(padL + w - padR) / 2}
            y={h - 4}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill="#475569"
          >
            {xLabel}
          </text>
          <text
            x={11}
            y={(padT + h - padB) / 2}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill="#475569"
            transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}
          >
            {yLabel}
          </text>
        </svg>

        {/* Frosted-Glass Hover Tooltip */}
        {hovered && (
          <div className="mt-2 backdrop-blur-md bg-white/90 border border-slate-200/90 shadow-lg rounded-lg px-3 py-2 text-[11px] text-slate-700 tabular-nums space-y-0.5">
            <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
              <span>{hovered.runId ? `Run ${hovered.runId}` : 'Data Point'}</span>
              {hovered.residual !== undefined && (
                <span className="text-indigo-700">Residual: {hovered.residual.toFixed(3)}</span>
              )}
            </div>
            <div className="text-slate-600">
              {xLabel}: <strong>{hovered.x.toFixed(2)}</strong> · {yLabel}:{' '}
              <strong>{hovered.y.toFixed(2)}</strong>
            </div>
            {hovered.factorSummary && (
              <div className="text-[10px] text-slate-500 truncate">{hovered.factorSummary}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export function buildFactorSummary(
  runId: string,
  runs: DoeRun[],
  factors: DoeFactor[]
): string | undefined {
  const match = runs.find((r) => r.run_identifier === runId);
  if (!match || factors.length === 0) return undefined;
  return factors
    .map((f) => `${f.code}=${match.actual_values[f.code] ?? match.coded_values[f.code]}`)
    .join(', ');
}
