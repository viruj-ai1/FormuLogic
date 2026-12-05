import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { api, type DoeFactor, type DoeResponse, type DoeRun } from '../api/client';
import {
  buildFactorSummary,
  InteractiveScatterPlot,
  ParetoEffectsChart,
} from './AnalysisDiagnosticCharts';

export const Phase6AnalysisPanel: React.FC<{
  studyId: number;
  responses: DoeResponse[];
  runs?: DoeRun[];
  factors?: DoeFactor[];
}> = ({ studyId, responses, runs = [], factors = [] }) => {
  const [selectedResp, setSelectedResp] = useState<string>(responses[0]?.code || '');
  const [transformation, setTransformation] = useState<string>('None');
  const [mainEff, setMainEff] = useState(true);
  const [twoFi, setTwoFi] = useState(true);
  const [quad, setQuad] = useState(true);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<any | null>(null);
  const [error, setError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [adeqNotes, setAdeqNotes] = useState('');

  useEffect(() => {
    if (!selectedResp && responses.length > 0) setSelectedResp(responses[0].code);
  }, [responses]);

  const loadAnalyses = async () => {
    const list = await api.listDoeAnalyses(studyId);
    setAnalyses(list);
    if (list.length > 0 && !activeAnalysis) {
      setActiveAnalysis(list[0]);
      setAdeqNotes(list[0].adequacy_notes || '');
    }
  };

  useEffect(() => {
    loadAnalyses();
  }, [studyId]);

  const handleRunAnalysis = async () => {
    if (!selectedResp) return;
    setError('');
    setAnalyzing(true);
    try {
      const res = await api.analyzeDoeStudy(studyId, {
        response_code: selectedResp,
        transformation,
        main_effects: mainEff,
        two_factor_interactions: twoFi,
        quadratic_effects: quad,
      });
      setActiveAnalysis(res);
      setAdeqNotes('');
      loadAnalyses();
      toast.success(`Statistical analysis completed for ${selectedResp}`);
    } catch (err: any) {
      setError(err.message || 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAdequacy = async (decision: string) => {
    if (!activeAnalysis) return;
    const upd = await api.updateAnalysisAdequacy(activeAnalysis.id, decision, adeqNotes);
    setActiveAnalysis({ ...activeAnalysis, ...upd });
    loadAnalyses();
  };

  const r = activeAnalysis?.results;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-indigo-600" />
          Step 20–26 · Statistical Analysis Engine
        </h3>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          <select
            value={selectedResp}
            onChange={(e) => setSelectedResp(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {responses.map((resp) => (
              <option key={resp.id} value={resp.code}>
                {resp.code} · {resp.name}
              </option>
            ))}
          </select>

          <select
            value={transformation}
            onChange={(e) => setTransformation(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="None">Transform: None</option>
            <option value="Log10">Transform: Log10</option>
            <option value="Sqrt">Transform: Sqrt</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={mainEff} onChange={(e) => setMainEff(e.target.checked)} />
            Main
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={twoFi} onChange={(e) => setTwoFi(e.target.checked)} />
            2FI
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={quad} onChange={(e) => setQuad(e.target.checked)} />
            Quadratic
          </label>

          <button
            onClick={handleRunAnalysis}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            Fit Model & Analyze
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200/80 bg-rose-50/70 p-3.5 flex items-start gap-2.5 text-xs text-rose-900">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Analysis could not run</div>
              <div className="text-rose-800/90 mt-0.5">{error}</div>
            </div>
          </div>
        )}

        {analyses.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {analyses.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  setActiveAnalysis(a);
                  setAdeqNotes(a.adequacy_notes || '');
                }}
                className={`text-xs px-2.5 py-1 rounded-md border cursor-pointer ${
                  activeAnalysis?.id === a.id
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {a.response_code} v{a.version} ({a.transformation})
              </button>
            ))}
          </div>
        )}
      </div>

      {analyzing && (
        <div className="space-y-6 animate-pulse" aria-label="Running statistical analysis">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card-surface p-4 space-y-2">
                <div className="h-3 w-20 rounded bg-slate-200/70" />
                <div className="h-7 w-16 rounded bg-indigo-100/70" />
                <div className="h-3 w-24 rounded bg-slate-100" />
              </div>
            ))}
          </div>
          <div className="card-surface p-5 space-y-3">
            <div className="h-4 w-56 rounded bg-slate-200/80" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-7 w-full rounded bg-slate-100" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card-surface p-4 h-56 bg-slate-100/70" />
            ))}
          </div>
        </div>
      )}

      {!analyzing && !r && (
        <div className="card-surface p-10 text-center flex flex-col items-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-500 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            {responses.length === 0
              ? 'Define at least one measured response in Step 10 before running statistical analysis.'
              : 'Choose a response above and run the analysis to inspect ANOVA, Pareto effects, and diagnostic plots.'}
          </p>
          {responses.length > 0 && (
            <button
              type="button"
              onClick={handleRunAnalysis}
              className="btn-press px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer shadow-xs"
            >
              Run Statistical Analysis
            </button>
          )}
        </div>
      )}

      {!analyzing && r && (
        <>
          {/* Step 23: Model Quality Dashboard */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'R²', val: r.quality.r2, sub: 'Explained variation' },
              { label: 'Adjusted R²', val: r.quality.adj_r2, sub: 'Complexity adjusted' },
              { label: 'Predicted R²', val: r.quality.pred_r2, sub: 'PRESS predictive fit' },
              { label: 'Model RMSE', val: r.quality.rmse, sub: 'Residual std error' },
            ].map((m) => (
              <div key={m.label} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">{m.label}</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{m.val}</div>
                <div className="text-xs text-slate-400 mt-0.5">{m.sub}</div>
              </div>
            ))}
          </div>

          {/* Step 22: ANOVA & Coefficients */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Step 22 · ANOVA Table</h4>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-1.5">Source</th>
                    <th className="py-1.5">SS</th>
                    <th className="py-1.5">DF</th>
                    <th className="py-1.5">MS</th>
                    <th className="py-1.5">F</th>
                    <th className="py-1.5">p-value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-2 font-medium">Model</td>
                    <td>{r.anova.ss_model}</td>
                    <td>{r.anova.df_model}</td>
                    <td>{r.anova.ms_model}</td>
                    <td>{r.anova.f_model}</td>
                    <td className="font-semibold text-indigo-700">{r.anova.p_model}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2 font-medium">Residual</td>
                    <td>{r.anova.ss_residual}</td>
                    <td>{r.anova.df_residual}</td>
                    <td>{r.anova.ms_residual}</td>
                    <td>—</td>
                    <td>—</td>
                  </tr>
                  {r.anova.df_lack_of_fit !== null && (
                    <tr className="border-b border-slate-100 text-slate-600">
                      <td className="py-2 pl-2">Lack of Fit</td>
                      <td>{r.anova.ss_lack_of_fit}</td>
                      <td>{r.anova.df_lack_of_fit}</td>
                      <td>—</td>
                      <td>{r.anova.f_lack_of_fit ?? '—'}</td>
                      <td>{r.anova.p_lack_of_fit ?? '—'}</td>
                    </tr>
                  )}
                  {r.anova.df_pure_error !== null && (
                    <tr className="border-b border-slate-100 text-slate-600">
                      <td className="py-2 pl-2">Pure Error</td>
                      <td>{r.anova.ss_pure_error}</td>
                      <td>{r.anova.df_pure_error}</td>
                      <td>—</td>
                      <td>—</td>
                      <td>—</td>
                    </tr>
                  )}
                  <tr className="font-semibold">
                    <td className="py-2">Total</td>
                    <td>{r.anova.ss_total}</td>
                    <td>{r.anova.df_total}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Parameter Estimates (Coded)</h4>
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-1.5">Term</th>
                      <th className="py-1.5">Estimate</th>
                      <th className="py-1.5">Std Err</th>
                      <th className="py-1.5">t</th>
                      <th className="py-1.5">p-value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.coefficients.map((c: any) => (
                      <tr key={c.term} className="border-b border-slate-100">
                        <td className="py-1.5 font-medium">{c.term}</td>
                        <td>{c.estimate}</td>
                        <td>{c.std_error}</td>
                        <td>{c.t_value}</td>
                        <td className={c.p_value < 0.05 ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                          {c.p_value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Pareto Effects Chart */}
          <ParetoEffectsChart
            coefficients={r.coefficients}
            dfResidual={r.anova?.df_residual ?? 6}
          />

          {/* Step 24: Diagnostic Plots */}
          <div className="card-surface p-6">
            <h4 className="text-sm font-semibold text-slate-900 mb-3">Step 24 · Diagnostic Plots &amp; Interpretation</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <InteractiveScatterPlot
                title="Normal Probability Plot"
                xLabel="Theoretical Quantiles"
                yLabel="Std Residual"
                points={r.normal_plot.map((p: any) => ({
                  x: p.theoretical_q,
                  y: p.std_residual,
                }))}
                diagonal
              />
              <InteractiveScatterPlot
                title="Residuals vs Predicted"
                xLabel="Predicted"
                yLabel="Std Residual"
                points={r.diagnostics.map((d: any) => ({
                  x: d.predicted,
                  y: d.std_residual,
                  runId: d.run_id,
                  residual: d.residual,
                  factorSummary: buildFactorSummary(d.run_id, runs, factors),
                }))}
                zeroLine
              />
              <InteractiveScatterPlot
                title="Actual vs Predicted"
                xLabel="Actual"
                yLabel="Predicted"
                points={r.diagnostics.map((d: any) => ({
                  x: d.actual,
                  y: d.predicted,
                  runId: d.run_id,
                  residual: d.residual,
                  factorSummary: buildFactorSummary(d.run_id, runs, factors),
                }))}
                diagonal
              />
            </div>
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-medium text-slate-900 mb-1">
                Shapiro-Wilk p: {r.quality.shapiro_p ?? '—'} · Durbin-Watson: {r.quality.durbin_watson ?? '—'} · Box-Cox λ: {r.quality.boxcox_lambda ?? '—'}
              </div>
              {r.interpretations.map((line: string, i: number) => (
                <div key={i}>• {line}</div>
              ))}
            </div>
          </div>

          {/* Step 25 & 26: Model Adequacy Decision */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Step 25 & 26 · Model Adequacy Decision
              </h4>
              <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                {activeAnalysis.adequacy_decision}
              </span>
            </div>
            <textarea
              rows={2}
              value={adeqNotes}
              onChange={(e) => setAdeqNotes(e.target.value)}
              placeholder="Document scientific rationale for model adequacy or refinement..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm mb-3"
            />
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  handleAdequacy('Suitable for interpretation and prediction within the studied domain')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Suitable for Design Space
              </button>
              <button
                onClick={() => handleAdequacy('Requires further investigation')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium hover:bg-amber-100 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Requires Investigation
              </button>
              <button
                onClick={() => handleAdequacy('Inadequate for the intended purpose')}
                className="px-3 py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-medium hover:bg-red-100 cursor-pointer"
              >
                Inadequate
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
