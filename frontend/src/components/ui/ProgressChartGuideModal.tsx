import React, { useMemo } from 'react';
import {
  BookOpen,
  Compass,
  Lightbulb,
  LineChart,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { ModalShell } from './Modal';
import {
  PROGRESS_CHART_NEXT_STEPS,
  PROGRESS_CHART_PURPOSE,
  PROGRESS_CHART_TIPS,
  getHowToReadSection,
  getTermsSection,
  getTrendMeaningSection,
  type ProgressGuideIconName,
  type ProgressGuideSection,
  type ResponseGoalDirection,
} from '../../data/progressChartGuide';

export interface ProgressRoundPoint {
  roundId: number;
  value: number;
}

export interface ProgressChartGuideModalProps {
  open: boolean;
  onClose: () => void;
  responseLabel: string;
  responseUnit?: string;
  goalDirection: ResponseGoalDirection;
  hasGoalOrSpecLines: boolean;
  roundPoints: ProgressRoundPoint[];
}

const SECTION_ICONS: Record<ProgressGuideIconName, React.ReactNode> = {
  target: <Target className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
  'line-chart': <LineChart className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
  'book-open': <BookOpen className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
  'trending-up': <TrendingUp className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
  compass: <Compass className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
  lightbulb: <Lightbulb className="h-4 w-4 text-[var(--color-primary)] shrink-0" />,
};

export const ProgressChartGuideModal: React.FC<ProgressChartGuideModalProps> = ({
  open,
  onClose,
  responseLabel,
  responseUnit,
  goalDirection,
  hasGoalOrSpecLines,
  roundPoints,
}) => {
  const sections: ProgressGuideSection[] = useMemo(
    () => [
      PROGRESS_CHART_PURPOSE,
      getHowToReadSection(hasGoalOrSpecLines),
      getTermsSection(goalDirection),
      getTrendMeaningSection(goalDirection),
      PROGRESS_CHART_NEXT_STEPS,
      PROGRESS_CHART_TIPS,
    ],
    [goalDirection, hasGoalOrSpecLines]
  );

  const liveSummary = useMemo(() => {
    if (!responseLabel || roundPoints.length === 0) return null;
    const isMinimize = goalDirection === 'minimize';
    let bestPoint = roundPoints[0];
    for (const pt of roundPoints) {
      if (isMinimize ? pt.value < bestPoint.value : pt.value > bestPoint.value) {
        bestPoint = pt;
      }
    }
    const latest = roundPoints[roundPoints.length - 1];
    const prev = roundPoints.length >= 2 ? roundPoints[roundPoints.length - 2] : null;
    const unitText = responseUnit ? ` (${responseUnit})` : '';
    const roundWord = roundPoints.length === 1 ? 'round' : 'rounds';

    let comparisonText = '';
    if (prev) {
      if (latest.value === prev.value) {
        comparisonText = ` Round ${latest.roundId} is unchanged from Round ${prev.roundId}.`;
      } else {
        const directionWord = latest.value > prev.value ? 'higher' : 'lower';
        comparisonText = ` Round ${latest.roundId} is ${directionWord} than Round ${prev.roundId}.`;
      }
    }

    return `${responseLabel}${unitText}: ${roundPoints.length} ${roundWord}. Best in Round ${bestPoint.roundId}.${comparisonText}`;
  }, [goalDirection, responseLabel, responseUnit, roundPoints]);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      labelledBy="progress-chart-guide-title"
      size="lg"
      panelClassName="max-h-[calc(100vh-64px)] max-w-[calc(100vw-32px)] sm:max-w-[700px]"
    >
      {/* Header */}
      <div className="shrink-0 px-6 pt-5 pb-3 border-b border-[var(--border)] flex items-start justify-between gap-3">
        <div>
          <h2
            id="progress-chart-guide-title"
            className="text-lg font-semibold text-[var(--text-primary)]"
          >
            Guide: Progress by round
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            How to read your optimization trend across saved rounds
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Progress by round guide"
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {liveSummary && (
          <div
            className="rounded-xl border border-[var(--border)] bg-[var(--color-primary-soft)]/40 px-4 py-2.5 text-xs text-[var(--text-primary)]"
            aria-label="Your graph right now"
          >
            <span className="font-semibold">Your graph right now: </span>
            <span>{liveSummary}</span>
          </div>
        )}

        {sections.map((section) => (
          <section key={section.id} className="space-y-1.5">
            <div className="flex items-center gap-2">
              {SECTION_ICONS[section.icon]}
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {section.title}
              </h3>
            </div>
            {section.summary && (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] pl-6">
                {section.summary}
              </p>
            )}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="list-disc pl-10 space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {section.bullets.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Footer */}
      <div className="shrink-0 px-6 py-3 border-t border-[var(--border)] flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[var(--color-primary)] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        >
          Got it
        </button>
      </div>
    </ModalShell>
  );
};
