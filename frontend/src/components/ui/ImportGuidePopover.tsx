import React, { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { IMPORT_GUIDES, type ImportGuideKey } from '../../data/importGuide';

export interface ImportGuideButtonProps {
  guideKey: ImportGuideKey;
  ariaLabel?: string;
}

export const ImportGuideButton: React.FC<ImportGuideButtonProps> = ({
  guideKey,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const guide = IMPORT_GUIDES[guideKey];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current &&
        target &&
        !panelRef.current.contains(target) &&
        !buttonRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel ?? guide.title}
        aria-expanded={open}
        className="inline-flex items-center justify-center rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--color-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 sm:hidden"
            aria-hidden="true"
            onClick={() => {
              setOpen(false);
              buttonRef.current?.focus();
            }}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-label={guide.title}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[80vh] overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[360px] sm:rounded-xl text-left"
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                {guide.title}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                aria-label="Close import guide"
                className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="pt-2.5 space-y-2.5 text-xs text-[var(--text-secondary)]">
              <p className="leading-relaxed">{guide.whatItDoes}</p>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Why this is effective
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] leading-snug">
                  {guide.whyEffective.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      )}
    </span>
  );
};
