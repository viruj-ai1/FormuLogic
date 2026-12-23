import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ModalShell } from './Modal';
import type { StatsGuideTab, StatsGuideTabId } from '../../data/statsGuide';

export interface StatsGuideModalProps {
  open: boolean;
  onClose: () => void;
  tabs: StatsGuideTab[];
  initialTabId?: StatsGuideTabId;
  /** Optional predicate to hide entries whose term is not displayed on the current page. */
  isEntryVisible?: (tabId: StatsGuideTabId, matchSource?: string) => boolean;
}

export const StatsGuideModal: React.FC<StatsGuideModalProps> = ({
  open,
  onClose,
  tabs,
  initialTabId,
  isEntryVisible,
}) => {
  const [activeTabId, setActiveTabId] = useState<StatsGuideTabId>(
    initialTabId ?? tabs[0]?.id ?? 'fit-statistics'
  );
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setActiveTabId(initialTabId ?? tabs[0]?.id ?? 'fit-statistics');
      setQuery('');
      const timer = window.setTimeout(() => {
        searchRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialTabId, tabs]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!activeTab) return [];
    return activeTab.sections
      .map((section) => {
        const items = section.items.filter((item) => {
          if (isEntryVisible && !isEntryVisible(activeTab.id, item.matchSource)) {
            return false;
          }
          if (!normalizedQuery) return true;
          return (
            item.term.toLowerCase().includes(normalizedQuery) ||
            item.meaning.toLowerCase().includes(normalizedQuery) ||
            (item.desirable?.toLowerCase().includes(normalizedQuery) ?? false)
          );
        });
        return { ...section, items };
      })
      .filter((section) => section.items.length > 0);
  }, [activeTab, isEntryVisible, normalizedQuery]);

  if (!activeTab) return null;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      labelledBy="stats-guide-modal-title"
      size="lg"
      panelClassName="max-h-[calc(100vh-64px)] max-w-[calc(100vw-32px)] sm:max-w-[720px]"
    >
      {/* Fixed Header */}
      <div className="shrink-0 px-6 pt-6 pb-3 border-b border-[var(--border)] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="stats-guide-modal-title"
            className="text-lg font-semibold text-[var(--text-primary)]"
          >
            Guide: {activeTab.tableTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Guide sections"
          className="flex flex-wrap gap-1.5"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTabId(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                  isActive
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'bg-[var(--color-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--color-primary-soft)]/80'
                }`}
              >
                {tab.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search terms in ${activeTab.tabLabel}...`}
            aria-label={`Search terms in ${activeTab.tabLabel}`}
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
        {filteredSections.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] italic text-center py-6">
            No matching terms found for "{query}".
          </p>
        ) : (
          filteredSections.map((section, sIdx) => (
            <div key={section.heading ?? sIdx} className="space-y-2">
              {section.heading && (
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {section.heading}
                </h3>
              )}
              <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--color-primary-soft)] border-b border-[var(--border)] text-[var(--text-primary)] font-semibold">
                      <th className="py-2 px-3 w-[30%] whitespace-nowrap">Term</th>
                      <th className="py-2 px-3">Simple meaning</th>
                      {section.showDesirableColumn && (
                        <th className="py-2 px-3 w-[24%]">Desirable</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] bg-[var(--surface-card)]">
                    {section.items.map((item) => (
                      <tr key={item.term} className="align-top">
                        <td className="py-2 px-3 font-medium text-[var(--text-primary)]">
                          {item.term}
                        </td>
                        <td className="py-2 px-3 text-[var(--text-secondary)] leading-relaxed">
                          {item.meaning}
                        </td>
                        {section.showDesirableColumn && (
                          <td className="py-2 px-3 text-[var(--text-primary)] leading-relaxed">
                            {item.desirable ?? '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </ModalShell>
  );
};
