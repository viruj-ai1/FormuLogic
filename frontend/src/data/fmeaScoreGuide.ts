export type FmeaScoreKey = 'S' | 'O' | 'D' | 'RPN';

export interface FmeaScoreLevelDef {
  value: 1 | 2 | 3 | 4 | 5;
  label: string;
  meaning: string;
}

export interface FmeaScoreGuideDef {
  key: FmeaScoreKey;
  title: string;
  intro: string;
  levels?: FmeaScoreLevelDef[];
  extraNote?: string;
  tips: string[];
}

const COMMON_TIPS: string[] = [
  'Write your reasoning in "Documented Rationale", especially for the scores that raise the RPN.',
  'Score the parameter you selected, for the unit operation you selected.',
  'Higher S, O or D all push the RPN up, so re-check a score if it feels extreme.',
];

export const FMEA_SCORE_GUIDES: Record<FmeaScoreKey, FmeaScoreGuideDef> = {
  S: {
    key: 'S',
    title: 'Severity: how serious is the effect if this parameter goes wrong?',
    intro:
      'Rate how seriously patient safety, efficacy or product quality would be affected if this parameter deviates and the CQA goes out of spec. Rate the consequence, not how likely it is.',
    levels: [
      {
        value: 1,
        label: 'Very Low',
        meaning: 'Negligible effect on quality, safety or efficacy.',
      },
      {
        value: 2,
        label: 'Low',
        meaning: 'Slight effect. Unlikely to affect clinical performance.',
      },
      {
        value: 3,
        label: 'Moderate',
        meaning:
          'Noticeable quality effect. May affect processability or stability, but not a direct safety hazard.',
      },
      {
        value: 4,
        label: 'High',
        meaning: 'Significant effect on efficacy, stability or regulatory compliance.',
      },
      {
        value: 5,
        label: 'Critical',
        meaning: 'Direct, serious effect on patient safety or efficacy.',
      },
    ],
    tips: COMMON_TIPS,
  },
  O: {
    key: 'O',
    title: 'Occurrence: how likely is it that this parameter will deviate or fail?',
    intro:
      'Rate how often this parameter is likely to move outside its acceptable range, based on process knowledge, equipment capability and historical data.',
    levels: [
      {
        value: 1,
        label: 'Very Unlikely',
        meaning: 'Tightly controlled with a proven track record. Deviation is practically never seen.',
      },
      {
        value: 2,
        label: 'Unlikely',
        meaning: 'Rarely deviates. Good control and strong supporting data.',
      },
      {
        value: 3,
        label: 'Possible',
        meaning: 'Occasional deviation expected. Control is adequate but not proven over many batches.',
      },
      {
        value: 4,
        label: 'Likely',
        meaning: 'Deviation is seen regularly. Limited control or limited data.',
      },
      {
        value: 5,
        label: 'Very Likely',
        meaning:
          'Frequent deviation expected, or the parameter is hard to control or not yet understood.',
      },
    ],
    tips: COMMON_TIPS,
  },
  D: {
    key: 'D',
    title: 'Detectability: how likely are we to catch a problem before it reaches the patient?',
    intro:
      'Rate how well your current controls (in-process checks, sensors, tests, alarms) would detect a deviation or its effect before the batch moves on. Note that the scale runs the opposite way: a HIGHER score means it is HARDER to detect.',
    levels: [
      {
        value: 1,
        label: 'Almost Certain to Detect',
        meaning: 'Automatic or continuous monitoring will catch it. Failure is obvious.',
      },
      {
        value: 2,
        label: 'High Chance to Detect',
        meaning: 'Reliable in-process test or alarm catches it quickly.',
      },
      {
        value: 3,
        label: 'Moderate Chance',
        meaning: 'Detected by routine sampling or testing, but only after some delay.',
      },
      {
        value: 4,
        label: 'Low Chance',
        meaning: 'Only found by occasional or end-of-process testing.',
      },
      {
        value: 5,
        label: 'Almost Impossible to Detect',
        meaning: 'No practical control. It would likely be found only after release or by the patient.',
      },
    ],
    tips: COMMON_TIPS,
  },
  RPN: {
    key: 'RPN',
    title: 'RPN: Risk Priority Number',
    intro:
      'RPN = S × O × D. It ranges from 1 to 125 on this 1–5 scale. A higher RPN means a higher priority for control or study. Use RPN together with scientific evidence and uncertainty, because RPN is not the only deciding factor (ICH Q9(R1)).',
    extraNote:
      'The Risk Priority Decision is your documented judgement, supported by the rationale you enter.',
    tips: COMMON_TIPS,
  },
};
