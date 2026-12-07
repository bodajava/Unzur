"use client";

import { Fragment, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatDate, formatPrice } from "@/i18n/format";
import { marketingApi, useCoupons, useMarketingChange } from "@/lib/admin/api";
import type { Coupon, CouponInput, CouponStatus, CouponTarget } from "@/lib/admin/types";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { MONEY, toEgp, toPiasters } from "./money";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { EmptyRow, Meter, Pager, Pill, Skeleton, TableCard, type Tone } from "./ui";

const STATUS_TONE: Record<CouponStatus, Tone> = {
  ACTIVE: "success",
  SCHEDULED: "accent",
  EXPIRED: "muted",
  INACTIVE: "muted",
  EXHAUSTED: "warning",
};

/** YYYY-MM-DD of a moment, in Cairo (the store's calendar). */
const cairoDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
const day = (iso?: string) => (iso ? cairoDay(new Date(iso)) : "");
const today = () => cairoDay(new Date());
const plusDays = (n: number) => cairoDay(new Date(Date.now() + n * 86_400_000));
/** Dates are whole days in Cairo: a coupon starts at 00:00 and ends at 23:59. */
const startOf = (d: string) => `${d}T00:00:00+02:00`;
const endOf = (d: string) => `${d}T23:59:59+02:00`;

interface Draft {
  code: string;
  description: string;
  discountType: Coupon["discountType"];
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
  perUser: string;
  starts: string;
  expires: string;
  isActive: boolean;
}

const fromCoupon = (c?: Coupon): Draft => ({
  code: c?.code ?? "",
  description: c?.description ?? "",
  discountType: c?.discountType ?? "PERCENTAGE",
  value: c ? (c.discountType === "PERCENTAGE" ? String(c.discountValue) : toEgp(c.discountValue)) : "",
  minOrder: c && c.minOrderAmount > 0 ? toEgp(c.minOrderAmount) : "",
  maxDiscount: toEgp(c?.maxDiscountAmount),
  usageLimit: c?.usageLimit ? String(c.usageLimit) : "",
  perUser: String(c?.perUserLimit ?? 1),
  starts: day(c?.startsAt) || today(),
  expires: day(c?.expiresAt) || plusDays(30),
  isActive: c?.isActive ?? true,
});

const field = "ad-input mt-1.5";

function CouponEditor({ coupon, onDone }: { coupon?: Coupon; onDone: () => void }) {
  const { t } = useI18n();
  const tm = t.admin.marketing;
  const [d, setD] = useState<Draft>(() => fromCoupon(coupon));
  const [bad, setBad] = useState<string[]>([]);
  const save = useMarketingChange("coupons", (input: CouponInput) =>
    coupon ? marketingApi.updateCoupon(coupon.id, input) : marketingApi.createCoupon(input),
  );
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setD({ ...d, [k]: e.target instanceof HTMLInputElement && e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const pct = d.discountType === "PERCENTAGE";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const wrong: string[] = [];
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(d.code.trim())) wrong.push("code");
    if (pct ? !/^\d{1,3}$/.test(d.value) || +d.value < 1 || +d.value > 100 : !MONEY.test(d.value) || toPiasters(d.value) < 1) wrong.push("value");
    if (d.minOrder && !MONEY.test(d.minOrder)) wrong.push("minOrder");
    if (d.maxDiscount && !MONEY.test(d.maxDiscount)) wrong.push("maxDiscount");
    if (d.usageLimit && !/^\d+$/.test(d.usageLimit)) wrong.push("usageLimit");
    if (!/^\d+$/.test(d.perUser)) wrong.push("perUser");
    if (!d.starts || !d.expires || d.expires < d.starts) wrong.push("expires");
    setBad(wrong);
    if (wrong.length) return;
    const nullable = (v: string, toNum: (s: string) => number) => (v ? toNum(v) : coupon ? null : undefined);
    save.mutate(
      {
        code: d.code.trim().toUpperCase(),
        description: d.description.trim() || (coupon ? null : undefined),
        discountType: d.discountType,
        discountValue: pct ? Number(d.value) : toPiasters(d.value),
        minOrderAmount: d.minOrder ? toPiasters(d.minOrder) : coupon ? 0 : undefined,
        maxDiscountAmount: pct ? nullable(d.maxDiscount, toPiasters) : coupon ? null : undefined,
        usageLimit: nullable(d.usageLimit, Number),
        perUserLimit: Number(d.perUser),
        startsAt: startOf(d.starts),
        expiresAt: endOf(d.expires),
        isActive: d.isActive,
      },
      { onSuccess: onDone },
    );
  };

  const serverErrors = save.error instanceof ApiError && Array.isArray(save.error.errors) ? (save.error.errors as string[]) : [];
  const inv = (k: string) => bad.includes(k) || undefined;
  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-ink/10 bg-canvas/40 p-4 dark:border-white/8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-muted sm:col-span-2">
          {tm.code}
          <input value={d.code} onChange={set("code")} dir="ltr" aria-invalid={inv("code")} className={`${field} uppercase rtl:text-right`} />
          <span className="mt-1 block text-xs font-normal text-muted">{tm.codeHint}</span>
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.type}
          <select value={d.discountType} onChange={set("discountType")} className={field}>
            <option value="PERCENTAGE" className="bg-canvas">{tm.percentage}</option>
            <option value="FIXED_AMOUNT" className="bg-canvas">{tm.fixed}</option>
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          {pct ? tm.valuePct : tm.valueEgp}
          <input value={d.value} onChange={set("value")} inputMode="decimal" dir="ltr" aria-invalid={inv("value")} className={`${field} rtl:text-right`} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.minOrder}
          <input value={d.minOrder} onChange={set("minOrder")} inputMode="decimal" dir="ltr" aria-invalid={inv("minOrder")} className={`${field} rtl:text-right`} />
        </label>
        {pct && (
          <label className="text-xs font-medium text-muted">
            {tm.maxDiscount}
            <input value={d.maxDiscount} onChange={set("maxDiscount")} placeholder={tm.unlimited} inputMode="decimal" dir="ltr" aria-invalid={inv("maxDiscount")} className={`${field} rtl:text-right`} />
          </label>
        )}
        <label className="text-xs font-medium text-muted">
          {tm.usageLimit}
          <input value={d.usageLimit} onChange={set("usageLimit")} placeholder={tm.unlimited} inputMode="numeric" dir="ltr" aria-invalid={inv("usageLimit")} className={`${field} rtl:text-right`} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.perUser}
          <input value={d.perUser} onChange={set("perUser")} inputMode="numeric" dir="ltr" aria-invalid={inv("perUser")} className={`${field} rtl:text-right`} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.starts}
          <input type="date" value={d.starts} onChange={set("starts")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.expires}
          <input type="date" value={d.expires} min={d.starts} onChange={set("expires")} aria-invalid={inv("expires")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted sm:col-span-2">
          {tm.description}
          <input value={d.description} onChange={set("description")} className={field} />
        </label>
        <label className="flex items-center gap-2 self-end pb-3 text-sm">
          <input type="checkbox" checked={d.isActive} onChange={set("isActive")} className="size-4 accent-[var(--color-blue)]" />
          {tm.active}
        </label>
      </div>
      {bad.length > 0 && <p className="mt-3 text-xs text-[#d1342f]">{tm.invalidValue}</p>}
      {save.isError && <p lang={serverErrors.length ? "en" : undefined} className="mt-3 text-xs text-[#d1342f]">{serverErrors.length ? serverErrors.join(" · ") : errorMessage(save.error, t)}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="ad-btn-ghost h-9 px-3.5">{tm.cancel}</button>
        <button type="submit" disabled={save.isPending} className="ad-btn-primary">
          {save.isPending ? tm.saving : tm.save}
        </button>
      </div>
    </form>
  );
}

function SendForm({ coupon, onDone }: { coupon: Coupon; onDone: () => void }) {
  const { t } = useI18n();
  const tm = t.admin.marketing;
  const [target, setTarget] = useState<CouponTarget>("SPECIFIC_EMAILS");
  const [emails, setEmails] = useState("");
  const [message, setMessage] = useState("");
  const send = useMarketingChange("coupons", marketingApi.sendCoupon);
  return (
    <form
      className="rounded-xl border border-ink/10 bg-canvas/40 p-4 dark:border-white/8"
      onSubmit={(e) => {
        e.preventDefault();
        const list = emails.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
        if (target === "SPECIFIC_EMAILS" && !list.length) return;
        send.mutate({ couponId: coupon.id, target, emails: target === "SPECIFIC_EMAILS" ? list : undefined, message: message.trim() || undefined });
      }}
    >
      <p className="text-sm font-semibold">{fmt(tm.sendTitle, { code: coupon.code })}</p>
      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        {(Object.keys(tm.targets) as CouponTarget[]).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name={`target-${coupon.id}`} checked={target === k} onChange={() => setTarget(k)} className="accent-[var(--color-blue)]" />
            {tm.targets[k]}
          </label>
        ))}
      </div>
      {target === "SPECIFIC_EMAILS" && (
        <label className="mt-3 block text-sm">
          {tm.emails}
          <textarea rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} dir="ltr" className={`${field} rtl:text-right`} />
        </label>
      )}
      <label className="mt-3 block text-sm">
        {tm.message}
        <input value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
      </label>
      <div className="mt-4 flex items-center justify-end gap-3">
        <span role="status" className="text-xs">
          {send.isSuccess && <span className="text-[#16773f] dark:text-[#7ee2a8]">{fmt(tm.sent, { count: send.data.recipients })}</span>}
          {send.isError && <span className="text-[#d1342f]">{errorMessage(send.error, t)}</span>}
        </span>
        <button type="button" onClick={onDone} className="ad-btn-ghost h-9 px-3.5">{tm.cancel}</button>
        <button type="submit" disabled={send.isPending} className="ad-btn-primary">
          {send.isPending ? tm.sending : tm.sendNow}
        </button>
      </div>
    </form>
  );
}

export function CouponsManager() {
  const { lang, t } = useI18n();
  const tm = t.admin.marketing;
  const [page, setPage] = useState(1);
  const coupons = useCoupons({ page, limit: 20, sort: "-createdAt" });
  const [editing, setEditing] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const remove = useMarketingChange("coupons", marketingApi.removeCoupon);
  const data = coupons.data;

  const valueText = (c: Coupon) => (c.discountType === "PERCENTAGE" ? `${c.discountValue}%` : formatPrice(c.discountValue, lang));

  return (
    <TableCard
      title={tm.coupons}
      count={data?.meta.total}
      actions={
        editing !== "new" && (
          <button type="button" onClick={() => setEditing("new")} className="ad-btn-primary ad-btn-sm">
            <Plus className="size-3.5" aria-hidden /> {tm.add}
          </button>
        )
      }
      toolbar={<p className="text-xs text-muted">{tm.couponsHint}</p>}
      footer={
        data && data.meta.totalPages > 1 ? (
          <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={setPage} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
        ) : undefined
      }
    >
      {(editing === "new" || notice || coupons.isError || remove.isError) && (
        <div className="space-y-3 border-b border-ink/10 p-5 empty:hidden dark:border-white/8">
          {editing === "new" && <CouponEditor onDone={() => setEditing(null)} />}
          {notice && <p className="text-sm text-[#a87900] dark:text-[#ffd45c]">{notice}</p>}
          {coupons.isError && <p className="text-sm text-[#d1342f]">{errorMessage(coupons.error, t)}</p>}
          {remove.isError && <p className="text-xs text-[#d1342f]">{errorMessage(remove.error, t)}</p>}
        </div>
      )}
      {!data ? (
        <div className="p-5">
          <Skeleton className="h-40" />
        </div>
      ) : data.items.length === 0 ? (
        <EmptyRow>{tm.noCoupons}</EmptyRow>
      ) : (
        <table className="ad-table min-w-[48rem]">
          <thead>
            <tr>
              <th scope="col">{tm.col.code}</th>
              <th scope="col">{tm.col.status}</th>
              <th scope="col">{tm.col.value}</th>
              <th scope="col">{tm.col.usage}</th>
              <th scope="col">{tm.col.period}</th>
              <th scope="col">
                <span className="sr-only">{tm.edit}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((c) =>
              editing === c.id ? (
                <tr key={c.id}>
                  <td colSpan={6}>
                    <CouponEditor coupon={c} onDone={() => setEditing(null)} />
                  </td>
                </tr>
              ) : (
                <Fragment key={c.id}>
                <tr>
                  <td>
                    <span dir="ltr" className="block font-mono font-semibold tracking-wide rtl:text-right">{c.code}</span>
                    {c.description && <span className="block max-w-56 truncate text-xs text-muted">{c.description}</span>}
                  </td>
                  <td>
                    <Pill tone={STATUS_TONE[c.status]}>{tm.status[c.status]}</Pill>
                  </td>
                  <td className="font-semibold whitespace-nowrap tabular-nums">{valueText(c)}</td>
                  <td>
                    {c.usageLimit ? (
                      <Meter value={c.usedCount} max={c.usageLimit} tone={c.usedCount >= c.usageLimit ? "warning" : "accent"} label={fmt(tm.usedOf, { used: c.usedCount, limit: c.usageLimit })} />
                    ) : (
                      <span className="text-xs text-muted tabular-nums">{fmt(tm.used, { used: c.usedCount })}</span>
                    )}
                  </td>
                  <td className="text-xs whitespace-nowrap text-muted tabular-nums">
                    {formatDate(c.startsAt, lang)} – {formatDate(c.expiresAt, lang)}
                  </td>
                  <td>
                    <span className="flex justify-end gap-0.5">
                      <button type="button" onClick={() => setSending(sending === c.id ? null : c.id)} aria-pressed={sending === c.id} className="ad-btn-ghost" title={tm.send}>
                        <Send className="size-3.5 rtl:-scale-x-100" aria-hidden />
                        <span className="sr-only lg:not-sr-only">{tm.send}</span>
                      </button>
                      <button type="button" onClick={() => setEditing(c.id)} className="ad-btn-ghost" title={tm.edit}>
                        <Pencil className="size-3.5" aria-hidden />
                        <span className="sr-only">{tm.edit}</span>
                      </button>
                      <button
                        type="button"
                        disabled={remove.isPending}
                        title={tm.remove}
                        onClick={() =>
                          window.confirm(fmt(tm.removeConfirm, { code: c.code })) &&
                          remove.mutate(c.id, { onSuccess: (r) => setNotice(r.deactivated ? fmt(tm.removedOff, { code: c.code }) : null) })
                        }
                        className="ad-btn-ghost text-[#b02a26] hover:bg-[#d1342f]/8 hover:text-[#b02a26] dark:text-[#ff8f8a]"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        <span className="sr-only">{tm.remove}</span>
                      </button>
                    </span>
                  </td>
                </tr>
                {sending === c.id && (
                  <tr>
                    <td colSpan={6}>
                      <SendForm coupon={c} onDone={() => setSending(null)} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ),
            )}
          </tbody>
        </table>
      )}
    </TableCard>
  );
}

