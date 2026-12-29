import { ModalShell } from './ui/Modal';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowUpDown,
  Download,
  Filter,
  Search,
} from 'lucide-react';
import { api, type DoeFactor, type DoeResponse, type DoeRun, type DoeStudy } from '../api/client';
import { appendStudyActivity } from './StudyAuditDrawer';
import { sanitizeNumericInput } from './ui/NumericInput';
import { downloadXlsx, formatIsoDate, formatStudySlug } from '../utils/exportXlsx';

function getCodedLevelBadgeClass(codedVal: unknown): string {
  const num = Number(codedVal);
  if (!Number.isFinite(num)) {
    return 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]';
  }
  if (Math.abs(num) > 1.0001) {
    return 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]';
  }
  if (Math.abs(num - 1) < 0.0001) {
    return 'bg-amber-50 text-amber-800 border-amber-200/80';
  }
  if (Math.abs(num + 1) < 0.0001) {
    return 'bg-sky-50 text-sky-800 border-sky-200/80';
  }
  if (Math.abs(num) < 0.0001) {
    return 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]';
  }
  return 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]';
}

const EXPORT_EXCEL_BUTTON_CLASS =
  'btn-press inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white border border-[#2F6FB5] text-[#2F6FB5] text-xs font-semibold font-[inherit] hover:bg-[#EAF2FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FB5]/50 focus-visible:ring-offset-1 transition-colors cursor-pointer';

interface ExperimentMatrixTableProps {
  selectedStudy: DoeStudy;
  runs: DoeRun[];
  factors: DoeFactor[];
  showCoded: boolean;
  setShowCoded: (v: boolean) => void;
}

export const ExperimentMatrixTable: React.FC<ExperimentMatrixTableProps> = ({
  selectedStudy,
  runs,
  factors,
  showCoded,
  setShowCoded,
}) => {
  const [search, setSearch] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'run_order' | 'standard_order'>('run_order');
  const [onlyCenterPoints, setOnlyCenterPoints] = useState(false);

  const hasMultipleBlocks = useMemo(
    () => new Set(runs.map((r) => r.block_id)).size > 1,
    [runs]
  );

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...runs]
      .filter((r) => {
        if (onlyCenterPoints && !r.is_center_point) return false;
        if (!q) return true;
      
  const handleClearAll = () => {
    setConfirmClearOpen(false);
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
          r.run_identifier.toLowerCase().includes(q) ||
          r.block_id.toLowerCase().includes(q) ||
          (r.instructions || '').toLowerCase().includes(q) ||
          String(r.run_order).includes(q) ||
          String(r.standard_order).includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'run_order' ? a.run_order - b.run_order : a.standard_order - b.standard_order
      );
  }, [runs, search, sortBy, onlyCenterPoints]);

  const handleExportExcel = () => {
    const headers = [
      'Run ID',
      'StdOrder',
      'Run Order',
      'Block',
      ...factors.map((f) => `${f.name}${f.unit ? ` (${f.unit})` : ''}`),
      'Notes',
    ];
    const body = filteredRuns.map((r) => [
      r.run_identifier,
      Number(r.standard_order),
      Number(r.run_order),
      r.block_id,
      ...factors.map((f) => {
        const raw = r.actual_values[f.code];
        const num = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(num) ? num : (raw ?? '');
      }),
      r.instructions || '',
    ]);
    downloadXlsx(
      `${formatStudySlug(selectedStudy.name)}_experimental-matrix_${formatIsoDate()}.xlsx`,
      'Experimental Matrix',
      headers,
      body
    );
    toast.success('Experimental matrix exported (.xlsx)', {
      description: `${filteredRuns.length} runs exported.`,
    });
  };

  const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
    <div className="card-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Step 11 · Experimental Matrix ({runs.length} Runs)
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Color-coded factor levels (-1 blue · 0 slate · +1 amber · axial violet) with pinned Run ID and Std Order columns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className={EXPORT_EXCEL_BUTTON_CLASS}
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Compact Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-canvas)] border border-[var(--border)] rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter runs, blocks, notes..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-card)] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Airtable-Grade Grid */}
      <div className="relative overflow-auto touch-pan-x max-h-[520px] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] shadow-[inset_-12px_0_16px_-14px_rgba(15,23,42,0.12)]">
        <table className="w-full text-xs text-left border-collapse tabular-nums">
          <thead className="sticky top-0 z-20 bg-[var(--surface-canvas)] backdrop-blur-sm border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            <tr>
              <th className="sticky left-0 z-30 bg-[var(--surface-canvas)] py-2.5 pl-3.5 pr-3 w-[124px] min-w-[124px] border-r border-[var(--border)]">
                Run ID
              </th>
              <th className="sticky left-[124px] z-30 bg-[var(--surface-canvas)] py-2.5 px-3 w-[84px] min-w-[84px] border-r border-[var(--border)] shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)]">
                StdOrder
              </th>
              {hasMultipleBlocks && (
                <th className="py-2.5 px-3 whitespace-nowrap">Block</th>
              )}
              {factors.map((f) => (
                <th key={f.id} className="py-2.5 px-3 whitespace-nowrap">
                  <span>{f.code}</span>{' '}
                  <span className="font-normal text-[var(--text-secondary)] normal-case">
                    ({f.name}
                    {f.unit ? `, ${f.unit}` : ''})
                  </span>
                </th>
              ))}
              <th className="py-2.5 px-3 min-w-[180px]">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filteredRuns.map((r) => {
              const rowBg = 'bg-[var(--surface-card)]';
              const stickyBg = 'bg-[var(--surface-card)]';
              const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
                <tr
                  key={r.id}
                  className={`group ${rowBg} hover:bg-[var(--color-primary-soft)] transition-colors`}
                >
                  <td
                    className={`sticky left-0 z-10 ${stickyBg} group-hover:bg-[var(--color-primary-soft)] py-2.5 pl-3.5 pr-3 font-semibold text-[var(--text-primary)] border-r border-[var(--border)] transition-colors`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{r.run_identifier}</span>
                    </div>
                  </td>
                  <td
                    className={`sticky left-[124px] z-10 ${stickyBg} group-hover:bg-[var(--color-primary-soft)] py-2.5 px-3 text-[var(--text-secondary)] border-r border-[var(--border)] shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)] transition-colors`}
                  >
                    #{r.standard_order}
                  </td>
                  {hasMultipleBlocks && (
                    <td className="py-2.5 px-3">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                        {r.block_id}
                      </span>
                    </td>
                  )}
                  {factors.map((f) => {
                    const codedVal = r.coded_values[f.code];
                    const displayVal = r.actual_values[f.code];
                    const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
                      <td key={f.id} className="py-2 px-3">
                        <span
                          className={`inline-flex items-center justify-center min-w-[54px] px-2 py-0.5 rounded-md border font-mono text-xs font-medium ${getCodedLevelBadgeClass(
                            codedVal
                          )}`}
                        >
                          {displayVal}
                        </span>
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-[var(--text-secondary)]">{r.instructions || '—'}</td>
                </tr>
              );
            })}
            {filteredRuns.length === 0 && (
              <tr>
                <td
                  colSpan={5 + factors.length}
                  className="py-8 text-center text-xs text-[var(--text-secondary)]"
                >
                  No runs match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface ExecutionDataTableProps {
  selectedStudy: DoeStudy;
  runs: DoeRun[];
  factors?: DoeFactor[];
  responses: DoeResponse[];
  onRefreshStudy: (study: DoeStudy) => void;
}

export const ExecutionDataTable: React.FC<ExecutionDataTableProps & {
  onValuesSaved?: (meta: { saved_at: string; data_hash: string; completed_runs: number; total_runs: number }) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}> = ({
  selectedStudy,
  runs,
  responses,
  onRefreshStudy,
  onValuesSaved,
  onDirtyChange,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'run_order' | 'standard_order'>('run_order');
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});
  const [draftObs, setDraftObs] = useState<Record<number, string>>({});
  const [cellErrors, setCellErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const unsavedCount = Object.keys(draftResponses).length + Object.keys(draftObs).length;

  useEffect(() => {
    onDirtyChange?.(unsavedCount > 0);
  }, [unsavedCount, onDirtyChange]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('doe:unsaved-changes', {
        detail: { studyId: selectedStudy.id, count: unsavedCount, clearedAll: unsavedCount > 0 && Object.values(draftResponses).length > 0 && Object.values(draftResponses).every((v) => v.trim() === "") },
      })
    );
  }, [selectedStudy.id, unsavedCount]);

  useEffect(() => {
    if (unsavedCount === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [unsavedCount]);

  // Reset drafts when switching study
  useEffect(() => {
    setDraftResponses({});
    setDraftObs({});
    setCellErrors({});
    setLastSavedAt(null);
  }, [selectedStudy.id]);

  const completedRunsCount = useMemo(() => {
    const respCodes = responses.map((r) => r.code);
    if (respCodes.length === 0) return 0;
    return runs.filter((r) =>
      respCodes.every((code) => {
        const val = r.response_values?.[code];
        return val !== null && val !== undefined && val !== '';
      })
    ).length;
  }, [runs, responses]);

  const handleDiscard = () => {
    setDraftResponses({});
    setDraftObs({});
    setCellErrors({});
  };

  useEffect(() => {
    if (unsavedCount === 0 || saving) return;
    if (Object.values(draftResponses).some((v) => v.trim() === "")) return;
    const timer = window.setTimeout(() => {
      void handleSaveValues();
    }, 1200);
    const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return () => window.clearTimeout(timer);
  }, [unsavedCount, saving, draftResponses, draftObs]);

  useEffect(() => {
    if (unsavedCount === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [unsavedCount]);

  const handleSaveValues = async () => {
    if (unsavedCount === 0 || saving) return;
    const updatesByRun = new Map<
      number,
      { run_id: number; response_values?: Record<string, string | number>; observations?: string }
    >();

    for (const [key, rawVal] of Object.entries(draftResponses)) {
      const [runIdStr, code] = key.split(':');
      const runId = Number(runIdStr);
      const entry = updatesByRun.get(runId) ?? { run_id: runId };
      entry.response_values = { ...(entry.response_values || {}), [code]: rawVal.trim() };
      updatesByRun.set(runId, entry);
    }
    for (const [runIdStr, obs] of Object.entries(draftObs)) {
      const runId = Number(runIdStr);
      const entry = updatesByRun.get(runId) ?? { run_id: runId };
      entry.observations = obs;
      updatesByRun.set(runId, entry);
    }

    setSaving(true);
    setCellErrors({});
    try {
      const result = await api.saveStudyValues(selectedStudy.id, Array.from(updatesByRun.values()));
      setDraftResponses({});
      setDraftObs({});
      setCellErrors({});
      setLastSavedAt(result.saved_at);
      appendStudyActivity(selectedStudy.id, {
        action: 'Values Saved',
        actor: 'Scientist',
        detail: `${updatesByRun.size} run(s) updated · ${result.completed_runs}/${result.total_runs} runs complete`,
      });
      await onRefreshStudy(selectedStudy);
      toast.success('Values saved', {
        description: `${result.completed_runs} of ${result.total_runs} runs complete.`,
      });
      onValuesSaved?.(result);
    } catch (err: any) {
      const detail = err?.detail || err?.data?.detail;
      const errorsList: { run_id: number; code?: string; message: string }[] =
        detail?.cell_errors || [];
      if (errorsList.length > 0) {
        const nextErrors: Record<string, string> = {};
        for (const ce of errorsList) {
          if (ce.code) nextErrors[`${ce.run_id}:${ce.code}`] = ce.message;
        }
        setCellErrors(nextErrors);
        toast.error('Please fix invalid values before saving', {
          description: `${errorsList.length} cell(s) failed validation.`,
        });
      } else {
        toast.error(err?.message || 'Failed to save values');
      }
    } finally {
      setSaving(false);
    }
  };

  const hasMultipleBlocks = useMemo(
    () => new Set(runs.map((r) => r.block_id)).size > 1,
    [runs]
  );

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...runs]
      .filter((r) => {
        if (!q) return true;
        return r.run_identifier.toLowerCase().includes(q);
      })
      .sort((a, b) =>
        sortBy === 'run_order' ? a.run_order - b.run_order : a.standard_order - b.standard_order
      );
  }, [runs, search, sortBy]);

  const handleExportExcel = () => {
    const headers = [
      'Run',
      ...responses.map((resp) => `${resp.name || resp.code}${resp.unit ? ` (${resp.unit})` : ''}`),
      'Observations',
    ];
    const body = filteredRuns.map((r) => [
      r.run_identifier,
      ...responses.map((resp) => {
        const raw = r.response_values[resp.code];
        if (raw === null || raw === undefined || raw === '') return '';
        const num = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(num) ? num : raw;
      }),
      r.observations,
    ]);
    downloadXlsx(
      `${formatStudySlug(selectedStudy.name)}_execution-data_${formatIsoDate()}.xlsx`,
      'Execution Data',
      headers,
      body
    );
    toast.success('Execution data exported (.xlsx)', {
      description: `${filteredRuns.length} runs exported.`,
    });
  };

  const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
    <div className="card-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Step 12 · Experiment Execution &amp; Data Validation
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Record inline response measurements. Click Save Values to apply your changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={runs.length === 0}
            className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-rose-600 disabled:opacity-50 cursor-pointer"
          >
            Clear All
          </button>
          <ModalShell
            open={confirmClearOpen}
            onClose={() => setConfirmClearOpen(false)}
            labelledBy="clear-all-modal-title"
            size="sm"
          >
            <div className="p-6 space-y-4">
              <h3 id="clear-all-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
                Clear all entered values?
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Are you sure you want to clear all {runs.length * responses.length} entered values? This only clears the grid on screen until you press Save Values.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-white text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>
          </ModalShell>
          <button
            type="button"
            onClick={handleExportExcel}
            className={EXPORT_EXCEL_BUTTON_CLASS}
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Compact Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-canvas)] border border-[var(--border)] rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search run number..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-card)] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSortBy((s) => (s === 'run_order' ? 'standard_order' : 'run_order'))
            }
            className="btn-press min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            {sortBy === 'run_order' ? 'Order: Randomized' : 'Order: Standard'}
          </button>
        </div>
      </div>

      {selectedStudy.dataset_locked && (
        <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900">
          <strong>Dataset Locked:</strong> Editing response measurements will prompt for an audit change reason.
        </div>
      )}

      {/* Airtable-Grade Execution Grid */}
      <div className="relative overflow-auto touch-pan-x max-h-[540px] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] shadow-[inset_-12px_0_16px_-14px_rgba(15,23,42,0.12)]">
        <table className="w-full text-xs text-left border-collapse tabular-nums">
          <thead className="sticky top-0 z-20 bg-[var(--surface-canvas)] backdrop-blur-sm border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            <tr>
              <th className="sticky left-0 z-30 bg-[var(--surface-canvas)] py-2.5 pl-3.5 pr-3 w-[124px] min-w-[124px] border-r border-[var(--border)] shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)]">
                Run
              </th>
              {responses.map((resp) => (
                <th
                  key={resp.id}
                  title={resp.name}
                  className="py-2.5 px-3 min-w-[140px] max-w-[180px] align-top"
                >
                  <div className="whitespace-nowrap text-[var(--text-secondary)]">
                    {resp.code}{' '}
                    {resp.unit && (
                      <span className="font-normal text-[var(--text-secondary)] normal-case">({resp.unit})</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[var(--text-secondary)] normal-case tracking-normal leading-tight line-clamp-2">
                    {resp.name}
                  </div>
                </th>
              ))}
              <th className="py-2.5 px-3 min-w-[160px]">Observations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filteredRuns.map((r) => {
              const isOutlier = r.outlier_flag || r.run_status === 'Excluded';
              const rowBg = isOutlier
                ? 'bg-rose-50/20 opacity-60'
                : 'bg-[var(--surface-card)]';
              const stickyBg = isOutlier
                ? 'bg-rose-50/60'
                : 'bg-[var(--surface-card)]';
              const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
                <tr
                  key={r.id}
                  className={`group ${rowBg} hover:bg-[var(--color-primary-soft)] transition-colors`}
                >
                  <td
                    className={`sticky left-0 z-10 ${stickyBg} group-hover:bg-[var(--color-primary-soft)] py-2.5 pl-3.5 pr-3 font-semibold text-[var(--text-primary)] border-r border-[var(--border)] transition-colors`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={
                          isOutlier ? 'line-through decoration-rose-500/70 text-[var(--text-secondary)]' : ''
                        }
                      >
                        {r.run_identifier}
                      </span>
                      {isOutlier && (
                        <span
                          title={r.exclusion_reason || 'Excluded from model'}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 line-through decoration-rose-400"
                        >
                          Outlier
                        </span>
                      )}
                    </div>
                  </td>
                  {responses.map((resp) => {
                    const cellKey = `${r.id}:${resp.code}`;
                    const isDirty = Object.prototype.hasOwnProperty.call(draftResponses, cellKey);
                    const cellErr = cellErrors[cellKey];
                    const savedVal = r.response_values[resp.code];
                    const displayVal = isDirty
                      ? draftResponses[cellKey]
                      : savedVal !== null && savedVal !== undefined
                      ? String(savedVal)
                      : '';
                    const handleClearAll = () => {
    const nextResp: Record<string, string> = {};
    const nextObs: Record<number, string> = {};
    for (const run of runs) {
      for (const resp of responses) {
        nextResp[`${run.id}:${resp.code}`] = '';
      }
      nextObs[run.id] = '';
    }
    setDraftResponses(nextResp);
    setDraftObs(nextObs);
    setCellErrors({});
  };

  return (
                      <td key={resp.id} className="py-2 px-3 align-top">
                        <div className="relative inline-flex items-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`${r.run_identifier} ${resp.code} measurement`}
                            value={displayVal}
                            onChange={(e) => {
                              const cleaned = sanitizeNumericInput(e.target.value, {
                                allowNegative: !/%|ppm/i.test(resp.unit || ''),
                                allowDecimal: true,
                              });
                              const savedStr =
                                savedVal !== null && savedVal !== undefined ? String(savedVal) : '';
                              setDraftResponses((prev) => {
                                const next = { ...prev };
                                if (cleaned === savedStr) delete next[cellKey];
                                else next[cellKey] = cleaned;
                                return next;
                              });
                              if (cellErr) {
                                setCellErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[cellKey];
                                  return next;
                                });
                              }
                            }}
                            onPaste={(e) => {
                              e.preventDefault();
                              const pasted = e.clipboardData.getData('text');
                              const cleaned = sanitizeNumericInput(pasted, {
                                allowNegative: !/%|ppm/i.test(resp.unit || ''),
                                allowDecimal: true,
                              });
                              const savedStr =
                                savedVal !== null && savedVal !== undefined ? String(savedVal) : '';
                              setDraftResponses((prev) => {
                                const next = { ...prev };
                                if (cleaned === savedStr) delete next[cellKey];
                                else next[cellKey] = cleaned;
                                return next;
                              });
                            }}
                            className={`min-h-[44px] sm:min-h-0 w-32 sm:w-28 rounded-lg border py-2 sm:py-1.5 pl-2.5 text-right font-mono text-sm sm:text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                              cellErr
                                ? 'border-rose-500 bg-rose-50/70'
                                : isDirty
                                ? 'border-amber-400 bg-amber-50/70'
                                : 'border-[var(--border)] bg-[var(--surface-card)]'
                            } ${resp.unit ? 'pr-10' : 'pr-2.5'}`}
                          />
                          {resp.unit && (
                            <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-[var(--text-secondary)]">
                              {resp.unit}
                            </span>
                          )}
                        </div>
                        {cellErr && (
                          <div className="mt-1 text-[10px] text-rose-600 leading-tight max-w-[140px]">
                            {cellErr}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-2 px-3 align-top">
                    <input
                      value={Object.prototype.hasOwnProperty.call(draftObs, r.id) ? draftObs[r.id] : r.observations ?? ''}
                      aria-label={`${r.run_identifier} observations`}
                      onChange={(e) => {
                        const val = e.target.value;
                        const savedObs = r.observations ?? '';
                        setDraftObs((prev) => {
                          const next = { ...prev };
                          if (val === savedObs) delete next[r.id];
                          else next[r.id] = val;
                          return next;
                        });
                      }}
                      placeholder="Notes..."
                      className={`min-h-[44px] sm:min-h-0 w-44 sm:w-40 rounded-lg border px-2.5 py-2 sm:py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                        Object.prototype.hasOwnProperty.call(draftObs, r.id)
                          ? 'border-amber-400 bg-amber-50/70'
                          : 'border-[var(--border)] bg-[var(--surface-card)]'
                      }`}
                    />
                  </td>
                </tr>
              );
            })}
            {filteredRuns.length === 0 && (
              <tr>
                <td
                  colSpan={6 + responses.length}
                  className="py-8 text-center text-xs text-[var(--text-secondary)]"
                >
                  No runs match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Sticky Save Values Bar */}
      <div className="sticky bottom-0 z-30 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-card)]/95 backdrop-blur-sm px-4 py-3 shadow-sm">
        <div className="text-xs">
          {unsavedCount > 0 ? (
            <span className="font-semibold text-amber-700">
              Unsaved changes ({unsavedCount} {unsavedCount === 1 ? 'cell' : 'cells'})
            </span>
          ) : (
            <span className="text-[var(--text-secondary)]">
              {lastSavedAt
                ? `Last saved: ${new Date(lastSavedAt).toLocaleTimeString()} · `
                : ''}
              {completedRunsCount}/{runs.length} runs complete
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {unsavedCount > 0 && (
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="btn-press inline-flex items-center px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-50"
            >
              Discard changes
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveValues}
            disabled={unsavedCount === 0 || saving}
            className="btn-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Values'}
          </button>
        </div>
      </div>
    </div>
  );
};
