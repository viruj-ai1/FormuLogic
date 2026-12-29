import React, { useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type { DoeFactor } from '../api/client';

export interface HardConstraintRule {
  id: string;
  name: string;
  type: 'linear_inequality' | 'disallowed_combination';
  unit_mode: 'actual' | 'coded';
  expression: string;
}

interface HardConstraintsPanelProps {
  factors: DoeFactor[];
  constraints: HardConstraintRule[];
  onChange: (next: HardConstraintRule[]) => void;
}

export const HardConstraintsPanel: React.FC<HardConstraintsPanelProps> = ({
  factors,
  constraints,
  onChange,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<'linear_inequality' | 'disallowed_combination'>('linear_inequality');
  const [unitMode, setUnitMode] = useState<'actual' | 'coded'>('actual');
  const [expression, setExpression] = useState('');
  const [error, setError] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const expr = expression.trim();
    if (!expr) {
      setError('Enter a constraint expression (e.g., A <= 44 or A + 5*B <= 80).');
      return;
    }
    if (type === 'linear_inequality' && !/(<=|>=|<|>|==)/.test(expr)) {
      setError('Linear inequality must include an operator (<=, >=, <, >, ==).');
      return;
    }
    setError('');
    const next: HardConstraintRule = {
      id: `hc-${Date.now()}`,
      name: name.trim() || (type === 'linear_inequality' ? 'Linear Constraint' : 'Disallowed Combination'),
      type,
      unit_mode: unitMode,
      expression: expr,
    };
    onChange([...constraints, next]);
    setName('');
    setExpression('');
  };

  const handleDelete = (id: string) => {
    onChange(constraints.filter((c) => c.id !== id));
  };

  const factorHint = factors.map((f) => `${f.code}=${f.name}`).join(', ');

  return (
    <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          Hard Constraints (Unsafe Regions &amp; Disallowed Combinations)
        </h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Define linear inequalities or disallowed combinations to exclude unsafe runs from design generation and optimization.
          {factorHint ? ` Factors: ${factorHint}.` : ''}
        </p>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 bg-[var(--surface-canvas)] p-3 rounded-lg border border-[var(--border)]">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Rule Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Enzyme thermal limit"
            className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs bg-[var(--surface-card)]"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'linear_inequality' | 'disallowed_combination')}
            className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs bg-[var(--surface-card)]"
          >
            <option value="linear_inequality">Linear Inequality</option>
            <option value="disallowed_combination">Disallowed Combo</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Units</label>
          <select
            value={unitMode}
            onChange={(e) => setUnitMode(e.target.value as 'actual' | 'coded')}
            className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs bg-[var(--surface-card)]"
          >
            <option value="actual">Actual</option>
            <option value="coded">Coded (-1..+1)</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Expression *</label>
          <input
            value={expression}
            onChange={(e) => setExpression(e.target.value)}
            placeholder={
              type === 'linear_inequality' ? 'A <= 44 or A + 5*B <= 80' : 'NOT (A > 44 AND B > 9)'
            }
            className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs bg-[var(--surface-card)]"
          />
        </div>
        <div className="md:col-span-2 flex items-end">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Rule
          </button>
        </div>
        {error && (
          <div className="md:col-span-12 flex items-center gap-1.5 text-[11px] text-rose-700 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {error}
          </div>
        )}
      </form>

      {constraints.length > 0 && (
        <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
          {constraints.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-[var(--text-primary)]">{c.name}</span>
                <span className="ml-2 px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[10px] font-medium text-[var(--text-secondary)]">
                  {c.type === 'linear_inequality' ? 'Linear' : 'Disallowed'} · {c.unit_mode}
                </span>
                <div className="font-mono text-[11px] text-[var(--text-secondary)] mt-0.5">{c.expression}</div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(c.id)}
                className="p-1.5 rounded hover:bg-rose-50 text-[var(--text-secondary)] hover:text-rose-600 cursor-pointer"
                title="Remove rule"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
