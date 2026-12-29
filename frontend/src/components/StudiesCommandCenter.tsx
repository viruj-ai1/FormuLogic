import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FlaskConical,
  Layers,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { DoeStudy, Project, UnitOperation } from '../api/client';
import { Badge, Button, Card, StatCard, type BadgeTone } from './ui';
import { GuideButton } from '../guides/GuideButton';

function shortenDesignName(name: string): string {
  if (!name) return '';
  const match = name.match(/\(([^)]+)\)/);
  if (match) return match[1];
  if (name.length > 22) return `${name.slice(0, 20)}…`;
  return name;
}

function isStudyCompleted(study: DoeStudy): boolean {
  const st = (study.status || '').toLowerCase();
  return (
    study.design_approval_status === 'Approved' ||
    ['completed', 'analyzed', 'optimized'].some((k) => st.includes(k))
  );
}

function getStudyStage(study: DoeStudy): { stageName: string; pct: number } {
  const st = (study.status || '').toLowerCase();
  if (st.includes('optim') || st.includes('complet')) {
    return { stageName: 'Design Space & Optimization', pct: 100 };
  }
  if (st.includes('analy')) {
    return { stageName: 'Statistical Analysis', pct: 80 };
  }
  if (study.run_count && study.completed_runs != null && study.completed_runs > 0) {
    const ratio = Math.min(1, study.completed_runs / study.run_count);
    const pct = Math.round(45 + 30 * ratio);
    return {
      stageName: ratio >= 1 ? 'Lab Execution Complete' : `Lab Execution (${study.completed_runs}/${study.run_count})`,
      pct,
    };
  }
  if (study.design_approval_status === 'Approved') {
    return { stageName: 'Lab Execution', pct: 62 };
  }
  if (study.selected_design) {
    return { stageName: 'Matrix & Review', pct: 45 };
  }
  return { stageName: 'Plan Setup', pct: 24 };
}

function getStudyStatusBadge(study: DoeStudy): { label: string; tone: BadgeTone } {
  if (study.design_approval_status === 'Rejected') {
    return { label: 'Rejected', tone: 'danger' };
  }
  if (isStudyCompleted(study)) {
    return { label: 'Completed', tone: 'success' };
  }
  if (study.selected_design) {
    return { label: 'In Progress', tone: 'warning' };
  }
  return { label: 'Setup', tone: 'neutral' };
}

interface StudiesCommandCenterProps {
  studies: DoeStudy[];
  unitOps: UnitOperation[];
  project?: Project;
  onNewStudy: () => void;
  onOpenStudy: (
    study: DoeStudy,
    initialStep?: 'factors' | 'plan' | 'matrix' | 'analyze' | 'optimize'
  ) => void;
}

export const StudiesCommandCenter: React.FC<StudiesCommandCenterProps> = ({
  studies,
  unitOps,
  project,
  onNewStudy,
  onOpenStudy,
}) => {
  const [search, setSearch] = useState('');
  const [descExpanded, setDescExpanded] = useState(false);

  const uoMap = useMemo(() => {
    const m = new Map<number, UnitOperation>();
    unitOps.forEach((u) => m.set(u.id, u));
    return m;
  }, [unitOps]);

  const kpis = useMemo(() => {
    const completedStudies = studies.filter(isStudyCompleted);
    const completedDesignSpaces = completedStudies.length;
    const activeCount = studies.length - completedDesignSpaces;
    const totalRuns = studies.reduce(
      (sum, s) => sum + (Number(s.design_evaluation?.num_runs) || s.run_budget || 0),
      0
    );

    return { activeCount, completedDesignSpaces, totalRuns };
  }, [studies]);

  const filteredStudies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = studies.filter((s) => {
      if (!q) return true;
      const uoName = uoMap.get(s.unit_operation_id)?.name || '';
      return (
        s.name.toLowerCase().includes(q) ||
        s.objective.toLowerCase().includes(q) ||
        (s.selected_design || '').toLowerCase().includes(q) ||
        uoName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [studies, search, uoMap]);

  const descriptionText =
    project?.objective?.trim() ||
    'Command center for unit-operation DoE studies, matrices, statistical models, and design spaces.';

  const openPrimaryAction = (study: DoeStudy) => {
    if (isStudyCompleted(study)) {
      const st = (study.status || '').toLowerCase();
      onOpenStudy(study, st.includes('optim') ? 'optimize' : 'analyze');
    } else {
      onOpenStudy(study, study.selected_design ? 'matrix' : 'plan');
    }
  };

  return (
    <div className="space-y-4 animate-step-in">
      {/* Compact Merged Product & DoE Studies Header */}
      <Card padding="md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[var(--radius-lg)] bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] text-[var(--color-primary-text)] flex items-center justify-center shrink-0 mt-0.5">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-[var(--text-primary)] truncate">
                  {project ? `${project.name} · DoE Studies` : 'DoE Studies & Process Characterization'}
                </h1>
                {project && (
                  <>
                    <Badge tone="neutral">v{project.version}</Badge>
                    <Badge tone="primary">
                      {project.development_stage || project.scale}
                    </Badge>
                  </>
                )}
              </div>

              <div className="mt-1 flex items-baseline gap-2 min-w-0">
                <p
                  className={`text-xs text-[var(--text-secondary)] ${
                    descExpanded ? '' : 'truncate'
                  }`}
                >
                  {descriptionText}
                </p>
                {descriptionText.length > 72 && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="text-xs font-medium text-[var(--color-primary-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    {descExpanded ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <GuideButton guideId="doe-overview" ariaLabel="Open DoE Studies guide" />
            <Button variant="primary" size="md" onClick={onNewStudy} className="shrink-0">
              <Plus className="w-4 h-4" /> New DoE Study
            </Button>
          </div>
        </div>
      </Card>

      {/* Full-Row KPI Summary Cards */}
      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard
          label="Active Studies"
          value={kpis.activeCount}
          hint={`In progress (${studies.length} total)`}
          icon={<FlaskConical className="w-4 h-4" />}
          tone="primary"
        />

        <StatCard
          label="Completed Design Spaces"
          value={kpis.completedDesignSpaces}
          hint="Approved / analyzed"
          icon={<Sparkles className="w-4 h-4" />}
          tone="success"
        />

        <StatCard
          label="Total Lab Runs"
          value={kpis.totalRuns}
          hint="Across all study matrices"
          icon={<Layers className="w-4 h-4" />}
          tone="neutral"
        />
      </div>

      {/* Filter Bar + Study Cards / Table */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-start gap-2.5 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-[var(--radius-md)] p-2">
          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search studies, unit ops, designs..."
              className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-primary)] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {studies.length === 0 ? (
          <div className="bg-[var(--surface-subtle)] border border-dashed border-[var(--border)] rounded-[var(--radius-lg)] p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-10 h-10 rounded-[var(--radius-lg)] bg-[var(--surface-card)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center">
              <FlaskConical className="w-5 h-5" />
            </div>
            <p className="text-sm text-[var(--text-secondary)] max-w-md">
              No DoE studies yet. Create your first study to define factors, responses, and generate an experimental plan.
            </p>
            <Button variant="primary" size="md" onClick={onNewStudy}>
              Create First DoE Study
            </Button>
          </div>
        ) : filteredStudies.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
            No DoE studies match your current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredStudies.map((s) => {
              const uo = uoMap.get(s.unit_operation_id);
              const runCount = Number(s.design_evaluation?.num_runs) || s.run_budget;
              const shortDesign = shortenDesignName(s.selected_design);
              const stage = getStudyStage(s);
              const statusBadge = getStudyStatusBadge(s);
              const completed = isStudyCompleted(s);

              return (
                <Card
                  key={s.id}
                  interactive
                  padding="sm"
                  onClick={() => openPrimaryAction(s)}
                  className="group flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--color-primary-text)] transition-colors">
                            {s.name}
                          </h3>
                          <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {uo && <Badge tone="primary">{uo.name}</Badge>}
                          <Badge tone="neutral">{s.objective}</Badge>
                          <Badge tone="neutral" className="tabular-nums">
                            {shortDesign ? `${shortDesign} · ${runCount} Runs` : `Plan Pending · ~${runCount} Runs`}
                          </Badge>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--color-primary-text)] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                    </div>

                    {/* Current Stage Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-medium text-[var(--text-secondary)]">{stage.stageName}</span>
                        <span className="font-semibold text-[var(--color-primary-text)]">{stage.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                          style={{ width: `${stage.pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                      Workflow: <strong className="text-[var(--text-primary)]">{s.status}</strong>
                    </span>

                    {completed && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 opacity-95 group-hover:opacity-100 transition-opacity"
                      >
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openPrimaryAction(s)}
                        >
                          <BarChart3 className="w-3 h-3" /> View Results
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
