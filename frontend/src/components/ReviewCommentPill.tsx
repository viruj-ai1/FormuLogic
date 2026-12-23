import React, { useEffect, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Flag, MessageSquare, RotateCcw, Send, X } from 'lucide-react';

export interface ReviewNote {
  id: string;
  author: string;
  role: 'Lead Chemist' | 'QA Reviewer' | 'Scientist';
  text: string;
  createdAt: string;
}

const STORAGE_PREFIX = 'qbd_review_notes_';
const NOTES_EVENT = 'qbd-review-notes-updated';

function readNotesMap(studyId: number): Record<string, ReviewNote[]> {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${studyId}`);
    return raw ? (JSON.parse(raw) as Record<string, ReviewNote[]>) : {};
  } catch {
    return {};
  }
}

function writeNotesMap(studyId: number, map: Record<string, ReviewNote[]>) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${studyId}`, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(NOTES_EVENT, { detail: { studyId } }));
  } catch {
    // Ignore storage quota errors
  }
}

function formatShortTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

interface ReviewCommentPillProps {
  studyId: number;
  targetKey: string;
  targetLabel: string;
  compact?: boolean;
}

export const ReviewCommentPill: React.FC<ReviewCommentPillProps> = ({
  studyId,
  targetKey,
  targetLabel,
  compact = false,
}) => {
  const [notes, setNotes] = useState<ReviewNote[]>(() => readNotesMap(studyId)[targetKey] ?? []);
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<ReviewNote['role']>('Lead Chemist');
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const sync = () => {
      setNotes(readNotesMap(studyId)[targetKey] ?? []);
    };
    sync();
    window.addEventListener(NOTES_EVENT, sync);
    return () => window.removeEventListener(NOTES_EVENT, sync);
  }, [studyId, targetKey]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const author =
      role === 'QA Reviewer' ? 'QA' : role === 'Lead Chemist' ? 'LC' : 'SC';
    const nextNote: ReviewNote = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author,
      role,
      text,
      createdAt: new Date().toISOString(),
    };
    const map = readNotesMap(studyId);
    const updated = [...(map[targetKey] ?? []), nextNote];
    writeNotesMap(studyId, { ...map, [targetKey]: updated });
    setNotes(updated);
    setDraft('');
  };

  const count = notes.length;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Review notes for ${targetLabel} (${count})`}
          title={count > 0 ? `${count} review note${count > 1 ? 's' : ''}` : `Add review note for ${targetLabel}`}
          className={`inline-flex items-center gap-1 rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          } ${
            count > 0
              ? 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] font-semibold'
              : 'border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary-border)]'
          }`}
        >
          <MessageSquare className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          {count > 0 && <span className="tabular-nums">{count}</span>}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="end"
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-80 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 shadow-xl text-xs text-[var(--text-secondary)]"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text-primary)] truncate">{targetLabel}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">QA &amp; Lead Chemist Review Notes</p>
            </div>
            <Popover.Close asChild>
              <button
                type="button"
                aria-label="Close review notes"
                className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </Popover.Close>
          </div>

          <div className="mt-2.5 max-h-48 overflow-y-auto space-y-2 pr-0.5">
            {notes.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-[var(--text-secondary)]">
                No review notes yet. Add a note below.
              </p>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] p-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-[10px] font-bold">
                        {n.author}
                      </span>
                      <span className="font-semibold text-[var(--text-secondary)] text-[11px]">{n.role}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                      {formatShortTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{n.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddNote} className="mt-2.5 pt-2 border-t border-[var(--border)] space-y-2">
            <div className="flex items-center gap-1.5">
              {(['Lead Chemist', 'QA Reviewer', 'Scientist'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border cursor-pointer transition-colors ${
                    role === r
                      ? 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-canvas)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Add a review note..."
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Post review note"
                className="inline-flex items-center justify-center rounded-lg bg-[var(--color-primary)] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

interface OutlierFlagPopoverProps {
  runIdentifier: string;
  isOutlier: boolean;
  exclusionReason?: string;
  onFlag: (reason: string) => Promise<void> | void;
  onRestore: () => Promise<void> | void;
}

const QUICK_REASONS = [
  'Stirrer stopped mid-run',
  'Temp excursion',
  'Sampling error',
  'Workup loss',
];

export const OutlierFlagPopover: React.FC<OutlierFlagPopoverProps> = ({
  runIdentifier,
  isOutlier,
  exclusionReason,
  onFlag,
  onRestore,
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(exclusionReason || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(exclusionReason || '');
    }
  }, [open, exclusionReason]);

  const handleFlagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onFlag(trimmed);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreClick = async () => {
    setSaving(true);
    try {
      await onRestore();
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={
            isOutlier
              ? `Outlier flagged on ${runIdentifier}: ${exclusionReason || 'Excluded'}`
              : `Flag ${runIdentifier} as outlier`
          }
          title={
            isOutlier
              ? `Excluded: ${exclusionReason || 'Outlier'} (click to manage)`
              : `Flag ${runIdentifier} as Outlier / Excluded`
          }
          className={`inline-flex items-center justify-center min-h-[32px] min-w-[32px] sm:min-h-[26px] sm:min-w-[26px] rounded-md border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
            isOutlier
              ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
              : 'border-transparent text-[var(--text-secondary)] hover:text-rose-600 hover:bg-rose-50/70 hover:border-rose-200/70'
          }`}
        >
          <Flag className={`w-3.5 h-3.5 ${isOutlier ? 'fill-rose-500/20' : ''}`} />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-50 w-72 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 shadow-xl text-xs text-[var(--text-secondary)]"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {isOutlier ? `${runIdentifier} Flagged as Outlier` : `Flag ${runIdentifier} as Outlier`}
            </span>
            <Popover.Close asChild>
              <button
                type="button"
                aria-label="Close outlier dialog"
                className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </Popover.Close>
          </div>

          {isOutlier ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-2 text-rose-900">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-rose-600">
                  Exclusion Reason
                </span>
                <p className="mt-0.5 text-xs">{exclusionReason || 'Excluded from model fit'}</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleRestoreClick}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-canvas)] disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {saving ? 'Restoring...' : 'Restore Run to Model'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleFlagSubmit} className="mt-2.5 space-y-2.5">
              <p className="text-[11px] text-[var(--text-secondary)]">
                Excluding a run dims it from the matrix and triggers model preview recalculation.
              </p>
              <div className="flex flex-wrap gap-1">
                {QUICK_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className={`px-2 py-0.5 rounded-full text-[10px] border cursor-pointer transition-colors ${
                      reason === preset
                        ? 'border-rose-300 bg-rose-50 text-rose-700 font-medium'
                        : 'border-[var(--border)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Reason <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Stirrer stopped mid-run"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                />
              </div>
              <button
                type="submit"
                disabled={saving || !reason.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                {saving ? 'Flagging...' : 'Mark as Outlier / Excluded'}
              </button>
            </form>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
