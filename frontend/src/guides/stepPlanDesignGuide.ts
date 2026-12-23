import type { GuideContent } from './types';

export const STEP_PLAN_DESIGN_GUIDE: GuideContent = {
  id: 'step-plan-design',
  title: 'Step 10 · Plan & Design',
  intro:
    'Choose your chemistry goal in Part A (Screening, Understanding, or Optimization) and pick the lab run plan in Part B that fits your safety limits and schedule.',
  whatToDo: [
    'Pick "Optimization / Optimal Conditions" if you expect yield or purity to peak and then drop.',
    'Toggle split-run blocking if runs span multiple days, reagent lots, or instruments.',
    'Use Box-Behnken (BBD) or Face-Centered CCD if extreme corner combinations are unsafe.',
  ],
  tip: {
    text: 'Center-point replicates are your built-in insurance policy—they measure lab reproducibility and catch curvature.',
  },
  pitfall: {
    text: 'Running a 2-level screening design when you actually need to locate a curved peak.',
  },
  concepts: [
    { type: 'heading', text: 'How DoE studies usually progress' },
    {
      type: 'paragraph',
      text: 'A typical QbD campaign progresses in four stages: **screen** many candidate factors in few runs to find the active ones, **characterize** the important few to measure main effects and interactions, **optimize** with curvature to map the design space, and **confirm robustness** around the optimum.',
    },
    { type: 'heading', text: 'Key experimental design principles' },
    {
      type: 'paragraph',
      text: '**Replicates** repeat identical factor combinations so the software can measure pure run-to-run lab noise. Without replicates, you cannot separate real lack-of-fit from random analytical variation.',
    },
    {
      type: 'paragraph',
      text: '**Center points** place all continuous factors at their middle (0) level; **3 to 5 center-point replicates** are common. They check whether the response bends (curvature) and estimate experimental variability.',
    },
    {
      type: 'paragraph',
      text: '**Randomization** shuffles the run order so gradual drifts (catalyst aging, instrument drift, ambient changes) do not masquerade as a factor effect.',
    },
    {
      type: 'paragraph',
      text: '**Blocking** groups runs performed on different days, reagent lots, or instruments into blocks. This removes day-to-day or batch-to-batch shifts from the factor estimates.',
    },
    { type: 'heading', text: 'Model types in plain words' },
    {
      type: 'bullets',
      items: [
        {
          label: 'Linear',
          text: 'Main effects only (A, B, C). Supported by screening designs such as Plackett-Burman and Fractional Factorial.',
        },
        {
          label: 'Interaction (2FI)',
          text: 'Main effects plus two-factor interactions (A*B, A*C, B*C). Supported by Full Factorial and higher-resolution Fractional Factorial.',
        },
        {
          label: 'Quadratic',
          text: 'Adds curved squared terms (A^2, B^2, C^2), needed for optimization. Supported by CCD, Box-Behnken, and DSD (curvature detection).',
        },
      ],
    },
    { type: 'heading', text: 'Run-count formulas' },
    {
      type: 'formula',
      label: 'Full Factorial',
      expression: 'Runs = 2^k',
      note: '2 factors at 2 levels → 2² = 4 runs (excluding center points).',
    },
    {
      type: 'formula',
      label: 'Fractional Factorial',
      expression: 'Runs = 2^(k−p)',
      note: '4 factors, half-fraction → 2⁴⁻¹ = 8 runs (excluding center points).',
    },
    {
      type: 'formula',
      label: 'Definitive Screening Design (DSD)',
      expression: 'Runs = 2k + 1',
      note: '5 factors → 2(5) + 1 = 11 runs (excluding additional center points).',
    },
    {
      type: 'formula',
      label: 'Central Composite Design (CCD)',
      expression: 'Runs = 2^k + 2k + center points',
      note: '3 factors with 3 center points → 8 + 6 + 3 = 17 runs.',
    },
    {
      type: 'formula',
      label: 'Box-Behnken Design (BBD)',
      expression: 'Runs = 2k(k−1) + center points',
      note: '3 factors with 3 center points → 2(3)(2) + 3 = 15 runs.',
    },
    { type: 'heading', text: 'Typical guidance by factor count and goal (not a strict rule)' },
    {
      type: 'table',
      headers: ['Number of factors & goal', 'Typical design choice'],
      rows: [
        ['2 to 4 factors · Characterization', 'Full Factorial'],
        ['5 or more factors · Screening', 'Fractional Factorial, Plackett-Burman, or DSD'],
        ['2 to 5 important factors · Optimization', 'CCD or Box-Behnken'],
        ['Categorical factors, constraints, or irregular regions', 'D-optimal / I-optimal'],
        ['Hard-to-change factors', 'Split-plot'],
        ['Blends adding up to 100 %', 'Mixture Design'],
      ],
    },
  ],
  tabs: [
    {
      id: 'objectives',
      label: 'Objectives',
      blocks: [
        {
          type: 'card',
          title: 'Screening',
          body: 'Test many factors in few runs to find out which ones really affect the responses. Test case: when we are not aware of the effects of factors on responses.',
        },
        {
          type: 'card',
          title: 'Characterization',
          body: 'Study a smaller set of important factors to measure their main effects and interactions. Test case: when we already know the key factors and want to understand how they affect responses, alone and together.',
        },
        {
          type: 'card',
          title: 'Optimization',
          body: 'Find the best factor settings and map the design space, including curved (non-linear) effects. Test case: when the most important factors are known and we want to hit a target like 98 % yield or NMT 1 % impurity.',
        },
        {
          type: 'card',
          title: 'Robustness',
          body: 'Test whether the process still meets specification when factors vary slightly, as in normal operation or scale-up. Test case: after the optimum is found, to confirm that small drifts do not break quality.',
        },
        {
          type: 'card',
          title: 'Mixture',
          body: 'Used when the factors are proportions of components that add up to 100 %. Test case: when we are changing the blend ratio of components, not independent amounts.',
        },
        {
          type: 'card',
          title: 'Custom',
          body: 'Used when you define the design yourself because none of the standard types fit.',
        },
      ],
    },
    {
      id: 'screening-designs',
      label: 'Screening Designs',
      blocks: [
        {
          type: 'card',
          title: 'Full Factorial',
          body: 'Tests every possible combination of low and high factor levels. Example: 2 factors (temperature, stirring speed) × 2 levels = 2² = 4 experiments, excluding center points. Purpose: understand individual effects and interactions. Limit: run count grows quickly (2^k) as factors increase.',
        },
        {
          type: 'card',
          title: 'Fractional Factorial',
          body: 'Tests only a selected fraction of all combinations. Example: 4 factors with 2 levels = 2⁴⁻¹ = 8 experiments instead of 16, excluding center points. Purpose: screen multiple factors while reducing the number of experiments. Limit: confounds (aliases) some effects with others.',
        },
        {
          type: 'card',
          title: 'Plackett-Burman',
          body: 'Uses a pre-defined experimental matrix to study many factors with a relatively small number of experiments. Example: 7 factors would need 2⁷ = 128 runs for a full factorial, so a predefined +1/−1 pattern is used instead (12 runs). Run sizes are multiples of 4. Limit: for screening main effects only and does not estimate interactions well.',
        },
        {
          type: 'table',
          headers: ['Factors', 'Runs'],
          rows: [
            ['7', '8'],
            ['11', '12'],
            ['15', '16'],
            ['19', '20'],
          ],
        },
        {
          type: 'card',
          title: 'Definitive Screening Design (DSD)',
          body: 'Uses three levels (low, middle, high) to identify important factors and detect non-linear effects. Example: 5 factors, 2k + 1 = 2(5) + 1 = 11 runs, excluding additional center points. Purpose: identify important factors and detect curvature without needing a separate optimization study initially. Limit: handles curvature but needs more runs than a 2-level screening design.',
        },
      ],
    },
    {
      id: 'optimization-designs',
      label: 'Optimization Designs',
      blocks: [
        {
          type: 'card',
          title: 'Central Composite Design (CCD)',
          body: 'Combines factorial points, axial points and center points to study how factors affect responses. Example: 3 factors, 2³ + 2(3) + 3 = 17 runs (8 factorial, 6 axial, 3 center). Purpose: understand non-linear relationships and find optimal factor combinations. Limit: axial points may fall beyond the Low/High range, so check they are safe (or use face-centered CCD).',
        },
        {
          type: 'card',
          title: 'Box-Behnken Design (BBD)',
          body: 'Uses three levels and tests combinations of factors without testing all factors at their extreme levels simultaneously. Example: 3 factors, 2k(k−1) + 3 = 2(3)(2) + 3 = 15 runs. Purpose: optimize process parameters while avoiding extreme combinations of factor levels. Limit: avoids the extreme corners but does not include corner runs.',
        },
        {
          type: 'callout',
          text: 'That is why designs like CCD and Box-Behnken are used: they help identify the curvature and optimize process parameters.',
        },
      ],
    },
    {
      id: 'special-designs',
      label: 'Special Designs',
      blocks: [
        {
          type: 'card',
          title: 'D-optimal / I-optimal',
          body: 'Selects the most useful experimental combinations based on the factors, constraints, statistical model and available budget. Example: 3 factors with solvent type having categorical levels (heptane or toluene), 14 runs (user-defined run budget). Purpose: improve on standard designs when they are unsuitable. D-optimal focuses on accurately estimating model coefficients; I-optimal focuses on reducing prediction uncertainty across the design space. Limit: optimal designs are model-based and require a stated model and run budget.',
        },
        {
          type: 'card',
          title: 'Split-plot',
          body: 'Used when certain factors are difficult or expensive to change between experiments; it divides experiments into whole plots and sub-plots. Total runs depend on the number of whole plots, sub-plots and selected design settings. Purpose: design experiments around practical manufacturing limitations while accounting for restricted randomization. Limit: requires identifying the hard-to-change factors upfront.',
        },
        {
          type: 'card',
          title: 'Mixture Design',
          body: 'Used when factors represent components of a mixture whose proportions must add up to 100 %. Example: heptane 40 %, acetate 30 %, ethanol 30 %. Total runs depend on the mixture constraints and selected design settings. Purpose: find the optimal combination of ingredients or solvents to achieve the desired product quality and performance. Limit: mixture components must add up to 100 %.',
        },
      ],
    },
    {
      id: 'points',
      label: 'Points',
      blocks: [
        {
          type: 'card',
          title: 'Factorial points',
          body: 'Combinations of the low and high levels of all factors. For 2 factors we get 2² = 4 factorial points.',
        },
        {
          type: 'card',
          title: 'Axial points',
          body: 'Used to understand non-linear effects by changing one factor at a time to values beyond the low and high levels while holding all other factors at their middle value. Example: first change temperature while keeping stirring speed at its middle value, then change stirring speed while keeping temperature at its middle value.',
        },
        {
          type: 'card',
          title: 'Center points',
          body: 'Experiments performed using the middle values of all factors. Example: temperature = 100 °C, stirring speed = 200 RPM, reaction time = 4 hrs.',
        },
        {
          type: 'callout',
          text: 'Factorial points help understand basic effects and interactions. Axial points help understand curvature. Center points help check the behaviour at the middle and estimate experimental variability.',
        },
      ],
    },
    {
      id: 'choosing',
      label: 'Choosing',
      blocks: [
        {
          type: 'table',
          headers: ['If your goal is…', 'Typical designs'],
          rows: [
            ['Screening', 'Full / Fractional Factorial, Plackett-Burman, DSD'],
            ['Characterization', 'Full Factorial'],
            ['Optimization', 'CCD, Box-Behnken, D/I-optimal'],
            ['Mixture', 'Mixture Design'],
            ['Hard-to-change factors', 'Split-plot'],
            ['None fit', 'Custom'],
          ],
        },
      ],
    },
  ],
  inThisPlatform: [
    { type: 'heading', text: 'Part A · Define Your Chemistry Goal' },
    {
      type: 'bullets',
      items: [
        {
          label: 'Chemistry goal cards',
          text: 'Pick the goal preset that matches your experiment (Screening, Interactions, Optimization, etc.); selecting a card updates the model terms automatically.',
        },
        {
          label: 'Estimated Lab Effort (Run Impact)',
          text: 'Live effort indicator showing how the selected model terms affect run count.',
        },
        {
          label: 'Split-run blocking toggle',
          text: 'Choose the experimental goal (Screening, Optimization, or Mixture) to get a tailored lab plan.',
        },
      ],
    },
    { type: 'heading', text: 'Part B · Your Recommended Lab Plan' },
    {
      type: 'bullets',
      items: [
        {
          label: 'Ranked design cards',
          text: 'Automatically ranked for your factors and Part A goal, showing Suitability % Match, recommended run count, and VIF / orthogonality notes.',
        },
        {
          label: 'Compare Designs',
          text: 'Opens a side-by-side comparison of the top candidates (Run Count, Corner Safety, Curvature Rating).',
        },
        {
          label: 'Confirm & Generate Lab Matrix',
          text: 'Saves the chosen plan and generates the randomized run matrix in Step 11.',
        },
      ],
    },
  ],
  workedExample: [
    {
      type: 'workedExample',
      title: 'Propofol Study — Central Composite Design (CCD)',
      setup:
        'In Reaction Optimization & Isomer Control DoE, there are 3 continuous factors (Reaction Temperature, End Cooling Temperature, Propylene Dosing Equivalents) and an Optimization objective:',
      steps: [
        'Part A selects quadratic model terms to capture curvature in assay and isomer formation.',
        'Part B recommends **Central Composite Design (CCD)** with **2³ = 8** factorial points, **2(3) = 6** axial points, and **3** center points.',
      ],
      result: 'Total = **17 runs**, generating a full quadratic model ready for optimization.',
    },
  ],
  mistakesAndTips: [
    {
      type: 'doDont',
      dos: [
        'Start with your chemistry objective in Part A, not a design name.',
        'Include 3 to 5 center points so you can measure reproducibility and curvature.',
      ],
      donts: [
        'Choose a 2-level screening design when you expect a curved peak and need optimization.',
        'Run an optimization design across 6+ factors before screening out the inactive ones.',
      ],
    },
    { type: 'heading', text: 'Frequently asked questions' },
    {
      type: 'faq',
      items: [
        {
          q: 'Why not just test every combination?',
          a: 'A full 3-level design across k factors takes 3^k runs (81 runs for 4 factors). CCD and Box-Behnken fit the same quadratic model in far fewer runs.',
        },
        {
          q: 'How many center points should I run?',
          a: 'Three to five center points is standard. The platform defaults to at least 3 center replicates.',
        },
        {
          q: 'What if the axial points are unsafe?',
          a: 'Use Box-Behnken (BBD) or a Face-Centered CCD (α = 1), both of which keep all runs inside your Low–High limits.',
        },
        {
          q: 'Can I add runs later?',
          a: 'Yes. You can generate a new plan or add confirmation / feedback runs in the optimization step.',
        },
      ],
    },
  ],
  glossary: [
    {
      type: 'glossary',
      items: [
        { term: 'Replicate', meaning: 'A repeated experimental run at identical factor settings used to estimate pure error.' },
        { term: 'Center point', meaning: 'A run with all continuous factors at their middle (0) level.' },
        { term: 'Axial point', meaning: 'A run in CCD where one factor is moved to ±α while others stay at center (0).' },
        { term: 'Aliasing (confounding)', meaning: 'When two effects cannot be separated because they vary together in a fractional design.' },
        { term: 'Resolution', meaning: 'A measure of aliasing in fractional factorials (Resolution IV separates main effects from 2-factor interactions; Resolution V separates 2-factor interactions from each other).' },
        { term: 'Blocking', meaning: 'Grouping runs across days, reagent batches, or equipment so nuisance shifts do not bias factor estimates.' },
        { term: 'Randomization', meaning: 'Shuffling the run execution order to protect against time-drift bias.' },
        { term: 'Run budget', meaning: 'The total number of laboratory experiments available for the study.' },
      ],
    },
    {
      type: 'nextStep',
      label: 'Step 11 Matrix',
      text: 'Inspect the generated run table in coded and actual units and export your bench sheet.',
    },
  ],
};
