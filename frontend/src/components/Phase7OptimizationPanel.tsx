import React, { useEffect, useState } from 'react';
import { Sliders, Sparkles, Grid, Activity, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { api, type DoeFactor, type DoeResponse } from '../api/client';
import {
  PredictionProfilerGrid,
  type FittedResponseModel,
} from './PredictionProfilerGrid';
import { ResponseSurface3DViewer } from './ResponseSurface3DViewer';
import { CMOBOOptimizationPanel } from './CMOBOOptimizationPanel';

export const Phase7OptimizationPanel: React.FC<{
  studyId: number;
  factors: DoeFactor[];
  onOptimized?: () => void;
}> = ({ studyId, factors, onOptimized }) => {
  const [engineMode, setEngineMode] = useState<'rsm' | 'cmobo'>('rsm');
  const [coded, setCoded] = useState<Record<string, number>>({});
  const [predictions, setPredictions] = useState<Record<string, number>>({});
  const [responses, setResponses] = useState<DoeResponse[]>([]);
  const [fittedModels, setFittedModels] = useState<FittedResponseModel[]>([]);
  const [snapping, setSnapping] = useState(false);
  const [solutions, setSolutions] = useState<any[]>([]);
  const [factorX, setFactorX] = useState<string>(factors[0]?.code || '');
  const [factorY, setFactorY] = useState<string>(factors[1]?.code || '');
  const [dsGrid, setDsGrid] = useState<{ factor_x: string; factor_y: string; cells: { x: number; y: number; feasible: boolean }[] } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ x: number; y: number; feasible: boolean } | null>(null);
  const [mcResult, setMcResult] = useState<{
    simulations: number;
    acceptable_outcomes: number;
    failures: number;
    probability_of_success: number;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const init: Record<string, number> = {};
    factors.forEach((f) => (init[f.code] = 0));
    setCoded(init);
    if (factors.length >= 2) {
      setFactorX((prev) => prev || factors[0].code);
      setFactorY((prev) => prev || factors[1].code);
    }
  }, [factors]);

  useEffect(() => {
    Promise.all([api.listDoeResponses(studyId), api.listDoeAnalyses(studyId)])
      .then(([respList, analList]) => {
        setResponses(respList);
        const latestByCode = new Map<string, FittedResponseModel>();
        (analList || [])
          .filter((a: any) => a?.results?.coefficients)
          .forEach((a: any) => {
            latestByCode.set(a.response_code, {
              response_code: a.response_code,
              coefficients: a.results.coefficients,
              rmse: Number(a.results?.quality?.rmse || 0),
            });
          });
        setFittedModels(Array.from(latestByCode.values()));
      })
      .catch(() => {});
  }, [studyId]);

  const handlePredict = async (nextCoded: Record<string, number>) => {
    setCoded(nextCoded);
    setError('');
    try {
      const res = await api.predictResponses(studyId, nextCoded);
      setPredictions(res.predictions);
    } catch (e: any) {
      setError(e.message || 'Fit a model in Phase 6 first.');
    }
  };

  const handleOptimize = async () => {
    setError('');
    setSnapping(true);
    try {
      const sols = await api.optimizeStudy(studyId);
      setSolutions(sols);
      onOptimized?.();
      if (sols.length > 0) {
        setCoded(sols[0].coded_settings);
        setPredictions(sols[0].predicted_responses);
        toast.success(`Snapped to Sweet Spot (D = ${sols[0].overall_desirability})`);
      }
    } catch (e: any) {
      setError(e.message || 'Optimization failed');
    } finally {
      setSnapping(false);
    }
  };

  const handleDesignSpace = async (fx = factorX || factors[0]?.code, fy = factorY || factors[1]?.code) => {
    if (factors.length < 2 || !fx || !fy || fx === fy) return;
    setError('');
    try {
      const res = await api.computeDesignSpace(studyId, fx, fy);
      setDsGrid(res);
    } catch (e: any) {
      setError(e.message || 'Design space failed');
    }
  };

  const handleMonteCarlo = async () => {
    setError('');
    try {
      const sigmas: Record<string, number> = {};
      factors.forEach((f) => (sigmas[f.code] = 0.1));
      const res = await api.simulateRobustness(studyId, coded, sigmas, 5000);
      setMcResult(res);
    } catch (e: any) {
      setError(e.message || 'Monte Carlo failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Advanced Optimization Engine Selector */}
      <div className="card-surface px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
            Advanced · DoE and QbD Platform
          </span>
          <p className="text-xs text-slate-600">
            Choose between classical RSM desirability or Constrained Multi-Objective Bayesian Optimization.
          </p>
        </div>
        <div
          role="group"
          aria-label="Optimization engine selector"
          className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200/80"
        >
          <button
            type="button"
            onClick={() => setEngineMode('rsm')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              engineMode === 'rsm'
                ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Existing RSM Optimization
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('cmobo')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              engineMode === 'cmobo'
                ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Constrained Multi-Objective Bayesian Optimization (CMOBO)
          </button>
        </div>
      </div>

      {engineMode === 'cmobo' ? (
        <CMOBOOptimizationPanel studyId={studyId} factors={factors} responses={responses} />
      ) : (
      <>
      {error && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Optimization notice</div>
            <div className="text-amber-900/90 mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {/* Step 27: Interactive JMP-Style Prediction Profiler */}
      <div className="card-surface p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-600" />
            Step 27 · Interactive Prediction Profiler
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Drag any vertical crosshair or slider to inspect predicted CQA responses, 95% confidence bands, and overall desirability in real time.
          </p>
        </div>

        <PredictionProfilerGrid
          factors={factors}
          responses={responses}
          models={fittedModels}
          coded={coded}
          backendPredictions={predictions}
          onChangeCoded={handlePredict}
          onSnapToSweetSpot={handleOptimize}
          snapping={snapping}
        />
      </div>

      {/* Step 28: Multi-Response Desirability Optimization */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Step 28 · Multi-Response Desirability Optimization
            </h3>
            <p className="text-xs text-slate-500">
              Derringer-Suich overall desirability D = (∏ dᵢ^wᵢ)^(1/∑wᵢ).
            </p>
          </div>
          <button
            onClick={handleOptimize}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            Find Optimal Setpoints
          </button>
        </div>

        {solutions.length > 0 && (
          <div className="space-y-2">
            {solutions.map((s, idx) => (
              <div
                key={idx}
                className="border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                    D = {s.overall_desirability}
                  </span>
                  <span className="font-mono text-slate-700">
                    Settings: {JSON.stringify(s.actual_settings)}
                  </span>
                </div>
                <div className="font-mono text-indigo-700">
                  Pred: {JSON.stringify(s.predicted_responses)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 29: 2D Design Space & 3D Response Surface Viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card-surface p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Grid className="w-5 h-5 text-indigo-600" />
                Step 29 · 2D Design Space Overlay
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Shaded emerald region marks the Optimal Design Space (&ldquo;Sweet Spot&rdquo;) where all specs are met.
              </p>
            </div>
            <button
              onClick={() => handleDesignSpace()}
              className="btn-press px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              Plot Design Space
            </button>
          </div>

          {factors.length >= 2 && (
            <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
              <label className="flex items-center gap-1.5 font-medium text-slate-600">
                X-Axis:
                <select
                  value={factorX}
                  onChange={(e) => {
                    setFactorX(e.target.value);
                    handleDesignSpace(e.target.value, factorY);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                >
                  {factors.map((f) => (
                    <option key={f.id} value={f.code}>
                      {f.code} ({f.name})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5 font-medium text-slate-600">
                Y-Axis:
                <select
                  value={factorY}
                  onChange={(e) => {
                    setFactorY(e.target.value);
                    handleDesignSpace(factorX, e.target.value);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                >
                  {factors.map((f) => (
                    <option key={f.id} value={f.code}>
                      {f.code} ({f.name})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {dsGrid && (() => {
            const w = 300;
            const h = 300;
            const padL = 38;
            const padR = 14;
            const padT = 14;
            const padB = 34;
            const plotW = w - padL - padR;
            const plotH = h - padT - padB;
            const cellSizeX = plotW / 21;
            const cellSizeY = plotH / 21;
            const toSvgX = (codedVal: number) => padL + ((codedVal + 1) / 2) * plotW;
            const toSvgY = (codedVal: number) => padT + ((1 - codedVal) / 2) * plotH;
            const curX = coded[dsGrid.factor_x] ?? 0;
            const curY = coded[dsGrid.factor_y] ?? 0;
            const fxObj = factors.find((f) => f.code === dsGrid.factor_x);
            const fyObj = factors.find((f) => f.code === dsGrid.factor_y);
            const formatActual = (f: DoeFactor | undefined, cVal: number) => {
              if (!f || f.low_level == null || f.high_level == null) return null;
              const actual = ((f.low_level + f.high_level) / 2) + cVal * ((f.high_level - f.low_level) / 2);
              return `${actual.toFixed(2)}${f.unit ? ` ${f.unit}` : ''}`;
            };

            return (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                    Optimal Design Space (Sweet Spot)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-200" />
                    Outside Specs
                  </span>
                </div>

                <div className="relative">
                  <svg
                    viewBox={`0 0 ${w} ${h}`}
                    className="w-full max-w-[340px] mx-auto bg-white rounded-xl border border-slate-200/90 shadow-2xs"
                    onMouseLeave={() => setHoveredCell(null)}
                  >
                    {/* Heatmap / Contour Cells */}
                    {dsGrid.cells.map((c, idx) => {
                      const col = Math.round(((c.x + 1) / 2) * 20);
                      const row = Math.round(((1 - c.y) / 2) * 20);
                      return (
                        <rect
                          key={idx}
                          x={padL + col * cellSizeX}
                          y={padT + row * cellSizeY}
                          width={cellSizeX + 0.35}
                          height={cellSizeY + 0.35}
                          fill={c.feasible ? '#10b981' : '#fecdd3'}
                          fillOpacity={c.feasible ? 0.78 : 0.45}
                          onMouseEnter={() => setHoveredCell(c)}
                          className="cursor-crosshair"
                        />
                      );
                    })}

                    {/* Slate Gridlines */}
                    {[-1, -0.5, 0, 0.5, 1].map((tick) => (
                      <g key={tick}>
                        <line
                          x1={toSvgX(tick)}
                          y1={padT}
                          x2={toSvgX(tick)}
                          y2={h - padB}
                          stroke="#e2e8f0"
                          strokeOpacity="0.65"
                          strokeWidth="0.75"
                        />
                        <line
                          x1={padL}
                          y1={toSvgY(tick)}
                          x2={w - padR}
                          y2={toSvgY(tick)}
                          stroke="#e2e8f0"
                          strokeOpacity="0.65"
                          strokeWidth="0.75"
                        />
                      </g>
                    ))}

                    {/* Axis Ticks */}
                    {[-1, 0, 1].map((tick) => (
                      <g key={`lbl-${tick}`}>
                        <text
                          x={toSvgX(tick)}
                          y={h - padB + 12}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#64748b"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {tick.toFixed(1)}
                        </text>
                        <text
                          x={padL - 6}
                          y={toSvgY(tick) + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {tick.toFixed(1)}
                        </text>
                      </g>
                    ))}

                    {/* Crosshair Cursor */}
                    {hoveredCell && (
                      <g className="pointer-events-none">
                        <line
                          x1={toSvgX(hoveredCell.x)}
                          y1={padT}
                          x2={toSvgX(hoveredCell.x)}
                          y2={h - padB}
                          stroke="#0f172a"
                          strokeWidth="1"
                          strokeDasharray="3 2"
                        />
                        <line
                          x1={padL}
                          y1={toSvgY(hoveredCell.y)}
                          x2={w - padR}
                          y2={toSvgY(hoveredCell.y)}
                          stroke="#0f172a"
                          strokeWidth="1"
                          strokeDasharray="3 2"
                        />
                      </g>
                    )}

                    {/* Current Setpoint Marker */}
                    <circle
                      cx={toSvgX(curX)}
                      cy={toSvgY(curY)}
                      r="5"
                      fill="#4f46e5"
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="pointer-events-none"
                    />

                    {/* Axis Labels */}
                    <text
                      x={padL + plotW / 2}
                      y={h - 5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#334155"
                    >
                      {dsGrid.factor_x} (Coded)
                    </text>
                    <text
                      x={11}
                      y={padT + plotH / 2}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#334155"
                      transform={`rotate(-90 11 ${padT + plotH / 2})`}
                    >
                      {dsGrid.factor_y} (Coded)
                    </text>
                  </svg>

                  {/* Frosted-Glass Crosshair Readout */}
                  {hoveredCell && (
                    <div className="mt-2 backdrop-blur-md bg-white/90 border border-slate-200/90 shadow-lg rounded-lg px-3 py-2 text-[11px] tabular-nums flex flex-wrap items-center justify-between gap-2">
                      <div className="text-slate-700">
                        <strong>{dsGrid.factor_x}</strong>: {hoveredCell.x.toFixed(2)}
                        {formatActual(fxObj, hoveredCell.x) && ` (${formatActual(fxObj, hoveredCell.x)})`}
                        {' · '}
                        <strong>{dsGrid.factor_y}</strong>: {hoveredCell.y.toFixed(2)}
                        {formatActual(fyObj, hoveredCell.y) && ` (${formatActual(fyObj, hoveredCell.y)})`}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          hoveredCell.feasible
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                            : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                        }`}
                      >
                        {hoveredCell.feasible ? 'Sweet Spot (In Spec)' : 'Out of Spec'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Sliders to lock/vary remaining factors in real time */}
                {factors.filter((f) => f.code !== dsGrid.factor_x && f.code !== dsGrid.factor_y).length > 0 && (
                  <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      Hold / Vary Remaining Factors (Live Prediction)
                    </div>
                    {factors
                      .filter((f) => f.code !== dsGrid.factor_x && f.code !== dsGrid.factor_y)
                      .map((f) => (
                        <div key={f.id} className="flex items-center gap-3 text-xs">
                          <span className="w-28 truncate font-medium text-slate-700">
                            {f.code} · {f.name}
                          </span>
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={coded[f.code] ?? 0}
                            onChange={(e) =>
                              handlePredict({ ...coded, [f.code]: Number(e.target.value) })
                            }
                            className="flex-1 accent-indigo-600"
                          />
                          <span className="w-12 text-right font-mono tabular-nums text-indigo-700">
                            {(coded[f.code] ?? 0).toFixed(2)}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <ResponseSurface3DViewer
          factors={factors}
          models={fittedModels}
          coded={coded}
          optimalCoded={solutions[0]?.coded_settings}
        />
      </div>

      {/* Step 30: Monte Carlo Robustness */}
      <div className="card-surface p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-600" />
              Step 30 · Monte Carlo Robustness
            </h3>
            <button
              onClick={handleMonteCarlo}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              Run 5,000 Simulations
            </button>
          </div>
          {mcResult && (
            <div className="grid grid-cols-2 gap-3 text-sm mt-2">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-500">Simulations</div>
                <div className="font-bold text-slate-900">{mcResult.simulations}</div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                <div className="text-xs text-emerald-700">Probability of Success</div>
                <div className="font-bold text-emerald-800">{mcResult.probability_of_success}%</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-500">Acceptable</div>
                <div className="font-bold text-slate-900">{mcResult.acceptable_outcomes}</div>
              </div>
              <div className="bg-rose-50 p-3 rounded-lg border border-rose-200">
                <div className="text-xs text-rose-700">Failures</div>
                <div className="font-bold text-rose-800">{mcResult.failures}</div>
              </div>
            </div>
          )}
        </div>
      </>
      )}
    </div>
  );
};
