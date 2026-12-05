import React, { useMemo, useState } from 'react';
import { Box, RotateCcw } from 'lucide-react';
import type { DoeFactor } from '../api/client';
import { evaluatePolynomial, type FittedResponseModel } from './PredictionProfilerGrid';
import { PlotlyChart } from './PlotlyChart';

interface ResponseSurface3DViewerProps {
  factors: DoeFactor[];
  models: FittedResponseModel[];
  coded: Record<string, number>;
  optimalCoded?: Record<string, number>;
}

export const ResponseSurface3DViewer: React.FC<ResponseSurface3DViewerProps> = ({
  factors,
  models,
  coded,
  optimalCoded,
}) => {
  const [factorX, setFactorX] = useState<string>(factors[0]?.code || '');
  const [factorY, setFactorY] = useState<string>(factors[1]?.code || '');
  const [selectedResp, setSelectedResp] = useState<string>(models[0]?.response_code || '');
  const [cameraVersion, setCameraVersion] = useState(0);

  const activeX = factorX || factors[0]?.code || '';
  const activeY = factorY || factors[1]?.code || '';
  const activeModel =
    models.find((m) => m.response_code === selectedResp) || models[0] || null;

  const { plotData, plotLayout } = useMemo(() => {
    if (!activeModel || !activeX || !activeY || activeX === activeY) {
      return { plotData: [], plotLayout: {} };
    }

    const gridN = 25;
    const axisVals = Array.from({ length: gridN }, (_, i) => Number((-1 + (2 * i) / (gridN - 1)).toFixed(3)));

    let bestZ = -Infinity;
    let bestX = 0;
    let bestY = 0;

    const zMatrix = axisVals.map((yv) =>
      axisVals.map((xv) => {
        const z = evaluatePolynomial(activeModel.coefficients, {
          ...coded,
          [activeX]: xv,
          [activeY]: yv,
        });
        if (z > bestZ) {
          bestZ = z;
          bestX = xv;
          bestY = yv;
        }
        return Number(z.toFixed(3));
      })
    );

    const optX = optimalCoded?.[activeX] ?? bestX;
    const optY = optimalCoded?.[activeY] ?? bestY;
    const optZ = evaluatePolynomial(activeModel.coefficients, {
      ...coded,
      ...(optimalCoded || {}),
      [activeX]: optX,
      [activeY]: optY,
    });

    const minZ = Math.min(...zMatrix.flat());

    const isDark =
      typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const gridColor = isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
    const textColor = isDark ? '#cbd5e1' : '#475569';

    const surfaceTrace = {
      type: 'surface',
      x: axisVals,
      y: axisVals,
      z: zMatrix,
      colorscale: [
        [0, '#4f46e5'],
        [0.5, '#0ea5e9'],
        [1, '#10b981'],
      ],
      showscale: true,
      colorbar: {
        title: { text: activeModel.response_code, font: { size: 11, color: textColor } },
        thickness: 12,
        len: 0.72,
        tickfont: { size: 10, color: textColor },
      },
      contours: {
        z: {
          show: true,
          usecolormap: true,
          highlightcolor: '#0f172a',
          project: { z: true },
        },
      },
      lighting: {
        ambient: 0.75,
        diffuse: 0.65,
        specular: 0.2,
        roughness: 0.6,
      },
      hovertemplate:
        `${activeX}: %{x:.2f}<br>${activeY}: %{y:.2f}<br>${activeModel.response_code}: %{z:.2f}<extra></extra>`,
    };

    const peakPinTrace = {
      type: 'scatter3d',
      mode: 'markers+lines',
      name: 'Optimal Peak',
      x: [optX, optX],
      y: [optY, optY],
      z: [minZ, optZ],
      line: {
        color: '#10b981',
        width: 3,
        dash: 'dot',
      },
      marker: {
        size: [3, 8],
        color: ['#10b981', '#10b981'],
        symbol: ['circle', 'diamond'],
        line: { color: '#ffffff', width: 2 },
      },
      hovertemplate:
        `<b>Optimal Peak</b><br>${activeX}: %{x:.2f}<br>${activeY}: %{y:.2f}<br>${activeModel.response_code}: %{z:.2f}<extra></extra>`,
    };

    const layout = {
      height: 360,
      margin: { t: 8, r: 8, b: 8, l: 8 },
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      showlegend: false,
      uirevision: `cam-${cameraVersion}`,
      scene: {
        camera: { eye: { x: 1.45, y: 1.45, z: 1.1 } },
        xaxis: {
          title: { text: `${activeX} (Coded)`, font: { size: 11, color: textColor } },
          gridcolor: gridColor,
          zerolinecolor: gridColor,
          tickfont: { size: 10, color: textColor },
          backgroundcolor: 'rgba(0,0,0,0)',
        },
        yaxis: {
          title: { text: `${activeY} (Coded)`, font: { size: 11, color: textColor } },
          gridcolor: gridColor,
          zerolinecolor: gridColor,
          tickfont: { size: 10, color: textColor },
          backgroundcolor: 'rgba(0,0,0,0)',
        },
        zaxis: {
          title: { text: activeModel.response_code, font: { size: 11, color: textColor } },
          gridcolor: gridColor,
          zerolinecolor: gridColor,
          tickfont: { size: 10, color: textColor },
          backgroundcolor: 'rgba(0,0,0,0)',
        },
      },
    };

    return { plotData: [surfaceTrace, peakPinTrace], plotLayout: layout };
  }, [activeModel, activeX, activeY, coded, optimalCoded, cameraVersion]);

  return (
    <div className="card-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Box className="w-5 h-5 text-indigo-600" />
            3D Response Surface Viewer
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Indigo-to-emerald response mesh with projected bottom contour and optimal peak pin.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCameraVersion((v) => v + 1)}
          className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Camera
        </button>
      </div>

      {factors.length >= 2 && models.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
            <label className="flex items-center gap-1.5 font-medium text-slate-600">
              X-Axis:
              <select
                value={activeX}
                onChange={(e) => setFactorX(e.target.value)}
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
                value={activeY}
                onChange={(e) => setFactorY(e.target.value)}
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
              Response Z:
              <select
                value={activeModel?.response_code || ''}
                onChange={(e) => setSelectedResp(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
              >
                {models.map((m) => (
                  <option key={m.response_code} value={m.response_code}>
                    {m.response_code}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {activeX === activeY ? (
            <div className="py-12 text-center text-xs text-amber-700 bg-amber-50/60 rounded-xl border border-amber-200/70">
              Select two different factors for X-Axis and Y-Axis to render the 3D surface.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-white overflow-hidden">
              <PlotlyChart data={plotData} layout={plotLayout} className="w-full" />
            </div>
          )}
        </>
      ) : (
        <div className="py-12 text-center text-xs text-slate-500 bg-slate-50/70 rounded-xl border border-dashed border-slate-300">
          Fit at least one response model in Step 20–26 (with 2+ factors) to render the 3D Response Surface.
        </div>
      )}
    </div>
  );
};
