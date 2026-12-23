import React from 'react';
import { Info } from 'lucide-react';

export interface InfoIconButtonProps {
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

/**
 * Reusable ⓘ icon button for table column headers.
 * Stops event propagation so clicking it never triggers column sorting or header actions.
 */
export const InfoIconButton: React.FC<InfoIconButtonProps> = ({
  onClick,
  ariaLabel = 'Open guide',
  title = 'Open guide',
  className = '',
}) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    onKeyDown={(e) => {
      e.stopPropagation();
    }}
    aria-label={ariaLabel}
    title={title}
    className={`no-print inline-flex items-center justify-center rounded-full p-0.5 text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] transition-colors cursor-pointer align-middle ${className}`}
  >
    <Info className="w-3.5 h-3.5" aria-hidden="true" />
  </button>
);
