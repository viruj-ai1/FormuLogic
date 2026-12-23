export type SeverityRating = 1 | 2 | 3 | 4 | 5;

export interface SeverityLevelDef {
  value: SeverityRating;
  label: string;
  meaning: string;
}

export interface SeverityGuideContent {
  title: string;
  intro: string;
  levels: SeverityLevelDef[];
  examples: string[];
  tips: string[];
}

export const SEVERITY_GUIDE_CONTENT: SeverityGuideContent = {
  title: 'Severity: how serious is the impact if this CQA goes out of spec?',
  intro:
    'Severity rates how seriously patient safety, efficacy or product quality would be affected if this CQA falls outside its acceptance criteria. Rate the consequence, not how likely it is to happen.',
  levels: [
    {
      value: 1,
      label: 'Very Low',
      meaning: 'Negligible impact on safety or efficacy. A minor appearance or process-only concern.',
    },
    {
      value: 2,
      label: 'Low',
      meaning: 'Slight impact. Unlikely to affect clinical performance.',
    },
    {
      value: 3,
      label: 'Moderate',
      meaning:
        'Noticeable quality impact. May affect processability or stability, but is not a direct patient safety hazard.',
    },
    {
      value: 4,
      label: 'High',
      meaning: 'Significant impact on efficacy, stability or regulatory compliance.',
    },
    {
      value: 5,
      label: 'Critical',
      meaning: 'Direct, serious impact on patient safety or efficacy.',
    },
  ],
  examples: [
    'API Chemical Assay: often rated 5 for a narrow-therapeutic-index drug.',
    'A toxic impurity such as 2,4-Diisopropylphenol: often rated 5 for toxicology and safety.',
  ],
  tips: [
    'Base the rating on the scientific justification, and write that reasoning in the "Scientific Justification" field.',
    'Severity is about consequence only. Likelihood and detectability are assessed later in Risk Assessment (FMEA).',
    'Higher severity means the CQA needs tighter control.',
  ],
};
