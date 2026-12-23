import React, { useState } from 'react';
import { Info } from 'lucide-react';
import type {
  QbdDoeReport,
  ReportAnovaSection,
  ReportBayesianOptimization,
  ReportCqaItem,
  ReportDesign,
  ReportFactor,
  ReportMeta,
  ReportModelQuality,
  ReportOptimalSettings,
  ReportQtppItem,
  ReportResponse,
  ReportRunRow,
} from '../../types/report';
import { Badge } from '../ui';
import { SHOW_WARNINGS } from '../../config/featureFlags';
import {
  ModelQualityResponseDetail,
  ModelQualitySummaryTable,
  fmtSig,
  fmtText,
  type SharedModelQualityEntry,
} from '../ModelQualitySection';
import { ModelQualityGuideModal } from './ModelQualityGuideModal';
import type { GuideTabId } from './modelQualityGuideContent';

/* ---------- Formatting helpers ---------- */

function fmtInterval(low: number | null | undefined, high: number | null | undefined): string {
  if (low === null || low === undefined || high === null || high === undefined) return 'N/A';
  return `${fmtSig(low)} – ${fmtSig(high)}`;
}

/* ---------- Shared Table & Section Shell ---------- */

interface ReportTableProps {
  headers: string[];
  rows: React.ReactNode[][];
  numericCols?: number[];
}

export const ReportTable: React.FC<ReportTableProps> = ({ headers, rows, numericCols = [] }) => (
  <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)]">
    <table className="w-full text-left border-collapse text-xs">
      <thead>
        <tr className="bg-[var(--color-primary-soft)] border-b border-[var(--border)] text-[var(--text-primary)] font-semibold">
          {headers.map((h, idx) => (
            <th
              key={`${h}-${idx}`}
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

const ReportSection: React.FC<{
  number?: string;
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}> = ({ number, title, subtitle, headerAction, children }) => (
  <section className="print-section rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-card)] p-5 space-y-3">
    <div className="border-b border-[var(--border)] pb-2 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          {number ? `${number}. ${title}` : title}
        </h3>
        {subtitle && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
      </div>
      {headerAction}
    </div>
    {children}
  </section>
);

const UnavailableNote: React.FC = () => (
  <p className="text-xs text-[var(--text-secondary)] italic">Not available for this study.</p>
);

/* ---------- Cover Block ---------- */

export const CoverBlock: React.FC<{ meta: ReportMeta }> = ({ meta }) => (
  <section className="print-section rounded-[12px] border border-[var(--color-primary-border)] border-l-4 border-l-[var(--color-primary)] bg-[var(--color-primary-soft)] px-5 py-4 space-y-2">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="text-xs font-semibold text-[var(--color-primary)] uppercase tracking-wider">
          {fmtText(meta.platform_name) !== 'N/A' ? meta.platform_name : 'DoE and QbD Platform'} · QA / RA Controlled Report
        </div>
        <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">
          {fmtText(meta.project_name)}
        </h1>
        {meta.product_name && (
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            API / Product: <strong className="text-[var(--text-primary)]">{meta.product_name}</strong>
            {meta.process_summary ? ` · Process: ${meta.process_summary}` : ''}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">v{fmtText(meta.version)}</Badge>
        {meta.scale && <Badge tone="primary">{meta.scale}</Badge>}
        <Badge tone={meta.status === 'Approved' ? 'success' : 'warning'}>{fmtText(meta.status)}</Badge>
      </div>
    </div>
    {meta.generated_at && (
      <div className="text-xs text-[var(--text-secondary)]">
        Generated: {meta.generated_at.replace('T', ' ').slice(0, 19)} UTC
      </div>
    )}
  </section>
);

/* ---------- 1. QTPP ---------- */

export const QtppSection: React.FC<{ qtpp: ReportQtppItem[] | null | undefined }> = ({ qtpp }) => (
  <ReportSection number="1" title="QTPP (Quality Target Product Profile)">
    {!qtpp || qtpp.length === 0 ? (
      <UnavailableNote />
    ) : (
      <ReportTable
        headers={['QTPP Element', 'Target', 'Justification / Comments']}
        rows={qtpp.map((q) => [
          <span className="font-medium">{fmtText(q.element)}</span>,
          fmtText(q.target),
          fmtText(q.justification),
        ])}
      />
    )}
  </ReportSection>
);

/* ---------- 2. CQA ---------- */

export const CqaDerivationSection: React.FC<{ cqas: ReportCqaItem[] | null | undefined }> = ({
  cqas,
}) => (
  <ReportSection number="2" title="CQA (Critical Quality Attributes)">
    {!cqas || cqas.length === 0 ? (
      <UnavailableNote />
    ) : (
      <ReportTable
        headers={[
          'CQA',
          'Linked QTPP Element',
          'Acceptance Criterion / Specification',
          'Criticality (Impact & Risk)',
          'Justification',
        ]}
        rows={cqas.map((c) => {
          const critParts = [
            c.decision ? `Decision: ${c.decision}` : null,
            c.severity !== null && c.severity !== undefined ? `Severity: ${c.severity}` : null,
            c.risk_score !== null && c.risk_score !== undefined ? `RPN: ${c.risk_score}` : null,
            c.quality_impact ? c.quality_impact : null,
          ].filter(Boolean);
          return [
            <span className="font-medium">{fmtText(c.attribute)}</span>,
            fmtText(c.linked_qtpp_element),
            fmtText(c.acceptance_criteria),
            critParts.length > 0 ? critParts.join(' · ') : 'N/A',
            fmtText(c.rationale),
          ];
        })}
      />
    )}
  </ReportSection>
);

/* ---------- 3. Chosen DoE Design and Rationale ---------- */

export const DesignAndRationaleSection: React.FC<{
  design: ReportDesign | null | undefined;
  factors: ReportFactor[] | null | undefined;
  responses: ReportResponse[] | null | undefined;
  runs: ReportRunRow[] | null | undefined;
}> = ({ design, factors, responses, runs }) => {
  const isCcd = (design?.type || '').toLowerCase().includes('ccd') ||
    (design?.type || '').toLowerCase().includes('central composite');
  const hasAxial = Boolean(isCcd && factors?.some((f) => f.axial_low != null || f.axial_high != null));

  return (
    <ReportSection number="3" title="Chosen DoE Design and Rationale">
      {!design && (!factors || factors.length === 0) && (!responses || responses.length === 0) ? (
        <UnavailableNote />
      ) : (
        <div className="space-y-4">
          {design ? (
            <ReportTable
              headers={['Design Property', 'Value']}
              rows={[
                ['Design Type', fmtText(design.type)],
                ['Objective', fmtText(design.objective)],
                ['Total Runs', design.total_runs != null ? String(design.total_runs) : 'N/A'],
                ['Center Points', design.center_points != null ? String(design.center_points) : 'N/A'],
                ['Blocks', design.blocks != null ? String(design.blocks) : 'N/A'],
                [
                  'D-efficiency',
                  design.d_efficiency != null ? `${fmtSig(design.d_efficiency)}%` : 'N/A',
                ],
                ['Aliasing Summary', fmtText(design.aliasing_summary)],
                ['Power Summary', fmtText(design.power_summary)],
              ]}
            />
          ) : (
            <UnavailableNote />
          )}

          {design && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-canvas)] p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-1">
                Why This Design Was Chosen
              </h4>
              <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                {fmtText(design.rationale)}
              </p>
            </div>
          )}

          {factors && factors.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">Factors</h4>
              <ReportTable
                headers={
                  hasAxial
                    ? ['Factor', 'Unit', 'Low', 'High', 'Axial Low', 'Axial High']
                    : ['Factor', 'Unit', 'Low', 'High']
                }
                numericCols={hasAxial ? [2, 3, 4, 5] : [2, 3]}
                rows={factors.map((f) => {
                  const base = [
                    <span className="font-medium">{fmtText(f.name)}</span>,
                    fmtText(f.unit),
                    fmtSig(f.low),
                    fmtSig(f.high),
                  ];
                  if (hasAxial) {
                    base.push(fmtSig(f.axial_low), fmtSig(f.axial_high));
                  }
                  return base;
                })}
              />
            </div>
          )}

          {responses && responses.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">Responses</h4>
              <ReportTable
                headers={['Response', 'Unit', 'Target / Specification']}
                rows={responses.map((r) => [
                  <span className="font-medium">{fmtText(r.name)}</span>,
                  fmtText(r.unit),
                  fmtText(r.spec_display || r.goal),
                ])}
              />
            </div>
          )}

          {runs && runs.length > 0 && factors && responses && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                Appendix: Experimental Run Matrix ({runs.length} Runs)
              </h4>
              <ReportTable
                headers={[
                  'Run',
                  'Block',
                  'Point Type',
                  ...factors.map((f) => `${f.name}${f.unit ? ` (${f.unit})` : ''}`),
                  ...responses.map((r) => `${r.name}${r.unit ? ` (${r.unit})` : ''}`),
                ]}
                numericCols={[
                  ...factors.map((_, i) => 3 + i),
                  ...responses.map((_, i) => 3 + factors.length + i),
                ]}
                rows={runs.map((run) => [
                  <span className="font-medium">{fmtText(run.run_id)}</span>,
                  fmtText(run.block),
                  run.is_center_point
                    ? 'Center'
                    : /optimal|custom/i.test(design?.design_type ?? '')
                      ? 'Optimal-design point'
                      : 'Factorial / Axial',
                  ...factors.map((f) => {
                    const v = run.factor_values?.[f.code || f.name];
                    return typeof v === 'number' ? fmtSig(v) : fmtText(v);
                  }),
                  ...responses.map((r) => {
                    const v = run.response_values?.[r.code || r.name];
                    return typeof v === 'number' ? fmtSig(v) : fmtText(v);
                  }),
                ])}
              />
            </div>
          )}
        </div>
      )}
    </ReportSection>
  );
};

/* ---------- 4. Optimal Settings for Best-Quality API ---------- */

export const OptimalSettingsSection: React.FC<{
  opt: ReportOptimalSettings | null | undefined;
  bayesian?: ReportBayesianOptimization | null | undefined;
  factors?: ReportFactor[] | null | undefined;
  responses?: ReportResponse[] | null | undefined;
}> = ({ opt, bayesian, factors = [], responses = [] }) => {
  const factorList = factors || [];
  const responseList = responses || [];

  return (
    <ReportSection number="4" title="Optimal Settings for Best-Quality API">
      {!opt && !bayesian ? (
        <UnavailableNote />
      ) : (
        <div className="space-y-4">
          {opt ? (
            <>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="rounded-md border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3 py-1.5 font-medium text-[var(--text-primary)]">
                  Method: <strong>{fmtText(opt.method)}</strong>
                </span>
                <span className="rounded-md border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3 py-1.5 font-medium text-[var(--text-primary)] tabular-nums">
                  Overall Desirability: <strong>{fmtSig(opt.overall_desirability)}</strong>
                </span>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                  Optimal Factor Settings
                </h4>
                <ReportTable
                  headers={['Factor', 'Unit', 'Optimal Value']}
                  numericCols={[2]}
                  rows={opt.factors.map((f) => [
                    <span className="font-medium">{fmtText(f.name)}</span>,
                    fmtText(f.unit),
                    fmtSig(f.value),
                  ])}
                />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                  Predicted Responses at Optimum
                </h4>
                <ReportTable
                  headers={[
                    'Response',
                    'Unit',
                    'Predicted',
                    'SE (Pred)',
                    '95% CI (Mean)',
                    '95% PI (Future Run)',
                    'Meets Spec',
                  ]}
                  numericCols={[2, 3, 4, 5]}
                  rows={opt.predicted_responses.map((r) => [
                    <span className="font-medium">{fmtText(r.name)}</span>,
                    fmtText(r.unit),
                    fmtSig(r.predicted),
                    fmtSig(r.se_pred),
                    fmtInterval(r.ci_low, r.ci_high),
                    fmtInterval(r.pi_low, r.pi_high),
                    r.meets_spec === true ? (
                      <div className="space-y-0.5">
                        <Badge tone="success">Yes</Badge>
                        {r.spec_status && (
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            {r.spec_status}
                          </div>
                        )}
                      </div>
                    ) : r.meets_spec === false ? (
                      <Badge tone="danger">No</Badge>
                    ) : (
                      'Not evaluated'
                    ),
                  ])}
                />
                {SHOW_WARNINGS && (() => {
                  const failed = opt.predicted_responses.filter((r) => r.meets_spec === false);
                  if (failed.length === 0) return null;
                  return (
                    <p className="text-xs font-medium text-[var(--color-danger-text,#dc2626)]">
                      Predicted optimum does not meet specification for:{' '}
                      {failed.map((r) => fmtText(r.name)).join(', ')}
                    </p>
                  );
                })()}
              </div>

              <p className="text-xs text-[var(--text-secondary)]">
                {opt.confirmed_run
                  ? `Confirmed experimentally (Run ID: ${fmtText((opt.confirmed_run as Record<string, unknown>).id)}).`
                  : 'Optimum not yet confirmed experimentally.'}
              </p>
            </>
          ) : (
            <UnavailableNote />
          )}

          {bayesian && (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-primary-border)] bg-[var(--surface-canvas)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  Bayesian Optimization Result
                </h4>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge tone="primary">{bayesian.rounds} Round(s)</Badge>
                  {bayesian.feasibility_probability != null && (
                    <Badge tone="success">
                      Feasibility: {fmtSig(bayesian.feasibility_probability * 100)}%
                    </Badge>
                  )}
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Acquisition function: <strong className="text-[var(--text-primary)]">{fmtText(bayesian.acquisition_function)}</strong>
              </p>

              <ReportTable
                headers={['Factor', 'Unit', 'Bayesian Optimum']}
                numericCols={[2]}
                rows={Object.entries(bayesian.best_factors).map(([k, val]) => {
                  const meta = factorList.find((f) => f.code === k || f.name === k);
                  return [
                    <span className="font-medium">{fmtText(meta?.name || k)}</span>,
                    fmtText(meta?.unit),
                    fmtSig(val),
                  ];
                })}
              />

              <ReportTable
                headers={['Response', 'Unit', 'Bayesian Predicted Mean', 'Std Dev']}
                numericCols={[2, 3]}
                rows={Object.entries(bayesian.predicted_means).map(([k, val]) => {
                  const meta = responseList.find((r) => r.code === k || r.name === k);
                  const std = bayesian.predicted_stds?.[k];
                  return [
                    <span className="font-medium">{fmtText(meta?.name || k)}</span>,
                    fmtText(meta?.unit),
                    fmtSig(val),
                    fmtSig(std),
                  ];
                })}
              />

              {opt && (
                <div className="space-y-1.5">
                  <h5 className="text-xs font-semibold text-[var(--text-primary)]">
                    Comparison: Desirability Optimum vs. Bayesian Optimum
                  </h5>
                  <ReportTable
                    headers={['Factor', 'Unit', 'Desirability Optimum', 'Bayesian Optimum']}
                    numericCols={[2, 3]}
                    rows={opt.factors.map((f) => {
                      const bVal =
                        bayesian.best_factors[f.code || ''] ??
                        bayesian.best_factors[f.name] ??
                        null;
                      return [
                        <span className="font-medium">{fmtText(f.name)}</span>,
                        fmtText(f.unit),
                        fmtSig(f.value),
                        fmtSig(bVal),
                      ];
                    })}
                  />
                </div>
              )}

              <p className="text-xs text-[var(--text-secondary)]">
                {bayesian.confirmed_run
                  ? `Confirmed experimentally (Run ID: ${fmtText((bayesian.confirmed_run as Record<string, unknown>).id)}).`
                  : 'Optimum not yet confirmed experimentally.'}
              </p>
            </div>
          )}
        </div>
      )}
    </ReportSection>
  );
};

/* ---------- 5. ANOVA and Model Quality ---------- */

function buildReportQualityEntries(
  models: ReportModelQuality[] | null | undefined,
  anova: ReportAnovaSection[] | null | undefined
): SharedModelQualityEntry[] {
  const mqList = models || [];
  const anovaList = anova || [];
  const keys = Array.from(
    new Set([
      ...mqList.map((m) => m.response),
      ...anovaList.map((a) => a.response_code),
    ])
  );

  return keys.map((code) => {
    const mq = mqList.find((m) => m.response === code);
    const sec = anovaList.find((a) => a.response_code === code);
    const r2 = mq?.r2 ?? null;
    const adjR2 = mq?.adj_r2 ?? null;
    const predR2 = mq?.pred_r2 ?? null;
    const r2Diff =
      mq?.r2_diff !== undefined
        ? mq.r2_diff
        : adjR2 != null && predR2 != null
        ? adjR2 - predR2
        : null;

    return {
      key: code,
      responseName: sec?.response_name || mq?.response_name || code,
      unit: sec?.unit ?? mq?.unit ?? null,
      modelType: sec?.model_type || mq?.model_type,
      r2,
      adj_r2: adjR2,
      pred_r2: predR2,
      r2_diff: r2Diff,
      adequate_precision: mq?.adequate_precision ?? null,
      rmse: mq?.rmse ?? null,
      cv_percent: mq?.cv_percent ?? null,
      press: mq?.press ?? null,
      mean: mq?.mean ?? null,
      n_runs: mq?.n_runs ?? null,
      n_terms: mq?.n_terms ?? null,
      residual_df: mq?.residual_df ?? null,
      model_p_value: mq?.model_p_value ?? null,
      lack_of_fit_p: mq?.lack_of_fit_p ?? null,
      verdict: mq?.verdict || 'N/A',
      metric_flags: mq?.metric_flags,
      is_simulated_zero_noise: mq?.is_simulated_zero_noise,
      suspicious_perfect_fit: mq?.suspicious_perfect_fit,
      warnings: mq?.warnings,
      anova: sec?.rows || [],
      coefficients: (sec?.coefficients || []).map((c) => ({
        term: c.term,
        coef: c.coef,
        std_err: c.std_err,
        ci_low: c.ci_low,
        ci_high: c.ci_high,
        t: c.t,
        p: c.p,
        vif: c.vif,
        significant: c.significant,
      })),
      equation: sec?.equation || 'N/A',
      interpretation: sec?.interpretation,
      conclusion: sec?.conclusion || mq?.conclusion || 'N/A',
    };
  });
}

export const AnovaAndModelQualitySection: React.FC<{
  models: ReportModelQuality[] | null | undefined;
  anova: ReportAnovaSection[] | null | undefined;
  factors?: ReportFactor[] | null;
  validationGateEnabled?: boolean;
}> = ({ models, anova, factors = [], validationGateEnabled = true }) => {
  const entries = buildReportQualityEntries(models, anova);
  const [selectedKey, setSelectedKey] = useState<string>(entries[0]?.key || '');
  const activeEntry = entries.find((e) => e.key === selectedKey) ?? entries[0];
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTabId>('metrics');

  const openGuide = (tab: GuideTabId) => {
    setGuideTab(tab);
    setGuideOpen(true);
  };

  return (
    <ReportSection
      number="5"
      title="ANOVA and Model Quality"
      headerAction={
        <button
          type="button"
          onClick={() => openGuide('metrics')}
          aria-label="Open ANOVA and Model Quality guide"
          className="no-print inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer"
        >
          <Info className="w-3.5 h-3.5" />
          Guide
        </button>
      }
    >
      {entries.length === 0 ? (
        <UnavailableNote />
      ) : (
        <div className="space-y-4">
          {!validationGateEnabled && (
            <p className="text-xs text-[var(--text-secondary)]">
              Model validation checks are disabled; experimental values are auto-filled (demo data).
            </p>
          )}
          <ModelQualitySummaryTable entries={entries} />

          {/* Screen-only tabs + selected response with 4 top tiles */}
          <div className="no-print space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {entries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setSelectedKey(entry.key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                    entry.key === activeEntry?.key
                      ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {entry.responseName}
                </button>
              ))}
            </div>
            {activeEntry && (
              <ModelQualityResponseDetail
                entry={activeEntry}
                showTopTiles
                onOpenGuide={openGuide}
              />
            )}
          </div>

          {/* Print-only: render all 5 responses sequentially */}
          <div className="print-only flex-col space-y-4">
            {entries.map((entry) => (
              <ModelQualityResponseDetail key={entry.key} entry={entry} showTopTiles />
            ))}
          </div>
        </div>
      )}

      <ModelQualityGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        initialTab={guideTab}
        factors={factors || []}
        sampleCoefficients={activeEntry?.coefficients}
        sampleResponseName={activeEntry?.responseName}
      />
    </ReportSection>
  );
};

/* ---------- Sign-Off Block ---------- */

export const SignOffSection: React.FC = () => (
  <ReportSection title="QA / RA Sign-Off">
    <ReportTable
      headers={['Role', 'Name', 'Signature', 'Date']}
      rows={[
        ['Prepared By (Process Chemistry / R&D)', '________________________', '________________', '____________'],
        ['Reviewed By (Quality Assurance)', '________________________', '________________', '____________'],
        ['Approved By (Regulatory Affairs)', '________________________', '________________', '____________'],
      ]}
    />
  </ReportSection>
);

export type { QbdDoeReport };
