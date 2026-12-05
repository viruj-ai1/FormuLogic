import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Columns3,
  Droplets,
  Filter,
  FlaskConical,
  GitMerge,
  Grid2x2,
  HelpCircle,
  Info,
  Layers,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import type { DesignRecommendation, DoeFactor, DoeStudy } from '../api/client';
import { TermPopover } from './TermPopover';
import { ReviewCommentPill } from './ReviewCommentPill';

export interface ModelFormState {
  main_effects: boolean;
  two_factor_interactions: boolean;
  quadratic_effects: boolean;
  higher_order_terms: boolean;
  blocking_effects: boolean;
}

interface ExperimentalPlanSetupProps {
  selectedStudy: DoeStudy;
  factors: DoeFactor[];
  modelForm: ModelFormState;
  setModelForm: React.Dispatch<React.SetStateAction<ModelFormState>>;
  recommendations: DesignRecommendation[];
  loadingRecommendations: boolean;
  recommendError: string;
  onRetryRecommendations: () => void;
  onConfirmDesign: (designName: string) => Promise<void>;
  onGoToFactors: () => void;
}

interface ScenarioDef {
  id: 'screening' | 'understanding' | 'optimization' | 'complex';
  title: string;
  subtitle: string;
  example: string;
  pill: string;
  terms: {
    main_effects: boolean;
    two_factor_interactions: boolean;
    quadratic_effects: boolean;
    higher_order_terms: boolean;
  };
}

const SCENARIOS: readonly ScenarioDef[] = [
  {
    id: 'screening',
    title: 'Quick Screening',
    subtitle: 'Which parameters matter most?',
    example:
      'Tests each parameter on its own to spot which ones raise or lower yield, purity, or impurity.',
    pill: 'Direct effects only',
    terms: {
      main_effects: true,
      two_factor_interactions: false,
      quadratic_effects: false,
      higher_order_terms: false,
    },
  },
  {
    id: 'understanding',
    title: 'Process Understanding',
    subtitle: 'Do parameters depend on each other?',
    example:
      'Checks individual impacts and parameter synergy (e.g., whether catalyst or pH effect depends on temperature).',
    pill: 'Direct + parameter pairs',
    terms: {
      main_effects: true,
      two_factor_interactions: true,
      quadratic_effects: false,
      higher_order_terms: false,
    },
  },
  {
    id: 'optimization',
    title: 'Optimization / Sweet Spot',
    subtitle: 'Find peak yield, purity, or separation',
    example:
      'Maps curved peaks where performance rises to an optimum and drops if pushed too far (e.g., >65 °C degradation).',
    pill: 'Full optimization (curved peak)',
    terms: {
      main_effects: true,
      two_factor_interactions: true,
      quadratic_effects: true,
      higher_order_terms: false,
    },
  },
  {
    id: 'complex',
    title: 'Complex / Steep Kinetics',
    subtitle: 'Non-standard or S-shaped behavior',
    example:
      'Captures sharp, asymmetric shifts when 3+ parameters move together; rarely needed and requires more runs.',
    pill: 'Complex curves (high run count)',
    terms: {
      main_effects: true,
      two_factor_interactions: true,
      quadratic_effects: true,
      higher_order_terms: true,
    },
  },
];

const SCENARIO_ICONS: Record<ScenarioDef['id'], React.FC<{ className?: string }>> = {
  screening: Filter,
  understanding: GitMerge,
  optimization: Target,
  complex: Activity,
};

const DESIGN_ICONS: Record<DesignKind, React.FC<{ className?: string }>> = {
  ccd: Target,
  bbd: ShieldCheck,
  dsd: SlidersHorizontal,
  factorial: Grid2x2,
  splitplot: Layers,
  mixture: Droplets,
  optimal: Sparkles,
};

const RadialScoreGauge: React.FC<{ score: number; highlight?: boolean }> = ({
  score,
  highlight = false,
}) => {
  const clamped = Math.min(100, Math.max(0, score));
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const strokeColor = highlight ? '#059669' : '#4f46e5';
  const trackColor = highlight ? '#d1fae5' : '#e0e7ff';

  return (
    <div
      className="relative w-12 h-12 shrink-0 flex items-center justify-center"
      title={`Suitability Match: ${clamped}/100`}
    >
      <svg viewBox="0 0 44 44" className="w-12 h-12 -rotate-90">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth="4"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-300 ease-out"
        />
      </svg>
      <span
        className={`absolute text-[11px] font-bold tabular-nums ${
          highlight ? 'text-emerald-700' : 'text-indigo-700'
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
};

type DesignKind = 'ccd' | 'bbd' | 'dsd' | 'factorial' | 'splitplot' | 'mixture' | 'optimal';

function classifyDesign(designName: string): DesignKind {
  const lower = designName.toLowerCase();
  if (lower.includes('central composite') || lower.includes('ccd')) return 'ccd';
  if (lower.includes('box-behnken') || lower.includes('bbd')) return 'bbd';
  if (lower.includes('definitive screening') || lower.includes('dsd')) return 'dsd';
  if (lower.includes('split-plot')) return 'splitplot';
  if (lower.includes('mixture') || lower.includes('vertices')) return 'mixture';
  if (lower.includes('factorial')) return 'factorial';
  return 'optimal';
}

interface ChemistDesignMeta {
  headline: string;
  bestFor: string;
  altLabel: string;
  whatYouDo: string;
  safetyTradeoff: string;
  vifNote: string;
}

function getChemistDesignMeta(
  kind: DesignKind,
  scenarioId: ScenarioDef['id'] | undefined,
  faceCentered: boolean
): ChemistDesignMeta {
  switch (kind) {
    case 'ccd':
      return {
        headline: 'Central Composite Design (CCD)',
        bestFor: 'Best for mapping curved peaks & finding the sweet spot',
        altLabel: 'Alternative — Full Response Surface',
        whatYouDo: faceCentered
          ? 'Tests 3 settings per parameter (low, center, high) at corners, face centers, and repeat center points—keeping every run inside your ±1 limits.'
          : 'Tests 5 settings per parameter—the corner highs/lows, repeat center points for reproducibility, and slightly extended star points to map curvature.',
        safetyTradeoff: faceCentered
          ? 'Face-Centered mode active: All axial points stay within your normal low/high bounds, protecting temperature, pressure, or equipment limits.'
          : 'Heads up: Extended axial points may push outside your safe temperature/pressure limits unless you enable Face-Centered mode.',
        vifNote: 'Low VIF (~1.0–1.3): Parameter effects and curvature are cleanly separated.',
      };
    case 'bbd':
      return {
        headline: 'Box-Behnken Design (BBD)',
        bestFor: 'Best for curved optimization without extreme corner runs',
        altLabel: 'Alternative — Safer Extremes',
        whatYouDo:
          'Tests 3 settings per parameter (low, center, high) at edge midpoints plus repeat center runs—never running all factors at extreme highs or lows at once.',
        safetyTradeoff:
          'Safe corners: Never tests all extreme highs/lows simultaneously—great if extreme combinations cause runaway reactions, decomposition, or precipitation.',
        vifNote: 'Low VIF (~1.0–1.2): Clean estimation of curvature and interactions.',
      };
    case 'dsd':
      return {
        headline: 'Definitive Screening Design (DSD)',
        bestFor: 'Best for screening 4+ parameters while detecting curvature',
        altLabel: 'Alternative — Lean Screening + Curvature',
        whatYouDo:
          'Tests 3 settings per parameter in a compact, balanced matrix that separates individual effects from interactions and flags curved behavior early.',
        safetyTradeoff:
          'Lean lab budget: Keeps run count low for 4+ parameters, though it assumes only a few factors drive most of the response.',
        vifNote: 'Near-orthogonal main effects: Main effects are unconfounded with 2-factor interactions.',
      };
    case 'factorial':
      return {
        headline: '2-Level Factorial Design',
        bestFor: 'Best for screening which parameters & pairs matter most',
        altLabel:
          scenarioId === 'optimization' || scenarioId === 'complex'
            ? 'Not ideal for peak-finding — Screens main effects only'
            : 'Alternative — Classic Screening',
        whatYouDo:
          'Tests each parameter at 2 settings (low and high) across corner combinations, plus repeat center runs to check whether curvature is present.',
        safetyTradeoff:
          'Screening only: Tells you which parameters matter and if curvature exists, but cannot pinpoint a curved optimum without follow-up axial runs.',
        vifNote: 'VIF = 1.0 (orthogonal): Zero correlation between main effects in full/Res V designs.',
      };
    case 'splitplot':
      return {
        headline: 'Split-Plot Optimal Design',
        bestFor: 'Best when some parameters are hard to change between runs',
        altLabel: 'Alternative — Grouped Hard-to-Change Runs',
        whatYouDo:
          'Groups hard-to-change settings (like reactor jacket temperature or catalyst lot) into whole blocks and varies easier parameters within each block.',
        safetyTradeoff:
          'Practical workflow: Saves major setup/equilibration time in the lab; requires keeping track of block/whole-plot groupings during analysis.',
        vifNote: 'Block-structured variance: Separates whole-plot setup error from within-block error.',
      };
    case 'mixture':
      return {
        headline: 'Mixture Optimal Design',
        bestFor: 'Best for solvent blends or formulations summing to 100%',
        altLabel: 'Alternative — Formulation / Blending',
        whatYouDo:
          'Varies component proportions (e.g., solvent A + solvent B + co-solvent = 100%) across pure vertices, edge blends, and interior check points.',
        safetyTradeoff:
          'Proportion-aware: Respects sum-to-100% and min/max component bounds so you never get impossible recipes.',
        vifNote: 'Scheffé mixture model: Evaluates blending synergies rather than independent levels.',
      };
    case 'optimal':
    default:
      return {
        headline: 'Custom Optimal Design',
        bestFor: 'Best for constrained spaces, mixed factor types, or tight budgets',
        altLabel: 'Alternative — Flexible / Constrained Spaces',
        whatYouDo:
          'Uses an algorithmic selection of lab runs tailored to your exact parameter types, operating constraints, and available run budget.',
        safetyTradeoff:
          'Flexible fit: Works when standard grids violate forbidden regions or mix continuous and categorical settings.',
        vifNote: 'Check VIFs: Constrained spaces can introduce slight correlation between terms.',
      };
  }
}

const DesignMiniDiagram: React.FC<{ kind: DesignKind; faceCentered?: boolean }> = ({
  kind,
  faceCentered,
}) => {
  if (kind === 'ccd') {
    const axialOffset = faceCentered ? 0 : 9;
    return (
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 shrink-0 text-indigo-600"
        aria-label="Central Composite Design schematic"
      >
        <rect
          x="18"
          y="18"
          width="36"
          height="36"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />
        {/* Corner points */}
        <circle cx="18" cy="18" r="3.2" fill="currentColor" />
        <circle cx="54" cy="18" r="3.2" fill="currentColor" />
        <circle cx="18" cy="54" r="3.2" fill="currentColor" />
        <circle cx="54" cy="54" r="3.2" fill="currentColor" />
        {/* Axial / star points */}
        <circle cx={36} cy={18 - axialOffset} r="3.2" fill="#0ea5e9" />
        <circle cx={36} cy={54 + axialOffset} r="3.2" fill="#0ea5e9" />
        <circle cx={18 - axialOffset} cy={36} r="3.2" fill="#0ea5e9" />
        <circle cx={54 + axialOffset} cy={36} r="3.2" fill="#0ea5e9" />
        {/* Center replicate */}
        <circle cx="36" cy="36" r="4" fill="#10b981" />
      </svg>
    );
  }

  if (kind === 'bbd') {
    return (
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 shrink-0 text-indigo-600"
        aria-label="Box-Behnken Design schematic"
      >
        <rect
          x="16"
          y="16"
          width="40"
          height="40"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />
        {/* Avoided corners */}
        <path d="M13 13 L19 19 M19 13 L13 19" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M53 13 L59 19 M59 13 L53 19" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M13 53 L19 59 M19 53 L13 59" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M53 53 L59 59 M59 53 L53 59" stroke="#cbd5e1" strokeWidth="1.5" />
        {/* Edge midpoints */}
        <circle cx="36" cy="16" r="3.5" fill="currentColor" />
        <circle cx="36" cy="56" r="3.5" fill="currentColor" />
        <circle cx="16" cy="36" r="3.5" fill="currentColor" />
        <circle cx="56" cy="36" r="3.5" fill="currentColor" />
        {/* Center replicate */}
        <circle cx="36" cy="36" r="4" fill="#10b981" />
      </svg>
    );
  }

  if (kind === 'factorial') {
    return (
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 shrink-0 text-indigo-600"
        aria-label="2-Level Factorial schematic"
      >
        <rect
          x="16"
          y="16"
          width="40"
          height="40"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.5"
        />
        <circle cx="16" cy="16" r="3.6" fill="currentColor" />
        <circle cx="56" cy="16" r="3.6" fill="currentColor" />
        <circle cx="16" cy="56" r="3.6" fill="currentColor" />
        <circle cx="56" cy="56" r="3.6" fill="currentColor" />
        <circle cx="36" cy="36" r="3.6" fill="#10b981" />
      </svg>
    );
  }

  if (kind === 'mixture') {
    return (
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 shrink-0 text-indigo-600"
        aria-label="Mixture Design schematic"
      >
        <polygon
          points="36,12 12,56 60,56"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        <circle cx="36" cy="12" r="3.3" fill="currentColor" />
        <circle cx="12" cy="56" r="3.3" fill="currentColor" />
        <circle cx="60" cy="56" r="3.3" fill="currentColor" />
        <circle cx="24" cy="34" r="3" fill="#0ea5e9" />
        <circle cx="48" cy="34" r="3" fill="#0ea5e9" />
        <circle cx="36" cy="56" r="3" fill="#0ea5e9" />
        <circle cx="36" cy="41" r="3.6" fill="#10b981" />
      </svg>
    );
  }

  if (kind === 'splitplot') {
    return (
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 shrink-0 text-indigo-600"
        aria-label="Split-Plot Design schematic"
      >
        <rect x="10" y="12" width="22" height="48" rx="4" fill="#eef2ff" stroke="currentColor" strokeOpacity="0.4" />
        <rect x="40" y="12" width="22" height="48" rx="4" fill="#ecfdf5" stroke="#10b981" strokeOpacity="0.4" />
        <circle cx="21" cy="24" r="3" fill="currentColor" />
        <circle cx="21" cy="36" r="3" fill="currentColor" />
        <circle cx="21" cy="48" r="3" fill="currentColor" />
        <circle cx="51" cy="24" r="3" fill="#10b981" />
        <circle cx="51" cy="36" r="3" fill="#10b981" />
        <circle cx="51" cy="48" r="3" fill="#10b981" />
      </svg>
    );
  }

  // DSD or Custom Optimal
  return (
    <svg
      viewBox="0 0 72 72"
      className="w-14 h-14 shrink-0 text-indigo-600"
      aria-label="Balanced Experimental Design schematic"
    >
      <rect
        x="14"
        y="14"
        width="44"
        height="44"
        rx="6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      <circle cx="22" cy="22" r="3.2" fill="currentColor" />
      <circle cx="50" cy="24" r="3.2" fill="#0ea5e9" />
      <circle cx="24" cy="48" r="3.2" fill="#0ea5e9" />
      <circle cx="48" cy="50" r="3.2" fill="currentColor" />
      <circle cx="36" cy="36" r="3.8" fill="#10b981" />
      <circle cx="36" cy="18" r="2.8" fill="currentColor" />
    </svg>
  );
};

export const ExperimentalPlanSetup: React.FC<ExperimentalPlanSetupProps> = ({
  selectedStudy,
  factors,
  modelForm,
  setModelForm,
  recommendations,
  loadingRecommendations,
  recommendError,
  onRetryRecommendations,
  onConfirmDesign,
  onGoToFactors,
}) => {
  const [selectedDesignName, setSelectedDesignName] = useState<string>('');
  const [faceCenteredCCD, setFaceCenteredCCD] = useState<boolean>(false);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [expandedStats, setExpandedStats] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  const activeScenario = SCENARIOS.find(
    (s) =>
      s.terms.main_effects === modelForm.main_effects &&
      s.terms.two_factor_interactions === modelForm.two_factor_interactions &&
      s.terms.quadratic_effects === modelForm.quadratic_effects &&
      s.terms.higher_order_terms === modelForm.higher_order_terms
  );

  const objLower = (selectedStudy.objective || '').toLowerCase();
  const recommendedScenarioId =
    objLower === 'screening' || objLower === 'characterization' ? 'understanding' : 'optimization';

  const k = Math.max(1, factors.length);
  const estParams =
    1 +
    (modelForm.main_effects ? k : 0) +
    (modelForm.two_factor_interactions ? (k * (k - 1)) / 2 : 0) +
    (modelForm.quadratic_effects ? k : 0) +
    (modelForm.higher_order_terms ? Math.max(1, Math.floor((k * (k - 1) * (k - 2)) / 6) + k) : 0) +
    (modelForm.blocking_effects ? 1 : 0);
  const estRuns = estParams + (modelForm.blocking_effects ? 5 : 4);
  const runImpact = modelForm.higher_order_terms
    ? {
        level: 'High',
        segments: 3,
        dotClass: 'bg-rose-500',
        barClass: 'bg-rose-500',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
        note: `~${estRuns}+ experiments for ${k} factor${k === 1 ? '' : 's'} — heavy lab workload; complex curves are rarely needed.`,
      }
    : modelForm.quadratic_effects
      ? {
          level: 'Medium',
          segments: 2,
          dotClass: 'bg-amber-500',
          barClass: 'bg-amber-500',
          badgeClass: 'bg-amber-50 text-amber-800 border-amber-200/80',
          note: `~${estRuns} experiments for ${k} factor${k === 1 ? '' : 's'} — standard optimization budget to map curved peaks.`,
        }
      : {
          level: 'Low',
          segments: 1,
          dotClass: 'bg-emerald-500',
          barClass: 'bg-emerald-500',
          badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
          note: `~${estRuns} experiments for ${k} factor${k === 1 ? '' : 's'} — lean screening budget with minimal reagent use.`,
        };

  // Sync selectedDesignName to existing study selection or top-ranked recommendation
  useEffect(() => {
    if (recommendations.length === 0) return;
    const stillValid = recommendations.some((r) => r.design_name === selectedDesignName);
    if (stillValid) return;
    if (
      selectedStudy.selected_design &&
      recommendations.some((r) => r.design_name === selectedStudy.selected_design)
    ) {
      setSelectedDesignName(selectedStudy.selected_design);
    } else {
      const topFeasible = recommendations.find((r) => r.feasible) || recommendations[0];
      setSelectedDesignName(topFeasible.design_name);
    }
  }, [recommendations, selectedStudy.selected_design, selectedDesignName]);

  const topRecommendation = recommendations.find((r) => r.feasible) || recommendations[0];
  const chosenDesign =
    recommendations.find((r) => r.design_name === selectedDesignName) || topRecommendation;
  const centerReplicates = Math.max(3, selectedStudy.center_points || 3);

  const handleConfirm = async () => {
    if (!chosenDesign || submitting) return;
    setSubmitting(true);
    try {
      await onConfirmDesign(chosenDesign.design_name);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-step-in">
      {/* Unified Step Header */}
      <div className="card-surface overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500" />
        <div className="bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/50 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 uppercase tracking-wider mb-0.5">
                Step 11 · Experimental Plan Setup
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                From Chemistry Goal to Your Lab Run Plan
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                Tell us what you want to learn at the bench in Part A—Part B updates live with the best-fit experimental plan.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200/80 text-slate-700 font-medium shadow-2xs">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">
                A
              </span>
              Chemistry Goal
            </span>
            <span className="text-slate-400">→</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200/80 text-slate-700 font-medium shadow-2xs">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center">
                B
              </span>
              Recommended Lab Plan
            </span>
          </div>
        </div>
      </div>

      {/* PART A: Define Your Chemistry Goal */}
      <section className="card-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-base font-semibold text-slate-900">
                Part A · Define Your Chemistry Goal
              </h4>
              <p className="text-xs text-slate-500">
                Choose the behavior you expect in the reaction—no statistical jargon required.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-medium text-slate-500">Estimated Lab Effort</span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {[1, 2, 3].map((seg) => (
                <span
                  key={seg}
                  className={`h-2 w-4 rounded-full transition-colors duration-200 ${
                    seg <= runImpact.segments ? runImpact.barClass : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold border tabular-nums ${runImpact.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${runImpact.dotClass}`} />
              {runImpact.level}
            </span>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Define Your Chemistry Goal"
          className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
        >
          {SCENARIOS.map((sc) => {
            const isSelected = activeScenario?.id === sc.id;
            const isRecommended = recommendedScenarioId === sc.id;
            const ScenarioIcon = SCENARIO_ICONS[sc.id];
            return (
              <motion.button
                key={sc.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                onClick={() =>
                  setModelForm((prev) => ({
                    ...prev,
                    ...sc.terms,
                  }))
                }
                className={`min-h-[44px] text-left p-5 rounded-xl border cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/30 ring-4 ring-indigo-500/10 shadow-sm'
                    : 'border-slate-200/80 bg-white shadow-sm hover:border-indigo-300/80 hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                      <ScenarioIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900">{sc.title}</span>
                        {isRecommended && (
                          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                            Recommended
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-medium text-indigo-700 mt-0.5">{sc.subtitle}</div>
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-600 text-white shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Active
                    </span>
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300 bg-white shrink-0 mt-0.5" />
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">{sc.example}</p>
                <div className="mt-3">
                  <span className="inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                    {sc.pill}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Standalone Split-Run Toggle */}
        <label
          className={`min-h-[44px] flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all duration-150 focus-within:ring-2 focus-within:ring-indigo-500 ${
            modelForm.blocking_effects
              ? 'border-indigo-300 bg-indigo-50/40 ring-1 ring-indigo-200/60'
              : 'border-slate-200/80 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          <input
            type="checkbox"
            checked={modelForm.blocking_effects}
            onChange={(e) =>
              setModelForm((prev) => ({ ...prev, blocking_effects: e.target.checked }))
            }
            className="mt-0.5 h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer shrink-0"
          />
          <div className="flex-1">
            <div className="text-sm font-semibold text-slate-900">
              Will runs be split across different days, reagent lots, or instruments?
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Separates day-to-day, reagent-batch, or equipment variation from true reaction behavior—Part B updates automatically.
            </p>
          </div>
        </label>

        <p className="text-xs text-slate-500 flex items-center gap-1.5 tabular-nums">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {runImpact.note}
        </p>
      </section>

      {/* PART B: Your Recommended Lab Plan */}
      <section className="card-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-base font-semibold text-slate-900">
                Part B · Your Recommended Lab Plan
              </h4>
              <p className="text-xs text-slate-500">
                Ranked dynamically for your {factors.length} factor{factors.length === 1 ? '' : 's'} and Part A chemistry goal.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {loadingRecommendations && (
              <span className="inline-flex items-center gap-1.5 text-xs text-indigo-600 font-medium px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100">
                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                Updating recommendations...
              </span>
            )}
            {recommendations.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                aria-expanded={showCompare}
                className={`btn-press min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  showCompare
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                {showCompare ? 'Hide Comparison' : 'Compare Designs'}
              </button>
            )}
          </div>
        </div>

        {/* Side-by-Side Design Comparison Drawer */}
        <AnimatePresence initial={false}>
          {showCompare && recommendations.length >= 2 && (() => {
            const compared = recommendations.slice(0, 3);
            const minRuns = Math.min(...compared.map((c) => c.recommended_runs));
            const minDays = Math.min(
              ...compared.map((c) => Math.max(1, Math.ceil(c.recommended_runs / 8)))
            );

            const cornerSafety = (c: DesignRecommendation) => {
              const kind = classifyDesign(c.design_name);
              if (kind === 'bbd' || (kind === 'ccd' && faceCenteredCCD)) {
                return { safe: true, label: 'Safe (No extreme corners)' };
              }
              if (kind === 'dsd') {
                return { safe: true, label: 'Balanced (Low corner stress)' };
              }
              if (kind === 'ccd') {
                return { safe: false, label: 'Caution (Extended ±α points)' };
              }
              return { safe: false, label: 'Tests corner extremes' };
            };

            const curvatureRating = (c: DesignRecommendation) => {
              const kind = classifyDesign(c.design_name);
              if (kind === 'ccd' || kind === 'bbd' || kind === 'mixture' || kind === 'optimal') {
                return { best: true, label: 'Full Quadratic' };
              }
              if (kind === 'dsd') {
                return { best: false, label: 'Curvature Detection' };
              }
              return { best: false, label: 'Linear + 2FI Only' };
            };

            return (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="rounded-xl border border-indigo-200/80 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Side-by-Side Design Comparison (Top {compared.length} Candidates)
                    </div>
                    <span className="text-[11px] text-emerald-700 font-medium bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full">
                      Best-in-row highlighted
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white">
                    <table className="w-full text-xs text-left border-collapse tabular-nums">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 w-44">
                            Metric
                          </th>
                          {compared.map((c) => (
                            <th key={c.design_name} className="py-2.5 px-3 font-bold text-slate-900 min-w-[170px]">
                              <div>{c.design_name}</div>
                              <div className="text-[11px] font-medium text-indigo-700 mt-0.5">
                                {c.suitability_score}% Match
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-2.5 px-3 font-medium text-slate-600">Run Count</td>
                          {compared.map((c) => {
                            const isBest = c.recommended_runs === minRuns;
                            return (
                              <td key={c.design_name} className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold border ${
                                    isBest
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                      : 'bg-slate-50 text-slate-700 border-slate-200/70'
                                  }`}
                                >
                                  {c.recommended_runs} runs{isBest ? ' · Best' : ''}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3 font-medium text-slate-600">
                            Safety at Extreme Corners
                          </td>
                          {compared.map((c) => {
                            const s = cornerSafety(c);
                            return (
                              <td key={c.design_name} className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border ${
                                    s.safe
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 font-semibold'
                                      : 'bg-amber-50 text-amber-800 border-amber-200/70'
                                  }`}
                                >
                                  {s.label}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3 font-medium text-slate-600">
                            Curvature Accuracy
                          </td>
                          {compared.map((c) => {
                            const cur = curvatureRating(c);
                            return (
                              <td key={c.design_name} className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border ${
                                    cur.best
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 font-semibold'
                                      : 'bg-slate-50 text-slate-600 border-slate-200/70'
                                  }`}
                                >
                                  {cur.label}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3 font-medium text-slate-600">
                            Constraint Support
                          </td>
                          {compared.map((c) => (
                            <td key={c.design_name} className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border ${
                                  c.supports_constraints
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 font-semibold'
                                    : 'bg-slate-50 text-slate-600 border-slate-200/70'
                                }`}
                              >
                                {c.supports_constraints ? 'Supported' : 'Standard Box'}
                              </span>
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3 font-medium text-slate-600">
                            Estimated Lab Days
                          </td>
                          {compared.map((c) => {
                            const days = Math.max(1, Math.ceil(c.recommended_runs / 8));
                            const isBest = days === minDays;
                            return (
                              <td key={c.design_name} className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border ${
                                    isBest
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 font-semibold'
                                      : 'bg-slate-50 text-slate-700 border-slate-200/70'
                                  }`}
                                >
                                  ~{days} {days === 1 ? 'day' : 'days'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                        <tr className="bg-slate-50/50">
                          <td className="py-2.5 px-3 font-medium text-slate-600">Selection</td>
                          {compared.map((c) => {
                            const isChosen = chosenDesign?.design_name === c.design_name;
                            return (
                              <td key={c.design_name} className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDesignName(c.design_name)}
                                  className={`btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                    isChosen
                                      ? 'bg-indigo-600 text-white shadow-xs'
                                      : 'bg-white text-slate-700 border border-slate-300 hover:border-indigo-400'
                                  }`}
                                >
                                  {isChosen ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Selected
                                    </>
                                  ) : (
                                    'Select Design'
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>

        {/* Tutorial Helper / "Why We Recommend This" Callout */}
        <AnimatePresence initial={false} mode="wait">
          {factors.length > 0 && topRecommendation && !recommendError && (
            <motion.div
              key={`${activeScenario?.id}-${topRecommendation.design_name}-${modelForm.blocking_effects}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-4 flex items-start gap-3"
            >
              <Award className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-sm text-indigo-950 leading-relaxed">
                <span className="font-semibold">Why we recommend this: </span>
                Because you chose{' '}
                <strong>{activeScenario?.title || 'your process model'}</strong> for{' '}
                <strong className="tabular-nums">
                  {factors.length} factor{factors.length === 1 ? '' : 's'}
                </strong>
                , we recommend{' '}
                <strong className="tabular-nums">
                  {topRecommendation.design_name} ({topRecommendation.recommended_runs} runs)
                </strong>
                .{' '}
                {activeScenario?.id === 'optimization'
                  ? 'It maps curved peaks reliably while keeping your lab run count moderate.'
                  : activeScenario?.id === 'screening'
                    ? 'It quickly identifies which parameters move the needle with minimal lab effort.'
                    : activeScenario?.id === 'understanding'
                      ? 'It separates individual parameter effects from two-factor synergies cleanly.'
                      : 'It gives enough experimental coverage to capture complex process shifts.'}
                {modelForm.blocking_effects &&
                  ' Blocking is enabled so runs are grouped cleanly across days, lots, or instruments.'}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Skeleton shimmer matching card geometry when initial recommendations are loading */}
        {loadingRecommendations && recommendations.length === 0 && !recommendError && factors.length > 0 && (
          <div className="space-y-4" aria-label="Recalculating recommended lab plans">
            {[0, 1].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm animate-pulse"
              >
                <div className="flex items-start gap-4">
                  <div className="w-20 h-20 rounded-xl bg-slate-100 hidden sm:block shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-indigo-100/70 shrink-0" />
                      <div className="w-9 h-9 rounded-lg bg-indigo-50 shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 w-56 rounded bg-slate-200/80" />
                        <div className="h-4 w-40 rounded-full bg-indigo-100/60" />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <div className="h-6 w-24 rounded-lg bg-slate-100" />
                      <div className="h-6 w-36 rounded-lg bg-slate-100" />
                    </div>
                    <div className="h-4 w-full max-w-xl rounded bg-slate-100" />
                    <div className="h-10 w-full rounded-lg bg-slate-50 border border-slate-100" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {recommendError && (
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Could not load design recommendations</div>
                <div className="text-rose-800/90 mt-0.5">{recommendError}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetryRecommendations}
              className="btn-press px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!loadingRecommendations && !recommendError && factors.length === 0 && (
          <div className="bg-slate-50/70 rounded-xl border border-dashed border-slate-300/90 p-10 text-center flex flex-col items-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-500 flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Add at least one process parameter in <strong>Step 9 · Factors</strong> so we can recommend an experimental plan.
            </p>
            <button
              type="button"
              onClick={onGoToFactors}
              className="btn-press px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer shadow-xs"
            >
              Go to Step 9 · Factors
            </button>
          </div>
        )}

        {!loadingRecommendations && !recommendError && chosenDesign && !chosenDesign.feasible && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Run budget or minimum run count warning</div>
                <div className="text-amber-900/90 mt-0.5 tabular-nums">
                  {chosenDesign.design_name} requires {chosenDesign.recommended_runs} runs for {chosenDesign.estimated_coefficients} model terms. Consider simplifying your Part A goal or choosing another plan.
                </div>
              </div>
            </div>
          </div>
        )}

        {!recommendError && factors.length > 0 && recommendations.length > 0 && (
          <div
            role="radiogroup"
            aria-label="Recommended Lab Plans"
            className={`space-y-4 transition-opacity duration-200 ${
              loadingRecommendations || submitting ? 'opacity-65 animate-pulse pointer-events-none' : 'opacity-100'
            }`}
          >
            {recommendations.map((rec, idx) => {
              const kind = classifyDesign(rec.design_name);
              const meta = getChemistDesignMeta(kind, activeScenario?.id, faceCenteredCCD);
              const DesignIcon = DESIGN_ICONS[kind];
              const isTop = idx === 0 && rec.feasible;
              const isChosen = chosenDesign?.design_name === rec.design_name;
              const isAlreadyGenerated = selectedStudy.selected_design === rec.design_name;
              const statsOpen = Boolean(expandedStats[rec.design_name]);
              const estimatedBlocks = modelForm.blocking_effects
                ? Math.max(2, Math.ceil(rec.recommended_runs / 8))
                : 1;

              return (
                <motion.div
                  key={rec.design_name}
                  role="radio"
                  aria-checked={isChosen}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDesignName(rec.design_name);
                    }
                  }}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.995 }}
                  transition={{
                    duration: 0.18,
                    delay: idx * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  onClick={() => setSelectedDesignName(rec.design_name)}
                  className={`rounded-xl border p-5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                    isChosen
                      ? 'border-indigo-500 bg-indigo-50/30 ring-4 ring-indigo-500/10 shadow-sm'
                      : 'border-slate-200/80 bg-white shadow-sm hover:border-indigo-300/80 hover:shadow-md'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 hidden sm:flex flex-col items-center justify-center gap-1.5 shadow-2xs shrink-0">
                        <DesignMiniDiagram kind={kind} faceCentered={kind === 'ccd' && faceCenteredCCD} />
                        <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">
                          {kind === 'ccd'
                            ? faceCenteredCCD
                              ? 'Face-Centered'
                              : 'Cube + Stars'
                            : kind === 'bbd'
                              ? 'Edge Midpoints'
                              : kind === 'factorial'
                                ? 'Corners Only'
                                : kind === 'mixture'
                                  ? 'Simplex'
                                  : kind === 'splitplot'
                                    ? 'Grouped Blocks'
                                    : 'Balanced Grid'}
                        </span>
                      </div>

                      <div className="space-y-2.5 flex-1">
                        {/* Headline & Badges */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <RadialScoreGauge score={rec.suitability_score} highlight={isTop} />

                          <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                            <DesignIcon className="w-4 h-4" />
                          </div>

                          <div className="flex-1 min-w-[200px]">
                            <div className="flex flex-wrap items-center gap-2">
                              <h5 className="text-base font-bold text-slate-900">
                                {rec.design_name}
                              </h5>
                              <ReviewCommentPill
                                studyId={selectedStudy.id}
                                targetKey={`design:${rec.design_name}`}
                                targetLabel={rec.design_name}
                                compact
                              />
                              {isAlreadyGenerated && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Active Plan
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {isTop ? (
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                                  Recommended · {meta.bestFor}
                                </span>
                              ) : (
                                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                                  {meta.altLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Lab Effort Strip */}
                        <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200/60">
                            <FlaskConical className="w-3.5 h-3.5 text-indigo-600" />
                            {rec.recommended_runs} Lab Runs
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-medium border border-emerald-200/60">
                            <Layers className="w-3.5 h-3.5 text-emerald-600" />~{centerReplicates} center replicates
                          </span>
                          {modelForm.blocking_effects && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-medium border border-indigo-200/60">
                              <Clock className="w-3.5 h-3.5" />
                              {estimatedBlocks} blocks / lab days
                            </span>
                          )}
                        </div>

                        {/* What you'll actually do in the lab */}
                        <div className="text-sm text-slate-700 leading-relaxed">
                          <span className="font-semibold text-slate-900">
                            What you&apos;ll actually do in the lab:{' '}
                          </span>
                          {meta.whatYouDo}
                        </div>

                        {/* Safety & Practical Tradeoffs */}
                        <div
                          className={`rounded-lg px-3 py-2 text-xs flex items-start gap-2 border ${
                            kind === 'bbd'
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                              : kind === 'ccd' && !faceCenteredCCD
                                ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {kind === 'bbd' ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-1.5 flex-1">
                            <div>
                              <strong>Lab safety &amp; tradeoffs:</strong> {meta.safetyTradeoff}
                              {kind === 'ccd' && (
                                <span className="ml-1.5">
                                  <TermPopover termKey="Axial Points" label="What are Axial Points?" />
                                </span>
                              )}
                              {kind === 'factorial' && (
                                <span className="ml-1.5">
                                  <TermPopover termKey="Resolution IV/V" label="About Resolution IV/V" />
                                </span>
                              )}
                            </div>

                            {kind === 'ccd' && (
                              <label
                                onClick={(e) => e.stopPropagation()}
                                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 pt-1 font-medium text-slate-800 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={faceCenteredCCD}
                                  onChange={(e) => setFaceCenteredCCD(e.target.checked)}
                                  className="h-5 w-5 sm:h-3.5 sm:w-3.5 rounded border-slate-300 text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500"
                                />
                                Enable Face-Centered mode (keep all points within ±1 operating limits)
                              </label>
                            )}
                          </div>
                        </div>

                        {/* Collapsible Advanced Statistical Details */}
                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStats((prev) => ({
                                ...prev,
                                [rec.design_name]: !prev[rec.design_name],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-700 cursor-pointer btn-press"
                          >
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                statsOpen ? 'rotate-180' : ''
                              }`}
                            />
                            Show Statistical Details (Advanced)
                          </button>

                          <AnimatePresence initial={false}>
                            {statsOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="overflow-hidden"
                              >
                                <div className="mt-2.5 rounded-lg bg-slate-50 border border-slate-200/80 p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                                  <div>
                                    <div className="text-slate-500 flex items-center gap-1">
                                      <TermPopover termKey="Residual DF" />
                                    </div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                      {rec.df_residual}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-slate-500 flex items-center gap-1">
                                      <TermPopover termKey="Lack-of-Fit DF" />
                                    </div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                      {rec.df_lack_of_fit}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-slate-500 flex items-center gap-1">
                                      <TermPopover termKey="Pure Error DF" />
                                    </div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                      {rec.pure_error_df}
                                    </div>
                                  </div>
                                  <div title="Number of model coefficients required by your Part A chemistry goal.">
                                    <div className="text-slate-500 flex items-center gap-1">
                                      Model Terms (p) <HelpCircle className="w-3 h-3 text-slate-400" />
                                    </div>
                                    <div className="font-semibold text-slate-900 mt-0.5">
                                      {rec.estimated_coefficients}
                                    </div>
                                  </div>
                                  <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-200/80 text-slate-600">
                                    <strong>
                                      <TermPopover termKey="VIF" label="VIF & Orthogonality" />:
                                    </strong>{' '}
                                    {meta.vifNote}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>

                    {/* Selection Radio Indicator */}
                    <div className="flex items-center gap-2 shrink-0 self-start">
                      <span
                        className={`btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                          isChosen
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {isChosen ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Selected
                          </>
                        ) : (
                          'Choose Plan'
                        )}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sticky Glassmorphic Summary & CTA Footer */}
      {factors.length > 0 && chosenDesign && (
        <div className="sticky bottom-0 z-20 backdrop-blur-md bg-white/85 border-t border-slate-200 shadow-[0_-6px_20px_-6px_rgba(15,23,42,0.08)] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-500">Run Impact</span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {[1, 2, 3].map((seg) => (
                  <span
                    key={seg}
                    className={`h-2 w-3.5 rounded-full transition-colors duration-200 ${
                      seg <= runImpact.segments ? runImpact.barClass : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-semibold border ${runImpact.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${runImpact.dotClass}`} />
                {runImpact.level}
              </span>
            </div>

            <span className="hidden sm:block h-4 w-px bg-slate-200" aria-hidden="true" />

            <div className="text-slate-600">
              Plan:{' '}
              <strong className="text-slate-900">
                {chosenDesign.design_name} ({chosenDesign.recommended_runs} runs)
              </strong>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || loadingRecommendations}
            className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer shadow-md shadow-indigo-500/25"
          >
            <Sparkles className="w-4 h-4" />
            {submitting
              ? 'Generating Lab Matrix...'
              : selectedStudy.selected_design === chosenDesign.design_name
                ? 'Confirm Plan & Regenerate Lab Matrix'
                : 'Confirm Plan & Generate Lab Matrix'}
          </button>
        </div>
      )}
    </div>
  );
};
