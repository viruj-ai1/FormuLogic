import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { History, X } from 'lucide-react';
import type { DoeRun, DoeStudy } from '../api/client';

export interface ActivityDiff {
  label: string;
  before: string;
  after: string;
}

export interface LocalActivityEvent {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
  detail?: string;
  diffs?: ActivityDiff[];
}

export function appendStudyActivity(studyId: number, event: Omit<LocalActivityEvent, 'id' | 'timestamp'>): void {
  try {
    const key = `qbd_study_activity_${studyId}`;
    const raw = localStorage.getItem(key);
    const list: LocalActivityEvent[] = raw ? JSON.parse(raw) : [];
    list.unshift({
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    });
    localStorage.setItem(key, JSON.stringify(list.slice(0, 80)));
  } catch {
    // ignore storage errors
  }
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso || 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}

function getInitials(name: string): string {
  const parts = (name || 'Scientist').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function getBadgeStyle(action: string): string {
  const lower = action.toLowerCase();
  if (lower.includes('matrix') || lower.includes('generated')) {
    return 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]';
  }
  if (lower.includes('approv')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
  }
  if (lower.includes('bound') || lower.includes('factor') || lower.includes('adjust')) {
    return 'bg-amber-50 text-amber-800 border-amber-200/70';
  }
  if (lower.includes('reject')) {
    return 'bg-rose-50 text-rose-700 border-rose-200/70';
  }
  return 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]';
}

function formatDiffValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') {
    return Object.entries(v as Record<string, unknown>)
      .map(([k, val]) => `${k}: ${val}`)
      .join(', ');
  }
  return String(v);
}

export const StudyAuditDrawer: React.FC<{
  study: DoeStudy;
  runs: DoeRun[];
}> = ({ study, runs }) => {
  const [open, setOpen] = useState(false);

  const timeline = useMemo(() => {
    const items: LocalActivityEvent[] = [];

    // 1. Local detailed events (with before -> after diffs)
    try {
      const raw = localStorage.getItem(`qbd_study_activity_${study.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalActivityEvent[];
        items.push(...parsed);
      }
    } catch {
      // ignore storage errors
    }

    // 2. Backend study experimental_history
    (study.experimental_history || []).forEach((h, idx) => {
      items.push({
        id: `hist-${idx}-${h.timestamp}`,
        action: h.event.toLowerCase().includes('design') || h.event.toLowerCase().includes('matrix')
          ? 'Matrix Generated'
          : 'Study Event',
        actor: 'Scientist',
        timestamp: h.timestamp,
        detail: h.event,
      });
    });

    // 3. Backend run audit_log
    runs.forEach((r) => {
      (r.audit_log || []).forEach((entry, idx) => {
        items.push({
          id: `run-${r.id}-${idx}-${entry.timestamp}`,
          action: `${r.run_identifier} Updated`,
          actor: entry.changed_by || r.operator || 'Scientist',
          timestamp: entry.timestamp,
          detail: entry.reason || undefined,
          diffs: [
            {
              label: entry.field,
              before: formatDiffValue(entry.previous_value),
              after: formatDiffValue(entry.updated_value),
            },
          ],
        });
      });
    });

    // 4. Fallback study creation event
    if (study.created_at) {
      items.push({
        id: `created-${study.id}`,
        action: 'Study Created',
        actor: 'Scientist',
        timestamp: study.created_at,
        detail: `${study.name} (${study.objective})`,
      });
    }

    return items.sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));
  }, [study, runs, open]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-semibold hover:border-[var(--color-primary-border)] hover:text-[var(--color-primary)] cursor-pointer"
        >
          <History className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Audit Trail</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] text-[10px] font-bold tabular-nums">
            {timeline.length}
          </span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md backdrop-blur-xl bg-[var(--surface-card)] border-l border-[var(--border)] shadow-2xl p-6 overflow-y-auto animate-step-in">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border)] mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                  QbD / GMP Traceability
                </div>
                <Dialog.Title className="text-base font-bold text-[var(--text-primary)]">
                  Study Activity &amp; Audit Trail
                </Dialog.Title>
              </div>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close audit trail"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <Dialog.Description className="sr-only">
            Chronological audit trail of study actions, bounds adjustments, matrix generations, and run updates.
          </Dialog.Description>

          <div className="relative pl-6 space-y-5">
            {/* Vertical Timeline Connector Line */}
            <div
              aria-hidden="true"
              className="absolute left-[11px] top-2 bottom-2 w-px bg-[var(--surface-subtle)]"
            />

            {timeline.map((ev) => (
              <div key={ev.id} className="relative">
                {/* User Initials Avatar */}
                <span
                  title={ev.actor}
                  className="absolute -left-6 top-0.5 w-6 h-6 rounded-full bg-[var(--color-primary)] text-white text-[10px] font-bold flex items-center justify-center ring-4 ring-white shadow-2xs"
                >
                  {getInitials(ev.actor)}
                </span>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getBadgeStyle(
                        ev.action
                      )}`}
                    >
                      {ev.action}
                    </span>
                    <span
                      title={ev.timestamp}
                      className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0"
                    >
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </div>

                  {ev.detail && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{ev.detail}</p>
                  )}

                  {ev.diffs && ev.diffs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {ev.diffs.map((d, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surface-canvas)] border border-[var(--border)] font-mono text-[11px] tabular-nums text-[var(--text-secondary)]"
                        >
                          <span className="font-semibold text-[var(--text-primary)]">{d.label}:</span>
                          <span className="text-rose-700 line-through decoration-rose-400">
                            {d.before}
                          </span>
                          <span className="text-[var(--text-secondary)]">→</span>
                          <span className="text-emerald-700 font-semibold">{d.after}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
