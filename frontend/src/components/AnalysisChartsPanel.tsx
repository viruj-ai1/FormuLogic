import { PlotlyChart } from './PlotlyChart';

export interface StoredAnalysisResult {
  response_code: string;
  anova: {
    ss_model: number;
    df_model: number;
    ms_model: number;
    f_model: number;
    p_model: number;
    ss_residual: number;
    df_residual: number;
    ms_residual: number;
    ss_total: number;
    df_total: number;
    p_lack_of_fit?: number | null;
  };
  quality: {
    r2: number;
    adj_r2: number;
    pred_r2: number;
    rmse: number;
    shapiro_p?: number | null;
    durbin_watson?: number | null;
  };
  coefficients: Array<{
    term: string;
    estimate: number;
    std_error: number;
    t_value: number;
    p_value: number;
  }>;
  normal_plot: Array<{ theoretical_q: number; std_residual: number }>;
  diagnostics: Array<{
    run_id: string;
    run_order: number;
    actual: number;
    predicted: number;
    residual: number;
    std_residual: number;
  }>;
  interpretations?: string[];
}

export function AnalysisChartsPanel({ analysis }: { analysis: StoredAnalysisResult }) {
  const nonIntercept = analysis.coefficients.filter((c) => c.term !== 'Intercept');
  const mainEffects = nonIntercept.filter((c) => !c.term.includes('*') && !c.term.includes('^2'));
  const interactions = nonIntercept.filter((c) => c.term.includes('*'));

  const inadequate =
    analysis.anova.p_model >= 0.05 ||
    (analysis.anova.p_lack_of_fit != null && analysis.anova.p_lack_of_fit < 0.05) ||
    (analysis.quality.shapiro_p != null && analysis.quality.shapiro_p < 0.05);

  const sortedAbsT = [...nonIntercept].sort((a, b) => Math.abs(b.t_value) - Math.abs(a.t_value));
  const surfaceX = [-1, 0, 1];
  const surfaceY = [-1, 0, 1];
  const b0 = analysis.coefficients.find((c) => c.term === 'Intercept')?.estimate ?? 0;
  const b1 = mainEffects[0]?.estimate ?? 0;
  const b2 = mainEffects[1]?.estimate ?? 0;
  const surfaceZ = surfaceY.map((y) => surfaceX.map((x) => b0 + b1 * x + b2 * y));

  return (
    <div className="space-y-6">
      {inadequate && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Model Inadequacy Warning:</strong> Diagnostics indicate potential model inadequacy (check p-value,
          Lack of Fit, or residual normality).
        </div>
      )}

      <div className="rounded border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold">ANOVA Summary ({analysis.response_code})</h3>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b text-slate-500">
              <th className="py-1">Source</th><th>SS</th><th>DF</th><th>MS</th><th>F</th><th>p-value</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-1">Model</td>
              <td>{analysis.anova.ss_model}</td>
              <td>{analysis.anova.df_model}</td>
              <td>{analysis.anova.ms_model}</td>
              <td>{analysis.anova.f_model}</td>
              <td>{analysis.anova.p_model}</td>
            </tr>
            <tr>
              <td className="py-1">Residual</td>
              <td>{analysis.anova.ss_residual}</td>
              <td>{analysis.anova.df_residual}</td>
              <td>{analysis.anova.ms_residual}</td>
              <td>—</td>
              <td>—</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'bar', x: mainEffects.map((c) => c.term), y: mainEffects.map((c) => c.estimate) }]}
            layout={{ title: 'Main Effects' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'bar', x: interactions.map((c) => c.term), y: interactions.map((c) => c.estimate) }]}
            layout={{ title: 'Interaction Effects' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'bar', orientation: 'h', y: sortedAbsT.map((c) => c.term), x: sortedAbsT.map((c) => Math.abs(c.t_value)) }]}
            layout={{ title: 'Pareto Chart (|t-value|)' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'markers', x: sortedAbsT.map((_, i) => i + 1), y: sortedAbsT.map((c) => Math.abs(c.t_value)), text: sortedAbsT.map((c) => c.term) }]}
            layout={{ title: 'Half-Normal Plot' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'markers', x: analysis.normal_plot.map((p) => p.theoretical_q), y: analysis.normal_plot.map((p) => p.std_residual) }]}
            layout={{ title: 'Normal Probability Plot' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'markers', x: analysis.diagnostics.map((d) => d.predicted), y: analysis.diagnostics.map((d) => d.residual) }]}
            layout={{ title: 'Residuals vs Fitted' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'lines+markers', x: analysis.diagnostics.map((d) => d.run_order), y: analysis.diagnostics.map((d) => d.residual) }]}
            layout={{ title: 'Residuals vs Run Order' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'markers', x: analysis.diagnostics.map((d) => d.actual), y: analysis.diagnostics.map((d) => d.predicted) }]}
            layout={{ title: 'Predicted vs Actual' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'surface', x: surfaceX, y: surfaceY, z: surfaceZ }]}
            layout={{ title: '3D Response Surface' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3">
          <PlotlyChart
            data={[{ type: 'contour', x: surfaceX, y: surfaceY, z: surfaceZ }]}
            layout={{ title: 'Contour Plot' }}
          />
        </div>
        <div className="rounded border border-slate-200 bg-white p-3 lg:col-span-2">
          <PlotlyChart
            data={[{ type: 'scatter', mode: 'lines+markers', x: surfaceX, y: surfaceX.map((x) => b0 + b1 * x), name: mainEffects[0]?.term ?? 'Factor 1' }]}
            layout={{ title: 'Prediction Profiler' }}
          />
        </div>
      </div>
    </div>
  );
}
