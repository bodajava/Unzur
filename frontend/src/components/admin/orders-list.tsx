"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { formatDateTime, formatPrice, plural } from "@/i18n/format";
import { useAdminOrders, useOrderCounts } from "@/lib/admin/api";
import type { OrderListQuery } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/api/types";
import { OrderStatusBadge, PaymentStatusText } from "./status-badge";
import { Search, X } from "lucide-react";
import { Avatar, EmptyRow, PageTitle, Pager, Skeleton, TableCard } from "./ui";

/** Unpaid online checkouts come last: "All" leaves them out (they never became real orders). */
const STATUSES: OrderStatus[] = ["CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED", "PENDING_PAYMENT"];
const PAYMENT_STATUSES: PaymentStatus[] = ["UNPAID", "PENDING", "PAID", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"];
const METHODS: PaymentMethod[] = ["COD", "PAYMOB_CARD", "PAYMOB_WALLET"];
const PAGE_SIZE = 20;

/** Filters live in the URL so a filtered list can be bookmarked or shared with the team. */
function readQuery(sp: URLSearchParams): OrderListQuery {
  const pick = <T extends string>(key: string, allowed: readonly T[]) => {
    const v = sp.get(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
  };
  const page = Number(sp.get("page"));
  const day = (key: string, end = false) => {
    const v = sp.get(key);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T${end ? "23:59:59" : "00:00:00"}+02:00` : undefined;
  };
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: PAGE_SIZE,
    sort: "-createdAt",
    search: sp.get("q")?.trim() || undefined,
    status: pick("status", STATUSES),
    paymentStatus: pick("payment", PAYMENT_STATUSES),
    paymentMethod: pick("method", METHODS),
    fromDate: day("from"),
    toDate: day("to", true),
    customer: sp.get("customer")?.trim() || undefined,
  };
}

export function OrdersList() {
  const { lang, t, href } = useI18n();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const sp = useSearchParams();
  const query = readQuery(new URLSearchParams(sp?.toString()));
  const orders = useAdminOrders(query);
  const counts = useOrderCounts(STATUSES, query.customer);
  const [pending, start] = useTransition();
  const [search, setSearch] = useState(sp?.get("q") ?? "");
  const uid = useId();
  const to = t.admin.orders;

  const set = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp?.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    const s = next.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const current = sp?.get("q") ?? "";
    if (search.trim() === current) return;
    const timer = setTimeout(() => set({ q: search.trim() || undefined }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [search]);

  const data = orders.data;
  const filtered = !!(query.search || query.status || query.paymentStatus || query.paymentMethod || query.fromDate || query.toDate || query.customer);
  /** The customer page key: their account, or the email on a guest order. */
  const customerKey = (o: { userId: string | null; customerEmail: string }) => o.userId ?? o.customerEmail.toLowerCase();
  const customerName = query.customer && data?.items[0]?.customerName;

  return (
    <div>
      <PageTitle aside={data && <p className="text-sm text-muted">{plural(lang, to.count, data.meta.total)}</p>}>{to.title}</PageTitle>

      {/* Status tabs */}
      <div className="ad-tabs mb-3" role="tablist" aria-label={to.col.status}>
        {[undefined, ...STATUSES].map((s) => (
          <button key={s ?? "all"} type="button" role="tab" aria-selected={query.status === s} onClick={() => set({ status: s })} className="ad-tab">
            {s ? t.orderStatus[s] : to.allStatuses}
            {counts[s ?? "all"] !== undefined && <span className="ad-count">{counts[s ?? "all"]}</span>}
          </button>
        ))}
      </div>

      {!query.status && <p className="mb-4 text-xs text-muted">{to.unpaidHidden}</p>}

      {query.customer && (
        <p className="mb-4 inline-flex items-center gap-3 rounded-lg border border-blue/25 bg-blue/8 px-3 py-1.5 text-sm">
          <span>
            {to.customerFilter}: <b dir="auto">{customerName || query.customer}</b>
          </span>
          <button type="button" onClick={() => set({ customer: undefined })} aria-label={to.clear} className="ad-btn-ghost h-6 px-1.5">
            <X className="size-3.5" aria-hidden />
          </button>
        </p>
      )}

      {orders.isError && <p className="mb-4 text-sm text-[#d1342f]">{errorMessage(orders.error, t)}</p>}

      <TableCard
        title={query.status ? t.orderStatus[query.status] : to.allStatuses}
        count={data?.meta.total}
        toolbar={
          <>
            <div className="relative min-w-[14rem] flex-1">
              <label htmlFor={`${uid}-q`} className="sr-only">
                {to.searchLabel}
              </label>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input id={`${uid}-q`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={to.search} className="ad-input ps-9" />
            </div>
            <select aria-label={to.col.payment} value={query.paymentStatus ?? ""} onChange={(e) => set({ payment: e.target.value || undefined })} className="ad-select">
              <option value="">{to.anyPayment}</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>{t.paymentStatus[s]}</option>
              ))}
            </select>
            <select aria-label={t.order.payment} value={query.paymentMethod ?? ""} onChange={(e) => set({ method: e.target.value || undefined })} className="ad-select">
              <option value="">{to.anyMethod}</option>
              {METHODS.map((m) => (
                <option key={m} value={m}>{t.paymentMethod[m]}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-muted">
              {to.from}
              <input type="date" value={sp?.get("from") ?? ""} onChange={(e) => set({ from: e.target.value || undefined })} className="ad-input w-auto" />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              {to.to}
              <input type="date" value={sp?.get("to") ?? ""} onChange={(e) => set({ to: e.target.value || undefined })} className="ad-input w-auto" />
            </label>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  start(() => router.replace(pathname, { scroll: false }));
                }}
                className="ad-btn-ghost"
              >
                <X className="size-3.5" aria-hidden /> {to.clear}
              </button>
            )}
          </>
        }
        footer={
          data && data.meta.totalPages > 1 ? (
            <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={(n) => set({ page: String(n) })} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
          ) : undefined
        }
      >
        <div className={`transition-opacity ${pending || orders.isFetching ? "opacity-60" : ""}`}>
          {!data ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyRow>{filtered ? to.empty : to.none}</EmptyRow>
          ) : (
            <>
              {/* Wide screens: a table */}
              <table className="ad-table hidden lg:table">
                <thead>
                  <tr>
                    {[to.col.order, to.col.date, to.col.customer, to.col.items, to.col.total, to.col.payment, to.col.status].map((h, i) => (
                      <th key={h} scope="col" className={i === 3 || i === 4 ? "text-end" : undefined}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((o) => (
                    <tr key={o.id} className="cursor-pointer" onClick={() => router.push(href(`/admin/orders/${o.id}`))}>
                      <td>
                        <Link href={href(`/admin/orders/${o.id}`)} dir="ltr" className="font-mono text-xs font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                          {o.orderNumber}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-muted">{formatDateTime(o.createdAt, lang)}</td>
                      <td className="max-w-[16rem]">
                        <div className="flex items-center gap-3">
                          <Avatar name={o.customerName} />
                          <div className="min-w-0">
                            <Link
                              href={href(`/admin/customers/${encodeURIComponent(customerKey(o))}`)}
                              onClick={(e) => e.stopPropagation()}
                              className="block truncate font-medium hover:underline"
                            >
                              {o.customerName}
                            </Link>
                            <span dir="ltr" className="block truncate text-xs text-muted rtl:text-right">
                              {o.customerEmail}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="text-end tabular-nums">{o.itemCount}</td>
                      <td className="text-end font-semibold whitespace-nowrap tabular-nums">{formatPrice(o.totalAmount, lang)}</td>
                      <td>
                        <span className="block text-xs">{t.paymentMethod[o.paymentMethod]}</span>
                        <PaymentStatusText status={o.paymentStatus} />
                      </td>
                      <td>
                        <OrderStatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Phones and tablets: rows */}
              <ul className="divide-y divide-ink/8 lg:hidden dark:divide-white/6">
                {data.items.map((o) => (
                  <li key={o.id}>
                    <Link href={href(`/admin/orders/${o.id}`)} className="block px-5 py-4 transition-colors hover:bg-ink/[0.035]">
                      <div className="flex items-start justify-between gap-3">
                        <span dir="ltr" className="font-mono text-xs font-semibold">
                          {o.orderNumber}
                        </span>
                        <OrderStatusBadge status={o.status} />
                      </div>
                      <p className="mt-2 text-sm font-medium">{o.customerName}</p>
                      <div className="mt-1 flex items-end justify-between gap-3 text-xs text-muted">
                        <span>
                          {formatDateTime(o.createdAt, lang)} · {t.paymentMethod[o.paymentMethod]} · <PaymentStatusText status={o.paymentStatus} />
                        </span>
                        <span className="text-sm font-semibold text-ink tabular-nums">{formatPrice(o.totalAmount, lang)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </TableCard>
    </div>
  );
}
