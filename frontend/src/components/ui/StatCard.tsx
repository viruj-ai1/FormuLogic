import React from 'react';
import { Card } from './Card';

export type StatCardTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: StatCardTone;
}

const ICON_TONE_CLASSES: Record<StatCardTone, string> = {
  primary:
    'bg-[var(--color-primary-soft)] text-[var(--color-primary-text)] border-[var(--color-primary-border)]',
  success:
    'bg-[var(--status-success-bg)] text-[var(--status-success-text)] border-[var(--status-success-border)]',
  warning:
    'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] border-[var(--status-warning-border)]',
  danger:
    'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] border-[var(--status-danger-border)]',
  neutral:
    'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]',
};

const VALUE_TONE_CLASSES: Record<StatCardTone, string> = {
  primary: 'text-[var(--text-primary)]',
  success: 'text-[var(--status-success-text)]',
  warning: 'text-[var(--status-warning-text)]',
  danger: 'text-[var(--status-danger-text)]',
  neutral: 'text-[var(--text-primary)]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
}) => (
  <Card padding="sm" className="flex items-center justify-between gap-3 tabular-nums">
    <div className="min-w-0">
      <div className="text-xs font-medium text-[var(--text-secondary)]">{label}</div>
      <div className={`text-2xl font-bold mt-0.5 ${VALUE_TONE_CLASSES[tone]}`}>{value}</div>
      {hint && <div className="text-xs font-medium text-[var(--text-secondary)] mt-0.5">{hint}</div>}
    </div>
    {icon && (
      <div
        className={`w-10 h-10 rounded-[var(--radius-lg)] border flex items-center justify-center shrink-0 ${ICON_TONE_CLASSES[tone]}`}
      >
        {icon}
      </div>
    )}
  </Card>
);
