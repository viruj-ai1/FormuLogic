import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  message,
  onRetry,
  retryLabel = 'Retry',
}) => (
  <div
    role="alert"
    className="rounded-[var(--radius-lg)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--status-danger-text)]"
  >
    <div className="flex items-center gap-2 min-w-0">
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span className="font-medium break-words">{message}</span>
    </div>
    {onRetry && (
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="w-3.5 h-3.5" />
        {retryLabel}
      </Button>
    )}
  </div>
);
