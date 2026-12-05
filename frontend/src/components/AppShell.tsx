import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Toaster } from 'sonner';
import {
  Beaker,
  ClipboardList,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Menu,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  X,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { CommandPalette } from './CommandPalette';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/process-flow', label: '1. Process Flow', icon: GitBranch },
  { to: '/qtpp-cqas', label: '2. DS-QTPP & CQAs', icon: ClipboardList },
  { to: '/cmas-cpps', label: '3. CMAs & CPPs', icon: Sliders },
  { to: '/risk', label: '4. Risk Assessment (FMEA)', icon: ShieldAlert },
  { to: '/doe-studies', label: '5. DOE Studies', icon: FlaskConical },
  { to: '/reports', label: '6. Control & Report', icon: FileText },
];

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('qbd_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('qbd_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Mobile / Tablet Top Bar */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm">
            <Beaker className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900">QbD &amp; DOE</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileNavOpen}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <aside
        className={`${
          mobileNavOpen ? 'flex' : 'hidden'
        } md:flex w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--surface-card)] flex-col shadow-[1px_0_4px_rgba(15,23,42,0.02)]`}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-gradient-to-br from-indigo-50/60 via-transparent to-violet-50/40 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/25 shrink-0">
              <Beaker className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900">QbD &amp; DOE</div>
              <div className="text-[11px] font-medium text-slate-500">API Process Platform</div>
            </div>
          </div>
          <CommandPalette onToggleTheme={() => setDarkMode((d) => !d)} />
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                cn(
                  'min-h-[44px] md:min-h-0 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive ? 'text-indigo-300' : 'text-slate-400'
                    )}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-slate-50/60 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>ICH Q8 · Q9 · Q11</span>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="btn-press p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-indigo-600 hover:border-indigo-300 cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-6 md:p-8 canvas-dot-grid">{children}</main>
      <Toaster position="bottom-right" richColors closeButton />
    </div>
  );
}
