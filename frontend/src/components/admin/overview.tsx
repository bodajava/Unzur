"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { fmt, formatPrice, localized } from "@/i18n/format";
import { useInsights, useLowStock, useOrderCounts, useOverview, useSalesTrend, useTopProducts } from "@/lib/admin/api";
import type { OrderStatus } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/errors";
import { PushToggle } from "@/components/notifications/push-toggle";
import { OrderQueue } from "./order-queue";
import { granularityFor, RangePicker, rangeOf, type RangeDays } from "./range";
import { TrendChart } from "./trend-chart";
import { VisitorsGlance } from "./visitors";
import { PageTitle, Panel, Skeleton } from "./ui";

const RANGES = [7, 30, 90] as const satisfies readonly RangeDays[];

function Delta({ value }: { value: number | null }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span className={`text-xs font-semibold tabular-nums ${up ? "text-[#16773f] dark:text-[#7ee2a8]" : "text-[#b02a26] dark:text-[#ff8f8a]"}`}>
      {up ? "▲" : "▼"} {Math.abs(value).toFixed(1)}%
    </span>
  );
}

/** One figure in the performance row: a dot, the label, the number, the change. */
function Metric({ label, value, sub, delta, dot }: { label: string; value: string; sub?: string; delta?: number | null; dot: string }) {
  return (
    <div className="min-w-0 py-3 sm:px-5 sm:first:ps-0">
      <p className="flex items-center gap-2 text-xs text-muted">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot}`} />
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1.5 truncate text-[clamp(1.25rem,1.9vw,1.6rem)] font-semibold tracking-tight tabular-nums">{value}</p>
      <div className="mt-0.5 flex min-h-4 flex-wrap items-center gap-x-2 text-[11px] text-muted">
        {delta !== undefined && <Delta value={delta} />}
        {sub && <span className="truncate">{sub}</span>}
      </div>
    </div>
  );
}

/** The live order pipeline, one tinted row per step (like the status badges). */
const PIPELINE = [
  { status: "PENDING_PAYMENT", row: "border-[#f5b301]/35 bg-[#f5b301]/8", dot: "bg-[#f5b301]", num: "text-[#a87900] dark:text-[#ffd45c]" },
  { status: "CONFIRMED", row: "border-blue/30 bg-blue/8 dark:bg-blue/20", dot: "bg-blue dark:bg-pale", num: "text-blue dark:text-pale" },
  { status: "PREPARING", row: "border-[#7b5cff]/30 bg-[#7b5cff]/8", dot: "bg-[#7b5cff]", num: "text-[#5a3fe0] dark:text-[#b9a8ff]" },
  { status: "SHIPPED", row: "border-[#0ea5b7]/30 bg-[#0ea5b7]/8", dot: "bg-[#0ea5b7]", num: "text-[#08788a] dark:text-[#6fe3f0]" },
  { status: "DELIVERED", row: "border-[#1f9d55]/30 bg-[#1f9d55]/8", dot: "bg-[#1f9d55]", num: "text-[#16773f] dark:text-[#7ee2a8]" },
] as const satisfies readonly { status: OrderStatus; row: string; dot: string; num: string }[];
const PIPELINE_STATUSES = PIPELINE.map((p) => p.status);

function StatusCard() {
  const { t, href } = useI18n();
  const tt = t.admin.overview;
  const counts = useOrderCounts(PIPELINE_STATUSES);
  return (
    <Panel
      title={tt.byStatus}
      className="flex flex-col lg:col-span-5 xl:col-span-4"
      action={
        <Link href={href("/admin/orders")} className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-ink">
          {tt.allOrders} <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
        </Link>
      }
    >
      <ul className="flex-1 space-y-2">
        {PIPELINE.map((p) => (
          <li key={p.status}>
            <Link
              href={`${href("/admin/orders")}?status=${p.status}`}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-transform hover:-translate-y-px ${p.row}`}
            >
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                <span aria-hidden className={`size-2 shrink-0 rounded-full ${p.dot}`} />
                <span className="truncate">{t.orderStatus[p.status]}</span>
              </span>
              <span className={`text-lg font-semibold tabular-nums ${p.num}`}>{counts[p.status] ?? "…"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="-mx-4 mt-4 border-t border-ink/10 px-4 pt-3 text-xs text-muted sm:-mx-5 sm:px-5 dark:border-white/8">
        {counts.all === undefined ? "…" : fmt(tt.totalOrders, { count: counts.all })}
      </p>
    </Panel>
  );
}

type TopRow = NonNullable<ReturnType<typeof useTopProducts>["data"]>[number];

/** Best sellers as a table: rank, piece, units, share of the period's sales, revenue. */
function TopTable({ rows }: { rows: TopRow[] }) {
  const { lang, t } = useI18n();
  const tt = t.admin.overview;
  const total = rows.reduce((sum, r) => sum + r.revenue, 0) || 1;
  return (
    <div className="-mx-4 overflow-x-auto sm:-mx-5">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink/10 text-xs text-muted dark:border-white/8">
            <th scope="col" className="w-10 px-4 py-2.5 text-start font-normal sm:ps-5">#</th>
            <th scope="col" className="px-3 py-2.5 text-start font-normal">{tt.piece}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-normal">{tt.unitsCol}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-normal">{tt.share}</th>
            <th scope="col" className="px-4 py-2.5 text-end font-normal sm:pe-5">{tt.revenueCol}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/8 dark:divide-white/6">
          {rows.map((r, i) => {
            const share = (r.revenue / total) * 100;
            return (
              <tr key={r.productId} className="transition-colors hover:bg-ink/4">
                <td className="px-4 py-3 text-muted tabular-nums sm:ps-5">{i + 1}</td>
                <td className="max-w-[16rem] truncate px-3 py-3 font-semibold">{localized(lang, r.name, r.nameAr)}</td>
                <td className="px-3 py-3 tabular-nums">{r.unitsSold}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-ink/10 sm:w-28">
                      <div className="h-full rounded-full bg-blue dark:bg-pale" style={{ width: `${Math.max(2, share)}%` }} />
                    </div>
                    <span className="text-xs text-muted tabular-nums">{share.toFixed(0)}%</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-end font-semibold tabular-nums sm:pe-5">{formatPrice(r.revenue, lang)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function OverviewView() {
  const { lang, t } = useI18n();
  const [days, setDays] = useState<RangeDays>(30);
  const range = useMemo(() => rangeOf(days), [days]);
  const granularity = granularityFor(days);
  const overview = useOverview(range);
  const trend = useSalesTrend(range, granularity);
  const top = useTopProducts(range);
  const insights = useInsights();
  const lowStock = useLowStock();
  const o = overview.data;
  const tt = t.admin.overview;

  return (
    <div>
      <PageTitle
        aside={<RangePicker value={days} onChange={setDays} options={RANGES} />}
      >
        {tt.title}
      </PageTitle>

      {overview.isError && <p className="mb-6 text-sm text-[#d1342f]">{errorMessage(overview.error, t)}</p>}

      {/* Who is visiting the store, and which products they open. */}
      <VisitorsGlance days={days} />

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12 sm:gap-5">
        {/* Performance: the period's figures over the sales line. */}
        <Panel title={tt.trend} className="lg:col-span-7 xl:col-span-8">
          <div className="-mx-4 -mt-4 mb-4 grid grid-cols-2 gap-x-4 border-b sm:gap-x-0 border-ink/10 px-4 sm:-mx-5 sm:grid-cols-3 sm:px-5 xl:grid-cols-5 dark:border-white/8 [&>*]:border-ink/10 sm:[&>*:not(:first-child)]:border-s dark:[&>*]:border-white/8">
            {o ? (
              <>
                <Metric dot="bg-blue dark:bg-pale" label={tt.revenue} value={formatPrice(o.totalRevenue, lang)} delta={o.deltas.revenue} sub={fmt(tt.vsPrev, { days })} />
                <Metric dot="bg-[#7b5cff]" label={tt.orders} value={String(o.totalOrders)} delta={o.deltas.orders} />
                <Metric dot="bg-[#0ea5b7]" label={tt.aov} value={formatPrice(o.averageOrderValue, lang)} delta={o.deltas.averageOrderValue} />
                <Metric
                  dot="bg-[#1f9d55]"
                  label={tt.customers}
                  value={String(o.totalCustomers)}
                  delta={o.deltas.customers}
                  sub={fmt(tt.newReturning, { new: o.newCustomers, returning: o.returningCustomers })}
                />
                <Metric dot="bg-[#f5b301]" label={tt.conversion} value={`${(o.conversionRate * 100).toFixed(1)}%` /* API sends a 0–1 ratio */} sub={fmt(tt.visitors, { count: o.visitors })} />
              </>
            ) : (
              Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="my-3 h-16" />)
            )}
          </div>
          {trend.data ? (
            trend.data.some((p) => p.revenue > 0) ? (
              <TrendChart points={trend.data} lang={lang} label={tt.trend} granularity={granularity} />
            ) : (
              <p className="py-16 text-center text-sm text-muted">{tt.trendEmpty}</p>
            )
          ) : (
            <Skeleton className="h-56" />
          )}
        </Panel>

        <StatusCard />
      </div>

      {/* Orders waiting on the team: the first thing to act on. */}
      <div className="mt-4 sm:mt-5">
        <OrderQueue />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 sm:gap-5">
        <Panel title={tt.topProducts} className="lg:col-span-7 xl:col-span-8">
          {top.data ? (
            top.data.some((p) => p.unitsSold > 0) ? (
              <TopTable rows={top.data.filter((p) => p.unitsSold > 0)} />
            ) : (
              <p className="text-sm text-muted">{tt.topEmpty}</p>
            )
          ) : (
            <Skeleton className="h-40" />
          )}
        </Panel>

        <div className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4 sm:gap-5">
          <Panel title={tt.lowStock}>
            {lowStock.data ? (
              lowStock.data.length ? (
                <ul className="divide-y divide-ink/10">
                  {lowStock.data.map((item) => (
                    <li key={`${item.productId}-${item.variantId}`} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="min-w-0">
                        <span lang="en" className="block truncate font-semibold">
                          {localized(lang, item.name, item.nameAr)}
                          {item.variantName && <span className="font-normal text-muted"> · {localized(lang, item.variantName, item.variantNameAr)}</span>}
                        </span>
                        <span lang="en" className="text-xs text-muted">
                          {item.sku}
                        </span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${item.stock <= 0 ? "text-[#b02a26] dark:text-[#ff8f8a]" : "text-[#a87900] dark:text-[#ffd45c]"}`}>
                        {item.stock <= 0 ? tt.soldOut : fmt(tt.left, { count: item.stock })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">{tt.lowStockEmpty}</p>
              )
            ) : (
              <Skeleton className="h-40" />
            )}
          </Panel>
          <Panel title={tt.insights}>
            {insights.data?.length ? (
              <ul className="space-y-4">
                {insights.data.slice(0, 5).map((i, n) => (
                  <li key={n}>
                    <span
                      className={`eyebrow rounded-full px-2 py-1 text-xs ${
                        i.severity === "HIGH" ? "bg-[#d1342f]/12 text-[#b02a26]" : i.severity === "MEDIUM" ? "bg-[#f5b301]/15 text-[#a87900]" : "bg-ink/8 text-muted"
                      }`}
                    >
                      {tt.severity[i.severity]}
                    </span>
                    <p lang="en" dir="ltr" className="mt-2 text-sm font-semibold rtl:text-right">
                      {i.title}
                    </p>
                    <p lang="en" dir="ltr" className="text-xs text-muted rtl:text-right">
                      {i.description}
                    </p>
                  </li>
                ))}
              </ul>
            ) : insights.data ? (
              <p className="text-sm text-muted">{tt.insightsEmpty}</p>
            ) : (
              <Skeleton className="h-40" />
            )}
          </Panel>
        </div>
      </div>

      {/* Alerts on this device for new orders, messages and low stock. */}
      <PushToggle audience="staff" className="mt-5 rounded-xl border border-ink/10 px-5 py-4" />
    </div>
  );
}
