import type { DoeFactor, DoeResponse, DoeRun } from '../api/client';
import { ENABLE_MODEL_VALIDATION_GATE, SHOW_WARNINGS } from '../config/featureFlags';

export type ModelReadinessState =
  | 'Awaiting Experimental Data'
  | 'Ready for Model Fitting'
  | 'Fitting Models'
  | 'Ready with Warnings'
  | 'Ready for Optimization'
  | 'Model Not Reliable';

export interface ModelReadinessInfo {
  state: ModelReadinessState;
  sufficientData: boolean;
  allResponsesFitted: boolean;
  fittedCount: number;
  totalResponses: number;
  unreliableResponses: string[];
  reviewRequiredResponses: string[];
  canOptimize: boolean;
  hasValidationWarning: boolean;
  summaryMessage: string;
  dataSignature: string;
}

/**
 * Determine whether each configured response has enough valid numeric
 * experimental observations to support regression model fitting.
 */
export function hasSufficientExperimentalData(
  factors: DoeFactor[],
  responses: DoeResponse[],
  runs: DoeRun[]
): { sufficient: boolean; dataSignature: string } {
  if (factors.length === 0 || responses.length === 0 || runs.length === 0) {
    return { sufficient: false, dataSignature: '' };
  }

  const minRequired = Math.max(4, factors.length + 1);
  const activeRuns = runs.filter(
    (r) =>
      (r.run_status === 'Completed' || r.response_values != null) &&
      r.response_values &&
      typeof r.response_values === 'object'
  );

  if (activeRuns.length < minRequired) {
    return { sufficient: false, dataSignature: '' };
  }

  const sigParts: string[] = [];
  for (const resp of responses) {
    const validVals: string[] = [];
    for (const run of activeRuns) {
      const raw = run.response_values?.[resp.code];
      if (raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw))) {
        validVals.push(`${run.id}:${Number(raw)}`);
      }
    }
    if (validVals.length < minRequired) {
      return { sufficient: false, dataSignature: '' };
    }
    sigParts.push(`${resp.code}=[${validVals.join(',')}]`);
  }

  return { sufficient: true, dataSignature: sigParts.join(';') };
}

function hasValidPredictions(analysis: any): boolean {
  const coeffs = analysis?.results?.coefficients;
  if (!Array.isArray(coeffs) || coeffs.length === 0) return false;
  return coeffs.every((c: any) => Number.isFinite(Number(c?.estimate)));
}

/**
 * Compute optimization readiness independently from backend `doe_analyses` records:
 * - Case A: All models fitted & acceptable -> Ready for Optimization (canOptimize: true)
 * - Case B: All models fitted with non-critical warnings -> Ready with Warnings (canOptimize: true)
 * - Case C: Critical validation failure / missing required models / invalid data -> blocked (canOptimize: false)
 * - Case D: Models not fitted -> blocked with "Complete model fitting before running optimization."
 */
export function computeModelReadiness(params: {
  factors: DoeFactor[];
  responses: DoeResponse[];
  runs: DoeRun[];
  analyses: any[];
  isFitting: boolean;
  validationGateEnabled?: boolean;
}): ModelReadinessInfo {
  const {
    factors,
    responses,
    runs,
    analyses,
    isFitting,
    validationGateEnabled = ENABLE_MODEL_VALIDATION_GATE,
  } = params;
  const { sufficient, dataSignature } = hasSufficientExperimentalData(factors, responses, runs);

  const latestByCode = new Map<string, any>();
  (analyses || []).forEach((a) => {
    if (a?.results?.coefficients) {
      latestByCode.set(a.response_code, a);
    }
  });

  const totalResponses = responses.length;
  const fittedCount = responses.filter((r) => latestByCode.has(r.code)).length;
  const allResponsesFitted = totalResponses > 0 && fittedCount === totalResponses;

  if (isFitting) {
    return {
      state: 'Fitting Models',
      sufficientData: sufficient,
      allResponsesFitted,
      fittedCount,
      totalResponses,
      unreliableResponses: [],
      reviewRequiredResponses: [],
      canOptimize: false,
      hasValidationWarning: false,
      summaryMessage: `Fitting and validating regression models for ${totalResponses} response(s)...`,
      dataSignature,
    };
  }

  // Invalid factor/response configuration
  if (factors.length === 0 || totalResponses === 0) {
    return {
      state: 'Awaiting Experimental Data',
      sufficientData: false,
      allResponsesFitted: false,
      fittedCount: 0,
      totalResponses,
      unreliableResponses: [],
      reviewRequiredResponses: [],
      canOptimize: false,
      hasValidationWarning: false,
      summaryMessage: 'Complete model fitting before running optimization.',
      dataSignature,
    };
  }

  // Case D: Models not fitted
  if (fittedCount === 0) {
    return {
      state: sufficient ? 'Ready for Model Fitting' : 'Awaiting Experimental Data',
      sufficientData: sufficient,
      allResponsesFitted: false,
      fittedCount: 0,
      totalResponses,
      unreliableResponses: [],
      reviewRequiredResponses: [],
      canOptimize: false,
      hasValidationWarning: false,
      summaryMessage: 'Complete model fitting before running optimization.',
      dataSignature,
    };
  }

  const unreliableResponses: string[] = [];
  const reviewRequiredResponses: string[] = [];
  const missingResponses: string[] = [];

  for (const resp of responses) {
    const analysis = latestByCode.get(resp.code);
    if (!analysis) {
      missingResponses.push(resp.name || resp.code);
      continue;
    }
    if (!hasValidPredictions(analysis)) {
      unreliableResponses.push(resp.name || resp.code);
      continue;
    }
    const overallStatus: string = analysis.results?.validation?.overall_status || 'Review Recommended';
    const decision: string = (analysis.adequacy_decision || '').toLowerCase();
    const isApproved = decision.includes('suitable');

    if (overallStatus === 'Not Reliable') {
      unreliableResponses.push(resp.name || resp.code);
    } else if (overallStatus !== 'Acceptable' && !isApproved) {
      reviewRequiredResponses.push(resp.name || resp.code);
    }
  }

  if (!validationGateEnabled) {
    return {
      state: 'Ready for Optimization',
      sufficientData: sufficient,
      allResponsesFitted,
      fittedCount,
      totalResponses,
      unreliableResponses: [],
      reviewRequiredResponses: [],
      canOptimize: true,
      hasValidationWarning: false,
      summaryMessage:
        'All response models are available for prediction and optimization.',
      dataSignature,
    };
  }

  // Case C: Critical model validation failure or missing required response models
  if (unreliableResponses.length > 0 || missingResponses.length > 0) {
    const reasons: string[] = [];
    if (missingResponses.length > 0) {
      reasons.push(`Missing fitted models for: ${missingResponses.join(', ')}.`);
    }
    if (unreliableResponses.length > 0) {
      reasons.push(`Critical model deficiencies detected for: ${unreliableResponses.join(', ')}.`);
    }
    return {
      state: 'Model Not Reliable',
      sufficientData: sufficient,
      allResponsesFitted,
      fittedCount,
      totalResponses,
      unreliableResponses,
      reviewRequiredResponses,
      canOptimize: false,
      hasValidationWarning: true,
      summaryMessage: `${reasons.join(' ')} Optimization is disabled until these issues are resolved.`,
      dataSignature,
    };
  }

  // Case B: All models fitted, no critical failures, but non-critical diagnostic warnings exist
  if (reviewRequiredResponses.length > 0 && SHOW_WARNINGS) {
    return {
      state: 'Ready for Optimization',
      sufficientData: sufficient,
      allResponsesFitted: true,
      fittedCount,
      totalResponses,
      unreliableResponses: [],
      reviewRequiredResponses,
      canOptimize: true,
      hasValidationWarning: true,
      summaryMessage:
        'Model Validation Warning: Some response models have diagnostic concerns. Optimization can proceed, but scientific review is recommended.',
      dataSignature,
    };
  }

  // Case A: All models fitted and acceptable
  return {
    state: 'Ready for Optimization',
    sufficientData: sufficient,
    allResponsesFitted: true,
    fittedCount,
    totalResponses,
    unreliableResponses: [],
    reviewRequiredResponses: [],
    canOptimize: true,
    hasValidationWarning: false,
    summaryMessage:
      'All response models are fitted, validated, and available for prediction and optimization.',
    dataSignature,
  };
}

export function getReadinessBadgeClasses(state: ModelReadinessState): string {
  switch (state) {
    case 'Ready for Optimization':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Ready with Warnings':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Model Not Reliable':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Fitting Models':
      return 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]';
    case 'Ready for Model Fitting':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Awaiting Experimental Data':
    default:
      return 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]';
  }
}
