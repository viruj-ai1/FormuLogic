import { useEffect, useRef } from 'react';

interface PlotlyChartProps {
  data: unknown[];
  layout?: Record<string, unknown>;
  className?: string;
  onPointClick?: (point: {
    curveNumber: number;
    pointIndex: number;
    customdata?: unknown;
  }) => void;
}

export function PlotlyChart({ data, layout, className, onPointClick }: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onPointClickRef = useRef(onPointClick);
  onPointClickRef.current = onPointClick;

  useEffect(() => {
    let active = true;
    const el = containerRef.current;
    if (!el) return;

    import('plotly.js-dist-min').then((mod) => {
      if (!active || !containerRef.current) return;
      const Plotly = mod.default;
      const target = containerRef.current as any;
      Plotly.newPlot(
        target,
        data,
        { margin: { t: 36, r: 16, b: 40, l: 48 }, height: 300, ...layout },
        { responsive: true, displayModeBar: false, scrollZoom: false, doubleClick: false }
      ).then(() => {
        if (!active || !target || typeof target.on !== 'function') return;
        target.on('plotly_click', (evt: any) => {
          const pt = evt?.points?.[0];
          if (!pt || !onPointClickRef.current) return;
          onPointClickRef.current({
            curveNumber: Number(pt.curveNumber ?? 0),
            pointIndex: Number(pt.pointIndex ?? 0),
            customdata: pt.customdata,
          });
        });
      });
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
