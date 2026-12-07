"use client";

import { useId, useMemo, useState } from "react";
import type { Locale } from "@/i18n/config";
import { formatPrice } from "@/i18n/format";
import type { Granularity, TrendPoint } from "@/lib/admin/types";

/**
 * Revenue per period as one smooth line over a soft fill (SVG, no library).
 * Hovering or tapping a period moves a guide and shows its revenue and order
 * count; the latest period is shown by default. The same numbers are in a
 * hidden table for screen readers. Time runs left to right in both languages.
 */
export function TrendChart({ points, lang, label, granularity = "day" }: { points: TrendPoint[]; lang: Locale; label: string; granularity?: Granularity }) {
  const id = useId().replace(/:/g, "");
  const W = 720;
  const H = 220;
  const pad = { x: 8, top: 44, bottom: 12 }; // room at the top for the readout
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.revenue)) * 1.1;

  const xy = useMemo(() => {
    const step = (W - pad.x * 2) / Math.max(1, points.length - 1);
    return points.map((p, i) => ({
      x: points.length === 1 ? W / 2 : pad.x + i * step,
      y: H - pad.bottom - ((H - pad.top - pad.bottom) * p.revenue) / max,
    }));
  }, [points, max, pad.x, pad.top, pad.bottom]);

  const line = useMemo(() => {
    if (!xy.length) return "";
    let d = `M ${xy[0].x} ${xy[0].y}`;
    for (let i = 0; i < xy.length - 1; i++) {
      const a = xy[i];
      const b = xy[i + 1];
      const mx = (a.x + b.x) / 2;
      d += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    }
    return d;
  }, [xy]);
  const area = xy.length ? `${line} L ${xy[xy.length - 1].x} ${H - pad.bottom} L ${xy[0].x} ${H - pad.bottom} Z` : "";

  const day = (period: string) =>
    new Intl.DateTimeFormat(
      lang === "ar" ? "ar-EG-u-nu-latn" : "en-EG",
      granularity === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" },
    ).format(new Date(period));

  const at = hover ?? points.length - 1;
  const p = points[at];
  const dot = xy[at];
  const ticks = points.length > 1 ? [...new Set([0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1])] : [0];

  return (
    <figure dir="ltr" aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="sr-only">
        {label}
      </figcaption>
      <div className="relative h-56" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full overflow-visible" aria-hidden preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-blue)" stopOpacity="0.28" />
              <stop offset="65%" stopColor="var(--color-blue)" stopOpacity="0.06" />
              <stop offset="100%" stopColor="var(--color-blue)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const y = pad.top + (H - pad.top - pad.bottom) * (1 - f);
            return <line key={f} x1="0" x2={W} y1={y} y2={y} className="stroke-ink/10" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />;
          })}
          <line x1="0" x2={W} y1={H - pad.bottom} y2={H - pad.bottom} className="stroke-ink/20" vectorEffect="non-scaling-stroke" />
          <path d={area} fill={`url(#${id}-fill)`} />
          <path d={line} fill="none" className="stroke-blue dark:stroke-pale" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {dot && (
            <line x1={dot.x} x2={dot.x} y1={pad.top} y2={H - pad.bottom} className="stroke-blue/50 dark:stroke-pale/50" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {/* The dot sits outside the stretched SVG so it stays round. */}
        {dot && (
          <span
            aria-hidden
            className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel bg-blue shadow-[0_0_0_4px_rgb(27_68_255/0.18)] dark:bg-pale"
            style={{ left: `${(dot.x / W) * 100}%`, top: `${(dot.y / H) * 100}%` }}
          />
        )}
        {p && dot && (
          <div
            aria-hidden
            className={`pointer-events-none absolute top-0 z-10 rounded-md border border-ink/12 bg-canvas px-2 py-1 text-xs whitespace-nowrap shadow-md ${
              dot.x / W < 0.3 ? "" : dot.x / W > 0.7 ? "-translate-x-full" : "-translate-x-1/2"
            }`}
            style={{ left: `${(dot.x / W) * 100}%` }}
          >
            <span className="font-semibold tabular-nums">{formatPrice(p.revenue, lang)}</span>
            <span className="text-muted"> · {day(p.period)} · {p.ordersCount}</span>
          </div>
        )}
        {/* Hover targets: one column per period, wider than the line. */}
        <div className="absolute inset-0 flex">
          {points.map((pt, i) => (
            <span key={pt.period} className="h-full flex-1" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums" aria-hidden>
        {ticks.map((i) => (
          <span key={i} className={i === at ? "font-semibold text-ink" : ""}>
            {day(points[i].period)}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <tbody>
            {points.map((pt) => (
              <tr key={pt.period}>
                <th scope="row">{day(pt.period)}</th>
                <td>{formatPrice(pt.revenue, lang)}</td>
                <td>{pt.ordersCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
