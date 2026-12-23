export type StatsGuideTabId = 'fit-statistics' | 'anova' | 'coefficients';

export interface StatsGuideEntry {
  term: string;
  meaning: string;
  desirable?: string;
  /** Optional key used to hide rows that are not present on the current page. */
  matchSource?: string;
}

export interface StatsGuideSection {
  heading?: string;
  showDesirableColumn?: boolean;
  items: StatsGuideEntry[];
}

export interface StatsGuideTab {
  id: StatsGuideTabId;
  /** Short label shown in the tab bar. */
  tabLabel: string;
  /** Full table name shown in the modal title ("Guide: <table name>"). */
  tableTitle: string;
  sections: StatsGuideSection[];
}

export const STATS_GUIDE_TABS: StatsGuideTab[] = [
  {
    id: 'fit-statistics',
    tabLabel: 'Fit Statistics',
    tableTitle: 'Fit Statistics',
    sections: [
      {
        heading: 'Model quality metrics',
        showDesirableColumn: true,
        items: [
          {
            term: 'R² (R-Squared)',
            meaning: 'Shows how much of the response variation is explained by the model.',
            desirable: 'Closer to 1',
          },
          {
            term: 'Adjusted R²',
            meaning:
              'Shows how well the model explains the response after accounting for the number of factors and terms used.',
            desirable: 'Closer to 1',
          },
          {
            term: 'Predicted R²',
            meaning:
              'Shows how accurately the model is expected to predict results for new experimental data.',
            desirable: 'Closer to 1; Adjusted R² − Predicted R² should be less than 0.2',
          },
          {
            term: 'RMSE',
            meaning:
              'Measures the average size of prediction errors; lower values indicate better prediction accuracy.',
            desirable: 'Lower',
          },
          {
            term: 'Adequate Precision',
            meaning:
              'Measures whether the model has a sufficiently strong signal compared to background noise.',
            desirable: 'Greater than 4',
          },
          {
            term: 'CV % (Coefficient of Variation)',
            meaning:
              'Shows the relative variation in experimental results compared to their average.',
            desirable: 'Lower',
          },
          {
            term: 'Model p-value',
            meaning:
              'Indicates whether the overall model has a statistically significant relationship with the response.',
            desirable: 'Less than 0.05',
          },
          {
            term: 'Lack-of-Fit p-value',
            meaning:
              'Checks whether the model fails to adequately represent the experimental data.',
            desirable: '0.05 or greater',
          },
          {
            term: 'Verdict',
            meaning:
              'Gives an overall indication of whether the model meets the selected quality criteria.',
            desirable: 'Pass',
          },
        ],
      },
      {
        heading: 'Model summary terms',
        items: [
          {
            term: 'Quadratic Model',
            meaning:
              'A regression model that includes individual factors, their interactions and squared terms to capture curved relationships.',
          },
          {
            term: 'n',
            meaning: 'Total number of experimental observations or runs used to build the model.',
          },
          {
            term: 'Terms',
            meaning: 'Total number of regression terms in the model, excluding the intercept.',
          },
          {
            term: 'Residual df',
            meaning:
              'Degrees of freedom remaining for estimating unexplained variation after fitting the model.',
          },
          {
            term: 'PRESS (Predicted Residual Error Sum of Squares)',
            meaning:
              'Measures prediction errors using observations excluded from individual model-fitting calculations.',
          },
        ],
      },
    ],
  },
  {
    id: 'anova',
    tabLabel: 'ANOVA',
    tableTitle: 'ANOVA Table',
    sections: [
      {
        heading: 'Table columns',
        items: [
          {
            term: 'ANOVA',
            meaning:
              'A statistical method used to determine which factors significantly affect the response.',
          },
          {
            term: 'Source',
            meaning:
              'Identifies the factor, interaction or error contributing to the response variation.',
          },
          {
            term: 'Sum of Squares (SS)',
            meaning: 'Measures how much variation in the response is associated with a particular source.',
          },
          {
            term: 'df (Degrees of Freedom)',
            meaning:
              'The number of independent pieces of information available for estimating variation.',
          },
          {
            term: 'Mean Square (MS)',
            meaning:
              'The average variation, calculated as Sum of Squares divided by Degrees of Freedom.',
          },
          {
            term: 'F-value',
            meaning:
              'Compares the variation explained by a term against the unexplained experimental variation.',
          },
          {
            term: 'p-value',
            meaning:
              'Indicates whether an observed effect is statistically significant or could have occurred by chance.',
          },
          {
            term: 'Significant (p < 0.05)',
            meaning:
              'Indicates whether a factor or model term has a statistically significant effect on the response.',
          },
        ],
      },
      {
        heading: 'Sources (rows)',
        items: [
          {
            term: 'Model',
            meaning: 'The combined effect of all terms included in the regression model.',
            matchSource: 'Model',
          },
          {
            term: 'A, B, C',
            meaning: 'The individual effects of the selected experimental factors.',
            matchSource: 'main_effects',
          },
          {
            term: 'A × B, A × C, B × C',
            meaning: 'The combined effect of two factors on the response.',
            matchSource: 'interactions',
          },
          {
            term: 'A², B², C²',
            meaning:
              'Quadratic effects that help identify curved relationships between factors and response.',
            matchSource: 'quadratics',
          },
          {
            term: 'Residual',
            meaning:
              'The difference between actual experimental results and model-predicted results.',
            matchSource: 'Residual',
          },
          {
            term: 'Lack of Fit',
            meaning:
              'The portion of residual error caused by the model not adequately fitting the experimental data.',
            matchSource: 'Lack of Fit',
          },
          {
            term: 'Pure Error',
            meaning:
              'Variation between repeated experiments performed under the same conditions.',
            matchSource: 'Pure Error',
          },
          {
            term: 'Total',
            meaning: 'The overall variation present in the experimental response data.',
            matchSource: 'Total',
          },
        ],
      },
    ],
  },
  {
    id: 'coefficients',
    tabLabel: 'Coefficients',
    tableTitle: 'Coefficients (Coded Factors)',
    sections: [
      {
        items: [
          {
            term: 'Term',
            meaning:
              'Identifies the factor, interaction or quadratic term included in the regression equation.',
          },
          {
            term: 'Coefficient',
            meaning:
              'Indicates how much and in which direction a term influences the predicted response.',
          },
          {
            term: 'Intercept',
            meaning: 'The predicted response when all coded factors are zero.',
          },
          {
            term: 'Standard Error (Std. Error)',
            meaning: 'Measures the uncertainty in the estimated regression coefficient.',
          },
          {
            term: '95% CI (Confidence Interval)',
            meaning:
              'A range within which the actual coefficient is expected to lie with 95% confidence.',
          },
          {
            term: 'p-value',
            meaning:
              'Indicates whether the individual term has a statistically significant effect or could be due to chance.',
          },
          {
            term: 'VIF (Variance Inflation Factor)',
            meaning:
              'Checks whether factors are highly correlated with each other, which can affect coefficient reliability. Desirable: close to 1, preferably below 5.',
          },
          {
            term: 'Significant',
            meaning:
              'Indicates whether the individual regression term has a statistically significant effect on the response.',
          },
          {
            term: 'Coded Factors',
            meaning: 'Factor values converted to a common scale, usually −1, 0 and +1.',
          },
        ],
      },
    ],
  },
];
