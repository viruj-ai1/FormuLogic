import type { ReportFactor } from '../types/report';
import type { GuideBlock, GuideContent } from './types';

export interface GuideCoefficientSample {
  term: string;
  coef: number | null;
}

export interface StepAnalysisGuideContext {
  factors?: ReportFactor[];
  sampleCoefficients?: GuideCoefficientSample[];
  sampleResponseName?: string;
}

function fmtLevel(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toFixed(4).replace(/\.?0+$/, '');
}

function factorSymbol(f: ReportFactor, idx: number): string {
  return (f.code && f.code.trim()) || String.fromCharCode(65 + idx);
}

function factorLabel(f: ReportFactor): string {
  return f.unit ? `${f.name} (${f.unit})` : f.name;
}

function buildReadingAbcBlocks(ctx?: StepAnalysisGuideContext): GuideBlock[] {
  const factors = ctx?.factors || [];
  const sampleCoefficients = ctx?.sampleCoefficients || [];
  const sampleResponseName = ctx?.sampleResponseName;

  if (factors.length === 0) {
    return [
      {
        type: 'text',
        text: 'Factors are mapped in order to coded symbols: A = first factor, B = second factor, C = third factor.',
      },
      {
        type: 'table',
        headers: ['Symbol', 'Meaning', 'Example'],
        rows: [
          ['A / B / C', 'Main (linear) effect', 'Effect of a single factor moving from center (0) to +1'],
          ['A*B', 'Interaction of A and B', 'Effect of A depends on the level of B'],
          ['A^2', 'Curvature (quadratic effect) of A', 'Non-linear curvature needed to locate an optimum'],
        ],
      },
      {
        type: 'text',
        text: 'Coded scale: -1 = Low level, 0 = Center level, +1 = High level.',
      },
    ];
  }

  const mappedFactors = factors.map((f, idx) => ({
    symbol: factorSymbol(f, idx),
    label: factorLabel(f),
    factor: f,
  }));
  const fA = mappedFactors[0];
  const fB = mappedFactors[1];
  const fC = mappedFactors[2];

  const decoderRows: string[][] = [
    [
      [fA?.symbol, fB?.symbol, fC?.symbol].filter(Boolean).join(' / ') || 'A / B / C',
      'Main (linear) effect',
      fA ? `${fA.symbol} = ${fA.label}` : 'Effect of the single factor',
    ],
  ];
  if (fA && fB) {
    decoderRows.push([
      `${fA.symbol}*${fB.symbol}`,
      `Interaction of ${fA.symbol} and ${fB.symbol}`,
      `Effect of ${fA.label} depends on ${fB.label}`,
    ]);
  }
  if (fA) {
    decoderRows.push([
      `${fA.symbol}^2`,
      `Curvature (quadratic effect) of ${fA.symbol}`,
      `Non-linear curvature of ${fA.label} (needed to locate an optimum)`,
    ]);
  }

  const blocks: GuideBlock[] = [
    {
      type: 'table',
      headers: ['Symbol', 'Factor', 'Low (-1)', 'Center (0)', 'High (+1)'],
      rows: mappedFactors.map((m) => [
        m.symbol,
        m.label,
        fmtLevel(m.factor.low),
        fmtLevel(m.factor.center),
        fmtLevel(m.factor.high),
      ]),
    },
    {
      type: 'table',
      headers: ['Symbol', 'Meaning', "Example with this project's factors"],
      rows: decoderRows,
    },
  ];

  const firstTerm =
    sampleCoefficients.find((c) => c.term !== 'Intercept' && c.coef != null) ??
    sampleCoefficients.find((c) => c.coef != null);

  if (firstTerm && firstTerm.coef != null) {
    const dir = Number(firstTerm.coef) >= 0 ? 'raises' : 'lowers';
    blocks.push({
      type: 'example',
      title: `Worked Example${sampleResponseName ? ` (${sampleResponseName})` : ''}`,
      text: `For term ${firstTerm.term} with coefficient ${Number(firstTerm.coef).toFixed(4)}: raising ${firstTerm.term} from the center (0) to its high level (+1) while holding other factors at their center ${dir} this response by about ${Math.abs(Number(firstTerm.coef)).toFixed(2)} (in the response's units).`,
    });
  }

  blocks.push({
    type: 'text',
    text: 'Coded scale: -1 = Low level, 0 = Center level, +1 = High level.',
  });

  return blocks;
}

export function buildStepAnalysisGuide(ctx?: StepAnalysisGuideContext): GuideContent {
  return {
    id: 'step-analysis',
    title: 'Step 13 · Analysis',
    intro:
      'Fit response models from your experimental runs, review overall Model Quality, and explore how each process factor affects each CQA.',
    whatToDo: [
      'Click "Fit All Responses" to fit models and verify Model Quality (Acceptable / Review Recommended).',
      'Use the Factor–Response Explorer tabs to see how Temperature, Cooling, or Equivalents shift each CQA.',
      'Check R², Adjusted R², Predicted R², and Lack of Fit p-value in ANOVA & Model Quality.',
      'Identify statistically significant factors (p < 0.05) and inspect coded coefficients and residuals.',
    ],
    tip: {
      text: 'If Model Quality shows Review Recommended, expand Advanced Model Diagnostics to check Predicted R² and Lack of Fit.',
    },
    pitfall: {
      text: 'Trusting predictions from a model marked Not Reliable without collecting additional runs.',
    },
    concepts: [
      { type: 'heading', text: 'How to read an analysis in six steps' },
      {
        type: 'steps',
        items: [
          { title: 'Is the model significant?', text: 'Check Model p: below 0.05 means the model explains real variation above noise.' },
          { title: 'Does it fit?', text: 'Check R² and Adjusted R²: higher is better and they should be reasonably close to each other.' },
          { title: 'Can it predict?', text: 'Check Predicted R²: it should be positive and within 0.20 of Adjusted R².' },
          { title: 'Is lack of fit acceptable?', text: 'Check LOF p: above 0.05 is desirable (meaning the model form fits; N/A when there is no pure-error variation).' },
          { title: 'Which terms matter?', text: 'Look for terms with small p-values (p < 0.05) and larger absolute coded coefficients.' },
          { title: 'Do the residuals look random?', text: 'Check that leftover errors show no obvious curve, funnel, or outlier pattern.' },
        ],
      },
      { type: 'heading', text: 'Main effects, interactions, curvature, and coded signs' },
      {
        type: 'paragraph',
        text: 'Because factors are analyzed in **coded units (−1 to +1)**, you can compare coefficient sizes directly on one scale. A **positive** sign means raising the factor from Low to High increases the response; a **negative** sign means it lowers the response. **Main effects** (A, B, C) show single-factor shifts, **interactions** (A*B) show where one factor depends on another, and **quadratic terms** (A^2) capture curvature.',
      },
      {
        type: 'paragraph',
        text: 'During **model reduction**, non-significant terms (p ≥ 0.05) may be removed one at a time to simplify the equation and improve Predicted R². However, follow **model hierarchy**: keep a non-significant lower-order main effect (e.g., A) if it is part of a significant interaction (A*B) or quadratic term (A^2).',
      },
      { type: 'heading', text: 'Residual checks in plain words' },
      {
        type: 'paragraph',
        text: 'A **residuals vs. predicted** plot should look like a random cloud around zero. A **normal probability plot** of residuals should fall roughly along a straight line. Clear curves, fans, or S-shapes mean the model is missing a term (such as curvature or an interaction) or that measurement variance changes with the response level.',
      },
    ],
    tabs: [
      {
        id: 'overview',
        label: 'Overview',
        blocks: [
          {
            type: 'text',
            text: 'ANOVA evaluates the contribution of individual factors, interactions and effects to the final quality target of the API.',
          },
          {
            type: 'card',
            title: 'Model fit',
            body: 'Indicates how well the model explains and predicts experimental results.',
          },
          {
            type: 'card',
            title: 'Main effects and interactions',
            body: 'A main effect is the individual impact of one factor on a response; an interaction is when the effect of one factor depends on the value of another factor.',
          },
          {
            type: 'callout',
            text: 'Factorial points help understand basic effects and interactions. Axial points help understand curvature. Center points help check the behaviour at the middle and estimate experimental variability.',
          },
        ],
      },
      {
        id: 'metrics',
        label: 'Model Quality Metrics',
        blocks: [
          {
            type: 'text',
            text: 'These four metrics show whether a fitted model is reliable enough to predict results and recommend optimal settings. Judge them together, never R² alone.',
          },
          {
            type: 'card',
            title: 'R² (Coefficient of Determination)',
            body: 'How much of the variation in the response the model explains for the data used to fit it. Example: R² = 0.95 means about 95% of the variation in the response is explained by the factors. Indicative ranges (not acceptance criteria): 0.90–1.00 excellent, 0.80–0.90 good, 0.60–0.80 moderate, below 0.60 weak. A high R² does not guarantee good predictions for new runs.',
          },
          {
            type: 'card',
            title: 'Adjusted R²',
            body: 'R² corrected for the number of model terms, so adding useless terms does not inflate it. Higher is better. It should be reasonably close to R². A large gap suggests unnecessary terms or over-fitting.',
          },
          {
            type: 'card',
            title: 'Predicted R² (Pred R²)',
            body: 'How well the model is expected to predict new experiments that were not used to fit it (leave-one-out / PRESS). Indicative: close to 1 strong, 0.80–0.99 generally strong, 0.50–0.80 moderate, 0–0.50 weak, negative = poor (the model predicts worse than just using the average). A negative value is a serious warning. A common rule of thumb is that Adj R² and Pred R² differ by less than 0.20.',
          },
          {
            type: 'card',
            title: 'RMSE (Root Mean Square Error)',
            body: "The typical size of the difference between measured and model-predicted values, in the response's own units. Lower is better. It must be judged against the response's units, range and specification: an RMSE of 2.5 may be fine for one response and unacceptable for another.",
          },
          {
            type: 'table',
            headers: ['Metric', 'What it checks', 'What we want'],
            rows: [
              ['R²', 'Fit to existing experimental data', 'Higher (closer to 1)'],
              ['Adjusted R²', 'Fit adjusted for number of terms', 'Higher and close to R²'],
              ['Predicted R²', 'Prediction of new runs (PRESS)', 'Higher, positive, within 0.20 of Adj R²'],
              ['RMSE', 'Typical prediction error in response units', 'Lower (small vs. spec range)'],
            ],
          },
          {
            type: 'bullets',
            title: 'Other Summary Table Columns',
            items: [
              { label: 'Adeq. Precision', text: 'Signal-to-noise ratio of the model (above 4 is generally desirable).' },
              { label: 'Model p', text: 'p-value of the overall model (below 0.05 means the model is statistically significant).' },
              {
                label: 'LOF p',
                text: 'Lack-of-fit p-value (above 0.05 is desirable, meaning the model form fits; N/A when there is no pure-error variation).',
              },
              { label: 'Verdict', text: 'Overall judgement for that response.' },
            ],
          },
          {
            type: 'text',
            text: 'Assess each response separately. A model can be excellent for impurities and poor for assay. Combine these metrics with residual diagnostics, lack-of-fit and confirmation runs before using a model to recommend manufacturing conditions.',
          },
          {
            type: 'callout',
            text: "If you see 'Simulated / illustrative data' or 'Suspiciously perfect fit', the values are auto-filled or noise-free (R² = 1, RMSE ≈ 0), so the statistics are not evidence of real model quality.",
          },
        ],
      },
      {
        id: 'anova',
        label: 'ANOVA Table',
        blocks: [
          {
            type: 'text',
            text: 'ANOVA splits the total variation in the response into the part explained by the model and the part left unexplained, then tests whether each part is bigger than random noise.',
          },
          {
            type: 'table',
            headers: ['Column', 'Meaning'],
            rows: [
              [
                'Source',
                'Where the variation comes from: Model (all terms together), each individual term, Residual (unexplained), Lack of Fit, Pure Error, Total.',
              ],
              ['Sum of Squares', 'The amount of variation attributed to that source.'],
              [
                'df (degrees of freedom)',
                'The number of independent pieces of information. One df per term, and the residual df shows how many runs are left to estimate error.',
              ],
              ['Mean Square', 'Sum of Squares divided by df. It is the variation per df.'],
              [
                'F-value',
                'Mean Square of the term divided by the Mean Square of the Residual. A large F means the term stands out clearly from noise.',
              ],
              [
                'p-value',
                'The probability of seeing an F this large if the term had no real effect. Below 0.05 is usually treated as significant; "<0.0001" means extremely small.',
              ],
              ['Significant (p < 0.05)', 'Yes means the term has a statistically detectable effect on the response.'],
            ],
          },
          {
            type: 'table',
            headers: ['Row', 'Meaning'],
            rows: [
              ['Model', 'The overall test. Significant means at least some factors really affect the response.'],
              [
                'A, B, C / A*B / A^2',
                'A, B, C: main (linear) effects of each factor. A*B, A*C, B*C: two-factor interactions (the effect of one factor depends on the level of another). A^2, B^2, C^2: quadratic terms (curvature, needed to find an optimum).',
              ],
              [
                'Residual',
                'Variation the model does not explain. Smaller is better. Residual df = number of runs - number of model terms.',
              ],
              [
                'Lack of Fit',
                'Tests whether the model form is adequate. Not significant (p > 0.05) is desirable. It is computed only when replicate runs (for example center points) vary; if they do not vary the table shows N/A.',
              ],
              [
                'Pure Error',
                'Run-to-run noise measured from replicates (center points). It is the baseline used by lack of fit.',
              ],
              ['Total (Cor Total)', 'Total variation around the mean.'],
            ],
          },
          {
            type: 'callout',
            text: 'N/A in F and p for Residual / Lack of Fit / Pure Error is expected, those rows are not tested. If Residual and Pure Error are both 0, the data has no noise (simulated or auto-filled) and the F-values and p-values are not meaningful.',
          },
        ],
      },
      {
        id: 'coefficients',
        label: 'Coefficients',
        blocks: [
          {
            type: 'text',
            text: 'Coefficients are the numbers in the model equation. Factors are in coded units (usually -1 to +1), so coefficients can be compared directly.',
          },
          {
            type: 'table',
            headers: ['Field', 'What it means'],
            rows: [
              ['Intercept', 'The predicted response at the center of the design (all coded factors = 0).'],
              [
                'Coefficient',
                'The change in the response when that coded factor moves from the center to +1, holding others at 0. The sign shows direction: positive raises the response, negative lowers it. Larger absolute value means a bigger effect.',
              ],
              ['Std. Error', 'Uncertainty of the coefficient estimate. Smaller is better.'],
              [
                '95% CI',
                'The range likely to contain the true coefficient. If the interval includes 0, the effect may not be real.',
              ],
              ['p-value / Significant', 'Whether the coefficient is statistically different from 0 (p < 0.05).'],
              [
                'VIF (Variance Inflation Factor)',
                'Checks overlap between terms. Close to 1 is ideal; about 5 or more suggests correlated terms; above 10 is a serious concern.',
              ],
            ],
          },
          {
            type: 'example',
            text: 'How the coded equation is used: Response = Intercept + (coefficient × coded factor) + ... Predictions should be made inside the studied factor range only.',
          },
        ],
      },
      {
        id: 'reading-abc',
        label: 'Reading A, B, C',
        blocks: buildReadingAbcBlocks(ctx),
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Factor–Response Explorer' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Response selector tabs',
            text: 'Switch between responses (e.g., API Chemical Assay, 2,4-Diisopropylphenol) to inspect 1D factor-vs-response curves and confidence bands.',
          },
        ],
      },
      { type: 'heading', text: 'ANOVA & Model Quality Card' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Summary Across All Responses',
            text: 'Shows R², Adj R², Pred R², Adeq. Precision, Model p, LOF p, and Verdict (Good, Acceptable, or Poor) for every response.',
          },
          {
            label: 'Per-response detail',
            text: 'Shows 4 top KPI tiles (R², Adj R², Pred R², RMSE), 1. Fit Statistics, 2. ANOVA Table, 3. Coefficients (Coded Factors), and the Model Equation & conclusion.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — API Chemical Assay (Y1) Quadratic Model',
        setup:
          'In Reaction Optimization & Isomer Control DoE, the fitted quadratic model for Y1 (API Chemical Assay) reports:',
        steps: [
          'Coded main-effect coefficients: **A (Reaction Temperature) = -0.3285**, **B (End Cooling Temperature) = -0.2773**, **C (Propylene Dosing Equivalents) = +0.3055** (all p < 0.0001).',
          'Note: The demo dataset has zero replicate noise (**R² = 1, RMSE ≈ 0**), so it displays the **Simulated / illustrative data** warning badge.',
        ],
        result:
          'Lower Reaction Temperature and End Cooling Temperature combined with higher Propylene Equivalents raise predicted Assay; confirmation runs are required to verify with real lab noise.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Judge R², Adjusted R², Predicted R², and RMSE together.',
          'Check RMSE against the response’s units and specification range.',
        ],
        donts: [
          'Trust a high R² alone when Predicted R² is low or negative.',
          'Remove terms blindly just to chase a higher R², or extrapolate outside the tested factor ranges.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'What if Predicted R² is negative?',
            a: 'A negative Predicted R² means the model predicts new runs worse than using the simple average—usually due to over-fitting or too many non-significant terms.',
          },
          {
            q: 'What if lack of fit is significant?',
            a: 'A significant LOF (p < 0.05) means the current model form misses real curvature or an interaction. Try adding quadratic/interaction terms or checking for outlier runs.',
          },
          {
            q: 'What if no factor is significant?',
            a: 'Possible reasons include factor ranges that were too narrow, high analytical/process noise, or testing the wrong factors. Revisit your Step 8 operating ranges.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'ANOVA', meaning: 'Analysis of Variance — splits total variation into model-explained and residual (unexplained) parts.' },
          { term: 'p-value', meaning: 'Probability of seeing an F-value this large by chance if the term had no real effect (< 0.05 is typically significant).' },
          { term: 'Coefficient', meaning: 'Coded multiplier in the model equation showing direction and magnitude of a term.' },
          { term: 'Residual', meaning: 'Difference between the observed value and the model-predicted value.' },
          { term: 'Lack of fit', meaning: 'Test comparing model error against pure replicate error (p > 0.05 is desirable).' },
          { term: 'PRESS', meaning: 'Prediction Error Sum of Squares — leave-one-out error used to compute Predicted R².' },
          { term: 'Adequate precision', meaning: 'Signal-to-noise ratio comparing predicted range to average prediction error (> 4 is desirable).' },
          { term: 'Model reduction', meaning: 'Removing non-significant terms step by step to simplify the model and improve prediction.' },
          { term: 'Hierarchy', meaning: 'Keeping lower-order main effects when they participate in a significant interaction or quadratic term.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 14 Optimize',
        text: 'Use the Prediction Profiler and optimizer to find factor settings that meet all CQA goals.',
      },
    ],
  };
}

export const STEP_ANALYSIS_GUIDE: GuideContent = buildStepAnalysisGuide();
