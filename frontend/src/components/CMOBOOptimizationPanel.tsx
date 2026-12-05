import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  History,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type DoeFactor, type DoeResponse } from '../api/client';
import { PlotlyChart } from './PlotlyChart';

interface FactorBoundRow {
  name: string;
  low: string;
  high: string;
  type: 'continuous' | 'discrete';
  tolerance: string;
}

interface ResponseConfigRow {
  name: string;
  label: string;
  unit: string;
  goal: 'maximize' | 'minimize';
  minLimit: string;
  maxLimit: string;
  enforcement: 'hard' | 'soft';
}

interface LinearConstraintRow {
  id: string;
  factorA: string;
  coeffA: string;
  factorB: string;
  coeffB: string;
  sense: '<=' | '>=';
  rhs: string;
}

export const CMOBOOptimizationPanel: React.FC<{
  studyId: number;
  factors: DoeFactor[];
  responses: DoeResponse[];
}> = ({ studyId, factors, responses }) => {
  const [factorRows, setFactorRows] = useState<FactorBoundRow[]>([]);
  const [respRows, setRespRows] = useState<ResponseConfigRow[]>([]);
  const [linearConstraints, setLinearConstraints] = useState<LinearConstraintRow[]>([]);
  const [nCandidates, setNCandidates] = useState<number>(5);
  const [seed, setSeed] = useState<string>('42');
  const [runAsync, setRunAsync] = useState<boolean>(true);

  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(true);

  const [paretoX, setParetoX] = useState<string>('');
  const [paretoY, setParetoY] = useState<string>('');

  // Feedback form state for selected candidate
  const [selectedCandIdx, setSelectedCandIdx] = useState<number>(0);
  const [feedbackResponses, setFeedbackResponses] = useState<Record<string, string>>({});
  const [feedbackBatch, setFeedbackBatch] = useState<string>('');
  const [feedbackOperator, setFeedbackOperator] = useState<string>('Scientist');
  const [feedbackNotes, setFeedbackNotes] = useState<string>('');
  const [submittingFeedback, setSubmittingFeedback] = useState<boolean>(false);

  // Initialize factor bounds & tolerances from DOE factors
  useEffect(() => {
    setFactorRows(
      factors
        .filter((f) => f.low_level !== null && f.high_level !== null)
        .map((f) => ({
          name: f.code,
          low: String(f.low_level ?? 0),
          high: String(f.high_level ?? 1),
          type: f.factor_type.toLowerCase() === 'categorical' ? 'discrete' : 'continuous',
          tolerance: '0',
        }))
    );
  }, [factors]);

  // Pre-fill objectives and CQA limits from CQA derivation / DOE responses
  useEffect(() => {
    const mapped: ResponseConfigRow[] = responses.map((r) => ({
      name: r.code,
      label: r.name,
      unit: r.unit,
      goal: r.goal.toLowerCase() === 'minimize' ? 'minimize' : 'maximize',
      minLimit: r.lower_spec != null ? String(r.lower_spec) : '',
      maxLimit: r.upper_spec != null ? String(r.upper_spec) : '',
      enforcement: 'hard',
    }));
    setRespRows(mapped);
    if (mapped.length >= 2) {
      setParetoX((prev) => prev || mapped[0].name);
      setParetoY((prev) => prev || mapped[1].name);
    } else if (mapped.length === 1) {
      setParetoX(mapped[0].name);
      setParetoY(mapped[0].name);
    }
  }, [responses]);

  const loadHistory = async () => {
    try {
      const list = await api.cmoboHistory(studyId);
      setHistory(list || []);
    } catch {
      // ignore if no history yet
    }
  };

  useEffect(() => {
    loadHistory();
  }, [studyId]);

  const buildPayload = () => {
    const parsedFactors = factorRows.map((f) => ({
      name: f.name,
      low: Number(f.low),
      high: Number(f.high),
      type: f.type,
    }));

    const parsedResponses = respRows.map((r) => ({
      name: r.name,
      goal: r.goal,
      min_limit: r.enforcement === 'hard' && r.minLimit !== '' ? Number(r.minLimit) : null,
      max_limit: r.enforcement === 'hard' && r.maxLimit !== '' ? Number(r.maxLimit) : null,
      weight: 1.0,
    }));

    const constraints: any[] = [];
    for (const f of factorRows) {
      const lo = Number(f.low);
      const hi = Number(f.high);
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        constraints.push({
          kind: 'factor_bound',
          enforcement: 'hard',
          target_name: f.name,
          lower: lo,
          upper: hi,
        });
      }
    }
    for (const r of respRows) {
      if (r.minLimit !== '' || r.maxLimit !== '') {
        constraints.push({
          kind: 'response_limit',
          enforcement: r.enforcement,
          target_name: r.name,
          lower: r.minLimit !== '' ? Number(r.minLimit) : null,
          upper: r.maxLimit !== '' ? Number(r.maxLimit) : null,
          penalty_weight: 1.0,
        });
      }
    }
    for (const lc of linearConstraints) {
      if (lc.factorA && lc.rhs !== '') {
        const coeffs: Record<string, number> = { [lc.factorA]: Number(lc.coeffA || 1) };
        if (lc.factorB && lc.factorB !== lc.factorA) {
          coeffs[lc.factorB] = Number(lc.coeffB || 1);
        }
        constraints.push({
          kind: 'linear_factor',
          enforcement: 'hard',
          coefficients: coeffs,
          sense: lc.sense,
          rhs: Number(lc.rhs),
        });
      }
    }

    const factorTolerances: Record<string, number> = {};
    for (const f of factorRows) {
      const tol = Number(f.tolerance);
      if (Number.isFinite(tol) && tol > 0) {
        factorTolerances[f.name] = tol;
      }
    }

    return {
      experiment_id: studyId,
      factors: parsedFactors,
      responses: parsedResponses,
      constraints,
      n_candidates: Math.min(10, Math.max(5, nCandidates)),
      mc_samples: 64,
      factor_tolerances: factorTolerances,
      seed: seed.trim() === '' ? null : Number(seed),
      run_async: runAsync,
    };
  };

  const handleRunCmobo = async () => {
    setError('');
    setRunning(true);
    try {
      const payload = buildPayload();
      const res = await api.cmoboSuggest(payload);

      if (res?.job_id && res?.status !== 'completed') {
        // Poll async background job
        let current = res;
        for (let attempt = 0; attempt < 180; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          current = await api.cmoboJobStatus(res.job_id);
          if (current.status === 'completed') {
            setResult(current.result);
            setSelectedCandIdx(0);
            setFeedbackResponses({});
            toast.success(`Proposed ${current.result?.candidates?.length ?? 0} CMOBO candidates`);
            await loadHistory();
            return;
          }
          if (current.status === 'failed') {
            throw new Error(current.error || 'CMOBO background job failed.');
          }
        }
        throw new Error('CMOBO optimization timed out.');
      }

      setResult(res);
      setSelectedCandIdx(0);
      setFeedbackResponses({});
      toast.success(`Proposed ${res.candidates?.length ?? 0} CMOBO candidates`);
      await loadHistory();
    } catch (e: any) {
      setError(e.message || 'CMOBO optimization failed.');
      toast.error(e.message || 'CMOBO optimization failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const cand = result?.candidates?.[selectedCandIdx];
    if (!cand) return;

    const respPayload: Record<string, number> = {};
    for (const r of respRows) {
      const raw = feedbackResponses[r.name];
      if (raw === undefined || raw === '') {
        toast.error(`Enter observed value for ${r.name}`);
        return;
      }
      respPayload[r.name] = Number(raw);
    }

    setSubmittingFeedback(true);
    try {
      await api.cmoboFeedback({
        experiment_id: studyId,
        runs: [
          {
            factors: cand.factors,
            responses: respPayload,
            batch_id: feedbackBatch,
            operator: feedbackOperator,
            observations: feedbackNotes,
          },
        ],
      });
      toast.success('Confirmation run saved (source: cmobo_confirmation). Running next CMOBO round...');
      setFeedbackResponses({});
      setFeedbackNotes('');
      await handleRunCmobo();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save CMOBO confirmation run.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const lowQualityResponses = useMemo(() => {
    if (!result?.model_quality) return [];
    return Object.entries(result.model_quality)
      .filter(([, m]: [string, any]) => m && m.reliable === false)
      .map(([name, m]: [string, any]) => `${name} (LOO R² = ${Number(m.r2).toFixed(2)})`);
  }, [result]);

  const paretoPlotData = useMemo(() => {
    if (!result || !paretoX || !paretoY) return [];
    const obs = (result.observed_pareto_front || []) as Array<any>;
    const cands = (result.candidates || []) as Array<any>;

    const traces: any[] = [];
    if (obs.length > 0) {
      traces.push({
        x: obs.map((o) => o.responses?.[paretoX]),
        y: obs.map((o) => o.responses?.[paretoY]),
        mode: 'markers',
        type: 'scatter',
        name: 'Observed Feasible Pareto Front',
        marker: { color: '#10b981', size: 9, symbol: 'diamond' },
      });
    }
    if (cands.length > 0) {
      traces.push({
        x: cands.map((c) => c.predicted_means?.[paretoX]),
        y: cands.map((c) => c.predicted_means?.[paretoY]),
        mode: 'markers+text',
        type: 'scatter',
        name: 'CMOBO Suggested Candidates',
        text: cands.map((c) => `#${c.rank}`),
        textposition: 'top center',
        marker: { color: '#4f46e5', size: 11, line: { color: '#ffffff', width: 1.5 } },
      });
    }
    return traces;
  }, [result, paretoX, paretoY]);

  const paretoShapes = useMemo(() => {
    const shapes: any[] = [];
    const rx = respRows.find((r) => r.name === paretoX);
    const ry = respRows.find((r) => r.name === paretoY);
    if (rx?.minLimit) {
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: Number(rx.minLimit),
        x1: Number(rx.minLimit),
        y0: 0,
        y1: 1,
        line: { color: '#f59e0b', width: 1.5, dash: 'dot' },
      });
    }
    if (rx?.maxLimit) {
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: Number(rx.maxLimit),
        x1: Number(rx.maxLimit),
        y0: 0,
        y1: 1,
        line: { color: '#f59e0b', width: 1.5, dash: 'dot' },
      });
    }
    if (ry?.minLimit) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: Number(ry.minLimit),
        y1: Number(ry.minLimit),
        line: { color: '#f59e0b', width: 1.5, dash: 'dot' },
      });
    }
    if (ry?.maxLimit) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: Number(ry.maxLimit),
        y1: Number(ry.maxLimit),
        line: { color: '#f59e0b', width: 1.5, dash: 'dot' },
      });
    }
    return shapes;
  }, [respRows, paretoX, paretoY]);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 flex items-start gap-2.5 text-xs text-rose-900">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">CMOBO Optimization Notice</div>
            <div className="mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {/* Configuration: Objectives, Constraints & Settings */}
      <div className="card-surface p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Constrained Multi-Objective Bayesian Optimization (CMOBO)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              DoE and QbD Platform · Fit Gaussian Process surrogates and propose feasible Pareto-optimal confirmation runs via qLogNEHVI.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunCmobo}
            disabled={running}
            className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Optimizing...' : 'Run CMOBO Optimization'}
          </button>
        </div>

        {/* Objective & CQA Limit Editor */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Objectives &amp; CQA Limits (Pre-filled from CQA Derivation)
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Response</th>
                  <th className="py-2.5 px-3">Objective</th>
                  <th className="py-2.5 px-3">Min Limit</th>
                  <th className="py-2.5 px-3">Max Limit</th>
                  <th className="py-2.5 px-3">Enforcement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {respRows.map((r, idx) => (
                  <tr key={r.name}>
                    <td className="py-2 px-3 font-semibold text-slate-800">
                      {r.name} · {r.label}{' '}
                      {r.unit && <span className="text-slate-400 font-normal">({r.unit})</span>}
                    </td>
                    <td className="py-2 px-3">
                      <select
                        value={r.goal}
                        onChange={(e) => {
                          const next = [...respRows];
                          next[idx] = { ...r, goal: e.target.value as 'maximize' | 'minimize' };
                          setRespRows(next);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium"
                      >
                        <option value="maximize">Maximize</option>
                        <option value="minimize">Minimize</option>
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        value={r.minLimit}
                        placeholder="Optional"
                        onChange={(e) => {
                          const next = [...respRows];
                          next[idx] = { ...r, minLimit: e.target.value };
                          setRespRows(next);
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        value={r.maxLimit}
                        placeholder="Optional"
                        onChange={(e) => {
                          const next = [...respRows];
                          next[idx] = { ...r, maxLimit: e.target.value };
                          setRespRows(next);
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...respRows];
                          next[idx] = {
                            ...r,
                            enforcement: r.enforcement === 'hard' ? 'soft' : 'hard',
                          };
                          setRespRows(next);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                          r.enforcement === 'hard'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {r.enforcement === 'hard' ? 'Hard Limit' : 'Soft Penalty'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Factor Bounds & Robustness Tolerances */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Factor Search Bounds &amp; Process Tolerances (±)
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Factor</th>
                  <th className="py-2.5 px-3">Low Bound</th>
                  <th className="py-2.5 px-3">High Bound</th>
                  <th className="py-2.5 px-3">Robustness Tolerance (±)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {factorRows.map((f, idx) => (
                  <tr key={f.name}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{f.name}</td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        value={f.low}
                        onChange={(e) => {
                          const next = [...factorRows];
                          next[idx] = { ...f, low: e.target.value };
                          setFactorRows(next);
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        value={f.high}
                        onChange={(e) => {
                          const next = [...factorRows];
                          next[idx] = { ...f, high: e.target.value };
                          setFactorRows(next);
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={f.tolerance}
                        onChange={(e) => {
                          const next = [...factorRows];
                          next[idx] = { ...f, tolerance: e.target.value };
                          setFactorRows(next);
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Linear Constraints + Settings */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Linear Factor Constraints (Optional)
              </span>
              <button
                type="button"
                onClick={() =>
                  setLinearConstraints((prev) => [
                    ...prev,
                    {
                      id: String(Date.now()),
                      factorA: factorRows[0]?.name || '',
                      coeffA: '1',
                      factorB: factorRows[1]?.name || '',
                      coeffB: '1',
                      sense: '<=',
                      rhs: '1',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Linear Constraint
              </button>
            </div>
            {linearConstraints.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                No linear factor constraints (e.g. SolventA + SolventB ≤ 1.0).
              </p>
            ) : (
              <div className="space-y-2">
                {linearConstraints.map((lc, idx) => (
                  <div key={lc.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                    <input
                      type="number"
                      step="any"
                      value={lc.coeffA}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, coeffA: e.target.value };
                        setLinearConstraints(next);
                      }}
                      className="w-14 rounded border border-slate-200 px-1.5 py-1 font-mono"
                    />
                    <select
                      value={lc.factorA}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, factorA: e.target.value };
                        setLinearConstraints(next);
                      }}
                      className="rounded border border-slate-200 px-1.5 py-1"
                    >
                      {factorRows.map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <span>+</span>
                    <input
                      type="number"
                      step="any"
                      value={lc.coeffB}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, coeffB: e.target.value };
                        setLinearConstraints(next);
                      }}
                      className="w-14 rounded border border-slate-200 px-1.5 py-1 font-mono"
                    />
                    <select
                      value={lc.factorB}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, factorB: e.target.value };
                        setLinearConstraints(next);
                      }}
                      className="rounded border border-slate-200 px-1.5 py-1"
                    >
                      {factorRows.map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={lc.sense}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, sense: e.target.value as '<=' | '>=' };
                        setLinearConstraints(next);
                      }}
                      className="rounded border border-slate-200 px-1.5 py-1"
                    >
                      <option value="<=">≤</option>
                      <option value=">=">≥</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      value={lc.rhs}
                      onChange={(e) => {
                        const next = [...linearConstraints];
                        next[idx] = { ...lc, rhs: e.target.value };
                        setLinearConstraints(next);
                      }}
                      className="w-16 rounded border border-slate-200 px-1.5 py-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLinearConstraints((prev) => prev.filter((item) => item.id !== lc.id))
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Candidates (5–10)
              </label>
              <input
                type="number"
                min={5}
                max={10}
                value={nCandidates}
                onChange={(e) => setNCandidates(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Random Seed
              </label>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={runAsync}
                onChange={(e) => setRunAsync(e.target.checked)}
              />
              Run as Background Job
            </label>
          </div>
        </div>
      </div>

      {/* Results View */}
      {result && (
        <div className="space-y-6">
          {(lowQualityResponses.length > 0 || (result.warnings && result.warnings.length > 0)) && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-4 space-y-1.5 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Model &amp; Feasibility Warnings</span>
              </div>
              {lowQualityResponses.length > 0 && (
                <p>
                  Low GP cross-validation quality detected for:{' '}
                  <strong>{lowQualityResponses.join(', ')}</strong>. Collect additional runs before relying on extrapolations.
                </p>
              )}
              {(result.warnings || []).map((w: string, i: number) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}

          {/* Candidate Table */}
          <div className="card-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  Proposed CMOBO Candidates (Round #{result.round_id})
                </h4>
                <p className="text-xs text-slate-500">
                  Ranked by feasibility probability, then expected hypervolume contribution.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                {Object.entries(result.model_quality || {}).map(([name, m]: [string, any]) => (
                  <span
                    key={name}
                    className={`px-2.5 py-1 rounded-full border font-medium ${
                      m.reliable
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {name}: R² {Number(m.r2).toFixed(2)} · RMSE {Number(m.rmse).toFixed(2)}
                  </span>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Rank</th>
                    {factorRows.map((f) => (
                      <th key={f.name} className="py-2.5 px-3">
                        {f.name}
                      </th>
                    ))}
                    {respRows.map((r) => (
                      <th key={r.name} className="py-2.5 px-3">
                        {r.name} (Mean ± SD)
                      </th>
                    ))}
                    <th className="py-2.5 px-3">Feasibility</th>
                    <th className="py-2.5 px-3">MC Robustness</th>
                    <th className="py-2.5 px-3 text-right">Log Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(result.candidates || []).map((c: any, idx: number) => {
                    const robProb =
                      c.robustness?.perturbed_joint_pass_probability ??
                      c.robustness?.joint_pass_probability ??
                      c.robustness_score;
                    return (
                      <tr
                        key={c.rank}
                        className={selectedCandIdx === idx ? 'bg-indigo-50/40' : 'bg-white'}
                      >
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span>#{c.rank}</span>
                            {c.is_pareto && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                Pareto
                              </span>
                            )}
                          </div>
                        </td>
                        {factorRows.map((f) => (
                          <td key={f.name} className="py-2.5 px-3 font-mono text-slate-800">
                            {Number(c.factors?.[f.name]).toFixed(2)}
                          </td>
                        ))}
                        {respRows.map((r) => (
                          <td key={r.name} className="py-2.5 px-3 font-mono text-slate-700">
                            {Number(c.predicted_means?.[r.name]).toFixed(2)} ±{' '}
                            {Number(c.predicted_stds?.[r.name]).toFixed(2)}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 font-semibold text-indigo-700">
                          {(Number(c.feasibility_probability) * 100).toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-emerald-700">
                          {robProb != null ? `${(Number(robProb) * 100).toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedCandIdx(idx)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                              selectedCandIdx === idx
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {selectedCandIdx === idx ? 'Selected' : 'Select'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pareto Front Plot + Enter Experimental Results */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Pareto Front &amp; Feasible Region
                </h4>
                {respRows.length >= 2 && (
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={paretoX}
                      onChange={(e) => setParetoX(e.target.value)}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    >
                      {respRows.map((r) => (
                        <option key={r.name} value={r.name}>
                          X: {r.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={paretoY}
                      onChange={(e) => setParetoY(e.target.value)}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    >
                      {respRows.map((r) => (
                        <option key={r.name} value={r.name}>
                          Y: {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="h-[320px] w-full">
                <PlotlyChart
                  data={paretoPlotData}
                  layout={{
                    margin: { l: 55, r: 20, t: 20, b: 45 },
                    xaxis: { title: paretoX },
                    yaxis: { title: paretoY },
                    shapes: paretoShapes,
                    legend: { orientation: 'h', y: -0.22 },
                    autosize: true,
                  }}
                />
              </div>
            </div>

            {/* Enter Experimental Results Form */}
            <form onSubmit={handleSubmitFeedback} className="card-surface p-6 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-indigo-600" />
                  Enter Experimental Results (Candidate #{result.candidates?.[selectedCandIdx]?.rank ?? 1})
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saves confirmation results (<code className="font-mono">cmobo_confirmation</code>) and triggers the next suggestion round.
                </p>
              </div>

              {result.candidates?.[selectedCandIdx] && (
                <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                  {Object.entries(result.candidates[selectedCandIdx].factors || {}).map(
                    ([k, v]: [string, any]) => (
                      <span
                        key={k}
                        className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/70 font-mono"
                      >
                        {k}: {Number(v).toFixed(2)}
                      </span>
                    )
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {respRows.map((r) => (
                  <div key={r.name}>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Observed {r.name} {r.unit ? `(${r.unit})` : ''}
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={feedbackResponses[r.name] ?? ''}
                      onChange={(e) =>
                        setFeedbackResponses((prev) => ({ ...prev, [r.name]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Batch ID
                  </label>
                  <input
                    type="text"
                    value={feedbackBatch}
                    onChange={(e) => setFeedbackBatch(e.target.value)}
                    placeholder="e.g. CMOBO-01"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Operator
                  </label>
                  <input
                    type="text"
                    value={feedbackOperator}
                    onChange={(e) => setFeedbackOperator(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Lab Observations
                </label>
                <input
                  type="text"
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="Optional workup / appearance notes"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submittingFeedback || (result.candidates || []).length === 0}
                className="btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submittingFeedback
                  ? 'Saving & Optimizing Next Round...'
                  : 'Save Confirmation & Suggest Next Round'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Round History Panel */}
      <div className="card-surface p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            CMOBO Round History ({history.length})
          </h4>
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
          >
            {showHistory ? 'Hide' : 'Show'}
          </button>
        </div>

        {showHistory && (
          history.length === 0 ? (
            <p className="text-xs text-slate-500">
              No CMOBO optimization rounds saved yet for this experiment.
            </p>
          ) : (
            <div className="space-y-2">
              {history.map((round) => (
                <div
                  key={round.round_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-800">
                      Round #{round.round_id} · {round.candidates?.length || 0} candidates · Seed{' '}
                      <span className="font-mono">{round.seed ?? 'random'}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {new Date(round.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(round);
                      setSelectedCandIdx(0);
                    }}
                    className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Load Round
                  </button>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
