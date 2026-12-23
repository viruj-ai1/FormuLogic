export type ImportGuideKey = 'fmea' | 'cqa';

export interface ImportGuideDef {
  key: ImportGuideKey;
  title: string;
  whatItDoes: string;
  whyEffective: string[];
}

export const IMPORT_GUIDES: Record<ImportGuideKey, ImportGuideDef> = {
  fmea: {
    key: 'fmea',
    title: 'Why import factors from FMEA?',
    whatItDoes:
      'Pulls the high-risk parameters (CPPs/CMAs) identified in Step 6 · FMEA Risk Assessment for this unit operation, along with their operating ranges.',
    whyEffective: [
      'Saves experimental runs: focuses your DoE matrix only on parameters that carry real risk, instead of wasting runs on low-risk variables.',
      'Maintains QbD traceability: links every DoE factor directly back to its FMEA risk score and rationale for regulatory audits.',
      'Prevents manual re-entry: automatically populates factor names, units, and ranges so you can move straight to designing the matrix.',
    ],
  },
  cqa: {
    key: 'cqa',
    title: 'Why import responses from CQAs?',
    whatItDoes:
      'Pulls the Critical Quality Attributes (CQAs) derived in Step 4, pre-filling their optimization goals, units, and scientific justification.',
    whyEffective: [
      'Aligns lab tests with patient quality: ensures every DoE response directly measures a CQA tied to safety, efficacy, or specification limits.',
      'Pre-fills goals & priorities: automatically sets optimization directions (Maximize / Minimize) and severity-based weighting for optimization.',
      'Keeps reports consistent: eliminates duplicate typing and keeps CQA names, units, and justifications aligned through to the final QA/RA report.',
    ],
  },
};
