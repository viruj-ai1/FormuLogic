import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  api,
  type CqaItem,
  type DoeStudy,
  type ProcessParameter,
  type Project,
  type QtppItem,
  type RiskAssessment,
  type UnitOperation,
} from '../api/client';

type CellRole = 'Forms' | 'Controls' | 'Purges' | 'Monitors' | '';



function inferCellRole(
  cqa: CqaItem,
  uo: UnitOperation,
  risks: RiskAssessment[],
  studies: DoeStudy[]
): CellRole {
  const matchingRisks = risks.filter(
    (r) => r.unit_operation_id === uo.id && r.cqa_id === cqa.id
  );
  if (matchingRisks.length === 0) return '';

  const opLower = `${uo.operation_type} ${uo.name}`.toLowerCase();
  const hasHighRisk = matchingRisks.some((r) =>
    (r.risk_priority_decision || '').toLowerCase().includes('high')
  );
  const hasDoe = studies.some((s) => s.unit_operation_id === uo.id && Boolean(s.selected_design));

  if (opLower.includes('extract') || opLower.includes('crystall') || opLower.includes('filtrat') || opLower.includes('purif') || opLower.includes('wash')) {
    return 'Purges';
  }
  if (hasDoe || hasHighRisk || opLower.includes('dry') || opLower.includes('mill')) {
    return opLower.includes('react') && !hasDoe ? 'Forms' : 'Controls';
  }
  if (opLower.includes('react') || opLower.includes('synth')) {
    return 'Forms';
  }
  return 'Monitors';
}

interface ProcessTraceabilityViewProps {
  project: Project;
  unitOps: UnitOperation[];
  onNavigateTab: (tab: 'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report') => void;
  onAddUnitOp?: () => void;
  onMoveUnitOp?: (index: number, direction: -1 | 1) => void;
  onDeleteUnitOp?: (id: number) => void;
}

export const ProcessTraceabilityView: React.FC<ProcessTraceabilityViewProps> = ({
  project,
  unitOps,
  onNavigateTab,
  onAddUnitOp,
  onMoveUnitOp,
  onDeleteUnitOp,
}) => {
  const [, setQtpps] = useState<QtppItem[]>([]);
  const [cqas, setCqas] = useState<CqaItem[]>([]);
  const [risks, setRisks] = useState<RiskAssessment[]>([]);
  const [studies, setStudies] = useState<DoeStudy[]>([]);
  const [paramsByUo, setParamsByUo] = useState<Record<number, ProcessParameter[]>>({});
  const [selectedUoId, setSelectedUoId] = useState<number | null>(unitOps[0]?.id ?? null);
  const [overrides] = useState<Record<string, CellRole>>(() => {
    try {
      const raw = localStorage.getItem(`qbd_traceability_overrides_${project.id}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let cancelled = false;
    const loadTraceability = async () => {
      try {
        const [qList, cList, rList, sList, ...pLists] = await Promise.all([
          api.listQtpp(project.product_id),
          api.listCqas(project.product_id),
          api.listRiskAssessments(project.id),
          api.listDoeStudies(project.id),
          ...unitOps.map((u) => api.listParameters(u.id)),
        ]);
        if (cancelled) return;
        setQtpps(qList);
        setCqas(cList);
        setRisks(rList);
        setStudies(sList);
        const map: Record<number, ProcessParameter[]> = {};
        unitOps.forEach((u, i) => {
          map[u.id] = pLists[i] || [];
        });
        setParamsByUo(map);
        if (!selectedUoId && unitOps.length > 0) {
          setSelectedUoId(unitOps[0].id);
        }
      } catch {
        // ignore transient errors
      }
    };
    loadTraceability();

  return () => {
      cancelled = true;
    };
  }, [project.id, project.product_id, unitOps, selectedUoId]);

  const selectedUo = unitOps.find((u) => u.id === selectedUoId) ?? unitOps[0] ?? null;

  return (
    <div className="space-y-4 mb-6">
      {/* 2-Tab Navigation Bar */}
      {/* Tab 1: Horizontal Connected Node Pipeline */}
      <div className="card-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Process Flow &amp; Traceability Pipeline
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Click any unit operation node to inspect linked CQAs, local CPPs, and DoE status.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] tabular-nums">
              {unitOps.length} Connected Stages
            </span>
            {onAddUnitOp && (
              <button
                type="button"
                onClick={onAddUnitOp}
                className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Unit Operation
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch gap-2.5">
          {unitOps.map((uo, idx) => {
            const uoParams = paramsByUo[uo.id] || [];
            const cppCount = uoParams.filter((p) =>
              (p.current_classification || '').toLowerCase().includes('cpp')
            ).length;
            const linkedCqaCount = new Set([
              ...risks.filter((r) => r.unit_operation_id === uo.id && r.cqa_id).map((r) => r.cqa_id!),
              ...cqas
                .filter((cqa) => {
                  const key = `${cqa.id}_${uo.id}`;
                  const role = key in overrides ? overrides[key] : inferCellRole(cqa, uo, risks, studies);
                  return Boolean(role);
                })
                .map((cqa) => cqa.id),
            ]).size;
            const uoStudies = studies.filter((s) => s.unit_operation_id === uo.id);
            const activeStudy = uoStudies[0];
            const isSelected = (selectedUoId ?? unitOps[0]?.id) === uo.id;
            const lastWorkedStudy = [...studies].sort((a, b) => (new Date(b.created_at || 0).getTime() || 0) - (new Date(a.created_at || 0).getTime() || 0))[0];
            const isLastWorked = lastWorkedStudy?.unit_operation_id === uo.id;


  return (
              <React.Fragment key={uo.id}>
                <button
                  type="button"
                  onClick={() => setSelectedUoId(uo.id)}
                  className={`card-interactive btn-press text-left flex-1 min-w-0 rounded-xl border p-4 cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] ring-4 ring-[var(--color-primary)] shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-card)] shadow-sm hover:border-[var(--color-primary-border)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] tabular-nums shrink-0">
                        Stage {idx + 1}
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {isLastWorked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-[#4A5F7A] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                            Last worked
                          </span>
                        )}
                        {activeStudy?.selected_design ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            DoE Ready
                          </span>
                        ) : activeStudy ? (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 shrink-0">
                            DoE Draft
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] shrink-0">
                            No DoE
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="font-bold text-sm text-[var(--text-primary)] mt-2.5 leading-snug">
                      {uo.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-1">{uo.operation_type}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums pt-2.5 border-t border-[var(--border)] mt-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                      {linkedCqaCount} CQAs
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-medium">
                      {cppCount || uoParams.length} CPPs
                    </span>
                  </div>
                </button>

                {idx < unitOps.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                    <ArrowRight className="w-4 h-4 text-[var(--color-primary)]" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Selected Stage Quick Inspector */}
        {selectedUo && (() => {
          const selectedIdx = unitOps.findIndex((u) => u.id === selectedUo.id);

  return (
            <div className="rounded-xl bg-[var(--surface-canvas)] border border-[var(--border)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 text-xs flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] tabular-nums">
                    Stage {selectedIdx + 1}
                  </span>
                  <span className="font-semibold text-sm text-[var(--text-primary)]">
                    {selectedUo.name}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] font-normal">
                    ({selectedUo.operation_type})
                  </span>
                </div>
                {selectedUo.description && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                    {selectedUo.description}
                  </p>
                )}
                <div className="text-[var(--text-secondary)] tabular-nums">
                  Parameters defined: <strong>{(paramsByUo[selectedUo.id] || []).length}</strong> ·
                  Risk assessments:{' '}
                  <strong>
                    {risks.filter((r) => r.unit_operation_id === selectedUo.id).length}
                  </strong>{' '}
                  · DOE studies:{' '}
                  <strong>
                    {studies.filter((s) => s.unit_operation_id === selectedUo.id).length}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onMoveUnitOp && onDeleteUnitOp && (
                  <div className="inline-flex items-center gap-1 mr-1 pr-2 border-r border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => onMoveUnitOp(selectedIdx, -1)}
                      disabled={selectedIdx <= 0}
                      className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-30 cursor-pointer"
                      title="Move stage earlier"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveUnitOp(selectedIdx, 1)}
                      disabled={selectedIdx < 0 || selectedIdx >= unitOps.length - 1}
                      className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-30 cursor-pointer"
                      title="Move stage later"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteUnitOp(selectedUo.id)}
                      className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove unit operation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('doe')}
                  className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer shadow-xs"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  Open DoE Studies
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
