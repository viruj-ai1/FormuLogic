import React from 'react';
import { ModalHeader, ModalShell } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirming?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  confirming = false,
  onConfirm,
  onCancel,
}) => (
  <ModalShell open={open} onClose={onCancel} labelledBy="confirm-dialog-title" size="sm">
    <ModalHeader title={title} titleId="confirm-dialog-title" />
    <div className="px-6 py-2 text-sm text-[var(--text-secondary)]">{message}</div>
    <div className="flex items-center justify-end gap-2 px-6 pb-6 pt-4 shrink-0">
      <button
        type="button"
        onClick={onCancel}
        disabled={confirming}
        className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50 cursor-pointer"
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={confirming}
        className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
      >
        {confirming ? 'Deleting…' : confirmLabel}
      </button>
    </div>
  </ModalShell>
);
