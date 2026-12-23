import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-subtle)] ${className}`}
  />
);

export const CardGridSkeleton: React.FC<{ count?: number; columns?: string }> = ({
  count = 4,
  columns = 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
}) => (
  <div className={`grid ${columns} gap-4`} role="status" aria-label="Loading">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-card)] p-5 space-y-3"
      >
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-full" />
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-7 w-20" />
        </div>
      </div>
    ))}
  </div>
);
