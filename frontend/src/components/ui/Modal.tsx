import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export type ModalSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
};

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  size?: ModalSize;
  maxWidthClass?: string;
  panelClassName?: string;
  closeOnOverlayClick?: boolean;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  onClose,
  labelledBy,
  size = 'sm',
  maxWidthClass,
  panelClassName = '',
  closeOnOverlayClick = true,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const dialog = dialogRef.current;
    if (dialog) {
      const firstFocusable = dialog.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialog) {
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevBodyOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const widthCls = maxWidthClass || SIZE_CLASSES[size];

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`w-full ${widthCls} max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-[var(--surface-card)] shadow-xl ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};

export interface ModalHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  titleId?: string;
  onClose?: () => void;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  titleId,
  onClose,
}) => (
  <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-2 shrink-0">
    <div className="min-w-0">
      {eyebrow && (
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-0.5">
          {eyebrow}
        </div>
      )}
      <h2 id={titleId} className="text-lg font-semibold text-[var(--text-primary)] truncate">
        {title}
      </h2>
      {subtitle && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
    </div>
    {onClose && (
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        aria-label="Close modal"
      >
        <X className="h-4 w-4" />
      </button>
    )}
  </div>
);

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required,
  hint,
  children,
}) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-xs font-medium text-[var(--text-secondary)]">
      {label}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
    {children}
    {hint && <p className="text-[11px] text-[var(--text-secondary)]">{hint}</p>}
  </div>
);

export interface ModalFooterProps {
  onCancel: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  submitting?: boolean;
  disabled?: boolean;
}

export const ModalFooter: React.FC<ModalFooterProps> = ({
  onCancel,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  submitting = false,
  disabled = false,
}) => (
  <div className="flex items-center justify-end gap-2 px-6 pb-6 pt-3 shrink-0">
    <button
      type="button"
      onClick={onCancel}
      className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
    >
      {cancelLabel}
    </button>
    <button
      type="submit"
      disabled={submitting || disabled}
      className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
    >
      {submitting ? 'Saving...' : submitLabel}
    </button>
  </div>
);
