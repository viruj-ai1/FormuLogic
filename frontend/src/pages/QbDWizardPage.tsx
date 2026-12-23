import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../services/api';

interface FactorSuggestion {
  factor: string;
  operation: string;
  linked_cqa: string;
  suggested_screening_range: string;
  why: string;
  confidence: 'high' | 'medium' | 'low';
  source: string;
  decision?: 'accepted' | 'edited' | 'rejected';
  rejection_comment?: string;
}

export function QbDWizardPage() {
  const navigate = useNavigate();
  const [qtpp, setQtpp] = useState('Assay 98.0 - 102.0%');
  const [cqaName, setCqaName] = useState('Assay / Purity');
  const [cqaSpec, setCqaSpec] = useState('>= 98.0%');
  const [cqaMethod, setCqaMethod] = useState('HPLC');
  const [cqaCriticality, setCqaCriticality] = useState('CQA');
  const [stepType, setStepType] = useState('Chemical Reaction');
  const [solventNotes, setSolventNotes] = useState('');

  const [suggestions, setSuggestions] = useState<FactorSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSuggest = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ recommendations: FactorSuggestion[] }>('/api/qbd/suggest-factors', {
        method: 'POST',
        body: JSON.stringify({
          qtpp_items: [{ quality_attribute: qtpp }],
          cqas: [{ attribute_name: cqaName, acceptance_criteria: cqaSpec, analytical_method: cqaMethod, criticality_decision: cqaCriticality }],
          unit_operations: [stepType],
          notes: solventNotes,
        }),
      });
      setSuggestions(res.recommendations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to suggest factors');
    } finally {
      setLoading(false);
    }
  };

  const updateRow = (idx: number, patch: Partial<FactorSuggestion>) => {
    setSuggestions((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const allReviewed =
    suggestions.length > 0 &&
    suggestions.every(
      (s) =>
        s.decision === 'accepted' ||
        s.decision === 'edited' ||
        (s.decision === 'rejected' && Boolean(s.rejection_comment?.trim()))
    );

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-4 py-3 text-sm text-blue-900">
        <strong>Note:</strong> Suggested starting region - hypotheses to test, not proven optimum.
      </div>

      <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
        <h2 className="text-base font-semibold">1. QTPP, CQA & Process Step</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input value={qtpp} onChange={(e) => setQtpp(e.target.value)} placeholder="QTPP Target" className="rounded border px-3 py-1.5 text-sm" />
          <input value={cqaName} onChange={(e) => setCqaName(e.target.value)} placeholder="CQA Name" className="rounded border px-3 py-1.5 text-sm" />
          <input value={cqaSpec} onChange={(e) => setCqaSpec(e.target.value)} placeholder="Specification" className="rounded border px-3 py-1.5 text-sm" />
          <input value={cqaMethod} onChange={(e) => setCqaMethod(e.target.value)} placeholder="Analytical Method" className="rounded border px-3 py-1.5 text-sm" />
          <select value={cqaCriticality} onChange={(e) => setCqaCriticality(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
            <option value="CQA">CQA</option>
            <option value="Potential CQA">Potential CQA</option>
          </select>
          <select value={stepType} onChange={(e) => setStepType(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
            <option value="Chemical Reaction">Chemical Reaction</option>
            <option value="Crystallization">Crystallization</option>
            <option value="Drying">Drying</option>
            <option value="Milling">Milling</option>
          </select>
        </div>
        <textarea
          value={solventNotes}
          onChange={(e) => setSolventNotes(e.target.value)}
          placeholder="Optional solvent / reaction-class notes..."
          className="w-full rounded border px-3 py-1.5 text-sm"
          rows={2}
        />
        <button type="button" onClick={handleSuggest} disabled={loading} className="rounded bg-[var(--color-primary)] px-4 py-2 text-sm text-white">
          {loading ? 'Suggesting...' : 'Suggest factors'}
        </button>
        {error && <div className="text-sm text-red-600">{error}</div>}
      </div>

      {suggestions.length > 0 && (
        <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
          <h2 className="text-base font-semibold">2. Review Candidate Factors</h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-[var(--text-secondary)]">
                <th className="py-2">Factor</th><th>Linked CQA</th><th>Range</th><th>Why</th><th>Confidence</th><th>Source</th><th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {suggestions.map((s, idx) => (
                <tr key={idx} className="border-b align-top">
                  <td className="py-2 font-medium">{s.factor}</td>
                  <td className="py-2">{s.linked_cqa}</td>
                  <td className="py-2">
                    <input
                      value={s.suggested_screening_range}
                      onChange={(e) => updateRow(idx, { suggested_screening_range: e.target.value, decision: 'edited' })}
                      className="w-28 rounded border px-1.5 py-0.5"
                    />
                  </td>
                  <td className="py-2 max-w-xs">{s.why}</td>
                  <td className="py-2"><span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5">{s.confidence}</span></td>
                  <td className="py-2"><span className="rounded bg-[var(--color-primary-soft)] px-2 py-0.5 text-[var(--color-primary)]">{s.source}</span></td>
                  <td className="py-2 space-y-1">
                    <div className="flex gap-1">
                      <button type="button" onClick={() => updateRow(idx, { decision: 'accepted' })} className="rounded border px-2 py-0.5">Accept</button>
                      <button type="button" onClick={() => updateRow(idx, { decision: 'rejected' })} className="rounded border px-2 py-0.5">Reject</button>
                    </div>
                    {s.decision === 'rejected' && (
                      <input
                        value={s.rejection_comment || ''}
                        onChange={(e) => updateRow(idx, { rejection_comment: e.target.value })}
                        placeholder="Rejection reason (required)"
                        className="w-full rounded border border-red-300 px-1.5 py-0.5"
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            disabled={!allReviewed}
            onClick={() => navigate('/doe-studies')}
            className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            Proceed to DOE Study Builder
          </button>
        </div>
      )}
    </div>
  );
}
