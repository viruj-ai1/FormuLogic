import React, { useState } from 'react';
import { AlertTriangle, Plus, X } from 'lucide-react';

const PILL_PALETTE = [
  'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]',
  'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  'bg-amber-50 text-amber-800 border-amber-200/70',
  'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]',
  'bg-sky-50 text-sky-700 border-sky-200/70',
];

export function getCategoricalPillClass(idx: number): string {
  return PILL_PALETTE[idx % PILL_PALETTE.length];
}

export const ContinuousRangeBar: React.FC<{
  low: number | null;
  center: number | null;
  high: number | null;
  unit?: string;
  showAxial?: boolean;
  alpha?: number;
}> = ({ low, center, high, unit = '', showAxial = false, alpha = 1.682 }) => {
  if (low === null || high === null || !Number.isFinite(low) || !Number.isFinite(high)) {
    return (
      <span className="text-xs text-[var(--text-secondary)]">
        Set Low (-1) and High (+1) to preview operating range
      </span>
    );
  }

  const c = center !== null && Number.isFinite(center) ? center : (low + high) / 2;
  const invalidBounds = low >= high;
  if (invalidBounds) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        Low ({low}) must be less than High ({high})
      </div>
    );
  }

  const half = (high - low) / 2;
  const axialLow = c - alpha * half;
  const axialHigh = c + alpha * half;

  const spanMin = showAxial ? axialLow : low;
  const spanMax = showAxial ? axialHigh : high;
  const totalSpan = spanMax - spanMin || 1;
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - spanMin) / totalSpan) * 100));

  const lowPct = pct(low);
  const centerPct = pct(c);
  const highPct = pct(high);
  const unitSuffix = unit ? ` ${unit}` : '';
  const fmt = (val: number, maxDecimals = 2) =>
    `${Number(val.toFixed(maxDecimals))}${unitSuffix}`;

  return (
    <div className="w-full min-w-[300px] space-y-2 py-1">
      <div className="relative h-5 flex items-center">
        {/* Full Track */}
        <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] relative overflow-hidden">
          {/* Extended Axial Zones (Amber) when CCD selected */}
          {showAxial && (
            <>
              <div
                className="absolute top-0 bottom-0 bg-amber-200/80"
                style={{ left: '0%', width: `${lowPct}%` }}
                title={`Extended Min Test (-α): ${fmt(axialLow, 2)}`}
              />
              <div
                className="absolute top-0 bottom-0 bg-amber-200/80"
                style={{ left: `${highPct}%`, width: `${100 - highPct}%` }}
                title={`Extended Max Test (+α): ${fmt(axialHigh, 2)}`}
              />
            </>
          )}

          {/* Shaded Normal Operating Range (Low to High) */}
          <div
            className="absolute top-0 bottom-0 bg-emerald-200/80 border-x border-emerald-500/60"
            style={{ left: `${lowPct}%`, width: `${Math.max(2, highPct - lowPct)}%` }}
            title={`Normal operating range (Low -1 to High +1): ${fmt(low)} to ${fmt(high)}`}
          />
        </div>

        {/* Extended Min Test (-α) Marker */}
        {showAxial && (
          <span
            className="absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white shadow-xs"
            style={{ left: '2%' }}
            title={`Min Test (-α): ${fmt(axialLow, 2)}`}
          />
        )}

        {/* Low (-1) Handle */}
        <span
          className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-sky-600 border-2 border-white shadow-sm"
          style={{ left: `${lowPct}%` }}
          title={`Low (-1): ${fmt(low)}`}
        />

        {/* Center / Target (0) Handle */}
        <span
          className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--color-primary)] border-2 border-white shadow-sm"
          style={{ left: `${centerPct}%` }}
          title={`Target / Center (0): ${fmt(c)}`}
        />

        {/* High (+1) Handle */}
        <span
          className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-emerald-600 border-2 border-white shadow-sm"
          style={{ left: `${highPct}%` }}
          title={`High (+1): ${fmt(high)}`}
        />

        {/* Extended Max Test (+α) Marker */}
        {showAxial && (
          <span
            className="absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white shadow-xs"
            style={{ left: '98%' }}
            title={`Max Test (+α): ${fmt(axialHigh, 2)}`}
          />
        )}
      </div>

      {/* Stacked Plain-English Numeric Readouts */}
      <div className="flex items-end justify-between gap-2 tabular-nums">
        <div className="flex items-end gap-2.5">
          {showAxial && (
            <div
              className="flex flex-col items-start rounded bg-amber-50/80 border border-amber-200/70 px-1.5 py-0.5"
              title={`Extended test limit (-α = -${alpha.toFixed(2)}): ${fmt(axialLow, 2)}`}
            >
              <span className="text-[9px] font-medium uppercase tracking-wide text-amber-700/80 leading-none">
                Min Test
              </span>
              <span className="text-[11px] font-mono font-medium text-amber-800/90 mt-0.5 leading-tight">
                {fmt(axialLow, 1)}
              </span>
            </div>
          )}
          <div
            className="flex flex-col items-start"
            title={`Low operating limit (-1): ${fmt(low)}`}
          >
            <span className="text-[10px] font-medium text-sky-600/90 leading-none">
              Low
            </span>
            <span className="text-xs font-mono font-semibold text-sky-700 mt-0.5 leading-tight">
              {fmt(low)}
            </span>
          </div>
        </div>

        <div
          className="flex flex-col items-center"
          title={`Center / Target setpoint (0): ${fmt(c)}`}
        >
          <span className="text-[10px] font-medium text-[var(--color-primary)]/90 leading-none">
            Target
          </span>
          <span className="text-xs font-mono font-bold text-[var(--color-primary)] mt-0.5 leading-tight">
            {fmt(c)}
          </span>
        </div>

        <div className="flex items-end gap-2.5">
          <div
            className="flex flex-col items-end"
            title={`High operating limit (+1): ${fmt(high)}`}
          >
            <span className="text-[10px] font-medium text-emerald-600/90 leading-none">
              High
            </span>
            <span className="text-xs font-mono font-semibold text-emerald-700 mt-0.5 leading-tight">
              {fmt(high)}
            </span>
          </div>
          {showAxial && (
            <div
              className="flex flex-col items-end rounded bg-amber-50/80 border border-amber-200/70 px-1.5 py-0.5"
              title={`Extended test limit (+α = +${alpha.toFixed(2)}): ${fmt(axialHigh, 2)}`}
            >
              <span className="text-[9px] font-medium uppercase tracking-wide text-amber-700/80 leading-none">
                Max Test
              </span>
              <span className="text-[11px] font-mono font-medium text-amber-800/90 mt-0.5 leading-tight">
                {fmt(axialHigh, 1)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CategoricalPillsEditor: React.FC<{
  levels: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}> = ({ levels, onChange, placeholder = 'Add level (e.g., MeCN, THF, EtOH)...' }) => {
  const [draft, setDraft] = useState('');

  const addLevel = () => {
    const val = draft.trim();
    if (!val) return;
    if (!levels.includes(val)) {
      onChange([...levels, val]);
    }
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addLevel();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-h-[44px] sm:min-h-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
        />
        <button
          type="button"
          onClick={addLevel}
          className="btn-press min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs font-semibold hover:bg-[var(--color-primary-soft)] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Pill
        </button>
      </div>

      {levels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {levels.map((lvl, idx) => (
            <span
              key={lvl}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${getCategoricalPillClass(
                idx
              )}`}
            >
              <span>{lvl}</span>
              <button
                type="button"
                onClick={() => onChange(levels.filter((x) => x !== lvl))}
                aria-label={`Remove ${lvl}`}
                className="hover:opacity-70 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
