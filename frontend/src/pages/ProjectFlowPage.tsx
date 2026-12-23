import React, { useEffect, useState } from 'react';
import {
  Plus,
  GitBranch,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type DoeStudy, type Product, type Project, type UnitOperation, type UnitOperationTemplate } from '../api/client';
import { QtppCqaPanel, CmaCppPanel, RiskAssessmentPanel } from '../components/Phase2Tabs';
import { Phase3DoePanel } from '../components/Phase3DoePanel';
import { Phase8ReportPanel } from '../components/Phase8ReportPanel';
import { GuideButton } from '../guides/GuideButton';
import { ProcessTraceabilityView } from '../components/ProcessTraceabilityView';
import { Badge, CardGridSkeleton, ConfirmDialog, EmptyState, ErrorBanner } from '../components/ui';
import { ModalFooter, ModalHeader, ModalShell } from '../components/ui/Modal';

interface ProjectFlowPageProps {
  project: Project;
  product?: Product | null;
  projects?: Project[];
  onSelectProject?: (project: Project) => void;
  onProjectCreated?: (project: Project) => void;
  onProjectDeleted?: (projectId: number) => void;
  onProjectUpdated: (project: Project) => void;
  initialTab?: 'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report';
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const ProjectFlowPage: React.FC<ProjectFlowPageProps> = ({
  project,
  product,
  projects = [],
  onSelectProject,
  onProjectCreated,
  onProjectDeleted,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report'>(initialTab ?? 'flow');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [newProjForm, setNewProjForm] = useState({
    name: '',
    development_stage: 'Process development',
    objective: '',
    owner: '',
  });

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [unitOps, setUnitOps] = useState<UnitOperation[]>([]);
  const [studiesWithProgress, setStudiesWithProgress] = useState<
    Array<{ study: DoeStudy; stepsDone: number; statusLabel: 'Not started' | 'In progress' | 'Completed' }>
  >([]);
  const [library, setLibrary] = useState<UnitOperationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteUnitOpTarget, setDeleteUnitOpTarget] = useState<UnitOperation | null>(null);
  const [deletingUnitOp, setDeletingUnitOp] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('Chemical Reaction');
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ops, lib, stList] = await Promise.all([
        api.listUnitOperations(project.id),
        api.getUnitOperationLibrary(),
        api.listDoeStudies(project.id).catch(() => [] as DoeStudy[]),
      ]);
      setUnitOps(ops);
      setLibrary(lib);

      const activeStudies = stList.filter((s) => (s.status || '').toLowerCase() !== 'deleted');
      const perStudy = await Promise.all(
        activeStudies.map(async (st) => {
          const [factors, responses, runs, analyses] = await Promise.all([
            api.listDoeFactors(st.id).catch(() => []),
            api.listDoeResponses(st.id).catch(() => []),
            api.listDoeRuns(st.id).catch(() => []),
            api.listDoeAnalyses(st.id).catch(() => []),
          ]);
          const hasF = factors.length > 0;
          const hasR = responses.length > 0;
          const hasD = Boolean(st.selected_design);
          const hasM = runs.length > 0;
          const hasE =
            responses.length > 0 &&
            runs.some((r) =>
              responses.every((resp) => {
                const v = r.response_values?.[resp.code];
                return v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v));
              })
            );
          const hasA = analyses.length > 0;
          const stLower = (st.status || '').toLowerCase();
          const hasO = stLower.includes('optim') || stLower === 'completed' || stLower === 'approved';
          const stepsDone = [hasF, hasR, hasD, hasM, hasE, hasA, hasO].filter(Boolean).length;
          const statusLabel: 'Not started' | 'In progress' | 'Completed' =
            stLower === 'completed' || stLower === 'approved' || stepsDone >= 7
              ? 'Completed'
              : stepsDone > 0
              ? 'In progress'
              : 'Not started';
          return { study: st, stepsDone, statusLabel };
        })
      );
      setStudiesWithProgress(perStudy);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load process flow');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [project.id]);

  const handleAddUnitOp = async (e: React.FormEvent) => {
    e.preventDefault();
    const tpl = library.find((l) => l.operation_type === selectedTemplate);
    try {
      await api.createUnitOperation(project.id, {
        name: customName.trim() || selectedTemplate,
        operation_type: selectedTemplate,
        description: customDesc.trim() || tpl?.description || '',
        suggested_factors: tpl?.suggested_factors || [],
        suggested_responses: tpl?.suggested_responses || [],
      });
      toast.success(`Added "${customName.trim() || selectedTemplate}" to process flow`);
      setCustomName('');
      setCustomDesc('');
      setShowAddModal(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add unit operation');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= unitOps.length) return;
    const copy = [...unitOps];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    try {
      const updated = await api.reorderUnitOperations(
        project.id,
        copy.map((u) => u.id)
      );
      setUnitOps(updated);
      toast.success('Process flow order updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder unit operations');
    }
  };

  const handleDelete = async (id: number) => {
    const found = unitOps.find((u) => u.id === id) || null;
    setDeleteUnitOpTarget(found);
  };

  const confirmDeleteUnitOp = async () => {
    if (!deleteUnitOpTarget) return;
    setDeletingUnitOp(true);
    try {
      await api.deleteUnitOperation(deleteUnitOpTarget.id);
      toast.success(`Removed "${deleteUnitOpTarget.name}"`);
      setDeleteUnitOpTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove unit operation');
    } finally {
      setDeletingUnitOp(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjForm.name.trim()) return;
    try {
      const created = await api.createProject(project.product_id, newProjForm);
      toast.success(`Created project "${created.name}"`);
      setNewProjForm({ name: '', development_stage: 'Process development', objective: '', owner: '' });
      setShowNewProjectModal(false);
      onProjectCreated?.(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create project');
    }
  };

  const handleDeleteProject = async () => {
    setConfirmDeleteProject(false);
    try {
      await api.deleteProject(project.id);
      toast.success('Project deleted');
      onProjectDeleted?.(project.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  const updatedRel = formatRelativeDate(project.updated_at || project.created_at);
  const intendedUse = project.intended_use?.trim() || project.dosage_form?.trim() || '';
  const productHeading = product
    ? product.api_name && product.api_name.trim().toLowerCase() !== product.name.trim().toLowerCase()
      ? `${product.name} (${product.api_name})`
      : product.name
    : '';

  const hideProcessFlowActions = activeTab === 'risk' || activeTab === 'params' || activeTab === 'qtpp';
  const sectionGuideIdMap: Record<string, string> = {
    flow: 'process-flow',
    qtpp: 'qtpp-cqa',
    params: 'cma-cpp',
    risk: 'risk-fmea',
    report: 'control-report',
  };
  const sectionGuideId = sectionGuideIdMap[activeTab];

  return (
    <div className="animate-step-in">
      {activeTab !== 'doe' && (
      <div className="card-surface overflow-hidden mb-6 no-print relative">
        <div className="p-6 space-y-3">
          {product && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <h1 className="text-2xl font-bold text-[#0F2A4A]">{productHeading}</h1>
                {product.therapeutic_area && (
                  <Badge tone="primary">{product.therapeutic_area}</Badge>
                )}
              </div>

              {!hideProcessFlowActions && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowNewProjectModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border)] bg-white text-[#0F2A4A] text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Project
                  </button>
                </div>
              )}
            </div>
          )}

          <div className={product ? 'pt-3 border-t border-[var(--border)] space-y-1.5' : 'space-y-1.5'}>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-[#0F2A4A]">{project.name}</h2>
              {projects.length > 1 && onSelectProject && (
                <select
                  aria-label="Select project"
                  value={project.id}
                  onChange={(e) => {
                    const match = projects.find((pr) => pr.id === Number(e.target.value));
                    if (match) onSelectProject(match);
                  }}
                  className="rounded-lg border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2A4A] cursor-pointer"
                >
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              )}
              <span className="text-xs px-2 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                v{project.version}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-medium">
                {project.scale}
              </span>
              {sectionGuideId && <GuideButton guideId={sectionGuideId} />}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A5F7A]">
              <span>{project.development_stage}</span>
              {project.owner && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Owner: <span className="text-[#0F2A4A] font-medium">{project.owner}</span></span>
                </>
              )}
              {intendedUse && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Intended use: <span className="text-[#0F2A4A] font-medium">{intendedUse}</span></span>
                </>
              )}
              {updatedRel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Updated {updatedRel}</span>
                </>
              )}
            </div>

            {project.objective && (
              <p className="text-sm text-[#4A5F7A]">{project.objective}</p>
            )}
          </div>

          {activeTab === 'flow' && (
            <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4A5F7A]">
                DoE Studies ({studiesWithProgress.length})
              </h2>
              {studiesWithProgress.length === 0 ? (
                <p className="text-xs text-[#4A5F7A]">No DoE studies yet</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {studiesWithProgress.map(({ study, stepsDone, statusLabel }) => {
                    const uoIdx = unitOps.findIndex((u) => u.id === study.unit_operation_id);
                    const uo = uoIdx >= 0 ? unitOps[uoIdx] : null;
                    const tone =
                      statusLabel === 'Completed'
                        ? 'success'
                        : statusLabel === 'In progress'
                        ? 'warning'
                        : 'neutral';
                    return (
                      <a
                        key={study.id}
                        href={`/doe-studies?productId=${project.product_id}&projectId=${project.id}&studyId=${study.id}`}
                        className="rounded-xl border border-[var(--border)] bg-white/90 hover:border-[var(--color-primary-border)] hover:shadow-xs p-3.5 space-y-2 transition-all block"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0F2A4A] truncate">
                              {study.name}
                            </div>
                            {uo && (
                              <div className="text-xs text-[#4A5F7A] truncate mt-0.5">
                                Stage {uoIdx + 1} · {uo.name}
                              </div>
                            )}
                          </div>
                          <Badge tone={tone} className="shrink-0">
                            {statusLabel}
                          </Badge>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-[#4A5F7A]">
                            <span>Progress</span>
                            <span className="tabular-nums font-medium text-[#0F2A4A]">
                              {stepsDone}/7 steps complete
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                              style={{ width: `${Math.round((stepsDone / 7) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {activeTab === 'qtpp' && <QtppCqaPanel productId={project.product_id} />}
      {activeTab === 'params' && <CmaCppPanel unitOps={unitOps} />}
      {activeTab === 'risk' && (
        <RiskAssessmentPanel
          projectId={project.id}
          productId={project.product_id}
          unitOps={unitOps}
        />
      )}
      {activeTab === 'doe' && (
        <Phase3DoePanel
          projectId={project.id}
          productId={project.product_id}
          projectScale={project.scale}
          project={project}
          unitOps={unitOps}
        />
      )}
      {activeTab === 'report' && (
        <Phase8ReportPanel projectId={project.id} />
      )}

      {activeTab === 'flow' && (loading ? (
        <CardGridSkeleton count={3} />
      ) : error ? (
        <ErrorBanner message={`Unable to load process flow: ${error}`} onRetry={load} />
      ) : unitOps.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="w-5 h-5" />}
          title="No unit operations defined yet"
          description="Add sequential unit operations (e.g., Chemical Reaction → Extraction → Crystallization → Filtration → Drying) to build your API manufacturing process flow."
          actionLabel="Add First Unit Operation"
          onAction={() => setShowAddModal(true)}
        />
      ) : (
        <ProcessTraceabilityView
          project={project}
          unitOps={unitOps}
          onNavigateTab={setActiveTab}
          onAddUnitOp={() => setShowAddModal(true)}
          onMoveUnitOp={handleMove}
          onDeleteUnitOp={handleDelete}
        />
      ))}

      <ModalShell
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        labelledBy="add-unit-op-title"
        size="sm"
      >
        <ModalHeader title="Add Unit Operation" titleId="add-unit-op-title" />
        <form onSubmit={handleAddUnitOp} className="px-6 pb-6 pt-2 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Unit Operation Type (API Library)
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                >
                  {library.map((tpl) => (
                    <option key={tpl.operation_type} value={tpl.operation_type}>
                      {tpl.operation_type}
                    </option>
                  ))}
                  <option value="Custom">Custom Unit Operation</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Step Name (optional override)
                </label>
                <input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={`e.g., ${selectedTemplate} Step`}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Describe the purpose of this unit operation..."
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  Add to Flow
                </button>
              </div>
            </form>
      </ModalShell>
      <ConfirmDialog
        open={Boolean(deleteUnitOpTarget)}
        title="Remove Unit Operation"
        message={`Remove "${deleteUnitOpTarget?.name}" from the process flow?`}
        confirmLabel="Remove"
        confirming={deletingUnitOp}
        onConfirm={confirmDeleteUnitOp}
        onCancel={() => setDeleteUnitOpTarget(null)}
      />

      <ModalShell
        open={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        labelledBy="flow-create-project-title"
        size="md"
      >
        <ModalHeader
          title={`Create Project${product ? ` under ${product.name}` : ''}`}
          titleId="flow-create-project-title"
        />
        <form onSubmit={handleCreateProject} className="flex flex-col min-h-0">
          <div className="px-6 py-2 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Project Name *
              </label>
              <input
                required
                value={newProjForm.name}
                onChange={(e) => setNewProjForm({ ...newProjForm, name: e.target.value })}
                placeholder="e.g., Fosravuconazole API Development"
                className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Development Stage
              </label>
              <select
                value={newProjForm.development_stage}
                onChange={(e) => setNewProjForm({ ...newProjForm, development_stage: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              >
                <option>Route scouting</option>
                <option>Process development</option>
                <option>Process characterization</option>
                <option>Scale-up / Tech transfer</option>
                <option>Lifecycle management</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Development Objective
              </label>
              <input
                value={newProjForm.objective}
                onChange={(e) => setNewProjForm({ ...newProjForm, objective: e.target.value })}
                placeholder="e.g., Optimize synthesis process & establish design space"
                className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Development Owner (Assigned Scientist)
              </label>
              <input
                value={newProjForm.owner}
                onChange={(e) => setNewProjForm({ ...newProjForm, owner: e.target.value })}
                placeholder="e.g., Dr. A. Sharma"
                className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>
          </div>
          <ModalFooter onCancel={() => setShowNewProjectModal(false)} submitLabel="Create Project" />
        </form>
      </ModalShell>

      <ConfirmDialog
        open={confirmDeleteProject}
        title={`Delete "${project.name}"?`}
        message="This will permanently delete the project and all its unit operations, DoE studies, and reports."
        confirmLabel="Delete project"
        onConfirm={handleDeleteProject}
        onCancel={() => setConfirmDeleteProject(false)}
      />
    </div>
  );
};
