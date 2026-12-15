"use client";

import { useIsland } from "@/components/island/island-context";
import Image from "next/image";
import Link from "next/link";
import { ChoiceBadge } from "@/components/product/choice-badge";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatPrice, isFallback, localized } from "@/i18n/format";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useApplyCoupon, useCart, useGiftCardBalance, usePlaceOrder, useRemoveCoupon, useSession, useShippingRate, usePaymentMethods } from "@/lib/api/hooks";
import type { CheckoutInput, PaymentMethod } from "@/lib/api/types";
import { GOVERNORATES } from "@/lib/governorates";
import { rememberOrder } from "./last-order";
import { ChevronDown, Gift, Tag, X } from "lucide-react";
import { MethodMarks } from "./method-marks";

type Fields = Omit<CheckoutInput, "paymentMethod" | "redeemLoyaltyPoints" | "couponCode">;
type FieldError = Partial<Record<"customerName" | "customerEmail" | "customerPhone" | "governorate" | "city" | "street", string>>;

const EMPTY: Fields = {
  customerName: "",
  customerEmail: "",
  customerPhone: "",
  governorate: "",
  city: "",
  street: "",
  building: "",
  floor: "",
  apartment: "",
  notes: "",
  giftCardCode: "",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Same rule as the API: Egyptian mobile (01x…) or an international number.
const PHONE = /^(?:\+?20)?01[0125][0-9]{8}$|^\+?[1-9][0-9]{7,14}$/;

function Field({
  label,
  error,
  hint,
  children,
  id,
  className = "",
  floated = false,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  id: string;
  className?: string;
  /** Keep the label small at the top (selects, text areas). */
  floated?: boolean;
}) {
  return (
    <div className={className}>
      <div className="relative">
        {children}
        <label
          htmlFor={id}
          className={`pointer-events-none absolute start-3.5 truncate text-muted transition-all duration-150 ${
            floated
              ? "top-2 text-xs"
              : "top-1/2 -translate-y-1/2 text-[15px] peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-xs peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-xs"
          }`}
          style={{ maxWidth: "calc(100% - 1.75rem)" }}
        >
          {label}
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-semibold text-[#d1342f]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Shop-checkout input: 52px tall, label floats inside the box. */
const inputClass = (invalid: boolean) =>
  `peer block h-[52px] w-full rounded-lg border bg-white/80 px-3.5 pt-[18px] pb-1 text-[15px] text-ink transition-[border-color,box-shadow] placeholder:text-transparent focus:outline-none focus-visible:outline-none dark:bg-white/[0.03] ${
    invalid
      ? "border-[#d1342f] ring-1 ring-[#d1342f]"
      : "border-ink/20 focus:border-blue focus:ring-1 focus:ring-blue dark:border-white/15 dark:focus:border-ink dark:focus:ring-ink"
  }`;

const heading = "text-[1.35rem] font-semibold leading-tight";

export function CheckoutForm() {
  const { lang, t, href } = useI18n();
  const available = usePaymentMethods();
  const router = useRouter();
  const { show } = useIsland();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const { user } = useSession();
  const { data: cart, isPending: cartLoading } = useCart();
  const place = usePlaceOrder();
  const gift = useGiftCardBalance();

  const [f, setF] = useState<Fields>(EMPTY);
  const [method, setMethod] = useState<PaymentMethod>("COD");
  const [errors, setErrors] = useState<FieldError>({});
  const [redirecting, setRedirecting] = useState(false);
  const [promo, setPromo] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const coupon = useApplyCoupon();
  const removeCoupon = useRemoveCoupon();

  // Signed-in customers start with their details filled in (once per user).
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (user && prefilledFor !== user.id) {
    setPrefilledFor(user.id);
    setF((prev) => ({
      ...prev,
      customerName: prev.customerName || `${user.firstName} ${user.lastName}`.trim(),
      customerEmail: prev.customerEmail || user.email,
      customerPhone: prev.customerPhone || user.phone || "",
    }));
  }

  const afterDiscount = cart ? cart.subtotal - cart.discountAmount : 0;
  const rate = useShippingRate(f.governorate || undefined, cart ? afterDiscount : undefined);
  const noZone = rate.isError && rate.error instanceof ApiError && rate.error.status === 404;
  const shippingFee = rate.data?.fee ?? 0;
  const giftValid = gift.data?.isValid && gift.variables === f.giftCardCode?.trim().toUpperCase();
  const beforeGift = afterDiscount + (rate.data ? shippingFee : 0);
  const giftAmount = giftValid ? Math.min(gift.data!.currentBalance, beforeGift) : 0;
  const total = beforeGift - giftAmount;

  const set = (key: keyof Fields) => (e: { target: { value: string } }) => {
    setF((prev) => ({ ...prev, [key]: e.target.value }));
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = (): FieldError => {
    const e: FieldError = {};
    if (f.customerName.trim().length < 2) e.customerName = t.checkout.errors.name;
    if (!EMAIL.test(f.customerEmail.trim())) e.customerEmail = t.checkout.errors.email;
    if (!PHONE.test(f.customerPhone.replace(/[\s-]/g, ""))) e.customerPhone = t.checkout.errors.phone;
    if (!f.governorate) e.governorate = t.checkout.errors.governorate;
    if (f.city.trim().length < 2) e.city = t.checkout.errors.city;
    if (f.street.trim().length < 2) e.street = t.checkout.errors.street;
    return e;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(id(Object.keys(found)[0]))?.focus();
      return;
    }
    const trimmed = (v?: string) => (v && v.trim() ? v.trim() : undefined);
    const input: CheckoutInput = {
      customerName: f.customerName.trim(),
      customerEmail: f.customerEmail.trim(),
      customerPhone: f.customerPhone.replace(/[\s-]/g, ""),
      governorate: f.governorate,
      city: f.city.trim(),
      street: f.street.trim(),
      building: trimmed(f.building),
      floor: trimmed(f.floor),
      apartment: trimmed(f.apartment),
      notes: trimmed(f.notes),
      giftCardCode: giftValid ? trimmed(f.giftCardCode)?.toUpperCase() : undefined,
      couponCode: cart?.coupon?.valid ? cart.coupon.code : undefined,
      paymentMethod: method,
    };
    // The notch counts up while the order is placed, then says how it went.
    show({ kind: "progress", title: t.island.placing });
    place.mutate(input, {
      onError: (error) => show({ kind: "error", title: t.island.failed, detail: errorMessage(error, t) }),
      onSuccess: (result) => {
        rememberOrder(result.order.orderNumber, input.customerEmail);
        if (result.payment?.checkoutUrl) {
          show({ kind: "progress", title: t.island.toPayment });
          setRedirecting(true);
          window.location.assign(result.payment.checkoutUrl);
          return;
        }
        // Online payment that couldn't start: the order is saved; the result page offers "Pay now".
        const paymentFailed = method !== "COD" ? "&payment=error" : "";
        show({ kind: "success", title: t.island.placed, detail: result.order.orderNumber });
        router.push(
          `${href("/checkout/result")}?orderNumber=${encodeURIComponent(result.order.orderNumber)}&placed=1${paymentFailed}`,
        );
      },
    });
  };

  if (cartLoading) {
    return <div className="h-96 animate-pulse rounded-2xl bg-panel" aria-label={t.shop.loading} role="status" />;
  }
  if (!cart || cart.items.length === 0) {
    return (
      <div className="py-16 text-center">
        <p className="text-muted">{t.checkout.emptyCart}</p>
        <Link href={href("/shop")} className="mt-6 inline-flex rounded-full border-2 border-ink px-6 py-2.5 text-sm font-semibold hover:bg-ink hover:text-canvas">
          {t.cart.emptyCta}
        </Link>
      </div>
    );
  }

  const describedBy = (name: keyof FieldError, hint = false) =>
    errors[name] ? `${id(name)}-error` : hint ? `${id(name)}-hint` : undefined;
  const methods = (
    [
      { key: "COD", label: t.checkout.cod, hint: t.checkout.codHint },
      { key: "PAYMOB_CARD", label: t.checkout.card, hint: t.checkout.cardHint },
      { key: "PAYMOB_WALLET", label: t.checkout.wallet, hint: t.checkout.walletHint },
    ] satisfies { key: PaymentMethod; label: string; hint: string }[]
  ).filter((m) => (available.data ? available.data.methods.includes(m.key) : m.key === "COD")); // only what's set up
  const busy = place.isPending || redirecting;
  const serverErrors = place.error instanceof ApiError && Array.isArray(place.error.errors) ? (place.error.errors as string[]) : [];

  const promoMessage = promoError;
  const applyPromo = () => {
    const code = promo.trim().toUpperCase();
    if (!code) return;
    setPromoError(null);
    // A coupon first; if the store doesn't know it as one, try it as a gift card.
    coupon.mutate(code, {
      onSuccess: () => {
        setPromo("");
        show({ kind: "success", title: t.island.couponApplied, detail: code });
      },
      onError: (couponError) =>
        gift.mutate(code, {
          onSuccess: (res) => {
            if (res.isValid) {
              setF((p) => ({ ...p, giftCardCode: code }));
              setPromo("");
            } else setPromoError(errorMessage(couponError, t));
          },
          onError: () => setPromoError(errorMessage(couponError, t)),
        }),
    });
  };

  const shippingLabel = !f.governorate
    ? t.checkout.shippingTbd
    : rate.isPending
      ? "…"
      : rate.data
        ? rate.data.fee === 0
          ? t.checkout.free
          : formatPrice(rate.data.fee, lang)
        : "—";

  const summary = (
    <>
      <ul className="space-y-4">
        {cart.items.map((line) => (
          <li key={line.id} className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="relative grid size-16 place-items-center overflow-hidden rounded-lg border border-ink/10 bg-white dark:border-white/10 dark:bg-white/5">
                {line.product.primaryImage ? (
                  <Image src={line.product.primaryImage.url} alt="" fill sizes="64px" className="object-cover" />
                ) : (
                  <span aria-hidden lang="en" className="display text-xs text-soft">
                    {line.product.name.slice(0, 2)}
                  </span>
                )}
              </div>
              <span className="absolute -end-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-graphite px-1.5 text-[11px] font-semibold text-white tabular-nums dark:bg-ink dark:text-night">
                {line.quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p lang="en" className="truncate font-medium">
                {line.product.name}
              </p>
              {(line.variant || line.choice) && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
                  {line.variant && <span lang={isFallback(lang, line.variant.nameAr) ? "en" : undefined}>{localized(lang, line.variant.name, line.variant.nameAr)}</span>}
                  {line.variant && line.choice && <span aria-hidden>/</span>}
                  {line.choice && <ChoiceBadge choice={line.choice} />}
                </p>
              )}
            </div>
            <p className="text-sm tabular-nums">{formatPrice(line.lineTotal, lang)}</p>
          </li>
        ))}
      </ul>

      <div className="mt-6">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <input
              id={id("promo")}
              dir="ltr"
              autoComplete="off"
              placeholder=" "
              value={promo}
              onChange={(e) => setPromo(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyPromo();
                }
              }}
              className={`${inputClass(!!promoMessage)} uppercase rtl:text-right`}
            />
            <label
              htmlFor={id("promo")}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 truncate text-[15px] text-muted transition-all duration-150 peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-xs peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-xs"
            >
              {t.checkout.promo}
            </label>
          </div>
          <button
            type="button"
            onClick={applyPromo}
            disabled={!promo.trim() || coupon.isPending || gift.isPending}
            className="h-[52px] shrink-0 rounded-lg border border-ink/15 bg-ink/[0.06] px-5 text-sm font-semibold transition-colors enabled:border-blue enabled:bg-blue enabled:text-white enabled:hover:bg-blue-deep disabled:text-muted dark:border-white/10"
          >
            {coupon.isPending || gift.isPending ? t.cart.applying : t.checkout.apply}
          </button>
        </div>
        {promoMessage && (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-[#d1342f]">
            {promoMessage}
          </p>
        )}
        {(cart.coupon?.valid || giftValid) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {cart.coupon?.valid && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-ink/[0.07] py-1 ps-2.5 pe-1 text-xs font-semibold" dir="ltr">
                <Tag className="size-3.5" aria-hidden />
                {cart.coupon.code}
                <button
                  type="button"
                  onClick={() => removeCoupon.mutate()}
                  disabled={removeCoupon.isPending}
                  aria-label={t.cart.removeCoupon}
                  className="grid size-5 place-items-center rounded hover:bg-ink/10"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            )}
            {giftValid && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-ink/[0.07] py-1 ps-2.5 pe-1 text-xs font-semibold">
                <Gift className="size-3.5" aria-hidden />
                <span dir="ltr">{f.giftCardCode}</span>
                <span className="font-normal text-muted">{fmt(t.checkout.giftBalance, { amount: formatPrice(gift.data!.currentBalance, lang) })}</span>
                <button
                  type="button"
                  onClick={() => setF((p) => ({ ...p, giftCardCode: "" }))}
                  aria-label={t.cart.removeCoupon}
                  className="grid size-5 place-items-center rounded hover:bg-ink/10"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      <dl className="mt-6 space-y-2.5 text-sm">
        <div className="flex justify-between">
          <dt>{t.cart.subtotal}</dt>
          <dd className="tabular-nums">{formatPrice(cart.subtotal, lang)}</dd>
        </div>
        {cart.discountAmount > 0 && (
          <div className="flex justify-between">
            <dt>
              {t.cart.discount} {cart.coupon?.code && <span dir="ltr" className="text-muted">({cart.coupon.code})</span>}
            </dt>
            <dd className="tabular-nums">−{formatPrice(cart.discountAmount, lang)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt>{t.checkout.shipping}</dt>
          <dd className={`text-end tabular-nums ${f.governorate ? "" : "text-muted"}`}>{shippingLabel}</dd>
        </div>
        {giftAmount > 0 && (
          <div className="flex justify-between">
            <dt>{t.checkout.giftApplied}</dt>
            <dd className="tabular-nums">−{formatPrice(giftAmount, lang)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between pt-3">
          <dt className="text-lg font-semibold">{t.checkout.total}</dt>
          <dd className="text-[1.4rem] font-bold tabular-nums">{formatPrice(total, lang)}</dd>
        </div>
      </dl>
      {rate.data?.amountToFreeShipping ? (
        <p className="mt-3 text-xs text-muted">
          {fmt(t.checkout.freeAbove, { amount: formatPrice(rate.data.freeShippingThreshold ?? 0, lang) })}
        </p>
      ) : null}
    </>
  );

  return (
    <form onSubmit={submit} noValidate className="lg:grid lg:grid-cols-2">
      {/* Phones: the summary folds away above the form, like shop checkouts. */}
      <details className="group border-b border-ink/10 bg-panel lg:hidden dark:border-white/8">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-8 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-1.5 text-sm font-medium text-blue dark:text-ink">
            {t.checkout.showSummary}
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </span>
          <span className="text-base font-semibold tabular-nums">{formatPrice(total, lang)}</span>
        </summary>
        <div className="px-5 pb-6 sm:px-8">{summary}</div>
      </details>

      <div className="px-5 pt-8 pb-14 sm:px-8 lg:border-e lg:border-ink/10 lg:pt-12 lg:pe-14 dark:lg:border-white/8">
        <div className="mx-auto w-full max-w-[35rem] space-y-10 lg:me-0">
          <section aria-labelledby={id("h-contact")}>
            <h2 id={id("h-contact")} className={heading}>
              {t.checkout.contact}
            </h2>
            <div className="mt-4">
              <Field id={id("customerEmail")} label={t.checkout.email} error={errors.customerEmail}>
                <input
                  id={id("customerEmail")}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  dir="ltr"
                  placeholder=" "
                  value={f.customerEmail}
                  onChange={set("customerEmail")}
                  aria-invalid={!!errors.customerEmail}
                  aria-describedby={describedBy("customerEmail")}
                  className={`${inputClass(!!errors.customerEmail)} rtl:text-right`}
                />
              </Field>
            </div>
          </section>

          <section aria-labelledby={id("h-delivery")}>
            <h2 id={id("h-delivery")} className={heading}>
              {t.checkout.delivery}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field id={id("governorate")} label={t.checkout.governorate} error={errors.governorate} className="sm:col-span-2" floated>
                <select
                  id={id("governorate")}
                  autoComplete="address-level1"
                  value={f.governorate}
                  onChange={set("governorate")}
                  aria-invalid={!!errors.governorate}
                  aria-describedby={describedBy("governorate")}
                  className={`${inputClass(!!errors.governorate)} appearance-none pe-10`}
                >
                  <option value="" disabled className="bg-canvas">
                    {t.checkout.chooseGovernorate}
                  </option>
                  {GOVERNORATES.map((g) => (
                    <option key={g.value} value={g.value} className="bg-canvas text-ink">
                      {lang === "ar" ? g.ar : g.value}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              </Field>
              <Field id={id("customerName")} label={t.checkout.name} error={errors.customerName} className="sm:col-span-2">
                <input
                  id={id("customerName")}
                  autoComplete="name"
                  placeholder=" "
                  value={f.customerName}
                  onChange={set("customerName")}
                  aria-invalid={!!errors.customerName}
                  aria-describedby={describedBy("customerName")}
                  className={inputClass(!!errors.customerName)}
                />
              </Field>
              <Field id={id("street")} label={t.checkout.street} error={errors.street} className="sm:col-span-2">
                <input
                  id={id("street")}
                  autoComplete="address-line1"
                  placeholder=" "
                  value={f.street}
                  onChange={set("street")}
                  aria-invalid={!!errors.street}
                  aria-describedby={describedBy("street")}
                  className={inputClass(!!errors.street)}
                />
              </Field>
              <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                {(["building", "floor", "apartment"] as const).map((key) => (
                  <Field key={key} id={id(key)} label={t.checkout[key]}>
                    <input id={id(key)} placeholder=" " value={f[key] ?? ""} onChange={set(key)} className={inputClass(false)} />
                  </Field>
                ))}
              </div>
              <Field id={id("city")} label={t.checkout.city} error={errors.city} className="sm:col-span-2">
                <input
                  id={id("city")}
                  autoComplete="address-level2"
                  placeholder=" "
                  value={f.city}
                  onChange={set("city")}
                  aria-invalid={!!errors.city}
                  aria-describedby={describedBy("city")}
                  className={inputClass(!!errors.city)}
                />
              </Field>
              <Field id={id("customerPhone")} label={t.checkout.phone} error={errors.customerPhone} hint={t.checkout.phoneHint} className="sm:col-span-2">
                <input
                  id={id("customerPhone")}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  placeholder=" "
                  value={f.customerPhone}
                  onChange={set("customerPhone")}
                  aria-invalid={!!errors.customerPhone}
                  aria-describedby={describedBy("customerPhone", true)}
                  className={`${inputClass(!!errors.customerPhone)} rtl:text-right`}
                />
              </Field>
              <Field id={id("notes")} label={t.checkout.notes} className="sm:col-span-2" floated>
                <textarea
                  id={id("notes")}
                  rows={2}
                  value={f.notes ?? ""}
                  onChange={set("notes")}
                  className={`${inputClass(false)} h-auto min-h-[76px] resize-y pt-6`}
                />
              </Field>
            </div>
          </section>

          <section aria-labelledby={id("h-shipping")}>
            <h2 id={id("h-shipping")} className={heading}>
              {t.checkout.shippingMethod}
            </h2>
            <div className="mt-4">
              {rate.data && f.governorate ? (
                <div className="flex items-center justify-between gap-4 rounded-lg border border-blue bg-blue/[0.04] p-4 ring-1 ring-blue dark:border-ink dark:bg-ink/[0.06] dark:ring-ink">
                  <div>
                    <p className="text-[15px] font-semibold">
                      {t.checkout.shipping}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">{fmt(t.checkout.days, { days: rate.data.estimatedDays })}</p>
                  </div>
                  <p className="text-[15px] font-semibold tabular-nums">{shippingLabel}</p>
                </div>
              ) : noZone ? (
                <p className="rounded-lg bg-[#d1342f]/8 p-4 text-sm font-semibold text-[#d1342f]">
                  {fmt(t.checkout.noDelivery, {
                    place: GOVERNORATES.find((g) => g.value === f.governorate)?.[lang === "ar" ? "ar" : "value"] ?? f.governorate,
                  })}
                </p>
              ) : (
                <p className="rounded-lg bg-ink/[0.05] p-4 text-sm text-muted dark:bg-white/[0.04]">
                  {f.governorate && rate.isPending ? "…" : t.checkout.shippingPending}
                </p>
              )}
            </div>
          </section>

          <section aria-labelledby={id("h-payment")}>
            <h2 id={id("h-payment")} className={heading}>
              {t.checkout.payment}
            </h2>
            <p className="mt-1 text-sm text-muted">{t.checkout.paymentSecure}</p>
            <div className="mt-4" role="radiogroup" aria-labelledby={id("h-payment")}>
              {methods.map((m) => {
                const on = method === m.key;
                return (
                  <label
                    key={m.key}
                    className={`relative -mt-px block cursor-pointer border transition-colors first:mt-0 first:rounded-t-lg last:rounded-b-lg ${
                      on
                        ? "z-10 border-blue bg-blue/[0.04] ring-1 ring-blue dark:border-ink dark:bg-ink/[0.06] dark:ring-ink"
                        : "border-ink/20 hover:bg-ink/[0.02] dark:border-white/15"
                    }`}
                  >
                    <span className="flex items-center gap-3.5 px-4 py-4">
                      <input
                        type="radio"
                        name="payment"
                        value={m.key}
                        checked={on}
                        onChange={() => setMethod(m.key)}
                        className="size-[18px] shrink-0 accent-[var(--color-blue)] dark:accent-[var(--color-ink)]"
                      />
                      <span className="flex-1 text-[15px] font-medium leading-snug">{m.label}</span>
                      <MethodMarks method={m.key} />
                    </span>
                    {on && <span className="block px-4 pb-4 ps-[3.25rem] text-sm leading-relaxed">{m.hint}</span>}
                  </label>
                );
              })}
            </div>
          </section>

          <div>
            <button
              type="submit"
              disabled={busy || noZone || !cart.canCheckout}
              className="flex h-14 w-full items-center justify-center rounded-lg bg-blue px-6 text-[1.05rem] font-semibold text-white transition-colors hover:bg-blue-deep disabled:opacity-50"
            >
              {redirecting
                ? t.checkout.redirecting
                : place.isPending
                  ? t.checkout.placing
                  : method === "COD"
                    ? t.checkout.place
                    : t.checkout.payNow}
            </button>
            <div role="alert" className="mt-3 text-sm text-[#d1342f] empty:mt-0">
              {Object.values(errors).some(Boolean) && <p>{t.checkout.fixFields}</p>}
              {place.isError &&
                (serverErrors.length && lang === "en" ? (
                  <ul className="list-disc space-y-1 ps-5">
                    {serverErrors.map((msg) => (
                      <li key={msg}>{msg}</li>
                    ))}
                  </ul>
                ) : (
                  <p>{errorMessage(place.error, t)}</p>
                ))}
            </div>
          </div>

          <nav className="flex flex-wrap gap-x-5 gap-y-2 border-t border-ink/10 pt-5 text-sm dark:border-white/8" aria-label={t.checkout.policies}>
            <a href={href("/legal/returns")} target="_blank" rel="noopener" className="text-blue underline underline-offset-2 hover:text-blue-deep dark:text-ink">
              {t.footer.returns}
            </a>
            <a href={href("/legal/terms")} target="_blank" rel="noopener" className="text-blue underline underline-offset-2 hover:text-blue-deep dark:text-ink">
              {t.footer.terms}
            </a>
          </nav>
        </div>
      </div>

      <aside aria-label={t.checkout.summary} className="hidden bg-panel lg:block">
        <div className="sticky top-28 w-full max-w-[28rem] px-14 pt-12 pb-14">{summary}</div>
      </aside>
    </form>
  );
}
