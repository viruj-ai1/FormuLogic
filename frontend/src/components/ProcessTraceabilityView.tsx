import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  Layers,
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

const ROLE_STYLES: Record<Exclude<CellRole, ''>, string> = {
  Forms: 'bg-amber-50 text-amber-800 border-amber-200/80',
  Controls: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  Purges: 'bg-sky-50 text-sky-800 border-sky-200/80',
  Monitors: 'bg-violet-50 text-violet-800 border-violet-200/80',
};

const ROLE_CYCLE: CellRole[] = ['', 'Forms', 'Controls', 'Purges', 'Monitors'];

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
  onMoveUnitOp?: (index: number, direction: -1 | 1) => void;
  onDeleteUnitOp?: (id: number) => void;
}

export const ProcessTraceabilityView: React.FC<ProcessTraceabilityViewProps> = ({
  project,
  unitOps,
  onNavigateTab,
  onMoveUnitOp,
  onDeleteUnitOp,
}) => {
  const [qtpps, setQtpps] = useState<QtppItem[]>([]);
  const [cqas, setCqas] = useState<CqaItem[]>([]);
  const [risks, setRisks] = useState<RiskAssessment[]>([]);
  const [studies, setStudies] = useState<DoeStudy[]>([]);
  const [paramsByUo, setParamsByUo] = useState<Record<number, ProcessParameter[]>>({});
  const [selectedUoId, setSelectedUoId] = useState<number | null>(unitOps[0]?.id ?? null);
  const [subTab, setSubTab] = useState<'pipeline' | 'matrix'>('pipeline');
  const [overrides, setOverrides] = useState<Record<string, CellRole>>(() => {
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

  const handleCycleCell = (cqaId: number, uoId: number, currentRole: CellRole) => {
    const key = `${cqaId}_${uoId}`;
    const idx = ROLE_CYCLE.indexOf(currentRole);
    const nextRole = ROLE_CYCLE[(idx + 1) % ROLE_CYCLE.length];
    const next = { ...overrides, [key]: nextRole };
    setOverrides(next);
    try {
      localStorage.setItem(`qbd_traceability_overrides_${project.id}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const cqaGroups = useMemo(() => {
    const qtppMap = new Map<number, QtppItem>();
    qtpps.forEach((q) => qtppMap.set(q.id, q));

    const groups: { qtppTitle: string; items: CqaItem[] }[] = [];
    const byQtpp = new Map<string, CqaItem[]>();

    cqas.forEach((c) => {
      const title = c.qtpp_id && qtppMap.has(c.qtpp_id)
        ? qtppMap.get(c.qtpp_id)!.quality_attribute
        : 'General / Unlinked CQAs';
      if (!byQtpp.has(title)) byQtpp.set(title, []);
      byQtpp.get(title)!.push(c);
    });

    byQtpp.forEach((items, qtppTitle) => groups.push({ qtppTitle, items }));
    return groups;
  }, [qtpps, cqas]);

  const uncoveredCqaIds = useMemo(() => {
    const uncovered = new Set<number>();
    cqas.forEach((cqa) => {
      const hasControl = unitOps.some((uo) => {
        const key = `${cqa.id}_${uo.id}`;
        const role = key in overrides ? overrides[key] : inferCellRole(cqa, uo, risks, studies);
        return role === 'Controls' || role === 'Purges';
      });
      if (!hasControl) uncovered.add(cqa.id);
    });
    return uncovered;
  }, [cqas, unitOps, overrides, risks, studies]);

  const selectedUo = unitOps.find((u) => u.id === selectedUoId) || unitOps[0];

  if (unitOps.length === 0) return null;

  return (
    <div className="space-y-4 mb-6">
      {/* 2-Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Process flow and traceability views"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100/90 p-1 border border-slate-200/80"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'pipeline'}
          onClick={() => setSubTab('pipeline')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            subTab === 'pipeline'
              ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/70'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Process Flow &amp; Stages</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold tabular-nums">
            {unitOps.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'matrix'}
          onClick={() => setSubTab('matrix')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            subTab === 'matrix'
              ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/70'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>QTPP–CQA Coverage Matrix</span>
          {cqas.length > 0 && (
            uncoveredCqaIds.size > 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-[10px] font-semibold tabular-nums">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                {uncoveredCqaIds.size} Uncontrolled
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                All Covered
              </span>
            )
          )}
        </button>
      </div>

      {/* Tab 1: Horizontal Connected Node Pipeline */}
      {subTab === 'pipeline' && (
      <div className="card-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Process Flow &amp; Traceability Pipeline
              </h3>
              <p className="text-xs text-slate-500">
                Click any unit operation node to inspect linked CQAs, local CPPs, and DoE status.
              </p>
            </div>
          </div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 tabular-nums">
            {unitOps.length} Connected Stages
          </span>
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
            const isSelected = selectedUo?.id === uo.id;

            return (
              <React.Fragment key={uo.id}>
                <button
                  type="button"
                  onClick={() => setSelectedUoId(uo.id)}
                  className={`card-interactive btn-press text-left flex-1 min-w-0 rounded-xl border p-4 cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/30 ring-4 ring-indigo-500/10 shadow-sm'
                      : 'border-slate-200/80 bg-white shadow-sm hover:border-indigo-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 tabular-nums shrink-0">
                        Stage {idx + 1}
                      </span>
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
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                          No DoE
                        </span>
                      )}
                    </div>

                    <div className="font-bold text-sm text-slate-900 mt-2.5 leading-snug">
                      {uo.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{uo.operation_type}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums pt-2.5 border-t border-slate-100 mt-auto">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                      {linkedCqaCount} CQAs
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-medium">
                      {cppCount || uoParams.length} CPPs
                    </span>
                  </div>
                </button>

                {idx < unitOps.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center shrink-0 text-slate-300">
                    <ArrowRight className="w-4 h-4 text-indigo-400" />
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
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 text-xs flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 tabular-nums">
                    Stage {selectedIdx + 1}
                  </span>
                  <span className="font-semibold text-sm text-slate-900">
                    {selectedUo.name}
                  </span>
                  <span className="text-xs text-slate-500 font-normal">
                    ({selectedUo.operation_type})
                  </span>
                </div>
                {selectedUo.description && (
                  <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                    {selectedUo.description}
                  </p>
                )}
                <div className="text-slate-600 tabular-nums">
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
                {!project.process_flow_approved && onMoveUnitOp && onDeleteUnitOp && (
                  <div className="inline-flex items-center gap-1 mr-1 pr-2 border-r border-slate-200">
                    <button
                      type="button"
                      onClick={() => onMoveUnitOp(selectedIdx, -1)}
                      disabled={selectedIdx <= 0}
                      className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move stage earlier"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveUnitOp(selectedIdx, 1)}
                      disabled={selectedIdx < 0 || selectedIdx >= unitOps.length - 1}
                      className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move stage later"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteUnitOp(selectedUo.id)}
                      className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove unit operation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('doe')}
                  className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer shadow-xs"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  Open DoE Studies
                </button>
              </div>
            </div>
          );
        })()}
      </div>
      )}

      {/* Tab 2: QTPP / CQA Coverage Matrix */}
      {subTab === 'matrix' && (
      <div className="card-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                QTPP / CQA Coverage Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Traceability across Master CQAs and Unit Operations. Click any cell to cycle status (Forms / Controls / Purges / Monitors).
              </p>
            </div>
          </div>

          {uncoveredCqaIds.size > 0 && cqas.length > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-semibold tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              {uncoveredCqaIds.size} {uncoveredCqaIds.size === 1 ? 'CQA has' : 'CQAs have'} no controlling unit operation
            </div>
          )}
        </div>

        {cqas.length === 0 ? (
          <div className="bg-slate-50/70 rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              Define your DS-QTPP &amp; Master CQAs first to populate the QTPP / CQA Coverage Matrix.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('qtpp')}
              className="btn-press px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Go to 2. DS-QTPP &amp; CQAs
            </button>
          </div>
        ) : (
          <div className="relative overflow-x-auto touch-pan-x rounded-xl border border-slate-200/90 bg-white shadow-[inset_-12px_0_16px_-14px_rgba(15,23,42,0.08)]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50/95 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="sticky left-0 z-20 bg-slate-50 py-2.5 pl-4 pr-3 min-w-[240px] border-r border-slate-200/80 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.06)]">
                    QTPP / Master CQA
                  </th>
                  {unitOps.map((uo, idx) => (
                    <th key={uo.id} className="py-2.5 px-3 text-center min-w-[130px]">
                      <div className="text-slate-800">{uo.name}</div>
                      <div className="text-[10px] font-normal text-slate-400 normal-case">
                        Stage {idx + 1}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cqaGroups.map((group) => (
                  <React.Fragment key={group.qtppTitle}>
                    <tr className="bg-slate-50/70">
                      <td
                        colSpan={1 + unitOps.length}
                        className="py-1.5 pl-4 pr-3 text-[11px] font-semibold text-indigo-800 uppercase tracking-wider"
                      >
                        QTPP · {group.qtppTitle}
                      </td>
                    </tr>
                    {group.items.map((cqa) => {
                      const isUncovered = uncoveredCqaIds.has(cqa.id);
                      return (
                        <tr
                          key={cqa.id}
                          className={`hover:bg-indigo-50/25 transition-colors ${
                            isUncovered ? 'bg-amber-50/35' : 'bg-white'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 py-2.5 pl-4 pr-3 border-r border-slate-200/80 shadow-[3px_0_6px_-3px_rgba(15,23,42,0.06)] ${
                              isUncovered ? 'bg-amber-50/95' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {cqa.attribute_name}
                              </span>
                              {isUncovered && (
                                <span
                                  title="No unit operation currently controls or purges this CQA"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200"
                                >
                                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                                  Uncontrolled
                                </span>
                              )}
                            </div>
                            {cqa.acceptance_criteria && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Target: {cqa.acceptance_criteria}
                              </div>
                            )}
                          </td>

                          {unitOps.map((uo) => {
                            const key = `${cqa.id}_${uo.id}`;
                            const role =
                              key in overrides
                                ? overrides[key]
                                : inferCellRole(cqa, uo, risks, studies);
                            return (
                              <td key={uo.id} className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleCycleCell(cqa.id, uo.id, role)}
                                  title="Click to cycle traceability role"
                                  className={`btn-press inline-flex items-center justify-center min-w-[78px] px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    role
                                      ? ROLE_STYLES[role]
                                      : 'bg-slate-50 text-slate-400 border-slate-200/70 hover:bg-slate-100'
                                  }`}
                                >
                                  {role || '—'}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
