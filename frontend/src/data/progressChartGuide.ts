export type ResponseGoalDirection = 'maximize' | 'minimize' | 'target';

export type ProgressGuideIconName =
  | 'target'
  | 'line-chart'
  | 'book-open'
  | 'trending-up'
  | 'compass'
  | 'lightbulb';

export interface ProgressGuideSection {
  id: string;
  title: string;
  icon: ProgressGuideIconName;
  summary?: string;
  bullets?: string[];
}

export const PROGRESS_CHART_PURPOSE: ProgressGuideSection = {
  id: 'purpose',
  title: 'Purpose of this graph',
  icon: 'target',
  summary:
    'This graph shows whether each optimization round is getting you closer to your target. It tracks the best result found in each round for the response you choose, so you can see whether the process is improving, levelling off or getting worse, and decide whether to run another round, stop, or change the settings.',
};

export function getHowToReadSection(hasGoalOrSpecLines: boolean): ProgressGuideSection {
  const bullets = [
    'Horizontal axis: Round 1, 2, 3… Each round is one cycle of optimization (suggest settings, run or predict, save the results).',
    'Vertical axis: the value of the response you selected in the dropdown, in its own unit (for example, API Chemical Assay in %).',
    'Each dot: the best observed (or predicted) value in that round.',
    'The line joining the dots: the trend across rounds.',
  ];

  if (hasGoalOrSpecLines) {
    bullets.push(
      'Goal or specification lines: your target and your acceptable limits. The closer the dots are to the goal and the more they stay inside the limits, the better.'
    );
  }

  return {
    id: 'how-to-read',
    title: 'How to read the graph',
    icon: 'line-chart',
    bullets,
  };
}

export function getTermsSection(goal: ResponseGoalDirection): ProgressGuideSection {
  const bestRule =
    goal === 'minimize'
      ? 'For this response (minimize goal), the best value in a round is the lowest value.'
      : 'For this response, the best value in a round is the highest value.';

  return {
    id: 'terms',
    title: 'Terms explained',
    icon: 'book-open',
    bullets: [
      'Round: one saved optimization cycle.',
      `Best observed value: the best real lab result measured in that round. ${bestRule}`,
      'Predicted value: the value the model expects when no lab result is available yet. The graph shows predicted values only for rounds with no observed result.',
      'Response: a quality measure you are optimizing, such as Assay, Yield or Impurity. Use the dropdown to switch between responses.',
      'Goal: the target you want to reach (maximize, minimize or hit a target value).',
      'Specification limits: the lowest and highest values that are acceptable for quality.',
      'Pareto trade-off: improving one response can make another worse. The Pareto view shows the best compromises.',
      'Optimization log: the step-by-step record of what each round tried.',
      'Saved rounds / Round history: the stored list of earlier rounds you can reopen and compare.',
    ],
  };
}

export function getTrendMeaningSection(goal: ResponseGoalDirection): ProgressGuideSection {
  const isMinimize = goal === 'minimize';
  const improvingBullet = isMinimize
    ? 'Falling toward the goal (minimize goal): the optimization is working.'
    : 'Rising toward the goal (maximize goal): the optimization is working.';
  const worseningBullet = isMinimize
    ? 'Rising: the best result in that round was higher (worse) than before. This can happen when a round explores new settings, when a trade-off with another response is being balanced, or when the round’s value is predicted instead of measured. A rise is not automatically an error, but it should be reviewed.'
    : 'Dropping: the best result in that round was lower (worse) than before. This can happen when a round explores new settings, when a trade-off with another response is being balanced, or when the round’s value is predicted instead of measured. A drop is not automatically an error, but it should be reviewed.';

  return {
    id: 'trend-meaning',
    title: 'What the trend means',
    icon: 'trending-up',
    bullets: [
      improvingBullet,
      'Flat: the process may be close to its best. Check the goal and limits before deciding to stop.',
      worseningBullet,
      'Remember that one response can look worse while others improve. Check the other responses and the Pareto trade-off.',
    ],
  };
}

export const PROGRESS_CHART_NEXT_STEPS: ProgressGuideSection = {
  id: 'next-steps',
  title: 'What to do next',
  icon: 'compass',
  bullets: [
    'Compare against the goal and spec limits.',
    'Open the round with the biggest change and review its settings in the log.',
    'Check the other responses with the dropdown.',
    'If results keep getting worse, run another round or review the model validation.',
  ],
};

export const PROGRESS_CHART_TIPS: ProgressGuideSection = {
  id: 'tips',
  title: 'Quick tips',
  icon: 'lightbulb',
  bullets: [
    'Use the dropdown to view each response separately.',
    'Hover over a dot to see its exact value.',
    'Rounds with no observed data show predicted values.',
  ],
};
