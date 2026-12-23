import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import { ModalHeader, ModalShell } from '../components/ui/Modal';
import { getGuide } from './registry';
import { buildStepAnalysisGuide, type StepAnalysisGuideContext } from './stepAnalysisGuide';
import type { GuideBlock, GuideTab } from './types';

export interface GuideModalProps {
  guideId: string;
  open: boolean;
  onClose: () => void;
  initialTabId?: string;
  stepAnalysisContext?: StepAnalysisGuideContext;
}

const QUICK_GUIDE_TAB_ID = 'quick-guide';

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FaqBlock: React.FC<{ items: { q: string; a: string }[] }> = ({ items }) => {
  const [openIndices, setOpenIndices] = useState<Set<number>>(() => new Set());

  const toggle = (idx: number) => {
    setOpenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white">
      {items.map((item, idx) => {
        const isOpen = openIndices.has(idx);
        return (
          <div key={idx}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(idx)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isOpen && (
              <div className="px-4 pb-3 text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

function renderBlock(block: GuideBlock, idx: number): React.ReactNode {
  switch (block.type) {
    case 'text':
      return (
        <p key={idx} className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)] font-medium">
          {block.text}
        </p>
      );
    case 'heading':
      return (
        <h3 key={idx} className="text-sm font-bold text-[var(--text-primary)] pt-1">
          {block.text}
        </h3>
      );
    case 'paragraph':
      return (
        <p key={idx} className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">
          {renderInlineBold(block.text)}
        </p>
      );
    case 'formula':
      return (
        <div
          key={idx}
          className="rounded-lg border border-[var(--border)] bg-slate-100 px-4 py-3 space-y-1"
        >
          {block.label && (
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {block.label}
            </div>
          )}
          <pre className="font-mono text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words">
            {block.expression}
          </pre>
          {block.note && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{block.note}</p>
          )}
        </div>
      );
    case 'workedExample':
      return (
        <div
          key={idx}
          className="rounded-xl border border-[var(--border)] bg-white p-4 space-y-3 shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
              Worked example
            </span>
            <span className="text-sm font-bold text-[var(--text-primary)]">{block.title}</span>
          </div>
          <p className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">{block.setup}</p>
          {block.steps.length > 0 && (
            <ol className="list-decimal pl-5 space-y-1.5 text-[14.5px] leading-[1.65] text-[var(--text-primary)]">
              {block.steps.map((s, sIdx) => (
                <li key={sIdx}>{renderInlineBold(s)}</li>
              ))}
            </ol>
          )}
          <div className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] px-3 py-2 text-[14.5px] leading-[1.65] text-[var(--text-primary)]">
            <strong className="font-semibold">Result: </strong>
            {renderInlineBold(block.result)}
          </div>
        </div>
      );
    case 'doDont':
      return (
        <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Do</span>
            </div>
            <ul className="space-y-1.5 text-[14.5px] leading-[1.65] text-[var(--text-primary)]">
              {block.dos.map((d, dIdx) => (
                <li key={dIdx} className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold mt-0.5">•</span>
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>Avoid</span>
            </div>
            <ul className="space-y-1.5 text-[14.5px] leading-[1.65] text-[var(--text-primary)]">
              {block.donts.map((d, dIdx) => (
                <li key={dIdx} className="flex items-start gap-2">
                  <span className="text-rose-600 font-bold mt-0.5">•</span>
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );
    case 'glossary':
      return (
        <dl
          key={idx}
          className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white"
        >
          {block.items.map((item, gIdx) => (
            <div key={gIdx} className="px-4 py-3 space-y-0.5">
              <dt className="text-sm font-semibold text-[var(--text-primary)]">{item.term}</dt>
              <dd className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">
                {item.meaning}
              </dd>
            </div>
          ))}
        </dl>
      );
    case 'faq':
      return <FaqBlock key={idx} items={block.items} />;
    case 'nextStep':
      return (
        <div
          key={idx}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 flex items-start gap-2.5"
        >
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-primary)] mt-1" />
          <div className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">
            <strong className="font-semibold text-[var(--text-primary)]">
              Next: {block.label} —{' '}
            </strong>
            {block.text}
          </div>
        </div>
      );
    case 'card':
      return (
        <div
          key={idx}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
        >
          <div className="font-semibold text-sm text-[var(--text-primary)]">{block.title}</div>
          <p className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)] mt-0.5">
            {block.body}
          </p>
        </div>
      );
    case 'table':
      return (
        <div key={idx} className="overflow-x-auto rounded-lg border border-[var(--border)]">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr className="bg-[var(--color-primary-soft)] border-b border-[var(--border)] font-semibold">
                {block.headers.map((h, hIdx) => (
                  <th key={`${h}-${hIdx}`} className="py-2 px-3 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2 px-3 leading-relaxed ${
                        cIdx === 0 ? 'font-medium whitespace-nowrap' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'bullets':
      return (
        <div key={idx} className="space-y-1.5">
          {block.title && (
            <div className="font-semibold text-sm text-[var(--text-primary)]">{block.title}</div>
          )}
          <ul className="space-y-1.5 list-disc pl-5 text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">
            {block.items.map((item, iIdx) => (
              <li key={iIdx}>
                {item.label && (
                  <strong className="text-[var(--text-primary)]">{item.label}: </strong>
                )}
                {item.text}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'example':
      return (
        <div
          key={idx}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1"
        >
          {block.title && (
            <div className="font-semibold text-sm text-[var(--text-primary)]">{block.title}</div>
          )}
          <p className="text-[14.5px] leading-[1.65] text-[var(--text-secondary)]">{block.text}</p>
        </div>
      );
    case 'callout':
      return (
        <div
          key={idx}
          className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-[14.5px] leading-[1.65] text-amber-900"
        >
          {block.text}
        </div>
      );
    case 'steps':
      return (
        <ol
          key={idx}
          className="space-y-2 list-decimal pl-5 text-[14.5px] leading-[1.65]"
        >
          {block.items.map((step, sIdx) => (
            <li key={sIdx} className="text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">{step.title}: </strong>
              {step.text}
            </li>
          ))}
        </ol>
      );
  }
}

export const GuideModal: React.FC<GuideModalProps> = ({
  guideId,
  open,
  onClose,
  initialTabId,
  stepAnalysisContext,
}) => {
  const guide = useMemo(() => {
    if (guideId === 'step-analysis' && stepAnalysisContext) {
      return buildStepAnalysisGuide(stepAnalysisContext);
    }
    return getGuide(guideId);
  }, [guideId, stepAnalysisContext]);

  const hasQuickGuide = Boolean(
    guide &&
      (guide.intro ||
        (guide.whatToDo && guide.whatToDo.length > 0) ||
        guide.tip ||
        guide.pitfall)
  );

  const allTabs = useMemo(() => {
    if (!guide) return [];
    const ordered: Array<{ id: string; label: string; blocks?: GuideBlock[] }> = [];

    if (hasQuickGuide) {
      ordered.push({ id: QUICK_GUIDE_TAB_ID, label: 'Quick guide' });
    }
    if (guide.concepts && guide.concepts.length > 0) {
      ordered.push({ id: 'concepts', label: 'Concepts', blocks: guide.concepts });
    }
    guide.tabs.forEach((t: GuideTab) => {
      if (t.blocks.length > 0) {
        ordered.push({ id: t.id, label: t.label, blocks: t.blocks });
      }
    });
    if (guide.inThisPlatform && guide.inThisPlatform.length > 0) {
      ordered.push({ id: 'in-this-platform', label: 'In this platform', blocks: guide.inThisPlatform });
    }
    if (guide.workedExample && guide.workedExample.length > 0) {
      ordered.push({ id: 'worked-example', label: 'Worked example', blocks: guide.workedExample });
    }
    if (guide.mistakesAndTips && guide.mistakesAndTips.length > 0) {
      ordered.push({ id: 'mistakes-and-tips', label: 'Mistakes & tips', blocks: guide.mistakesAndTips });
    }
    if (guide.glossary && guide.glossary.length > 0) {
      ordered.push({ id: 'glossary', label: 'Glossary', blocks: guide.glossary });
    }
    return ordered;
  }, [guide, hasQuickGuide]);

  const defaultTabId = allTabs[0]?.id ?? '';
  const [activeTabId, setActiveTabId] = useState<string>(initialTabId || defaultTabId);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (open && guide) {
      const hasInitial = initialTabId && allTabs.some((t) => t.id === initialTabId);
      setActiveTabId(hasInitial ? initialTabId : allTabs[0]?.id ?? '');
    }
  }, [open, initialTabId, guide, allTabs]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [activeTabId, open]);

  if (!open || !guide) return null;

  const showTabBar = allTabs.length > 1 || (!hasQuickGuide && allTabs.length > 0);
  const activeIdx = Math.max(0, allTabs.findIndex((t) => t.id === activeTabId));
  const activeTabObj = allTabs[activeIdx];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % allTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + allTabs.length) % allTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = allTabs.length - 1;
    else return;

    e.preventDefault();
    const nextTabId = allTabs[nextIdx].id;
    setActiveTabId(nextTabId);
    tabRefs.current[nextTabId]?.focus();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      labelledBy="guide-modal-title"
      size="lg"
    >
      {/* Header matching Add Unit Operation title style */}
      <ModalHeader
        eyebrow={guide.eyebrow || "Chemist's Guide"}
        title={guide.title}
        titleId="guide-modal-title"
        onClose={onClose}
      />

      {/* Single-line underline tabs with horizontal scroll & right-edge fade */}
      {showTabBar && (
        <div className="relative border-b border-[var(--border)] shrink-0">
          <div
            role="tablist"
            aria-label="Guide sections"
            className="flex flex-nowrap gap-5 px-6 overflow-x-auto scrollbar-thin pr-10"
          >
            {allTabs.map((tab, idx) => {
              const selected = activeTabId === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  role="tab"
                  id={`guide-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`guide-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`py-2.5 border-b-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 -mb-px ${
                    selected
                      ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[var(--surface-card)] to-transparent"
          />
        </div>
      )}

      {/* Scrollable Body with app-consistent spacing */}
      <div
        ref={bodyRef}
        className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-sm leading-relaxed text-[var(--text-primary)]"
      >
        {activeTabId === QUICK_GUIDE_TAB_ID && hasQuickGuide ? (
          <div
            role="tabpanel"
            id={`guide-panel-${QUICK_GUIDE_TAB_ID}`}
            aria-labelledby={`guide-tab-${QUICK_GUIDE_TAB_ID}`}
            className="space-y-4"
          >
            {guide.intro && (
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {guide.intro}
              </p>
            )}

            {guide.whatToDo && guide.whatToDo.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  What to do here
                </div>
                <ul className="space-y-2">
                  {guide.whatToDo.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {guide.tip && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--color-primary-soft)] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  <span>{guide.tip.title || 'Bench Chemist Tip'}</span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  {guide.tip.text}
                </p>
              </div>
            )}

            {guide.pitfall && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-canvas)] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{guide.pitfall.title || 'Common Pitfall to Avoid'}</span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  {guide.pitfall.text}
                </p>
              </div>
            )}
          </div>
        ) : (
          activeTabObj?.blocks && (
            <div
              role="tabpanel"
              id={`guide-panel-${activeTabObj.id}`}
              aria-labelledby={`guide-tab-${activeTabObj.id}`}
              className="space-y-4"
            >
              {activeTabObj.blocks.map((block, idx) => renderBlock(block, idx))}
            </div>
          )
        )}
      </div>

      {/* Footer matching Add Unit Operation action layout */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-6 py-3.5 shrink-0">
        {allTabs.length > 1 ? (
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            Tab {activeIdx + 1} of {allTabs.length}
          </span>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2 ml-auto">
          {allTabs.length > 1 && (
            <>
              <button
                type="button"
                disabled={activeIdx === 0}
                onClick={() => setActiveTabId(allTabs[activeIdx - 1].id)}
                aria-label="Previous tab"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <button
                type="button"
                disabled={activeIdx >= allTabs.length - 1}
                onClick={() => setActiveTabId(allTabs[activeIdx + 1].id)}
                aria-label="Next tab"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] cursor-pointer"
          >
            Got it, back to workspace
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
