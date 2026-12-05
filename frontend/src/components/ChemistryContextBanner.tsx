import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Beaker,
  ChevronDown,
  FlaskConical,
  Layers,
  Scale,
  ShieldCheck,
  Target,
} from 'lucide-react';
import {
  api,
  type CqaItem,
  type DoeFactor,
  type DoeResponse,
  type DoeStudy,
  type UnitOperation,
} from '../api/client';
import { getCategoricalPillClass } from './FactorBoundVisuals';

interface ChemistryContextBannerProps {
  study: DoeStudy;
  unitOp?: UnitOperation;
  projectScale?: string;
  productId?: number;
  factors: DoeFactor[];
  responses: DoeResponse[];
}

function formatResponseLimit(resp: DoeResponse): string {
  const unit = resp.unit ? ` ${resp.unit}` : '';
  if (resp.lower_spec != null && resp.upper_spec != null) {
    return `${resp.lower_spec}–${resp.upper_spec}${unit}`;
  }
  if (resp.lower_spec != null) {
    return `≥ ${resp.lower_spec}${unit}`;
  }
  if (resp.upper_spec != null) {
    return `≤ ${resp.upper_spec}${unit}`;
  }
  if (resp.target_value != null) {
    return `Target ${resp.target_value}${unit}`;
  }
  return resp.goal || 'Tracked';
}

export const ChemistryContextBanner: React.FC<ChemistryContextBannerProps> = ({
  study,
  unitOp,
  projectScale,
  productId,
  factors,
  responses,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [cqas, setCqas] = useState<CqaItem[]>([]);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    api
      .listCqas(productId)
      .then((list) => {
        if (!cancelled) setCqas(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [productId]);

  // Extract solvents / reagents from categorical factor levels and reagent-like factors
  const reagentChips = useMemo(() => {
    const chips: { label: string; kind: 'solvent' | 'reagent'; idx: number }[] = [];
    const seen = new Set<string>();

    factors.forEach((f, fIdx) => {
      if (f.factor_type === 'Categorical' && Array.isArray(f.levels_json)) {
        f.levels_json.forEach((lvl, lIdx) => {
          const clean = String(lvl).trim();
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            chips.push({ label: clean, kind: 'solvent', idx: fIdx + lIdx });
          }
        });
      } else if (
        /solvent|reagent|catalyst|ligand|base|acid|eq|equiv|mol%|conc|molar|water|buffer/i.test(
          `${f.name} ${f.unit}`
        )
      ) {
        const range =
          f.low_level != null && f.high_level != null
            ? ` (${f.low_level}–${f.high_level}${f.unit ? ` ${f.unit}` : ''})`
            : '';
        const label = `${f.name}${range}`;
        if (!seen.has(label.toLowerCase())) {
          seen.add(label.toLowerCase());
          chips.push({ label, kind: 'reagent', idx: fIdx });
        }
      }
    });

    return chips;
  }, [factors]);

  // Resolve linked Master CQAs by study.related_cqa_ids or response cqa_id, or fallback to matching responses
  const linkedCqas = useMemo(() => {
    const idSet = new Set<number>([
      ...(study.related_cqa_ids || []),
      ...responses.map((r) => r.cqa_id).filter((id): id is number => id != null),
    ]);
    const matched = cqas.filter((c) => idSet.has(c.id));
    if (matched.length > 0) return matched;
    if (responses.length > 0 && cqas.length > 0) {
      const respNames = responses.map((r) => r.name.toLowerCase());
      return cqas.filter((c) =>
        respNames.some(
          (rn) =>
            c.attribute_name.toLowerCase().includes(rn) ||
            rn.includes(c.attribute_name.toLowerCase())
        )
      );
    }
    return [];
  }, [cqas, study.related_cqa_ids, responses]);

  const unitOpType = unitOp?.operation_type || 'Unit Operation';
  const stepName = unitOp?.name || study.name;
  const scaleLabel = (projectScale || '').trim() || 'Lab Scale';

  return (
    <div className="border-t border-slate-200/80 bg-slate-50/75 px-4 sm:px-5 py-2">
      {/* Collapsed Single-Line Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md py-0.5"
        >
          {/* Unit Operation Badge */}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[11px] font-semibold shrink-0">
            <FlaskConical className="w-3 h-3" />
            {unitOpType}
          </span>

          {/* Reaction / Step Name */}
          <span className="text-xs font-semibold text-slate-800 truncate max-w-[180px] sm:max-w-[240px] shrink-0">
            {stepName}
          </span>

          <span className="text-slate-300 hidden sm:inline shrink-0" aria-hidden="true">
            ·
          </span>

          {/* Scale */}
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200/80 text-[11px] font-medium tabular-nums shrink-0">
            <Scale className="w-3 h-3 text-slate-500" />
            {scaleLabel}
          </span>

          {/* Key Solvents / Reagents */}
          {reagentChips.length > 0 && (
            <div className="hidden md:flex items-center gap-1 min-w-0 overflow-hidden">
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                ·
              </span>
              {reagentChips.slice(0, 3).map((chip) => (
                <span
                  key={chip.label}
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium truncate max-w-[130px] ${
                    chip.kind === 'solvent'
                      ? getCategoricalPillClass(chip.idx)
                      : 'bg-white text-slate-700 border-slate-200/80'
                  }`}
                >
                  {chip.label}
                </span>
              ))}
              {reagentChips.length > 3 && (
                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                  +{reagentChips.length - 3}
                </span>
              )}
            </div>
          )}

          {/* Linked Master CQAs */}
          {(linkedCqas.length > 0 || responses.length > 0) && (
            <div className="hidden xl:flex items-center gap-1.5 min-w-0 overflow-hidden">
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                ·
              </span>
              {linkedCqas.length > 0
                ? linkedCqas.slice(0, 2).map((cqa) => (
                    <span
                      key={cqa.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50/90 text-emerald-800 border border-emerald-200/80 text-[11px] font-medium truncate max-w-[200px]"
                    >
                      <Target className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {cqa.attribute_name}
                        {cqa.acceptance_criteria ? `: ${cqa.acceptance_criteria}` : ''}
                      </span>
                    </span>
                  ))
                : responses.slice(0, 2).map((resp) => (
                    <span
                      key={resp.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50/90 text-emerald-800 border border-emerald-200/80 text-[11px] font-medium truncate max-w-[180px] tabular-nums"
                    >
                      <Target className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {resp.name}: {formatResponseLimit(resp)}
                      </span>
                    </span>
                  ))}
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse chemistry context' : 'Expand chemistry context'}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span>{expanded ? 'Hide Context' : 'Chemistry Context'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Expanded Chemistry Details */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 pt-3 border-t border-slate-200/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Column 1: Unit Operation & Scale */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Reaction / Process Step</span>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{stepName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-semibold">
                      {unitOpType}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                    <Scale className="w-3 h-3 text-slate-400" />
                    <span>
                      Batch / Study Scale: <strong className="text-slate-800">{scaleLabel}</strong>
                    </span>
                  </div>
                  {unitOp?.description && (
                    <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                      {unitOp.description}
                    </p>
                  )}
                </div>
              </div>

              {/* Column 2: Key Solvents & Reagents */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Beaker className="w-3.5 h-3.5 text-violet-600" />
                  <span>Key Solvents &amp; Reagents</span>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  {reagentChips.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {reagentChips.map((chip) => (
                        <span
                          key={chip.label}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                            chip.kind === 'solvent'
                              ? getCategoricalPillClass(chip.idx)
                              : 'bg-slate-50 text-slate-700 border-slate-200/80 tabular-nums'
                          }`}
                        >
                          {chip.label}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Add categorical solvents or reagent stoichiometry in Step 9 · Factors to display them here.
                    </p>
                  )}
                </div>
              </div>

              {/* Column 3: Linked Master CQAs & Target Limits */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Linked Master CQAs &amp; Limits</span>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 space-y-1.5">
                  {linkedCqas.length > 0 ? (
                    linkedCqas.map((cqa) => (
                      <div
                        key={cqa.id}
                        className="flex items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-slate-100 pb-1 last:pb-0"
                      >
                        <span className="font-medium text-slate-800 truncate">
                          {cqa.attribute_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-mono text-[10px] font-semibold shrink-0 tabular-nums">
                          {cqa.acceptance_criteria || cqa.criticality_decision}
                        </span>
                      </div>
                    ))
                  ) : responses.length > 0 ? (
                    responses.map((resp) => (
                      <div
                        key={resp.id}
                        className="flex items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-slate-100 pb-1 last:pb-0"
                      >
                        <span className="font-medium text-slate-800 truncate">{resp.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-mono text-[10px] font-semibold shrink-0 tabular-nums">
                          {formatResponseLimit(resp)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      No linked Master CQAs yet. Configure responses in Step 10 · Responses.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
