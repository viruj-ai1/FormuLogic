export interface ReportMeta {
  project_name: string;
  product_name?: string;
  version: string | number;
  scale?: string;
  status: string;
  process_summary?: string;
  generated_at?: string;
  platform_name?: string;
}

export interface ReportQtppItem {
  element: string | null;
  target: string | null;
  justification: string | null;
}

export interface ReportCqaItem {
  attribute: string | null;
  linked_qtpp_element?: string | null;
  acceptance_criteria: string | null;
  quality_impact: string | null;
  severity: string | number | null;
  uncertainty_or_occurrence?: string | number | null;
  risk_score?: number | null;
  decision: string | null;
  rationale: string | null;
}

export interface ReportFactor {
  code?: string;
  name: string;
  unit: string | null;
  type: string | null;
  low: number | null;
  center: number | null;
  high: number | null;
  axial_low?: number | null;
  axial_high?: number | null;
  role?: string | null;
}

export interface ReportResponse {
  code?: string;
  name: string;
  unit: string | null;
  goal: string | null;
  lsl: number | null;
  usl: number | null;
  target: number | null;
  spec_display?: string | null;
  linked_cqa?: string | null;
}

export interface ReportDesign {
  type: string | null;
  objective: string | null;
  total_runs: number | null;
  center_points: number | null;
  blocks: number | null;
  d_efficiency: number | null;
  aliasing_summary: string | null;
  power_summary: string | null;
  rationale: string | null;
}

export interface ReportRunRow {
  run_id: string | number;
  std_order: number | null;
  block: string | number | null;
  is_center_point: boolean;
  factor_values: Record<string, number | string | null>;
  response_values: Record<string, number | string | null>;
  status: string | null;
}

export interface ReportOptimalFactor {
  code?: string;
  name: string;
  unit: string | null;
  value: number | null;
}

export interface ReportOptimalResponse {
  code?: string;
  name: string;
  unit: string | null;
  predicted: number | null;
  se_pred?: number | null;
  ci_low: number | null;
  ci_high: number | null;
  pi_low: number | null;
  pi_high: number | null;
  meets_spec: boolean | null;
  spec_status?: string | null;
}

export interface ReportOptimalSettings {
  factors: ReportOptimalFactor[];
  predicted_responses: ReportOptimalResponse[];
  overall_desirability: number | null;
  method: string | null;
  confirmed_run: Record<string, unknown> | null;
}

export interface ReportBayesianOptimization {
  rounds: number;
  acquisition_function: string;
  seed?: number | null;
  best_factors: Record<string, number | null>;
  predicted_means: Record<string, number | null>;
  predicted_stds: Record<string, number | null>;
  feasibility_probability: number | null;
  robustness_score: number | null;
  confirmed_run: Record<string, unknown> | null;
}

export interface ReportAnovaRow {
  source: string;
  ss: number | null;
  df: number | null;
  ms: number | null;
  f: number | null;
  p: number | null;
  percent_contribution?: number | null;
}

export interface ReportCoefficient {
  term: string;
  coef: number | null;
  std_err: number | null;
  ci_low: number | null;
  ci_high: number | null;
  t: number | null;
  p: number | null;
  vif: number | null;
  significant: boolean;
}

export interface ReportAnovaSection {
  response_code: string;
  response_name: string;
  unit: string | null;
  model_type: string;
  rows: ReportAnovaRow[];
  coefficients?: ReportCoefficient[];
  equation: string;
  interpretation: string;
  conclusion: string;
}

export interface ReportModelQuality {
  response: string;
  response_name?: string;
  unit?: string | null;
  model_type: string;
  r2: number | null;
  adj_r2: number | null;
  pred_r2: number | null;
  r2_diff?: number | null;
  adequate_precision: number | null;
  model_p_value: number | null;
  lack_of_fit_p: number | null;
  cv_percent: number | null;
  rmse?: number | null;
  mean?: number | null;
  press?: number | null;
  n_runs?: number | null;
  n_terms?: number | null;
  residual_df?: number | null;
  is_simulated_zero_noise?: boolean;
  suspicious_perfect_fit?: boolean;
  verdict: string;
  metric_flags?: Record<string, string>;
  warnings: string[];
  conclusion?: string;
}

export interface QbdDoeReport {
  meta: ReportMeta;
  qtpp: ReportQtppItem[] | null;
  cqa?: ReportCqaItem[] | null;
  cqa_derivation: ReportCqaItem[] | null;
  factors: ReportFactor[] | null;
  responses: ReportResponse[] | null;
  design: ReportDesign | null;
  run_matrix?: ReportRunRow[] | null;
  runs: ReportRunRow[] | null;
  optimal_settings: ReportOptimalSettings | null;
  bayesian_optimization?: ReportBayesianOptimization | null;
  anova?: ReportAnovaSection[] | null;
  model_quality: ReportModelQuality[] | null;
}
