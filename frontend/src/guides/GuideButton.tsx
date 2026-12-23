import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { GuideModal } from './GuideModal';
import type { StepAnalysisGuideContext } from './stepAnalysisGuide';

export interface GuideButtonProps {
  guideId: string;
  initialTabId?: string;
  stepAnalysisContext?: StepAnalysisGuideContext;
  className?: string;
  ariaLabel?: string;
}

export const GuideButton: React.FC<GuideButtonProps> = ({
  guideId,
  initialTabId,
  stepAnalysisContext,
  className = '',
  ariaLabel = 'Open guide',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
        className={`no-print inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer ${className}`}
      >
        <Info className="w-3.5 h-3.5" />
        Guide
      </button>
      <GuideModal
        guideId={guideId}
        open={open}
        onClose={() => setOpen(false)}
        initialTabId={initialTabId}
        stepAnalysisContext={stepAnalysisContext}
      />
    </>
  );
};
