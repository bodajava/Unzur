"use client";

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatDate, localized, plural } from "@/i18n/format";
import { useVisitors } from "@/lib/admin/api";
import type { ProductVisitors, VisitorCount, VisitorSession, VisitorsSummary } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import { BarList } from "./bar-list";
import { RangePicker, type RangeDays } from "./range";
import { Avatar, PageTitle, Panel, Pill, Skeleton, TableCard } from "./ui";

const RANGES = [7, 30, 90] as const satisfies readonly RangeDays[];

/** Dashboard → Visitors: how many people opened the store, from where, and who. */
export function VisitorsView() {
  const { t } = useI18n();
  const tv = t.admin.visitors;
  const [days, setDays] = useState<RangeDays>(7);
  const q = useVisitors(days);
  const d = q.data;
  const empty = d && d.totals.pageViews === 0;

  return (
    <div>
      <PageTitle aside={<RangePicker value={days} onChange={setDays} options={RANGES} />}>{tv.title}</PageTitle>

      {q.isError && <p className="mb-6 text-sm text-[#d1342f]">{errorMessage(q.error, t)}</p>}

      <Totals data={d} />

      <Panel title={tv.daily} className="mt-6">
        {d ? empty ? <Empty text={tv.empty} /> : <DailyBars points={d.daily} /> : <Skeleton className="h-48" />}
      </Panel>

      <Panel title={tv.productsTitle} className="mt-6">
        <p className="-mt-2 mb-1 text-xs text-muted">{tv.productsNote}</p>
        {d ? d.products.length ? <ProductVisitorsList rows={d.products} /> : <Empty text={tv.empty} /> : <Skeleton className="h-48" />}
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <CountPanel title={tv.sources} rows={d?.sources} label={sourceLabel(tv)} />
        <CountPanel title={tv.pages} rows={d?.pages} label={(k) => pageLabel(k, tv.home)} />
        <Panel title={tv.devices}>
          {d ? (
            d.devices.length ? (
              <div className="space-y-8">
                <Counts rows={d.devices} caption={tv.devices} label={(k) => tv.device[k as keyof typeof tv.device] ?? k} />
                {d.browsers.length > 0 && (
                  <div>
                    <h3 className="mb-4 text-xs font-medium text-muted">{tv.browsers}</h3>
                    <Counts rows={d.browsers} caption={tv.browsers} label={(k) => k} />
                  </div>
                )}
              </div>
            ) : (
              <Empty text={tv.empty} />
            )
          ) : (
            <Skeleton className="h-48" />
          )}
        </Panel>
      </div>

      {d && d.countries.length > 0 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <CountPanel title={tv.countries} rows={d.countries} label={countryName} />
        </div>
      )}

      <Recent data={d} now={q.dataUpdatedAt} />
    </div>
  );
}

function Totals({ data }: { data?: VisitorsSummary }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  const n = (v: number) => v.toLocaleString(lang === "ar" ? "ar-EG" : "en-US");
  if (!data) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    );
  }
  const x = data.totals;
  const perVisit = x.sessions ? (x.pageViews / x.sessions).toFixed(1) : "0";
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <Tile label={tv.live} value={n(x.onlineNow)} note={tv.liveNote} live={x.onlineNow > 0} />
      <Tile label={tv.today} value={n(x.today)} note={tv.todayNote} />
      <Tile label={tv.visitors} value={n(x.visitors)} note={fmt(tv.visitorsNote, { returning: n(x.returning) })} />
      <Tile label={tv.pageViews} value={n(x.pageViews)} note={fmt(tv.pageViewsNote, { sessions: n(x.sessions), perVisit })} />
      <Tile label={tv.signedIn} value={n(x.signedIn)} note={tv.signedInNote} />
    </div>
  );
}

function Tile({ label, value, note, live }: { label: string; value: string; note: string; live?: boolean }) {
  return (
    <section className="min-w-0 rounded-xl border border-ink/10 bg-panel p-4 sm:p-5 dark:border-white/8">
      <p className="flex items-center gap-2 text-xs text-muted">
        {live !== undefined && (
          <span aria-hidden className="relative flex size-2">
            {live && <span className="absolute inline-flex size-full rounded-full bg-[#1f9d55] opacity-60 motion-safe:animate-ping" />}
            <span className={`relative inline-flex size-2 rounded-full ${live ? "bg-[#1f9d55]" : "bg-ink/25"}`} />
          </span>
        )}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-2 text-[clamp(1.5rem,2.4vw,2rem)] font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted" title={note}>
        {note}
      </p>
    </section>
  );
}

/** Visitors per day as columns; hover or focus a day to read its numbers. */
function DailyBars({ points }: { points: VisitorsSummary["daily"] }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  const max = Math.max(1, ...points.map((p) => p.visitors));
  const [active, setActive] = useState(points.length - 1);
  const p = points[Math.min(active, points.length - 1)];
  const day = (iso: string) => formatDate(`${iso}T12:00:00Z`, lang);
  const showLabel = (i: number) => points.length <= 14 || i % Math.ceil(points.length / 10) === 0 || i === points.length - 1;
  return (
    <div>
      {p && (
        <p className="mb-4 text-sm tabular-nums" aria-live="polite">
          {fmt(tv.dayTip, { date: day(p.date), visitors: p.visitors, views: p.pageViews })}
        </p>
      )}
      <div className="flex h-44 items-end gap-[2px]" dir="ltr" role="list">
        {points.map((pt, i) => (
          <button
            key={pt.date}
            type="button"
            role="listitem"
            aria-label={fmt(tv.dayTip, { date: day(pt.date), visitors: pt.visitors, views: pt.pageViews })}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            className="group flex h-full min-w-0 flex-1 flex-col justify-end"
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${i === active ? "bg-blue dark:bg-pale" : "bg-blue/35 group-hover:bg-blue/60 dark:bg-pale/35"}`}
              style={{ height: `${pt.visitors ? Math.max(3, (pt.visitors / max) * 100) : 1}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px] text-[10px] text-muted tabular-nums" dir="ltr" aria-hidden>
        {points.map((pt, i) => (
          <span key={pt.date} className="min-w-0 flex-1 truncate text-center">
            {showLabel(i) ? pt.date.slice(8) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function Counts({ rows, caption, label }: { rows: VisitorCount[]; caption: string; label: (key: string) => string }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  return (
    <BarList
      caption={caption}
      rows={rows.map((r) => ({
        key: r.key,
        label: label(r.key),
        value: r.visitors,
        valueText: String(r.visitors),
        sub: r.views !== r.visitors ? plural(lang, tv.pagesCount, r.views) : undefined,
      }))}
    />
  );
}

function CountPanel({ title, rows, label }: { title: string; rows?: VisitorCount[]; label: (key: string) => string }) {
  const { t } = useI18n();
  return (
    <Panel title={title}>
      {rows ? rows.length ? <Counts rows={rows} caption={title} label={label} /> : <Empty text={t.admin.visitors.empty} /> : <Skeleton className="h-48" />}
    </Panel>
  );
}

function Recent({ data, now }: { data?: VisitorsSummary; now: number }) {
  const { t } = useI18n();
  const tv = t.admin.visitors;
  return (
    <TableCard title={tv.recent} count={data?.recent.length || undefined} className="mt-6">
      <p className="border-b border-ink/10 px-5 py-2.5 text-xs text-muted dark:border-white/8">{tv.recentNote}</p>
      {data ? (
        data.recent.length ? (
          <table className="ad-table min-w-[46rem]">
            <thead>
              <tr>
                <th scope="col">{tv.col.who}</th>
                <th scope="col">{tv.col.source}</th>
                <th scope="col">{tv.col.device}</th>
                <th scope="col">{tv.col.pages}</th>
                <th scope="col" className="text-end">{tv.col.when}</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((s) => (
                <SessionRow key={s.sessionId} s={s} now={now} />
              ))}
            </tbody>
          </table>
        ) : (
          <Empty text={tv.empty} />
        )
      ) : (
        <div className="p-5">
          <Skeleton className="h-64" />
        </div>
      )}
    </TableCard>
  );
}

function SessionRow({ s, now }: { s: VisitorSession; now: number }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  const name = s.customer?.name || s.customer?.email || fmt(tv.guest, { id: `#${s.visitorId.slice(0, 5).toUpperCase()}` });
  const device = [tv.device[s.device as keyof typeof tv.device] ?? s.device, s.browser, s.os].filter(Boolean).join(" · ");
  const path = (p: string) => pageLabel(p, tv.home);
  return (
    <tr>
      <td>
        <div className="flex items-center gap-3">
          <Avatar name={s.customer ? name : "?"} className={s.customer ? "" : "text-muted"} />
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
              {s.customer?.email && s.customer.name && <span className="truncate">{s.customer.email}</span>}
              {s.visitsTotal > 1 ? <Pill tone="accent">{fmt(tv.visitNumber, { count: s.visitsTotal })}</Pill> : <Pill>{tv.firstVisit}</Pill>}
            </p>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap">{sourceLabel(tv)(s.source)}{s.country ? ` · ${countryName(s.country)}` : ""}</td>
      <td className="whitespace-nowrap text-muted">{device}</td>
      <td>
        <p className="tabular-nums">{plural(lang, tv.pagesCount, s.pages)}</p>
        <p className="mt-0.5 max-w-[16rem] truncate text-xs text-muted" dir="ltr" title={`${s.landing} → ${s.lastPath}`}>
          {s.pages > 1 ? `${path(s.landing)} → ${path(s.lastPath)}` : path(s.landing)}
        </p>
      </td>
      <td className="text-end whitespace-nowrap text-muted tabular-nums">
        <Ago iso={s.lastSeen} now={now} />
      </td>
    </tr>
  );
}

/** "5 min ago", counted from when the numbers were fetched (they refresh every minute). */
function Ago({ iso, now }: { iso: string; now: number }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  const text = min < 1 ? tv.now : min < 60 ? fmt(tv.minutesAgo, { count: min }) : min < 24 * 60 ? fmt(tv.hoursAgo, { count: Math.floor(min / 60) }) : formatDate(iso, lang);
  return <time dateTime={iso}>{text}</time>;
}

function Empty({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-muted">{text}</p>;
}

const sourceLabel = (tv: { direct: string }) => (key: string) => (key === "Direct" ? tv.direct : key);

const pageLabel = (path: string, home: string) => {
  if (path === "/") return home;
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (code: string) => {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

/** Products with how many people opened each one; used on the Visitors page and the overview. */
export function ProductVisitorsList({ rows }: { rows: ProductVisitors[] }) {
  const { t, lang } = useI18n();
  const tv = t.admin.visitors;
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <ul className="divide-y divide-ink/10 dark:divide-white/8">
      {rows.map((r) => (
        <li key={r.productId} className="flex items-center gap-3 py-3">
          <span className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-ink/6">
            {r.image && (
              // eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail from the API
              <img src={r.image} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-semibold">{localized(lang, r.name, r.nameAr)}</span>
              <span className="shrink-0 text-lg font-semibold tabular-nums">{r.visitors}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                <div className="h-full rounded-full bg-blue dark:bg-pale" style={{ width: `${r.visitors ? Math.max(3, (r.visitors / max) * 100) : 0}%` }} />
              </div>
              <span className="shrink-0 text-[11px] text-muted tabular-nums">
                {plural(lang, tv.viewsCount, r.visitors)} · {r.views ? plural(lang, tv.opens, r.views) : "—"}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The top of the dashboard overview: visitors now, today, in the period, and per product. */
export function VisitorsGlance({ days }: { days: number }) {
  const { t, href, lang } = useI18n();
  const tv = t.admin.visitors;
  const q = useVisitors(days);
  const d = q.data;
  const n = (v: number) => v.toLocaleString(lang === "ar" ? "ar-EG" : "en-US");
  return (
    <div className="mb-4 grid grid-cols-1 gap-4 sm:mb-5 sm:gap-5 lg:grid-cols-12">
      <Panel
        title={tv.glance}
        className="lg:col-span-5 xl:col-span-4"
        action={
          <Link href={href("/admin/visitors")} className="text-xs font-semibold text-blue hover:underline dark:text-pale">
            {tv.seeAll}
          </Link>
        }
      >
        {d ? (
          <div className="grid grid-cols-2 gap-3">
            <Tile label={tv.live} value={n(d.totals.onlineNow)} note={tv.liveNote} live={d.totals.onlineNow > 0} />
            <Tile label={tv.today} value={n(d.totals.today)} note={tv.todayNote} />
            <Tile label={fmt(tv.periodVisitors, { days })} value={n(d.totals.visitors)} note={fmt(tv.visitorsNote, { returning: n(d.totals.returning) })} />
            <Tile label={tv.pageViews} value={n(d.totals.pageViews)} note={fmt(tv.pageViewsNote, { sessions: n(d.totals.sessions), perVisit: d.totals.sessions ? (d.totals.pageViews / d.totals.sessions).toFixed(1) : "0" })} />
          </div>
        ) : (
          <Skeleton className="h-56" />
        )}
        {q.isError && <p className="mt-3 text-sm text-[#d1342f]">{errorMessage(q.error, t)}</p>}
      </Panel>
      <Panel title={tv.productsTitle} className="lg:col-span-7 xl:col-span-8">
        <p className="-mt-2 mb-1 text-xs text-muted">{tv.productsNote}</p>
        {d ? d.products.length ? <ProductVisitorsList rows={d.products} /> : <Empty text={tv.empty} /> : <Skeleton className="h-56" />}
      </Panel>
    </div>
  );
}
