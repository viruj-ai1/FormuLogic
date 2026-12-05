import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardList,
  CornerDownLeft,
  Download,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Moon,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  Table,
  Target,
} from 'lucide-react';

export interface CommandItem {
  id: string;
  group: 'Workflow Sections' | 'DOE Steps' | 'Quick Actions';
  label: string;
  hint?: string;
  icon: React.FC<{ className?: string }>;
  keywords?: string;
  onSelect: () => void;
}

export const CommandPalette: React.FC<{
  onToggleTheme?: () => void;
}> = ({ onToggleTheme }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform);
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl+K';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigateWithParams = (path: string) => {
    navigate(`${path}${location.search}`);
    setOpen(false);
  };

  const navigateDoeStep = (step: string) => {
    if (!location.pathname.startsWith('/doe-studies')) {
      navigate(`/doe-studies${location.search}`);
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('qbd:navigate-doe-step', { detail: { step } }));
      }, 120);
    } else {
      window.dispatchEvent(new CustomEvent('qbd:navigate-doe-step', { detail: { step } }));
    }
    setOpen(false);
  };

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'nav-dashboard',
        group: 'Workflow Sections',
        label: 'Dashboard · API Products',
        hint: 'Overview',
        icon: LayoutDashboard,
        keywords: 'home products overview',
        onSelect: () => {
          navigate('/');
          setOpen(false);
        },
      },
      {
        id: 'nav-flow',
        group: 'Workflow Sections',
        label: '1. Process Flow & Traceability',
        hint: 'Pipeline & Coverage',
        icon: GitBranch,
        keywords: 'unit operations pipeline matrix',
        onSelect: () => navigateWithParams('/process-flow'),
      },
      {
        id: 'nav-qtpp',
        group: 'Workflow Sections',
        label: '2. DS-QTPP & CQAs',
        hint: 'Quality Targets',
        icon: ClipboardList,
        keywords: 'qtpp cqa attributes',
        onSelect: () => navigateWithParams('/qtpp-cqas'),
      },
      {
        id: 'nav-params',
        group: 'Workflow Sections',
        label: '3. CMAs & CPPs',
        hint: 'Process Parameters',
        icon: Sliders,
        keywords: 'cma cpp parameters',
        onSelect: () => navigateWithParams('/cmas-cpps'),
      },
      {
        id: 'nav-risk',
        group: 'Workflow Sections',
        label: '4. Risk Assessment (FMEA)',
        hint: 'RPN Scoring',
        icon: ShieldAlert,
        keywords: 'fmea risk rpn',
        onSelect: () => navigateWithParams('/risk'),
      },
      {
        id: 'nav-doe',
        group: 'Workflow Sections',
        label: '5. DOE Studies',
        hint: 'Command Center',
        icon: FlaskConical,
        keywords: 'doe studies experiments',
        onSelect: () => navigateWithParams('/doe-studies'),
      },
      {
        id: 'nav-reports',
        group: 'Workflow Sections',
        label: '6. Control & Report',
        hint: 'ICH Q8/Q11',
        icon: FileText,
        keywords: 'report control strategy export',
        onSelect: () => navigateWithParams('/reports'),
      },
      {
        id: 'doe-factors',
        group: 'DOE Steps',
        label: 'Step 9 · Factors',
        hint: 'Coded & Actual Levels',
        icon: Sliders,
        keywords: 'step 9 factors',
        onSelect: () => navigateDoeStep('factors'),
      },
      {
        id: 'doe-responses',
        group: 'DOE Steps',
        label: 'Step 10 · Responses',
        hint: 'Goals & Units',
        icon: Target,
        keywords: 'step 10 responses',
        onSelect: () => navigateDoeStep('responses'),
      },
      {
        id: 'doe-plan',
        group: 'DOE Steps',
        label: 'Step 11–12 · Experimental Plan & Designs',
        hint: 'CCD / BBD / Factorial',
        icon: Calculator,
        keywords: 'step 11 step 12 designs ccd bbd',
        onSelect: () => navigateDoeStep('plan'),
      },
      {
        id: 'doe-matrix',
        group: 'DOE Steps',
        label: 'Step 13–16 · Matrix & Approval',
        hint: 'Lab Run Sheet',
        icon: Table,
        keywords: 'step 13 14 15 16 matrix',
        onSelect: () => navigateDoeStep('matrix'),
      },
      {
        id: 'doe-execute',
        group: 'DOE Steps',
        label: 'Step 17–19 · Execution & Data',
        hint: 'Log Measurements',
        icon: CheckCircle2,
        keywords: 'step 17 18 19 execute data',
        onSelect: () => navigateDoeStep('execute'),
      },
      {
        id: 'doe-analyze',
        group: 'DOE Steps',
        label: 'Step 20–26 · ANOVA & Statistical Analysis',
        hint: 'Pareto & Diagnostics',
        icon: Sparkles,
        keywords: 'step 20 anova pareto diagnostics',
        onSelect: () => navigateDoeStep('analyze'),
      },
      {
        id: 'doe-optimize',
        group: 'DOE Steps',
        label: 'Step 27–30 · Optimization & Design Space',
        hint: 'Sweet Spot & Monte Carlo',
        icon: Target,
        keywords: 'step 27 28 29 30 optimize design space',
        onSelect: () => navigateDoeStep('optimize'),
      },
      {
        id: 'act-generate',
        group: 'Quick Actions',
        label: 'Generate Matrix',
        hint: 'Jump to Plan & Generate',
        icon: Sparkles,
        keywords: 'generate matrix design',
        onSelect: () => navigateDoeStep('plan'),
      },
      {
        id: 'act-export-csv',
        group: 'Quick Actions',
        label: 'Export CSV',
        hint: 'Download Active Study Matrix',
        icon: Download,
        keywords: 'export csv download',
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('qbd:command-action', { detail: { action: 'export-csv' } }));
          setOpen(false);
        },
      },
      {
        id: 'act-guide',
        group: 'Quick Actions',
        label: "Open Chemist's Guide",
        hint: 'Step Help Drawer',
        icon: BookOpen,
        keywords: 'guide help tutorial',
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('qbd:command-action', { detail: { action: 'open-guide' } }));
          setOpen(false);
        },
      },
      ...(onToggleTheme
        ? [
            {
              id: 'act-theme',
              group: 'Quick Actions' as const,
              label: 'Toggle Light / Dark Mode',
              hint: 'Appearance',
              icon: Moon,
              keywords: 'dark light theme appearance',
              onSelect: () => {
                onToggleTheme();
                setOpen(false);
              },
            },
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.pathname, location.search, onToggleTheme]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.hint || '').toLowerCase().includes(q) ||
        (c.keywords || '').toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  const safeActiveIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[safeActiveIndex]) {
      e.preventDefault();
      filtered[safeActiveIndex].onSelect();
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setQuery('');
          setActiveIndex(0);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="btn-press w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-slate-50/80 px-2.5 py-1.5 text-xs text-slate-500 hover:border-indigo-300 hover:bg-white hover:text-slate-700 cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Quick jump…</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white border border-slate-200 text-slate-500 shadow-2xs shrink-0">
            {shortcutLabel}
          </kbd>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[2px]" />
        <Dialog.Content
          onKeyDown={handleKeyDown}
          className="fixed left-1/2 top-[15%] z-50 w-full max-w-xl -translate-x-1/2 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-xl shadow-2xl overflow-hidden animate-step-in"
        >
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          <Dialog.Description className="sr-only">
            Search workflow steps, unit operations, and quick actions.
          </Dialog.Description>

          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200/80">
            <Search className="w-4 h-4 text-indigo-600 shrink-0" />
            <input
              ref={inputRef}
              autoFocus
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Jump to any step (e.g., Step 12, ANOVA, Factors, Export CSV)..."
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 border-0 shadow-none"
            />
            <kbd className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
              ESC
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-1">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No matching steps or actions found.
              </div>
            ) : (
              filtered.map((item, idx) => {
                const Icon = item.icon;
                const isActive = idx === safeActiveIndex;
                const showGroupHeader = idx === 0 || filtered[idx - 1].group !== item.group;

                return (
                  <React.Fragment key={item.id}>
                    {showGroupHeader && (
                      <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {item.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-950 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>

                      <span className="flex items-center gap-2 shrink-0">
                        {item.hint && (
                          <span className="text-[11px] text-slate-400 font-normal">
                            {item.hint}
                          </span>
                        )}
                        {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-indigo-600" />}
                      </span>
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <div className="px-4 py-2 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>Use ↑ ↓ to navigate · Enter to select</span>
            <span className="font-medium text-indigo-600">{shortcutLabel}</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
