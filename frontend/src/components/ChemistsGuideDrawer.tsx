import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookOpen, CheckCircle2, HelpCircle, Lightbulb, AlertTriangle, X } from 'lucide-react';

export type DoeStepId =
  | 'factors'
  | 'responses'
  | 'plan'
  | 'matrix'
  | 'execute'
  | 'analyze'
  | 'optimize';

interface StepGuideContent {
  title: string;
  summary: string;
  checklist: string[];
  chemistTip: string;
  pitfall: string;
}

const STEP_GUIDES: Record<DoeStepId, StepGuideContent> = {
  factors: {
    title: 'Step 9 · Defining Factors',
    summary:
      'Select the process parameters (temperature, equivalence, pH, time) you will intentionally vary in the lab and set their practical Low (-1), Center (0), and High (+1) operating ranges.',
    checklist: [
      'Import high-risk CPPs/CMAs directly from your FMEA or add custom parameters.',
      'Ensure Low and High levels are wide enough to see a real chemical effect, but safe to run.',
    ],
    chemistTip:
      'Keep your center point (0) at your current best-known baseline process condition.',
    pitfall:
      'Setting factor ranges too narrow (e.g., 58–62 °C) can hide real effects inside analytical noise.',
  },
  responses: {
    title: 'Step 10 · Defining Responses',
    summary:
      'Specify what you will measure for each run (e.g., HPLC Assay %, Total Impurities %, Isolated Yield %) and whether each response should be maximized, minimized, or targeted.',
    checklist: [
      'Import linked CQAs or define analytical responses with clear units.',
      'Pair primary yield goals with impurity/selectivity constraints so optimization stays balanced.',
    ],
    chemistTip:
      'Always include at least one impurity or side-product response alongside yield so you do not optimize into a dirty reaction.',
    pitfall:
      'Forgetting to align analytical units across runs before entering execution data.',
  },
  plan: {
    title: 'Step 11 · Experimental Plan & Design',
    summary:
      'Choose your chemistry goal in Part A (Screening, Understanding, or Optimization) and pick the lab run plan in Part B that fits your safety limits and schedule.',
    checklist: [
      'Pick "Optimization / Sweet Spot" if you expect yield or purity to peak and then drop.',
      'Toggle split-run blocking if runs span multiple days, reagent lots, or instruments.',
      'Use Box-Behnken (BBD) or Face-Centered CCD if extreme corner combinations are unsafe.',
    ],
    chemistTip:
      'Center-point replicates are your built-in insurance policy—they measure lab reproducibility and catch curvature.',
    pitfall:
      'Running a 2-level screening design when you actually need to locate a curved peak.',
  },
  matrix: {
    title: 'Step 13–16 · Matrix & Approval',
    summary:
      'Review the randomized lab run table, verify all factor combinations are physically safe to execute, export the run sheet for the bench, and record approval.',
    checklist: [
      'Toggle between Coded (-1/+1) and Actual Units to double-check every setpoint.',
      'Export CSV or Excel for your electronic lab notebook (ELN) or bench printout.',
    ],
    chemistTip:
      'Always run the matrix in the randomized Run Order—never group all highs first—to prevent time-drift bias.',
    pitfall:
      'Skipping center-point runs or running them all at the very end instead of spaced across the study.',
  },
  execute: {
    title: 'Step 17–19 · Execution & Data Entry',
    summary:
      'Log batch IDs, operators, run statuses, and measured analytical responses directly into the grid as experiments finish.',
    checklist: [
      'Mark completed runs as "Completed" and document any anomalies in Observations.',
      'Only mark a run "Excluded" if a genuine lab failure occurred (e.g., power loss or spill).',
    ],
    chemistTip:
      'Values auto-save when you tab or click out of a cell—keep units consistent with Step 10.',
    pitfall:
      'Deleting an unexpected result without checking whether it reveals a real edge-of-failure cliff.',
  },
  analyze: {
    title: 'Step 20–26 · Statistical Analysis',
    summary:
      'Fit the mathematical model for each response, check which parameters are statistically significant on the Pareto chart, and verify model diagnostics.',
    checklist: [
      'Inspect the Pareto chart: bars crossing the p = 0.05 dashed line are real drivers.',
      'Check Actual vs. Predicted (points near the 45° line) and Residuals vs. Predicted (random scatter).',
    ],
    chemistTip:
      'Look at R², Adjusted R², and Predicted R² together—if Predicted R² is much lower, the model may be overfit.',
    pitfall:
      'Trusting a model with a significant Lack-of-Fit without checking for curvature or outliers.',
  },
  optimize: {
    title: 'Step 27–30 · Optimization & Design Space',
    summary:
      'Use the Prediction Profiler, multi-response Desirability, 2D Sweet Spot overlay, and Monte Carlo simulation to lock in robust operating ranges.',
    checklist: [
      'Run "Find Optimal Setpoints" to balance yield and impurity targets simultaneously.',
      'Plot the 2D Design Space overlay and test robustness with 5,000 Monte Carlo simulations.',
    ],
    chemistTip:
      'Pick a setpoint comfortably inside the green Sweet Spot rather than right on its boundary.',
    pitfall:
      'Operating on a steep cliff edge where small temperature/pH drift causes out-of-spec batches.',
  },
};

export const ChemistsGuideDrawer: React.FC<{ activeStep: DoeStepId }> = ({ activeStep }) => {
  const [open, setOpen] = useState(false);
  const guide = STEP_GUIDES[activeStep] || STEP_GUIDES.plan;

  useEffect(() => {
    const onCommandAction = (e: Event) => {
      const detail = (e as CustomEvent<{ action?: string }>).detail;
      if (detail?.action === 'open-guide') {
        setOpen(true);
      }
    };
    window.addEventListener('qbd:command-action', onCommandAction);
    return () => window.removeEventListener('qbd:command-action', onCommandAction);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/80 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Guide</span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md backdrop-blur-xl bg-white/90 border-l border-slate-200/90 shadow-2xl p-6 overflow-y-auto flex flex-col justify-between animate-step-in">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                    Chemist&apos;s Guide
                  </div>
                  <Dialog.Title className="text-base font-bold text-slate-900">
                    {guide.title}
                  </Dialog.Title>
                </div>
              </div>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close guide"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>

            <Dialog.Description className="text-sm text-slate-600 leading-relaxed">
              {guide.summary}
            </Dialog.Description>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                What to do here
              </div>
              <ul className="space-y-2">
                {guide.checklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/70 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                <Lightbulb className="w-4 h-4 text-indigo-600" />
                Bench Chemist Tip
              </div>
              <p className="text-xs text-indigo-950/80 leading-relaxed">{guide.chemistTip}</p>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Common Pitfall to Avoid
              </div>
              <p className="text-xs text-amber-950/80 leading-relaxed">{guide.pitfall}</p>
            </div>
          </div>

          <div className="pt-5 mt-6 border-t border-slate-200/80 flex justify-end">
            <Dialog.Close asChild>
              <button
                type="button"
                className="btn-press px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Got it, back to workspace
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
