export interface Product {
  id: number;
  name: string;
  api_name: string;
  therapeutic_area: string;
  description: string;
  created_at: string;
  project_count: number;
}

export interface ProductDeleteSummary {
  product_id: number;
  projects: number;
  studies: number;
  data_records: number;
}

export interface Project {
  id: number;
  product_id: number;
  name: string;
  development_stage: string;
  objective: string;
  dosage_form: string;
  scale: string;
  owner: string;
  version: string;
  created_at: string;
  updated_at?: string;
  intended_use?: string;
  unit_operation_count: number;
  cqa_count?: number;
  doe_study_count?: number;
  doe_steps_completed?: number;
  doe_current_step?: string | null;
  overall_desirability?: number | null;
}

export interface UnitOperation {
  id: number;
  project_id: number;
  name: string;
  operation_type: string;
  sequence_order: number;
  description: string;
  suggested_factors: string[];
  suggested_responses: string[];
  created_at: string;
}

export interface UnitOperationTemplate {
  operation_type: string;
  description: string;
  suggested_factors: string[];
  suggested_responses: string[];
}

export interface QtppItem {
  id: number;
  product_id: number;
  quality_attribute: string;
  target_criteria: string;
  unit: string;
  analytical_method: string;
  scientific_justification: string;
  source_reference: string;
  approval_status: string;
  created_at: string;
}

export interface CqaItem {
  id: number;
  product_id: number;
  qtpp_id: number | null;
  attribute_name: string;
  quality_impact: string;
  acceptance_criteria: string;
  severity: number;
  scientific_justification: string;
  source: string;
  criticality_decision: string;
  approval_history: { decision: string; timestamp: string; note: string }[];
  created_at: string;
}

export interface ProcessParameter {
  id: number;
  unit_operation_id: number;
  name: string;
  category: string;
  original_classification: string;
  current_classification: string;
  classification_history: { classification: string; timestamp: string; reason: string }[];
  unit: string;
  operating_range: string;
  scientific_rationale: string;
  created_at: string;
}

export interface RiskAssessment {
  id: number;
  project_id: number;
  unit_operation_id: number;
  process_parameter_id: number;
  cqa_id: number | null;
  severity: number;
  occurrence: number;
  detectability: number;
  rpn: number;
  uncertainty_level: string;
  scientific_evidence: string;
  risk_priority_decision: string;
  rationale: string;
  created_at: string;
  parameter_name?: string;
  unit_operation_name?: string;
  cqa_name?: string;
}

export interface DoeStudy {
  id: number;
  project_id: number;
  unit_operation_id: number;
  name: string;
  objective: string;
  related_cqa_ids: number[];
  related_param_ids: number[];
  version: string;
  status: string;
  factor_type_summary: string;
  run_budget: number;
  replicates: number;
  center_points: number;
  has_constraints: boolean;
  has_hard_to_change: boolean;
  selected_design: string;
  design_evaluation: Record<string, any>;
  design_approval_status: string;
  design_review_notes: string;
  dataset_locked: boolean;
  dataset_version: string;
  experimental_history: { event: string; timestamp: string }[];
  created_at: string;
}

export interface DoeRun {
  id: number;
  study_id: number;
  standard_order: number;
  run_order: number;
  run_identifier: string;
  block_id: string;
  is_center_point: boolean;
  coded_values: Record<string, number>;
  actual_values: Record<string, number | string>;
  response_values: Record<string, number | string>;
  actual_operating_conditions: Record<string, number | string>;
  batch_id: string;
  equipment_id: string;
  operator: string;
  start_time: string;
  end_time: string;
  deviations: string;
  observations: string;
  run_status: string;
  outlier_flag: boolean;
  exclusion_reason: string;
  audit_log: {
    field: string;
    previous_value: any;
    updated_value: any;
    changed_by: string;
    timestamp: string;
    reason: string;
  }[];
  instructions: string;
}

export interface DoeFactor {
  id: number;
  study_id: number;
  name: string;
  code: string;
  factor_type: string;
  unit: string;
  low_level: number | null;
  center_level: number | null;
  high_level: number | null;
  levels_json: string[];
  is_hard_to_change: boolean;
  constraint_note: string;
  source: string;
  justification: string;
  unit_operation_id: number | null;
  created_at: string;
}

export interface DoeResponse {
  id: number;
  study_id: number;
  name: string;
  code: string;
  unit: string;
  analytical_method: string;
  lower_spec: number | null;
  upper_spec: number | null;
  target_value: number | null;
  goal: string;
  weight: number;
  cqa_id: number | null;
  measurement_type: string;
  goal_justification: string;
  created_at: string;
}

export interface DoeModel {
  id: number;
  study_id: number;
  main_effects: boolean;
  two_factor_interactions: boolean;
  quadratic_effects: boolean;
  higher_order_terms: boolean;
  blocking_effects: boolean;
  custom_terms: string[];
  estimated_coefficients: number;
  min_runs_for_fit: number;
  recommended_min_runs: number;
  created_at: string;
}

export interface DesignRecommendation {
  design_name: string;
  suitability_score: number;
  feasible: boolean;
  recommended_runs: number;
  estimated_coefficients: number;
  df_residual: number;
  df_lack_of_fit: number;
  pure_error_df: number;
  supports_curvature: boolean;
  supports_constraints: boolean;
  handles_hard_to_change: boolean;
  rationale: string;
  tradeoffs: string;
}

async function request<T>(url: string, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 10000;
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s — is the backend running on port 8000?`)
      ),
    timeoutMs
  );
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> | undefined),
  };
  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: options?.signal ?? controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `HTTP ${res.status}`);
    }
    if (res.status === 204) return undefined as T;
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getUnitOperationLibrary: () =>
    request<UnitOperationTemplate[]>('/api/library/unit-operations'),

  // Products
  listProducts: () => request<Product[]>('/api/products'),
  getProduct: (id: number) => request<Product>(`/api/products/${id}`),
  getProductDeleteSummary: (id: number) =>
    request<ProductDeleteSummary>(`/api/products/${id}/delete-summary`),
  createProduct: (data: {
    name: string;
    api_name: string;
    therapeutic_area: string;
    description: string;
  }) => request<Product>('/api/products', { method: 'POST', body: JSON.stringify(data) }),
  deleteProduct: (id: number) =>
    request<void>(`/api/products/${id}`, { method: 'DELETE' }),

  // Projects
  listProjects: (productId: number) =>
    request<Project[]>(`/api/products/${productId}/projects`),
  getProject: (projectId: number) => request<Project>(`/api/projects/${projectId}`),
  createProject: (
    productId: number,
    data: {
      name: string;
      development_stage: string;
      objective: string;
      dosage_form?: string;
      scale?: string;
      owner: string;
      version?: string;
    }
  ) =>
    request<Project>(`/api/products/${productId}/projects`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateProject: (projectId: number, data: Partial<Project>) =>
    request<Project>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteProject: (projectId: number) =>
    request<void>(`/api/projects/${projectId}`, { method: 'DELETE' }),

  // Unit Operations
  listUnitOperations: (projectId: number) =>
    request<UnitOperation[]>(`/api/projects/${projectId}/unit-operations`),
  createUnitOperation: (
    projectId: number,
    data: {
      name: string;
      operation_type: string;
      description: string;
      suggested_factors: string[];
      suggested_responses: string[];
    }
  ) =>
    request<UnitOperation>(`/api/projects/${projectId}/unit-operations`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  reorderUnitOperations: (projectId: number, ordered_ids: number[]) =>
    request<UnitOperation[]>(`/api/projects/${projectId}/unit-operations/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ ordered_ids }),
    }),
  deleteUnitOperation: (uoId: number) =>
    request<void>(`/api/unit-operations/${uoId}`, { method: 'DELETE' }),

  // Phase 2: DS-QTPP
  listQtpp: (productId: number) => request<QtppItem[]>(`/api/products/${productId}/qtpp`),
  createQtpp: (productId: number, data: Omit<QtppItem, 'id' | 'product_id' | 'created_at'>) =>
    request<QtppItem>(`/api/products/${productId}/qtpp`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateQtpp: (qtppId: number, data: Partial<QtppItem>) =>
    request<QtppItem>(`/api/qtpp/${qtppId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteQtpp: (qtppId: number) =>
    request<void>(`/api/qtpp/${qtppId}`, { method: 'DELETE' }),

  // Phase 2: CQAs
  listCqas: (productId: number) => request<CqaItem[]>(`/api/products/${productId}/cqas`),
  createCqa: (
    productId: number,
    data: Omit<CqaItem, 'id' | 'product_id' | 'approval_history' | 'created_at'>
  ) =>
    request<CqaItem>(`/api/products/${productId}/cqas`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCqa: (cqaId: number, data: Partial<CqaItem> & { approval_note?: string }) =>
    request<CqaItem>(`/api/cqas/${cqaId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteCqa: (cqaId: number) =>
    request<void>(`/api/cqas/${cqaId}`, { method: 'DELETE' }),

  // Phase 2: CMAs & CPPs
  listParameters: (uoId: number) =>
    request<ProcessParameter[]>(`/api/unit-operations/${uoId}/parameters`),
  createParameter: (
    uoId: number,
    data: {
      name: string;
      category: string;
      unit: string;
      operating_range: string;
      scientific_rationale: string;
    }
  ) =>
    request<ProcessParameter>(`/api/unit-operations/${uoId}/parameters`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateParameter: (
    paramId: number,
    data: Partial<ProcessParameter> & { change_reason?: string }
  ) =>
    request<ProcessParameter>(`/api/parameters/${paramId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteParameter: (paramId: number) =>
    request<void>(`/api/parameters/${paramId}`, { method: 'DELETE' }),

  // Phase 2: FMEA Risk Assessment
  listRiskAssessments: (projectId: number) =>
    request<RiskAssessment[]>(`/api/projects/${projectId}/risk-assessments`),
  createRiskAssessment: (
    projectId: number,
    data: Omit<
      RiskAssessment,
      'id' | 'project_id' | 'rpn' | 'created_at' | 'parameter_name' | 'unit_operation_name' | 'cqa_name'
    >
  ) =>
    request<RiskAssessment>(`/api/projects/${projectId}/risk-assessments`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateRiskAssessment: (
    raId: number,
    data: Partial<
      Omit<
        RiskAssessment,
        'id' | 'project_id' | 'rpn' | 'created_at' | 'parameter_name' | 'unit_operation_name' | 'cqa_name'
      >
    >
  ) =>
    request<RiskAssessment>(`/api/risk-assessments/${raId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteRiskAssessment: (raId: number) =>
    request<void>(`/api/risk-assessments/${raId}`, { method: 'DELETE' }),

  // Phase 3: DOE Studies
  listDoeStudies: (projectId: number) =>
    request<DoeStudy[]>(`/api/projects/${projectId}/doe-studies`),
  createDoeStudy: (
    projectId: number,
    data: {
      unit_operation_id: number;
      name: string;
      objective: string;
      version: string;
      factor_type_summary: string;
      run_budget: number;
      replicates: number;
      center_points: number;
      has_constraints: boolean;
      has_hard_to_change: boolean;
    }
  ) =>
    request<DoeStudy>(`/api/projects/${projectId}/doe-studies`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDoeStudy: (studyId: number, data: Partial<DoeStudy>) =>
    request<DoeStudy>(`/api/doe-studies/${studyId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteDoeStudy: (studyId: number) =>
    request<void>(`/api/doe-studies/${studyId}`, { method: 'DELETE' }),

  listDoeFactors: (studyId: number) =>
    request<DoeFactor[]>(`/api/doe-studies/${studyId}/factors`),
  createDoeFactor: (
    studyId: number,
    data: Omit<DoeFactor, 'id' | 'study_id' | 'created_at'>
  ) =>
    request<DoeFactor>(`/api/doe-studies/${studyId}/factors`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDoeFactor: (
    factorId: number,
    data: Partial<Omit<DoeFactor, 'id' | 'study_id' | 'created_at'>>
  ) =>
    request<DoeFactor>(`/api/doe-factors/${factorId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteDoeFactor: (factorId: number) =>
    request<void>(`/api/doe-factors/${factorId}`, { method: 'DELETE' }),

  listDoeResponses: (studyId: number) =>
    request<DoeResponse[]>(`/api/doe-studies/${studyId}/responses`),
  createDoeResponse: (
    studyId: number,
    data: Omit<DoeResponse, 'id' | 'study_id' | 'created_at'>
  ) =>
    request<DoeResponse>(`/api/doe-studies/${studyId}/responses`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDoeResponse: (
    responseId: number,
    data: Partial<Omit<DoeResponse, 'id' | 'study_id' | 'created_at'>>
  ) =>
    request<DoeResponse>(`/api/doe-responses/${responseId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteDoeResponse: (responseId: number) =>
    request<void>(`/api/doe-responses/${responseId}`, { method: 'DELETE' }),

  upsertDoeModel: (
    studyId: number,
    data: {
      main_effects: boolean;
      two_factor_interactions: boolean;
      quadratic_effects: boolean;
      higher_order_terms: boolean;
      blocking_effects: boolean;
      custom_terms: string[];
    }
  ) =>
    request<DoeModel>(`/api/doe-studies/${studyId}/model`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  recommendDesigns: (studyId: number) =>
    request<DesignRecommendation[]>(`/api/doe-studies/${studyId}/recommend-designs`, {
      method: 'POST',
    }),

  generateDesign: (studyId: number) =>
    request<{ evaluation: Record<string, any>; num_runs: number }>(
      `/api/doe-studies/${studyId}/generate-design`,
      { method: 'POST' }
    ),
  listDoeRuns: (studyId: number) =>
    request<DoeRun[]>(`/api/doe-studies/${studyId}/runs`),
  reviewDoeDesign: (studyId: number, status: 'Approved' | 'Rejected', notes: string) =>
    request<DoeStudy>(`/api/doe-studies/${studyId}/review-design`, {
      method: 'POST',
      body: JSON.stringify({ status, notes }),
    }),

  updateDoeRun: (
    runId: number,
    data: Partial<DoeRun> & { changed_by?: string; change_reason?: string }
  ) =>
    request<DoeRun>(`/api/doe-runs/${runId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  saveStudyValues: (
    studyId: number,
    updates: {
      run_id: number;
      response_values?: Record<string, string | number>;
      observations?: string;
    }[]
  ) =>
    request<{
      saved_at: string;
      data_hash: string;
      completed_runs: number;
      total_runs: number;
    }>(`/api/doe-studies/${studyId}/save-values`, {
      method: 'PUT',
      body: JSON.stringify({ updates }),
    }),
  validateDoeData: (studyId: number) =>
    request<{ valid: boolean; issue_count: number; issues: { run_id: string; severity: string; message: string }[] }>(
      `/api/doe-studies/${studyId}/validate-data`,
      { method: 'POST' }
    ),

  // Phase 6: Statistical Analysis
  analyzeDoeStudy: (
    studyId: number,
    data: {
      response_code: string;
      transformation: string;
      main_effects: boolean;
      two_factor_interactions: boolean;
      quadratic_effects: boolean;
    }
  ) =>
    request<any>(`/api/doe-studies/${studyId}/analyze`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  listDoeAnalyses: (studyId: number) =>
    request<any[]>(`/api/doe-studies/${studyId}/analyses`),
  updateAnalysisAdequacy: (
    analysisId: number,
    adequacy_decision: string,
    adequacy_notes: string
  ) =>
    request<any>(`/api/doe-analyses/${analysisId}/adequacy`, {
      method: 'PATCH',
      body: JSON.stringify({ adequacy_decision, adequacy_notes }),
    }),

  // Phase 7: Prediction, Optimization, Design Space & Robustness
  predictResponses: (studyId: number, coded_settings: Record<string, number>) =>
    request<{ predictions: Record<string, number> }>(`/api/doe-studies/${studyId}/predict`, {
      method: 'POST',
      body: JSON.stringify({ coded_settings }),
    }),
  optimizeStudy: (studyId: number) =>
    request<any[]>(`/api/doe-studies/${studyId}/optimize`, { method: 'POST' }),
  computeDesignSpace: (studyId: number, factor_x: string, factor_y: string) =>
    request<{ factor_x: string; factor_y: string; cells: { x: number; y: number; feasible: boolean }[] }>(
      `/api/doe-studies/${studyId}/design-space`,
      { method: 'POST', body: JSON.stringify({ factor_x, factor_y }) }
    ),
  simulateRobustness: (
    studyId: number,
    setpoint_coded: Record<string, number>,
    sigmas_coded: Record<string, number>,
    simulations: number
  ) =>
    request<{
      simulations: number;
      acceptable_outcomes: number;
      failures: number;
      probability_of_success: number;
    }>(`/api/doe-studies/${studyId}/robustness`, {
      method: 'POST',
      body: JSON.stringify({ setpoint_coded, sigmas_coded, simulations }),
    }),

  // Phase 8: Confirmation, Control Strategy & Final Report
  listConfirmations: (studyId: number) =>
    request<any[]>(`/api/doe-studies/${studyId}/confirmations`),
  createConfirmation: (studyId: number, data: any) =>
    request<any>(`/api/doe-studies/${studyId}/confirmations`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getControlStrategy: (projectId: number) =>
    request<any>(`/api/projects/${projectId}/control-strategy`),
  upsertControlStrategy: (projectId: number, data: any) =>
    request<any>(`/api/projects/${projectId}/control-strategy`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getProjectReport: (projectId: number) =>
    request<any>(`/api/projects/${projectId}/report`),

  // CMOBO: Constrained Multi-Objective Bayesian Optimization
  cmoboSuggest: (data: {
    experiment_id: number;
    factors: Array<{ name: string; low: number; high: number; type: 'continuous' | 'discrete' }>;
    responses: Array<{
      name: string;
      goal: 'maximize' | 'minimize' | 'target';
      target?: number | null;
      min_limit?: number | null;
      max_limit?: number | null;
      weight?: number;
    }>;
    constraints: Array<{
      kind: 'factor_bound' | 'linear_factor' | 'response_limit';
      enforcement: 'hard' | 'soft';
      target_name?: string;
      lower?: number | null;
      upper?: number | null;
      coefficients?: Record<string, number>;
      sense?: '<=' | '>=' | '==';
      rhs?: number | null;
      penalty_weight?: number;
    }>;
    n_candidates: number;
    mc_samples?: number;
    factor_tolerances?: Record<string, number>;
    seed?: number | null;
    run_async?: boolean;
  }) =>
    request<any>('/optimization/cmobo/suggest', {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 180000,
    }),
  cmoboJobStatus: (jobId: string) =>
    request<any>(`/optimization/cmobo/jobs/${jobId}`),
  cmoboFeedback: (data: {
    experiment_id: number;
    runs: Array<{
      factors: Record<string, number>;
      responses: Record<string, number>;
      batch_id?: string;
      operator?: string;
      observations?: string;
    }>;
  }) =>
    request<any>('/optimization/cmobo/feedback', {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 180000,
    }),
  cmoboHistory: (experimentId: number) =>
    request<any[]>(`/optimization/cmobo/history/${experimentId}`),
};

export interface FactorResponseAnalysis {
  factors: Array<{ name: string; code?: string; unit: string; low: number | null; high: number | null; factor_type?: string }>;
  responses: Array<{ name: string; code?: string; unit: string; target: number | null; lsl: number | null; usl: number | null }>;
  raw_points: Record<string, Record<string, Array<{ x: number | string; y: number; run_id: string }>>>;
  main_effects: Record<string, Record<string, Array<{ x: number | string; y: number }>>>;
  effect_sizes: Record<string, Record<string, { effect: number; p_value: number; percent_contribution: number }>>;
  regression_fit: Record<string, { r2: number; adj_r2: number; pred_r2: number; model_p_value: number }>;
  trend_lines: Record<string, Record<string, Array<{ x: number | string; y: number }>>>;
}

export function getFactorResponseAnalysis(studyId: number): Promise<FactorResponseAnalysis> {
  return request<FactorResponseAnalysis>(`/api/studies/${studyId}/factor-response-analysis`);
}

export interface ModelDiagnosticAnovaRow {
  source: string;
  ss: number | null;
  df: number | null;
  ms: number | null;
  f: number | null;
  p: number | null;
  percent_contribution: number | null;
}

export interface ModelDiagnosticCoefficient {
  term: string;
  coef: number;
  std_err: number | null;
  ci_low?: number | null;
  ci_high?: number | null;
  t: number | null;
  p: number | null;
  vif?: number | null;
  significant: boolean;
}

export interface ModelDiagnosticPoint {
  run_id: string;
  run_order: number;
  is_center_point: boolean;
  actual: number;
  predicted: number;
  residual: number;
  studentized_residual: number | null;
  leverage: number;
  cooks_distance: number | null;
}

export interface ModelDiagnosticItem {
  response: {
    id: number;
    name: string;
    unit: string;
    lsl: number | null;
    usl: number | null;
    target: number | null;
  };
  fit: {
    r2: number | null;
    adj_r2: number | null;
    pred_r2: number | null;
    r2_diff?: number | null;
    rmse: number | null;
    mean?: number | null;
    press: number | null;
    adequate_precision: number | null;
    cv_percent: number | null;
    n_runs?: number;
    n_terms?: number;
    residual_df?: number;
    model_p_value?: number | null;
    lack_of_fit_p?: number | null;
    is_simulated_zero_noise?: boolean;
    suspicious_perfect_fit?: boolean;
  };
  metric_flags?: Record<string, string>;
  equation?: string;
  anova: ModelDiagnosticAnovaRow[];
  coefficients: ModelDiagnosticCoefficient[];
  points: ModelDiagnosticPoint[];
  normal_probability: Array<{
    theoretical_quantile: number;
    ordered_residual: number;
    run_id: string;
  }>;
  warnings: string[];
}

export function getStudyModelDiagnostics(studyId: number): Promise<ModelDiagnosticItem[]> {
  return request<ModelDiagnosticItem[]>(`/api/doe-studies/${studyId}/model-diagnostics`);
}

export interface ProductActivityItem {
  id: number;
  entity_type: string;
  entity_id: number;
  action: string;
  actor: string;
  details: string;
  created_at: string;
}

export function getProductActivity(productId: number): Promise<ProductActivityItem[]> {
  return request<ProductActivityItem[]>(`/api/products/${productId}/activity`);
}

export interface ProductInsightsResponse {
  project: { id: number; name: string } | null;
  readiness?: Array<{
    key: string;
    label: string;
    status: 'done' | 'in_progress' | 'not_started';
    route: string;
  }>;
  models?: Array<{
    code: string;
    name: string;
    r2: number;
    adj_r2: number | null;
    pred_r2: number | null;
    rmse: number | null;
    perfect_fit: boolean;
    verdict: 'Good' | 'Acceptable' | 'Poor';
  }>;
  flags?: Array<{
    severity: 'error' | 'warning' | 'info';
    message: string;
    route: string;
  }>;
}

export function getProductInsights(productId: number): Promise<ProductInsightsResponse> {
  return request<ProductInsightsResponse>(`/api/products/${productId}/insights`);
}
