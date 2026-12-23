import React from 'react';
import { Beaker, ChevronRight, ShieldCheck } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface LayoutProps {
  breadcrumbs: BreadcrumbItem[];
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ breadcrumbs, children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-subtle)] text-[var(--text-primary)]">
      <header className="h-14 bg-[var(--surface-card)] border-b border-[var(--border)] sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={breadcrumbs[0]?.onClick}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)] text-white flex items-center justify-center shadow-xs">
                <Beaker className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold text-[var(--text-primary)] tracking-tight">
                API QbD & DOE
              </span>
            </button>

            <div className="h-4 w-px bg-[var(--surface-subtle)] shrink-0" />

            <nav className="flex items-center gap-1.5 text-sm overflow-x-auto">
              {breadcrumbs.map((item, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />}
                  {item.onClick ? (
                    <button
                      onClick={item.onClick}
                      className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ) : (
                    <span className="text-[var(--text-primary)] font-semibold whitespace-nowrap">
                      {item.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-secondary)] shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>ICH Q8 · Q9 · Q11</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-7">
        {children}
      </main>
    </div>
  );
};
