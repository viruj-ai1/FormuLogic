import React, { useState, useCallback } from 'react';
import { Info } from 'lucide-react';
import type { DoeFactor, DoeResponse, ModelDiagnosticItem } from '../api/client';
import {
  ModelQualityResponseDetail,
  ModelQualitySummaryTable,
  type SharedModelQualityEntry,
} from './ModelQualitySection';
import { StatsGuideModal } from './ui/StatsGuideModal';
import { STATS_GUIDE_TABS, type StatsGuideTabId } from '../data/statsGuide';
import { CardGridSkeleton, ErrorBanner } from './ui';

function mapDiagnosticToEntry(d: ModelDiagnosticItem, idx: number): SharedModelQualityEntry {
  const modelRow = d.anova?.find((r) => r.source === 'Model');
  const lofRow = d.anova?.find((r) => r.source === 'Lack of Fit');
  const pMod = d.fit.model_p_value ?? modelRow?.p ?? null;
  const pLof = d.fit.lack_of_fit_p ?? lofRow?.p ?? null;
  const r2 = d.fit.r2;
  const adjR2 = d.fit.adj_r2;
  const predR2 = d.fit.pred_r2;
  const r2Diff =
    d.fit.r2_diff !== undefined
      ? d.fit.r2_diff
      : adjR2 != null && predR2 != null
      ? adjR2 - predR2
      : null;

  const isSim = Boolean(
    d.fit.is_simulated_zero_noise ||
      d.warnings?.some((w) => w.toLowerCase().includes('no pure error variation'))
  );
  const suspicious = Boolean(
    d.fit.suspicious_perfect_fit ||
      (r2 != null && r2 >= 0.9999) ||
      (d.fit.rmse != null && d.fit.rmse <= 1e-6)
  );

  const verdict =
    (pMod != null && pMod >= 0.05) || (r2 != null && r2 < 0.5)
      ? 'Poor'
      : d.warnings && d.warnings.length > 0
      ? 'Acceptable'
      : 'Good';

  const modSig = pMod != null && pMod < 0.05 ? 'significant' : 'not significant';
  const lofSig =
    pLof == null
      ? 'not estimable (no pure error variation)'
      : pLof >= 0.05
      ? 'not significant'
      : 'significant';
  const fitPred =
    verdict !== 'Poor' && (pMod == null || pMod < 0.05)
      ? 'The model is adequate for prediction.'
      : 'Use caution; the model is not yet reliable for prediction.';

  return {
    key: String(d.response.id ?? idx),
    responseName: d.response.name,
    unit: d.response.unit,
    modelType: d.coefficients?.some((c) => c.term.includes('^2')) ? 'Quadratic' : 'Linear/2FI',
    r2,
    adj_r2: adjR2,
    pred_r2: predR2,
    r2_diff: r2Diff,
    adequate_precision: d.fit.adequate_precision,
    rmse: d.fit.rmse,
    cv_percent: d.fit.cv_percent,
    press: d.fit.press,
    mean: d.fit.mean,
    n_runs: d.fit.n_runs,
    n_terms: d.fit.n_terms,
    residual_df: d.fit.residual_df,
    model_p_value: pMod,
    lack_of_fit_p: pLof,
    verdict,
    metric_flags: d.metric_flags,
    is_simulated_zero_noise: isSim,
    suspicious_perfect_fit: suspicious,
    warnings: d.warnings,
    anova: d.anova || [],
    coefficients: d.coefficients || [],
    equation: d.equation || 'N/A',
    conclusion: `Model is ${modSig}; lack of fit is ${lofSig}. ${fitPred}`,
  };
}

export const AnovaModelQualityCard: React.FC<{
  responses: DoeResponse[];
  factors?: DoeFactor[];
  selectedRespCode: string;
  onSelectRespCode: (code: string) => void;
  diagnostics: ModelDiagnosticItem[];
  loading: boolean;
  error: string | null;
}> = ({ responses, factors = [], selectedRespCode, onSelectRespCode, diagnostics, loading, error }) => {
  const entries = diagnostics.map(mapDiagnosticToEntry);
  const activeResp = responses.find((r) => r.code === selectedRespCode) ?? responses[0];
  const activeEntry =
    entries.find((e) => e.responseName === activeResp?.name) ?? entries[0];
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<StatsGuideTabId>('fit-statistics');

  const openGuide = (tab: StatsGuideTabId) => {
    setGuideTab(tab);
    setGuideOpen(true);
  };

  const isEntryVisible = useCallback(
    (tabId: StatsGuideTabId, matchSource?: string) => {
      if (tabId !== 'anova' || !matchSource) return true;
      const sources = (activeEntry?.anova || []).map((r) => (r.source || '').trim());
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
    [activeEntry]
  );

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            ANOVA &amp; Model Quality
          </h3>
          <button
            type="button"
            onClick={() => openGuide('fit-statistics')}
            aria-label="Open ANOVA and Model Quality guide"
            className="no-print inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            Guide
          </button>
        </div>
        {responses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {responses.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => onSelectRespCode(r.code)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                  r.code === selectedRespCode
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && <CardGridSkeleton count={1} columns="grid-cols-1" />}
      {error && <ErrorBanner message={error} />}
      {!loading && !error && entries.length === 0 && (
        <p className="text-xs text-[var(--text-secondary)]">
          Not available: run analysis to view model diagnostics.
        </p>
      )}

      {!loading && !error && entries.length > 0 && (
        <div className="space-y-4">
          <ModelQualitySummaryTable entries={entries} />
          {activeEntry && (
            <ModelQualityResponseDetail
              entry={activeEntry}
              showTopTiles
            />
          )}
        </div>
      )}

      <StatsGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        tabs={STATS_GUIDE_TABS}
        initialTabId={guideTab}
        isEntryVisible={isEntryVisible}
      />
    </div>
  );
};
