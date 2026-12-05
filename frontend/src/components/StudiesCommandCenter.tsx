import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Copy,
  FlaskConical,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Table,
} from 'lucide-react';
import type { DoeStudy, UnitOperation } from '../api/client';

function shortenDesignName(name: string): string {
  if (!name) return '';
  const match = name.match(/\(([^)]+)\)/);
  if (match) return match[1];
  if (name.length > 22) return `${name.slice(0, 20)}…`;
  return name;
}

function estimateWorkflowProgress(study: DoeStudy): { stepLabel: string; pct: number } {
  const st = (study.status || '').toLowerCase();
  if (st.includes('optim') || st.includes('complet')) {
    return { stepLabel: 'Steps 27–30 · Design Space', pct: 100 };
  }
  if (st.includes('analy')) {
    return { stepLabel: 'Steps 20–26 · Analysis', pct: 80 };
  }
  if (study.design_approval_status === 'Approved') {
    return { stepLabel: 'Steps 17–19 · Execution', pct: 62 };
  }
  if (study.selected_design) {
    return { stepLabel: 'Steps 13–16 · Matrix & Review', pct: 45 };
  }
  return { stepLabel: 'Steps 9–11 · Plan Setup', pct: 24 };
}

interface StudiesCommandCenterProps {
  studies: DoeStudy[];
  unitOps: UnitOperation[];
  onNewStudy: () => void;
  onOpenStudy: (study: DoeStudy, initialStep?: 'factors' | 'plan' | 'matrix') => void;
  onDuplicateStudy: (study: DoeStudy) => Promise<void>;
}

export const StudiesCommandCenter: React.FC<StudiesCommandCenterProps> = ({
  studies,
  unitOps,
  onNewStudy,
  onOpenStudy,
  onDuplicateStudy,
}) => {
  const [filterPill, setFilterPill] = useState<'All' | 'Screening' | 'Optimization' | 'Completed'>('All');
  const [search, setSearch] = useState('');
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);

  const uoMap = useMemo(() => {
    const m = new Map<number, UnitOperation>();
    unitOps.forEach((u) => m.set(u.id, u));
    return m;
  }, [unitOps]);

  const kpis = useMemo(() => {
    const activeCount = studies.length;
    const completedDesignSpaces = studies.filter(
      (s) =>
        s.design_approval_status === 'Approved' ||
        ['completed', 'analyzed', 'optimized'].some((k) => (s.status || '').toLowerCase().includes(k))
    ).length;
    const totalRuns = studies.reduce(
      (sum, s) => sum + (Number(s.design_evaluation?.num_runs) || s.run_budget || 0),
      0
    );
    const openGaps = studies.filter(
      (s) => !s.selected_design || s.design_approval_status === 'Rejected' || s.design_approval_status === 'Pending'
    ).length;

    return { activeCount, completedDesignSpaces, totalRuns, openGaps };
  }, [studies]);

  const filteredStudies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studies.filter((s) => {
      if (filterPill === 'Screening' && (s.objective || '').toLowerCase() !== 'screening') {
        return false;
      }
      if (filterPill === 'Optimization' && (s.objective || '').toLowerCase() !== 'optimization') {
        return false;
      }
      if (filterPill === 'Completed') {
        const isDone =
          s.design_approval_status === 'Approved' ||
          ['completed', 'analyzed', 'optimized'].some((k) => (s.status || '').toLowerCase().includes(k));
        if (!isDone) return false;
      }
      if (!q) return true;
      const uoName = uoMap.get(s.unit_operation_id)?.name || '';
      return (
        s.name.toLowerCase().includes(q) ||
        s.objective.toLowerCase().includes(q) ||
        (s.selected_design || '').toLowerCase().includes(q) ||
        uoName.toLowerCase().includes(q)
      );
    });
  }, [studies, filterPill, search, uoMap]);

  return (
    <div className="space-y-6 animate-step-in">
      {/* Header */}
      <div className="card-surface overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500" />
        <div className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                DOE Studies &amp; Process Characterization
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Command center for unit-operation DOE studies, matrices, statistical models, and design spaces.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNewStudy}
            className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold cursor-pointer shadow-sm shadow-indigo-500/20"
          >
            <Plus className="w-4 h-4" /> New DOE Study
          </button>
        </div>
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
        <div className="card-surface p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Active Studies</div>
            <div className="text-2xl font-bold text-slate-900 mt-0.5">{kpis.activeCount}</div>
            <div className="text-[11px] text-indigo-600 font-medium mt-0.5">
              {unitOps.length} unit {unitOps.length === 1 ? 'operation' : 'operations'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Completed Design Spaces</div>
            <div className="text-2xl font-bold text-emerald-700 mt-0.5">
              {kpis.completedDesignSpaces}
            </div>
            <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
              Approved / analyzed
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Total Lab Runs</div>
            <div className="text-2xl font-bold text-slate-900 mt-0.5">{kpis.totalRuns}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Across all study matrices</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Open Quality Gaps</div>
            <div className="text-2xl font-bold text-amber-700 mt-0.5">{kpis.openGaps}</div>
            <div className="text-[11px] text-amber-700 font-medium mt-0.5">
              Pending design or approval
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar + Study Cards */}
      <div className="card-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Screening', 'Optimization', 'Completed'] as const).map((pill) => {
              const active = filterPill === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setFilterPill(pill)}
                  className={`btn-press px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search studies, unit ops, designs..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {studies.length === 0 ? (
          <div className="bg-slate-50/70 border border-dashed border-slate-300 rounded-xl p-10 text-center flex flex-col items-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-500 flex items-center justify-center">
              <FlaskConical className="w-5 h-5" />
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              No DOE studies yet. Create your first study to define factors, responses, and generate an experimental plan.
            </p>
            <button
              type="button"
              onClick={onNewStudy}
              className="btn-press px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer shadow-xs"
            >
              Create First DOE Study
            </button>
          </div>
        ) : filteredStudies.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No DOE studies match your current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredStudies.map((s) => {
              const uo = uoMap.get(s.unit_operation_id);
              const runCount = Number(s.design_evaluation?.num_runs) || s.run_budget;
              const shortDesign = shortenDesignName(s.selected_design);
              const progress = estimateWorkflowProgress(s);

              return (
                <div
                  key={s.id}
                  onClick={() => onOpenStudy(s)}
                  className="card-interactive group rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm hover:border-indigo-300 cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                          {s.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {uo && (
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                              {uo.name}
                            </span>
                          )}
                          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/70">
                            {s.objective}
                          </span>
                          {shortDesign ? (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 tabular-nums">
                              {shortDesign} · {runCount} Runs
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 tabular-nums">
                              Plan Pending · ~{runCount} Runs
                            </span>
                          )}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                    </div>

                    {/* Mini 30-Step Workflow Progress Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="font-medium text-slate-500">{progress.stepLabel}</span>
                        <span className="font-semibold text-indigo-700">{progress.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
                          style={{ width: `${progress.pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick-Action Hover Buttons */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Status: <strong className="text-slate-600">{s.status}</strong>
                    </span>

                    <div className="flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => onOpenStudy(s, s.selected_design ? 'matrix' : 'plan')}
                        className="btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-semibold hover:bg-indigo-100 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Resume
                      </button>
                      {s.selected_design && (
                        <button
                          type="button"
                          onClick={() => onOpenStudy(s, 'matrix')}
                          className="btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 text-[11px] font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          <Table className="w-3 h-3" /> View Matrix
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={duplicatingId === s.id}
                        onClick={async () => {
                          setDuplicatingId(s.id);
                          try {
                            await onDuplicateStudy(s);
                          } finally {
                            setDuplicatingId(null);
                          }
                        }}
                        className="btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-slate-600 border border-slate-200 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        {duplicatingId === s.id ? 'Copying…' : 'Duplicate'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
