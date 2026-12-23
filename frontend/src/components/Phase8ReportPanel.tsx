import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { apiFetch } from '../services/api';
import type { QbdDoeReport } from '../types/report';
import { CardGridSkeleton, ErrorBanner } from './ui';
import {
  AnovaAndModelQualitySection,
  CoverBlock,
  CqaDerivationSection,
  DesignAndRationaleSection,
  OptimalSettingsSection,
  QtppSection,
  SignOffSection,
} from './report/ReportSections';
import { ENABLE_MODEL_VALIDATION_GATE } from '../config/featureFlags';

export const Phase8ReportPanel: React.FC<{ projectId: number }> = ({ projectId }) => {
  const [report, setReport] = useState<QbdDoeReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch<QbdDoeReport>(`/api/reports/qbd-doe?project_id=${projectId}`)
      .then((rep) => setReport(rep))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load report'))
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <CardGridSkeleton count={3} columns="grid-cols-1" />;
  }
  if (error || !report) {
    return <ErrorBanner message={error || 'Report unavailable'} onRetry={load} />;
  }

  const cqaItems = report.cqa ?? report.cqa_derivation;
  const runRows = report.run_matrix ?? report.runs;

  return (
    <div className="space-y-6">
      <div className="print-report-sheet card-surface p-6 sm:p-8 space-y-6">
        {/* Screen-only toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border)] no-print">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[var(--color-primary)]" />
              Step 15 · QA / RA Report Preview &amp; Print-Ready View
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Formatted for regulatory &amp; QA review—sidebars and controls hide automatically when printing or saving to PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:bg-[var(--color-primary-hover)] cursor-pointer shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>

        {/* Print-only running header */}
        <div className="print-only justify-between border-b border-[var(--border)] pb-1 text-xs text-[var(--text-secondary)]">
          <span>{report.meta.project_name} · v{report.meta.version}</span>
          <span>DoE and QbD Platform · QA / RA Report</span>
        </div>

        <CoverBlock meta={report.meta} />

        {/* Section 1: QTPP */}
        <QtppSection qtpp={report.qtpp} />

        {/* Section 2: CQA */}
        <CqaDerivationSection cqas={cqaItems} />

        {/* Section 3: Chosen DoE Design and Rationale */}
        <DesignAndRationaleSection
          design={report.design}
          factors={report.factors}
          responses={report.responses}
          runs={runRows}
        />

        {/* Section 4: Optimal Settings for Best-Quality API */}
        <OptimalSettingsSection
          opt={report.optimal_settings}
          bayesian={report.bayesian_optimization}
          factors={report.factors}
          responses={report.responses}
        />

        {/* Section 5: ANOVA and Model Quality */}
        <AnovaAndModelQualitySection
          models={report.model_quality}
          anova={report.anova}
          factors={report.factors}
          validationGateEnabled={(report.meta as any)?.validation_gate_enabled ?? ENABLE_MODEL_VALIDATION_GATE}
        />

        {/* Draft watermark/banner on every page when not Approved */}
        {report.meta.status !== 'Approved' && (
          <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-center text-xs font-bold tracking-wider text-amber-800 uppercase print:fixed print:top-2 print:left-0 print:right-0 print:z-50 print:bg-amber-50/90">
            DRAFT - NOT FOR REGULATORY SUBMISSION
          </div>
        )}

        <SignOffSection />

        {/* Print-only running footer */}
        <div className="print-only justify-between border-t border-[var(--border)] pt-2 text-xs text-[var(--text-secondary)]">
          <span>
            Status: {report.meta.status} · v{report.meta.version} · Project ID:{' '}
            {report.meta.project_id ?? 'N/A'} · Software: {report.meta.software_version ?? '1.0.0'} ·
            Seed: {report.meta.design_seed ?? 'N/A'}
          </span>
          <span>QA / RA Controlled Document</span>
        </div>
      </div>
    </div>
  );
};
