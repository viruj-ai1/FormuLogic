import React from 'react';
import { ArrowRight } from 'lucide-react';

export interface SectionHeaderStep {
  letter: string;
  label: string;
}

export interface SectionHeaderProps {
  icon?: React.ReactNode;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  steps?: SectionHeaderStep[];
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  icon,
  eyebrow,
  title,
  subtitle,
  steps,
  actions,
  className = '',
}) => (
  <div
    className={`rounded-[12px] border border-[var(--color-primary-border)] border-l-4 border-l-[var(--color-primary)] bg-[var(--color-primary-soft)] px-5 py-4 flex flex-wrap items-center justify-between gap-4 ${className}`}
  >
    <div className="flex items-center gap-3.5 min-w-0">
      {icon && (
        <div className="w-10 h-10 rounded-[10px] bg-[var(--surface-card)] border border-[var(--color-primary-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-xs font-semibold text-[var(--color-primary)] uppercase tracking-wider mb-0.5">
            {eyebrow}
          </div>
        )}
        <h3 className="text-[18px] font-semibold leading-snug text-[var(--text-primary)]">
          {title}
        </h3>
        {subtitle && (
          <p className="text-[14px] text-[var(--text-secondary)] mt-1">{subtitle}</p>
        )}
      </div>
    </div>

    {(steps && steps.length > 0) || actions ? (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {steps &&
          steps.map((step, idx) => (
            <React.Fragment key={`${step.letter}-${step.label}`}>
              {idx > 0 && (
                <ArrowRight
                  className="w-4 h-4 text-[#64748B] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--surface-card)] border border-[var(--color-primary-border)] text-xs font-medium text-[var(--text-primary)]">
                <span className="w-5 h-5 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {step.letter}
                </span>
                <span>{step.label}</span>
              </span>
            </React.Fragment>
          ))}
        {actions}
      </div>
    ) : null}
  </div>
);
