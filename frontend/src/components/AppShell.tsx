import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Beaker,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutGrid,
  Lock,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';

import { api } from '../api/client';
import { useActiveProduct } from '../hooks/useActiveProduct';

type StepState = 'done' | 'in_progress' | 'not_started' | 'locked';

const STEP_STATE_LABELS: Record<StepState, string> = {
  done: 'Done',
  in_progress: 'In progress',
  not_started: 'Not started',
  locked: 'Locked',
};

const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' ');

const NAV_GROUPS = [
  {
    label: 'DEFINE',
    items: [
      { to: '/process-flow', label: '1. Process Flow', icon: GitBranch },
      { to: '/qtpp-cqas', label: '2. DS-QTPP & CQAs', icon: ClipboardList },
      { to: '/cmas-cpps', label: '3. CMAs & CPPs', icon: Sliders },
    ],
  },
  {
    label: 'ASSESS',
    items: [
      { to: '/risk', label: '4. Risk (FMEA)', title: '4. Risk Assessment (FMEA)', icon: ShieldAlert },
    ],
  },
  {
    label: 'EXPERIMENT',
    items: [
      { to: '/doe-studies', label: '5. DoE Studies', icon: FlaskConical },
    ],
  },
  {
    label: 'REPORT',
    items: [
      { to: '/reports', label: '6. Control & Report', icon: FileText },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      try {
        localStorage.setItem('theme', 'dark');
      } catch {
        // ignore
      }
    } else {
      root.classList.remove('dark');
      try {
        localStorage.setItem('theme', 'light');
      } catch {
        // ignore
      }
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('sidebar_collapsed', collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [collapsed]);

  const { productId, projectId, productName, isInsideProduct, hasProject } = useActiveProduct();
  const query = location.search;
  const [stepStates, setStepStates] = useState<Record<string, StepState>>({});

  useEffect(() => {
    if (!isInsideProduct || !productId || !projectId) {
      setStepStates({});
      return;
    }
    let cancelled = false;
    Promise.all([
      api.getProject(projectId).catch(() => null),
      api.listUnitOperations(projectId).catch(() => []),
      api.listQtpp(productId).catch(() => []),
      api.listCqas(productId).catch(() => []),
      api.listRiskAssessments(projectId).catch(() => []),
      api.listDoeStudies(projectId).catch(() => []),
    ]).then(async ([proj, unitOps, qtpp, cqas, risks, studies]) => {
      if (cancelled) return;
      const hasOps = unitOps.length > 0;
      const paramLists = hasOps
        ? await Promise.all(unitOps.map((u) => api.listParameters(u.id).catch(() => [])))
        : [];
      if (cancelled) return;
      const anyParams = paramLists.some((list) => list.length > 0);
      const allOpsHaveParams = hasOps && paramLists.every((list) => list.length > 0);
      const allStudiesDone =
        studies.length > 0 &&
        studies.every(
          (s) =>
            s.design_approval_status === 'Approved' ||
            ['completed', 'analyzed', 'optimized'].some((k) => (s.status || '').toLowerCase().includes(k))
        );
      const anyStudyDone = studies.some(
        (s) =>
          s.design_approval_status === 'Approved' ||
          ['completed', 'optimized'].some((k) => (s.status || '').toLowerCase().includes(k))
      );

      setStepStates({
        '/process-flow': hasOps ? 'done' : 'not_started',
        '/qtpp-cqas': qtpp.length > 0 && cqas.length > 0 ? 'done' : qtpp.length > 0 || cqas.length > 0 ? 'in_progress' : 'not_started',
        '/cmas-cpps': !hasOps ? 'locked' : allOpsHaveParams ? 'done' : anyParams ? 'in_progress' : 'not_started',
        '/risk': !hasOps ? 'locked' : risks.length >= unitOps.length ? 'done' : risks.length > 0 ? 'in_progress' : 'not_started',
        '/doe-studies': !hasOps ? 'locked' : allStudiesDone ? 'done' : studies.length > 0 ? 'in_progress' : 'not_started',
        '/reports': studies.length === 0 ? 'locked' : anyStudyDone ? 'done' : studies.some((s) => Boolean(s.selected_design)) ? 'in_progress' : 'not_started',
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isInsideProduct, productId, projectId, location.pathname, location.search]);

  if (location.pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="relative z-[1] h-dvh overflow-hidden flex flex-col md:flex-row bg-transparent text-[var(--text)]">
      {/* Mobile Top Bar */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-md">
        <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
          <div className="w-7 h-7 rounded-lg bg-[var(--color-primary)] text-white flex items-center justify-center shadow-sm">
            <Beaker className="w-4 h-4" />
          </div>
          <span className="text-sm tracking-tight">QbD &amp; DOE</span>
        </div>
        <button
          onClick={() => setMobileNavOpen((v) => !v)}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)]"
          aria-label="Toggle navigation"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      <aside
        className={cn(
          mobileNavOpen ? 'flex' : 'hidden',
          'md:flex shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-md flex-col transition-all duration-150 md:m-3 md:self-start md:max-h-[calc(100dvh-1.5rem)] md:rounded-2xl md:border md:shadow-[var(--shadow-sm)]',
          collapsed ? 'md:w-16' : 'w-full md:w-64'
        )}
      >
        <div
          className={cn(
            'border-b border-[var(--border-subtle)] flex gap-2',
            collapsed ? 'px-2 py-3 flex-col items-center' : 'px-4 py-4 items-center justify-between'
          )}
        >
          {collapsed ? (
            <>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="mx-auto flex items-center justify-center rounded-lg cursor-pointer"
              >
                <img
                  src="/viruj-chematrix-logo.png"
                  alt="Viruj Chematrix logo"
                  className="h-[40px] w-auto object-contain rounded-full mix-blend-multiply dark:mix-blend-normal"
                />
              </button>
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="hidden md:inline-flex w-8 h-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/viruj-chematrix-logo.png"
                  alt="Viruj Chematrix logo"
                  className="h-[44px] w-auto shrink-0 object-contain rounded-full mix-blend-multiply dark:mix-blend-normal"
                />
                <div className="min-w-0 font-sans">
                  <div className="text-[15px] font-bold leading-[1.2] text-[#0F2A4A] truncate">
                    Viruj Chematrix
                  </div>
                  <div className="text-[12px] font-medium tracking-[0.01em] text-[#4A5F7A] truncate">
                    DOE &amp; QbD Platform
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden md:inline-flex w-8 h-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <nav className="p-2.5 space-y-3 overflow-y-auto">
          <div>
            <NavLink
              to="/"
              title="Dashboard"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                cn(
                  'min-h-[40px] md:min-h-0 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-all duration-150',
                  collapsed && 'justify-center px-0',
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--primary)] border-l-2 border-[var(--primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)](--color-primary-hover)]/60 hover:text-[var(--text)]'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <LayoutGrid className={cn('h-4 w-4 shrink-0', isActive ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]')} />
                  {!collapsed && <span>Dashboard</span>}
                </>
              )}
            </NavLink>
          </div>

          {isInsideProduct && (
            <>
              {!collapsed && (
                <div className="px-2.5 py-2 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] truncate">
                    {productName || (productId ? `Product #${productId}` : 'Product')}
                  </span>
                  <NavLink
                    to="/"
                    onClick={() => setMobileNavOpen(false)}
                    className="text-[11px] font-medium text-[var(--color-primary)](--color-primary)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Switch product
                  </NavLink>
                </div>
              )}

              {NAV_GROUPS.map((grp) => (
                <div key={grp.label} className="space-y-1">
                  {!collapsed && (
                    <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {grp.label}
                    </div>
                  )}
                  {grp.items.map(({ to, label, icon: Icon, ...rest }) => {
                    const target = query ? `${to}${query}` : to;
                    const fullTitle = (rest as { title?: string }).title || label;
                    const state: StepState = !hasProject ? 'locked' : (stepStates[to] ?? 'not_started');
                    const stateLabel = STEP_STATE_LABELS[state];
                    const tooltipText =
                      !hasProject
                        ? `${fullTitle} — Locked (open a project first)`
                        : state === 'locked'
                        ? `${fullTitle} — Locked (complete prior step first)`
                        : `${fullTitle} — ${stateLabel}`;

                    const renderStateIcon = () => {
                      if (state === 'done') {
                        return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-success-text)]" aria-label="Done" />;
                      }
                      if (state === 'in_progress') {
                        return <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--status-warning-text)]" aria-label="In progress" />;
                      }
                      if (state === 'locked') {
                        return <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-75" aria-label="Locked" />;
                      }
                      return <Circle className="h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-50" aria-label="Not started" />;
                    };

                    if (!hasProject) {
                      return (
                        <span
                          key={to}
                          aria-disabled="true"
                          title={tooltipText}
                          className={cn(
                            'min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap opacity-65 cursor-not-allowed text-[var(--text-muted)]',
                            collapsed && 'justify-center px-0'
                          )}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 shrink-0" />
                            {!collapsed && <span className="truncate">{label}</span>}
                          </span>
                          {!collapsed && renderStateIcon()}
                        </span>
                      );
                    }
                    return (
                      <NavLink
                        key={to}
                        to={target}
                        title={tooltipText}
                        onClick={() => setMobileNavOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-all duration-150',
                            collapsed && 'justify-center px-0',
                            isActive
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary-text)] border-l-2 border-[var(--color-primary)]'
                              : state === 'locked'
                              ? 'text-[var(--text-muted)] opacity-75 hover:bg-[var(--surface-subtle)](--color-primary-hover)]/60'
                              : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)](--color-primary-hover)]/60 hover:text-[var(--text)]'
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-[var(--color-primary-text)]' : 'text-[var(--text-muted)]')} />
                              {!collapsed && <span className="truncate">{label}</span>}
                            </span>
                            {!collapsed && renderStateIcon()}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </>
          )}
        </nav>

        {!collapsed && (
          <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>ICH Q8 · Q9 · Q11</span>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('auth_token');
                  navigate('/login');
                }}
                className="ml-auto text-[11px] font-medium text-[var(--text-secondary)] hover:text-rose-600 cursor-pointer"
              >
                Logout
              </button>
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1440px] mx-auto px-4 pt-4 pb-24 sm:px-6 sm:pt-5 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  );
};
