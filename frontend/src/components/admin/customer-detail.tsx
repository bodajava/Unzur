"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useI18n } from "@/i18n/client";
import { formatDate, formatDateTime, formatPrice } from "@/i18n/format";
import { useAdminOrders, useCustomer } from "@/lib/admin/api";
import { errorMessage } from "@/lib/api/errors";
import { OrderStatusBadge, PaymentStatusText } from "./status-badge";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { Avatar, EmptyRow, Pager, Panel, Pill, Skeleton, TableCard } from "./ui";

/**
 * One customer at a glance (like Shopify's customer page): who they are, what
 * they spent, how to reach them, and every order with its status.
 */
export function CustomerDetail({ identifier }: { identifier: string }) {
  const { lang, t, href } = useI18n();
  const tc = t.admin.customer;
  const customer = useCustomer(identifier);
  const [page, setPage] = useState(1);
  const orders = useAdminOrders({ customer: identifier, page, limit: 10, sort: "-createdAt" });
  const c = customer.data;

  if (customer.isError) {
    return (
      <div className="py-20 text-center">
        <p className="text-muted">{customer.error && "status" in customer.error && customer.error.status === 404 ? tc.notFound : errorMessage(customer.error, t)}</p>
        <Link href={href("/admin/customers")} className="nav-link mt-6 inline-block text-sm">
          {t.common.arrow} {tc.back}
        </Link>
      </div>
    );
  }

  const phone = c?.phone?.replace(/[^\d+]/g, "");
  const whatsapp = phone ? `https://wa.me/${phone.replace(/^\+/, "").replace(/^0/, "20")}` : null;

  return (
    <div>
      <Link href={href("/admin/customers")} className="ad-btn-ghost -ms-2.5">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden /> {tc.back}
      </Link>

      {!c ? (
        <Skeleton className="mt-4 h-40" />
      ) : (
        <>
          <div className="mt-3 mb-6 flex flex-wrap items-center gap-4 border-b border-ink/10 pb-5">
            <Avatar name={c.name || c.email} className="size-12 text-sm" />
            <div className="min-w-0">
              <h1 lang="en" dir="auto" className="truncate text-[clamp(1.5rem,2.4vw,2rem)] font-semibold tracking-tight">
                {c.name || c.email}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <Pill tone={c.isRegistered ? "accent" : "muted"} dot={false}>
                  {c.isRegistered ? t.admin.customers.registered : t.admin.customers.guest}
                </Pill>
                {tc.since} {formatDate(c.firstSeenAt, lang)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-ink/10 bg-ink/10 lg:grid-cols-4 dark:border-white/8 dark:bg-white/8">
            {[
              // Every order (any status), like the list below; spend counts completed sales only.
              [tc.orders, String(orders.data?.meta.total ?? c.ordersCount), "bg-blue"],
              [tc.spent, formatPrice(c.totalSpent, lang), "bg-[#1f9d55]"],
              [tc.aov, formatPrice(c.ordersCount ? Math.round(c.totalSpent / c.ordersCount) : 0, lang), "bg-[#7b5cff]"],
              [tc.last, c.lastOrderAt ? formatDate(c.lastOrderAt, lang) : "—", "bg-[#f5b301]"],
            ].map(([label, value, dot]) => (
              <div key={label} className="bg-panel p-5">
                <p className="flex items-center gap-2 text-xs text-muted">
                  <span aria-hidden className={`size-2 rounded-full ${dot}`} />
                  {label}
                </p>
                <p className="mt-2 text-[clamp(1.2rem,2vw,1.6rem)] font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <TableCard
          title={tc.ordersTitle}
          count={orders.data?.meta.total}
          actions={
            <Link href={`${href("/admin/orders")}?customer=${encodeURIComponent(identifier)}`} className="ad-btn ad-btn-sm">
              {tc.allOrders}
            </Link>
          }
          footer={
            orders.data && orders.data.meta.totalPages > 1 ? (
              <Pager page={orders.data.meta.page} pages={orders.data.meta.totalPages} onPage={setPage} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
            ) : undefined
          }
        >
          {!orders.data ? (
            <div className="p-5">
              <Skeleton className="h-48" />
            </div>
          ) : orders.data.items.length === 0 ? (
            <EmptyRow>{tc.noOrders}</EmptyRow>
          ) : (
            <table className="ad-table min-w-[36rem]">
              <thead>
                <tr>
                  <th scope="col">{t.admin.orders.col.order}</th>
                  <th scope="col">{t.admin.orders.col.date}</th>
                  <th scope="col">{t.admin.orders.col.status}</th>
                  <th scope="col" className="text-end">
                    {t.admin.orders.col.total}
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.data.items.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link href={href(`/admin/orders/${o.id}`)} dir="ltr" className="block font-mono text-sm font-semibold hover:underline rtl:text-right">
                        {o.orderNumber}
                      </Link>
                      <span className="block text-xs text-muted">
                        {t.paymentMethod[o.paymentMethod]} · <PaymentStatusText status={o.paymentStatus} />
                      </span>
                    </td>
                    <td className="text-xs whitespace-nowrap text-muted tabular-nums">{formatDateTime(o.createdAt, lang)}</td>
                    <td>
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td className="text-end font-semibold tabular-nums">{formatPrice(o.totalAmount, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>

        <div className="space-y-6">
          <Panel title={tc.contact}>
            {!c ? (
              <Skeleton className="h-24" />
            ) : (
              <div className="space-y-3 text-sm">
                <p dir="ltr" className="break-all rtl:text-right">
                  {c.email}
                </p>
                {c.phone && (
                  <p dir="ltr" className="rtl:text-right">
                    {c.phone}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href={`mailto:${c.email}`} className="ad-btn ad-btn-sm">
                    <Mail className="size-3.5" aria-hidden /> {tc.email}
                  </a>
                  {phone && (
                    <a href={`tel:${phone}`} className="ad-btn ad-btn-sm">
                      <Phone className="size-3.5" aria-hidden /> {tc.call}
                    </a>
                  )}
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="ad-btn ad-btn-sm">
                      <MessageCircle className="size-3.5" aria-hidden /> {tc.whatsapp}
                    </a>
                  )}
                </div>
                {c.isRegistered ? (
                  <p className="pt-2 text-xs text-muted">
                    {tc.points}: <span className="font-semibold text-ink tabular-nums">{c.loyaltyPoints}</span>
                  </p>
                ) : (
                  <p className="pt-2 text-xs text-muted">{tc.guestNote}</p>
                )}
              </div>
            )}
          </Panel>

          {c?.isRegistered && (
            <Panel title={tc.addresses}>
              {c.addresses.length === 0 ? (
                <p className="text-sm text-muted">{tc.noAddresses}</p>
              ) : (
                <ul className="space-y-4 text-sm">
                  {c.addresses.map((a) => (
                    <li key={a.id}>
                      <p className="font-semibold">
                        {a.label}
                        {a.isDefault && <span className="ms-2 align-middle"><Pill tone="accent">{tc.default}</Pill></span>}
                      </p>
                      <p className="text-muted">
                        {[a.street, a.building && `#${a.building}`, a.floor, a.apartment].filter(Boolean).join(", ")}
                        <br />
                        {a.city}, {a.governorate}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

/** Unwraps the route params on the client (the page renders inside <Suspense>). */
export function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CustomerDetail identifier={decodeURIComponent(id)} />;
}
