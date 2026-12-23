import React, { useEffect, useMemo, useState } from 'react';
import { LineChart } from 'lucide-react';
import type { DoeFactor, DoeResponse } from '../api/client';
import { evaluatePolynomial, type FittedResponseModel } from './PredictionProfilerGrid';
import { PlotlyChart } from './PlotlyChart';

interface FactorResponseExplorerProps {
  factors: DoeFactor[];
  responses: DoeResponse[];
  models: FittedResponseModel[];
  coded?: Record<string, number>;
  backendPredictions?: Record<string, number>;
  selectedRespCode?: string;
  onSelectRespCode?: (code: string) => void;
}

function codedToActual(factor: DoeFactor, cVal: number): number {
  if (factor.low_level == null || factor.high_level == null) return cVal;
  const mid = (factor.low_level + factor.high_level) / 2;
  const half = (factor.high_level - factor.low_level) / 2;
  return mid + cVal * half;
}

function fmtNum(val: number): string {
  if (!Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 100) return val.toFixed(1);
  if (abs >= 1) return val.toFixed(2);
  return val.toFixed(3);
}

export const FactorResponseExplorer: React.FC<FactorResponseExplorerProps> = ({
  factors,
  responses,
  models,
  coded = {},
  backendPredictions,
  selectedRespCode: controlledRespCode,
  onSelectRespCode,
}) => {
  const continuousFactors = useMemo(
    () => factors.filter((f) => f.low_level != null && f.high_level != null),
    [factors]
  );

  const [internalRespCode, setInternalRespCode] = useState<string>(
    models[0]?.response_code || responses[0]?.code || ''
  );
  const selectedRespCode = controlledRespCode ?? internalRespCode;
  const setSelectedRespCode = onSelectRespCode ?? setInternalRespCode;

  useEffect(() => {
    if (
      models.length > 0 &&
      !models.some((m) => m.response_code === selectedRespCode)
    ) {
      setSelectedRespCode(models[0].response_code);
    }
  }, [models, selectedRespCode]);

  const activeResp =
    responses.find((r) => r.code === selectedRespCode) || responses[0];
  const activeModel =
    models.find((m) => m.response_code === (activeResp?.code || selectedRespCode)) ||
    models[0];

  const factorCharts = useMemo(() => {
    if (!activeModel || continuousFactors.length === 0) return [];

    const steps = 41;
    const ciHalfWidth = 1.96 * (activeModel.rmse || 0);
    const yLabel = activeResp
      ? `Predicted ${activeResp.name}${activeResp.unit ? ` (${activeResp.unit})` : ''}`
      : `Predicted ${activeModel.response_code}`;

    return continuousFactors.map((factor) => {
      const xActual: number[] = [];
      const yMean: number[] = [];
      const yUpper: number[] = [];
      const yLower: number[] = [];

      for (let i = 0; i < steps; i++) {
        const cVal = -1 + (2 * i) / (steps - 1);
        const actual = codedToActual(factor, cVal);
        const pointCoded = { ...coded, [factor.code]: cVal };
        const pred = evaluatePolynomial(activeModel.coefficients, pointCoded);
        xActual.push(Number(actual.toFixed(4)));
        yMean.push(Number(pred.toFixed(4)));
        yUpper.push(Number((pred + ciHalfWidth).toFixed(4)));
        yLower.push(Number((pred - ciHalfWidth).toFixed(4)));
      }

      const currentCoded = coded[factor.code] ?? 0;
      const currentActual = codedToActual(factor, currentCoded);
      const currentPred =
        backendPredictions && activeResp && backendPredictions[activeResp.code] !== undefined
          ? backendPredictions[activeResp.code]
          : evaluatePolynomial(activeModel.coefficients, { ...coded, [factor.code]: currentCoded });

      const traces: any[] = [];
      if (ciHalfWidth > 0) {
        traces.push({
          x: [...xActual, ...[...xActual].reverse()],
          y: [...yUpper, ...[...yLower].reverse()],
          fill: 'toself',
          fillcolor: 'rgba(79, 70, 229, 0.12)',
          line: { color: 'transparent' },
          hoverinfo: 'skip',
          type: 'scatter',
          showlegend: false,
        });
      }

      traces.push({
        x: xActual,
        y: yMean,
        mode: 'lines',
        type: 'scatter',
        line: { color: '#1D4ED8', width: 2.5, shape: 'spline' },
        hovertemplate: `${factor.name}: %{x:.2f}${factor.unit ? ` ${factor.unit}` : ''}<br>${activeResp?.name || activeModel.response_code}: %{y:.3f}${activeResp?.unit ? ` ${activeResp.unit}` : ''}<extra></extra>`,
        showlegend: false,
      });

      traces.push({
        x: [currentActual],
        y: [currentPred],
        mode: 'markers',
        type: 'scatter',
        marker: {
          color: '#1D4ED8',
          size: 8,
          line: { color: '#ffffff', width: 2 },
        },
        hovertemplate: `Current: %{x:.2f}${factor.unit ? ` ${factor.unit}` : ''}<br>Predicted: %{y:.3f}${activeResp?.unit ? ` ${activeResp.unit}` : ''}<extra></extra>`,
        showlegend: false,
      });

      const shapes: any[] = [
        {
          type: 'line',
          xref: 'x',
          yref: 'paper',
          x0: currentActual,
          x1: currentActual,
          y0: 0,
          y1: 1,
          line: { color: '#1D4ED8', width: 1.5, dash: 'dash' },
        },
      ];

      if (activeResp?.lower_spec != null) {
        shapes.push({
          type: 'line',
          xref: 'paper',
          yref: 'y',
          x0: 0,
          x1: 1,
          y0: activeResp.lower_spec,
          y1: activeResp.lower_spec,
          line: { color: '#10b981', width: 1.25, dash: 'dot' },
        });
      }
      if (activeResp?.upper_spec != null) {
        shapes.push({
          type: 'line',
          xref: 'paper',
          yref: 'y',
          x0: 0,
          x1: 1,
          y0: activeResp.upper_spec,
          y1: activeResp.upper_spec,
          line: { color: '#f59e0b', width: 1.25, dash: 'dot' },
        });
      }

      const lowVal = factor.low_level as number;
      const highVal = factor.high_level as number;
      const centerVal =
        factor.center_level != null ? factor.center_level : (lowVal + highVal) / 2;

      const xTitle = `${factor.name}${factor.unit ? ` (${factor.unit})` : ''}`;

      return {
        factor,
        lowVal,
        centerVal,
        highVal,
        currentActual,
        currentPred,
        plotData: traces,
        plotLayout: {
          margin: { l: 52, r: 14, t: 10, b: 42 },
          xaxis: {
            title: { text: xTitle, font: { size: 12, color: '#000000' } },
            tickvals: [lowVal, centerVal, highVal],
            gridcolor: '#DBE3EF',
            zeroline: false,
            tickfont: { size: 12, color: '#374151' },
            fixedrange: true,
          },
          yaxis: {
            title: { text: yLabel, font: { size: 12, color: '#000000' } },
            gridcolor: '#DBE3EF',
            zeroline: false,
            tickfont: { size: 12, color: '#374151' },
            fixedrange: true,
          },
          dragmode: false,
          shapes,
          showlegend: false,
          paper_bgcolor: 'white',
          plot_bgcolor: 'white',
          autosize: true,
        },
      };
    });
  }, [activeModel, activeResp, continuousFactors, coded, backendPredictions]);

  if (models.length === 0 || continuousFactors.length === 0) {
    return null;
  }

  return (
    <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <LineChart className="w-5 h-5 text-[var(--color-primary)]" />
            Factor–Response Explorer
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Explore how individual process factors influence predicted responses.
          </p>
        </div>

        {/* Dynamic Response-Selection Tabs */}
        <div
          role="tablist"
          aria-label="Select response to explore"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1 border border-[var(--border)]"
        >
          {models.map((m) => {
            const resp = responses.find((r) => r.code === m.response_code);
            const isActive = (activeModel?.response_code || '') === m.response_code;
            return (
              <button
                key={m.response_code}
                type="button"
                role="tab"
                aria-selected={isActive}
                title={resp ? `${resp.code}: ${resp.name}` : m.response_code}
                onClick={() => setSelectedRespCode(m.response_code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-2xs border border-[var(--border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{m.response_code}</span>
                {resp?.name && (
                  <span className="hidden sm:inline font-normal text-[var(--text-secondary)] ml-1">
                    · {resp.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Row of Factor Graphs (3 across on desktop, responsive stacking) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {factorCharts.map((item) => (
          <div
            key={item.factor.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 flex flex-col justify-between space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {item.factor.name}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {fmtNum(item.lowVal)} / {fmtNum(item.centerVal)} / {fmtNum(item.highVal)}
                  {item.factor.unit ? ` ${item.factor.unit}` : ''}
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  At {fmtNum(item.currentActual)}
                  {item.factor.unit ? ` ${item.factor.unit}` : ''}
                </div>
                <div className="text-xs font-bold text-[var(--color-primary)]">
                  {fmtNum(item.currentPred)}
                  {activeResp?.unit ? ` ${activeResp.unit}` : ''}
                </div>
              </div>
            </div>

            <div className="min-h-[240px] w-full overflow-hidden">
              <PlotlyChart data={item.plotData} layout={item.plotLayout} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
