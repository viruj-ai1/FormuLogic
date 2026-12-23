import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitCompare,
  History,
  Info,
  Play,
  RefreshCw,
  RotateCcw,
  Table2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type CqaItem, type DoeFactor, type DoeResponse } from '../api/client';
import { SHOW_WARNINGS } from '../config/featureFlags';
import { DEFAULT_SUGGESTION_SETTINGS } from '../config/optimizationDefaults';
import { NumericInput } from './ui/NumericInput';
import { PlotlyChart } from './PlotlyChart';
import { ProgressChartGuideModal, type ProgressRoundPoint } from './ui/ProgressChartGuideModal';
import type { ResponseGoalDirection } from '../data/progressChartGuide';
import {
  FinalApprovalReportCard,
  type FinalApprovalRecord,
} from './FinalApprovalReportCard';
import type { ModelReadinessInfo } from '../utils/modelReadiness';
import type { OptimizationIteration } from './OptimalProcessSettingsCard';

function InfoTooltip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  return (
    <span
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Explain ${label}`}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[var(--text-secondary)] hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-50 w-64 rounded-lg border border-[var(--border)] bg-slate-900 text-white px-3 py-2 text-[11px] font-normal leading-relaxed shadow-lg pointer-events-none text-left whitespace-normal"
        >
          {text}
        </span>
      )}
    </span>
  );
}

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
  goal: 'maximize' | 'minimize' | 'target';
  targetValue: string;
  minLimit: string;
  maxLimit: string;
  specMin: string;
  specMax: string;
  weight: string;
}

function stripDuplicateUnit(label: string, unit: string): string {
  const cleanLabel = (label || '').trim();
  const cleanUnit = (unit || '').trim();
  if (!cleanUnit) return cleanLabel;
  const escaped = cleanUnit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return cleanLabel.replace(new RegExp(`\\s*\\(${escaped}\\)\\s*$`, 'i'), '').trim();
}

function parseCqaSpecLimits(criteria?: string | null): { min: string; max: string } {
  const raw = (criteria || '').trim();
  if (!raw) return { min: '', max: '' };

  // Range like "98.0 - 102.0%" or "98.0–102.0" or "98.0 to 102.0"
  const rangeMatch = raw.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    return { min: rangeMatch[1], max: rangeMatch[2] };
  }

  // Lower limit like "NLT 98.0%", ">= 98.0", "≥ 98.0"
  const nltMatch = raw.match(/(?:\bNLT\b|>=|≥|>|\bmin\b)\s*(-?\d+(?:\.\d+)?)/i);
  if (nltMatch) {
    return { min: nltMatch[1], max: '' };
  }

  // Upper limit like "NMT 0.15%", "<= 20 APHA", "≤ 5000 ppm"
  const nmtMatch = raw.match(/(?:\bNMT\b|<=|≤|<|\bmax\b)\s*(-?\d+(?:\.\d+)?)/i);
  if (nmtMatch) {
    return { min: '', max: nmtMatch[1] };
  }

  return { min: '', max: '' };
}

function isStrictNumberString(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  return /^-?\d+(?:\.\d+)?$/.test(trimmed) && Number.isFinite(Number(trimmed));
}

function getDecimalsForUnit(unit?: string): number {
  const u = (unit || '').trim().toLowerCase();
  if (u === 'ppm' || u === 'ppb' || u === 'apha') return 1;
  return 2;
}

function formatVal(val: number, unit?: string): string {
  if (!Number.isFinite(val)) return '0.00';
  const dec = getDecimalsForUnit(unit);
  const absFormatted = Math.abs(val).toFixed(dec);
  if (val < 0 && Number(absFormatted) > 0) {
    return `−${absFormatted}`;
  }
  return absFormatted;
}

function formatSd(sd: number, unit?: string): string {
  const dec = getDecimalsForUnit(unit);
  if (!Number.isFinite(sd)) return (0).toFixed(dec);
  const halfStep = 0.5 * Math.pow(10, -dec);
  if (sd > 0 && sd < halfStep) return `< ${halfStep}`;
  return sd.toFixed(dec);
}

function getSpecStatus(
  mean: number,
  std: number | undefined,
  row: ResponseConfigRow | undefined
): { label: 'Within spec' | 'Close to limit' | 'Outside limit'; cls: string } | null {
  if (!row) return null;
  const hasMin = row.minLimit.trim() !== '' && isStrictNumberString(row.minLimit);
  const hasMax = row.maxLimit.trim() !== '' && isStrictNumberString(row.maxLimit);
  if (!hasMin && !hasMax) return null;

  const minVal = hasMin ? Number(row.minLimit) : null;
  const maxVal = hasMax ? Number(row.maxLimit) : null;

  if ((minVal !== null && mean < minVal) || (maxVal !== null && mean > maxVal)) {
    if (!SHOW_WARNINGS) return null;
    return {
      label: 'Outside limit',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  const span = minVal !== null && maxVal !== null ? maxVal - minVal : null;
  const unc = std != null && Number.isFinite(std) ? std : 0;
  const minMargin =
    minVal !== null
      ? Math.max(unc, span != null ? span * 0.1 : Math.abs(minVal) * 0.02 || 0.05)
      : 0;
  const maxMargin =
    maxVal !== null
      ? Math.max(unc, span != null ? span * 0.1 : Math.abs(maxVal) * 0.02 || 0.05)
      : 0;

  if (
    (minVal !== null && mean - minVal <= minMargin) ||
    (maxVal !== null && maxVal - mean <= maxMargin)
  ) {
    if (!SHOW_WARNINGS) return null;
    return {
      label: 'Close to limit',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  return {
    label: 'Within spec',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

function getModelReliability(r2: number): {
  label: 'Good' | 'Fair' | 'Poor';
  cls: string;
  rule: string;
} {
  if (r2 >= 0.8) {
    return {
      label: 'Good',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      rule: 'Green (Good): R² ≥ 0.80 (0.90–1.00 excellent, 0.80–0.90 good)',
    };
  }
  if (r2 >= 0.6) {
    return {
      label: 'Fair',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      rule: 'Amber (Fair): R² 0.60–0.79 (moderate)',
    };
  }
  return {
    label: 'Poor',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    rule: 'Red (Poor): R² < 0.60 (weak)',
  };
}

function validateResponseRow(r: ResponseConfigRow): string[] {
  const errors: string[] = [];
  const hasMin = r.minLimit.trim() !== '';
  const hasMax = r.maxLimit.trim() !== '';
  const minValid = !hasMin || isStrictNumberString(r.minLimit);
  const maxValid = !hasMax || isStrictNumberString(r.maxLimit);

  if (!minValid) errors.push('Min must be a valid number.');
  if (!maxValid) errors.push('Max must be a valid number.');

  const minNum = hasMin && minValid ? Number(r.minLimit) : null;
  const maxNum = hasMax && maxValid ? Number(r.maxLimit) : null;

  if (minNum !== null && maxNum !== null && minNum >= maxNum) {
    errors.push('Min must be smaller than Max.');
  }

  if (r.goal === 'target') {
    const hasTarget = r.targetValue.trim() !== '';
    if (!hasTarget) {
      errors.push('Enter a target value.');
    } else if (!isStrictNumberString(r.targetValue)) {
      errors.push('Target must be a valid number.');
    } else {
      const targetNum = Number(r.targetValue);
      if (minNum !== null && targetNum < minNum) {
        errors.push('Target must be inside the acceptable range (at or above Min).');
      }
      if (maxNum !== null && targetNum > maxNum) {
        errors.push('Target must be inside the acceptable range (at or below Max).');
      }
    }
  }

  return errors;
}

interface CmoboIterationRecord {
  iteration: number;
  engine: 'Derringer–Suich' | 'CMOBO';
  timestamp: string;
  status: 'Proposed' | 'Accepted' | 'Superseded';
  modelUpdated: boolean;
  modelNote: string;
  modelVersion: string;
  feedbackTarget?: string;
  feedbackReason?: string;
  objectiveChanges?: string;
  desirability?: number | null;
  suggestionsCount?: number;
  r2Range?: { min: number; max: number } | null;
  previousCandidate?: { factors: Record<string, number>; responses: Record<string, number> } | null;
  newCandidate: { factors: Record<string, number>; responses: Record<string, number>; stds?: Record<string, number> };
}

export const CMOBOOptimizationPanel: React.FC<{
  studyId: number;
  productId?: number;
  factors: DoeFactor[];
  responses: DoeResponse[];
  initialSolution?: any | null;
  analyses?: any[];
  modelVersion?: string;
  readiness?: ModelReadinessInfo;
  confirmationsCount?: number;
}> = ({
  studyId,
  productId,
  factors,
  responses,
  initialSolution = null,
  analyses = [],
  modelVersion = 'v1',
  readiness,
  confirmationsCount = 0,
}) => {
  const [factorRows, setFactorRows] = useState<FactorBoundRow[]>([]);
  const [respRows, setRespRows] = useState<ResponseConfigRow[]>([]);

  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [showHistory, setShowHistory] = useState<boolean>(true);
  const [showAllRounds, setShowAllRounds] = useState<boolean>(false);
  const [progressRespCode, setProgressRespCode] = useState<string>('');

  const [paretoX, setParetoX] = useState<string>('');
  const [paretoY, setParetoY] = useState<string>('');

  // Feedback form state for selected candidate
  const [selectedCandIdx, setSelectedCandIdx] = useState<number>(0);
  const [feedbackResponses, setFeedbackResponses] = useState<Record<string, string>>({});
  const [feedbackBatch, setFeedbackBatch] = useState<string>('');
  const [feedbackOperator, setFeedbackOperator] = useState<string>('Scientist');
  const [feedbackNotes, setFeedbackNotes] = useState<string>('');
  const [submittingFeedback, setSubmittingFeedback] = useState<boolean>(false);
  const [actualSettingsOpen, setActualSettingsOpen] = useState<boolean>(false);
  const [actualFactors, setActualFactors] = useState<Record<string, string>>({});
  const [lastSavedSummary, setLastSavedSummary] = useState<{
    experimentRank: number;
    batchId: string;
    savedAt: string;
    comparisons: Array<{
      name: string;
      unit: string;
      observed: number;
      predicted: number;
      delta: number;
    }>;
  } | null>(null);

  // Stage 1-4 Iterative Workflow state
  const [importedInitial, setImportedInitial] = useState<any | null>(initialSolution);
  const [iterations, setIterations] = useState<CmoboIterationRecord[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState<boolean>(false);
  const [targetCqa, setTargetCqa] = useState<string>(responses[0]?.code || '');
  const [unsatisfactoryReason, setUnsatisfactoryReason] = useState<string>('');
  const [objectiveChangesNote, setObjectiveChangesNote] = useState<string>('');
  const [labDataAddedSinceLastRun, setLabDataAddedSinceLastRun] = useState<boolean>(false);
  const [finalApproval, setFinalApproval] = useState<FinalApprovalRecord | null>(null);
  const [goalsExpanded, setGoalsExpanded] = useState<boolean>(true);
  const [cqas, setCqas] = useState<CqaItem[]>([]);
  const [completedRunsCount, setCompletedRunsCount] = useState<number | null>(null);
  const [whyThisOpen, setWhyThisOpen] = useState<boolean>(false);
  const [otherSuggestionsOpen, setOtherSuggestionsOpen] = useState<boolean>(false);
  const [showComparisonTable, setShowComparisonTable] = useState<boolean>(false);
  const [activeModelChip, setActiveModelChip] = useState<string | null>(null);
  const [confirmAcceptOpen, setConfirmAcceptOpen] = useState<boolean>(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState<boolean>(() => {
    try {
      const seen = localStorage.getItem('cmobo_how_it_works_seen');
      if (!seen) {
        localStorage.setItem('cmobo_how_it_works_seen', '1');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
  const [techDetailsOpen, setTechDetailsOpen] = useState<boolean>(false);

  const sec1Ref = useRef<HTMLDivElement | null>(null);
  const sec2Ref = useRef<HTMLDivElement | null>(null);
  const sec3Ref = useRef<HTMLDivElement | null>(null);
  const sec4Ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSolution) {
      setImportedInitial(initialSolution);
    }
  }, [initialSolution]);

  useEffect(() => {
    if (importedInitial && iterations.length === 0) {
      setIterations([
        {
          iteration: 1,
          engine: 'Derringer–Suich',
          timestamp: new Date().toISOString(),
          status: 'Proposed',
          modelUpdated: false,
          modelNote: 'Initial recommended settings imported from Derringer–Suich optimization',
          modelVersion,
          desirability:
            importedInitial.overall_desirability != null
              ? Number(importedInitial.overall_desirability)
              : null,
          previousCandidate: null,
          newCandidate: {
            factors: importedInitial.actual_settings || {},
            responses: importedInitial.predicted_responses || {},
          },
        },
      ]);
    }
  }, [importedInitial, iterations.length, modelVersion]);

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

  // Load CQA derivation data and completed experiment count
  useEffect(() => {
    let cancelled = false;
    api
      .listDoeRuns(studyId)
      .then((runs) => {
        if (cancelled) return;
        const completed = (runs || []).filter(
          (run) =>
            run.response_values &&
            Object.values(run.response_values).some(
              (v) => v !== null && v !== undefined && String(v).trim() !== ''
            )
        ).length;
        setCompletedRunsCount(completed + confirmationsCount);
      })
      .catch(() => {
        if (!cancelled) setCompletedRunsCount(null);
      });

    if (productId) {
      api
        .listCqas(productId)
        .then((list) => {
          if (!cancelled) setCqas(list || []);
        })
        .catch(() => {
          // ignore if CQA lookup unavailable
        });
    }

    return () => {
      cancelled = true;
    };
  }, [studyId, productId, confirmationsCount]);

  // Pre-fill objectives and CQA limits from CQA derivation / DOE responses
  useEffect(() => {
    const mapped: ResponseConfigRow[] = responses.map((r) => {
      const g = r.goal.toLowerCase();
      const goal: 'maximize' | 'minimize' | 'target' =
        g === 'minimize' ? 'minimize' : g === 'target' ? 'target' : 'maximize';

      const matchedCqa =
        cqas.find((c) => r.cqa_id != null && c.id === r.cqa_id) ||
        cqas.find(
          (c) => c.attribute_name.trim().toLowerCase() === r.name.trim().toLowerCase()
        );
      const parsedSpec = matchedCqa ? parseCqaSpecLimits(matchedCqa.acceptance_criteria) : { min: '', max: '' };

      const specMin = r.lower_spec != null ? String(r.lower_spec) : parsedSpec.min;
      const specMax = r.upper_spec != null ? String(r.upper_spec) : parsedSpec.max;

      return {
        name: r.code,
        label: r.name,
        unit: r.unit,
        goal,
        targetValue: r.target_value != null ? String(r.target_value) : '',
        minLimit: specMin,
        maxLimit: specMax,
        specMin,
        specMax,
        weight: String(r.weight ?? 1.0),
      };
    });
    setRespRows(mapped);
    const goalRows = mapped.filter(
      (r) => r.goal === 'maximize' || r.goal === 'minimize' || r.goal === 'target'
    );
    const defaultPool = goalRows.length >= 2 ? goalRows : mapped;

    let savedX = '';
    let savedY = '';
    try {
      const raw = sessionStorage.getItem(`cmobo_pareto_axes_${studyId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (mapped.some((m) => m.name === parsed?.x)) savedX = parsed.x;
        if (mapped.some((m) => m.name === parsed?.y)) savedY = parsed.y;
      }
    } catch {
      // ignore sessionStorage errors
    }

    if (defaultPool.length >= 2) {
      setParetoX((prev) => prev || savedX || defaultPool[0].name);
      setParetoY((prev) => prev || savedY || defaultPool[1].name);
    } else if (mapped.length === 1) {
      setParetoX(mapped[0].name);
      setParetoY(mapped[0].name);
    }
    if (mapped.length > 0) {
      setProgressRespCode((prev) => prev || mapped[0].name);
    }
  }, [responses, cqas, studyId]);

  useEffect(() => {
    if (!paretoX || !paretoY) return;
    try {
      sessionStorage.setItem(
        `cmobo_pareto_axes_${studyId}`,
        JSON.stringify({ x: paretoX, y: paretoY })
      );
    } catch {
      // ignore sessionStorage errors
    }
  }, [studyId, paretoX, paretoY]);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const list = await api.cmoboHistory(studyId);
      setHistory(list || []);
      if (list && list.length > 0) {
        setGoalsExpanded(false);
      }
    } catch {
      // ignore if no history yet
    } finally {
      setLoadingHistory(false);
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
      target: r.goal === 'target' && r.targetValue !== '' ? Number(r.targetValue) : null,
      min_limit: r.minLimit !== '' ? Number(r.minLimit) : null,
      max_limit: r.maxLimit !== '' ? Number(r.maxLimit) : null,
      weight: Math.max(0.1, Number(r.weight) || 1.0),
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
          enforcement: 'hard',
          target_name: r.name,
          lower: r.minLimit !== '' ? Number(r.minLimit) : null,
          upper: r.maxLimit !== '' ? Number(r.maxLimit) : null,
          penalty_weight: 1.0,
        });
      }
    }

    return {
      experiment_id: studyId,
      factors: parsedFactors,
      responses: parsedResponses,
      constraints,
      n_candidates: DEFAULT_SUGGESTION_SETTINGS.nCandidates,
      mc_samples: DEFAULT_SUGGESTION_SETTINGS.mcSamples,
      factor_tolerances: {},
      seed: DEFAULT_SUGGESTION_SETTINGS.baseSeed + iterations.length,
      run_async: false,
    };
  };


  const recordCmoboIteration = (resPayload: any) => {
    const top = resPayload?.candidates?.[0];
    if (!top) return;
    setGoalsExpanded(false);
    const r2Vals = Object.values(resPayload?.model_quality || {})
      .map((m: any) => Number(m?.r2))
      .filter((v) => Number.isFinite(v));
    const r2Range =
      r2Vals.length > 0 ? { min: Math.min(...r2Vals), max: Math.max(...r2Vals) } : null;
    const suggestionsCount = Array.isArray(resPayload?.candidates)
      ? resPayload.candidates.length
      : undefined;

    setIterations((prev) => {
      const prevBest = prev.length > 0 ? prev[prev.length - 1].newCandidate : null;
      const roundNum = Number(resPayload?.round_id) || prev.length + 1;
      return [
        ...prev.map((it) => ({ ...it, status: 'Superseded' as const })),
        {
          iteration: roundNum,
          engine: 'CMOBO',
          timestamp: new Date().toISOString(),
          status: 'Proposed',
          modelUpdated: labDataAddedSinceLastRun,
          modelNote: labDataAddedSinceLastRun
            ? 'New experimental observations incorporated into surrogate models'
            : 'Model-generated candidate using existing surrogate models (accuracy unchanged without new lab data)',
          modelVersion,
          feedbackTarget: targetCqa || undefined,
          feedbackReason: unsatisfactoryReason.trim() || undefined,
          objectiveChanges: objectiveChangesNote.trim() || undefined,
          desirability: null,
          suggestionsCount,
          r2Range,
          previousCandidate: prevBest
            ? { factors: prevBest.factors, responses: prevBest.responses }
            : null,
          newCandidate: {
            factors: top.factors || {},
            responses: top.predicted_means || {},
            stds: top.predicted_stds || {},
          },
        },
      ];
    });
    setLabDataAddedSinceLastRun(false);
    setFeedbackOpen(false);
    setUnsatisfactoryReason('');
    setObjectiveChangesNote('');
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
            recordCmoboIteration(current.result);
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
      recordCmoboIteration(res);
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

  useEffect(() => {
    const cand = result?.candidates?.[selectedCandIdx];
    if (!cand?.factors) {
      setActualFactors({});
      return;
    }
    const next: Record<string, string> = {};
    factors.forEach((f) => {
      const v = cand.factors[f.code];
      if (v != null && Number.isFinite(Number(v))) {
        next[f.code] = String(Number(v).toFixed(2));
      }
    });
    setActualFactors(next);
  }, [result, selectedCandIdx, factors]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const cand = result?.candidates?.[selectedCandIdx];
    if (!cand) return;

    if (!feedbackBatch.trim()) {
      toast.error('Enter a Batch ID before saving.');
      return;
    }

    const factorPayload: Record<string, number> = { ...(cand.factors || {}) };
    for (const f of factors) {
      const rawFactor = actualFactors[f.code];
      if (rawFactor !== undefined && rawFactor.trim() !== '') {
        if (!isStrictNumberString(rawFactor)) {
          toast.error(`Enter a valid number for ${f.name}.`);
          return;
        }
        factorPayload[f.code] = Number(rawFactor);
      }
    }

    const respPayload: Record<string, number> = {};
    const comparisons: Array<{
      name: string;
      unit: string;
      observed: number;
      predicted: number;
      delta: number;
    }> = [];

    for (const r of respRows) {
      const raw = feedbackResponses[r.name];
      if (raw === undefined || raw.trim() === '') {
        toast.error(`Enter observed value for ${stripDuplicateUnit(r.label, r.unit)}`);
        return;
      }
      if (!isStrictNumberString(raw)) {
        toast.error(`Observed ${stripDuplicateUnit(r.label, r.unit)} must be a number.`);
        return;
      }
      const num = Number(raw);
      if (/%|ppm/i.test(r.unit) && num < 0) {
        toast.error(`Observed ${stripDuplicateUnit(r.label, r.unit)} cannot be negative.`);
        return;
      }
      respPayload[r.name] = num;
      const pred = Number(cand.predicted_means?.[r.name] ?? 0);
      comparisons.push({
        name: stripDuplicateUnit(r.label, r.unit),
        unit: r.unit,
        observed: num,
        predicted: pred,
        delta: num - pred,
      });
    }

    setSubmittingFeedback(true);
    try {
      await api.cmoboFeedback({
        experiment_id: studyId,
        runs: [
          {
            factors: factorPayload,
            responses: respPayload,
            batch_id: feedbackBatch.trim(),
            operator: feedbackOperator.trim(),
            observations: feedbackNotes.trim(),
          },
        ],
      });
      setLastSavedSummary({
        experimentRank: cand.rank ?? selectedCandIdx + 1,
        batchId: feedbackBatch.trim(),
        savedAt: new Date().toISOString(),
        comparisons,
      });
      toast.success('Lab results saved. Suggesting next round...');
      setLabDataAddedSinceLastRun(true);
      setFeedbackResponses({});
      setFeedbackBatch('');
      setFeedbackNotes('');
      await handleRunCmobo();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save lab results.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const lowQualityResponses = useMemo(() => {
    if (!result?.model_quality) return [];
    return Object.entries(result.model_quality)
      .filter(([, m]: [string, any]) => m && m.reliable === false)
      .map(([code, m]: [string, any]) => {
        const resp = responses.find((r) => r.code === code || r.name === code);
        const label = resp ? stripDuplicateUnit(resp.name, resp.unit) : code;
        return `${label} (R² = ${Number(m.r2).toFixed(2)})`;
      });
  }, [result, responses]);

  const paretoChartConfig = useMemo(() => {
    if (!result || !paretoX || !paretoY) {
      return {
        traces: [],
        shapes: [],
        annotations: [],
        xRange: undefined as [number, number] | undefined,
        yRange: undefined as [number, number] | undefined,
      };
    }

    const obs = (result.observed_pareto_front || []) as Array<any>;
    const cands = (result.candidates || []) as Array<any>;
    const rx = respRows.find((r) => r.name === paretoX);
    const ry = respRows.find((r) => r.name === paretoY);
    const rxLabel = rx ? `${stripDuplicateUnit(rx.label, rx.unit)}${rx.unit ? ` (${rx.unit})` : ''}` : paretoX;
    const ryLabel = ry ? `${stripDuplicateUnit(ry.label, ry.unit)}${ry.unit ? ` (${ry.unit})` : ''}` : paretoY;

    const allX: number[] = [];
    const allY: number[] = [];

    obs.forEach((o) => {
      const xv = Number(o.responses?.[paretoX]);
      const yv = Number(o.responses?.[paretoY]);
      if (Number.isFinite(xv)) allX.push(xv);
      if (Number.isFinite(yv)) allY.push(yv);
    });
    cands.forEach((c) => {
      const xv = Number(c.predicted_means?.[paretoX]);
      const yv = Number(c.predicted_means?.[paretoY]);
      if (Number.isFinite(xv)) allX.push(xv);
      if (Number.isFinite(yv)) allY.push(yv);
    });

    const rxMin = rx?.minLimit && isStrictNumberString(rx.minLimit) ? Number(rx.minLimit) : null;
    const rxMax = rx?.maxLimit && isStrictNumberString(rx.maxLimit) ? Number(rx.maxLimit) : null;
    const ryMin = ry?.minLimit && isStrictNumberString(ry.minLimit) ? Number(ry.minLimit) : null;
    const ryMax = ry?.maxLimit && isStrictNumberString(ry.maxLimit) ? Number(ry.maxLimit) : null;

    if (rxMin !== null) allX.push(rxMin);
    if (rxMax !== null) allX.push(rxMax);
    if (ryMin !== null) allY.push(ryMin);
    if (ryMax !== null) allY.push(ryMax);

    const xMinRaw = allX.length > 0 ? Math.min(...allX) : 0;
    const xMaxRaw = allX.length > 0 ? Math.max(...allX) : 1;
    const yMinRaw = allY.length > 0 ? Math.min(...allY) : 0;
    const yMaxRaw = allY.length > 0 ? Math.max(...allY) : 1;

    const xSpan = Math.max(xMaxRaw - xMinRaw, Math.abs(xMaxRaw) * 0.1 || 1);
    const ySpan = Math.max(yMaxRaw - yMinRaw, Math.abs(yMaxRaw) * 0.1 || 1);

    const xRange: [number, number] = [xMinRaw - xSpan * 0.12, xMaxRaw + xSpan * 0.12];
    const yRange: [number, number] = [yMinRaw - ySpan * 0.12, yMaxRaw + ySpan * 0.18];

    const formatHoverSettings = (factorVals: Record<string, any> | undefined) =>
      factors
        .map((f) => {
          const v = factorVals?.[f.code];
          if (v == null || !Number.isFinite(Number(v))) return null;
          return `${f.name}: <b>${Number(v).toFixed(2)}</b>${f.unit ? ` ${f.unit}` : ''}`;
        })
        .filter(Boolean)
        .join('<br>');

    const traces: any[] = [];
    if (obs.length > 0) {
      traces.push({
        x: obs.map((o) => o.responses?.[paretoX]),
        y: obs.map((o) => o.responses?.[paretoY]),
        mode: 'markers',
        type: 'scatter',
        name: 'Experiments already run (best trade-offs)',
        hoverinfo: 'text',
        hovertext: obs.map((o, i) => {
          const expName = o.run_identifier || o.batch_id || `Observed experiment #${i + 1}`;
          const xv = Number(o.responses?.[paretoX] ?? 0).toFixed(2);
          const yv = Number(o.responses?.[paretoY] ?? 0).toFixed(2);
          const settings = formatHoverSettings(o.factors);
          return [
            `<b>${expName}</b>`,
            `${rxLabel}: <b>${xv}</b>`,
            `${ryLabel}: <b>${yv}</b>`,
            settings ? `<br>${settings}` : '',
          ]
            .filter(Boolean)
            .join('<br>');
        }),
        marker: { color: '#10b981', size: 10, symbol: 'diamond' },
      });
    }

    if (cands.length > 0) {
      const positionCycle = ['top center', 'bottom center', 'middle right', 'middle left', 'top right'];
      const textPositions = cands.map((c, idx) => {
        const cx = Number(c.predicted_means?.[paretoX] ?? 0);
        const cy = Number(c.predicted_means?.[paretoY] ?? 0);
        const hasCloseNeighbor = cands.some((other, oIdx) => {
          if (oIdx === idx) return false;
          const ox = Number(other.predicted_means?.[paretoX] ?? 0);
          const oy = Number(other.predicted_means?.[paretoY] ?? 0);
          return Math.abs(cx - ox) < xSpan * 0.09 && Math.abs(cy - oy) < ySpan * 0.09;
        });
        return hasCloseNeighbor ? positionCycle[idx % positionCycle.length] : 'top center';
      });

      traces.push({
        x: cands.map((c) => c.predicted_means?.[paretoX]),
        y: cands.map((c) => c.predicted_means?.[paretoY]),
        customdata: cands.map((_, idx) => idx),
        mode: 'markers+text',
        type: 'scatter',
        name: 'Suggested next experiments',
        text: cands.map((c) => `#${c.rank}`),
        textposition: textPositions,
        cliponaxis: false,
        hoverinfo: 'text',
        hovertext: cands.map((c) => {
          const xm = Number(c.predicted_means?.[paretoX] ?? 0).toFixed(2);
          const xs = formatSd(Number(c.predicted_stds?.[paretoX] ?? 0));
          const ym = Number(c.predicted_means?.[paretoY] ?? 0).toFixed(2);
          const ys = formatSd(Number(c.predicted_stds?.[paretoY] ?? 0));
          const settings = formatHoverSettings(c.factors);
          return [
            `<b>Suggested experiment #${c.rank}</b> (click to select)`,
            `${rxLabel}: <b>${xm} ± ${xs}</b>`,
            `${ryLabel}: <b>${ym} ± ${ys}</b>`,
            settings ? `<br>${settings}` : '',
          ]
            .filter(Boolean)
            .join('<br>');
        }),
        marker: { color: '#1D4ED8', size: 12, line: { color: '#ffffff', width: 1.5 } },
      });
    }

    const shapes: any[] = [];
    if (rxMin !== null || rxMax !== null || ryMin !== null || ryMax !== null) {
      shapes.push({
        type: 'rect',
        xref: 'x',
        yref: 'y',
        x0: rxMin ?? xRange[0],
        x1: rxMax ?? xRange[1],
        y0: ryMin ?? yRange[0],
        y1: ryMax ?? yRange[1],
        fillcolor: 'rgba(16, 185, 129, 0.08)',
        line: { width: 0 },
        layer: 'below',
      });
    }

    if (rxMin !== null) {
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: rxMin,
        x1: rxMin,
        y0: 0,
        y1: 1,
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });
    }
    if (rxMax !== null) {
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: rxMax,
        x1: rxMax,
        y0: 0,
        y1: 1,
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });
    }
    if (ryMin !== null) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: ryMin,
        y1: ryMin,
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });
    }
    if (ryMax !== null) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: ryMax,
        y1: ryMax,
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });
    }

    // Green corner highlight indicating the better direction on both axes
    const xBetterRight = rx?.goal !== 'minimize';
    const yBetterTop = ry?.goal !== 'minimize';
    const cornerX = xBetterRight ? 1 : 0;
    const cornerY = yBetterTop ? 1 : 0;
    shapes.push({
      type: 'rect',
      xref: 'paper',
      yref: 'paper',
      x0: xBetterRight ? 0.84 : 0,
      x1: xBetterRight ? 1 : 0.16,
      y0: yBetterTop ? 0.82 : 0,
      y1: yBetterTop ? 1 : 0.18,
      fillcolor: 'rgba(16, 185, 129, 0.10)',
      line: { width: 0 },
      layer: 'below',
    });

    const annotations = [
      {
        xref: 'paper',
        yref: 'paper',
        x: cornerX,
        y: cornerY,
        xanchor: xBetterRight ? 'right' : 'left',
        yanchor: yBetterTop ? 'top' : 'bottom',
        xshift: xBetterRight ? -6 : 6,
        yshift: yBetterTop ? -6 : 6,
        text: 'Better corner',
        showarrow: false,
        font: { size: 10, color: '#047857' },
        bgcolor: 'rgba(236, 253, 245, 0.9)',
        bordercolor: 'rgba(16, 185, 129, 0.35)',
        borderwidth: 1,
        borderpad: 3,
      },
    ];

    return { traces, shapes, annotations, xRange, yRange };
  }, [result, paretoX, paretoY, respRows, factors]);

  const latestRoundRecord = useMemo(() => {
    if (history.length === 0) return null;
    return history.reduce((best, cur) =>
      Number(cur.round_id) > Number(best.round_id) ? cur : best
    );
  }, [history]);

  const latestRoundId = latestRoundRecord ? Number(latestRoundRecord.round_id) || 0 : 0;
  const isViewingOlderRound = Boolean(
    result && latestRoundId > 0 && Number(result.round_id) < latestRoundId
  );

  const [progressGuideOpen, setProgressGuideOpen] = useState(false);

  const progressChartConfig = useMemo(() => {
    const activeCode = progressRespCode || respRows[0]?.name || '';
    const respMeta = respRows.find((r) => r.name === activeCode);
    const goalDirection: ResponseGoalDirection =
      respMeta?.goal === 'minimize'
        ? 'minimize'
        : respMeta?.goal === 'target'
        ? 'target'
        : 'maximize';
    if (!activeCode || history.length === 0) {
      return {
        traces: [],
        shapes: [],
        yTitle: '',
        roundPoints: [] as ProgressRoundPoint[],
        cleanName: '',
        unit: '',
        goalDirection,
      };
    }

    const sortedAsc = [...history].sort(
      (a, b) => Number(a.round_id) - Number(b.round_id)
    );
    const isMinimize = respMeta?.goal === 'minimize';
    const xVals: string[] = [];
    const yVals: number[] = [];
    const roundPoints: ProgressRoundPoint[] = [];
    const hoverTexts: string[] = [];
    const cleanName = respMeta
      ? stripDuplicateUnit(respMeta.label, respMeta.unit)
      : activeCode;
    const unitSuffix = respMeta?.unit ? ` ${respMeta.unit}` : '';

    sortedAsc.forEach((rd) => {
      const obsList = (rd.observed_pareto_front || []) as Array<any>;
      const obsNums = obsList
        .map((o) => Number(o?.responses?.[activeCode]))
        .filter((v) => Number.isFinite(v));

      const candList = (rd.candidates || []) as Array<any>;
      const predNums = candList
        .map((c) => Number(c?.predicted_means?.[activeCode]))
        .filter((v) => Number.isFinite(v));

      let bestVal: number | null = null;
      let sourceLabel = 'Predicted';
      if (obsNums.length > 0) {
        bestVal = isMinimize ? Math.min(...obsNums) : Math.max(...obsNums);
        sourceLabel = 'Best observed';
      } else if (predNums.length > 0) {
        bestVal = isMinimize ? Math.min(...predNums) : Math.max(...predNums);
        sourceLabel = 'Best predicted';
      }

      if (bestVal !== null) {
        xVals.push(`Round ${rd.round_id}`);
        yVals.push(bestVal);
        roundPoints.push({ roundId: Number(rd.round_id), value: bestVal });
        hoverTexts.push(
          `<b>Round ${rd.round_id}</b><br>${sourceLabel} ${cleanName}: <b>${bestVal.toFixed(2)}${unitSuffix}</b>`
        );
      }
    });

    const traces: any[] =
      xVals.length > 0
        ? [
            {
              x: xVals,
              y: yVals,
              type: 'scatter',
              mode: 'lines+markers',
              name: cleanName,
              hoverinfo: 'text',
              hovertext: hoverTexts,
              line: { color: '#1D4ED8', width: 2.5 },
              marker: { color: '#1D4ED8', size: 8 },
            },
          ]
        : [];

    const shapes: any[] = [];
    if (respMeta?.minLimit && isStrictNumberString(respMeta.minLimit)) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: Number(respMeta.minLimit),
        y1: Number(respMeta.minLimit),
        line: { color: '#10b981', width: 1.5, dash: 'dash' },
      });
    }
    if (respMeta?.maxLimit && isStrictNumberString(respMeta.maxLimit)) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: Number(respMeta.maxLimit),
        y1: Number(respMeta.maxLimit),
        line: { color: '#d97706', width: 1.5, dash: 'dash' },
      });
    }
    if (
      respMeta?.goal === 'target' &&
      respMeta.targetValue &&
      isStrictNumberString(respMeta.targetValue)
    ) {
      shapes.push({
        type: 'line',
        xref: 'paper',
        yref: 'y',
        x0: 0,
        x1: 1,
        y0: Number(respMeta.targetValue),
        y1: Number(respMeta.targetValue),
        line: { color: '#059669', width: 1.5, dash: 'dot' },
      });
    }

    const yTitle = `${cleanName}${respMeta?.unit ? ` (${respMeta.unit})` : ''}`;
    return {
      traces,
      shapes,
      yTitle,
      roundPoints,
      cleanName,
      unit: respMeta?.unit || '',
      goalDirection,
    };
  }, [history, progressRespCode, respRows]);

  const hasCandidates = Boolean(result?.candidates?.length);
  const hasAnyRun = Boolean(result) || history.length > 0;
  const displayRound =
    result?.round_id ??
    (history.length > 0
      ? Math.max(...history.map((h) => Number(h.round_id) || 0))
      : iterations.length > 0
      ? iterations[iterations.length - 1].iteration
      : 0);
  const selectedRank = result?.candidates?.[selectedCandIdx]?.rank ?? 1;
  const currentIter = iterations.length > 0 ? iterations[iterations.length - 1] : null;

  const statusText = !hasCandidates
    ? 'Ready to start'
    : labDataAddedSinceLastRun
    ? 'Results saved'
    : 'Candidates proposed';

  const nextActionText = !hasCandidates
    ? 'Set your goals, then click Suggest next experiments'
    : labDataAddedSinceLastRun
    ? 'Review the new suggestions'
    : `Run experiment #${selectedRank} in the lab and enter the results`;

  const currentStep =
    currentIter?.status === 'Accepted'
      ? 4
      : !hasCandidates
      ? 1
      : labDataAddedSinceLastRun
      ? 2
      : 3;

  const stepperItems = [
    { num: 1, label: 'Set goals', ref: sec1Ref },
    { num: 2, label: 'Review suggestions', ref: sec2Ref },
    { num: 3, label: 'Enter lab results', ref: sec3Ref },
    { num: 4, label: 'Review progress', ref: sec4Ref },
  ];

  return (
    <div className="space-y-6">
      {/* Collapsible How This Works Box */}
      <div className="rounded-2xl border border-white/35 bg-white/25 backdrop-blur-[2px]">
        <button
          type="button"
          onClick={() => setHowItWorksOpen((prev) => !prev)}
          aria-expanded={howItWorksOpen}
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[var(--color-primary)]" />
            How this works
          </span>
          {howItWorksOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
          )}
        </button>
        {howItWorksOpen && (
          <div className="px-5 pb-4 pt-1 border-t border-white/30 space-y-2 text-xs text-[var(--text-secondary)]">
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
              <li className="rounded-xl bg-white/75 backdrop-blur-sm border border-white/60 shadow-sm p-2.5">
                <strong className="text-[var(--text-primary)]">1.</strong> You set goals and limits.
              </li>
              <li className="rounded-xl bg-white/75 backdrop-blur-sm border border-white/60 shadow-sm p-2.5">
                <strong className="text-[var(--text-primary)]">2.</strong> The platform builds a model from the experiments done so far.
              </li>
              <li className="rounded-xl bg-white/75 backdrop-blur-sm border border-white/60 shadow-sm p-2.5">
                <strong className="text-[var(--text-primary)]">3.</strong> It suggests the next experiments most likely to improve results while staying in spec.
              </li>
              <li className="rounded-xl bg-white/75 backdrop-blur-sm border border-white/60 shadow-sm p-2.5">
                <strong className="text-[var(--text-primary)]">4.</strong> You run one in the lab, enter the result, and the model gets better.
              </li>
            </ol>
            <p className="text-[11px] font-medium text-[var(--text-primary)]">
              More experiments make the predictions more certain.
            </p>
          </div>
        )}
      </div>

      {/* Status Banner & 4-Step Progress Stepper */}
      <div className="card-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] font-semibold">
              Round {displayRound}
              <InfoTooltip
                label="Round"
                text="One cycle of suggesting experiments, running one in the lab, and feeding the result back to improve the model."
              />
            </span>
            <span className="font-semibold text-[var(--text-primary)]">{statusText}</span>
            <span className="text-[var(--text-secondary)]">·</span>
            <span className="text-[var(--text-secondary)]">
              Next: <strong className="text-[var(--text-primary)]">{nextActionText}</strong>
            </span>
          </div>
        </div>

        <nav
          aria-label="CMOBO workflow progress"
          className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
        >
          {stepperItems.map((st) => {
            const isActive = currentStep === st.num;
            const isDone = st.num < currentStep;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() =>
                  st.ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                    : isDone
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-[var(--surface-canvas)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{st.num}</span>
                <span>{st.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {isViewingOlderRound && latestRoundRecord && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-medium">
            <History className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Viewing round {result.round_id}, read only.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setResult(latestRoundRecord);
              setSelectedCandIdx(0);
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
          >
            Back to latest round (Round {latestRoundId})
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Could not suggest experiments</div>
              <div className="mt-0.5">{error}</div>
            </div>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={handleRunCmobo}
            className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-900 font-semibold hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
          >
            {running ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {/* Section 1: Set goals */}
      {(() => {
        const rowErrorsMap = respRows.map((r) => validateResponseRow(r));
        const hasValidationErrors = rowErrorsMap.some((errs) => errs.length > 0);
        const disableReason =
          factors.length === 0 || respRows.length === 0
            ? 'Add at least one factor and one quality attribute first.'
            : completedRunsCount !== null && completedRunsCount < 2
            ? 'At least 2 completed experiments are needed before suggesting next experiments.'
            : hasValidationErrors
            ? 'Fix the highlighted range or target errors above to continue.'
            : '';
        const cannotRun = running || Boolean(disableReason);

        return (
          <div ref={sec1Ref} className="card-surface p-6 space-y-5 scroll-mt-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs font-bold">
                    1
                  </span>
                  Set goals
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Tell the platform what good looks like for each quality attribute. It will suggest
                  experiments that aim for these goals while staying inside your limits.
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-2">
                  {hasAnyRun && !goalsExpanded ? (
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => setGoalsExpanded(true)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50 cursor-pointer"
                    >
                      {respRows.length} goals set · Edit
                    </button>
                  ) : (
                    hasAnyRun && (
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => setGoalsExpanded(false)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50 cursor-pointer"
                      >
                        Collapse
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={handleRunCmobo}
                    disabled={cannotRun}
                    title={disableReason || undefined}
                    className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                  >
                    {running ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {running ? 'Suggesting next experiments...' : 'Suggest next experiments'}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {completedRunsCount !== null
                    ? `Uses ${completedRunsCount} ${
                        completedRunsCount === 1 ? 'experiment' : 'experiments'
                      } you have already run`
                    : 'Checking experiments you have already run...'}
                </p>
                {!running && disableReason && (
                  <p className="text-[11px] font-medium text-rose-700">{disableReason}</p>
                )}
              </div>
            </div>

            {running && (
              <div className="rounded-lg border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--color-primary)] font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  Running optimization using your completed experiments. Form controls are locked until suggestions are ready.
                </span>
              </div>
            )}

            {goalsExpanded && (
              <div className={`space-y-4 ${running ? 'opacity-70' : ''}`}>
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-xs text-left border-collapse tabular-nums">
                    <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Quality attribute</th>
                        <th className="py-2.5 px-3">Goal</th>
                        <th className="py-2.5 px-3">Acceptable range</th>
                        <th className="py-2.5 px-3">Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {respRows.map((r, idx) => {
                        const rowErrors = rowErrorsMap[idx] || [];
                        const hasErr = rowErrors.length > 0;
                        const cleanName = stripDuplicateUnit(r.label, r.unit);
                        const hasSpec = r.specMin !== '' || r.specMax !== '';
                        const isEdited = r.minLimit !== r.specMin || r.maxLimit !== r.specMax;

                        return (
                          <tr key={r.name} className={hasErr ? 'bg-rose-50/40' : undefined}>
                            <td className="py-3 px-3 align-top">
                              <div className="font-semibold text-[var(--text-primary)]">
                                {cleanName}
                                {r.unit && (
                                  <span className="text-[var(--text-secondary)] font-normal">
                                    {' '}
                                    ({r.unit})
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {isEdited ? (
                                  <>
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-medium">
                                      Edited
                                    </span>
                                    <button
                                      type="button"
                                      disabled={running}
                                      onClick={() => {
                                        const next = [...respRows];
                                        next[idx] = {
                                          ...r,
                                          minLimit: r.specMin,
                                          maxLimit: r.specMax,
                                        };
                                        setRespRows(next);
                                      }}
                                      title={
                                        hasSpec
                                          ? 'Reset to CQA specification'
                                          : 'Clear edited limits'
                                      }
                                      aria-label={`Reset ${cleanName} limits`}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Reset
                                    </button>
                                  </>
                                ) : (
                                  hasSpec && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
                                      From CQA spec
                                    </span>
                                  )
                                )}
                              </div>
                              {hasErr && (
                                <div className="mt-1.5 space-y-0.5 text-[11px] font-medium text-rose-700">
                                  {rowErrors.map((msg) => (
                                    <div key={msg}>{msg}</div>
                                  ))}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3 align-top">
                              <div
                                role="group"
                                aria-label={`Goal for ${cleanName}`}
                                className="inline-flex items-center rounded-lg bg-[var(--surface-canvas)] p-0.5 border border-[var(--border)]"
                              >
                                {(
                                  [
                                    { value: 'maximize', label: 'Maximize' },
                                    { value: 'minimize', label: 'Minimize' },
                                    { value: 'target', label: 'Hit target' },
                                  ] as const
                                ).map((opt) => {
                                  const active = r.goal === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      disabled={running}
                                      onClick={() => {
                                        const next = [...respRows];
                                        next[idx] = { ...r, goal: opt.value };
                                        setRespRows(next);
                                      }}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                        active
                                          ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-2xs border border-[var(--border)]'
                                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top">
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                                    Min
                                  </span>
                                  <div
                                    className={`inline-flex items-center rounded-lg border bg-[var(--surface-card)] px-2 py-1 ${
                                      hasErr
                                        ? 'border-rose-400'
                                        : 'border-[var(--border)]'
                                    }`}
                                  >
                                    <NumericInput
                                      allowNegative={!/%|ppm/i.test(r.unit || '')}
                                      min={/%|ppm/i.test(r.unit || '') ? 0 : undefined}
                                      max={/^%$/i.test((r.unit || '').trim()) ? 100 : undefined}
                                      disabled={running}
                                      value={r.minLimit}
                                      placeholder="no limit"
                                      aria-label={`${cleanName} minimum`}
                                      onChange={(val) => {
                                        const next = [...respRows];
                                        next[idx] = { ...r, minLimit: val };
                                        setRespRows(next);
                                      }}
                                      className="w-16 bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none disabled:cursor-not-allowed"
                                    />
                                    {r.unit && (
                                      <span className="text-[10px] text-[var(--text-secondary)] pl-1 select-none">
                                        {r.unit}
                                      </span>
                                    )}
                                  </div>
                                </label>
                                <label className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                                    Max
                                  </span>
                                  <div
                                    className={`inline-flex items-center rounded-lg border bg-[var(--surface-card)] px-2 py-1 ${
                                      hasErr
                                        ? 'border-rose-400'
                                        : 'border-[var(--border)]'
                                    }`}
                                  >
                                    <NumericInput
                                      allowNegative={!/%|ppm/i.test(r.unit || '')}
                                      min={/%|ppm/i.test(r.unit || '') ? 0 : undefined}
                                      max={/^%$/i.test((r.unit || '').trim()) ? 100 : undefined}
                                      disabled={running}
                                      value={r.maxLimit}
                                      placeholder="no limit"
                                      aria-label={`${cleanName} maximum`}
                                      onChange={(val) => {
                                        const next = [...respRows];
                                        next[idx] = { ...r, maxLimit: val };
                                        setRespRows(next);
                                      }}
                                      className="w-16 bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none disabled:cursor-not-allowed"
                                    />
                                    {r.unit && (
                                      <span className="text-[10px] text-[var(--text-secondary)] pl-1 select-none">
                                        {r.unit}
                                      </span>
                                    )}
                                  </div>
                                </label>
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top">
                              {r.goal === 'target' ? (
                                <div
                                  className={`inline-flex items-center rounded-lg border bg-[var(--surface-card)] px-2 py-1 ${
                                    hasErr ? 'border-rose-400' : 'border-[var(--border)]'
                                  }`}
                                >
                                  <NumericInput
                                    allowNegative={!/%|ppm/i.test(r.unit || '')}
                                    min={/%|ppm/i.test(r.unit || '') ? 0 : undefined}
                                    max={/^%$/i.test((r.unit || '').trim()) ? 100 : undefined}
                                    disabled={running}
                                    value={r.targetValue}
                                    placeholder="Target"
                                    aria-label={`${cleanName} target`}
                                    onChange={(val) => {
                                      const next = [...respRows];
                                      next[idx] = { ...r, targetValue: val };
                                      setRespRows(next);
                                    }}
                                    className="w-16 bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none disabled:cursor-not-allowed"
                                  />
                                  {r.unit && (
                                    <span className="text-[10px] text-[var(--text-secondary)] pl-1 select-none">
                                      {r.unit}
                                    </span>
                                  )}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Section 2: Review suggestions */}
      <div ref={sec2Ref} className="card-surface p-6 space-y-5 scroll-mt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs font-bold">
                2
              </span>
              Review suggestions
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Compare recommended settings, predicted responses, and ranked candidate experiments.
            </p>
          </div>
          {result?.candidates?.length > 0 && (
            <button
              type="button"
              onClick={() => setShowComparisonTable((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              {showComparisonTable ? 'Hide comparison table' : 'Compare all in a table'}
            </button>
          )}
        </div>

        {/* Model Reliability Row */}
        {result?.model_quality && Object.keys(result.model_quality).length > 0 && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] px-4 py-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)]">
                Model reliability:
                <InfoTooltip
                  label="Model reliability"
                  text="Shows how well each response model fits your past experiments (R²) and how large its typical prediction error is (RMSE). Good means reliable predictions; Fair or Poor means more experiments are needed."
                />
              </span>
              {Object.entries(result.model_quality).map(([code, m]: [string, any]) => {
                const respMeta = responses.find((r) => r.code === code || r.name === code);
                const respLabel = respMeta
                  ? stripDuplicateUnit(respMeta.name, respMeta.unit)
                  : code;
                const unitSuffix = respMeta?.unit ? ` ${respMeta.unit}` : '';
                const r2Val = Number(m?.r2 ?? 0);
                const rmseVal = Number(m?.rmse ?? 0);
                const rel = getModelReliability(r2Val);
                const detailText = `R² ${r2Val.toFixed(2)} · RMSE ${rmseVal.toFixed(2)}${unitSuffix}`;
                const tooltipText = `${respLabel}: ${detailText}. ${rel.rule}`;
                const isActive = activeModelChip === code;
                return (
                  <button
                    key={code}
                    type="button"
                    title={tooltipText}
                    onClick={() => setActiveModelChip(isActive ? null : code)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-85 ${rel.cls}`}
                  >
                    <span>{respLabel}:</span>
                    <span>{rel.label}</span>
                  </button>
                );
              })}
            </div>
            {activeModelChip && result.model_quality[activeModelChip] && (() => {
              const m = result.model_quality[activeModelChip];
              const respMeta = responses.find(
                (r) => r.code === activeModelChip || r.name === activeModelChip
              );
              const respLabel = respMeta
                ? stripDuplicateUnit(respMeta.name, respMeta.unit)
                : activeModelChip;
              const unitSuffix = respMeta?.unit ? ` ${respMeta.unit}` : '';
              const r2Val = Number(m?.r2 ?? 0);
              const rmseVal = Number(m?.rmse ?? 0);
              const rel = getModelReliability(r2Val);
              return (
                <div className="text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-[var(--text-primary)]">{respLabel}</strong>: R²{' '}
                    {r2Val.toFixed(2)} · RMSE {rmseVal.toFixed(2)}
                    {unitSuffix}
                  </span>
                  <span>{rel.rule}</span>
                </div>
              );
            })()}
          </div>
        )}

        {/* Model & Feasibility Warnings */}
        {SHOW_WARNINGS && result && (lowQualityResponses.length > 0 || (result.warnings && result.warnings.length > 0)) && (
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

        {/* Recommended Experiment Card (Rank #1 when CMOBO results exist, else currentIter) */}
        {(result?.candidates?.[0] || currentIter) && (() => {
          const topCand = result?.candidates?.[0] ?? null;
          const cardRoundNum = result?.round_id ?? currentIter?.iteration ?? 1;
          const prevCand = currentIter?.previousCandidate ?? null;
          const recFactors: Record<string, number> =
            topCand?.factors ?? currentIter?.newCandidate?.factors ?? {};
          const recResponses: Record<string, number> =
            topCand?.predicted_means ?? currentIter?.newCandidate?.responses ?? {};
          const recStds: Record<string, number> | undefined =
            topCand?.predicted_stds ?? currentIter?.newCandidate?.stds;
          const feasProb =
            topCand?.feasibility_probability != null
              ? Number(topCand.feasibility_probability)
              : null;
          const hasPerturbedRob =
            topCand?.robustness?.perturbed_joint_pass_probability != null;
          const robProb = topCand
            ? topCand.robustness?.perturbed_joint_pass_probability ??
              topCand.robustness?.joint_pass_probability ??
              topCand.robustness_score
            : null;
          const isTopSelected = selectedCandIdx === 0;

          return (
            <div className="space-y-4">
              <div className="rounded-xl border-2 border-[var(--color-primary-border)] bg-[var(--surface-canvas)] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-1">
                        Suggested experiment #1
                        <InfoTooltip
                          label="Suggested experiment"
                          text="A candidate set of process settings proposed by the optimizer as most likely to improve your goals while meeting your limits."
                        />
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--surface-card)] border border-[var(--border)] text-[var(--text-secondary)]">
                        Round {cardRoundNum} · {topCand ? 'CMOBO' : currentIter?.engine}
                      </span>
                      {currentIter && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            currentIter.status === 'Accepted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]'
                          }`}
                        >
                          {currentIter.status}
                        </span>
                      )}
                      {topCand?.is_pareto && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                        >
                          Best trade-off
                          <InfoTooltip
                            label="Best trade-off"
                            text="No other suggestion in this round is better on every goal at the same time. Choosing between them is a trade-off between your goals."
                          />
                        </span>
                      )}
                      {currentIter?.desirability != null && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--surface-card)] border border-[var(--border)] text-[var(--text-secondary)]">
                          Desirability: {currentIter.desirability.toFixed(2)}
                        </span>
                      )}
                    </div>
                    {currentIter?.modelNote && (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {currentIter.modelNote}
                      </p>
                    )}
                  </div>

                  {topCand && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCandIdx(0);
                          toast.success('Selected Suggested experiment #1 for lab entry');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          isTopSelected
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                            : 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        {isTopSelected ? 'Selected for lab' : 'Select this experiment'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWhyThisOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" />
                        Why this one?
                      </button>
                    </div>
                  )}
                </div>

                {/* Reliability Chips */}
                {(feasProb != null || robProb != null) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {feasProb != null && (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] font-semibold"
                      >
                        Chance all specs are met: {(feasProb * 100).toFixed(1)}%
                        <InfoTooltip
                          label="Chance all specs are met"
                          text="Estimated probability from the model that all acceptable range limits you set in Section 1 are met at these settings."
                        />
                      </span>
                    )}
                    {robProb != null && (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold"
                      >
                        {hasPerturbedRob
                          ? `Stays in spec if settings drift slightly: ${(Number(robProb) * 100).toFixed(1)}%`
                          : `Simulated spec pass rate (MC): ${(Number(robProb) * 100).toFixed(1)}%`}
                        <InfoTooltip
                          label="Spec pass rate"
                          text={
                            hasPerturbedRob
                              ? 'Percentage of simulated runs that stay within all spec limits when settings drift slightly within tolerances.'
                              : 'Percentage of simulated model predictions at these exact settings that stay within all spec limits.'
                          }
                        />
                      </span>
                    )}
                  </div>
                )}

                {/* Settings & Predicted Results */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs tabular-nums">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-1.5">
                    <div className="font-semibold text-[var(--text-secondary)] mb-1">
                      Settings to run in the lab
                    </div>
                    {factors.map((f) => {
                      const curVal = Number(recFactors[f.code] ?? 0);
                      const prevVal = prevCand ? Number(prevCand.factors[f.code] ?? 0) : null;
                      const delta = prevVal != null ? curVal - prevVal : null;
                      return (
                        <div key={f.code} className="flex items-center justify-between gap-2">
                          <span className="text-[var(--text-secondary)]">{f.name}</span>
                          <span className="font-mono font-semibold text-[var(--color-primary)]">
                            {formatVal(curVal, f.unit)}
                            {f.unit ? ` ${f.unit}` : ''}
                            {delta != null && (
                              <span className="ml-1.5 text-[10px] text-[var(--text-secondary)]">
                                (Δ {delta >= 0 ? '+' : ''}
                                {formatVal(delta, f.unit)})
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-1.5">
                    <div className="font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1">
                      <span>Predicted results (± uncertainty)</span>
                      <InfoTooltip
                        label="± uncertainty"
                        text="How sure the model is about this prediction, based on how many nearby experiments have been run. Smaller means more certain."
                      />
                    </div>
                    {responses.map((r) => {
                      const curVal = Number(recResponses[r.code] ?? 0);
                      const stdVal = recStds?.[r.code];
                      const respRow = respRows.find((rr) => rr.name === r.code);
                      const specChip = getSpecStatus(curVal, stdVal, respRow);
                      const cleanName = stripDuplicateUnit(r.name, r.unit);
                      const matchedAnalysis = analyses.find((a) => a.response_code === r.code);
                      const rmse = matchedAnalysis?.results?.quality?.rmse;

                      return (
                        <div
                          key={r.code}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-[var(--text-secondary)] truncate">{cleanName}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[var(--text-primary)]">
                              {formatVal(curVal, r.unit)}
                              {stdVal != null
                                ? ` ± ${formatSd(Number(stdVal), r.unit)}`
                                : rmse != null
                                  ? ` (RMSE ${formatSd(Number(rmse), r.unit)})`
                                  : ''}
                              {r.unit ? ` ${r.unit}` : ''}
                            </span>
                            {specChip && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold ${specChip.cls}`}
                              >
                                {specChip.label}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Why this one? Explanation Panel */}
                {whyThisOpen && topCand && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-2 text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Why Suggested experiment #1?
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Ranked #1 by feasibility probability (
                      <strong>{((feasProb ?? 1) * 100).toFixed(1)}%</strong> chance all limits are
                      met) and expected improvement across all goals
                      {topCand.is_pareto
                        ? ' — and sits on the Best trade-off front (no other suggestion beats it on every goal at once).'
                        : '.'}
                    </p>
                    <div className="flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]">
                      {responses.map((r) => {
                        const row = respRows.find((rr) => rr.name === r.code);
                        const val = Number(recResponses[r.code] ?? 0);
                        const cleanName = stripDuplicateUnit(r.name, r.unit);
                        const limitText =
                          row?.minLimit && row?.maxLimit
                            ? `limit ${row.minLimit}–${row.maxLimit}`
                            : row?.minLimit
                            ? `min ${row.minLimit}`
                            : row?.maxLimit
                            ? `max ${row.maxLimit}`
                            : 'no limit set';
                        return (
                          <span
                            key={r.code}
                            className="px-2 py-0.5 rounded bg-[var(--surface-canvas)] border border-[var(--border)]"
                          >
                            {cleanName}: {val.toFixed(2)}
                            {r.unit ? ` ${r.unit}` : ''} ({limitText})
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Satisfied / Not Satisfied Decision Row under the recommended card */}
              {currentIter && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setConfirmAcceptOpen(true)}
                        disabled={currentIter.status === 'Accepted'}
                        className="btn-press w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {currentIter.status === 'Accepted'
                          ? 'Settings Accepted'
                          : 'Satisfied with Settings'}
                      </button>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Accept these settings and continue to Control &amp; Report.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setFeedbackOpen((prev) => !prev)}
                        className="btn-press w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Not Satisfied — Generate New Settings
                      </button>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Use the lab results so far to get a better set of suggestions.
                      </p>
                    </div>
                  </div>

                  {confirmAcceptOpen && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Confirm accepting settings"
                      className="rounded-xl border border-emerald-300 bg-emerald-50/90 p-4 space-y-2.5 text-xs"
                    >
                      <div className="font-semibold text-emerald-950">
                        Accept Round {cardRoundNum} settings?
                      </div>
                      <p className="text-emerald-900 leading-relaxed">
                        Accepting these settings marks Round {cardRoundNum} as{' '}
                        <strong>Accepted</strong> and opens the Final Approval &amp; Control
                        Strategy card so you can sign off and include them in Control &amp; Report.
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmAcceptOpen(false)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-canvas)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIterations((prev) =>
                              prev.map((it, idx) =>
                                idx === prev.length - 1 ? { ...it, status: 'Accepted' } : it
                              )
                            );
                            setConfirmAcceptOpen(false);
                            toast.success('Settings accepted for Control & Report');
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          Confirm &amp; Accept
                        </button>
                      </div>
                    </div>
                  )}

                  {feedbackOpen && (
                    <div className="rounded-xl border border-[var(--color-primary-border)] bg-[var(--surface-card)] p-4 space-y-3 text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">
                        Chemist Feedback (Optional Adjustments — Change Only What Needs Improvement)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Which CQA needs improvement?
                          </label>
                          <select
                            value={targetCqa}
                            onChange={(e) => setTargetCqa(e.target.value)}
                            className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs"
                          >
                            {responses.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            What is unsatisfactory?
                          </label>
                          <input
                            type="text"
                            value={unsatisfactoryReason}
                            onChange={(e) => setUnsatisfactoryReason(e.target.value)}
                            placeholder="e.g., Impurity still high, narrow margin..."
                            className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Objective / Constraint Changes (Optional)
                          </label>
                          <input
                            type="text"
                            value={objectiveChangesNote}
                            onChange={(e) => setObjectiveChangesNote(e.target.value)}
                            placeholder="e.g., Higher weight on Y2, tighter temp..."
                            className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Adjust any goals or limits in Section 1 if needed, then click{' '}
                        <strong>Generate New Settings (CMOBO)</strong>.
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setFeedbackOpen(false)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-canvas)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleRunCmobo}
                          disabled={running}
                          className="btn-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {running ? 'Generating...' : 'Generate New Settings (CMOBO)'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {currentIter?.status === 'Accepted' && (() => {
                const mappedIterations: OptimizationIteration[] = iterations.map((it) => ({
                  iteration: it.iteration,
                  engine: it.engine,
                  timestamp: it.timestamp,
                  status: it.status,
                  modelUpdated: it.modelUpdated,
                  modelNote: it.modelNote,
                  modelVersion: it.modelVersion,
                  feedbackTarget: it.feedbackTarget,
                  feedbackReason: it.feedbackReason,
                  desirability: it.desirability ?? undefined,
                  actualSettings: it.newCandidate.factors,
                  codedSettings: {},
                  predictedResponses: it.newCandidate.responses,
                  predictedStds: it.newCandidate.stds,
                }));
                const latestMapped = mappedIterations[mappedIterations.length - 1] || null;
                return (
                  <FinalApprovalReportCard
                    studyId={studyId}
                    factors={factors}
                    responses={responses}
                    latestIteration={latestMapped}
                    iterations={mappedIterations}
                    readiness={readiness}
                    confirmationsCount={confirmationsCount}
                    modelVersion={modelVersion}
                    finalApproval={finalApproval}
                    requireApprovalForPdf={true}
                    onApproveFinal={(rec) => setFinalApproval(rec)}
                  />
                );
              })()}
            </div>
          );
        })()}

        {/* Other Suggestions (Ranks #2+) */}
        {result?.candidates && result.candidates.length > 1 && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)]">
            <button
              type="button"
              onClick={() => setOtherSuggestionsOpen((prev) => !prev)}
              aria-expanded={otherSuggestionsOpen}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer rounded-xl"
            >
              <span>Other suggestions ({result.candidates.length - 1})</span>
              {otherSuggestionsOpen ? (
                <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
              )}
            </button>
            {otherSuggestionsOpen && (
              <div className="p-4 pt-2 border-t border-[var(--border)] grid grid-cols-1 lg:grid-cols-2 gap-3">
                {result.candidates.slice(1).map((c: any, sliceIdx: number) => {
                  const candIdx = sliceIdx + 1;
                  const isSel = selectedCandIdx === candIdx;
                  const hasPerturbed =
                    c.robustness?.perturbed_joint_pass_probability != null;
                  const rob =
                    c.robustness?.perturbed_joint_pass_probability ??
                    c.robustness?.joint_pass_probability ??
                    c.robustness_score;
                  return (
                    <div
                      key={c.rank}
                      className={`rounded-lg border p-3.5 space-y-2.5 text-xs tabular-nums ${
                        isSel
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface-card)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[var(--text-primary)]">
                            Suggestion #{c.rank}
                          </span>
                          {c.is_pareto && (
                            <span
                              title="No other suggestion is better on every goal at the same time."
                              className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold"
                            >
                              Best trade-off
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedCandIdx(candIdx)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                            isSel
                              ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                              : 'bg-[var(--surface-canvas)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {isSel ? 'Selected' : 'Select'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-medium">
                          Chance all specs are met: {(Number(c.feasibility_probability) * 100).toFixed(1)}%
                        </span>
                        {rob != null && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-medium">
                            {hasPerturbed ? 'Stays in spec if settings drift slightly' : 'Simulated spec pass rate (MC)'}: {(Number(rob) * 100).toFixed(1)}%
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--text-secondary)]">Settings</div>
                          {factors.map((f) => (
                            <div key={f.code} className="flex justify-between gap-2">
                              <span className="text-[var(--text-secondary)] truncate">{f.name}</span>
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {Number(c.factors?.[f.code] ?? 0).toFixed(2)}
                                {f.unit ? ` ${f.unit}` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--text-secondary)]">Predicted</div>
                          {responses.map((r) => {
                            const m = Number(c.predicted_means?.[r.code] ?? 0);
                            const s = Number(c.predicted_stds?.[r.code] ?? 0);
                            const row = respRows.find((rr) => rr.name === r.code);
                            const chip = getSpecStatus(m, s, row);
                            return (
                              <div key={r.code} className="flex items-center justify-between gap-1">
                                <span className="text-[var(--text-secondary)] truncate">
                                  {stripDuplicateUnit(r.name, r.unit)}
                                </span>
                                <span className="font-mono text-[var(--text-primary)] whitespace-nowrap">
                                  {formatVal(m, r.unit)} ± {formatSd(s, r.unit)}
                                  {r.unit ? ` ${r.unit}` : ''}
                                  {chip && (
                                    <span
                                      className={`ml-1 px-1 py-0.2 rounded border text-[9px] font-semibold ${chip.cls}`}
                                    >
                                      {chip.label}
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Full Comparison Table Behind Toggle */}
        {showComparisonTable && result?.candidates?.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="sticky left-0 z-10 bg-[var(--surface-canvas)] py-2.5 px-3 border-r border-[var(--border)]">
                    Rank
                  </th>
                  {factors.map((f) => (
                    <th key={f.code} className="py-2.5 px-3 whitespace-nowrap">
                      {f.name}
                      {f.unit ? ` (${f.unit})` : ''}
                    </th>
                  ))}
                  {responses.map((r) => (
                    <th key={r.code} className="py-2.5 px-3 whitespace-nowrap">
                      {stripDuplicateUnit(r.name, r.unit)}
                      {r.unit ? ` (${r.unit})` : ''}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 whitespace-nowrap">Chance all specs are met</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">MC pass rate</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(result.candidates || []).map((c: any, idx: number) => {
                  const robProb =
                    c.robustness?.perturbed_joint_pass_probability ??
                    c.robustness?.joint_pass_probability ??
                    c.robustness_score;
                  const isSel = selectedCandIdx === idx;
                  const rowBg = isSel
                    ? 'bg-[var(--color-primary-soft)]'
                    : 'bg-[var(--surface-card)]';
                  return (
                    <tr key={c.rank} className={rowBg}>
                      <td
                        className={`sticky left-0 z-10 py-2.5 px-3 font-bold text-[var(--text-primary)] border-r border-[var(--border)] ${rowBg}`}
                      >
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span>#{c.rank}</span>
                          {c.is_pareto && (
                            <span
                              title="No other suggestion is better on every goal at the same time."
                              className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold"
                            >
                              Best trade-off
                            </span>
                          )}
                        </div>
                      </td>
                      {factors.map((f) => (
                        <td
                          key={f.code}
                          className="py-2.5 px-3 font-mono text-[var(--text-secondary)] whitespace-nowrap"
                        >
                          {Number(c.factors?.[f.code] ?? 0).toFixed(2)}
                        </td>
                      ))}
                      {responses.map((r) => (
                        <td
                          key={r.code}
                          className="py-2.5 px-3 font-mono text-[var(--text-secondary)] whitespace-nowrap"
                        >
                          {Number(c.predicted_means?.[r.code] ?? 0).toFixed(2)} ±{' '}
                          {formatSd(Number(c.predicted_stds?.[r.code] ?? 0))}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 font-semibold text-[var(--color-primary)] whitespace-nowrap">
                        {(Number(c.feasibility_probability) * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-emerald-700 whitespace-nowrap">
                        {robProb != null ? `${(Number(robProb) * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedCandIdx(idx)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                            isSel
                              ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)]'
                              : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
                          }`}
                        >
                          {isSel ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!result && !currentIter && (
          <p className="text-xs text-[var(--text-secondary)]">
            No CMOBO candidates proposed yet. Set your goals in Section 1 and click{' '}
            <strong>Suggest next experiments</strong>.
          </p>
        )}
      </div>

      {/* Section 3: Enter lab results */}
      {(() => {
        const cand = result?.candidates?.[selectedCandIdx] ?? null;
        const expRank = cand?.rank ?? 1;

        const obsValidation = respRows.map((r) => {
          const raw = feedbackResponses[r.name] ?? '';
          const trimmed = raw.trim();
          let errorMsg = '';
          let warnMsg = '';
          let obsNum: number | null = null;

          if (trimmed !== '') {
            if (!isStrictNumberString(trimmed)) {
              errorMsg = 'Numbers only.';
            } else {
              obsNum = Number(trimmed);
              if (/%|ppm/i.test(r.unit) && obsNum < 0) {
                errorMsg = 'Cannot be negative for % or ppm.';
              } else if (cand && SHOW_WARNINGS) {
                const predMean = Number(cand.predicted_means?.[r.name] ?? 0);
                const predSd = Number(cand.predicted_stds?.[r.name] ?? 0);
                const threshold = Math.max(predSd * 3, Math.abs(predMean) * 0.25, 1e-6);
                const diff = obsNum - predMean;
                if (Math.abs(diff) > threshold) {
                  warnMsg =
                    diff > 0
                      ? 'This is much higher than predicted. Please double-check the measurement.'
                      : 'This is much lower than predicted. Please double-check the measurement.';
                }
              }
            }
          }
          return { raw, obsNum, errorMsg, warnMsg };
        });

        const hasActualFactorError = factors.some((f) => {
          const rawF = actualFactors[f.code];
          return rawF !== undefined && rawF.trim() !== '' && !isStrictNumberString(rawF);
        });

        const allResponsesFilled =
          respRows.length > 0 &&
          obsValidation.every((v) => v.raw.trim() !== '' && v.errorMsg === '');
        const isFormValid =
          Boolean(cand) &&
          feedbackBatch.trim() !== '' &&
          allResponsesFilled &&
          !hasActualFactorError;

        return (
          <div ref={sec3Ref} className="card-surface p-6 space-y-5 scroll-mt-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs font-bold">
                  3
                </span>
                {cand
                  ? `Enter results for suggested experiment #${expRank}`
                  : 'Enter lab results'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Run this experiment in the lab, then enter what you measured. The platform will learn from it and suggest better experiments.
              </p>
            </div>

            {lastSavedSummary && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-emerald-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      Saved results for Suggested experiment #{lastSavedSummary.experimentRank} · Batch{' '}
                      <span className="font-mono">{lastSavedSummary.batchId}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      sec2Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    View new suggestions in Section 2 →
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] tabular-nums">
                  {lastSavedSummary.comparisons.map((c) => (
                    <span
                      key={c.name}
                      className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-950"
                    >
                      <strong>{c.name}</strong>: {c.observed.toFixed(2)}
                      {c.unit ? ` ${c.unit}` : ''} (pred {c.predicted.toFixed(2)}, Δ{' '}
                      {c.delta >= 0 ? '+' : ''}
                      {c.delta.toFixed(2)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {!cand ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <p className="text-[var(--text-secondary)]">
                  No experiment selected yet. Suggest experiments in Section 1 and choose one in Section 2 to enter its lab results.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    sec2Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Go to Section 2
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                {/* Planned Settings Chips */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Planned settings
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] tabular-nums">
                    {factors.map((f) => {
                      const val = Number(cand.factors?.[f.code] ?? 0);
                      return (
                        <span
                          key={f.code}
                          className="px-2.5 py-1 rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] font-medium"
                        >
                          {f.name}{' '}
                          <strong className="font-mono">
                            {val.toFixed(2)}
                            {f.unit ? ` ${f.unit}` : ''}
                          </strong>
                        </span>
                      );
                    })}
                  </div>

                  {/* Optional Collapsed Actual Settings Used */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)]">
                    <button
                      type="button"
                      onClick={() => setActualSettingsOpen((prev) => !prev)}
                      aria-expanded={actualSettingsOpen}
                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>Actual settings used (optional — record deviations)</span>
                      {actualSettingsOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    {actualSettingsOpen && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        {factors.map((f) => {
                          const rawF = actualFactors[f.code] ?? '';
                          const badF = rawF.trim() !== '' && !isStrictNumberString(rawF);
                          return (
                            <label key={f.code} className="space-y-1">
                              <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                                {f.name}
                              </span>
                              <div
                                className={`flex items-center rounded-lg border bg-[var(--surface-card)] px-2.5 py-1.5 ${
                                  badF ? 'border-rose-400' : 'border-[var(--border)]'
                                }`}
                              >
                                <NumericInput
                                  allowNegative
                                  disabled={submittingFeedback}
                                  value={rawF}
                                  onChange={(val) =>
                                    setActualFactors((prev) => ({
                                      ...prev,
                                      [f.code]: val,
                                    }))
                                  }
                                  className="w-full bg-transparent text-xs font-mono focus:outline-none"
                                />
                                {f.unit && (
                                  <span className="text-[10px] text-[var(--text-secondary)] pl-1">
                                    {f.unit}
                                  </span>
                                )}
                              </div>
                              {badF && (
                                <span className="block text-[10px] text-rose-700">
                                  Numbers only.
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Results Table */}
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-xs text-left border-collapse tabular-nums">
                    <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Quality attribute</th>
                        <th className="py-2.5 px-3">Predicted (mean ± uncertainty)</th>
                        <th className="py-2.5 px-3">Observed</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {respRows.map((r, idx) => {
                        const valState = obsValidation[idx];
                        const cleanName = stripDuplicateUnit(r.label, r.unit);
                        const predMean = Number(cand.predicted_means?.[r.name] ?? 0);
                        const predSd = Number(cand.predicted_stds?.[r.name] ?? 0);
                        const liveSpecChip =
                          valState.obsNum !== null && !valState.errorMsg
                            ? getSpecStatus(valState.obsNum, undefined, r)
                            : null;
                        const delta =
                          valState.obsNum !== null && !valState.errorMsg
                            ? valState.obsNum - predMean
                            : null;

                        return (
                          <tr key={r.name}>
                            <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)] align-top">
                              {cleanName}
                              {r.unit && (
                                <span className="text-[var(--text-secondary)] font-normal">
                                  {' '}
                                  ({r.unit})
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)] align-top whitespace-nowrap">
                              {predMean.toFixed(2)} ± {formatSd(predSd)}
                              {r.unit ? ` ${r.unit}` : ''}
                            </td>
                            <td className="py-2.5 px-3 align-top">
                              <div
                                className={`inline-flex items-center rounded-lg border bg-[var(--surface-card)] px-2.5 py-1.5 ${
                                  valState.errorMsg
                                    ? 'border-rose-400'
                                    : valState.warnMsg
                                    ? 'border-amber-400'
                                    : 'border-[var(--border)]'
                                }`}
                              >
                                <NumericInput
                                  allowNegative={!/%|ppm/i.test(r.unit || '')}
                                  min={/%|ppm/i.test(r.unit || '') ? 0 : undefined}
                                  max={/^%$/i.test((r.unit || '').trim()) ? 100 : undefined}
                                  required
                                  disabled={submittingFeedback}
                                  aria-label={`Observed ${cleanName}`}
                                  value={valState.raw}
                                  placeholder="Enter value"
                                  onChange={(val) =>
                                    setFeedbackResponses((prev) => ({
                                      ...prev,
                                      [r.name]: val,
                                    }))
                                  }
                                  className="w-24 bg-transparent text-xs font-mono focus:outline-none"
                                />
                                {r.unit && (
                                  <span className="text-[10px] text-[var(--text-secondary)] pl-1 select-none">
                                    {r.unit}
                                  </span>
                                )}
                              </div>
                              {valState.errorMsg && (
                                <div className="mt-1 text-[11px] font-medium text-rose-700">
                                  {valState.errorMsg}
                                </div>
                              )}
                              {!valState.errorMsg && valState.warnMsg && (
                                <div className="mt-1 text-[11px] font-medium text-amber-800 max-w-[260px]">
                                  {valState.warnMsg}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 align-top">
                              <div className="flex flex-col items-start gap-1">
                                {liveSpecChip && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${liveSpecChip.cls}`}
                                  >
                                    {liveSpecChip.label}
                                  </span>
                                )}
                                {delta !== null && (
                                  <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                                    Δ vs predicted: {delta >= 0 ? '+' : ''}
                                    {delta.toFixed(2)}
                                    {r.unit ? ` ${r.unit}` : ''}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      Batch ID <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={submittingFeedback}
                      value={feedbackBatch}
                      onChange={(e) => setFeedbackBatch(e.target.value)}
                      placeholder="e.g. PROP-CMOBO-01"
                      className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs"
                    />
                    <span className="block mt-1 text-[10px] text-[var(--text-secondary)]">
                      Required · Use your lab notebook or batch code.
                    </span>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      Operator
                    </label>
                    <input
                      type="text"
                      disabled={submittingFeedback}
                      value={feedbackOperator}
                      onChange={(e) => setFeedbackOperator(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Lab observations (optional)
                  </label>
                  <textarea
                    rows={2}
                    disabled={submittingFeedback}
                    value={feedbackNotes}
                    onChange={(e) => setFeedbackNotes(e.target.value)}
                    placeholder="Appearance, work-up notes, deviations"
                    className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs resize-y"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingFeedback || !isFormValid}
                  className="btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submittingFeedback ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {submittingFeedback
                    ? 'Saving results and suggesting next round...'
                    : 'Save results and suggest next round'}
                </button>
              </form>
            )}
          </div>
        );
      })()}

      {/* Section 4: Review progress */}
      <div ref={sec4Ref} className="card-surface p-6 space-y-5 scroll-mt-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs font-bold">
              4
            </span>
            Review progress
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Track the Pareto trade-off, optimization log, and saved rounds.
          </p>
        </div>

        {result && (() => {
          const rx = respRows.find((r) => r.name === paretoX);
          const ry = respRows.find((r) => r.name === paretoY);
          const rxHint = rx?.goal === 'minimize' ? '← better' : 'better →';
          const ryHint = ry?.goal === 'minimize' ? '← better' : 'better →';
          const rxTitle = rx
            ? `${stripDuplicateUnit(rx.label, rx.unit)}${rx.unit ? ` (${rx.unit})` : ''} · ${rxHint}`
            : paretoX;
          const ryTitle = ry
            ? `${stripDuplicateUnit(ry.label, ry.unit)}${ry.unit ? ` (${ry.unit})` : ''} · ${ryHint}`
            : paretoY;

          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    Trade-off chart
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Each point is an experiment. Points toward the green corner are better on both selected goals.
                  </p>
                </div>
                {respRows.length >= 2 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        X ({rxHint})
                      </span>
                      <select
                        aria-label="Trade-off chart X axis"
                        value={paretoX}
                        onChange={(e) => setParetoX(e.target.value)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1 text-xs max-w-[200px]"
                      >
                        {respRows.map((r) => (
                          <option key={r.name} value={r.name}>
                            {stripDuplicateUnit(r.label, r.unit)}
                            {r.unit ? ` (${r.unit})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Y ({ryHint})
                      </span>
                      <select
                        aria-label="Trade-off chart Y axis"
                        value={paretoY}
                        onChange={(e) => setParetoY(e.target.value)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1 text-xs max-w-[200px]"
                      >
                        {respRows.map((r) => (
                          <option key={r.name} value={r.name}>
                            {stripDuplicateUnit(r.label, r.unit)}
                            {r.unit ? ` (${r.unit})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
              <div className="w-full min-h-[360px]">
                <PlotlyChart
                  data={paretoChartConfig.traces}
                  onPointClick={(pt) => {
                    if (typeof pt.customdata === 'number') {
                      setSelectedCandIdx(pt.customdata);
                      const cand = result?.candidates?.[pt.customdata];
                      if (cand) {
                        toast.success(`Selected Suggested experiment #${cand.rank} in Section 2`);
                      }
                    }
                  }}
                  layout={{
                    height: 360,
                    margin: { l: 64, r: 24, t: 48, b: 52 },
                    hovermode: 'closest',
                    xaxis: {
                      title: rxTitle,
                      range: paretoChartConfig.xRange,
                    },
                    yaxis: {
                      title: ryTitle,
                      range: paretoChartConfig.yRange,
                    },
                    shapes: paretoChartConfig.shapes,
                    annotations: paretoChartConfig.annotations,
                    legend: { orientation: 'h', x: 0, y: 1.12 },
                    autosize: true,
                  }}
                />
              </div>
            </div>
          );
        })()}

        <div className="rounded-xl border border-[var(--border)] overflow-hidden">
          <div className="bg-[var(--surface-canvas)] px-3.5 py-2 border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-2">
            <GitCompare className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            Optimization log ({iterations.length})
          </div>
          {iterations.length === 0 ? (
            <p className="px-3.5 py-4 text-xs text-[var(--text-secondary)]">
              Rounds appear here after you run the optimization.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] text-xs">
              {iterations.map((it) => {
                const primaryResp = responses[0];
                const primaryRawVal =
                  primaryResp != null
                    ? it.newCandidate?.responses?.[primaryResp.code]
                    : undefined;
                const primaryValText =
                  primaryResp && primaryRawVal != null && Number.isFinite(Number(primaryRawVal))
                    ? `${Number(primaryRawVal).toFixed(2)}${
                        primaryResp.unit ? ` ${primaryResp.unit}` : ''
                      }`
                    : null;
                const primaryName = primaryResp
                  ? stripDuplicateUnit(primaryResp.name, primaryResp.unit)
                  : null;
                const formattedDate = new Date(it.timestamp).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                });
                const r2Text = it.r2Range
                  ? it.r2Range.min.toFixed(2) === it.r2Range.max.toFixed(2)
                    ? ` (R² ${it.r2Range.min.toFixed(2)})`
                    : ` (R² ${it.r2Range.min.toFixed(2)} to ${it.r2Range.max.toFixed(2)})`
                  : '';

                return (
                  <div key={`${it.iteration}-${it.timestamp}`} className="px-3.5 py-3 space-y-1.5">
                    <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                      Round {it.iteration} · {formattedDate}
                      {it.suggestionsCount != null && (
                        <>
                          {' · '}
                          {it.suggestionsCount}{' '}
                          {it.suggestionsCount === 1 ? 'suggestion' : 'suggestions'}
                        </>
                      )}
                      {primaryName && primaryValText && (
                        <>
                          {' · '}best predicted {primaryName} {primaryValText}
                        </>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {it.engine === 'CMOBO'
                        ? `Model: Gaussian process per response${r2Text}`
                        : 'Model: Fitted DoE response surface (Derringer–Suich)'}
                      {it.feedbackReason && (() => {
                        const fbResp = responses.find((r) => r.code === it.feedbackTarget);
                        const fbLabel = fbResp
                          ? stripDuplicateUnit(fbResp.name, fbResp.unit)
                          : it.feedbackTarget;
                        return (
                          <span>
                            {' · '}Feedback{fbLabel ? ` (${fbLabel})` : ''}: {it.feedbackReason}
                          </span>
                        );
                      })()}
                      {it.objectiveChanges && (
                        <span className="text-[var(--color-primary)]">
                          {' '}
                          [{it.objectiveChanges}]
                        </span>
                      )}
                    </div>
                    <details className="text-[11px] text-[var(--text-secondary)]">
                      <summary className="cursor-pointer select-none hover:text-[var(--text-primary)] w-fit">
                        Technical details
                      </summary>
                      <div className="mt-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] px-2.5 py-1.5 font-mono text-[10px] break-all space-y-0.5">
                        <div>Engine: {it.engine} · Status: {it.status}</div>
                        <div>Model signature: {it.modelVersion}</div>
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Round History & Progress by Round */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--color-primary)]" />
              Round history ({history.length})
            </h4>
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              {showHistory ? 'Hide' : 'Show'}
            </button>
          </div>

          {showHistory && (
            loadingHistory ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Loading saved rounds...
              </p>
            ) : history.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No optimization rounds saved yet for this experiment.
              </p>
            ) : (
              <div className="space-y-4">
                {/* Small Progress by round line chart */}
                {progressChartConfig.traces.length > 0 && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            Progress by round
                          </div>
                          <button
                            type="button"
                            onClick={() => setProgressGuideOpen(true)}
                            aria-label="Open Progress by round guide"
                            className="no-print inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors cursor-pointer"
                          >
                            <Info className="w-3 h-3" />
                            Guide
                          </button>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Best observed (or predicted) value per round against your goal or spec limits.
                        </div>
                      </div>
                      {respRows.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Progress chart quality attribute"
                            value={progressRespCode || respRows[0]?.name || ''}
                            onChange={(e) => setProgressRespCode(e.target.value)}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1 text-xs max-w-[220px]"
                          >
                            {respRows.map((r) => (
                              <option key={r.name} value={r.name}>
                                {stripDuplicateUnit(r.label, r.unit)}
                                {r.unit ? ` (${r.unit})` : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setProgressGuideOpen(true)}
                            aria-label="Explain response selector and Progress by round chart"
                            title="Open Progress by round guide"
                            className="no-print inline-flex items-center justify-center rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--color-primary)] transition-colors cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <ProgressChartGuideModal
                      open={progressGuideOpen}
                      onClose={() => setProgressGuideOpen(false)}
                      responseLabel={progressChartConfig.cleanName}
                      responseUnit={progressChartConfig.unit}
                      goalDirection={progressChartConfig.goalDirection}
                      hasGoalOrSpecLines={progressChartConfig.shapes.length > 0}
                      roundPoints={progressChartConfig.roundPoints}
                    />
                    <div className="w-full">
                      <PlotlyChart
                        data={progressChartConfig.traces}
                        layout={{
                          height: 220,
                          margin: { l: 56, r: 16, t: 16, b: 36 },
                          hovermode: 'closest',
                          yaxis: { title: progressChartConfig.yTitle },
                          shapes: progressChartConfig.shapes,
                          showlegend: false,
                          autosize: true,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Timeline Cards (latest 3 by default) */}
                {(() => {
                  const sortedNewest = [...history].sort(
                    (a, b) => Number(b.round_id) - Number(a.round_id)
                  );
                  const visibleRounds = showAllRounds
                    ? sortedNewest
                    : sortedNewest.slice(0, 3);
                  const primaryResp = respRows[0];

                  return (
                    <div className="space-y-2.5">
                      {visibleRounds.map((round) => {
                        const candCount = round.candidates?.length || 0;
                        const isCurrentShown =
                          result != null &&
                          Number(result.round_id) === Number(round.round_id);
                        const formattedDate = new Date(round.created_at).toLocaleString(
                          undefined,
                          { dateStyle: 'medium', timeStyle: 'short' }
                        );

                        let bestPredText: string | null = null;
                        if (primaryResp && candCount > 0) {
                          const predVals = (round.candidates as Array<any>)
                            .map((c) => Number(c?.predicted_means?.[primaryResp.name]))
                            .filter((v) => Number.isFinite(v));
                          if (predVals.length > 0) {
                            const bestVal =
                              primaryResp.goal === 'minimize'
                                ? Math.min(...predVals)
                                : Math.max(...predVals);
                            const pName = stripDuplicateUnit(
                              primaryResp.label,
                              primaryResp.unit
                            );
                            bestPredText = `Best predicted ${pName} ${bestVal.toFixed(2)}${
                              primaryResp.unit ? ` ${primaryResp.unit}` : ''
                            }`;
                          }
                        }

                        const obsCount = Array.isArray(round.observed_pareto_front)
                          ? round.observed_pareto_front.length
                          : 0;

                        return (
                          <div
                            key={round.round_id}
                            className={`rounded-xl border px-4 py-3 text-xs space-y-2 transition-colors ${
                              isCurrentShown
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                                : 'border-[var(--border)] bg-[var(--surface-canvas)]'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                                  Round {round.round_id} · {formattedDate} · {candCount} suggested{' '}
                                  {candCount === 1 ? 'experiment' : 'experiments'}
                                </div>
                                {(bestPredText || obsCount > 0) && (
                                  <div className="text-[11px] text-[var(--text-secondary)]">
                                    {bestPredText}
                                    {bestPredText && obsCount > 0 ? ' · ' : ''}
                                    {obsCount > 0 &&
                                      `${obsCount} observed Pareto ${
                                        obsCount === 1 ? 'point' : 'points'
                                      }`}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setResult(round);
                                  setSelectedCandIdx(0);
                                }}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                  isCurrentShown
                                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                                    : 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--surface-subtle)]'
                                }`}
                              >
                                {isCurrentShown ? 'Viewing' : 'View round'}
                              </button>
                            </div>

                            <details className="text-[11px] text-[var(--text-secondary)]">
                              <summary className="cursor-pointer select-none hover:text-[var(--text-primary)] w-fit">
                                Technical details
                              </summary>
                              <div className="mt-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-[10px]">
                                Seed: {round.seed ?? 'random'}
                              </div>
                            </details>
                          </div>
                        );
                      })}

                      {history.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllRounds((prev) => !prev)}
                          className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                        >
                          {showAllRounds
                            ? 'Show latest 3 rounds'
                            : `Show all rounds (${history.length})`}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )
          )}
        </div>
      </div>

      {/* Bottom Technical Details Accordion for Advanced Users */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)]">
        <button
          type="button"
          onClick={() => setTechDetailsOpen((prev) => !prev)}
          aria-expanded={techDetailsOpen}
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span>Technical details</span>
          {techDetailsOpen ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
        {techDetailsOpen && (
          <dl className="px-5 pb-4 pt-2 border-t border-[var(--border)] space-y-2 text-xs">
            <div className="flex flex-col sm:flex-row sm:gap-2">
              <dt className="font-semibold text-[var(--text-primary)] shrink-0">
                Gaussian Process surrogate models:
              </dt>
              <dd className="text-[var(--text-secondary)]">
                Fits one smooth probability model per quality attribute to predict both average values and uncertainty across the factor space.
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:gap-2">
              <dt className="font-semibold text-[var(--text-primary)] shrink-0">
                qLogNEHVI acquisition function:
              </dt>
              <dd className="text-[var(--text-secondary)]">
                Batch multi-objective acquisition function used to rank candidate experiments by expected improvement over the current Pareto front while respecting constraints.
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:gap-2">
              <dt className="font-semibold text-[var(--text-primary)] shrink-0">
                Random seed:
              </dt>
              <dd className="text-[var(--text-secondary)]">
                Fixes the starting random number sequence used for candidate search and Monte Carlo sampling so results can be reproduced (current: {result?.seed ?? DEFAULT_SUGGESTION_SETTINGS.baseSeed + iterations.length}).
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:gap-2">
              <dt className="font-semibold text-[var(--text-primary)] shrink-0">
                Hypervolume:
              </dt>
              <dd className="text-[var(--text-secondary)]">
                Volume of objective space dominated by feasible solutions, used to measure how much a candidate improves the overall multi-goal trade-off.
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:gap-2">
              <dt className="font-semibold text-[var(--text-primary)] shrink-0 font-mono">
                cmobo_confirmation:
              </dt>
              <dd className="text-[var(--text-secondary)]">
                Internal database source tag assigned to lab confirmation runs saved from Section 3 so they are included when fitting the next round.
              </dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
};
