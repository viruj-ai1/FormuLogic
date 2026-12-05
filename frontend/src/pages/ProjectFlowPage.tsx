import React, { useEffect, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Lock,
  Unlock,
} from 'lucide-react';
import { api, type Project, type UnitOperation, type UnitOperationTemplate } from '../api/client';
import { QtppCqaPanel, CmaCppPanel, RiskAssessmentPanel } from '../components/Phase2Tabs';
import { Phase3DoePanel } from '../components/Phase3DoePanel';
import { Phase8ReportPanel } from '../components/Phase8ReportPanel';
import { ProcessTraceabilityView } from '../components/ProcessTraceabilityView';

interface ProjectFlowPageProps {
  project: Project;
  onProjectUpdated: (project: Project) => void;
  initialTab?: 'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report';
}

export const ProjectFlowPage: React.FC<ProjectFlowPageProps> = ({
  project,
  onProjectUpdated,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report'>(initialTab ?? 'flow');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [unitOps, setUnitOps] = useState<UnitOperation[]>([]);
  const [library, setLibrary] = useState<UnitOperationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('Chemical Reaction');
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [ops, lib] = await Promise.all([
        api.listUnitOperations(project.id),
        api.getUnitOperationLibrary(),
      ]);
      setUnitOps(ops);
      setLibrary(lib);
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
    await api.createUnitOperation(project.id, {
      name: customName.trim() || selectedTemplate,
      operation_type: selectedTemplate,
      description: customDesc.trim() || tpl?.description || '',
      suggested_factors: tpl?.suggested_factors || [],
      suggested_responses: tpl?.suggested_responses || [],
    });
    setCustomName('');
    setCustomDesc('');
    setShowAddModal(false);
    load();
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= unitOps.length) return;
    const copy = [...unitOps];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const updated = await api.reorderUnitOperations(
      project.id,
      copy.map((u) => u.id)
    );
    setUnitOps(updated);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Remove this unit operation from the process flow?')) return;
    await api.deleteUnitOperation(id);
    load();
  };

  const handleToggleApprove = async () => {
    const updated = await api.updateProject(project.id, {
      process_flow_approved: !project.process_flow_approved,
    });
    onProjectUpdated(updated);
  };

  return (
    <div className="animate-step-in">
      <div className="card-surface overflow-hidden mb-6 no-print">
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500" />
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-900">{project.name}</h1>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                v{project.version}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                {project.scale}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {project.development_stage}
              {project.owner ? ` · Owner: ${project.owner}` : ''}
            </p>
            {project.objective && (
              <p className="text-sm text-slate-500 mt-1">{project.objective}</p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleToggleApprove}
              disabled={unitOps.length === 0}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                project.process_flow_approved
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {project.process_flow_approved ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Approved Process Flow
                  <Unlock className="w-3.5 h-3.5 ml-1 opacity-70" />
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Approve Process Flow
                </>
              )}
            </button>

            {!project.process_flow_approved && (
              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Unit Operation
              </button>
            )}
          </div>
        </div>
      </div>
      </div>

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
          unitOps={unitOps}
        />
      )}
      {activeTab === 'report' && (
        <Phase8ReportPanel projectId={project.id} />
      )}

      {activeTab === 'flow' && (loading ? (
        <div className="text-sm text-slate-500 py-10 text-center">Loading process flow...</div>
      ) : unitOps.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-sm text-slate-600 mb-4">
            No unit operations defined yet. Add sequential unit operations (e.g., Chemical Reaction → Extraction → Crystallization → Filtration → Drying) to build your API manufacturing process flow.
          </p>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Unit Operation
          </button>
        </div>
      ) : (
        <ProcessTraceabilityView
          project={project}
          unitOps={unitOps}
          onNavigateTab={setActiveTab}
          onMoveUnitOp={handleMove}
          onDeleteUnitOp={handleDelete}
        />
      ))}

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">Add Unit Operation</h2>
            <form onSubmit={handleAddUnitOp} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unit Operation Type (API Library)
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Step Name (optional override)
                </label>
                <input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={`e.g., ${selectedTemplate} Step`}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Describe the purpose of this unit operation..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Add to Flow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
