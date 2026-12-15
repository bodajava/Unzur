"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ChoiceBadge } from "@/components/product/choice-badge";
import { useI18n } from "@/i18n/client";
import { fmt, formatDateTime, formatPrice, localized } from "@/i18n/format";
import { useAdminOrder, useRefundOrder, useSetOrderStatus } from "@/lib/admin/api";
import { ORDER_TRANSITIONS, REFUNDABLE } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import type { OrderStatus } from "@/lib/api/types";
import { useDownloadInvoice } from "@/lib/api/hooks";
import { governorateLabel } from "@/lib/governorates";
import { OrderStatusBadge, PaymentStatusText } from "./status-badge";
import { ArrowLeft, Copy as CopyIcon, FileDown, Mail, Phone } from "lucide-react";
import { Avatar, Panel, Pill, Skeleton } from "./ui";

function Copy({ text }: { text: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="ad-btn-ghost h-7 px-2 text-xs"
    >
      <CopyIcon className="size-3.5" aria-hidden /> {done ? t.admin.order.copied : t.admin.order.copy}
    </button>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-ink/10 pt-3 text-base font-semibold dark:border-white/8" : ""}`}>
      <dt className={strong ? "" : "text-muted"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const { lang, t, href } = useI18n();
  const uid = useId();
  const { data: order, isError, error } = useAdminOrder(id);
  const setStatus = useSetOrderStatus(id);
  const refund = useRefundOrder(id);
  const invoice = useDownloadInvoice();
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [restock, setRestock] = useState(true);
  const [reasonError, setReasonError] = useState(false);
  const to = t.admin.order;

  if (isError) return <p className="text-[#d1342f]">{errorMessage(error, t)}</p>;
  if (!order) return <Skeleton className="h-[30rem]" />;

  const moves = ORDER_TRANSITIONS[order.status];
  const canRefund = REFUNDABLE.includes(order.status);
  const online = order.paymentMethod !== "COD";
  const a = order.shippingAddress;
  const busy = setStatus.isPending || refund.isPending;

  return (
    <div>
      <Link href={href("/admin/orders")} className="ad-btn-ghost -ms-2.5">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden /> {to.back}
      </Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink/10 pb-5">
        <h1 dir="ltr" className="font-mono text-[clamp(1.4rem,2.4vw,1.9rem)] font-semibold tracking-tight">
          {order.orderNumber}
        </h1>
        <OrderStatusBadge status={order.status} />
        <Copy text={order.orderNumber} />
        <p className="w-full text-xs text-muted">{fmt(to.placed, { date: formatDateTime(order.createdAt, lang) })}</p>
      </div>

      <OrderProgress status={order.status} history={order.statusHistory} />

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <Panel title={to.items}>
            <ul className="-mt-1 divide-y divide-ink/8 dark:divide-white/6">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>
                    <span className="font-medium">{localized(lang, item.productName, item.productNameAr)}</span>
                    {item.variantName && <span className="text-muted"> · {localized(lang, item.variantName, item.variantNameAr)}</span>}
                    {item.choice && (
                      <span className="font-semibold text-blue dark:text-pale">
                        {" "}· <ChoiceBadge choice={item.choice} />
                      </span>
                    )}
                    <span className="text-muted"> × {item.quantity}</span>
                    <span className="block text-xs text-muted tabular-nums">{formatPrice(item.priceAtPurchase, lang)}</span>
                  </span>
                  <span className="tabular-nums">{formatPrice(item.priceAtPurchase * item.quantity, lang)}</span>
                </li>
              ))}
            </ul>
            <dl className="-mx-4 -mb-4 mt-2 space-y-2 rounded-b-xl border-t border-ink/10 bg-canvas/40 px-4 py-4 text-sm sm:-mx-5 sm:-mb-5 sm:px-5 dark:border-white/8">
              <Row label={t.order.subtotal} value={formatPrice(order.subtotal, lang)} />
              {order.discountAmount > 0 && (
                <Row label={`${t.order.discount}${order.couponCode ? ` (${order.couponCode})` : ""}`} value={`−${formatPrice(order.discountAmount, lang)}`} />
              )}
              <Row label={t.order.shipping} value={formatPrice(order.shippingCost, lang)} />
              {order.giftCardAmount > 0 && <Row label={t.order.giftCard} value={`−${formatPrice(order.giftCardAmount, lang)}`} />}
              {order.loyaltyDiscount > 0 && <Row label={t.order.loyalty} value={`−${formatPrice(order.loyaltyDiscount, lang)}`} />}
              <Row label={t.order.total} value={formatPrice(order.totalAmount, lang)} strong />
            </dl>
          </Panel>

          <div className="grid gap-6 md:grid-cols-2">
            <Panel title={to.customer}>
              <div className="flex items-center gap-3">
                <Avatar name={order.customerName} />
                <div className="min-w-0">
                  <Link
                    href={href(`/admin/customers/${encodeURIComponent(order.userId ?? order.customerEmail.toLowerCase())}`)}
                    className="block truncate font-medium hover:underline"
                  >
                    {order.customerName}
                  </Link>
                  <Pill tone={order.user ? "accent" : "muted"} dot={false}>
                    {order.user ? to.account : to.guest}
                  </Pill>
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm">
                <a href={`mailto:${order.customerEmail}`} className="flex items-center gap-2 hover:underline">
                  <Mail className="size-3.5 shrink-0 text-muted" aria-hidden />
                  <span dir="ltr" className="truncate">{order.customerEmail}</span>
                </a>
                <a href={`tel:${order.customerPhone}`} className="flex items-center gap-2 hover:underline">
                  <Phone className="size-3.5 shrink-0 text-muted" aria-hidden />
                  <span dir="ltr">{order.customerPhone}</span>
                </a>
              </div>
            </Panel>
            <Panel title={to.address}>
              <p className="text-sm leading-relaxed">
                {[a.street, a.building && `${t.checkout.building} ${a.building}`, a.floor && `${t.checkout.floor} ${a.floor}`, a.apartment && `${t.checkout.apartment} ${a.apartment}`]
                  .filter(Boolean)
                  .join(lang === "ar" ? "، " : ", ")}
                <br />
                {[a.city, a.governorate && governorateLabel(a.governorate, lang)].filter(Boolean).join(lang === "ar" ? "، " : ", ")}
              </p>
              {order.notes && (
                <>
                  <h3 className="mt-4 text-xs font-medium text-muted">{to.notes}</h3>
                  <p className="mt-1 text-sm">{order.notes}</p>
                </>
              )}
            </Panel>
          </div>

          <Panel title={to.payment}>
            <p className="text-sm">
              {t.paymentMethod[order.paymentMethod]} · <PaymentStatusText status={order.paymentStatus} />
            </p>
            {order.payments.length > 0 && (
              <>
                <h3 className="mt-4 text-xs font-medium text-muted">{to.payments}</h3>
                <ul className="mt-2 divide-y divide-ink/8 text-sm dark:divide-white/6">
                  {order.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>
                        {p.provider} · {p.status}
                        {p.paymobTransactionId && <span dir="ltr" className="text-xs text-muted"> · #{p.paymobTransactionId}</span>}
                      </span>
                      <span className="tabular-nums">
                        {formatPrice(p.amountPiasters, lang)}
                        {p.refundedPiasters > 0 && <span className="text-xs text-muted"> (−{formatPrice(p.refundedPiasters, lang)})</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {order.cancelOrRefundReason && (
              <>
                <h3 className="mt-4 text-xs font-medium text-muted">{to.reason}</h3>
                <p className="mt-1 text-sm">{order.cancelOrRefundReason}</p>
              </>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={to.actions}>
            {moves.length === 0 && !canRefund ? (
              <p className="text-sm text-muted">{to.closed}</p>
            ) : (
              <>
                {moves.length > 0 && (
                  <>
                    <label htmlFor={`${uid}-note`} className="text-xs text-muted">{to.note}</label>
                    <input
                      id={`${uid}-note`}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="ad-input mt-1.5"
                    />
                    <div className="mt-3 flex flex-col gap-2">
                      {moves.map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={busy}
                          onClick={() => setStatus.mutate({ status: s, note: note.trim() || undefined }, { onSuccess: () => setNote("") })}
                          className={`w-full ${s === "CANCELLED" ? "ad-btn-danger" : "ad-btn-primary"}`}
                        >
                          {setStatus.isPending && setStatus.variables?.status === s ? to.updating : fmt(to.moveTo, { status: t.orderStatus[s] })}
                        </button>
                      ))}
                    </div>
                    {moves.includes("CANCELLED") && <p className="mt-2 text-xs text-muted">{to.cancelWarn}</p>}
                    {setStatus.isError && <p className="mt-2 text-xs text-[#d1342f]">{errorMessage(setStatus.error, t)}</p>}
                  </>
                )}

                {canRefund && (
                  <details className="-mx-4 mt-5 border-t border-ink/10 px-4 pt-4 sm:-mx-5 sm:px-5 dark:border-white/8">
                    <summary className="cursor-pointer text-sm font-semibold">{to.refund}</summary>
                    <form
                      className="mt-3 space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!reason.trim()) return setReasonError(true);
                        const egp = Number.parseFloat(amount);
                        refund.mutate({
                          reason: reason.trim(),
                          restock,
                          amountPiasters: online && Number.isFinite(egp) && egp > 0 ? Math.round(egp * 100) : undefined,
                        });
                      }}
                    >
                      <label htmlFor={`${uid}-reason`} className="text-xs text-muted">{to.refundReason}</label>
                      <textarea
                        id={`${uid}-reason`}
                        rows={2}
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value);
                          setReasonError(false);
                        }}
                        aria-invalid={reasonError}
                        className="ad-input"
                      />
                      {reasonError && <p className="text-xs text-[#d1342f]">{to.reasonRequired}</p>}
                      {online && (
                        <>
                          <label htmlFor={`${uid}-amount`} className="block text-xs text-muted">{to.refundAmount}</label>
                          <input
                            id={`${uid}-amount`}
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            dir="ltr"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            className="ad-input"
                          />
                        </>
                      )}
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="size-4 accent-[var(--color-blue)]" />
                        {to.restock}
                      </label>
                      <button type="submit" disabled={busy} className="ad-btn-danger w-full">
                        {refund.isPending ? to.refunding : to.refundSubmit}
                      </button>
                      {refund.isError && <p className="text-xs text-[#d1342f]">{errorMessage(refund.error, t)}</p>}
                    </form>
                  </details>
                )}
              </>
            )}
            <button
              type="button"
              disabled={invoice.isPending}
              onClick={() => invoice.mutate({ orderId: order.id, filename: `${order.orderNumber}.pdf` })}
              className="ad-btn mt-5 w-full"
            >
              <FileDown className="size-4" aria-hidden /> {to.invoice}
            </button>
          </Panel>

          <Panel title={to.timeline}>
            <ol className="space-y-4 border-s border-ink/15 ps-5">
              {order.statusHistory.map((ev) => (
                <li key={ev.id} className="relative text-sm">
                  <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-full border-2 border-panel bg-blue dark:bg-pale" />
                  <OrderStatusBadge status={ev.toStatus} />
                  <p className="mt-1 text-xs text-muted">
                    {formatDateTime(ev.createdAt, lang)} ·{" "}
                    {ev.changedBy ? fmt(to.by, { name: `${ev.changedBy.firstName} ${ev.changedBy.lastName}` }) : to.auto}
                  </p>
                  {ev.note && <p className="mt-1">{ev.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const STEPS: OrderStatus[] = ["CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED"];

/**
 * Where the order is, at a glance: four steps from confirmed to delivered,
 * with the time each one happened. Cancelled and refunded orders say so instead.
 */
function OrderProgress({ status, history }: { status: OrderStatus; history: { toStatus: OrderStatus; createdAt: string }[] }) {
  const { lang, t } = useI18n();
  const when = (s: OrderStatus) => history.filter((h) => h.toStatus === s).at(-1)?.createdAt;
  if (status === "CANCELLED" || status === "REFUNDED") {
    const at = when(status);
    return (
      <p className="mb-6 rounded-xl border border-[#d1342f]/25 bg-[#d1342f]/8 px-5 py-4 text-sm font-semibold text-[#b02a26] dark:text-[#ff8f8a]">
        {t.orderStatus[status]}
        {at && <span className="ms-2 font-normal opacity-80">· {formatDateTime(at, lang)}</span>}
      </p>
    );
  }
  const reached = status === "PENDING_PAYMENT" ? -1 : STEPS.indexOf(status);
  return (
    <ol className="mb-6 grid grid-cols-4 gap-3 rounded-xl border border-ink/10 bg-panel p-4 sm:p-5 dark:border-white/8" aria-label={t.admin.order.progress}>
      {STEPS.map((s, i) => {
        const done = i <= reached;
        const at = when(s);
        return (
          <li key={s} aria-current={i === reached ? "step" : undefined}>
            <div className={`h-1.5 rounded-full ${done ? "bg-blue dark:bg-pale" : "bg-ink/10"}`} />
            <p className={`mt-2 text-xs font-semibold sm:text-sm ${done ? "" : "text-muted"}`}>{t.orderStatus[s]}</p>
            <p className="text-xs text-muted tabular-nums">{done && at ? formatDateTime(at, lang) : "\u00a0"}</p>
          </li>
        );
      })}
    </ol>
  );
}
