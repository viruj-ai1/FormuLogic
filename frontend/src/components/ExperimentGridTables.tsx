import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  Filter,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, type DoeFactor, type DoeResponse, type DoeRun, type DoeStudy } from '../api/client';
import { appendStudyActivity } from './StudyAuditDrawer';

function getCodedLevelBadgeClass(codedVal: unknown): string {
  const num = Number(codedVal);
  if (!Number.isFinite(num)) {
    return 'bg-slate-100 text-slate-700 border-slate-200/70';
  }
  if (Math.abs(num) > 1.0001) {
    return 'bg-violet-50 text-violet-800 border-violet-200/80';
  }
  if (Math.abs(num - 1) < 0.0001) {
    return 'bg-amber-50 text-amber-800 border-amber-200/80';
  }
  if (Math.abs(num + 1) < 0.0001) {
    return 'bg-sky-50 text-sky-800 border-sky-200/80';
  }
  if (Math.abs(num) < 0.0001) {
    return 'bg-slate-100 text-slate-700 border-slate-200/80';
  }
  return 'bg-indigo-50 text-indigo-700 border-indigo-200/70';
}

function downloadExcelCompatibleCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
) {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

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
  const [sortBy, setSortBy] = useState<'run_order' | 'standard_order'>('run_order');
  const [onlyCenterPoints, setOnlyCenterPoints] = useState(false);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...runs]
      .filter((r) => {
        if (onlyCenterPoints && !r.is_center_point) return false;
        if (!q) return true;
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
      'Run Order',
      'Std Order',
      'Block',
      'Center Point',
      ...factors.map((f) => `${f.code} (${f.name}${f.unit ? `, ${f.unit}` : ''})`),
      'Notes',
    ];
    const body = filteredRuns.map((r) => [
      r.run_identifier,
      r.run_order,
      r.standard_order,
      r.block_id,
      r.is_center_point ? 'Yes' : 'No',
      ...factors.map((f) => (showCoded ? r.coded_values[f.code] : r.actual_values[f.code])),
      r.instructions,
    ]);
    downloadExcelCompatibleCsv(
      `${selectedStudy.name.replace(/\s+/g, '_')}_Matrix.csv`,
      headers,
      body
    );
    toast.success('Data exported to Excel (.csv)', {
      description: `${filteredRuns.length} runs exported.`,
    });
  };

  return (
    <div className="card-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Step 15 · Experimental Matrix ({runs.length} Runs)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Color-coded factor levels (-1 blue · 0 slate · +1 amber · axial violet) with pinned Run ID and Std Order columns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/doe-studies/${selectedStudy.id}/export-csv`}
            onClick={() => toast.success('CSV export started')}
            className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Compact Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter runs, blocks, notes..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyCenterPoints((v) => !v)}
            className={`btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              onlyCenterPoints
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Filter className="w-3 h-3" />
            Center Points Only
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSortBy((s) => (s === 'run_order' ? 'standard_order' : 'run_order'))
            }
            className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
            {sortBy === 'run_order' ? 'Order: Randomized' : 'Order: Standard'}
          </button>

          <button
            type="button"
            onClick={() => setShowCoded(!showCoded)}
            className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50 text-xs font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {showCoded ? 'Viewing: Coded (-1/+1)' : 'Viewing: Actual Units'}
          </button>
        </div>
      </div>

      {/* Airtable-Grade Grid */}
      <div className="relative overflow-auto touch-pan-x max-h-[520px] rounded-xl border border-slate-200/90 bg-white shadow-[inset_-12px_0_16px_-14px_rgba(15,23,42,0.12)]">
        <table className="w-full text-xs text-left border-collapse tabular-nums">
          <thead className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="sticky left-0 z-30 bg-slate-50 py-2.5 pl-3.5 pr-3 w-[124px] min-w-[124px] border-r border-slate-200/70">
                Run ID
              </th>
              <th className="sticky left-[124px] z-30 bg-slate-50 py-2.5 px-3 w-[84px] min-w-[84px] border-r border-slate-200/90 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)]">
                StdOrder
              </th>
              <th className="py-2.5 px-3 whitespace-nowrap">Run Order</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Block</th>
              {factors.map((f) => (
                <th key={f.id} className="py-2.5 px-3 whitespace-nowrap">
                  <span>{f.code}</span>{' '}
                  <span className="font-normal text-slate-400 normal-case">
                    ({f.name}
                    {f.unit ? `, ${f.unit}` : ''})
                  </span>
                </th>
              ))}
              <th className="py-2.5 px-3 min-w-[180px]">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRuns.map((r) => {
              const rowBg = r.is_center_point ? 'bg-emerald-50/25' : 'bg-white';
              const stickyBg = r.is_center_point ? 'bg-emerald-50/50' : 'bg-white';
              return (
                <tr
                  key={r.id}
                  className={`group ${rowBg} hover:bg-indigo-50/35 transition-colors`}
                >
                  <td
                    className={`sticky left-0 z-10 ${stickyBg} group-hover:bg-indigo-50/70 py-2.5 pl-3.5 pr-3 font-semibold text-slate-900 border-r border-slate-200/70 transition-colors`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{r.run_identifier}</span>
                      {r.is_center_point && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          Center
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    className={`sticky left-[124px] z-10 ${stickyBg} group-hover:bg-indigo-50/70 py-2.5 px-3 text-slate-500 border-r border-slate-200/90 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)] transition-colors`}
                  >
                    #{r.standard_order}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-700">{r.run_order}</td>
                  <td className="py-2.5 px-3">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                      {r.block_id}
                    </span>
                  </td>
                  {factors.map((f) => {
                    const codedVal = r.coded_values[f.code];
                    const displayVal = showCoded ? codedVal : r.actual_values[f.code];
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
                  <td className="py-2.5 px-3 text-slate-500">{r.instructions || '—'}</td>
                </tr>
              );
            })}
            {filteredRuns.length === 0 && (
              <tr>
                <td
                  colSpan={5 + factors.length}
                  className="py-8 text-center text-xs text-slate-500"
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

export const ExecutionDataTable: React.FC<ExecutionDataTableProps> = ({
  selectedStudy,
  runs,
  responses,
  onRefreshStudy,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'run_order' | 'standard_order'>('run_order');
  const localResponsesRef = useRef<Record<number, Record<string, number | string>>>({});

  useEffect(() => {
    const next: Record<number, Record<string, number | string>> = {};
    for (const run of runs) {
      next[run.id] = { ...(run.response_values || {}) };
    }
    localResponsesRef.current = next;
  }, [runs]);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...runs]
      .filter((r) => {
        if (statusFilter !== 'All' && r.run_status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.run_identifier.toLowerCase().includes(q) ||
          (r.batch_id || '').toLowerCase().includes(q) ||
          (r.operator || '').toLowerCase().includes(q) ||
          (r.observations || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'run_order' ? a.run_order - b.run_order : a.standard_order - b.standard_order
      );
  }, [runs, search, statusFilter, sortBy]);

  const handleExportExcel = () => {
    const headers = [
      'Run ID',
      'Std Order',
      'Run Order',
      'Batch ID',
      'Operator',
      'Status',
      ...responses.map((resp) => `${resp.code}${resp.unit ? ` (${resp.unit})` : ''}`),
      'Observations',
    ];
    const body = filteredRuns.map((r) => [
      r.run_identifier,
      r.standard_order,
      r.run_order,
      r.batch_id,
      r.operator,
      r.run_status,
      ...responses.map((resp) => r.response_values[resp.code] ?? ''),
      r.observations,
    ]);
    downloadExcelCompatibleCsv(
      `${selectedStudy.name.replace(/\s+/g, '_')}_Execution_Data.csv`,
      headers,
      body
    );
    toast.success('Execution data exported to Excel (.csv)', {
      description: `${filteredRuns.length} runs exported.`,
    });
  };

  return (
    <div className="card-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Step 17–19 · Experiment Execution &amp; Data Validation
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Record batch/operator metadata and inline response measurements. Changes auto-save on blur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/doe-studies/${selectedStudy.id}/export-csv`}
            onClick={() => toast.success('CSV export started')}
            className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Compact Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search run, batch, operator..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by run status"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Failed / Aborted">Failed / Aborted</option>
            <option value="Excluded">Excluded</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSortBy((s) => (s === 'run_order' ? 'standard_order' : 'run_order'))
            }
            className="btn-press min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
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
      <div className="relative overflow-auto touch-pan-x max-h-[540px] rounded-xl border border-slate-200/90 bg-white shadow-[inset_-12px_0_16px_-14px_rgba(15,23,42,0.12)]">
        <table className="w-full text-xs text-left border-collapse tabular-nums">
          <thead className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="sticky left-0 z-30 bg-slate-50 py-2.5 pl-3.5 pr-3 w-[124px] min-w-[124px] border-r border-slate-200/70">
                Run
              </th>
              <th className="sticky left-[124px] z-30 bg-slate-50 py-2.5 px-3 w-[84px] min-w-[84px] border-r border-slate-200/90 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)]">
                StdOrder
              </th>
              <th className="py-2.5 px-3">Batch ID</th>
              <th className="py-2.5 px-3">Operator</th>
              <th className="py-2.5 px-3">Status</th>
              {responses.map((resp) => (
                <th
                  key={resp.id}
                  title={resp.name}
                  className="py-2.5 px-3 min-w-[140px] max-w-[180px] align-top"
                >
                  <div className="whitespace-nowrap text-slate-700">
                    {resp.code}{' '}
                    {resp.unit && (
                      <span className="font-normal text-slate-400 normal-case">({resp.unit})</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-500 normal-case tracking-normal leading-tight line-clamp-2">
                    {resp.name}
                  </div>
                </th>
              ))}
              <th className="py-2.5 px-3 min-w-[160px]">Observations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRuns.map((r) => {
              const isOutlier = r.outlier_flag || r.run_status === 'Excluded';
              const rowBg = isOutlier
                ? 'bg-rose-50/20 opacity-60'
                : r.is_center_point
                  ? 'bg-emerald-50/25'
                  : 'bg-white';
              const stickyBg = isOutlier
                ? 'bg-rose-50/60'
                : r.is_center_point
                  ? 'bg-emerald-50/50'
                  : 'bg-white';
              return (
                <tr
                  key={r.id}
                  className={`group ${rowBg} hover:bg-indigo-50/35 transition-colors`}
                >
                  <td
                    className={`sticky left-0 z-10 ${stickyBg} group-hover:bg-indigo-50/70 py-2.5 pl-3.5 pr-3 font-semibold text-slate-900 border-r border-slate-200/70 transition-colors`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={
                          isOutlier ? 'line-through decoration-rose-500/70 text-slate-500' : ''
                        }
                      >
                        {r.run_identifier}
                      </span>
                      {r.is_center_point && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          Center
                        </span>
                      )}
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
                  <td
                    className={`sticky left-[124px] z-10 ${stickyBg} group-hover:bg-indigo-50/70 py-2.5 px-3 text-slate-500 border-r border-slate-200/90 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.08)] transition-colors`}
                  >
                    #{r.standard_order}
                  </td>
                  <td className="py-2 px-3">
                    <input
                      defaultValue={r.batch_id}
                      aria-label={`${r.run_identifier} batch ID`}
                      onBlur={async (e) => {
                        if (e.target.value !== r.batch_id) {
                          try {
                            await api.updateDoeRun(r.id, { batch_id: e.target.value });
                            onRefreshStudy(selectedStudy);
                          } catch (err: any) {
                            toast.error(err?.message || `Failed to save batch ID for ${r.run_identifier}`);
                          }
                        }
                      }}
                      placeholder="Batch"
                      className="min-h-[44px] sm:min-h-0 w-28 sm:w-24 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 sm:py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      defaultValue={r.operator}
                      aria-label={`${r.run_identifier} operator`}
                      onBlur={async (e) => {
                        if (e.target.value !== r.operator) {
                          try {
                            await api.updateDoeRun(r.id, { operator: e.target.value });
                            onRefreshStudy(selectedStudy);
                          } catch (err: any) {
                            toast.error(err?.message || `Failed to save operator for ${r.run_identifier}`);
                          }
                        }
                      }}
                      placeholder="Operator"
                      className="min-h-[44px] sm:min-h-0 w-28 sm:w-24 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 sm:py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <select
                      value={r.run_status}
                      aria-label={`${r.run_identifier} status`}
                      onChange={async (e) => {
                        try {
                          await api.updateDoeRun(r.id, { run_status: e.target.value });
                          onRefreshStudy(selectedStudy);
                        } catch (err: any) {
                          toast.error(err?.message || `Failed to update status for ${r.run_identifier}`);
                        }
                      }}
                      className={`min-h-[44px] sm:min-h-0 rounded-lg border px-2.5 py-2 sm:py-1.5 text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        r.run_status === 'Completed'
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                          : r.run_status === 'Failed / Aborted' || r.run_status === 'Excluded'
                            ? 'border-rose-200 bg-rose-50/70 text-rose-800'
                            : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <option>Pending</option>
                      <option>Completed</option>
                      <option>Failed / Aborted</option>
                      <option>Excluded</option>
                    </select>
                  </td>
                  {responses.map((resp) => (
                    <td key={resp.id} className="py-2 px-3">
                      <div className="relative inline-flex items-center">
                        <input
                          type="number"
                          step="any"
                          inputMode="decimal"
                          aria-label={`${r.run_identifier} ${resp.code} measurement`}
                          defaultValue={r.response_values[resp.code] ?? ''}
                          onBlur={async (e) => {
                            const raw = e.target.value;
                            const currentMap = localResponsesRef.current[r.id] || r.response_values || {};
                            if (raw === '' || Number(raw) === currentMap[resp.code]) return;
                            let reason = '';
                            if (selectedStudy.dataset_locked) {
                              const inputReason = window.prompt(
                                `Dataset is locked. Enter a reason for updating ${r.run_identifier} (${resp.code}):`,
                                'Lab data entry correction'
                              );
                              if (!inputReason || !inputReason.trim()) {
                                e.target.value = currentMap[resp.code] != null ? String(currentMap[resp.code]) : '';
                                toast.error('Change reason is required when dataset is locked.');
                                return;
                              }
                              reason = inputReason.trim();
                            }
                            const prevVal = currentMap[resp.code];
                            const mergedResponses = { ...currentMap, [resp.code]: Number(raw) };
                            localResponsesRef.current[r.id] = mergedResponses;
                            try {
                              await api.updateDoeRun(r.id, {
                                response_values: mergedResponses,
                                change_reason: reason,
                              });
                              appendStudyActivity(selectedStudy.id, {
                                action: `${r.run_identifier} Updated`,
                                actor: r.operator || 'Scientist',
                                detail: reason || undefined,
                                diffs: [
                                  {
                                    label: resp.code,
                                    before: `${prevVal ?? '—'}${resp.unit ? ` ${resp.unit}` : ''}`,
                                    after: `${raw}${resp.unit ? ` ${resp.unit}` : ''}`,
                                  },
                                ],
                              });
                              onRefreshStudy(selectedStudy);
                            } catch (err: any) {
                              localResponsesRef.current[r.id] = currentMap;
                              toast.error(err?.message || `Failed to save ${r.run_identifier} ${resp.code}`);
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-0 w-32 sm:w-28 rounded-lg border border-slate-200/90 bg-white py-2 sm:py-1.5 pl-2.5 text-right font-mono text-sm sm:text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            resp.unit ? 'pr-10' : 'pr-2.5'
                          }`}
                        />
                        {resp.unit && (
                          <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-slate-400">
                            {resp.unit}
                          </span>
                        )}
                      </div>
                    </td>
                  ))}
                  <td className="py-2 px-3">
                    <input
                      defaultValue={r.observations}
                      aria-label={`${r.run_identifier} observations`}
                      onBlur={async (e) => {
                        if (e.target.value !== r.observations) {
                          try {
                            await api.updateDoeRun(r.id, { observations: e.target.value });
                          } catch (err: any) {
                            toast.error(err?.message || `Failed to save notes for ${r.run_identifier}`);
                          }
                        }
                      }}
                      placeholder="Notes..."
                      className="min-h-[44px] sm:min-h-0 w-44 sm:w-40 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 sm:py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    />
                  </td>
                </tr>
              );
            })}
            {filteredRuns.length === 0 && (
              <tr>
                <td
                  colSpan={6 + responses.length}
                  className="py-8 text-center text-xs text-slate-500"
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
