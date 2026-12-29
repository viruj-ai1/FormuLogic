import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, Check, X, CheckCircle2, AlertTriangle, History } from 'lucide-react';
import { SeverityGuideButton } from './ui/SeverityGuidePopover';
import { ScoreGuideButton } from './ui/ScoreGuidePopover';
import { ScoreInput } from './ui/ScoreInput';
import {
  api,
  type CqaItem,
  type ProcessParameter,
  type QtppItem,
  type RiskAssessment,
  type UnitOperation,
} from '../api/client';
import { NumericInput } from './ui/NumericInput';

export const QtppCqaPanel: React.FC<{ productId: number }> = ({ productId }) => {
  const [qtpps, setQtpps] = useState<QtppItem[]>([]);
  const [cqas, setCqas] = useState<CqaItem[]>([]);
  const [qtppForm, setQtppForm] = useState({
    quality_attribute: '',
    target_criteria: '',
    unit: '',
    analytical_method: '',
    scientific_justification: '',
    source_reference: '',
    approval_status: 'Draft',
  });
  const [editingQtppId, setEditingQtppId] = useState<number | null>(null);
  const [editQtppForm, setEditQtppForm] = useState({
    quality_attribute: '',
    target_criteria: '',
    unit: '',
    analytical_method: '',
    scientific_justification: '',
    source_reference: '',
    approval_status: 'Draft',
  });
  const [cqaForm, setCqaForm] = useState({
    qtpp_id: '' as string,
    attribute_name: '',
    quality_impact: '',
    acceptance_criteria: '',
    severity: 3,
    scientific_justification: '',
    source: '',
    criticality_decision: 'Potential CQA',
  });
  const [editingCqaId, setEditingCqaId] = useState<number | null>(null);
  const [editCqaForm, setEditCqaForm] = useState({
    qtpp_id: '' as string,
    attribute_name: '',
    quality_impact: '',
    acceptance_criteria: '',
    severity: 3,
    scientific_justification: '',
    source: '',
    criticality_decision: 'Potential CQA',
  });
  const [qtppEditMode, setQtppEditMode] = useState(false);
  const [cqaEditMode, setCqaEditMode] = useState(false);

  const load = async () => {
    const [q, c] = await Promise.all([api.listQtpp(productId), api.listCqas(productId)]);
    setQtpps(q);
    setCqas(c);
  };

  useEffect(() => {
    load();
    setQtppEditMode(false);
    setEditingQtppId(null);
    setCqaEditMode(false);
    setEditingCqaId(null);
  }, [productId]);

  const handleAddQtpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qtppForm.quality_attribute.trim()) return;
    await api.createQtpp(productId, qtppForm);
    setQtppForm({
      quality_attribute: '',
      target_criteria: '',
      unit: '',
      analytical_method: '',
      scientific_justification: '',
      source_reference: '',
      approval_status: 'Draft',
    });
    load();
  };

  const startEditQtpp = (q: QtppItem) => {
    setEditingQtppId(q.id);
    setEditQtppForm({
      quality_attribute: q.quality_attribute || '',
      target_criteria: q.target_criteria || '',
      unit: q.unit || '',
      analytical_method: q.analytical_method || '',
      scientific_justification: q.scientific_justification || '',
      source_reference: q.source_reference || '',
      approval_status: q.approval_status || 'Draft',
    });
  };

  const handleSaveEditQtpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingQtppId === null || !editQtppForm.quality_attribute.trim()) return;
    await api.updateQtpp(editingQtppId, editQtppForm);
    setEditingQtppId(null);
    load();
  };

  const handleAddCqa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cqaForm.attribute_name.trim()) return;
    await api.createCqa(productId, {
      ...cqaForm,
      qtpp_id: cqaForm.qtpp_id ? Number(cqaForm.qtpp_id) : null,
    });
    setCqaForm({
      qtpp_id: '',
      attribute_name: '',
      quality_impact: '',
      acceptance_criteria: '',
      severity: 3,
      scientific_justification: '',
      source: '',
      criticality_decision: 'Potential CQA',
    });
    load();
  };

  const startEditCqa = (c: CqaItem) => {
    setEditingCqaId(c.id);
    setEditCqaForm({
      qtpp_id: c.qtpp_id ? String(c.qtpp_id) : '',
      attribute_name: c.attribute_name || '',
      quality_impact: c.quality_impact || '',
      acceptance_criteria: c.acceptance_criteria || '',
      severity: c.severity ?? 3,
      scientific_justification: c.scientific_justification || '',
      source: c.source || '',
      criticality_decision: c.criticality_decision || 'Potential CQA',
    });
  };

  const handleSaveEditCqa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCqaId === null || !editCqaForm.attribute_name.trim()) return;
    await api.updateCqa(editingCqaId, {
      ...editCqaForm,
      qtpp_id: editCqaForm.qtpp_id ? Number(editCqaForm.qtpp_id) : null,
    });
    setEditingCqaId(null);
    load();
  };

  return (
    <div className="space-y-8">
      {/* Step 3: DS-QTPP */}
      <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Step 3 · Drug Substance Quality Target Profile (DS-QTPP)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Define molecule-specific quality targets (ICH Q11). No fixed specifications are forced.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
              {qtpps.length} {qtpps.length === 1 ? 'target' : 'targets'}
            </span>
            <button
              type="button"
              onClick={() => {
                setQtppEditMode((v) => !v);
                setEditingQtppId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                qtppEditMode
                  ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                  : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {qtppEditMode ? 'Done Editing' : 'Edit QTPP'}
            </button>
          </div>
        </div>

        {(qtppEditMode || qtpps.length === 0) && (
        <form onSubmit={handleAddQtpp} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Quality Attribute *</label>
            <input
              required
              placeholder="e.g., Assay / Potency"
              value={qtppForm.quality_attribute}
              onChange={(e) => setQtppForm({ ...qtppForm, quality_attribute: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Target / Acceptance Criteria</label>
            <input
              placeholder="e.g., 98.0 - 102.0"
              value={qtppForm.target_criteria}
              onChange={(e) => setQtppForm({ ...qtppForm, target_criteria: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit</label>
            <input
              placeholder="e.g., % w/w, ppm"
              value={qtppForm.unit}
              onChange={(e) => setQtppForm({ ...qtppForm, unit: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Analytical Method</label>
            <input
              placeholder="e.g., HPLC / UV, XRPD"
              value={qtppForm.analytical_method}
              onChange={(e) => setQtppForm({ ...qtppForm, analytical_method: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-7">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Scientific Justification</label>
            <input
              placeholder="Why this target matters for safety, efficacy, or process control"
              value={qtppForm.scientific_justification}
              onChange={(e) => setQtppForm({ ...qtppForm, scientific_justification: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Source / Reference</label>
            <input
              placeholder="e.g., ICH Q3A / Q3C"
              value={qtppForm.source_reference}
              onChange={(e) => setQtppForm({ ...qtppForm, source_reference: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Target
            </button>
          </div>
          {qtppForm.quality_attribute.toLowerCase().includes('solub') && (
            <div className="md:col-span-12 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 flex flex-wrap items-center gap-2 text-xs text-sky-950">
              <span className="font-semibold">USP Solubility Quick-Fill:</span>
              {[
                { label: 'Very soluble (≥ 1000 mg/mL)', criteria: 'Very soluble (≥ 1000)' },
                { label: 'Freely soluble (100–1000 mg/mL)', criteria: 'Freely soluble (≥ 100)' },
                { label: 'Soluble (33–100 mg/mL)', criteria: 'Soluble (≥ 33)' },
                { label: 'Sparingly soluble (10–33 mg/mL)', criteria: 'Sparingly soluble (≥ 10)' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setQtppForm((prev) => ({
                      ...prev,
                      target_criteria: preset.criteria,
                      unit: prev.unit || 'mg/mL',
                      source_reference: prev.source_reference || 'USP / Ph. Eur.',
                    }))
                  }
                  className="px-2 py-0.5 rounded-md border border-sky-300 bg-white text-sky-900 hover:bg-sky-100 font-medium cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </form>
        )}

        {qtpps.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  <th className="py-3 pl-4 pr-2 w-10">#</th>
                  <th className="py-3 px-3 min-w-[180px]">Attribute</th>
                  <th className="py-3 px-3 min-w-[150px]">Target</th>
                  <th className="py-3 px-3 min-w-[140px]">Method</th>
                  <th className="py-3 px-3 min-w-[260px]">Justification</th>
                  {qtppEditMode && (
                    <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {qtpps.map((q, idx) => {
                  const formattedTarget =
                    q.unit && q.target_criteria && !q.target_criteria.toLowerCase().includes(q.unit.toLowerCase())
                      ? `${q.target_criteria} ${q.unit}`
                      : q.target_criteria || q.unit || '—';

                  if (editingQtppId === q.id) {
                    return (
                      <tr key={q.id} className="bg-[var(--color-primary-soft)]">
                        <td colSpan={7} className="p-4">
                          <form onSubmit={handleSaveEditQtpp} className="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <input
                              required
                              placeholder="Quality attribute *"
                              value={editQtppForm.quality_attribute}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, quality_attribute: e.target.value })}
                              className="md:col-span-4 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <input
                              placeholder="Target criteria"
                              value={editQtppForm.target_criteria}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, target_criteria: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <input
                              placeholder="Unit"
                              value={editQtppForm.unit}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, unit: e.target.value })}
                              className="md:col-span-2 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <input
                              placeholder="Analytical method"
                              value={editQtppForm.analytical_method}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, analytical_method: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <input
                              placeholder="Scientific justification"
                              value={editQtppForm.scientific_justification}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, scientific_justification: e.target.value })}
                              className="md:col-span-7 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <input
                              placeholder="Source / reference"
                              value={editQtppForm.source_reference}
                              onChange={(e) => setEditQtppForm({ ...editQtppForm, source_reference: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <div className="md:col-span-2 flex items-center justify-end gap-2">
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingQtppId(null)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Cancel
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={q.id} className="hover:bg-[var(--surface-canvas)] transition-colors align-top">
                      <td className="py-3 pl-4 pr-2 text-xs font-medium text-[var(--text-secondary)]">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--text-primary)]">{q.quality_attribute}</div>
                        {q.source_reference && (
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5">Ref: {q.source_reference}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                        {formattedTarget}
                      </td>
                      <td className="py-3 px-3">
                        {q.analytical_method ? (
                          <span className="inline-block text-xs px-2 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                            {q.analytical_method}
                          </span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {q.scientific_justification || '—'}
                      </td>
                      {qtppEditMode && (
                        <td className="py-3 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditQtpp(q)}
                              title="Edit DS-QTPP"
                              aria-label="Edit DS-QTPP"
                              className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteQtpp(q.id);
                                load();
                              }}
                              title="Delete DS-QTPP"
                              aria-label="Delete DS-QTPP"
                              className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Step 4: Derive CQAs */}
      <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Step 4 · Derive Critical Quality Attributes (CQAs)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Map DS-QTPP targets to CQAs with severity, scientific justification, and approval history.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
              {cqas.length} {cqas.length === 1 ? 'CQA' : 'CQAs'}
            </span>
            <button
              type="button"
              onClick={() => {
                setCqaEditMode((v) => !v);
                setEditingCqaId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                cqaEditMode
                  ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                  : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {cqaEditMode ? 'Done Editing' : 'Edit CQAs'}
            </button>
          </div>
        </div>

        {(cqaEditMode || cqas.length === 0) && (
        <form onSubmit={handleAddCqa} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">CQA Attribute Name *</label>
            <input
              required
              placeholder="e.g., API Chemical Assay"
              value={cqaForm.attribute_name}
              onChange={(e) => setCqaForm({ ...cqaForm, attribute_name: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Linked DS-QTPP</label>
            <select
              value={cqaForm.qtpp_id}
              onChange={(e) => setCqaForm({ ...cqaForm, qtpp_id: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option value="">Optional link...</option>
              {qtpps.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quality_attribute}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Quality Impact</label>
            <input
              placeholder="e.g., Safety, Efficacy"
              value={cqaForm.quality_impact}
              onChange={(e) => setCqaForm({ ...cqaForm, quality_impact: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center gap-1 mb-1">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">Severity (1–5)</label>
              <SeverityGuideButton selectedSeverity={cqaForm.severity} />
            </div>
            <select
              value={cqaForm.severity}
              onChange={(e) => setCqaForm({ ...cqaForm, severity: Number(e.target.value) })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              {[1, 2, 3, 4, 5].map((s) => (
                <option key={s} value={s}>
                  Severity: {s}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Acceptance Criteria</label>
            <input
              placeholder="e.g., 98.0% - 102.0%"
              value={cqaForm.acceptance_criteria}
              onChange={(e) => setCqaForm({ ...cqaForm, acceptance_criteria: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Decision</label>
            <select
              value={cqaForm.criticality_decision}
              onChange={(e) => setCqaForm({ ...cqaForm, criticality_decision: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option>CQA</option>
              <option>Potential CQA</option>
              <option>Non-CQA</option>
            </select>
          </div>
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Scientific Justification</label>
            <input
              placeholder="Rationale for criticality & severity rating"
              value={cqaForm.scientific_justification}
              onChange={(e) => setCqaForm({ ...cqaForm, scientific_justification: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Derive CQA
            </button>
          </div>
        </form>
        )}

        {cqas.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  <th className="py-3 pl-4 pr-2 w-10">#</th>
                  <th className="py-3 px-3 min-w-[180px]">CQA Attribute</th>
                  <th className="py-3 px-3 min-w-[130px]">Criteria</th>
                  <th className="py-3 px-3 min-w-[130px]">Impact</th>
                  <th className="py-3 px-3 w-24">Severity</th>
                  <th className="py-3 px-3 w-28">Decision</th>
                  <th className="py-3 px-3 min-w-[240px]">Justification</th>
                  {cqaEditMode && (
                    <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {cqas.map((c, idx) => {
                  const linkedQtpp = c.qtpp_id ? qtpps.find((q) => q.id === c.qtpp_id) : undefined;

                  if (editingCqaId === c.id) {
                    return (
                      <tr key={c.id} className="bg-[var(--color-primary-soft)]">
                        <td colSpan={8} className="p-4">
                          <form onSubmit={handleSaveEditCqa} className="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <input
                              required
                              placeholder="CQA attribute name *"
                              value={editCqaForm.attribute_name}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, attribute_name: e.target.value })}
                              className="md:col-span-4 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <select
                              value={editCqaForm.qtpp_id}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, qtpp_id: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            >
                              <option value="">Link to DS-QTPP (optional)</option>
                              {qtpps.map((q) => (
                                <option key={q.id} value={q.id}>{q.quality_attribute}</option>
                              ))}
                            </select>
                            <input
                              placeholder="Quality impact (Safety, Efficacy)"
                              value={editCqaForm.quality_impact}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, quality_impact: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <select
                              value={editCqaForm.severity}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, severity: Number(e.target.value) })}
                              className="md:col-span-2 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            >
                              {[1, 2, 3, 4, 5].map((s) => (
                                <option key={s} value={s}>
                                  Severity: {s}
                                </option>
                              ))}
                            </select>
                            <input
                              placeholder="Acceptance criteria"
                              value={editCqaForm.acceptance_criteria}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, acceptance_criteria: e.target.value })}
                              className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <select
                              value={editCqaForm.criticality_decision}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, criticality_decision: e.target.value })}
                              className="md:col-span-2 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            >
                              <option>CQA</option>
                              <option>Potential CQA</option>
                              <option>Non-CQA</option>
                            </select>
                            <input
                              placeholder="Scientific justification"
                              value={editCqaForm.scientific_justification}
                              onChange={(e) => setEditCqaForm({ ...editCqaForm, scientific_justification: e.target.value })}
                              className="md:col-span-5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                            <div className="md:col-span-2 flex items-center justify-end gap-2">
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCqaId(null)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Cancel
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={c.id} className="hover:bg-[var(--surface-canvas)] transition-colors align-top">
                      <td className="py-3 pl-4 pr-2 text-xs font-medium text-[var(--text-secondary)]">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--text-primary)]">{c.attribute_name}</div>
                        {linkedQtpp && (
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5">QTPP: {linkedQtpp.quality_attribute}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                        {c.acceptance_criteria || '—'}
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                        {c.quality_impact || '—'}
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block text-xs px-2 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium whitespace-nowrap">
                          {c.severity}/5
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap ${
                            c.criticality_decision === 'CQA'
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)]'
                              : c.criticality_decision === 'Potential CQA'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)]'
                          }`}
                        >
                          {c.criticality_decision}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {c.scientific_justification || '—'}
                      </td>
                      {cqaEditMode && (
                        <td className="py-3 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditCqa(c)}
                              title="Edit CQA"
                              aria-label="Edit CQA"
                              className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteCqa(c.id);
                                load();
                              }}
                              title="Delete CQA"
                              aria-label="Delete CQA"
                              className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const CmaCppPanel: React.FC<{ unitOps: UnitOperation[] }> = ({ unitOps }) => {
  const [selectedUoId, setSelectedUoId] = useState<number>(unitOps[0]?.id || 0);
  const [params, setParams] = useState<ProcessParameter[]>([]);
  const [form, setForm] = useState({
    name: '',
    category: 'Potential CPP',
    unit: '',
    operating_range: '',
    scientific_rationale: '',
  });
  const [paramEditMode, setParamEditMode] = useState(false);
  const [editingParamId, setEditingParamId] = useState<number | null>(null);
  const [editParamForm, setEditParamForm] = useState({
    name: '',
    current_classification: 'Potential CPP',
    operating_range: '',
    scientific_rationale: '',
  });

  useEffect(() => {
    if (!selectedUoId && unitOps.length > 0) setSelectedUoId(unitOps[0].id);
  }, [unitOps]);

  const load = async () => {
    if (!selectedUoId) return;
    setParams(await api.listParameters(selectedUoId));
  };

  useEffect(() => {
    load();
    setParamEditMode(false);
    setEditingParamId(null);
  }, [selectedUoId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUoId || !form.name.trim()) return;
    await api.createParameter(selectedUoId, form);
    setForm({ name: '', category: 'Potential CPP', unit: '', operating_range: '', scientific_rationale: '' });
    load();
  };

  const startEditParam = (p: ProcessParameter) => {
    setEditingParamId(p.id);
    setEditParamForm({
      name: p.name || '',
      current_classification: p.current_classification || p.category || 'Potential CPP',
      operating_range: p.operating_range || '',
      scientific_rationale: p.scientific_rationale || '',
    });
  };

  const handleSaveEditParam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingParamId === null || !editParamForm.name.trim()) return;
    await api.updateParameter(editingParamId, editParamForm);
    setEditingParamId(null);
    load();
  };

  if (unitOps.length === 0) {
    return (
      <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-8 text-center text-sm text-[var(--text-secondary)]">
        Add unit operations in Step 2 (Process Flow) first to identify CMAs and CPPs.
      </div>
    );
  }

  return (
    <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Step 5 · Identify CMAs & CPP Candidates
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Classify parameters per unit operation. Original classification and change history are preserved.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedUoId}
            onChange={(e) => setSelectedUoId(Number(e.target.value))}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium bg-[var(--surface-card)]"
          >
            {unitOps.map((u) => (
              <option key={u.id} value={u.id}>
                {u.sequence_order}. {u.name}
              </option>
            ))}
          </select>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
            {params.length} {params.length === 1 ? 'parameter' : 'parameters'}
          </span>
          <button
            type="button"
            onClick={() => {
              setParamEditMode((v) => !v);
              setEditingParamId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              paramEditMode
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            {paramEditMode ? 'Done Editing' : 'Edit Parameters'}
          </button>
        </div>
      </div>

      {(paramEditMode || params.length === 0) && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {form.category === 'CMA' ? 'Material Attribute Name *' : 'Parameter Name *'}
            </label>
            <input
              required
              placeholder={
                form.category === 'CMA'
                  ? 'e.g., L-Serine Purity, Enzyme Activity'
                  : form.category === 'Fixed Control Parameter' || form.category === 'Non-CPP'
                    ? 'e.g., Inert Atmosphere (N₂ Purge)'
                    : 'e.g., Reaction Temperature'
              }
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Classification</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option>CMA</option>
              <option>Potential CPP</option>
              <option>CPP</option>
              <option>Fixed Control Parameter</option>
              <option>Non-CPP</option>
              <option>Equipment Parameter</option>
              <option>Other Process Variable</option>
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit &amp; Range / Spec</label>
            <input
              placeholder={
                form.category === 'CMA'
                  ? 'e.g., ≥ 99.0 % w/w, 500 U/mg'
                  : form.category === 'Fixed Control Parameter' || form.category === 'Non-CPP'
                    ? 'e.g., N₂ blanket (< 0.5% O₂)'
                    : 'e.g., 60 - 80 °C'
              }
              value={form.operating_range}
              onChange={(e) => setForm({ ...form, operating_range: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-10">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Scientific Rationale</label>
            <input
              placeholder={
                form.category === 'CMA'
                  ? 'How this input material attribute impacts CQAs or process performance'
                  : form.category === 'Fixed Control Parameter' || form.category === 'Non-CPP'
                    ? 'Why this condition is held constant / controlled (e.g., prevents oxidation)'
                    : 'How this process parameter impacts process performance or CQAs'
              }
              value={form.scientific_rationale}
              onChange={(e) => setForm({ ...form, scientific_rationale: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Parameter
            </button>
          </div>
          {form.category === 'CMA' && (
            <div className="md:col-span-12 flex items-center gap-2 text-xs text-amber-900 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2">
              <input
                id="zero-tolerance-cma"
                type="checkbox"
                checked={form.scientific_rationale.startsWith('[ZERO-TOLERANCE CMA]')}
                onChange={(e) => {
                  const prefix = '[ZERO-TOLERANCE CMA · Severity 5 in FMEA] ';
                  setForm((prev) => ({
                    ...prev,
                    scientific_rationale: e.target.checked
                      ? prev.scientific_rationale.startsWith('[ZERO-TOLERANCE CMA')
                        ? prev.scientific_rationale
                        : `${prefix}${prev.scientific_rationale}`
                      : prev.scientific_rationale.replace(/^\[ZERO-TOLERANCE CMA[^\]]*\]\s*/, ''),
                  }));
                }}
                className="rounded border-amber-400"
              />
              <label htmlFor="zero-tolerance-cma" className="cursor-pointer font-medium">
                Zero-tolerance CMA (locked as fixed control — rate Severity 5 in FMEA)
              </label>
            </div>
          )}
          {form.category === 'CMA' && (
            <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-900 bg-sky-50/70 border border-sky-200 rounded-lg px-3 py-1.5">
              <span>
                <strong>Enzyme / Cofactor Lot?</strong> Record activity in <code>U/mg</code> in Unit &amp; Range. If multiple lots are used across DoE runs, add a <strong>Block</strong> factor (e.g., Enzyme Lot) in DoE setup to absorb lot-to-lot variation.
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    name: prev.name || 'Enzyme / Cofactor Lot Activity',
                    operating_range: prev.operating_range || '500 U/mg (Lot 1 vs Lot 2)',
                  }))
                }
                className="px-2 py-0.5 rounded border border-sky-300 bg-white hover:bg-sky-100 font-medium cursor-pointer"
              >
                Use Enzyme Lot Preset
              </button>
            </div>
          )}
        </form>
      )}

      {params.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2 w-10">#</th>
                <th className="py-3 px-3 min-w-[190px]">Parameter</th>
                <th className="py-3 px-3 min-w-[130px]">Current</th>
                <th className="py-3 px-3 min-w-[130px]">Original</th>
                <th className="py-3 px-3 min-w-[120px]">Range</th>
                <th className="py-3 px-3 min-w-[260px]">Scientific Rationale</th>
                {paramEditMode && (
                  <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {params.map((p, idx) => {
                if (editingParamId === p.id) {
                  return (
                    <tr key={p.id} className="bg-[var(--color-primary-soft)]">
                      <td colSpan={7} className="p-4">
                        <form onSubmit={handleSaveEditParam} className="grid grid-cols-1 md:grid-cols-12 gap-3">
                          <input
                            required
                            placeholder="Parameter name *"
                            value={editParamForm.name}
                            onChange={(e) => setEditParamForm({ ...editParamForm, name: e.target.value })}
                            className="md:col-span-5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                          />
                          <select
                            value={editParamForm.current_classification}
                            onChange={(e) =>
                              setEditParamForm({ ...editParamForm, current_classification: e.target.value })
                            }
                            className="md:col-span-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                          >
                            <option>CMA</option>
                            <option>Potential CPP</option>
                            <option>CPP</option>
                            <option>Non-CPP</option>
                            <option>Equipment Parameter</option>
                            <option>Other Process Variable</option>
                          </select>
                          <input
                            placeholder="Unit & Range"
                            value={editParamForm.operating_range}
                            onChange={(e) =>
                              setEditParamForm({ ...editParamForm, operating_range: e.target.value })
                            }
                            className="md:col-span-4 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                          />
                          <input
                            placeholder="Scientific rationale"
                            value={editParamForm.scientific_rationale}
                            onChange={(e) =>
                              setEditParamForm({ ...editParamForm, scientific_rationale: e.target.value })
                            }
                            className="md:col-span-10 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                          />
                          <div className="md:col-span-2 flex items-center justify-end gap-2">
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingParamId(null)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={p.id} className="hover:bg-[var(--surface-canvas)] transition-colors align-top">
                    <td className="py-3 pl-4 pr-2 text-xs font-medium text-[var(--text-secondary)]">{idx + 1}</td>
                    <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">{p.name}</td>
                    <td className="py-3 px-3">
                      <span className="inline-block text-xs px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] font-medium whitespace-nowrap">
                        {p.current_classification}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] whitespace-nowrap">
                        <History className="w-3 h-3" /> {p.original_classification}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                      {p.operating_range || '—'}
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {p.scientific_rationale || '—'}
                    </td>
                    {paramEditMode && (
                      <td className="py-3 pl-2 pr-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditParam(p)}
                            title="Edit parameter"
                            aria-label="Edit parameter"
                            className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteParameter(p.id);
                              load();
                            }}
                            title="Delete parameter"
                            aria-label="Delete parameter"
                            className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const RiskAssessmentPanel: React.FC<{
  projectId: number;
  productId: number;
  unitOps: UnitOperation[];
}> = ({ projectId, productId, unitOps }) => {
  const [assessments, setAssessments] = useState<RiskAssessment[]>([]);
  const [cqas, setCqas] = useState<CqaItem[]>([]);
  const [allParams, setAllParams] = useState<Record<number, ProcessParameter[]>>({});
  const [selectedUoId, setSelectedUoId] = useState<number>(unitOps[0]?.id || 0);
  const [form, setForm] = useState({
    process_parameter_id: 0,
    cqa_id: '' as string,
    severity: 5 as number | '',
    occurrence: 3 as number | '',
    detectability: 3 as number | '',
    uncertainty_level: 'Medium',
    scientific_evidence: '',
    risk_priority_decision: 'High - Include in DOE',
    rationale: '',
  });
  const [riskSubmitAttempted, setRiskSubmitAttempted] = useState(false);
  const [riskEditMode, setRiskEditMode] = useState(false);
  const [editingRiskId, setEditingRiskId] = useState<number | null>(null);
  const [editRiskForm, setEditRiskForm] = useState({
    severity: 5 as number | '',
    occurrence: 3 as number | '',
    detectability: 3 as number | '',
    uncertainty_level: 'Medium',
    risk_priority_decision: 'High - Include in DOE',
    rationale: '',
  });
  const [editRiskSubmitAttempted, setEditRiskSubmitAttempted] = useState(false);

  const isValidScore = (v: number | ''): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;

  const rpnValue =
    isValidScore(form.severity) &&
    isValidScore(form.occurrence) &&
    isValidScore(form.detectability)
      ? form.severity * form.occurrence * form.detectability
      : null;

  const load = async () => {
    const [ra, cqaList] = await Promise.all([
      api.listRiskAssessments(projectId),
      api.listCqas(productId),
    ]);
    setAssessments(ra);
    setCqas(cqaList);

    const paramMap: Record<number, ProcessParameter[]> = {};
    for (const u of unitOps) {
      paramMap[u.id] = await api.listParameters(u.id);
    }
    setAllParams(paramMap);
    if (selectedUoId && paramMap[selectedUoId]?.length && !form.process_parameter_id) {
      setForm((f) => ({ ...f, process_parameter_id: paramMap[selectedUoId][0].id }));
    }
  };

  useEffect(() => {
    load();
    setRiskEditMode(false);
    setEditingRiskId(null);
  }, [projectId, unitOps.length]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUoId || !form.process_parameter_id) return;
    await api.createRiskAssessment(projectId, {
      unit_operation_id: selectedUoId,
      process_parameter_id: form.process_parameter_id,
      cqa_id: form.cqa_id ? Number(form.cqa_id) : null,
      severity: form.severity as number,
      occurrence: form.occurrence as number,
      detectability: form.detectability as number,
      uncertainty_level: form.uncertainty_level,
      scientific_evidence: form.scientific_evidence,
      risk_priority_decision: form.risk_priority_decision,
      rationale: form.rationale,
    });
    setRiskSubmitAttempted(false);
    setForm((f) => ({ ...f, scientific_evidence: '', rationale: '' }));
    load();
  };

  const startEditRisk = (a: RiskAssessment) => {
    setEditingRiskId(a.id);
    setEditRiskForm({
      severity: a.severity,
      occurrence: a.occurrence,
      detectability: a.detectability,
      uncertainty_level: a.uncertainty_level || 'Medium',
      risk_priority_decision: a.risk_priority_decision || 'High - Include in DOE',
      rationale: a.rationale || '',
    });
  };

  const handleSaveEditRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRiskId === null) return;
    if (
      !isValidScore(editRiskForm.severity) ||
      !isValidScore(editRiskForm.occurrence) ||
      !isValidScore(editRiskForm.detectability)
    ) {
      setEditRiskSubmitAttempted(true);
      return;
    }
    await api.updateRiskAssessment(editingRiskId, {
      ...editRiskForm,
      severity: editRiskForm.severity,
      occurrence: editRiskForm.occurrence,
      detectability: editRiskForm.detectability,
    });
    setEditRiskSubmitAttempted(false);
    setEditingRiskId(null);
    load();
  };

  const currentParams = allParams[selectedUoId] || [];

  return (
    <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Step 6 · FMEA Risk Assessment (ICH Q9(R1))
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Calculate RPN = S × O × D alongside scientific evidence and uncertainty—RPN is not the sole determinant.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
            {assessments.length} {assessments.length === 1 ? 'assessment' : 'assessments'}
          </span>
          <button
            type="button"
            onClick={() => {
              setRiskEditMode((v) => !v);
              setEditingRiskId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              riskEditMode
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            {riskEditMode ? 'Done Editing' : 'Edit Risk'}
          </button>
        </div>
      </div>

      {(riskEditMode || assessments.length === 0) && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit Operation</label>
            <select
              value={selectedUoId}
              onChange={(e) => {
                const uid = Number(e.target.value);
                setSelectedUoId(uid);
                setForm((f) => ({
                  ...f,
                  process_parameter_id: allParams[uid]?.[0]?.id || 0,
                }));
              }}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              {unitOps.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Parameter *</label>
            <select
              required
              value={form.process_parameter_id}
              onChange={(e) => setForm({ ...form, process_parameter_id: Number(e.target.value) })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option value={0}>Select Parameter *</option>
              {currentParams.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Target CQA</label>
            <select
              value={form.cqa_id}
              onChange={(e) => setForm({ ...form, cqa_id: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option value="">Target CQA (optional)</option>
              {cqas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.attribute_name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Uncertainty</label>
            <select
              value={form.uncertainty_level}
              onChange={(e) => setForm({ ...form, uncertainty_level: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option value="Low">Uncertainty: Low</option>
              <option value="Medium">Uncertainty: Medium</option>
              <option value="High">Uncertainty: High</option>
            </select>
          </div>

          <div className="md:col-span-1">
            <div className="flex items-center gap-1 mb-1">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">S (1–5)</label>
              <ScoreGuideButton scoreKey="S" currentValue={form.severity === '' ? undefined : form.severity} />
            </div>
            <ScoreInput
              label="S (1–5)"
              value={form.severity}
              onChange={(v) => setForm({ ...form, severity: v })}
              showError={riskSubmitAttempted}
            />
          </div>
          <div className="md:col-span-1">
            <div className="flex items-center gap-1 mb-1">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">O (1–5)</label>
              <ScoreGuideButton scoreKey="O" currentValue={form.occurrence === '' ? undefined : form.occurrence} />
            </div>
            <ScoreInput
              label="O (1–5)"
              value={form.occurrence}
              onChange={(v) => setForm({ ...form, occurrence: v })}
              showError={riskSubmitAttempted}
            />
          </div>
          <div className="md:col-span-1">
            <div className="flex items-center gap-1 mb-1">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">D (1–5)</label>
              <ScoreGuideButton scoreKey="D" currentValue={form.detectability === '' ? undefined : form.detectability} />
            </div>
            <ScoreInput
              label="D (1–5)"
              value={form.detectability}
              onChange={(v) => setForm({ ...form, detectability: v })}
              showError={riskSubmitAttempted}
            />
          </div>
          <div className="md:col-span-1 flex items-end">
            <div className="w-full rounded-lg bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] px-2 py-1.5 text-center text-xs font-bold text-[var(--color-primary)] inline-flex items-center justify-center gap-1">
              <span>RPN: {rpnValue ?? '–'}</span>
              <ScoreGuideButton scoreKey="RPN" />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Risk Priority Decision</label>
            <select
              value={form.risk_priority_decision}
              onChange={(e) => setForm({ ...form, risk_priority_decision: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            >
              <option>High - Include in DOE</option>
              <option>Medium - Monitor / Evaluate</option>
              <option>Low - Control via Standard SOP</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Documented Rationale</label>
            <input
              placeholder="Scientific rationale for score"
              value={form.rationale}
              onChange={(e) => setForm({ ...form, rationale: e.target.value })}
              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={rpnValue === null}
              onClick={() => {
                if (rpnValue === null) setRiskSubmitAttempted(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Assess Risk
            </button>
          </div>
        </form>
      )}

      {assessments.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2 w-10">#</th>
                <th className="py-3 px-3 min-w-[220px]">Unit Op · Parameter</th>
                <th className="py-3 px-3 w-24">S × O × D</th>
                <th className="py-3 px-3 w-16">RPN</th>
                <th className="py-3 px-3 w-28">Uncertainty</th>
                <th className="py-3 px-3 min-w-[180px]">Decision</th>
                <th className="py-3 px-3 min-w-[200px]">Rationale</th>
                {riskEditMode && (
                  <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {assessments.map((a, idx) => {
                if (editingRiskId === a.id) {
                  return (
                    <tr key={a.id} className="bg-[var(--color-primary-soft)]">
                      <td colSpan={8} className="p-4">
                        <form onSubmit={handleSaveEditRisk} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                          <div className="md:col-span-1">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">S</label>
                            <ScoreInput
                              label="S (1–5)"
                              value={editRiskForm.severity}
                              onChange={(v) => setEditRiskForm({ ...editRiskForm, severity: v })}
                              showError={editRiskSubmitAttempted}
                            />
                          </div>
                          <div className="md:col-span-1">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">O</label>
                            <ScoreInput
                              label="O (1–5)"
                              value={editRiskForm.occurrence}
                              onChange={(v) => setEditRiskForm({ ...editRiskForm, occurrence: v })}
                              showError={editRiskSubmitAttempted}
                            />
                          </div>
                          <div className="md:col-span-1">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">D</label>
                            <ScoreInput
                              label="D (1–5)"
                              value={editRiskForm.detectability}
                              onChange={(v) => setEditRiskForm({ ...editRiskForm, detectability: v })}
                              showError={editRiskSubmitAttempted}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Uncertainty</label>
                            <select
                              value={editRiskForm.uncertainty_level}
                              onChange={(e) => setEditRiskForm({ ...editRiskForm, uncertainty_level: e.target.value })}
                              className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                            >
                              <option value="Low">Low</option>
                              <option value="Medium">Medium</option>
                              <option value="High">High</option>
                            </select>
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Decision</label>
                            <select
                              value={editRiskForm.risk_priority_decision}
                              onChange={(e) =>
                                setEditRiskForm({ ...editRiskForm, risk_priority_decision: e.target.value })
                              }
                              className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                            >
                              <option>High - Include in DOE</option>
                              <option>Medium - Monitor / Evaluate</option>
                              <option>Low - Control via Standard SOP</option>
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Rationale</label>
                            <input
                              placeholder="Rationale"
                              value={editRiskForm.rationale}
                              onChange={(e) => setEditRiskForm({ ...editRiskForm, rationale: e.target.value })}
                              className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                            />
                          </div>
                          <div className="md:col-span-2 flex items-center justify-end gap-2">
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRiskId(null)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={a.id} className="hover:bg-[var(--surface-canvas)] transition-colors align-top">
                    <td className="py-3 pl-4 pr-2 text-xs font-medium text-[var(--text-secondary)]">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[var(--text-primary)]">{a.parameter_name}</div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {a.unit_operation_name}
                        {a.cqa_name ? ` → ${a.cqa_name}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                      {a.severity} × {a.occurrence} × {a.detectability}
                    </td>
                    <td className="py-3 px-3 font-bold text-[var(--text-primary)]">{a.rpn}</td>
                    <td className="py-3 px-3">
                      <span className="inline-block text-xs px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                        {a.uncertainty_level}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap ${
                          a.risk_priority_decision.startsWith('High')
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : a.risk_priority_decision.startsWith('Medium')
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {a.risk_priority_decision.startsWith('High') ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {a.risk_priority_decision}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {a.rationale || '—'}
                    </td>
                    {riskEditMode && (
                      <td className="py-3 pl-2 pr-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditRisk(a)}
                            title="Edit assessment"
                            aria-label="Edit assessment"
                            className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteRiskAssessment(a.id);
                              load();
                            }}
                            title="Delete assessment"
                            aria-label="Delete assessment"
                            className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
