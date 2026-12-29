import React, { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles, Target } from 'lucide-react';
import type { DoeFactor, DoeResponse } from '../api/client';
import {
  getReadinessBadgeClasses,
  type ModelReadinessInfo,
} from '../utils/modelReadiness';
import { SHOW_WARNINGS } from '../config/featureFlags';

export interface MonteCarloSummary {
  simulations: number;
  acceptable_outcomes: number;
  failures: number;
  probability_of_success: number;
}

export interface OptimizationIteration {
  iteration: number;
  engine: 'Derringer–Suich' | 'CMOBO';
  timestamp: string;
  status: 'Proposed' | 'Accepted' | 'Superseded';
  modelUpdated: boolean;
  modelNote: string;
  modelVersion?: string;
  feedbackTarget?: string;
  feedbackReason?: string;
  desirability?: number;
  actualSettings: Record<string, number>;
  codedSettings: Record<string, number>;
  predictedResponses: Record<string, number>;
  predictedStds?: Record<string, number>;
  actualObservation?: {
    batchId?: string;
    factors: Record<string, number>;
    responses: Record<string, number>;
  };
  cmoboCandidates?: any[];
}

export const OptimalProcessSettingsCard: React.FC<{
  factors: DoeFactor[];
  responses: DoeResponse[];
  solutions: any[];
  snapping: boolean;
  error: string;
  hasFittedModels: boolean;
  readiness?: ModelReadinessInfo;
  onFindOptimal: () => void;
}> = ({
  factors,
  responses,
  solutions,
  snapping,
  error,
  hasFittedModels,
  readiness,
  onFindOptimal,
}) => {
  const prerequisitesMet =
    (readiness ? readiness.canOptimize : hasFittedModels) &&
    factors.length > 0 &&
    responses.length > 0;

  const [unsavedCount, setUnsavedCount] = useState(0);
  const [clearedAll, setClearedAll] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number; clearedAll?: boolean }>).detail;
      setUnsavedCount(detail?.count ?? 0);
      setClearedAll(Boolean(detail?.clearedAll));
    };
    window.addEventListener('doe:unsaved-changes', handler);
    return () => window.removeEventListener('doe:unsaved-changes', handler);
  }, []);

  const best = solutions.length > 0 ? solutions[0] : null;
  const activeActualSettings: Record<string, number> = best?.actual_settings ?? {};
  const activePredictedResponses: Record<string, number> = best?.predicted_responses ?? {};

  return (
    <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Target className="w-5 h-5 text-[var(--color-primary)]" />
              Optimal Process Settings
            </h3>
            {readiness && !readiness.hasValidationWarning && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getReadinessBadgeClasses(
                  readiness.state
                )}`}
              >
                {readiness.state}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Recommended factor settings from Derringer–Suich multi-response desirability optimization.
          </p>
          {unsavedCount > 0 && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              You have unsaved changes in Step 12 ({unsavedCount} cells). Results use the last saved values.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onFindOptimal}
            disabled={snapping || !prerequisitesMet}
            className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {snapping ? 'Finding Optimal...' : 'Find Optimal Settings'}
          </button>
        </div>
      </div>

      {(!prerequisitesMet || !hasFittedModels) && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
            readiness?.state === 'Model Not Reliable'
              ? 'border-rose-200/80 bg-rose-50/70 text-rose-950'
              : 'border-amber-200/80 bg-amber-50/70 text-amber-950'
          }`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              readiness?.state === 'Model Not Reliable' ? 'text-rose-600' : 'text-amber-600'
            }`}
          />
          <div>
            <div className="font-semibold">
              {readiness ? readiness.state : 'Complete model fitting before running optimization.'}
            </div>
            <div className="mt-0.5 opacity-90">
              {readiness
                ? readiness.summaryMessage
                : 'Complete model fitting before running optimization.'}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Optimization notice</div>
            <div className="text-amber-900/90 mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {clearedAll ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-6 text-center text-xs text-[var(--text-secondary)]">
          No values entered in Step 12 — enter and save response values to compute optimal settings.
        </div>
      ) : !best ? (
        prerequisitesMet ? (
          <p className="text-xs text-[var(--text-secondary)] py-2">
            Click <strong>Find Optimal Settings</strong> to compute model-predicted optimal operating conditions.
          </p>
        ) : null
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. Recommended Factor Settings */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <div className="bg-[var(--surface-canvas)] px-3.5 py-2 border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)]">
              Recommended Factor Settings
            </div>
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="py-2 px-3.5">Factor</th>
                  <th className="py-2 px-3.5 text-right">Recommended Value</th>
                  <th className="py-2 px-3.5 text-right">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {factors.map((f) => {
                  const val = activeActualSettings[f.code];
                  return (
                    <tr key={f.id}>
                      <td className="py-2.5 px-3.5 font-medium text-[var(--text-secondary)]">{f.name}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-[var(--color-primary)]">
                        {val !== undefined ? Number(val).toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-[var(--text-secondary)]">
                        {f.unit || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 2. Predicted Response Results */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <div className="bg-[var(--surface-canvas)] px-3.5 py-2 border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)]">
              Predicted Response Results
            </div>
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="py-2 px-3.5">Response</th>
                  <th className="py-2 px-3.5 text-right">Predicted Value</th>
                  <th className="py-2 px-3.5 text-right">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {responses.map((r) => {
                  const rawPred = activePredictedResponses[r.code];
                  const numPred = rawPred != null ? Number(rawPred) : null;
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3.5 font-medium text-[var(--text-secondary)]">{r.name}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-[var(--text-primary)]">
                        {numPred != null ? numPred.toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-[var(--text-secondary)]">
                        {r.unit || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
