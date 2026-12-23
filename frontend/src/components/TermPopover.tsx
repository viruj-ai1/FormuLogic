import React, { useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { HelpCircle } from 'lucide-react';

export interface GlossaryEntry {
  title: string;
  explanation: string;
  example: string;
}

export const CHEMIST_GLOSSARY: Record<string, GlossaryEntry> = {
  VIF: {
    title: 'VIF (Variance Inflation Factor)',
    explanation:
      'Measures whether two process parameters are tangled together so their individual effects cannot be separated cleanly.',
    example: 'VIF near 1.0 means temperature and catalyst effects are completely independent.',
  },
  'Lack-of-Fit DF': {
    title: 'Lack-of-Fit Degrees of Freedom',
    explanation:
      'Checks whether your chosen model shape (straight line vs. curved peak) actually matches your real lab measurements.',
    example: 'If Lack-of-Fit is high, a linear model is missing real reaction curvature.',
  },
  'Residual DF': {
    title: 'Residual Degrees of Freedom',
    explanation:
      'Extra experimental runs left over after fitting the model, used to estimate background lab noise.',
    example: 'Aim for at least 3–5 Residual DF so your p-values are trustworthy.',
  },
  'Pure Error DF': {
    title: 'Pure Error Degrees of Freedom',
    explanation:
      'Comes from repeat runs at the exact same center-point conditions to measure day-to-day bench reproducibility.',
    example: '3 center replicates = 2 Pure Error DF to check analytical & pipetting scatter.',
  },
  'Axial Points': {
    title: 'Axial (Star) Points',
    explanation:
      'Extra test points placed along each parameter axis beyond (or on) the +/-1 faces to map curved peaks accurately.',
    example: 'If your normal range is 40–60 °C, axial points might test 36 °C and 64 °C unless Face-Centered.',
  },
  'Resolution IV/V': {
    title: 'Design Resolution (IV / V)',
    explanation:
      'Describes how cleanly a fractional design separates main effects from two-factor parameter synergies.',
    example: 'Resolution V keeps all main effects and 2-way pairs completely unconfounded.',
  },
};

export const TermPopover: React.FC<{
  termKey: keyof typeof CHEMIST_GLOSSARY | string;
  label?: React.ReactNode;
}> = ({ termKey, label }) => {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const entry = CHEMIST_GLOSSARY[termKey];

  if (!entry) {
    return <span>{label ?? termKey}</span>;
  }

  const handleOpen = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setOpen(true);
  };

  const handleClose = () => {
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onMouseEnter={handleOpen}
          onMouseLeave={handleClose}
          className="inline-flex items-center gap-1 underline decoration-dotted decoration-slate-400 underline-offset-2 hover:text-[var(--color-primary)] hover:decoration-[var(--color-primary)] cursor-help transition-colors"
        >
          <span>{label ?? termKey}</span>
          <HelpCircle className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          onMouseEnter={handleOpen}
          onMouseLeave={handleClose}
          className="z-50 w-72 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] backdrop-blur-md p-3.5 shadow-xl text-xs text-[var(--text-secondary)] space-y-1.5 animate-step-in"
        >
          <div className="font-semibold text-[var(--text-primary)]">{entry.title}</div>
          <p className="leading-relaxed text-[var(--text-secondary)]">{entry.explanation}</p>
          <div className="rounded-lg bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] px-2.5 py-1.5 text-[11px] text-[var(--color-primary)]">
            <strong>Example:</strong> {entry.example}
          </div>
          <Popover.Arrow className="fill-white" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
