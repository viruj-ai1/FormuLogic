import React, { useState, useCallback } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from './ui';
import { InfoIconButton } from './ui/InfoIconButton';
import { StatsGuideModal } from './ui/StatsGuideModal';
import { STATS_GUIDE_TABS, type StatsGuideTabId } from '../data/statsGuide';
import { SHOW_WARNINGS } from '../config/featureFlags';
import type { GuideTabId } from './report/modelQualityGuideContent';

export interface SharedAnovaRow {
  source: string;
  ss: number | null;
  df: number | null;
  ms: number | null;
  f: number | null;
  p: number | null;
  percent_contribution?: number | null;
}

export interface SharedCoefficientRow {
  term: string;
  coef: number | null;
  std_err: number | null;
  ci_low?: number | null;
  ci_high?: number | null;
  t?: number | null;
  p: number | null;
  vif?: number | null;
  significant: boolean;
}

export interface SharedModelQualityEntry {
  key: string;
  responseName: string;
  unit?: string | null;
  modelType?: string;
  r2: number | null;
  adj_r2: number | null;
  pred_r2: number | null;
  r2_diff: number | null;
  adequate_precision: number | null;
  rmse: number | null;
  cv_percent: number | null;
  press?: number | null;
  mean?: number | null;
  n_runs?: number | null;
  n_terms?: number | null;
  residual_df?: number | null;
  model_p_value: number | null;
  lack_of_fit_p: number | null;
  verdict: string;
  metric_flags?: Record<string, string>;
  is_simulated_zero_noise?: boolean;
  suspicious_perfect_fit?: boolean;
  warnings?: string[];
  anova: SharedAnovaRow[];
  coefficients: SharedCoefficientRow[];
  equation: string;
  interpretation?: string;
  conclusion: string;
}

export function fmtSig(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  if (val === 0) return '0';
  return String(Number(val.toPrecision(4)));
}

export function fmtPVal(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  if (val < 0.0001) return '<0.0001';
  return String(Number(val.toPrecision(4)));
}

export function fmtText(val: unknown): string {
  if (val === null || val === undefined) return 'N/A';
  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') return 'N/A';
  return str;
}

function fmtCi(low: number | null | undefined, high: number | null | undefined): string {
  if (low === null || low === undefined || high === null || high === undefined) return 'N/A';
  return `${fmtSig(low)} to ${fmtSig(high)}`;
}

const SharedTable: React.FC<{
  headers: React.ReactNode[];
  rows: React.ReactNode[][];
  numericCols?: number[];
}> = ({ headers, rows, numericCols = [] }) => (
  <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)]">
    <table className="w-full text-left border-collapse text-xs">
      <thead>
        <tr className="bg-[var(--color-primary-soft)] border-b border-[var(--border)] text-[var(--text-primary)] font-semibold">
          {headers.map((h, idx) => (
            <th
              key={idx}
              className={`py-2 px-3 whitespace-nowrap ${numericCols.includes(idx) ? 'text-right' : ''}`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--border)] bg-[var(--surface-card)]">
        {rows.map((cells, rIdx) => (
          <tr key={rIdx} className="align-top">
            {cells.map((cell, cIdx) => (
              <td
                key={cIdx}
                className={`py-2 px-3 text-[var(--text-primary)] ${
                  numericCols.includes(cIdx) ? 'text-right tabular-nums whitespace-nowrap' : ''
                }`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export function getDisplayVerdict(verdict: string): {
  label: string;
  tone: 'success' | 'warning' | 'danger';
} {
  const v = (verdict || '').trim();
  const vLower = v.toLowerCase();

  if (vLower === 'good') {
    return { label: v, tone: 'success' };
  }
  if (vLower === 'acceptable with warnings' || vLower === 'acceptable_with_warnings') {
    if (!SHOW_WARNINGS) {
      return { label: 'Acceptable', tone: 'success' };
    }
    return { label: v, tone: 'danger' };
  }
  if (vLower === 'acceptable') {
    return { label: v, tone: SHOW_WARNINGS ? 'warning' : 'success' };
  }
  return { label: v || 'N/A', tone: 'danger' };
}

const FlagBadge: React.FC<{ flag?: string }> = ({ flag }) => {
  if (!flag || flag === 'N/A') return <span className="text-[var(--text-secondary)]">N/A</span>;
  if (!SHOW_WARNINGS && flag !== 'Pass' && flag !== 'Fail') {
    return <span className="text-[var(--text-secondary)]">—</span>;
  }
  return <Badge tone={flag === 'Pass' ? 'success' : flag === 'Fail' ? 'danger' : 'warning'}>{flag}</Badge>;
};

export const ModelQualitySummaryTable: React.FC<{ entries: SharedModelQualityEntry[] }> = ({
  entries,
}) => {
  if (entries.length === 0) {
    return <p className="text-xs text-[var(--text-secondary)] italic">Not available: no fitted models found.</p>;
  }

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold text-[var(--text-primary)]">
        Summary Across All Responses
      </h4>
      <SharedTable
        headers={[
          'Response',
          'R²',
          'Adj R²',
          'Pred R²',
          'Adeq. Precision',
          'Model p',
          'LOF p',
          'Verdict',
        ]}
        numericCols={[1, 2, 3, 4, 5, 6]}
        rows={entries.map((m) => [
          <span className="font-medium">{fmtText(m.responseName)}</span>,
          fmtSig(m.r2),
          fmtSig(m.adj_r2),
          fmtSig(m.pred_r2),
          fmtSig(m.adequate_precision),
          fmtPVal(m.model_p_value),
          fmtPVal(m.lack_of_fit_p),
          (() => {
            const disp = getDisplayVerdict(m.verdict);
            return <Badge tone={disp.tone}>{fmtText(disp.label)}</Badge>;
          })(),
        ])}
      />
    </div>
  );
};

export const ModelQualityResponseDetail: React.FC<{
  entry: SharedModelQualityEntry;
  showTopTiles?: boolean;
  onOpenGuide?: (tab: GuideTabId) => void;
}> = ({ entry, showTopTiles = false }) => {
  const flags = entry.metric_flags || {};
  const [statsGuideOpen, setStatsGuideOpen] = useState(false);
  const [statsGuideTab, setStatsGuideTab] = useState<StatsGuideTabId>('fit-statistics');

  const openStatsGuide = (tab: StatsGuideTabId) => {
    setStatsGuideTab(tab);
    setStatsGuideOpen(true);
  };

  const isEntryVisible = useCallback(
    (tabId: StatsGuideTabId, matchSource?: string) => {
      if (tabId !== 'anova' || !matchSource) return true;
      const sources = (entry.anova || []).map((r) => (r.source || '').trim());
      if (sources.length === 0) return true;
      if (matchSource === 'main_effects') {
        return sources.some((s) => /^[A-Z]$/.test(s));
      }
      if (matchSource === 'interactions') {
        return sources.some((s) => s.includes('*') || s.includes('×'));
      }
      if (matchSource === 'quadratics') {
        return sources.some((s) => s.includes('^2') || s.includes('²'));
      }
      if (matchSource === 'Total') {
        return sources.some((s) => s === 'Total' || s === 'Cor Total');
      }
      return sources.includes(matchSource);
    },
    [entry.anova]
  );

  return (
    <div className="print-section rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-canvas)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            {entry.responseName}
            {entry.unit ? ` (${entry.unit})` : ''}
            {entry.modelType ? ` · ${entry.modelType} Model` : ''}
          </h4>
          {SHOW_WARNINGS && entry.is_simulated_zero_noise && (
            <Badge tone="warning">Simulated / illustrative data</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {entry.n_runs != null && entry.n_terms != null && entry.residual_df != null && (
            <span className="text-[var(--text-secondary)] tabular-nums">
              n={entry.n_runs}, terms={entry.n_terms}, residual df={entry.residual_df}
            </span>
          )}
          {(() => {
            const disp = getDisplayVerdict(entry.verdict);
            return <Badge tone={disp.tone}>{disp.label}</Badge>;
          })()}
        </div>
      </div>

      {SHOW_WARNINGS && entry.suspicious_perfect_fit && (
        <div
          role="alert"
          className="rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs text-[var(--status-warning-text)] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>Suspiciously perfect fit: verify the data and model.</strong>{' '}
            {entry.is_simulated_zero_noise
              ? 'Replicate/center-point responses have zero variation (simulated or zero-noise data).'
              : ''}
          </span>
        </div>
      )}

      {showTopTiles && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3">
            <div className="text-xs text-[var(--text-secondary)]">R²</div>
            <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
              {fmtSig(entry.r2)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3">
            <div className="text-xs text-[var(--text-secondary)]">Adj R²</div>
            <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
              {fmtSig(entry.adj_r2)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3">
            <div className="text-xs text-[var(--text-secondary)]">Pred R²</div>
            <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
              {fmtSig(entry.pred_r2)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3">
            <div className="text-xs text-[var(--text-secondary)]">RMSE</div>
            <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
              {fmtSig(entry.rmse)}
            </div>
          </div>
        </div>
      )}

      {/* 1. Fit Statistics */}
      <div className="space-y-1.5">
        <h5 className="text-xs font-semibold text-[var(--text-primary)]">1. Fit Statistics</h5>
        <SharedTable
          headers={[
            <span className="inline-flex items-center gap-1">
              Metric
              <InfoIconButton onClick={() => openStatsGuide('fit-statistics')} />
            </span>,
            'Value',
            'Status',
          ]}
          numericCols={[1]}
          rows={[
            ['R²', fmtSig(entry.r2), <FlagBadge flag={flags.r2} />],
            ['Adjusted R²', fmtSig(entry.adj_r2), <FlagBadge flag={flags.adj_r2} />],
            ['Predicted R² (PRESS)', fmtSig(entry.pred_r2), <FlagBadge flag={flags.pred_r2} />],
            ['Adjusted – Predicted R² (< 0.2)', fmtSig(entry.r2_diff), <FlagBadge flag={flags.r2_diff} />],
            ['Adequate Precision (> 4)', fmtSig(entry.adequate_precision), <FlagBadge flag={flags.adequate_precision} />],
            ['Std. Dev. (RMSE)', fmtSig(entry.rmse), <span className="text-[var(--text-secondary)]">—</span>],
            ['CV %', fmtSig(entry.cv_percent), <FlagBadge flag={flags.cv_percent} />],
            [
              'Lack-of-Fit p-value (>= 0.05)',
              entry.lack_of_fit_p != null
                ? fmtPVal(entry.lack_of_fit_p)
                : 'N/A (no pure error variation)',
              <FlagBadge flag={flags.lack_of_fit_p} />,
            ],
          ]}
        />
      </div>

      {/* 2. ANOVA Table */}
      <div className="space-y-1.5">
        <h5 className="text-xs font-semibold text-[var(--text-primary)]">2. ANOVA Table</h5>
        {entry.anova && entry.anova.length > 0 ? (
          <SharedTable
            headers={[
              <span className="inline-flex items-center gap-1">
                Source
                <InfoIconButton onClick={() => openStatsGuide('anova')} />
              </span>,
              'Sum of Squares',
              'df',
              'Mean Square',
              'F-value',
              'p-value',
              'Significant (p < 0.05)',
            ]}
            numericCols={[1, 2, 3, 4, 5]}
            rows={entry.anova.map((row) => {
              const isSig = row.p !== null && row.p !== undefined && row.p < 0.05;
              const showSig =
                row.p !== null &&
                row.p !== undefined &&
                !['Residual', 'Pure Error', 'Total', 'Cor Total'].includes(row.source);
              return [
                <span className="font-medium">{fmtText(row.source)}</span>,
                fmtSig(row.ss),
                row.df != null ? String(row.df) : 'N/A',
                fmtSig(row.ms),
                fmtSig(row.f),
                fmtPVal(row.p),
                showSig ? (isSig ? 'Yes' : 'No') : 'N/A',
              ];
            })}
          />
        ) : (
          <p className="text-xs text-[var(--text-secondary)] italic">
            Not available: insufficient runs or saturated model.
          </p>
        )}
      </div>

      {/* 3. Coefficients Table (Coded Factors) */}
      <div className="space-y-1.5">
        <h5 className="text-xs font-semibold text-[var(--text-primary)]">
          3. Coefficients (Coded Factors)
        </h5>
        {entry.coefficients && entry.coefficients.length > 0 ? (
          <SharedTable
            headers={[
              <span className="inline-flex items-center gap-1">
                Term
                <InfoIconButton onClick={() => openStatsGuide('coefficients')} />
              </span>,
              'Coefficient',
              'Std. Error',
              '95% CI',
              'p-value',
              'VIF',
              'Significant',
            ]}
            numericCols={[1, 2, 3, 4, 5]}
            rows={entry.coefficients.map((c) => [
              <span className="font-medium">{fmtText(c.term)}</span>,
              fmtSig(c.coef),
              fmtSig(c.std_err),
              fmtCi(c.ci_low, c.ci_high),
              fmtPVal(c.p),
              c.term === 'Intercept' ? 'N/A' : fmtSig(c.vif),
              c.p != null ? (c.significant ? 'Yes' : 'No') : 'N/A',
            ])}
          />
        ) : (
          <p className="text-xs text-[var(--text-secondary)] italic">
            Not available: coefficients could not be estimated.
          </p>
        )}
      </div>

      {/* 4. Model Equation & 5. Plain-Language Conclusion */}
      <div className="rounded-md border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-1.5 text-xs">
        <div>
          <span className="font-semibold text-[var(--text-primary)]">
            Model Equation (Coded Factors):{' '}
          </span>
          <code className="font-mono text-[var(--color-primary)] break-all">
            {fmtText(entry.equation)}
          </code>
        </div>
        {entry.interpretation && (
          <p className="text-[var(--text-secondary)]">{entry.interpretation}</p>
        )}
        <p className="font-medium text-[var(--text-primary)]">{fmtText(entry.conclusion)}</p>
      </div>

      <StatsGuideModal
        open={statsGuideOpen}
        onClose={() => setStatsGuideOpen(false)}
        tabs={STATS_GUIDE_TABS}
        initialTabId={statsGuideTab}
        isEntryVisible={isEntryVisible}
      />
    </div>
  );
};
