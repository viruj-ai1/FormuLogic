import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Beaker,
  ChevronDown,
  FlaskConical,
  Layers,
  Scale,
  ShieldCheck,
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

  // Actual material names from the unit operation (not process parameters like dosing equivalents)
  const materialNames = useMemo(() => {
    const raw = (unitOp as (UnitOperation & { materials?: string[] | string }) | undefined)?.materials;
    if (Array.isArray(raw)) {
      return raw.map((m) => String(m).trim()).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((m) => String(m).trim()).filter(Boolean);
        }
      } catch {
        return raw.split(',').map((m) => m.trim()).filter(Boolean);
      }
    }
    return [];
  }, [unitOp]);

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
  const linkedCqaCount = linkedCqas.length > 0 ? linkedCqas.length : responses.length;

  return (
    <div className="border-t border-[var(--border)] bg-[var(--surface-canvas)] px-4 sm:px-5 py-2.5">
      {/* Collapsed Single-Line Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex flex-wrap items-center gap-2 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md py-0.5"
        >
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] text-[11px] font-semibold shrink-0">
            <FlaskConical className="w-3 h-3" />
            {unitOpType}
          </span>

          <span className="text-xs font-semibold text-[#0F2A4A]">
            {stepName}
          </span>

          <span className="text-[#4A5F7A]" aria-hidden="true">
            ·
          </span>

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface-card)] text-[#4A5F7A] border border-[var(--border)] text-[11px] font-medium tabular-nums shrink-0">
            <Scale className="w-3 h-3" />
            {scaleLabel}
          </span>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[11px] font-medium text-[#4A5F7A] tabular-nums">
            {linkedCqaCount} linked {linkedCqaCount === 1 ? 'CQA' : 'CQAs'}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide context' : 'Show context'}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-[#4A5F7A] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          >
            <span>{expanded ? 'Hide Context' : 'Show Context'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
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
            <div className="mt-3 pt-3 border-t border-[var(--border)] grid grid-cols-1 md:grid-cols-[2fr_3fr] gap-3 items-stretch text-xs">
              {/* Left (40%): Process Step */}
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A5F7A]">
                  <Layers className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Process Step</span>
                </div>
                <p className="text-xs text-[#4A5F7A] leading-relaxed">
                  {unitOp?.description?.trim() || 'None defined'}
                </p>
                <div className="space-y-1.5 pt-2 border-t border-[var(--border)] mt-auto">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A5F7A]">
                    <Beaker className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    <span>Solvents &amp; Reagents</span>
                  </div>
                  {materialNames.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {materialNames.map((mat, idx) => (
                        <span
                          key={mat}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${getCategoricalPillClass(idx)}`}
                        >
                          {mat}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#4A5F7A]">None defined</p>
                  )}
                </div>
              </div>

              {/* Right (60%): Linked CQAs & Limits */}
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A5F7A]">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Linked CQAs &amp; Limits</span>
                </div>
                {linkedCqas.length > 0 || responses.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[11px] font-semibold text-[#4A5F7A]">
                          <th className="text-left pb-2 pr-3">Quality Attribute</th>
                          <th className="text-right pb-2 w-[180px]">Acceptance Limit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {linkedCqas.length > 0
                          ? linkedCqas.map((cqa) => (
                              <tr key={cqa.id}>
                                <td className="py-2 pr-3 font-medium text-[#0F2A4A]">
                                  {cqa.attribute_name}
                                </td>
                                <td className="py-2 text-right">
                                  <span className="inline-flex justify-center min-w-[120px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-medium tabular-nums">
                                    {cqa.acceptance_criteria || cqa.criticality_decision}
                                  </span>
                                </td>
                              </tr>
                            ))
                          : responses.map((resp) => (
                              <tr key={resp.id}>
                                <td className="py-2 pr-3 font-medium text-[#0F2A4A]">
                                  {resp.name}
                                </td>
                                <td className="py-2 text-right">
                                  <span className="inline-flex justify-center min-w-[120px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-medium tabular-nums">
                                    {formatResponseLimit(resp)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[#4A5F7A]">None defined</p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
