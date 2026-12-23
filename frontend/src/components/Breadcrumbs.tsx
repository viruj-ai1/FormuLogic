import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export const Breadcrumbs: React.FC<{ items: BreadcrumbItem[] }> = ({ items }) => (
  <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
    {items.map((item, idx) => (
      <React.Fragment key={`${item.label}-${idx}`}>
        {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />}
        {item.onClick ? (
          <button
            type="button"
            onClick={item.onClick}
            className="hover:text-[var(--text-primary)] hover:underline transition-colors cursor-pointer"
          >
            {item.label}
          </button>
        ) : item.href ? (
          <Link to={item.href} className="hover:text-[var(--text-primary)] hover:underline transition-colors">
            {item.label}
          </Link>
        ) : (
          <span className="font-semibold text-[var(--text-primary)]">{item.label}</span>
        )}
      </React.Fragment>
    ))}
  </nav>
);
