import React, { useEffect, useRef, useState } from 'react';
import { Check, Info, X } from 'lucide-react';
import { SEVERITY_GUIDE_CONTENT } from '../../data/severityGuide';

export interface SeverityGuidePopoverProps {
  open: boolean;
  onClose: () => void;
  selectedSeverity?: number;
  returnFocusTo?: React.RefObject<HTMLButtonElement | null>;
}

export const SeverityGuidePopover: React.FC<SeverityGuidePopoverProps> = ({
  open,
  onClose,
  selectedSeverity,
  returnFocusTo,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        returnFocusTo?.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current &&
        target &&
        !panelRef.current.contains(target) &&
        !returnFocusTo?.current?.contains(target)
      ) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, onClose, returnFocusTo]);

  if (!open) return null;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 sm:hidden"
        aria-hidden="true"
        onClick={() => {
          onClose();
          returnFocusTo?.current?.focus();
        }}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-label="Severity levels guide"
        className="fixed inset-x-0 bottom-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[400px] sm:max-h-[75vh] sm:rounded-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
          <h3 className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
            {SEVERITY_GUIDE_CONTENT.title}
          </h3>
          <button
            type="button"
            onClick={() => {
              onClose();
              returnFocusTo?.current?.focus();
            }}
            aria-label="Close severity guide"
            className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pt-2.5 space-y-3 text-xs text-[var(--text-secondary)]">
          <p className="leading-relaxed">{SEVERITY_GUIDE_CONTENT.intro}</p>

          {/* Levels */}
          <ul className="space-y-1.5" aria-label="Severity scale 1 to 5">
            {SEVERITY_GUIDE_CONTENT.levels.map((lvl) => {
              const isSelected = selectedSeverity === lvl.value;
              return (
                <li
                  key={lvl.value}
                  className={`rounded-lg border px-2.5 py-1.5 flex items-start gap-2 ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 text-[var(--text-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface-canvas)]'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-semibold shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border)]'
                    }`}
                  >
                    {lvl.value}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {lvl.label}
                      </span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
                          <Check className="h-3 w-3" />
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-snug text-[var(--text-secondary)] mt-0.5">
                      {lvl.meaning}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Examples */}
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Examples
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] leading-snug">
              {SEVERITY_GUIDE_CONTENT.examples.map((ex, idx) => (
                <li key={idx}>{ex}</li>
              ))}
            </ul>
          </div>

          {/* Tips */}
          <div className="space-y-1 pt-1 border-t border-[var(--border)]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Tips
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] leading-snug">
              {SEVERITY_GUIDE_CONTENT.tips.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};

export interface SeverityGuideButtonProps {
  selectedSeverity?: number;
}

export const SeverityGuideButton: React.FC<SeverityGuideButtonProps> = ({
  selectedSeverity,
}) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="What do the severity levels mean?"
        aria-expanded={open}
        className="inline-flex items-center justify-center rounded-full p-0.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--color-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <SeverityGuidePopover
        open={open}
        onClose={() => setOpen(false)}
        selectedSeverity={selectedSeverity}
        returnFocusTo={buttonRef}
      />
    </span>
  );
};
