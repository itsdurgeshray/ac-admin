'use client';

import { useEffect, useId, useRef, useState } from 'react';

export type ChartSeries = { key: string; label: string; values: number[]; color: string };

/** Design system area chart (styles: .ds-chart in ds.css). Modelled on the shadcn area chart:
 *  horizontal hairline grid, no axis lines, small muted ticks, soft gradient fills,
 *  a cursor line and a compact tooltip. Text stays 12px at any width because the
 *  chart draws at its real pixel size instead of scaling a fixed viewBox. */
export function AreaChart({
  series,
  labels,
  format,
  formatAxis = format,
  height = 260,
  ariaLabel,
}: {
  /** First series sits in front; later ones (for example the previous period) sit behind it */
  series: ChartSeries[];
  labels: string[];
  format: (v: number) => string;
  formatAxis?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const id = useId().replace(/:/g, '');
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = labels.length;
  const pad = { l: 44, r: 8, t: 8, b: 28 };
  const W = Math.max(width, 1);
  const H = height;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, n - 1);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  /* As many x labels as fit with room to breathe */
  const fit = Math.max(2, Math.floor((W - pad.l - pad.r) / 72));
  const step = Math.max(1, Math.ceil(n / fit));
  const shown = labels.map((_, i) => i).filter((i) => i % step === 0);

  return (
    <div ref={wrap} className="ds-chart" style={{ height }}>
      {width > 0 && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={ariaLabel}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - pad.l) / (W - pad.l - pad.r)) * (n - 1));
            setHover(Math.max(0, Math.min(n - 1, i)));
          }}
        >
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="ds-chart-grid" />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="ds-chart-tick">
                {formatAxis(t)}
              </text>
            </g>
          ))}
          {shown.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 8}
              textAnchor={i === 0 ? 'start' : 'middle'}
              className="ds-chart-tick"
            >
              {labels[i]}
            </text>
          ))}
          {[...series].reverse().map((s) => {
            const line = smooth(s.values.map((v, i) => [x(i), y(v)]));
            return (
              <g key={s.key}>
                <path
                  d={`${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`}
                  fill={`url(#${id}-${s.key})`}
                />
                <path d={line} fill="none" stroke={s.color} strokeWidth={2} strokeLinecap="round" />
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} className="ds-chart-cursor" />
              {series.map((s) => (
                <circle
                  key={s.key}
                  cx={x(hover)}
                  cy={y(s.values[hover])}
                  r={4}
                  fill={s.color}
                  stroke="#fff"
                  strokeWidth={2}
                />
              ))}
            </g>
          )}
        </svg>
      )}
      {hover !== null && width > 0 && (
        <div
          className="ds-chart-tip"
          style={{
            left: x(hover),
            transform: x(hover) > W * 0.65 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
          }}
        >
          <p className="ds-chart-tip-label">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.key} className="ds-chart-tip-row">
              <i style={{ background: s.color }} />
              <span>{s.label}</span>
              <b>{format(s.values[hover])}</b>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="ds-chart-legend">
      {items.map((i) => (
        <span key={i.label}>
          <i style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/* Monotone curve: smooth like shadcn's "natural" type but never overshoots the data */
function smooth(pts: number[][]) {
  if (pts.length < 2) return `M${pts[0]?.[0] ?? 0},${pts[0]?.[1] ?? 0}`;
  const n = pts.length;
  const dx = (i: number) => pts[i + 1][0] - pts[i][0];
  const sl = (i: number) => (pts[i + 1][1] - pts[i][1]) / dx(i);
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(sl(0));
    else if (i === n - 1) m.push(sl(n - 2));
    else {
      const a = sl(i - 1);
      const b = sl(i);
      m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx(i) / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + m[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - m[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}
