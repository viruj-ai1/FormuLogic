import { useEffect, useRef } from 'react';

interface PlotlyChartProps {
  data: unknown[];
  layout?: Record<string, unknown>;
  className?: string;
}

export function PlotlyChart({ data, layout, className }: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const el = containerRef.current;
    if (!el) return;

    import('plotly.js-dist-min').then((mod) => {
      if (!active || !containerRef.current) return;
      const Plotly = mod.default;
      Plotly.newPlot(
        containerRef.current,
        data,
        { margin: { t: 36, r: 16, b: 40, l: 48 }, height: 300, ...layout },
        { responsive: true, displayModeBar: false }
      );
    });

    return () => {
      active = false;
      if (el) {
        import('plotly.js-dist-min').then((mod) => mod.default.purge(el)).catch(() => {});
      }
    };
  }, [data, layout]);

  return <div ref={containerRef} className={className ?? 'w-full'} />;
}
