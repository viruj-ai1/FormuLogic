import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Sliders,
} from 'lucide-react';
import { api, getStudyModelDiagnostics, type DoeFactor, type DoeResponse } from '../api/client';
import { CMOBOOptimizationPanel } from './CMOBOOptimizationPanel';
import {
  PredictionProfilerGrid,
  type FittedResponseModel,
} from './PredictionProfilerGrid';
import {
  type ModelReadinessInfo,
} from '../utils/modelReadiness';

interface ModelCheckResult {
  key: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'not_estimable';
  severity?: 'fail' | 'warn' | 'info';
  value: number | null;
  reason: string;
  why?: string;
  action?: string;
  route?: {
    page: string;
    tab: string;
    response_id: string;
    highlight?: string;
  };
}


interface ModelSummaryItem {
  code: string;
  name: string;
  r2: number | null;
  adj_r2: number | null;
  pred_r2: number | null;
  adequate_precision: number | null;
  rmse: number | null;
  decision: string;
  verdict: 'Acceptable' | 'Acceptable with warnings' | 'Not acceptable';
  checks: ModelCheckResult[];
}

function evaluateQualityFallback(q: any): {
  verdict: 'Acceptable' | 'Acceptable with warnings' | 'Not acceptable';
  checks: ModelCheckResult[];
} {
  if (!q) {
    return { verdict: 'Acceptable', checks: [] };
  }
  const checks: ModelCheckResult[] = [];
  const pMod = q.model_p_value ?? q.p_value ?? null;
  if (pMod != null) {
    checks.push({
      key: 'model_p',
      label: 'Model p-value',
      status: Number(pMod) >= 0.05 ? 'fail' : 'pass',
      value: Number(pMod),
      reason:
        Number(pMod) >= 0.05
          ? `Model not significant (p = ${Number(pMod).toFixed(4)}, expected < 0.05)`
          : `Model significant (p = ${Number(pMod).toFixed(4)})`,
    });
  }
  const predR2 = q.pred_r2 ?? null;
  if (predR2 != null) {
    const v = Number(predR2);
    checks.push({
      key: 'pred_r2',
      label: 'Predicted R²',
      status: v < 0 ? 'fail' : v < 0.5 ? 'warn' : 'pass',
      value: v,
      reason:
        v < 0
          ? `Predicted R² negative (${v.toFixed(2)}, expected >= 0.50)`
          : v < 0.5
          ? `Predicted R² low (${v.toFixed(2)}, expected >= 0.50)`
          : `Predicted R² acceptable (${v.toFixed(2)})`,
    });
  }
  const adjR2 = q.adj_r2 ?? null;
  if (adjR2 != null && predR2 != null) {
    const gap = Number(adjR2) - Number(predR2);
    checks.push({
      key: 'r2_gap',
      label: 'Adj R² − Pred R²',
      status: gap >= 0.2 ? 'warn' : 'pass',
      value: Number(gap.toFixed(4)),
      reason:
        gap >= 0.2
          ? `Adj R² − Pred R² gap high (${gap.toFixed(2)}, expected < 0.20)`
          : `Adj R² − Pred R² gap acceptable (${gap.toFixed(2)})`,
    });
  }
  const adeq = q.adequate_precision ?? null;
  if (adeq != null) {
    const v = Number(adeq);
    checks.push({
      key: 'adequate_precision',
      label: 'Adequate Precision',
      status: v <= 4 ? 'fail' : 'pass',
      value: v,
      reason:
        v <= 4
          ? `Adequate Precision too low (${v.toFixed(2)}, expected > 4)`
          : `Adequate Precision acceptable (${v.toFixed(2)})`,
    });
  }
  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');
  return {
    verdict: hasFail ? 'Not acceptable' : hasWarn ? 'Acceptable with warnings' : 'Acceptable',
    checks,
  };
}

const PROFILER_SECTION = {
  title: 'Section 1 · Optimization Profiler: Predicted Responses',
  subtitle:
    'Adjust the process parameters to see predicted CQA responses and confidence intervals for this step, then set the optimal conditions.',
} as const;

export const Phase7OptimizationPanel: React.FC<{
  studyId: number;
  productId?: number;
  factors: DoeFactor[];
  onOptimized?: () => void;
  sharedCoded?: Record<string, number>;
  sharedPredictions?: Record<string, number>;
  onSharedCodedChange?: (nextCoded: Record<string, number>) => void;
  onSharedPredictionsChange?: (nextPreds: Record<string, number>) => void;
  onSetOptimalConditions?: () => Promise<void> | void;
  snapping?: boolean;
  readiness?: ModelReadinessInfo;
  initialSolution?: any | null;
  analyses?: any[];
  modelVersion?: string;
  confirmationsCount?: number;
  onNavigateToStep?: (step: 'analyze' | 'matrix' | 'execute', responseCode?: string) => void;
}> = ({
  studyId,
  productId,
  factors,
  onOptimized,
  sharedCoded,
  sharedPredictions,
  onSharedCodedChange,
  onSharedPredictionsChange,
  onSetOptimalConditions,
  snapping: externalSnapping,
  readiness,
  initialSolution = null,
  analyses = [],
  modelVersion = 'v1',
  confirmationsCount = 0,
  onNavigateToStep: _onNavigateToStep,
}) => {
  const [engineMode, setEngineMode] = useState<'rsm' | 'cmobo'>('rsm');
  const [localCoded, setLocalCoded] = useState<Record<string, number>>({});
  const [localPredictions, setLocalPredictions] = useState<Record<string, number>>({});
  const coded = sharedCoded ?? localCoded;
  const predictions = sharedPredictions ?? localPredictions;
  const setCoded = (next: Record<string, number>) => {
    if (onSharedCodedChange) onSharedCodedChange(next);
    else setLocalCoded(next);
  };
  const setPredictions = (next: Record<string, number>) => {
    if (onSharedPredictionsChange) onSharedPredictionsChange(next);
    else setLocalPredictions(next);
  };

  const [responses, setResponses] = useState<DoeResponse[]>([]);
  const [fittedModels, setFittedModels] = useState<FittedResponseModel[]>([]);
  const [localSnapping, setLocalSnapping] = useState(false);
  const snapping = externalSnapping ?? localSnapping;
  const profilerSectionRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const predictTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (sharedCoded) return;
    const init: Record<string, number> = {};
    factors.forEach((f) => (init[f.code] = 0));
    setLocalCoded(init);
  }, [factors, sharedCoded]);

  useEffect(() => {
    Promise.all([
      api.listDoeResponses(studyId),
      api.listDoeAnalyses(studyId),
      getStudyModelDiagnostics(studyId).catch(() => []),
    ])
      .then(([respList, analList, diagList]) => {
        setResponses(respList);
        const firstWithFlag = (diagList || []).find(
          (d: any) => typeof d?.validation_gate_enabled === 'boolean'
        );
        if (firstWithFlag) {
        }
        const diagByCode = new Map<string, any>();
        (diagList || []).forEach((d: any) => {
          if (d?.response?.code) diagByCode.set(d.response.code, d);
        });

        const latestByCode = new Map<string, FittedResponseModel>();
        const summaryByCode = new Map<string, ModelSummaryItem>();

        (analList || [])
          .filter((a: any) => a?.results?.coefficients)
          .forEach((a: any) => {
            const respObj = respList.find((r) => r.code === a.response_code);
            const q = a.results?.quality || {};
            const diagFit = diagByCode.get(a.response_code)?.fit || {};
            const mergedQuality = {
              ...q,
              r2: q.r2 ?? diagFit.r2 ?? null,
              adj_r2: q.adj_r2 ?? diagFit.adj_r2 ?? null,
              pred_r2: q.pred_r2 ?? diagFit.pred_r2 ?? null,
              adequate_precision: q.adequate_precision ?? diagFit.adequate_precision ?? null,
              rmse: q.rmse ?? diagFit.rmse ?? null,
              model_p_value: q.model_p_value ?? q.p_value ?? diagFit.model_p_value ?? null,
              lack_of_fit_p: q.lack_of_fit_p ?? diagFit.lack_of_fit_p ?? null,
            };
            const val = a.results?.validation || evaluateQualityFallback(mergedQuality);
            latestByCode.set(a.response_code, {
              response_code: a.response_code,
              coefficients: a.results.coefficients,
              rmse: Number(mergedQuality.rmse || 0),
            });
            summaryByCode.set(a.response_code, {
              code: a.response_code,
              name: respObj?.name || a.response_code,
              r2: mergedQuality.r2,
              adj_r2: mergedQuality.adj_r2,
              pred_r2: mergedQuality.pred_r2,
              adequate_precision: mergedQuality.adequate_precision,
              rmse: mergedQuality.rmse,
              decision: a.adequacy_decision || 'Pending Review',
              verdict: val.verdict,
              checks: val.checks || [],
            });
          });

        setFittedModels(Array.from(latestByCode.values()));
      })
      .catch(() => {});
  }, [studyId]);

  const handlePredict = (nextCoded: Record<string, number>) => {
    setCoded(nextCoded);
    setError('');
    if (predictTimerRef.current) {
      clearTimeout(predictTimerRef.current);
    }
    predictTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.predictResponses(studyId, nextCoded);
        setPredictions(res.predictions);
      } catch (e: any) {
        setError(e.message || 'Fit response models in Model Status first.');
      }
    }, 200);
  };

  const handleOptimize = async () => {
    if (onSetOptimalConditions) {
      await onSetOptimalConditions();
      return;
    }
    setError('');
    setLocalSnapping(true);
    try {
      const sols = await api.optimizeStudy(studyId);
      onOptimized?.();
      if (sols.length > 0) {
        setCoded(sols[0].coded_settings);
        setPredictions(sols[0].predicted_responses);
      }
    } catch (e: any) {
      setError(e.message || 'Optimization failed');
    } finally {
      setLocalSnapping(false);
    }
  };


  return (
    <div className="space-y-6">
      {/* Advanced Optimization Engine Selector */}
      <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary)]">
            Advanced · DoE and QbD Platform
          </span>
          <p className="text-xs text-[var(--text-secondary)]">
            Choose between classical RSM optimization or Constrained Multi-Objective Bayesian Optimization.
          </p>
        </div>
        <div className="space-y-1.5">
          <div
            role="group"
            aria-label="Optimization engine selector"
            className="inline-flex items-center rounded-xl bg-[var(--surface-subtle)] p-1 border border-[var(--border)]"
          >
            <button
              type="button"
              onClick={() => setEngineMode('rsm')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                engineMode === 'rsm'
                  ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-2xs border border-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Existing RSM Optimization
            </button>
            <button
              type="button"
              onClick={() => setEngineMode('cmobo')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                engineMode === 'cmobo'
                  ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-2xs border border-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Constrained Multi-Objective Bayesian Optimization (CMOBO)
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {engineMode === 'rsm'
              ? 'RSM: Finds the best settings from your fitted DoE model.'
              : 'CMOBO: Learns from every experiment you run and suggests the next best ones.'}
          </p>
        </div>
      </div>

      {engineMode === 'cmobo' ? (
        <CMOBOOptimizationPanel
          studyId={studyId}
          productId={productId}
          factors={factors}
          responses={responses}
          initialSolution={initialSolution}
          analyses={analyses}
          modelVersion={modelVersion}
          readiness={readiness}
          confirmationsCount={confirmationsCount}
        />
      ) : (
        <>
          {error && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Optimization notice</div>
                <div className="text-amber-900/90 mt-0.5">{error}</div>
              </div>
            </div>
          )}

          {/* Section 1: Optimization Profiler: Predicted Responses */}
          <div ref={profilerSectionRef} className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[var(--color-primary)]" />
                {PROFILER_SECTION.title}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {PROFILER_SECTION.subtitle}
              </p>
            </div>

            <PredictionProfilerGrid
              factors={factors}
              responses={responses}
              models={fittedModels}
              coded={coded}
              backendPredictions={predictions}
              onChangeCoded={handlePredict}
              onSetOptimalConditions={handleOptimize}
              snapping={snapping}
            />
          </div>

        </>
      )}
    </div>
  );
};
