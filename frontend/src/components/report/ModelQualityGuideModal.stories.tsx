import React from 'react';
import { AnovaAndModelQualitySection } from './ReportSections';
import type { ReportAnovaSection, ReportFactor, ReportModelQuality } from '../../types/report';

const sampleFactors: ReportFactor[] = [
  { code: 'A', name: 'Reaction Temperature', unit: '°C', type: 'Continuous', low: 60, center: 75, high: 90 },
  { code: 'B', name: 'End Cooling Temperature', unit: '°C', type: 'Continuous', low: 5, center: 15, high: 25 },
  { code: 'C', name: 'Dosing Equivalents', unit: 'eq', type: 'Continuous', low: 1.0, center: 1.2, high: 1.4 },
];

const sampleModels: ReportModelQuality[] = [
  {
    response: 'Y1',
    response_name: 'Assay',
    unit: '% w/w',
    model_type: 'Quadratic',
    r2: 0.94,
    adj_r2: 0.90,
    pred_r2: 0.81,
    adequate_precision: 11.4,
    model_p_value: 0.0004,
    lack_of_fit_p: 0.32,
    cv_percent: 0.43,
    rmse: 0.42,
    verdict: 'Good',
    warnings: [],
  },
];

const sampleAnova: ReportAnovaSection[] = [
  {
    response_code: 'Y1',
    response_name: 'Assay',
    unit: '% w/w',
    model_type: 'Quadratic',
    rows: [
      { source: 'Model', ss: 12.4, df: 3, ms: 4.13, f: 23.4, p: 0.0004 },
      { source: 'Residual', ss: 1.06, df: 6, ms: 0.176, f: null, p: null },
    ],
    coefficients: [
      { term: 'Intercept', coef: 98.2, std_err: 0.15, ci_low: 97.8, ci_high: 98.6, t: 654, p: 0.0001, vif: null, significant: true },
      { term: 'A', coef: -0.3285, std_err: 0.11, ci_low: -0.59, ci_high: -0.06, t: -2.98, p: 0.024, vif: 1.0, significant: true },
    ],
    equation: '98.2 - 0.3285 * A',
    interpretation: 'Factor A has a statistically significant negative effect on Assay.',
    conclusion: 'Model is significant (p = 0.0004) and fit for prediction.',
  },
];

/**
 * Interactive story demonstrating:
 * 1. "Guide" button next to "5. ANOVA and Model Quality" opens Tab 1.
 * 2. Info icons next to "1. Fit Statistics", "2. ANOVA Table", and "3. Coefficients (Coded Factors)"
 *    open Tabs 1, 2, and 3 respectively.
 * 3. Guide triggers and modal carry `no-print` so they are hidden in print/PDF.
 */
export const ModelQualityGuideStory: React.FC = () => (
  <AnovaAndModelQualitySection
    models={sampleModels}
    anova={sampleAnova}
    factors={sampleFactors}
    validationGateEnabled={false}
  />
);
