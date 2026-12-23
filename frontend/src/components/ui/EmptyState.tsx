import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] p-8 text-center flex flex-col items-center space-y-3">
    {icon && (
      <div className="w-11 h-11 rounded-[var(--radius-lg)] bg-[var(--surface-card)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center">
        {icon}
      </div>
    )}
    <div className="space-y-1 max-w-md">
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-xs text-[var(--text-secondary)]">{description}</p>
    </div>
    {actionLabel && onAction && (
      <Button variant="primary" size="md" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);
