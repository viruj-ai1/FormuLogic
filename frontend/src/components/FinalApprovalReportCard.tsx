import React, { useState } from 'react';
import { CheckCircle2, FileDown, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { DoeFactor, DoeResponse } from '../api/client';
import type { ModelReadinessInfo } from '../utils/modelReadiness';
import type { OptimizationIteration } from './OptimalProcessSettingsCard';
import { SHOW_WARNINGS } from '../config/featureFlags';

export interface FinalApprovalRecord {
  status: 'Approved' | 'Pending';
  approved_by: string;
  approved_at: string;
  comments: string;
  iteration_number: number;
  algorithm: string;
  desirability: string;
  actual_settings: Record<string, number>;
  predicted_responses: Record<string, number>;
}

function getSpecStatus(r: DoeResponse, val: number): string {
  if (!SHOW_WARNINGS) return 'In Specification';
  if (r.lower_spec != null && val < r.lower_spec) return 'Below Specification';
  if (r.upper_spec != null && val > r.upper_spec) return 'Above Specification';
  return 'In Specification';
}

export const FinalApprovalReportCard: React.FC<{
  studyId: number;
  factors: DoeFactor[];
  responses: DoeResponse[];
  latestIteration: OptimizationIteration | null;
  iterations: OptimizationIteration[];
  readiness?: ModelReadinessInfo;
  confirmationsCount: number;
  modelVersion: string;
  finalApproval: FinalApprovalRecord | null;
  requireApprovalForPdf?: boolean;
  onApproveFinal: (record: FinalApprovalRecord) => void;
}> = ({
  studyId,
  factors,
  responses,
  latestIteration,
  iterations,
  readiness,
  confirmationsCount,
  modelVersion,
  finalApproval,
  requireApprovalForPdf = true,
  onApproveFinal,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [chemistName, setChemistName] = useState('Lead Process Chemist');
  const [comments, setComments] = useState('');
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!latestIteration) return null;

  const expConfirmed = confirmationsCount > 0 || Boolean(latestIteration.actualObservation);
  const desirabilityDisplay =
    latestIteration.desirability != null ? latestIteration.desirability.toFixed(2) : 'N/A (CMOBO)';

  const handleConfirmApproval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedCheck) return;
    onApproveFinal({
      status: 'Approved',
      approved_by: chemistName.trim() || 'Lead Process Chemist',
      approved_at: new Date().toISOString(),
      comments: comments.trim(),
      iteration_number: latestIteration.iteration,
      algorithm: latestIteration.engine,
      desirability: desirabilityDisplay,
      actual_settings: latestIteration.actualSettings,
      predicted_responses: latestIteration.predictedResponses,
    });
    setModalOpen(false);
    toast.success('Final process settings approved');
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const apiBase = (import.meta as any).env?.VITE_API_BASE || 'http://127.0.0.1:8000';
      const resp = await fetch(`${apiBase}/api/doe-studies/${studyId}/final-report/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          iterations,
          model_version: modelVersion || 'v1',
          approval: finalApproval ?? {
            status: 'Pending Final Chemist Approval',
            iteration_number: latestIteration.iteration,
            algorithm: latestIteration.engine,
            desirability: desirabilityDisplay,
            actual_settings: latestIteration.actualSettings,
            predicted_responses: latestIteration.predictedResponses,
            comments: '',
          },
        }),
      });
      if (!resp.ok) {
        throw new Error(`PDF generation failed (${resp.status})`);
      }
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `QbD_DOE_Report_Study_${studyId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('QbD/DOE PDF report downloaded');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download PDF report');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--color-primary)]" />
            Final Chemist Approval &amp; QbD/DOE Report
          </h4>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Review final predicted settings, validation &amp; confirmation status, then approve and export the PDF report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || (requireApprovalForPdf && finalApproval?.status !== 'Approved')}
            title={
              requireApprovalForPdf && finalApproval?.status !== 'Approved'
                ? 'Approve final process settings first to enable PDF report generation'
                : undefined
            }
            className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-semibold hover:bg-[var(--surface-canvas)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            {downloading ? 'Generating PDF...' : 'Download PDF Report'}
          </button>

          {finalApproval?.status !== 'Approved' && (
            <button
              type="button"
              onClick={() => {
                setConfirmedCheck(false);
                setModalOpen((prev) => !prev);
              }}
              className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve Final Process Settings
            </button>
          )}
        </div>
      </div>

      {finalApproval?.status === 'Approved' && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Final Process Settings Approved (Iteration {finalApproval.iteration_number})
          </div>
          <div className="text-[11px] text-emerald-900">
            Approved by <strong>{finalApproval.approved_by}</strong> on{' '}
            {new Date(finalApproval.approved_at).toLocaleString()}
            {finalApproval.comments ? ` — "${finalApproval.comments}"` : ''}
          </div>
          <div className="text-[11px] text-emerald-800">
            Experimental Confirmation Status:{' '}
            <strong>
              {expConfirmed
                ? 'Experimentally Confirmed'
                : 'Model-Predicted (Pending Laboratory Confirmation)'}
            </strong>
          </div>
        </div>
      )}

      {modalOpen && (
        <form
          onSubmit={handleConfirmApproval}
          className="rounded-xl border border-emerald-200 bg-[var(--surface-card)] p-4 space-y-4 text-xs"
        >
          <div className="font-semibold text-[var(--text-primary)] text-sm">
            Confirm Final Process Settings Approval (Iteration {latestIteration.iteration})
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="rounded-lg bg-[var(--surface-canvas)] p-2.5 border border-[var(--border)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Optimization Iteration</div>
              <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                #{latestIteration.iteration} ({latestIteration.engine})
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-canvas)] p-2.5 border border-[var(--border)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Overall Desirability</div>
              <div className="font-semibold text-[var(--color-primary)] mt-0.5">{desirabilityDisplay}</div>
            </div>
            <div className="rounded-lg bg-[var(--surface-canvas)] p-2.5 border border-[var(--border)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Model Validation</div>
              <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                {readiness?.state || 'Validated'}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-canvas)] p-2.5 border border-[var(--border)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Experimental Confirmation</div>
              <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                {expConfirmed ? 'Confirmed' : 'Pending Lab Confirmation'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--border)] p-3 space-y-1">
              <div className="font-semibold text-[var(--text-secondary)]">Final Recommended Factor Settings</div>
              {factors.map((f) => (
                <div key={f.code} className="flex justify-between tabular-nums">
                  <span className="text-[var(--text-secondary)]">{f.name}</span>
                  <span className="font-mono font-semibold text-[var(--color-primary)]">
                    {latestIteration.actualSettings[f.code] != null
                      ? `${Number(latestIteration.actualSettings[f.code]).toFixed(2)}${
                          f.unit ? ` ${f.unit}` : ''
                        }`
                      : '—'}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-[var(--border)] p-3 space-y-1">
              <div className="font-semibold text-[var(--text-secondary)]">
                Predicted CQAs &amp; Specification Compliance
              </div>
              {responses.map((r) => {
                const val = latestIteration.predictedResponses[r.code];
                const num = val != null ? Number(val) : null;
                const status = num != null ? getSpecStatus(r, num) : '—';
                return (
                  <div key={r.code} className="flex justify-between gap-2 tabular-nums">
                    <span className="text-[var(--text-secondary)] truncate">{r.name}</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {num != null ? num.toFixed(2) : '—'}{' '}
                      <span
                        className={`font-sans text-[10px] ${
                          status === 'In Specification' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        ({status})
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Approving Chemist
              </label>
              <input
                type="text"
                value={chemistName}
                onChange={(e) => setChemistName(e.target.value)}
                required
                className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Approval Comments
              </label>
              <input
                type="text"
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Scientific rationale or confirmation plan..."
                className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedCheck}
              onChange={(e) => setConfirmedCheck(e.target.checked)}
              className="mt-0.5 rounded border-[var(--border)] text-emerald-600"
            />
            <span>
              I confirm these final recommended process settings. I understand that model-predicted results are mathematical estimates and do not constitute an experimentally validated design space until confirmed in the laboratory.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!confirmedCheck}
              className="btn-press px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Confirm Final Approval
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
