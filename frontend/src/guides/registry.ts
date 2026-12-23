import { STEP_ANALYSIS_GUIDE } from './stepAnalysisGuide';
import { STEP_PLAN_DESIGN_GUIDE } from './stepPlanDesignGuide';
import type { GuideContent } from './types';

export const GUIDE_REGISTRY: Record<string, GuideContent> = {
  'process-flow': {
    id: 'process-flow',
    title: 'Process Flow',
    intro:
      'This is where the experimental set-up begins. You define what product and process you are studying.',
    whatToDo: [
      'Define the product: product name, stage (for example Stage-1), and a short description.',
      'Define the process flow by adding the stages of the process in order.',
    ],
    concepts: [
      { type: 'heading', text: 'What a process flow is' },
      {
        type: 'paragraph',
        text: 'A **process flow** is the ordered sequence of manufacturing stages from starting materials to the isolated final API. Each stage represents a distinct physical or chemical transformation.',
      },
      { type: 'heading', text: 'Why stages matter' },
      {
        type: 'paragraph',
        text: 'Every CMA and CPP you define later is attached to a specific stage. That keeps your risk assessment and DoE studies traceable to the exact step where a parameter acts.',
      },
      { type: 'heading', text: 'How to decide stage boundaries' },
      {
        type: 'paragraph',
        text: 'Start a new stage whenever reactor conditions, the unit operation, or an isolation step changes — for example **reaction**, **quench**, **work-up**, **crystallization**, **filtration**, and **drying**.',
      },
      { type: 'heading', text: 'What "Stage-1" means in the product definition' },
      {
        type: 'paragraph',
        text: 'In the product or project definition, a label like **Stage-1** identifies which synthetic step of the overall route you are studying (for example, the first isolated intermediate or the final API step).',
      },
    ],
    tabs: [
      {
        id: 'overview',
        label: 'Overview',
        blocks: [
          {
            type: 'text',
            text: 'This is where the experimental set-up begins. You define what product and process you are studying.',
          },
          {
            type: 'steps',
            items: [
              {
                title: 'Define the product',
                text: 'Product name, stage (for example Stage-1) and a short description.',
              },
              {
                title: 'Define the process flow',
                text: 'The stages of the process in order. Every CMA and CPP will later be attached to one of these stages.',
              },
            ],
          },
        ],
      },
      {
        id: 'how-it-connects',
        label: 'How it connects',
        blocks: [
          {
            type: 'callout',
            text: 'Everything downstream (QTPP, CQAs, CMAs, CPPs, FMEA, DoE) is built on the product and stages you define here.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Header & Add Unit Operation' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Project header card',
            text: 'Displays the project name, version tag, scale, development stage, owner, and objective.',
          },
          {
            label: 'Add Unit Operation',
            text: 'Opens a modal to pick a template from the API Library (or Custom Unit Operation), name the stage, and add a description.',
          },
        ],
      },
      { type: 'heading', text: 'Process Flow & Traceability Pipeline' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Stage cards',
            text: 'Show each stage in order with its DoE status (DoE Ready / No DoE), CQA count, and CPP count.',
          },
          {
            label: 'Stage detail controls',
            text: 'Click any stage card to view its description, parameter/risk/DoE counts, Move stage earlier (←), Move stage later (→), Remove unit operation, and Open DoE Studies.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol API Synthesis & Crystallization Optimization',
        setup:
          'In the Propofol Laboratory-scale project, the route from phenol to purified Propofol is split into four sequential stages:',
        steps: [
          '**Stage 1 — Alkylation of Phenol to Crude Propofol** (Chemical Reaction)',
          '**Stage 2 — Catalyst Quench & Aqueous Wash** (Quenching)',
          '**Stage 3 — Low-Temperature Crystallization & Purification** (Crystallization)',
          '**Stage 4 — Cold Slurry Filtration & Crystal Cake Wash** (Filtration & Washing)',
        ],
        result:
          'Each stage holds its own CPPs and CMAs (such as Reaction Temperature in Stage 1 and Filtration Jacket Temperature in Stage 4), making every downstream risk and DoE study traceable.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Keep stage names consistent with your batch records and lab notebooks.',
          'Split whenever the unit operation or isolation changes (e.g., quench vs. crystallization).',
        ],
        donts: [
          'Merge unrelated unit operations (like reaction and filtration) into a single stage.',
          'Leave stages out of order — use the move arrows so the pipeline matches the real sequence.',
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Stage', meaning: 'A distinct step in the manufacturing route where a transformation or isolation happens.' },
          { term: 'Unit operation', meaning: 'A basic physical or chemical step (such as reaction, quenching, crystallization, or filtration).' },
          { term: 'API', meaning: 'Active Pharmaceutical Ingredient — the drug substance being manufactured.' },
          { term: 'Intermediate', meaning: 'A material produced in an earlier synthetic stage that undergoes further reaction or purification.' },
          { term: 'Process flow', meaning: 'The ordered sequence of stages from raw materials to the final API.' },
        ],
      },
      {
        type: 'nextStep',
        label: '2. DS-QTPP & CQAs',
        text: 'Define the target quality profile and the Critical Quality Attributes you will measure.',
      },
    ],
  },
  'qtpp-cqa': {
    id: 'qtpp-cqa',
    title: 'DS-QTPP & CQAs',
    intro:
      'Define the Quality Target Product Profile (QTPP) and Critical Quality Attributes (CQAs) from your product documents.',
    whatToDo: [
      'Fill in the QTPP derivation manually based on the product documents.',
      'Define CQAs manually from the QTPP and other references with their desired direction.',
      'Verify the CQAs that will become the responses (outputs) of your DoE study.',
    ],
    concepts: [
      { type: 'heading', text: 'QTPP and CQAs' },
      {
        type: 'paragraph',
        text: 'The **QTPP (Quality Target Product Profile)** summarizes the quality characteristics the drug substance must have. It is filled in manually from product documents. **CQAs (Critical Quality Attributes)** are the physical, chemical, or biological properties derived from the QTPP and references (pharmacopoeia, specifications, regulatory guidance) that must stay within limits.',
      },
      { type: 'heading', text: 'How to judge criticality' },
      {
        type: 'paragraph',
        text: 'Judge criticality by patient impact: **the worse the impact on patient safety or efficacy if an attribute goes out of spec, the more critical it is**. High-severity attributes become confirmed CQAs.',
      },
      {
        type: 'table',
        headers: ['Common API CQA', 'Desired direction', 'Notes'],
        rows: [
          ['Assay', 'Higher (within spec)', 'Measures active drug content'],
          ['Impurities', 'Lower', 'Includes process impurities and degradants'],
          ['Yield', 'Higher', 'Process efficiency / recovery'],
          ['Color', 'Within specification', 'Visual or APHA color limit'],
          ['Residual solvent', 'Lower', 'Must meet ICH Q3C limits'],
          ['Particle size / polymorphic form', 'Within specification', 'Relevant for solid-state or formulation performance'],
        ],
      },
      {
        type: 'card',
        title: 'How CQAs become responses',
        body: 'Each CQA you define here becomes a response (output) to measure in the DoE study (Step 9).',
      },
    ],
    tabs: [
      {
        id: 'qtpp',
        label: 'QTPP',
        blocks: [
          {
            type: 'text',
            text: 'QTPP derivation is filled in manually by the user based on the product documents.',
          },
        ],
      },
      {
        id: 'cqas',
        label: 'CQAs',
        blocks: [
          {
            type: 'text',
            text: 'CQA definition is filled in manually from the QTPP and other references.',
          },
          {
            type: 'bullets',
            title: 'Examples of CQAs and desired direction',
            items: [
              { label: 'Assay', text: 'higher is better' },
              { label: 'Impurities', text: 'lower' },
              { label: 'Yield', text: 'higher' },
              { label: 'Color', text: 'within specification' },
              { label: 'Residual solvent', text: 'lower' },
            ],
          },
        ],
      },
      {
        id: 'why-it-matters',
        label: 'Why it matters',
        blocks: [
          {
            type: 'callout',
            text: 'Your CQAs become the responses (outputs) of the DoE study later in the workflow.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 3 · DS-QTPP Table' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Edit QTPP / Done Editing',
            text: 'Toggles the add form and inline edit/delete actions.',
          },
          {
            label: 'Columns',
            text: 'Attribute, Target, Method (analytical method), and Justification.',
          },
        ],
      },
      { type: 'heading', text: 'Step 4 · Derive CQAs Table' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Edit CQAs / Done Editing',
            text: 'Toggles adding, updating, or deleting CQA rows.',
          },
          {
            label: 'CQA fields',
            text: 'Links each CQA to a QTPP element, sets Acceptance Criteria, Quality Impact, Severity rating, Criticality Decision (CQA / Potential CQA / Non-CQA), Scientific Justification, and tracks approval history.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol API CQAs',
        setup:
          'In the Propofol product record, five quality attributes are tracked from the QTPP:',
        steps: [
          '**API Chemical Assay**: **98.0% - 102.0%** (Severity 5, CQA — Efficacy & Safety)',
          '**2,4-Diisopropylphenol**: **NMT 0.10%** (Severity 5, CQA — Safety & Toxicology)',
          '**2,4,6-Triisopropylphenol**: **NMT 0.15%** (Severity 4, CQA — Safety)',
          '**Color & Appearance (APHA)**: **< 20 APHA** (Severity 3, Potential CQA — Product Stability)',
          '**Residual Heptane Content**: **NMT 5000 ppm** (Severity 4, CQA — Patient Safety)',
        ],
        result:
          'All five attributes carry forward as the measurable responses in the Propofol DoE study.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Write clear, measurable acceptance limits (for example "NMT 0.10%" or "98.0% - 102.0%").',
          'Record the analytical method and scientific justification alongside each target.',
        ],
        donts: [
          'Define CQAs that cannot be measured by an available analytical method in your lab.',
          'Omit impurity limits when defining assay or yield targets.',
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'QTPP', meaning: 'Quality Target Product Profile — summary of the required quality characteristics of the drug substance.' },
          { term: 'CQA', meaning: 'Critical Quality Attribute — a property that must stay within defined limits to ensure product quality.' },
          { term: 'Specification', meaning: 'The acceptance criteria and analytical test limits a batch must pass.' },
          { term: 'NMT', meaning: 'Not More Than — upper acceptance limit (e.g., NMT 0.10%).' },
          { term: 'NLT', meaning: 'Not Less Than — lower acceptance limit.' },
          { term: 'Assay', meaning: 'Quantitative measurement of the active drug substance content.' },
          { term: 'Impurity', meaning: 'Any unwanted component (byproduct, isomer, residual solvent, or degradant) present in the API.' },
        ],
      },
      {
        type: 'nextStep',
        label: '3. CMAs & CPPs',
        text: 'Identify the material attributes and process parameters for each stage that can move these CQAs.',
      },
    ],
  },
  'cma-cpp': {
    id: 'cma-cpp',
    title: 'CMAs & CPPs',
    intro:
      'Define Critical Material Attributes (CMAs) and Critical Process Parameters (CPPs) for each stage of the process flow.',
    whatToDo: [
      'Identify input material properties (CMAs) and process settings (CPPs) for each process stage.',
      'Pair each CMA or CPP with the CQA it can affect using chemical cause-and-effect.',
    ],
    concepts: [
      { type: 'heading', text: 'CMA vs. CPP' },
      {
        type: 'paragraph',
        text: 'A **CMA (Critical Material Attribute)** is a property of an input material (raw material, reagent, or solvent) whose variation can affect a CQA — for example, **solvent moisture content**. A **CPP (Critical Process Parameter)** is a process setting you control during a stage — for example, **reaction temperature**.',
      },
      { type: 'heading', text: 'Why parameters are defined per stage' },
      {
        type: 'paragraph',
        text: 'Different stages have different chemistry and equipment. Defining parameters per stage keeps every range tied to the exact unit operation where it is controlled.',
      },
      { type: 'heading', text: 'What makes a parameter critical' },
      {
        type: 'paragraph',
        text: 'An attribute or parameter is **critical** if changing it within a plausible operating range can move a CQA toward or outside its specification.',
      },
      { type: 'heading', text: 'Chemical cause-and-effect pairing' },
      {
        type: 'paragraph',
        text: 'Use the chemistry rule: **"If I change this, does Y move?"** For example: raising **reaction temperature** accelerates competing isomerization side-reactions that increase **isomer impurity**. Shifting **base / reagent equivalents** too low leaves unreacted starting material, while too high drives over-reaction and lowers **assay**. Increasing **anti-solvent addition rate** triggers rapid nucleation, creating fines or agglomeration that shift **particle size**. Higher **solvent moisture (CMA)** quenches moisture-sensitive reagents or catalyst, reducing **assay / catalyst activity**.',
      },
    ],
    tabs: [
      {
        id: 'definitions',
        label: 'Definitions',
        blocks: [
          {
            type: 'card',
            title: 'CMA (Critical Material Attribute)',
            body: 'A property of an input material that can affect a CQA. Example: solvent moisture.',
          },
          {
            type: 'card',
            title: 'CPP (Critical Process Parameter)',
            body: 'A process setting that can affect a CQA. Example: reaction temperature.',
          },
          {
            type: 'text',
            text: 'CMAs and CPPs are defined for each stage of the process flow.',
          },
        ],
      },
      {
        id: 'pairing-cqa',
        label: 'Pairing with a CQA',
        blocks: [
          {
            type: 'text',
            text: 'Each CMA/CPP is paired with a CQA using chemical cause-and-effect. This lets us assess the physical or chemical impact in an experiment.',
          },
          {
            type: 'callout',
            text: 'The chemistry rule: if I change this, does Y move?',
          },
          {
            type: 'table',
            headers: ['Parameter', 'CQA affected', 'Reason'],
            rows: [
              ['Reaction temperature', 'Isomer impurity', 'Higher heat accelerates side-reactions'],
              [
                'Base / reagent equivalents',
                'Assay',
                'Too little leaves starting material; too much causes over-reaction',
              ],
              ['Anti-solvent addition rate', 'Particle size', 'Fast addition triggers fines / agglomeration'],
              [
                'Solvent moisture (CMA)',
                'Assay / catalyst activity',
                'Water quenches moisture-sensitive reagents',
              ],
            ],
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 5 · Identify CMAs & CPP Candidates' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Unit Operation dropdown',
            text: 'Selects which process stage you are viewing or adding parameters for.',
          },
          {
            label: 'Edit Parameters / Done Editing',
            text: 'Toggles the Add Parameter form and row edit/delete actions.',
          },
          {
            label: 'Add Parameter form',
            text: 'Captures Parameter Name, Classification (CMA, Potential CPP, CPP, Non-CPP, Equipment Parameter, Other Process Variable), Unit & Range, and Scientific Rationale (where you note the affected CQA).',
          },
          {
            label: 'Table columns',
            text: 'Parameter, Current (classification), Original (classification), Range, and Scientific Rationale.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Stage 1 & Stage 4 Parameters',
        setup:
          'In the Propofol project, parameters are assigned per stage and linked to CQAs in their scientific rationale:',
        steps: [
          '**Stage 1 — Reaction Temperature** (`Potential CPP`, `80 - 120 °C`): high temperature promotes rearrangement to the undesired **2,4-Diisopropylphenol** isomer.',
          '**Stage 1 — Propylene Dosing Equivalents** (`Potential CPP`, `2.0 - 2.6 eq`): low charge leaves unreacted mono-alkylated intermediate; high charge forms **2,4,6-Triisopropylphenol**.',
          '**Stage 1 — Phenol Raw Material Moisture Content** (`CMA`): moisture affects catalyst activity and reaction performance.',
          '**Stage 4 — Filtration Jacket Temperature** (`Potential CPP`, `-15 - 0 °C`): drift above 0–5 °C causes crystal melting, yield loss, and **2,4-Diisopropylphenol** carryover.',
        ],
        result:
          'These candidate parameters flow directly into Step 6 (FMEA Risk Assessment) to be scored against each CQA.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Pair each parameter with the specific CQA it can plausibly affect in its Scientific Rationale.',
          'Use realistic operating ranges based on equipment limits and lab safety.',
        ],
        donts: [
          'Mark every single variable as a confirmed CPP right away — FMEA filters candidates in the next step.',
          'Leave the Scientific Rationale blank, since it justifies why the parameter matters.',
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'CMA', meaning: 'Critical Material Attribute — a physical, chemical, or biological property of an input material that can affect a CQA.' },
          { term: 'CPP', meaning: 'Critical Process Parameter — a process parameter whose variability impacts a CQA and therefore should be monitored or controlled.' },
          { term: 'Pairing', meaning: 'Connecting a CMA or CPP to the specific CQA(s) it influences.' },
          { term: 'Cause-and-effect', meaning: 'The chemical or physical mechanism explaining why changing an input parameter moves an output CQA.' },
        ],
      },
      {
        type: 'nextStep',
        label: '4. Risk (FMEA)',
        text: 'Score Severity, Occurrence, and Detectability to filter these parameters down to the high-risk ones for DoE.',
      },
    ],
  },
  'risk-fmea': {
    id: 'risk-fmea',
    title: 'Risk Assessment (FMEA)',
    intro:
      'FMEA is the risk assessment method used to filter the CMAs and CPPs by scoring how strongly each one can hurt a CQA.',
    whatToDo: [
      'Score Severity (S), Occurrence (O), and Detectability (D) for each parameter against your CQAs.',
      'Calculate RPN (S × O × D) to filter parameters down to the high-risk ones that need experiments.',
    ],
    concepts: [
      { type: 'heading', text: 'Why risk assessment comes before DoE' },
      {
        type: 'paragraph',
        text: 'Lab experiments take time, materials, and analytical capacity. Testing every parameter in a full DoE would be impractical, so **FMEA filters all your CMAs and CPPs down to the N high-risk parameters** that actually need experimental study.',
      },
      {
        type: 'formula',
        label: 'Risk Priority Number',
        expression: 'RPN = Severity (S) × Occurrence (O) × Detectability (D)',
        note: 'Each score runs from 1 to 5 in this platform, giving an RPN from 1 to 125.',
      },
      { type: 'heading', text: 'Severity (S), Occurrence (O), and Detectability (D)' },
      {
        type: 'paragraph',
        text: '**Severity (S)** measures how serious the impact on the CQA would be if the parameter goes wrong. For example, **S = 5** means it fails the impurity specification. At the low end (**S = 1**), a small drift causes no noticeable change in product quality.',
      },
      {
        type: 'paragraph',
        text: '**Occurrence (O)** measures how likely the parameter is to drift or vary during normal operation. For example, **O = 4** means it is difficult to maintain the exact temperature. At the low end (**O = 1**), the setting is tightly controlled or locked by automation and rarely drifts.',
      },
      {
        type: 'paragraph',
        text: '**Detectability (D)** measures how difficult it is to catch the problem early before it affects the batch. For example, **D = 3** means it is only identified after HPLC analysis. At the low end (**D = 1**), an inline sensor or alarm flags the drift immediately.',
      },
      { type: 'heading', text: 'Reading the result and choosing a cut-off' },
      {
        type: 'paragraph',
        text: 'Higher RPN means higher priority for experimental study. Because there is no universal RPN number that fits every process, the cut-off for **High - Include in DOE** is a team decision — for example, picking a **natural break** in the ranked RPN list or agreeing on a **documented RPN threshold**. Always record the cut-off and rationale so reviewers can trace why each parameter was included or excluded.',
      },
      {
        type: 'paragraph',
        text: 'Look at **Severity vs. Detectability** separately: a parameter with **S = 5** (fails spec) and easy detection (**D = 1**) can have a modest RPN, yet still deserves experimental attention because a failure directly threatens quality. By contrast, a high RPN driven mainly by poor detectability (**D = 5**) can sometimes be mitigated with better in-process monitoring alongside or instead of DoE.',
      },
    ],
    tabs: [
      {
        id: 'what-fmea-does',
        label: 'What FMEA does',
        blocks: [
          {
            type: 'text',
            text: 'FMEA is the risk assessment method used to filter the CMAs and CPPs. It scores how strongly each one can hurt a CQA.',
          },
          {
            type: 'callout',
            text: 'RPN = Severity × Occurrence × Detectability',
          },
        ],
      },
      {
        id: 'scoring',
        label: 'Scoring',
        blocks: [
          {
            type: 'card',
            title: 'Severity (S)',
            body: 'If this process parameter goes wrong, how serious is the impact? Example: S = 5 means it fails the impurity specification.',
          },
          {
            type: 'card',
            title: 'Occurrence (O)',
            body: 'How likely is this process parameter to drift or vary? Example: O = 4 means it is difficult to maintain the exact temperature.',
          },
          {
            type: 'card',
            title: 'Detectability (D)',
            body: 'How difficult is it to detect the problem early? Example: D = 3 means it is only identified after HPLC analysis.',
          },
          {
            type: 'table',
            headers: ['Score', 'What it asks', 'Higher number means'],
            rows: [
              ['S', 'How serious is the impact?', 'More serious'],
              ['O', 'How likely is the drift?', 'More likely'],
              ['D', 'How hard to detect early?', 'Harder to detect'],
            ],
          },
        ],
      },
      {
        id: 'result',
        label: 'Result',
        blocks: [
          {
            type: 'text',
            text: 'The risk assessment scores all parameters against your CQAs and filters them down to the N high-risk parameters that actually need experiments.',
          },
          {
            type: 'callout',
            text: 'The high-risk parameters from this step become the Factors (inputs) in the DoE study.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 6 · FMEA Risk Assessment Table' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Edit Risk / Done Editing',
            text: 'Toggles the Assess Risk form and inline row editing/deletion.',
          },
          {
            label: 'Score inputs (1–5)',
            text: 'Enter S (1–5), O (1–5), and D (1–5); RPN is computed automatically as S × O × D.',
          },
          {
            label: 'Risk Priority Decision',
            text: 'Choose High - Include in DOE, Medium - Monitor / Evaluate, or Low - Control via Standard SOP.',
          },
          {
            label: 'Table columns',
            text: 'Unit Op · Parameter, S × O × D, RPN, Uncertainty, Decision, and Rationale.',
          },
        ],
      },
      { type: 'heading', text: 'Feeding Step 8 (Factors)' },
      {
        type: 'paragraph',
        text: 'In Step 8 (Factors), clicking **Import from FMEA** pulls every parameter whose Decision is **High - Include in DOE**, converts its operating range into Low / Center / High levels, and tags it as **From FMEA**.',
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol API FMEA Shortlist',
        setup:
          'Four parameters in the Propofol project are scored against their paired CQAs and marked High - Include in DOE:',
        steps: [
          'Review each parameter-CQA pair with S, O, and D on the 1–5 scale.',
        ],
        result:
          'All four high-risk parameters (RPN 32 to 60) are imported into the DoE study as experimental factors.',
      },
      {
        type: 'table',
        headers: ['Parameter', 'Paired CQA', 'S', 'O', 'D', 'RPN', 'Decision'],
        rows: [
          ['Reaction Temperature', '2,4-Diisopropylphenol', '5', '4', '3', '60', 'High - Include in DOE'],
          ['End Cooling Temperature', 'API Chemical Assay', '5', '4', '3', '60', 'High - Include in DOE'],
          ['Quench Temperature', 'API Chemical Assay', '5', '3', '3', '45', 'High - Include in DOE'],
          ['Propylene Dosing Equivalents', '2,4,6-Triisopropylphenol', '4', '4', '2', '32', 'High - Include in DOE'],
        ],
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Score S, O, and D together as a cross-functional team (chemist, analyst, and QA).',
          'Justify each score in the Documented Rationale field.',
        ],
        donts: [
          'Score every parameter as 5 "to be safe" — that removes your ability to prioritize.',
          'Ignore a low-RPN parameter that has very high Severity (S = 5) without documenting why.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'Why not test everything?',
            a: 'Each added factor multiplies the number of experimental runs needed. FMEA focuses lab effort on the parameters most likely to affect product quality.',
          },
          {
            q: 'What if two parameters have the same RPN?',
            a: 'Compare their Severity scores and Uncertainty levels. Prioritize higher Severity or higher scientific uncertainty first.',
          },
          {
            q: 'Can I change a score later?',
            a: 'Yes. Click Edit Risk to update any S, O, D, Decision, or Rationale as new lab data or process knowledge becomes available.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'FMEA', meaning: 'Failure Mode and Effects Analysis — structured risk assessment for scoring how parameter variations affect CQAs.' },
          { term: 'RPN', meaning: 'Risk Priority Number — product of Severity × Occurrence × Detectability (1–125 on a 1–5 scale).' },
          { term: 'Severity (S)', meaning: 'How serious the impact on the CQA is if the parameter goes out of control (1 = negligible, 5 = critical/spec failure).' },
          { term: 'Occurrence (O)', meaning: 'How likely the parameter is to drift or vary during operation (1 = rare, 5 = frequent).' },
          { term: 'Detectability (D)', meaning: 'How hard it is to detect the drift before it affects quality (1 = immediate/inline, 5 = hard to detect).' },
          { term: 'High-risk parameter', meaning: 'A parameter marked High - Include in DOE that will be imported as a Factor in Step 8.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 8 Factors',
        text: 'Import your high-risk FMEA parameters into a DoE study and set their Low, Center, and High levels.',
      },
    ],
  },
  'doe-overview': {
    id: 'doe-overview',
    title: 'DoE Studies',
    intro:
      'Everything up to this point defines the inputs (Factors from FMEA) and desired outputs (Responses from CQAs) for the QbD and DoE experimental set-up.',
    whatToDo: [
      'Follow the 7-step DoE workflow: Factors, Responses, Plan & Design, Matrix, Execution, Analysis, and Optimize.',
      'Create or open a DoE study to configure your experimental runs and analyze results.',
    ],
    concepts: [
      { type: 'heading', text: 'Why change several factors at once?' },
      {
        type: 'paragraph',
        text: 'Changing one factor at a time (OFAT) misses how factors behave together and wastes runs. **Design of Experiments (DoE)** varies multiple factors together in a structured plan so you can measure both individual **main effects** and **interactions** in fewer experiments.',
      },
      { type: 'heading', text: 'The 7-step DoE workflow (Steps 8 to 14)' },
      {
        type: 'paragraph',
        text: '**Step 8 · Factors:** Import high-risk parameters from FMEA or add them manually, then set Low (-1), Center (0), and High (+1) ranges. You get a coded list of controllable inputs (A, B, C...).',
      },
      {
        type: 'paragraph',
        text: '**Step 9 · Responses:** Import CQAs or define analytical outputs (Y1, Y2...) with goals (Maximize, Minimize, Target, Within range) and units. You get the quality targets the optimizer will balance.',
      },
      {
        type: 'paragraph',
        text: '**Step 10 · Plan & Design:** Choose your objective (Screening, Characterization, Optimization, etc.) and select an experimental design (such as Full Factorial, DSD, CCD, or Box-Behnken). You get a run budget and statistical plan.',
      },
      {
        type: 'paragraph',
        text: '**Step 11 · Matrix:** Review the randomized run table in coded or actual units, check safety, and export the bench sheet. You get an executable lab run plan.',
      },
      {
        type: 'paragraph',
        text: '**Step 12 · Execution:** Run the experiments in randomized order and enter measured results, batch IDs, and observations. You get a complete experimental dataset.',
      },
      {
        type: 'paragraph',
        text: '**Step 13 · Analysis:** Fit regression models for each response and inspect ANOVA, fit statistics (R², Adj R², Pred R²), and factor-response plots. You get validated predictive models.',
      },
      {
        type: 'paragraph',
        text: '**Step 14 · Optimize:** Use the Prediction Profiler and optimizer (Desirability or CMOBO) to find settings that meet all CQA goals simultaneously. You get model-predicted optimal operating conditions.',
      },
      { type: 'heading', text: 'Why effects matter when choosing settings' },
      {
        type: 'paragraph',
        text: '**Main effect:** Changing one factor shifts the response — for example, raising temperature from 80 to 120 °C increases yield. This tells you which direction to move a single knob.',
      },
      {
        type: 'paragraph',
        text: '**Interaction effect:** The effect of one factor depends on another — for example, raising temperature improves yield at low catalyst concentration but hurts yield at high catalyst concentration. Knowing interactions prevents you from picking a combination that works in one regime and fails in another.',
      },
      {
        type: 'paragraph',
        text: '**Linear vs. non-linear (curvature) effect:** A linear effect changes the response at a constant rate, whereas a non-linear effect bends or peaks. If a response is curved, pushing a factor higher can overshoot the peak, so you need a quadratic design (like CCD or BBD) to locate the true optimum.',
      },
      { type: 'heading', text: 'Choosing the right objective and step' },
      {
        type: 'table',
        headers: ['Your situation', 'Objective', 'Where to start / design'],
        rows: [
          ['Not sure which factors matter', 'Screening', 'Step 10 · Screening (Fractional Factorial, Plackett-Burman, DSD)'],
          ['Know the key factors, want main effects & interactions', 'Characterization', 'Step 10 · Full Factorial'],
          ['Need the best settings & design space', 'Optimization', 'Step 10 · CCD, Box-Behnken, or D/I-optimal → Step 14'],
          ['Need to prove the process is robust', 'Robustness', 'Step 10 / Step 14 after optimum is found'],
        ],
      },
    ],
    tabs: [
      {
        id: 'inputs-outputs',
        label: 'Where inputs and outputs come from',
        blocks: [
          {
            type: 'table',
            headers: ['Role', 'Name', 'Comes from'],
            rows: [
              ['Inputs', 'Factors', 'FMEA step'],
              ['Outputs', 'Responses', 'CQA step'],
            ],
          },
          {
            type: 'text',
            text: 'Everything up to this point defines the inputs and desired outputs for the QbD and DoE experimental set-up.',
          },
        ],
      },
      {
        id: 'workflow',
        label: 'Workflow',
        blocks: [
          {
            type: 'steps',
            items: [
              { title: 'Factors', text: 'Define inputs.' },
              { title: 'Responses', text: 'Define outputs.' },
              { title: 'Plan & Design', text: 'Choose objective and design type.' },
              { title: 'Matrix', text: 'Generate the run table.' },
              { title: 'Execution', text: 'Run the experiments and enter results.' },
              { title: 'Analysis', text: 'Fit the model and read ANOVA.' },
              { title: 'Optimize', text: 'Find the optimal settings.' },
            ],
          },
        ],
      },
      {
        id: 'basic-terminology',
        label: 'Basic terminology',
        blocks: [
          {
            type: 'card',
            title: 'Experimental run',
            body: 'Performing one experiment using a particular combination of factor values. Example: Run 1: temp = 80 °C, stirring speed = 100 RPM, reaction time = 2 hrs.',
          },
          {
            type: 'card',
            title: 'Main effect',
            body: 'The individual impact of one factor on a response. Example: temperature increased from 80 to 120 °C and yield increases, so temperature has a positive effect on yield.',
          },
          {
            type: 'card',
            title: 'Interaction effect',
            body: 'When the effect of one factor depends on the value of another factor. Example: increasing temperature with low catalyst concentration improves yield, but with high catalyst concentration it reduces yield, so temperature and catalyst concentration interact.',
          },
          {
            type: 'card',
            title: 'Linear vs non-linear effect',
            body: 'A linear effect changes the response at a relatively constant rate; a non-linear effect does not. If the process is non-linear, simply increasing a factor may not improve the response, so we need to find the optimum.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'DoE Studies Command Center' },
      {
        type: 'bullets',
        items: [
          { label: 'KPI Summary Cards', text: 'Shows Active Studies, Completed Design Spaces, and Total Planned Runs.' },
          { label: 'Search bar & Study Cards', text: 'Filter studies by name, unit operation, or design, and click Resume, View Matrix, View Results, or Duplicate.' },
          { label: '+ New DoE Study', text: 'Creates a new DoE study linked to a unit operation.' },
        ],
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Complete Process Flow, CQAs, and FMEA before starting a DoE study so Factors and Responses auto-populate.',
          'Follow Steps 8 to 14 in order.',
        ],
        donts: [
          'Skip Step 10 (Plan & Design) or run experiments before generating the randomized matrix.',
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Factor', meaning: 'A controllable input variable (e.g., temperature, equivalents) varied across runs.' },
          { term: 'Response', meaning: 'A measurable output variable (e.g., assay, impurity) recorded for each run.' },
          { term: 'Level', meaning: 'A specific test value of a factor (Low, Center, High, or a category).' },
          { term: 'Run', meaning: 'One experimental trial with a defined combination of factor levels.' },
          { term: 'Coded value', meaning: 'Dimensionless factor scale (−1 = Low, 0 = Center, +1 = High) used in modeling.' },
          { term: 'Main effect', meaning: 'The direct average effect of one factor on a response.' },
          { term: 'Interaction', meaning: 'When the effect of one factor changes depending on the level of another factor.' },
          { term: 'Curvature', meaning: 'Non-linear (quadratic) response behaviour requiring three or more levels to model.' },
          { term: 'Center point', meaning: 'A run with all continuous factors set to their middle (0) level.' },
          { term: 'Replicate', meaning: 'A repeated run at identical factor settings used to estimate pure experimental noise.' },
          { term: 'Randomization', meaning: 'Running experiments in random order to prevent time-drift or batch bias.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 8 · Defining Factors',
        text: 'Open or create a DoE study and set up your experimental factors and operating ranges.',
      },
    ],
  },
  'step-factors': {
    id: 'step-factors',
    title: 'Step 8 · Defining Factors',
    intro:
      'Select the process parameters (temperature, equivalence, pH, time) you will intentionally vary in the lab and set their practical Low (-1), Center (0), and High (+1) operating ranges.',
    whatToDo: [
      'Import high-risk CPPs/CMAs directly from your FMEA or add custom parameters.',
      'Ensure Low and High levels are wide enough to see a real chemical effect, but safe to run.',
    ],
    tip: {
      text: 'Keep your center point (0) at your current best-known baseline process condition.',
    },
    pitfall: {
      text: 'Setting factor ranges too narrow (e.g., 58–62 °C) can hide real effects inside analytical noise.',
    },
    concepts: [
      { type: 'heading', text: 'Continuous vs. categorical factors' },
      {
        type: 'paragraph',
        text: '**Continuous factors** can take any numeric value across a range (such as **Reaction Temperature** from 80 to 120 °C). **Categorical factors** have discrete named choices without an in-between value (such as **solvent type**: heptane vs. toluene).',
      },
      { type: 'heading', text: 'Choosing Low, Center, and High levels' },
      {
        type: 'paragraph',
        text: 'Set **Low (-1)** and **High (+1)** wide enough to produce a measurable chemical change above analytical noise, while staying safe and practical for your equipment. Use knowledge from earlier batches, and if you plan a Central Composite Design (CCD), check the **MAX TEST** (+α) and **Min Test** (-α) axial limits so extended points stay safe too. Keep **Center (0)** at your current best-known baseline process condition.',
      },
      {
        type: 'paragraph',
        text: 'Every factor must be **independently controllable** — you should be able to change one factor without automatically forcing another to change. Keep the factor list focused, because run counts grow rapidly with the number of factors (for example, `2^k` runs for a 2-level full factorial).',
      },
      {
        type: 'formula',
        label: 'Coded value conversion',
        expression: 'coded = (actual − center) / ((high − low) / 2)',
        note: 'Example (80 / 100 / 120 °C): 80 °C → −1, 100 °C → 0, 120 °C → +1, and 90 °C → (90 − 100) / ((120 − 80) / 2) = −0.5.',
      },
    ],
    tabs: [
      {
        id: 'what-is-factor',
        label: 'What is a factor?',
        blocks: [
          {
            type: 'text',
            text: 'Factors are the input variables: the parameters you can control or change during an experiment.',
          },
          {
            type: 'table',
            headers: ['Factor', 'Meaning', 'Example range'],
            rows: [
              ['Temperature', 'Reaction temperature', '80–120 °C'],
              ['Stirring speed', 'How fast the mixture is stirred', '100–300 RPM'],
              ['Reaction time', 'How long the reaction runs', '2–6 hrs'],
              ['Catalyst concentration', 'Amount of catalyst used', '1–5 %'],
              ['Solvent volume', 'Amount of solvent used', '100–300 mL'],
            ],
          },
          {
            type: 'text',
            text: 'Note: The ranges above are illustrative examples.',
          },
        ],
      },
      {
        id: 'factor-levels',
        label: 'Factor levels',
        blocks: [
          {
            type: 'text',
            text: 'Levels are the different values at which a factor is tested.',
          },
          {
            type: 'example',
            text: 'Temperature: low level = 80 °C, middle level = 100 °C, high level = 120 °C.',
          },
          {
            type: 'table',
            headers: ['Level', 'Coded value'],
            rows: [
              ['Low', '−1'],
              ['Middle', '0'],
              ['High', '+1'],
            ],
          },
          {
            type: 'callout',
            text: 'In DoE terminology these are called coded values.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Header & Range Guide Legend' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Import from FMEA',
            text: 'Pulls all project parameters marked High - Include in DOE and parses their operating ranges.',
          },
          {
            label: 'Edit Factors / Done Editing',
            text: 'Toggles the Add Factor form and inline row editing/deletion.',
          },
          {
            label: 'Range Guide legend',
            text: 'Green bar = Normal operating range (Low to High); blue dot = Center / Target value; amber bar = Extended test limits (Min/Max axial points for CCD).',
          },
        ],
      },
      { type: 'heading', text: 'Factors Table Columns' },
      {
        type: 'bullets',
        items: [
          { label: 'Code', text: 'Coded symbol assigned in order (A, B, C...).' },
          { label: 'Factor', text: 'Parameter name, tagged "From FMEA" if imported from risk assessment.' },
          { label: 'Type', text: 'Continuous, Categorical, or Discrete.' },
          {
            label: 'Operating Range / Levels',
            text: 'Interactive range bar showing Low (-1), Target/Center (0), High (+1), and Min/Max Test (±α) for CCD, or categorical level pills.',
          },
          { label: 'Unit', text: 'Engineering unit (e.g., °C, eq, wt%).' },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — Reaction Optimization & Isomer Control DoE',
        setup:
          'Three high-risk factors from FMEA are imported with their Laboratory operating ranges:',
        steps: [
          '**A — Reaction Temperature** (`Continuous`, `°C`): Low = **80**, Center = **100**, High = **120**',
          '**B — End Cooling Temperature** (`Continuous`, `°C`): Low = **-15**, Center = **-10**, High = **-5**',
          '**C — Propylene Dosing Equivalents** (`Continuous`, `eq`): Low = **2.0**, Center = **2.3**, High = **2.6**',
        ],
        result:
          'These three factors form a 3-factor design space ready for response definition in Step 9.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Import high-risk parameters from FMEA so nothing critical is missed.',
          'Check Low, High, and any CCD Max Test limits with a chemist who has run the reaction.',
        ],
        donts: [
          'Set ranges so narrow (e.g., 58–62 °C) that real effects are hidden inside analytical noise.',
          'Set ranges that cross a thermal safety, pressure, or equipment limit.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'Can I use a categorical factor?',
            a: 'Yes. Set Type to Categorical (or Discrete) and enter the discrete levels (e.g., heptane, toluene). Optimal designs (D-optimal / I-optimal) handle categorical factors directly.',
          },
          {
            q: 'How many factors should I include?',
            a: 'Include only the high-risk parameters you need to test. For optimization (CCD/BBD), 2–5 factors keeps run counts practical; if you have 6+ factors, start with a screening design.',
          },
          {
            q: 'What does Max Test mean?',
            a: 'When a Central Composite Design (CCD) is selected, Max Test (+α) and Min Test (-α) show the extended axial points outside the Low–High range that CCD will test to measure curvature.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Continuous factor', meaning: 'A numeric factor that can take any value within a range (e.g., 80–120 °C).' },
          { term: 'Categorical factor', meaning: 'A factor with discrete named choices (e.g., heptane vs. toluene).' },
          { term: 'Max Test (±α)', meaning: 'Extended axial test points outside Low/High used in Central Composite Designs.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 9 · Defining Responses',
        text: 'Import your CQAs or define the analytical responses you will measure for each run.',
      },
    ],
  },
  'step-responses': {
    id: 'step-responses',
    title: 'Step 9 · Defining Responses',
    intro:
      'Specify what you will measure for each run (e.g., HPLC Assay %, Total Impurities %, Isolated Yield %) and whether each response should be maximized, minimized, or targeted.',
    whatToDo: [
      'Import linked CQAs or define analytical responses with clear units.',
      'Pair primary yield goals with impurity/selectivity constraints so optimization stays balanced.',
    ],
    tip: {
      text: 'Always include at least one impurity or side-product response alongside yield so you do not optimize into a dirty reaction.',
    },
    pitfall: {
      text: 'Forgetting to align analytical units across runs before entering execution data.',
    },
    concepts: [
      { type: 'heading', text: 'From CQAs to measurable responses' },
      {
        type: 'paragraph',
        text: 'A **response** is an output you measure after running an experiment. Each **CQA** defined earlier becomes a response here, paired with an optimization goal: **Maximize** (e.g., assay or yield), **Minimize** (e.g., impurities or residual solvent), **Target**, or **Within range**.',
      },
      { type: 'heading', text: 'Why measurement method and units matter' },
      {
        type: 'paragraph',
        text: 'The **analytical variability** of your measurement method sets how small a real chemical effect you can detect above noise. Each response needs **one consistent unit** and **one analytical method** across every run in the study.',
      },
      {
        type: 'table',
        headers: ['Response', 'Meaning', 'Desired result', 'How it is measured (typical)'],
        rows: [
          ['Assay', 'Amount of desired API present', 'Higher', 'HPLC'],
          ['Impurities', 'Amount of impurities present', 'Lower', 'HPLC'],
          ['Yield', 'Amount of product obtained', 'Higher', 'Isolated mass / % theoretical'],
          ['Color', 'Appearance of the product', 'Within spec', 'Visual or spectrophotometric (APHA)'],
          ['Residual solvent', 'Solvent left in the product', 'Lower', 'GC'],
        ],
      },
    ],
    tabs: [
      {
        id: 'what-is-response',
        label: 'What is a response?',
        blocks: [
          {
            type: 'text',
            text: 'Responses are the output variables: the results you measure after performing an experiment.',
          },
          {
            type: 'table',
            headers: ['Response', 'Meaning', 'Desired result'],
            rows: [
              ['Assay', 'Amount of desired API present', 'Higher'],
              ['Impurities', 'Amount of impurities present', 'Lower'],
              ['Yield', 'Amount of product obtained', 'Higher'],
              ['Color', 'Appearance of the product', 'Within spec'],
              ['Residual solvent', 'Solvent left in the product', 'Lower'],
            ],
          },
        ],
      },
      {
        id: 'where-they-come-from',
        label: 'Where they come from',
        blocks: [
          {
            type: 'callout',
            text: 'Responses come from the CQA step.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 9 Controls & Table Columns' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Import from CQAs',
            text: 'Imports your product CQAs as study responses, pre-filling goals and weighting from CQA severity.',
          },
          {
            label: 'Edit Responses / Done Editing',
            text: 'Toggles the Add Response form and inline editing/deletion.',
          },
          {
            label: 'Response fields',
            text: 'Response Name, Unit, Goal (Maximize, Minimize, Target, Within range), and Goal Scientific Justification.',
          },
          {
            label: 'Table columns',
            text: 'Code (Y1, Y2...), Response (tagged "From CQA" when linked), Goal, Unit, and Goal Scientific Justification.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — Five Linked CQA Responses',
        setup:
          'In Reaction Optimization & Isomer Control DoE, five CQAs are imported as responses:',
        steps: [
          '**Y1 — API Chemical Assay** (`%`, **Maximize**)',
          '**Y2 — 2,4-Diisopropylphenol** (`%`, **Minimize**)',
          '**Y3 — 2,4,6-Triisopropylphenol** (`%`, **Minimize**)',
          '**Y4 — Color & Appearance (APHA)** (`APHA`, **Minimize**)',
          '**Y5 — Residual Heptane Content** (`ppm`, **Minimize**)',
        ],
        result:
          'Pairing Maximize Assay with Minimize Impurities/Color/Solvent ensures Step 14 finds a balanced optimum rather than trading purity for yield.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Pick responses you can reliably measure for every single run in the matrix.',
          'Keep units and analytical methods identical across all runs.',
        ],
        donts: [
          'Include responses with very high measurement noise unless you plan enough replicates.',
          'Add too many competing responses without clear priorities, because optimization trade-offs become hard.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'What if two responses conflict (higher yield, higher impurity)?',
            a: 'Keep both responses in the study. In Step 14 (Optimize), multi-response desirability or CMOBO balances the trade-off to find conditions that meet all limits simultaneously.',
          },
          {
            q: 'What if a response cannot be measured for some runs?',
            a: 'Leave that cell blank rather than entering zero. The regression model fits using the runs that have valid numeric measurements for that response.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Response', meaning: 'A measurable output (CQA) recorded for each experimental run.' },
          { term: 'Goal', meaning: 'Optimization target direction: Maximize, Minimize, Target, or Within range.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 10 · Plan & Design',
        text: 'Select your study objective and generate an experimental design matrix.',
      },
    ],
  },
  'step-plan-design': STEP_PLAN_DESIGN_GUIDE,
  'step-matrix': {
    id: 'step-matrix',
    title: 'Step 11 · Design Matrix',
    intro:
      'Review the randomized lab run table, verify all factor combinations are physically safe to execute, export the run sheet for the bench, and record approval.',
    whatToDo: [
      'Toggle between Coded (-1/+1) and Actual Units to double-check every setpoint.',
      'Export CSV or Excel for your electronic lab notebook (ELN) or bench printout.',
    ],
    tip: {
      text: 'Always run the matrix in the randomized Run Order—never group all highs first—to prevent time-drift bias.',
    },
    pitfall: {
      text: 'Skipping center-point runs or running them all at the very end instead of spaced across the study.',
    },
    concepts: [
      { type: 'heading', text: 'What the design matrix is' },
      {
        type: 'paragraph',
        text: 'The design matrix is your table of planned experiments: **one row per run**, **one column per factor**, plus **Run Order**, **StdOrder**, and **Block**. Each row tells the bench chemist the exact combination of factor settings for that trial.',
      },
      { type: 'heading', text: 'Coded vs. actual values' },
      {
        type: 'paragraph',
        text: 'Designs are built in dimensionless **coded units** (−1, 0, +1, or ±α for axial points) so factors with different units (°C, eq, RPM) can be compared directly. The platform maps each coded value back to your real laboratory units.',
      },
      {
        type: 'formula',
        label: 'Coded to actual conversion',
        expression: 'coded = (actual − center) / ((high − low) / 2)\nactual = center + coded × ((high − low) / 2)',
        note: 'For Reaction Temperature (80 / 100 / 120 °C), coded +1 = 100 + 1 × 20 = 120 °C, and coded 0 = 100 °C.',
      },
      { type: 'heading', text: 'Point types and replicates' },
      {
        type: 'paragraph',
        text: '**Factorial points** (corners, ±1) help understand basic effects and interactions. **Axial points** (±α) help understand curvature. **Center points** (0) help check the behaviour at the middle and estimate experimental variability. **Replicates** appear as identical rows (most commonly repeated center points) so pure error can be measured.',
      },
      { type: 'heading', text: 'Standard order vs. randomized run order' },
      {
        type: 'paragraph',
        text: '**StdOrder** lists runs in systematic mathematical order. **Run Order** shuffles them randomly so gradual drifts (ambient temperature, catalyst aging, instrument drift) do not look like a factor effect. Always execute in **Run Order**.',
      },
    ],
    tabs: [
      {
        id: 'reading-matrix',
        label: 'Reading the matrix',
        blocks: [
          {
            type: 'text',
            text: 'The design matrix is the table of experiments. Each row represents one experimental run, and each column is a factor.',
          },
          {
            type: 'example',
            text: 'Run 1: Temp = high, pH = high, catalyst concentration = low, and so on.',
          },
          {
            type: 'table',
            headers: ['Symbol', 'Meaning'],
            rows: [
              ['+ / +1', 'High level'],
              ['− / −1', 'Low level'],
              ['0', 'Middle level (center point)'],
            ],
          },
          {
            type: 'callout',
            text: 'These are coded values, not the real units. The platform maps them back to real values such as 80 °C and 120 °C.',
          },
        ],
      },
      {
        id: 'example-plackett-burman',
        label: 'Example: Plackett-Burman',
        blocks: [
          {
            type: 'text',
            text: '7 factors (A to G) in 12 runs, using a predefined mathematical pattern of +1 and −1 instead of 2⁷ = 128 runs.',
          },
          {
            type: 'card',
            title: 'Why exactly 12 experiments?',
            body: 'This design is constructed for run sizes that are multiples of 4. Factors 7, 11, 15, 19 correspond to 8, 12, 16, 20 runs.',
          },
          {
            type: 'text',
            text: 'For 7 factors, an 8-run design is theoretically sufficient. A 12-run design also supports them and leaves more degrees of freedom for error estimation.',
          },
        ],
      },
      {
        id: 'run-counts',
        label: 'Run counts',
        blocks: [
          {
            type: 'text',
            text: 'Formulas below follow standard design definitions; the platform may add center points or replicates depending on your settings.',
          },
          {
            type: 'table',
            headers: ['Design', 'Formula', 'Example'],
            rows: [
              ['Full Factorial', '2^k', '2 factors: 4 runs'],
              ['Fractional Factorial', '2^(k−p)', '4 factors: 2⁴⁻¹ = 8 runs'],
              ['DSD', '2k + 1', '5 factors: 11 runs'],
              ['CCD', '2^k + 2k + center points', '3 factors: 17 runs'],
              ['Box-Behnken', '2k(k−1) + center points', '3 factors: 15 runs'],
            ],
          },
          {
            type: 'callout',
            text: 'All counts exclude additional center points unless stated.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 11 · Matrix Controls & Columns' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Viewing: Coded (-1/+1) / Actual Units',
            text: 'Toggles all factor cells between coded levels (color-coded: -1 blue, 0 slate, +1 amber, axial violet) and engineering units.',
          },
          {
            label: 'Export CSV / Excel (.csv)',
            text: 'Downloads the run matrix as a CSV file for your electronic lab notebook or bench sheet.',
          },
          {
            label: 'Columns',
            text: 'Run (pinned Run ID), StdOrder (pinned standard order), Run Order, Block, one column per factor (A, B, C...), and Notes.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — Converting RUN-001 from Coded to Actual Units',
        setup:
          'In Reaction Optimization & Isomer Control DoE (17-run CCD), RUN-001 (StdOrder 6) has coded settings A = +1, B = -1, C = +1:',
        steps: [
          '**A (Reaction Temperature, 80 / 100 / 120 °C)**: coded +1 → 100 + 1 × 20 = **120 °C**',
          '**B (End Cooling Temperature, -15 / -10 / -5 °C)**: coded -1 → -10 + (-1) × 5 = **-15 °C**',
          '**C (Propylene Dosing Equivalents, 2.0 / 2.3 / 2.6 eq)**: coded +1 → 2.3 + 1 × 0.3 = **2.6 eq**',
        ],
        result: 'The bench chemist runs RUN-001 at **120 °C**, **-15 °C** end cooling, and **2.6 eq** propylene.',
      },
      {
        type: 'workedExample',
        title: 'Plackett-Burman 12-Run Example (How to Read One Row)',
        setup:
          'For up to 11 factors in 12 runs (multiples of 4: 7, 11, 15, 19 factors correspond to 8, 12, 16, 20 runs):',
        steps: [
          'Read Row 1 across the factor columns: **Run 1: A high (+1), B high (+1), C low (−1)...**',
          'For 7 factors, 8 runs are theoretically sufficient, while 12 runs also support them and leave more degrees of freedom for error estimation.',
        ],
        result: 'All 7–11 main effects are screened in 12 runs instead of 2⁷ = 128 or 2¹¹ = 2,048 runs.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Execute runs in the randomized Run Order shown.',
          'Keep the matrix unchanged once lab experiments start.',
        ],
        donts: [
          'Edit factor ranges after the matrix is generated — regenerate the matrix in Step 10 instead.',
          'Skip center points or push them all to the very end.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'Why do some rows repeat?',
            a: 'Those are center-point replicates (all coded factors = 0). Repeating them measures pure run-to-run lab variability.',
          },
          {
            q: 'Why are coded values like ±1.68?',
            a: 'In a Central Composite Design (CCD), axial points sit outside the Low (−1) and High (+1) range at ±α (for 3 factors, α ≈ 1.682) so the model can measure curvature.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Run', meaning: 'One row of the matrix representing a single experiment.' },
          { term: 'Coded value', meaning: 'Dimensionless factor level (−1, 0, +1, or ±α).' },
          { term: 'Standard order (StdOrder)', meaning: 'The unshuffled mathematical order of the design matrix.' },
          { term: 'Run order', meaning: 'The randomized order in which experiments are executed in the lab.' },
          { term: 'Factorial point', meaning: 'Corner run at Low/High (±1) combinations.' },
          { term: 'Axial point', meaning: 'CCD star point at ±α along one factor axis with others at 0.' },
          { term: 'Center point', meaning: 'Run with all continuous factors at 0 (middle level).' },
          { term: 'Replicate', meaning: 'Repeated run at identical settings used to estimate pure error.' },
          { term: 'Degrees of freedom', meaning: 'Independent pieces of information available to estimate terms and residual error.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 12 · Execution',
        text: 'Run the experiments in randomized order and enter batch IDs and measured responses.',
      },
    ],
  },
  'step-execution': {
    id: 'step-execution',
    title: 'Step 12 · Execution',
    intro:
      'Log batch IDs, operators, run statuses, and measured analytical responses directly into the grid as experiments finish.',
    whatToDo: [
      'Mark completed runs as "Completed" and document any anomalies in Observations.',
      'Only mark a run "Excluded" if a genuine lab failure occurred (e.g., power loss or spill).',
    ],
    tip: {
      text: 'Values auto-save when you tab or click out of a cell—keep units consistent with Step 9.',
    },
    pitfall: {
      text: 'Deleting an unexpected result without checking whether it reveals a real edge-of-failure cliff.',
    },
    concepts: [
      { type: 'heading', text: 'Running a DoE study well' },
      {
        type: 'paragraph',
        text: 'Follow the matrix exactly in **Run Order** and keep everything **not in the matrix** constant — use the same raw-material lot where possible, the same reactor/equipment, and the same analytical method.',
      },
      {
        type: 'paragraph',
        text: 'Record the **actual conditions achieved** (not just planned ones) and any deviations in **Observations**, measure every response for every run, and log your **Batch ID** and **Operator** for full traceability.',
      },
      { type: 'heading', text: 'Why center points matter during execution' },
      {
        type: 'paragraph',
        text: 'Center points (highlighted in green in the grid) are spaced through the study. Comparing center-point results from the start, middle, and end of the campaign exposes **time drift** and estimates **experimental variability**.',
      },
      { type: 'heading', text: 'Running one experiment (checklist)' },
      {
        type: 'steps',
        items: [
          { title: 'Check row', text: 'Read the Run Order row and set each factor to its actual value.' },
          { title: 'Execute', text: 'Perform the reaction/work-up while holding non-matrix variables constant.' },
          { title: 'Measure', text: 'Analyze every defined response using the same analytical method and unit.' },
          { title: 'Record', text: 'Enter Batch ID, Operator, Status, all response values, and any Observations.' },
        ],
      },
      { type: 'heading', text: 'When a run fails or is lost' },
      {
        type: 'paragraph',
        text: 'Do not silently replace or fake a failed run. Set its status to **Failed / Aborted** (or **Excluded** if a genuine equipment/lab failure occurred), leave the missing response blank, document why in **Observations**, and notify the analyst — most DoE designs can still be analyzed with a missing run.',
      },
    ],
    tabs: [
      {
        id: 'running-experiments',
        label: 'Running experiments',
        blocks: [
          {
            type: 'text',
            text: 'An experimental run means performing one experiment using one particular combination of factor values from the matrix.',
          },
          {
            type: 'steps',
            items: [
              { title: 'Set factors', text: 'Take a row from the design matrix and set each factor to the value shown.' },
              { title: 'Perform experiment', text: 'Perform the experiment.' },
              { title: 'Measure responses', text: 'Measure each response (assay, impurities, yield, and so on).' },
              { title: 'Enter results', text: 'Enter the measured results for that run.' },
            ],
          },
          {
            type: 'example',
            text: 'Run 1: temp = 80 °C, stirring speed = 100 RPM, reaction time = 2 hrs.',
          },
        ],
      },
      {
        id: 'center-points',
        label: 'Center points',
        blocks: [
          {
            type: 'text',
            text: 'Center points are experiments performed using the middle values of all factors. Example: temperature = 100 °C, stirring speed = 200 RPM, reaction time = 4 hrs.',
          },
          {
            type: 'callout',
            text: 'They help check the behaviour at the middle and estimate experimental variability.',
          },
        ],
      },
      {
        id: 'tips-for-chemists',
        label: 'Tips for chemists',
        blocks: [
          {
            type: 'bullets',
            items: [
              { text: 'Run the experiments with exactly the factor values in the matrix.' },
              { text: 'Enter results for every response.' },
              {
                text: 'If some factors are hard or expensive to change between runs, a split-plot design accounts for restricted randomization.',
              },
            ],
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Execution Grid Controls & Columns' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Search & Status filter',
            text: 'Filter runs by Run ID, Batch ID, Observations, or Status (Planned, In Progress, Completed, Failed / Aborted, Excluded).',
          },
          {
            label: 'Order: Randomized / Standard',
            text: 'Toggle between randomized Run Order and StdOrder.',
          },
          {
            label: 'Auto-save cells',
            text: 'Typing into Batch ID, Operator, response cells (Y1, Y2...), or Observations saves automatically when you tab or click out. If Dataset Locked is active, edits prompt for an audit change reason.',
          },
          {
            label: 'Row highlighting',
            text: 'Center-point rows are tinted green; Excluded/outlier rows are dimmed.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — RUN-001 Execution Row',
        setup:
          'After running RUN-001 at 120 °C, -15 °C end cooling, and 2.6 eq propylene, the chemist logs Status = Completed and enters all five measured responses:',
        steps: [
          '**Y1 (API Chemical Assay)**: `96.4476 %`',
          '**Y2 (2,4-Diisopropylphenol)**: `0.2988 %`',
          '**Y3 (2,4,6-Triisopropylphenol)**: `0.1975 %`',
          '**Y4 (Color & Appearance)**: `17.9729 APHA`',
          '**Y5 (Residual Heptane Content)**: `168.9479 ppm`',
        ],
        result:
          'Once all runs are Completed with responses entered, Step 13 automatically fits the models.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Record actual conditions achieved and note any deviations in Observations.',
          'Run center points spaced across the study rather than all at the end.',
        ],
        donts: [
          'Reorder runs for convenience without a blocking or split-plot plan.',
          'Change the analytical method midway through the study.',
          'Over-round measurements before entering them into the grid.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'What if I cannot hit the planned temperature exactly?',
            a: 'Record the actual temperature achieved in Observations. Small deviations (e.g., ±0.5 °C) are normal; larger deviations should be reviewed with the analyst.',
          },
          {
            q: 'Do I need to repeat a failed run?',
            a: 'Log it as Failed / Aborted with the reason in Observations first. Consult the analyst before repeating so the dataset stays traceable.',
          },
          {
            q: 'Can I enter results in several sittings?',
            a: 'Yes. Every cell auto-saves on blur, so you can mark runs In Progress and enter results as analytical data comes back.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Run status', meaning: 'Execution state: Planned, In Progress, Completed, Failed / Aborted, or Excluded.' },
          { term: 'Dataset lock', meaning: 'Study lock that requires an audit reason when editing recorded measurements.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Step 13 Analysis',
        text: 'Fit statistical models for each response and inspect ANOVA, fit statistics, and factor-response plots.',
      },
    ],
  },
  'step-analysis': STEP_ANALYSIS_GUIDE,
  'step-optimize': {
    id: 'step-optimize',
    title: 'Step 14 · Optimize',
    intro:
      'Use the Interactive Prediction Profiler, Factor–Response Explorer, and Optimal Process Settings to identify robust operating conditions.',
    whatToDo: [
      'Adjust factor sliders or type values in the Prediction Profiler to test what-if operating conditions.',
      'Click "Find Optimal Settings" to calculate model-predicted optimal setpoints and verify robustness.',
    ],
    tip: {
      text: 'Use "Compare with Current Settings" to see how far the optimal setpoint moves from your center point.',
    },
    pitfall: {
      text: 'Treating model-predicted optimal settings as experimentally validated before running confirmation batches.',
    },
    concepts: [
      { type: 'heading', text: 'Multi-response optimization & desirability' },
      {
        type: 'paragraph',
        text: 'Each response has a goal (**Maximize**, **Minimize**, **Target**, or **Within range**) and optional specification limits. The optimizer searches the fitted models for the factor combination that best satisfies all goals together. When responses compete, the solution is a **compromise**, summarized by an overall **desirability score between 0 and 1** (1 = all goals fully met).',
      },
      {
        type: 'paragraph',
        text: 'Predictions are only trustworthy **inside the tested factor ranges** and when the underlying models passed the checks in Step 13.',
      },
      { type: 'heading', text: 'The machine-learning improvement loop' },
      {
        type: 'paragraph',
        text: 'If the chemist is not satisfied with the first optimal settings (for example: **X1 = 96 %, X2 = 97 %, X3 = 98 %**), the experimental dataset collected so far is passed to a machine-learning model (such as **CMOBO** Gaussian Process surrogates). The model learns patterns from the data and proposes new candidate settings; the chemist runs or supplies any missing data not yet at QTPP targets, and the loop repeats. Different algorithms can be tried until targets are met.',
      },
      { type: 'heading', text: 'Experimental confirmation' },
      {
        type: 'paragraph',
        text: 'Before adopting any proposed optimum, always execute **one or more confirmation runs** at the recommended settings and compare the measured lab results against the model-predicted values and prediction intervals.',
      },
    ],
    tabs: [
      {
        id: 'optimal-settings',
        label: 'Optimal settings',
        blocks: [
          {
            type: 'text',
            text: 'The platform finds the best option to execute QbD and gives the optimal settings that are expected to produce the desired results.',
          },
        ],
      },
      {
        id: 'improvement-loop',
        label: 'The improvement loop',
        blocks: [
          {
            type: 'text',
            text: 'If the chemist is not satisfied with the results and wants better settings, a machine-learning loop can be used.',
          },
          {
            type: 'example',
            text: 'Optimal settings in the 1st try: X1 = 96 %, X2 = 97 %, X3 = 98 %.',
          },
          {
            type: 'steps',
            items: [
              {
                title: 'Provide experimental dataset',
                text: 'The dataset of all experimental information so far is given to the model.',
              },
              {
                title: 'Propose new settings',
                text: 'The model learns patterns from the data and proposes another setting.',
              },
              {
                title: 'Chemist decides next step',
                text: '(i) Satisfied with results, go further in the workflow; or (ii) not satisfied, go back and provide the info/data that is still missing or not up to QTPP settings.',
              },
            ],
          },
          {
            type: 'callout',
            text: 'Different machine-learning algorithms can be tried when the user is not satisfied and wants to optimize the settings further.',
          },
        ],
      },
      {
        id: 'after-optimization',
        label: 'After optimization',
        blocks: [
          {
            type: 'text',
            text: 'Robustness: test whether the process still meets specification when factors vary slightly, as in normal operation or scale-up. Used after the optimum is found, to confirm that small drifts do not break quality.',
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Engine Selector: RSM vs. CMOBO' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Existing RSM Optimization',
            text: 'Finds the best settings from your fitted DoE model. Shows Section 1 · Optimization Profiler: Predicted Responses (factor sliders, real-time predicted responses, and Find Optimal Settings), plus Optimal Process Settings.',
          },
          {
            label: 'Constrained Multi-Objective Bayesian Optimization (CMOBO)',
            text: 'Learns from every experiment you run and suggests the next best ones across four numbered sections: 1 Set goals, 2 Review suggestions, 3 Enter lab results, and 4 Review progress.',
          },
        ],
      },
      { type: 'heading', text: 'CMOBO Four-Step Workflow' },
      {
        type: 'bullets',
        items: [
          {
            label: '1 Set goals',
            text: 'Choose Maximize, Minimize, or Hit target and Acceptable range (Min / Max) for each quality attribute, pre-filled from CQA specs when available, then click Suggest next experiments.',
          },
          {
            label: '2 Review suggestions',
            text: 'Inspect Suggested experiment #1 (with Best trade-off badge, Chance all specs are met, spec pass rate, and Why this one?), compare Other suggestions or Compare all in a table, and choose Satisfied with Settings or Not Satisfied.',
          },
          {
            label: '3 Enter lab results',
            text: 'Record observed lab values alongside predicted (mean ± uncertainty), Batch ID, Operator, and optional actual settings deviations, then click Save results and suggest next round.',
          },
          {
            label: '4 Review progress',
            text: 'Explore the Trade-off chart, Optimization log, Progress by round chart, and Round history (with View round to inspect earlier rounds).',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — Desirability Optimum',
        setup:
          'Running desirability optimization on Reaction Optimization & Isomer Control DoE finds an optimum at coded (0, 0, 0) with overall desirability = 1.00:',
        steps: [
          '**Settings**: Reaction Temperature = **100.0 °C**, End Cooling Temperature = **-10.0 °C**, Propylene Dosing Equivalents = **2.3 eq**.',
          '**Predicted responses**: API Chemical Assay = **98.8522 %**, 2,4-Diisopropylphenol = **0.1399 %**, 2,4,6-Triisopropylphenol = **0.0698 %**, Color = **11.9903 APHA**, Residual Heptane = **260.2735 ppm**.',
        ],
        result:
          'Next, run laboratory confirmation batches at 100 °C / -10 °C / 2.3 eq (or use CMOBO if tighter isomer control is needed) before finalizing the control strategy.',
      },
      {
        type: 'workedExample',
        title: 'Propofol Study — CMOBO Four-Step Round',
        setup:
          'In CMOBO mode on Reaction Optimization & Isomer Control DoE, you set goals for API Chemical Assay (Maximize, Min 98.0 %), 2,4-Diisopropylphenol (Minimize, Max 0.15 %), 2,4,6-Triisopropylphenol, Color (APHA), and Residual Heptane (ppm):',
        steps: [
          '**1 Set goals**: Click **Suggest next experiments** using the completed DoE runs.',
          '**2 Review suggestions**: Inspect **Suggested experiment #1** (settings in real °C and eq units, predicted **mean ± uncertainty**, and **Chance all specs are met**).',
          '**3 Enter lab results**: Run the suggested experiment in the lab and enter measured results (for example: Assay **99.7 %**, 2,4-Diisopropylphenol **0.09 %**, 2,4,6-Triisopropylphenol **0.06 %**, Color **8.5 APHA**, Residual Heptane **240.0 ppm**) with your Batch ID.',
          '**4 Review progress**: Check the **Trade-off chart** and **Progress by round** as the model updates for the next round.',
        ],
        result:
          'Once **Suggested experiment #1** meets all CQA limits reliably, click **Satisfied with Settings** to accept and continue to Control & Report.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Verify any predicted optimum with one or more confirmation runs in the lab.',
          'Check that the proposed optimum sits safely inside the tested region.',
        ],
        donts: [
          'Chase a predicted optimum at the extreme edge of the range without checking safety.',
          'Trust predictions from a model that failed lack-of-fit or Predicted R² checks.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'What if goals conflict?',
            a: 'Use response weights/importance and CQA limits to balance trade-offs, or switch to CMOBO to inspect the Pareto front of feasible compromises.',
          },
          {
            q: 'What if the optimum is outside the ranges?',
            a: 'The optimizer constrains solutions to the studied bounds. If the best point sits on a boundary, run a follow-up study centered near that edge only if safe.',
          },
          {
            q: 'How many confirmation runs should I perform?',
            a: 'Run at least 1 to 3 independent confirmation batches at the optimal setpoint and check that measured results fall within the prediction interval.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Desirability', meaning: 'Combined score from 0 to 1 measuring how well a factor setting satisfies all response goals together.' },
          { term: 'Confirmation run', meaning: 'An independent lab experiment run at the predicted optimum to verify model accuracy.' },
          { term: 'Prediction interval', meaning: 'The expected range within which a single new confirmation measurement should fall.' },
          { term: 'Design space', meaning: 'The multidimensional combination of factor ranges demonstrated to provide assurance of quality.' },
          { term: 'Optimum', meaning: 'The factor settings that achieve the best overall desirability or Pareto compromise.' },
          { term: 'Trade-off', meaning: 'Balancing competing responses (e.g., assay/yield vs. impurity formation) when no single point maximizes all.' },
          { term: 'Best trade-off', meaning: 'A suggested experiment where no other suggestion in that round is better on every goal at the same time.' },
          { term: 'Chance all specs are met', meaning: 'Model-estimated probability that all acceptable range limits are met simultaneously at a suggested setting.' },
          { term: 'Round', meaning: 'One cycle of suggesting experiments, running one in the lab, and feeding the result back to improve the model.' },
        ],
      },
      {
        type: 'nextStep',
        label: 'Control & Report',
        text: 'Review the full QA/RA summary, approval sign-off, and export the final PDF report.',
      },
    ],
  },
  'control-report': {
    id: 'control-report',
    title: 'Control & Report',
    intro:
      'This section wraps up the study: the final settings and results are collected here for the control strategy and report.',
    whatToDo: [
      'Review QTPP, CQA, chosen DoE design, optimal settings, and ANOVA / Model Quality sections.',
      'Confirm robustness and sign-off status, then use Print / Save PDF to export the report.',
    ],
    concepts: [
      { type: 'heading', text: 'From optimum to control strategy and report' },
      {
        type: 'paragraph',
        text: 'A DoE study is not finished when the optimizer finds a setpoint. This section brings together the **final settings**, the **supporting evidence** (model quality and confirmation runs), and the **acceptable ranges** into a documented control strategy and report.',
      },
      { type: 'heading', text: 'Target setting, operating range, and robustness' },
      {
        type: 'paragraph',
        text: 'A **target setting** is the recommended nominal value for a factor (for example, 100 °C). The **operating range** is the allowable window around that target where product quality stays within specification. **Robustness** tests whether the process still meets specification when factors vary slightly, as in normal operation or scale-up, after the optimum is found.',
      },
    ],
    tabs: [
      {
        id: 'overview',
        label: 'Overview',
        blocks: [
          {
            type: 'text',
            text: 'This section wraps up the study: the final settings and results are collected here for the control strategy and report.',
          },
          {
            type: 'callout',
            text: 'Robustness is confirmed after the optimum is found, to check that small drifts do not break quality.',
          },
          {
            type: 'text',
            text: 'Use the Print / Save PDF button at the top of the report preview to export a print-ready document; navigation sidebars and interactive guide controls are hidden automatically.',
          },
        ],
      },
      {
        id: 'report-sections',
        label: 'Report sections',
        blocks: [
          {
            type: 'table',
            headers: ['Section', 'What it shows'],
            rows: [
              ['Cover Block', 'Project name, API/product, process summary, version, scale, and approval status.'],
              ['1. QTPP', 'Quality Target Product Profile elements, targets, and justifications.'],
              ['2. CQA', 'Derived Critical Quality Attributes, acceptance criteria, risk scores, and decisions.'],
              ['3. Chosen DoE Design and Rationale', 'Selected experimental design, factors, responses, and run matrix summary.'],
              ['4. Optimal Settings for Best-Quality API', 'Desirability and Bayesian optimal factor settings with predicted responses and confirmation status.'],
              ['5. ANOVA and Model Quality', 'Per-response fit statistics (R², Adjusted R², Predicted R², RMSE), ANOVA tables, and coded factor coefficients.'],
              ['QA / RA Sign-Off', 'Signature table for Prepared By, Reviewed By, and Approved By, plus the Draft banner when not Approved.'],
            ],
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Step 15 · QA / RA Report Preview & Print-Ready View' },
      {
        type: 'bullets',
        items: [
          {
            label: 'Print / Save PDF',
            text: 'Opens the browser print dialog formatted for A4 output; sidebars, interactive controls, and guide pop-ups are hidden automatically.',
          },
          {
            label: 'Cover Block & Sections 1–5',
            text: 'Displays QTPP, CQA Derivation, Chosen DoE Design and Rationale, Optimal Settings (Desirability and Bayesian comparison), and ANOVA and Model Quality (with response tabs on screen and all responses printed sequentially).',
          },
          {
            label: 'Draft Banner & QA / RA Sign-Off',
            text: 'Shows "DRAFT - NOT FOR REGULATORY SUBMISSION" when status is not Approved, followed by the QA / RA Sign-Off signature table.',
          },
        ],
      },
    ],
    workedExample: [
      {
        type: 'workedExample',
        title: 'Propofol Study — Report Assembly',
        setup:
          'In the Propofol report, all upstream steps flow into one structured QA / RA document:',
        steps: [
          '**Sections 1 & 2**: Lists the Propofol QTPP targets and the 5 CQAs (including API Chemical Assay 98.0% - 102.0% and 2,4-Diisopropylphenol NMT 0.10%).',
          '**Sections 3 & 4**: Summarizes the 17-run Central Composite Design (CCD) across Reaction Temperature, End Cooling Temperature, and Propylene Dosing Equivalents, alongside the optimal settings (100.0 °C, -10.0 °C, 2.3 eq).',
          '**Section 5**: Shows the per-response summary table (R², Adjusted R², Predicted R², Adequate Precision, Model p, LOF p, Verdict) and detailed ANOVA / coded coefficients.',
        ],
        result:
          'Ready for QA / RA review and Print / Save PDF export once confirmation runs and sign-off are complete.',
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Include confirmation-run results alongside model-predicted optimal settings.',
          'Review Section 5 (ANOVA and Model Quality) for every response before signing off.',
        ],
        donts: [
          'Report target settings without documenting their tested operating range.',
          'Treat a Draft report as final before confirmation runs and QA / RA sign-off.',
        ],
      },
      { type: 'heading', text: 'Frequently asked questions' },
      {
        type: 'faq',
        items: [
          {
            q: 'Why do all responses print in Section 5 even though I see tabs on screen?',
            a: 'On screen, tabs let you inspect one response at a time. When printing or saving to PDF, the layout expands every response sequentially so nothing is hidden.',
          },
          {
            q: 'Why does the Draft banner appear?',
            a: 'Whenever the study status is not Approved, the report displays a DRAFT banner so unapproved work is clearly marked.',
          },
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Control strategy', meaning: 'The planned set of controls (target settings, operating ranges, and testing) that ensures consistent product quality.' },
          { term: 'Operating range', meaning: 'The allowable range around a target setting within which the process meets specification.' },
          { term: 'Robustness', meaning: 'Ability of the process to meet specification when factors vary slightly during normal operation or scale-up.' },
          { term: 'Scale-up', meaning: 'Transferring a process from laboratory scale to larger pilot or commercial equipment.' },
        ],
      },
    ],
  },
  dashboard: {
    id: 'dashboard',
    title: 'Dashboard',
    intro:
      'Manage API products and track progress across the Define, Assess, Experiment, and Report stages.',
    whatToDo: [
      'Create or select an API product to open its QbD and DoE workspace.',
      'Use the sidebar status icons (green check = Done, amber clock = In progress) to track section completion.',
    ],
    concepts: [
      { type: 'heading', text: 'End-to-end workflow (Define → Assess → Experiment → Report)' },
      {
        type: 'paragraph',
        text: '**Define** sets up your Process Flow stages, DS-QTPP & CQAs (outputs), and CMAs & CPPs per stage. **Assess** runs Risk Assessment (FMEA) to score and filter parameters down to high-risk candidates. **Experiment** runs DoE Studies (Steps 8–14), where **Factors flow from FMEA** and **Responses flow from CQAs**. **Report** collects everything in Control & Report.',
      },
      { type: 'heading', text: 'How sidebar completion status works' },
      {
        type: 'bullets',
        items: [
          { label: '1. Process Flow', text: 'Done (green check) when Process Flow is approved; In progress (amber clock) once at least one unit operation is added.' },
          { label: '2. DS-QTPP & CQAs', text: 'Done when both QTPP and CQA items exist; In progress when only one has items.' },
          { label: '3. CMAs & CPPs', text: 'Done when every unit operation has parameters defined; In progress when some do.' },
          { label: '4. Risk (FMEA)', text: 'Done when risk assessments cover at least one per unit operation; In progress when at least one exists.' },
          { label: '5. DoE Studies', text: 'Done when all studies are Approved, Completed, Analyzed, or Optimized; In progress when studies exist.' },
          { label: '6. Control & Report', text: 'Done when at least one study is Approved, Completed, or Optimized; In progress when a design is selected.' },
        ],
      },
    ],
    tabs: [
      {
        id: 'workflow-overview',
        label: 'Workflow overview',
        blocks: [
          {
            type: 'steps',
            items: [
              {
                title: 'Define',
                text: 'Process Flow, DS-QTPP & CQAs, CMAs & CPPs.',
              },
              {
                title: 'Assess',
                text: 'Risk FMEA filters parameters down to the high-risk ones.',
              },
              {
                title: 'Experiment',
                text: 'DoE Studies: Factors, Responses, Plan & Design, Matrix, Execution, Analysis, Optimize.',
              },
              {
                title: 'Report',
                text: 'Control & Report.',
              },
            ],
          },
          {
            type: 'callout',
            text: 'Factors come from the FMEA step. Responses come from the CQA step.',
          },
        ],
      },
      {
        id: 'status-icons',
        label: 'Status icons',
        blocks: [
          {
            type: 'table',
            headers: ['Icon', 'Meaning'],
            rows: [
              ['Green check', 'Done — the section is complete (e.g., Process Flow approved or DoE study completed/optimized).'],
              ['Amber clock', 'In progress — work has started in that section and is not yet complete.'],
              ['Muted circle', 'Not started — no items defined in that section yet.'],
              ['Muted lock', 'Locked — open a project first or complete the prior step first.'],
            ],
          },
        ],
      },
    ],
    inThisPlatform: [
      { type: 'heading', text: 'Dashboard Controls & Product Cards' },
      {
        type: 'bullets',
        items: [
          {
            label: '+ New Product',
            text: 'Opens the Create API Product modal (Product Name, API / Drug Substance Name, Therapeutic Area, Description).',
          },
          {
            label: 'Product cards',
            text: 'Show product name, API name, therapeutic area tag, description, project count, Open link, and a delete icon.',
          },
        ],
      },
    ],
    mistakesAndTips: [
      {
        type: 'doDont',
        dos: [
          'Keep one API product per drug substance and organize separate routes or studies as projects inside it.',
          'Follow the sidebar steps in order so FMEA and CQA links populate DoE Studies automatically.',
        ],
        donts: [
          'Skip Process Flow or CQAs and try to start DoE Studies before stages exist.',
        ],
      },
    ],
    glossary: [
      {
        type: 'glossary',
        items: [
          { term: 'Product', meaning: 'Top-level drug substance / API container holding one or more development projects.' },
          { term: 'Project', meaning: 'A specific development campaign (e.g., Propofol API Synthesis & Crystallization Optimization) within a product.' },
        ],
      },
      {
        type: 'nextStep',
        label: '1. Process Flow',
        text: 'Start with Process Flow by selecting a product and defining your manufacturing stages.',
      },
    ],
  },
};

export function getGuide(id: string): GuideContent | undefined {
  return GUIDE_REGISTRY[id];
}
