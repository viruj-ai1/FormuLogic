import { useState } from 'react';
import { PlotlyChart } from '../components/PlotlyChart';
import { apiFetch } from '../services/api';

export function OptimizationPage({ studyId = 1 }: { studyId?: number }) {
  const [solutions, setSolutions] = useState<Array<Record<string, unknown>>>([]);
  const [robustness, setRobustness] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runOptimize = async () => {
    setError(null);
    try {
      const res = await apiFetch<Array<Record<string, unknown>>>(`/api/doe-studies/${studyId}/optimize`, {
        method: 'POST',
      });
      setSolutions(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Optimization failed');
    }
  };

  const runRobustness = async () => {
    setError(null);
    try {
      const res = await apiFetch<Record<string, unknown>>(`/api/doe-studies/${studyId}/robustness`, {
        method: 'POST',
        body: JSON.stringify({ setpoint_coded: {}, sigmas_coded: {}, n_sim: 1000 }),
      });
      setRobustness(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Robustness simulation failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Desirability Optimization & Design Space</h2>
        <div className="flex gap-2">
          <button type="button" onClick={runOptimize} className="rounded bg-[var(--color-primary)] px-3 py-1.5 text-sm text-white">
            Run Optimizer
          </button>
          <button type="button" onClick={runRobustness} className="rounded border border-[var(--border)] bg-[var(--surface-card)] px-3 py-1.5 text-sm">
            Run Monte Carlo
          </button>
        </div>
      </div>
      {error && <div className="text-sm text-red-600">{error}</div>}
      <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4">
        <PlotlyChart
          data={[
            {
              type: 'contour',
              x: [-1, 0, 1],
              y: [-1, 0, 1],
              z: [
                [0.4, 0.7, 0.5],
                [0.6, 0.95, 0.8],
                [0.5, 0.75, 0.6],
              ],
            },
          ]}
          layout={{ title: 'Overlay Contour Design Space' }}
        />
      </div>
      {solutions.length > 0 && (
        <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4 text-sm">
          <h3 className="mb-2 font-medium">Top Solutions ({solutions.length})</h3>
          <pre className="overflow-x-auto text-xs">{JSON.stringify(solutions, null, 2)}</pre>
        </div>
      )}
      {robustness && (
        <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4 text-sm">
          <h3 className="mb-2 font-medium">Monte Carlo Robustness</h3>
          <pre className="overflow-x-auto text-xs">{JSON.stringify(robustness, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
