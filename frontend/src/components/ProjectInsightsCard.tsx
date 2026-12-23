import React from 'react';
import type { ProductInsightsResponse } from '../api/client';

export const ProjectInsightsCard: React.FC<{
  productId: number;
  insights: ProductInsightsResponse | null;
  loading: boolean;
}> = ({ insights, loading }) => {
  if (loading) {
    return (
      <div className="glass-card h-full flex items-center text-sm text-[#4A5F7A]">
        Loading product insights...
      </div>
    );
  }
  if (!insights) return null;

  const summaryItems = Object.entries(insights as unknown as Record<string, unknown>)
    .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
    .slice(0, 6);

  return (
    <div className="glass-card h-full flex flex-col">
      <h3 className="text-sm font-semibold text-[#0F2A4A] mb-3">Product Insights</h3>
      {summaryItems.length === 0 ? (
        <div className="flex-1 flex items-center">
          <p className="text-xs text-[#4A5F7A]">No insights available yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {summaryItems.map(([key, val]) => (
            <div key={key} className="rounded-lg border border-[var(--border)] bg-white/80 p-3">
              <div className="text-xs uppercase tracking-wide text-[#4A5F7A]">
                {key.replace(/_/g, ' ')}
              </div>
              <div className="mt-1 text-base font-semibold text-[#0F2A4A]">{String(val)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
