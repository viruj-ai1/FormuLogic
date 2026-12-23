export type GuideTabId = 'metrics' | 'anova' | 'coefficients' | 'reading-abc';

export interface GuideTabDef {
  id: GuideTabId;
  label: string;
}

export const GUIDE_TABS: GuideTabDef[] = [
  { id: 'metrics', label: 'Model Quality Metrics' },
  { id: 'anova', label: 'ANOVA Table' },
  { id: 'coefficients', label: 'Coefficients' },
  { id: 'reading-abc', label: 'Reading A, B, C' },
];

export const TAB1_CONTENT = {
  intro:
    'These four metrics show whether a fitted model is reliable enough to predict results and recommend optimal settings. Judge them together, never R² alone.',
  metrics: [
    {
      name: 'R² (Coefficient of Determination)',
      description:
        'How much of the variation in the response the model explains for the data used to fit it. Example: R² = 0.95 means about 95% of the variation in the response is explained by the factors. Indicative ranges (not acceptance criteria): 0.90–1.00 excellent, 0.80–0.90 good, 0.60–0.80 moderate, below 0.60 weak. A high R² does not guarantee good predictions for new runs.',
    },
    {
      name: 'Adjusted R²',
      description:
        'R² corrected for the number of model terms, so adding useless terms does not inflate it. Higher is better. It should be reasonably close to R². A large gap suggests unnecessary terms or over-fitting.',
    },
    {
      name: 'Predicted R² (Pred R²)',
      description:
        'How well the model is expected to predict new experiments that were not used to fit it (leave-one-out / PRESS). Indicative: close to 1 strong, 0.80–0.99 generally strong, 0.50–0.80 moderate, 0–0.50 weak, negative = poor (the model predicts worse than just using the average). A negative value is a serious warning. A common rule of thumb is that Adj R² and Pred R² differ by less than 0.20.',
    },
    {
      name: 'RMSE (Root Mean Square Error)',
      description:
        "The typical size of the difference between measured and model-predicted values, in the response's own units. Lower is better. It must be judged against the response's units, range and specification: an RMSE of 2.5 may be fine for one response and unacceptable for another.",
    },
  ],
  summaryTable: [
    { metric: 'R²', checks: 'Fit to existing experimental data', want: 'Higher (closer to 1)' },
    { metric: 'Adjusted R²', checks: 'Fit adjusted for number of terms', want: 'Higher and close to R²' },
    { metric: 'Predicted R²', checks: 'Prediction of new runs (PRESS)', want: 'Higher, positive, within 0.20 of Adj R²' },
    { metric: 'RMSE', checks: 'Typical prediction error in response units', want: 'Lower (small vs. spec range)' },
  ],
  otherColumns: [
    {
      name: 'Adeq. Precision',
      description: 'Signal-to-noise ratio of the model (above 4 is generally desirable).',
    },
    {
      name: 'Model p',
      description: 'p-value of the overall model (below 0.05 means the model is statistically significant).',
    },
    {
      name: 'LOF p',
      description:
        'Lack-of-fit p-value (above 0.05 is desirable, meaning the model form fits; N/A when there is no pure-error variation).',
    },
    {
      name: 'Verdict',
      description: 'Overall judgement for that response.',
    },
  ],
  separateResponseNote:
    'Assess each response separately. A model can be excellent for impurities and poor for assay. Combine these metrics with residual diagnostics, lack-of-fit and confirmation runs before using a model to recommend manufacturing conditions.',
  warningNote:
    "If you see 'Simulated / illustrative data' or 'Suspiciously perfect fit', the values are auto-filled or noise-free (R² = 1, RMSE ≈ 0), so the statistics are not evidence of real model quality.",
};

export const TAB2_CONTENT = {
  intro:
    'ANOVA splits the total variation in the response into the part explained by the model and the part left unexplained, then tests whether each part is bigger than random noise.',
  columns: [
    {
      name: 'Source',
      description:
        'Where the variation comes from: Model (all terms together), each individual term, Residual (unexplained), Lack of Fit, Pure Error, Total.',
    },
    {
      name: 'Sum of Squares',
      description: 'The amount of variation attributed to that source.',
    },
    {
      name: 'df (degrees of freedom)',
      description:
        'The number of independent pieces of information. One df per term, and the residual df shows how many runs are left to estimate error.',
    },
    {
      name: 'Mean Square',
      description: 'Sum of Squares divided by df. It is the variation per df.',
    },
    {
      name: 'F-value',
      description:
        'Mean Square of the term divided by the Mean Square of the Residual. A large F means the term stands out clearly from noise.',
    },
    {
      name: 'p-value',
      description:
        'The probability of seeing an F this large if the term had no real effect. Below 0.05 is usually treated as significant; "<0.0001" means extremely small.',
    },
    {
      name: 'Significant (p < 0.05)',
      description: 'Yes means the term has a statistically detectable effect on the response.',
    },
  ],
  rows: [
    {
      name: 'Model',
      description: 'The overall test. Significant means at least some factors really affect the response.',
    },
    {
      name: 'A, B, C / A*B / A^2',
      description:
        'A, B, C: main (linear) effects of each factor. A*B, A*C, B*C: two-factor interactions (the effect of one factor depends on the level of another). A^2, B^2, C^2: quadratic terms (curvature, needed to find an optimum).',
    },
    {
      name: 'Residual',
      description:
        'Variation the model does not explain. Smaller is better. Residual df = number of runs - number of model terms.',
    },
    {
      name: 'Lack of Fit',
      description:
        'Tests whether the model form is adequate. Not significant (p > 0.05) is desirable. It is computed only when replicate runs (for example center points) vary; if they do not vary the table shows N/A.',
    },
    {
      name: 'Pure Error',
      description: 'Run-to-run noise measured from replicates (center points). It is the baseline used by lack of fit.',
    },
    {
      name: 'Total (Cor Total)',
      description: 'Total variation around the mean.',
    },
  ],
  warning:
    'N/A in F and p for Residual / Lack of Fit / Pure Error is expected, those rows are not tested. If Residual and Pure Error are both 0, the data has no noise (simulated or auto-filled) and the F-values and p-values are not meaningful.',
};

export const TAB3_CONTENT = {
  intro:
    'Coefficients are the numbers in the model equation. Factors are in coded units (usually -1 to +1), so coefficients can be compared directly.',
  items: [
    {
      name: 'Intercept',
      description: 'The predicted response at the center of the design (all coded factors = 0).',
    },
    {
      name: 'Coefficient',
      description:
        'The change in the response when that coded factor moves from the center to +1, holding others at 0. The sign shows direction: positive raises the response, negative lowers it. Larger absolute value means a bigger effect.',
    },
    {
      name: 'Std. Error',
      description: 'Uncertainty of the coefficient estimate. Smaller is better.',
    },
    {
      name: '95% CI',
      description:
        'The range likely to contain the true coefficient. If the interval includes 0, the effect may not be real.',
    },
    {
      name: 'p-value / Significant',
      description: 'Whether the coefficient is statistically different from 0 (p < 0.05).',
    },
    {
      name: 'VIF (Variance Inflation Factor)',
      description:
        'Checks overlap between terms. Close to 1 is ideal; about 5 or more suggests correlated terms; above 10 is a serious concern.',
    },
  ],
  equationNote:
    'How the coded equation is used: Response = Intercept + (coefficient × coded factor) + ... Predictions should be made inside the studied factor range only.',
};
