"use client";

import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, Pipette } from "lucide-react";
import { useFlyingAdd } from "@/components/cart/use-flying-add";
import { useIsland } from "@/components/island/island-context";
import { useI18n } from "@/i18n/client";
import { fmt, formatPrice, isFallback, localized } from "@/i18n/format";
import { errorMessage } from "@/lib/api/errors";
import { useNotifyMe } from "@/lib/api/hooks";
import type { ProductDetail } from "@/lib/api/types";
import { colorOf, imageIdOf, isLight } from "@/lib/colors";
import {
  CUSTOM_COLOR_PRESETS,
  CUSTOM_WHEEL_BG,
  customSizeKey,
  customSizesOf,
  formatCustomChoice,
  isCustomVariant,
  orderVariantsForDisplay,
} from "@/lib/custom-option";
import { visibleElement } from "@/lib/motion/fly-to-cart";
import { preloadChoices, useChoiceSheet } from "./choice-sheet";
import { useProductSelection } from "./selection";

const MAX_PER_LINE = 100;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const noopSubscribe = () => () => {};
const hasCustomizeQuery = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("customize") === "1";

function NotifyMe({ productId, variantId }: { productId: string; variantId?: string }) {
  const { t } = useI18n();
  const id = useId();
  const [email, setEmail] = useState("");
  const notify = useNotifyMe();
  const { show } = useIsland();
  const result = notify.data as { subscribed?: boolean; alreadySubscribed?: boolean } | undefined;
  return (
    <form
      className="mt-6 rounded-2xl bg-panel p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (email.trim())
          notify.mutate({ productId, variantId, email: email.trim() }, { onSuccess: () => show({ kind: "success", title: t.island.notifySet, detail: email.trim() }) });
      }}
      noValidate
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {t.productPage.notifyTitle}
      </label>
      <div className="mt-3 flex items-center gap-3 border-b-2 border-ink pb-1.5">
        <input
          id={id}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t.productPage.notifyLabel}
          className="w-full bg-transparent text-sm placeholder:text-ink/40 focus:outline-none"
        />
        <button type="submit" disabled={notify.isPending} className="nav-link shrink-0 text-sm disabled:opacity-50">
          {t.productPage.notifySubmit}
        </button>
      </div>
      <p role="status" className="mt-2 min-h-4 text-xs text-muted">
        {notify.isSuccess && (result?.alreadySubscribed ? t.productPage.notifyAlready : t.productPage.notifyDone)}
        {notify.isError && errorMessage(notify.error, t)}
      </p>
    </form>
  );
}

/** Price, version, Customize studio (color + dimensions), quantity and "Add to cart". */
export function PurchasePanel({ product }: { product: ProductDetail }) {
  const { lang, t } = useI18n();
  const { add, run } = useFlyingAdd();
  const groupId = useId();
  const colorGroupId = useId();
  const sizeGroupId = useId();
  const hexInputId = useId();
  const addButton = useRef<HTMLButtonElement>(null);

  const variants = useMemo(() => orderVariantsForDisplay(product.variants), [product.variants]);
  // Support deep links like /products/slug?customize=1 from Shop cards and Best Sellers.
  const wantsCustomize = useSyncExternalStore(noopSubscribe, hasCustomizeQuery, () => false);
  const [pickedVariantId, setPickedVariantId] = useState<string | undefined>(undefined);
  const defaultVariant = useMemo(() => {
    if (wantsCustomize) {
      const custom = variants.find((v) => isCustomVariant(v.attributes));
      if (custom) return custom;
    }
    const firstStandardInStock = variants.find((v) => !isCustomVariant(v.attributes) && v.stock > 0);
    return firstStandardInStock ?? variants.find((v) => v.stock > 0) ?? variants[0];
  }, [variants, wantsCustomize]);
  const variantId = pickedVariantId ?? defaultVariant?.id;

  const { setImageId } = useProductSelection();

  const variant = variants.find((v) => v.id === variantId);
  const isCustom = Boolean(variant && isCustomVariant(variant.attributes));
  const customSizes = useMemo(() => (variant ? customSizesOf(variant.attributes) : []), [variant]);

  const [customColor, setCustomColor] = useState("#1b44ff");
  const [hexDraft, setHexDraft] = useState("#1B44FF");
  const [pickedSizeKey, setPickedSizeKey] = useState<string | null>(null);

  // Pick a balanced default size (prefer 14×10 medium or middle size).
  const selectedSize = useMemo(() => {
    if (!customSizes.length) return null;
    const exact = pickedSizeKey ? customSizes.find((s) => customSizeKey(s) === pickedSizeKey) : undefined;
    if (exact) return exact;
    return customSizes.find((s) => s.widthCm === 14 && s.heightCm === 10) ?? customSizes[Math.floor(customSizes.length / 2)] ?? customSizes[0];
  }, [customSizes, pickedSizeKey]);

  const regularVariants = variants.filter((v) => !isCustomVariant(v.attributes));
  // Every standard version has a colour: show colour circles (+ Customize pill beside them).
  const swatches = regularVariants.length > 0 && regularVariants.every((v) => colorOf(v.attributes));
  const [qty, setQty] = useState(1);

  const customOverridePrice = isCustom ? selectedSize?.price : undefined;
  const price =
    customOverridePrice !== undefined
      ? customOverridePrice
      : variant
        ? (variant.salePrice ?? variant.price)
        : (product.salePrice ?? product.basePrice);
  const compareAt =
    customOverridePrice !== undefined
      ? null
      : variant
        ? variant.salePrice !== null
          ? variant.price
          : null
        : product.salePrice !== null
          ? product.basePrice
          : null;
  const stock = variant ? variant.stock : product.stock;
  const max = Math.max(1, Math.min(stock, MAX_PER_LINE));
  const soldOut = stock <= 0;

  const choose = (id: string) => {
    setPickedVariantId(id);
    // Its own photo, if it has one; otherwise the gallery stays where it is.
    const photo = imageIdOf(variants.find((v) => v.id === id)?.attributes);
    if (photo) setImageId(photo);
    setQty(1);
    add.reset();
  };

  const pickColor = (hex: string) => {
    const lower = hex.toLowerCase();
    setCustomColor(lower);
    setHexDraft(lower.toUpperCase());
  };

  const onHexChange = (raw: string) => {
    const cleaned = raw.trim().startsWith("#") ? raw.trim() : `#${raw.trim()}`;
    setHexDraft(cleaned.toUpperCase().slice(0, 7));
    if (HEX_RE.test(cleaned)) {
      setCustomColor(cleaned.toLowerCase());
    }
  };

  // With a size chart, "Add to cart" first asks which one (e.g. Arabic or English); the picked photo flies to the cart.
  const chart = product.sizeChart?.options.length ? product.sizeChart : null;
  // What the notch says under "Added to cart": the name, the version and the choice.
  const lineName = (picked?: string) =>
    [product.name, variant ? localized(lang, variant.name, variant.nameAr) : null, picked].filter(Boolean).join(" · ");

  const buildChoice = (chartLabel?: string) => {
    if (isCustom && selectedSize) {
      return formatCustomChoice({
        color: customColor,
        widthCm: selectedSize.widthCm,
        heightCm: selectedSize.heightCm,
        chartLabel,
      });
    }
    return chartLabel;
  };

  const choice = useChoiceSheet(chart, (label, url, photo) => {
    const resolvedChoice = buildChoice(label);
    run(
      { productId: product.id, variantId: variant?.id, quantity: qty, choice: resolvedChoice },
      { from: photo, image: url, name: lineName(resolvedChoice) },
    );
  });

  const addToCart = () => {
    add.reset();
    if (chart) return choice.ask(addButton.current);
    const resolvedChoice = buildChoice();
    // Otherwise the product photo on screen takes off (or the button, when the gallery is scrolled away).
    const onScreen = visibleElement("[data-fly-source]");
    run(
      { productId: product.id, variantId: variant?.id, quantity: qty, ...(resolvedChoice ? { choice: resolvedChoice } : {}) },
      { from: onScreen ?? addButton.current, image: onScreen ? undefined : product.images[0]?.url, name: lineName(resolvedChoice) },
    );
  };

  // True-aspect-ratio blueprint bounds for custom dimension cards.
  const maxDim = customSizes.length
    ? Math.max(...customSizes.flatMap((s) => [s.widthCm, s.heightCm]))
    : 22;
  const hasPerSizePrices =
    isCustom && new Set(customSizes.map((s) => s.price ?? (variant ? (variant.salePrice ?? variant.price) : price))).size > 1;
  const tc = t.productPage.custom;
  const sizeCols = customSizes.length === 3 ? "grid-cols-3" : customSizes.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3";

  return (
    <div>
      {choice.sheet}
      <p className="flex items-baseline gap-3 text-2xl tabular-nums">
        <span>{formatPrice(price, lang)}</span>
        {compareAt !== null && (
          <span className="text-base text-muted line-through">
            <span className="sr-only">{t.product.was} </span>
            {formatPrice(compareAt, lang)}
          </span>
        )}
      </p>

      {variants.length > 0 && (
        <fieldset className="mt-8">
          <legend id={groupId} className="eyebrow text-muted">
            {t.productPage.choose}
            {/* With colour circles the name isn't on the button: say which one is picked. */}
            {swatches && variant && (
              <span lang={isFallback(lang, variant.nameAr) ? "en" : undefined} className="ms-2 normal-case tracking-normal text-ink">
                {localized(lang, variant.name, variant.nameAr)}
              </span>
            )}
          </legend>
          <div role="radiogroup" aria-labelledby={groupId} className={`mt-3 flex flex-wrap items-center ${swatches ? "gap-3" : "gap-2"}`}>
            {variants.map((v) => {
              const selected = v.id === variantId;
              const custom = isCustomVariant(v.attributes);
              const color = colorOf(v.attributes);
              const name = localized(lang, v.name, v.nameAr);

              if (custom) {
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={v.stock <= 0 ? `${name} · ${t.productPage.outOfStock}` : name}
                    lang={isFallback(lang, v.nameAr) ? "en" : undefined}
                    onClick={() => choose(v.id)}
                    className={`group relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-all ${
                      selected
                        ? "border-blue bg-blue text-haze shadow-[0_8px_24px_-8px_rgba(27,68,255,0.65)]"
                        : "border-ink/22 bg-panel/80 text-ink hover:border-blue hover:text-blue dark:border-white/15 dark:hover:border-pale dark:hover:text-pale"
                    } ${v.stock <= 0 ? "line-through opacity-50" : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-black/15"
                      style={{ background: CUSTOM_WHEEL_BG }}
                    >
                      <span
                        className="size-2.5 rounded-full border border-white/80 transition-colors"
                        style={{ backgroundColor: selected ? customColor : "#ffffff" }}
                      />
                    </span>
                    <span>{name}</span>
                  </button>
                );
              }

              if (swatches) {
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={v.stock <= 0 ? `${name} · ${t.productPage.outOfStock}` : name}
                    title={name}
                    onClick={() => choose(v.id)}
                    className={`relative size-10 cursor-pointer rounded-full transition-transform hover:scale-110 ${
                      selected ? "ring-2 ring-ink ring-offset-2 ring-offset-canvas" : ""
                    } ${isLight(color) ? "border border-ink/25" : ""} ${v.stock <= 0 ? "opacity-45" : ""}`}
                    style={{ backgroundColor: color }}
                  >
                    {/* Sold out: a diagonal line across the circle. */}
                    {v.stock <= 0 && (
                      <span aria-hidden="true" className="absolute inset-0 m-auto h-px w-[130%] -translate-x-[11%] rotate-45 bg-ink" />
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  lang={isFallback(lang, v.nameAr) ? "en" : undefined}
                  onClick={() => choose(v.id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-5 py-2 text-sm transition-colors ${
                    selected ? "border-ink bg-ink text-canvas" : "border-ink/25 hover:border-ink"
                  } ${v.stock <= 0 ? "line-through decoration-1" : ""}`}
                >
                  {color && (
                    <span aria-hidden="true" className="size-3.5 rounded-full border border-current/30" style={{ backgroundColor: color }} />
                  )}
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Architectural Customize Studio Panel */}
      {isCustom && selectedSize && (
        <div className="relative mt-6 overflow-hidden rounded-[22px] border border-ink/14 bg-panel shadow-[0_20px_54px_-34px_rgba(27,68,255,0.28)] dark:border-white/12 dark:shadow-[0_22px_60px_-32px_rgba(27,68,255,0.4)]">
          {/* Studio header with subtle architectural blueprint grid */}
          <div className="relative border-b border-ink/10 px-5 py-4 dark:border-white/10">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.22] [background-image:linear-gradient(to_right,rgba(27,68,255,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(27,68,255,0.12)_1px,transparent_1px)] [background-size:24px_24px] dark:opacity-[0.16]"
            />
            <div className="relative flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-[0.65rem] text-blue dark:text-pale">{tc.badge}</p>
                <p className="mt-0.5 text-base font-semibold tracking-tight text-ink">{tc.heading}</p>
                <p className="mt-0.5 text-xs text-muted">{tc.subtitle}</p>
              </div>
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full shadow-sm ring-1 ring-ink/15"
                style={{ background: CUSTOM_WHEEL_BG }}
              >
                <span
                  className="size-5 rounded-full border-2 border-canvas transition-colors duration-200"
                  style={{ backgroundColor: customColor }}
                />
              </span>
            </div>
          </div>

          <div className="space-y-6 p-5">
            {/* 01 · Custom Color Picker */}
            <fieldset>
              <div className="flex items-center justify-between gap-2">
                <legend id={colorGroupId} className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-ink uppercase">
                  <span className="font-mono text-[10px] text-blue dark:text-pale">01</span>
                  <span>{tc.colorLabel}</span>
                </legend>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/12 bg-canvas px-2.5 py-1 text-xs font-medium dark:border-white/12">
                  <span
                    aria-hidden
                    className={`size-3 rounded-full ${isLight(customColor) ? "border border-ink/25" : ""}`}
                    style={{ backgroundColor: customColor }}
                  />
                  <span dir="ltr" className="font-mono text-[11px] uppercase">
                    {customColor}
                  </span>
                </span>
              </div>

              <div role="radiogroup" aria-labelledby={colorGroupId} className="mt-3.5 grid grid-cols-6 gap-2.5 sm:grid-cols-12">
                {CUSTOM_COLOR_PRESETS.map((preset) => {
                  const active = customColor === preset.hex;
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={`${preset.name} (${preset.hex})`}
                      title={preset.name}
                      onClick={() => pickColor(preset.hex)}
                      className={`relative grid aspect-square w-full max-w-8 cursor-pointer place-items-center rounded-full transition-transform hover:scale-110 ${
                        active ? "scale-105 ring-2 ring-blue ring-offset-2 ring-offset-panel dark:ring-pale" : ""
                      } ${isLight(preset.hex) ? "border border-ink/25" : "border border-ink/12"}`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {active && (
                        <Check
                          className={`size-3.5 ${isLight(preset.hex) ? "text-ink" : "text-white"}`}
                          strokeWidth={2.75}
                          aria-hidden
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                {/* Native full-spectrum color picker */}
                <label
                  title={tc.colorPicker}
                  className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-ink/18 bg-canvas px-3.5 text-xs font-medium text-ink transition-colors hover:border-blue hover:text-blue dark:border-white/15 dark:hover:border-pale dark:hover:text-pale"
                >
                  <span
                    aria-hidden
                    className="grid size-4.5 place-items-center rounded-full"
                    style={{ background: CUSTOM_WHEEL_BG }}
                  >
                    <Pipette className="size-2.5 text-white drop-shadow" aria-hidden />
                  </span>
                  <span>{tc.colorPicker}</span>
                  <input
                    type="color"
                    aria-label={tc.colorPicker}
                    value={customColor}
                    onChange={(e) => pickColor(e.target.value)}
                    className="sr-only"
                  />
                </label>

                {/* Direct hex entry */}
                <div className="inline-flex h-9 items-center gap-2 rounded-full border border-ink/15 bg-canvas px-3 dark:border-white/12">
                  <label htmlFor={hexInputId} className="sr-only">
                    {tc.hexLabel}
                  </label>
                  <span
                    aria-hidden
                    className={`size-3.5 rounded-full ${isLight(customColor) ? "border border-ink/25" : ""}`}
                    style={{ backgroundColor: customColor }}
                  />
                  <input
                    id={hexInputId}
                    type="text"
                    dir="ltr"
                    value={hexDraft}
                    onChange={(e) => onHexChange(e.target.value)}
                    onBlur={() => setHexDraft(customColor.toUpperCase())}
                    maxLength={7}
                    spellCheck={false}
                    className="w-[4.6rem] bg-transparent font-mono text-xs text-ink uppercase focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            {/* 02 · Architectural Dimension Selector (True-to-proportion shapes: 10×10, 14×10, 22×22 cm) */}
            <fieldset className="border-t border-ink/10 pt-5 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <legend id={sizeGroupId} className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-ink uppercase">
                  <span className="font-mono text-[10px] text-blue dark:text-pale">02</span>
                  <span>{tc.sizeLabel}</span>
                </legend>
                <span
                  dir="ltr"
                  className="rounded-full bg-blue/10 px-2.5 py-0.5 text-xs font-semibold text-blue tabular-nums dark:bg-pale/15 dark:text-pale"
                >
                  {selectedSize.widthCm} × {selectedSize.heightCm} {tc.sizeUnit}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-labelledby={sizeGroupId}
                className={`mt-3.5 grid gap-2.5 ${sizeCols}`}
              >
                {customSizes.map((size) => {
                  const key = customSizeKey(size);
                  const active = customSizeKey(selectedSize) === key;
                  const maxBoxPx = 62;
                  const shapeW = Math.max(20, Math.round((size.widthCm / maxDim) * maxBoxPx));
                  const shapeH = Math.max(20, Math.round((size.heightCm / maxDim) * maxBoxPx));
                  const sizeLabel = localized(lang, size.label, size.labelAr);
                  const sizePrice = size.price ?? (variant ? (variant.salePrice ?? variant.price) : price);
                  const accentStroke = isLight(customColor) ? "var(--color-ink)" : customColor;

                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPickedSizeKey(key)}
                      className={`group relative flex cursor-pointer flex-col items-center rounded-2xl border p-3 text-center transition-all duration-200 ${
                        active
                          ? "border-blue bg-canvas shadow-[0_14px_30px_-18px_rgba(27,68,255,0.55)] ring-1 ring-blue dark:border-pale dark:ring-pale"
                          : "border-ink/12 bg-canvas/55 hover:border-ink/30 hover:bg-canvas dark:border-white/10"
                      }`}
                    >
                      {/* Active corner check badge */}
                      {active && (
                        <span
                          aria-hidden
                          className="absolute end-2 top-2 grid size-4 place-items-center rounded-full bg-blue text-haze dark:bg-pale dark:text-night"
                        >
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}

                      {/* True-aspect-ratio blueprint stage */}
                      <div className="relative grid h-[4.5rem] w-full place-items-center overflow-hidden rounded-xl bg-ink/[0.025] dark:bg-white/[0.03]">
                        <span
                          aria-hidden
                          className="relative grid place-items-center rounded-[6px] border-2 transition-all duration-300"
                          style={{
                            width: shapeW,
                            height: shapeH,
                            backgroundColor: `${customColor}28`,
                            borderColor: accentStroke,
                            boxShadow: active ? `0 8px 20px -8px ${customColor}99` : undefined,
                          }}
                        >
                          <span
                            className="size-1.5 rounded-full opacity-80"
                            style={{ backgroundColor: accentStroke }}
                          />
                        </span>
                      </div>

                      <span dir="ltr" className="mt-2.5 text-sm font-bold tracking-tight text-ink tabular-nums">
                        {size.widthCm} × {size.heightCm} <span className="text-[11px] font-medium text-muted">{tc.sizeUnit}</span>
                      </span>
                      <span
                        lang={isFallback(lang, size.labelAr) ? "en" : undefined}
                        className="mt-0.5 text-[11px] font-medium text-muted"
                      >
                        {sizeLabel}
                      </span>
                      {hasPerSizePrices && (
                        <span className="mt-1.5 rounded-full bg-ink/[0.06] px-2 py-0.5 text-[10px] font-semibold text-ink tabular-nums dark:bg-white/10">
                          {formatPrice(sizePrice, lang)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Live Custom Piece Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 bg-canvas/75 px-5 py-3 text-xs dark:border-white/10 dark:bg-white/[0.03]">
            <span className="text-muted">{tc.summary}</span>
            <span className="inline-flex items-center gap-2 font-semibold text-ink">
              <span
                aria-hidden
                className={`rounded-[3px] ${
                  selectedSize.widthCm > selectedSize.heightCm
                    ? "h-3.5 w-5"
                    : selectedSize.heightCm > selectedSize.widthCm
                      ? "h-5 w-3.5"
                      : "size-4"
                } ${isLight(customColor) ? "border border-ink/30" : ""}`}
                style={{ backgroundColor: customColor }}
              />
              <span dir="ltr" className="font-mono uppercase">
                {customColor}
              </span>
              <span aria-hidden className="text-ink/30">
                ·
              </span>
              <span dir="ltr" className="tabular-nums">
                {selectedSize.widthCm}×{selectedSize.heightCm} cm
              </span>
            </span>
          </div>
        </div>
      )}

      <p className={`mt-6 text-sm ${soldOut ? "text-muted" : ""}`} aria-live="polite">
        {soldOut
          ? t.productPage.outOfStock
          : stock <= 5
            ? fmt(t.productPage.lowStock, { count: stock })
            : t.productPage.inStock}
      </p>

      {soldOut ? (
        <NotifyMe productId={product.id} variantId={variant?.id} />
      ) : (
        <div className="mt-4 flex flex-wrap items-stretch gap-3">
          <div className="inline-flex items-center rounded-full border border-ink/25" role="group" aria-label={t.productPage.quantity}>
            <button
              type="button"
              aria-label={t.productPage.less}
              disabled={qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="grid size-12 place-items-center rounded-full text-lg hover:bg-ink/8 disabled:opacity-35"
            >
              −
            </button>
            <span className="min-w-8 text-center tabular-nums" aria-live="polite">
              {qty}
            </span>
            <button
              type="button"
              aria-label={t.productPage.more}
              disabled={qty >= max}
              onClick={() => setQty((q) => Math.min(max, q + 1))}
              className="grid size-12 place-items-center rounded-full text-lg hover:bg-ink/8 disabled:opacity-35"
            >
              +
            </button>
          </div>
          <button
            ref={addButton}
            type="button"
            disabled={add.isPending}
            onPointerEnter={() => preloadChoices(chart)}
            onFocus={() => preloadChoices(chart)}
            onTouchStart={() => preloadChoices(chart)}
            onClick={addToCart}
            className="flex min-w-[12rem] flex-1 cursor-pointer items-center justify-center gap-3 rounded-full bg-blue px-8 py-3.5 font-semibold text-haze transition-colors hover:bg-blue-deep disabled:opacity-60 dark:shadow-[0_0_40px_-8px_rgba(27,68,255,0.7)]"
          >
            {add.isPending ? t.productPage.adding : t.productPage.addToCart}
          </button>
        </div>
      )}
      <p role="status" className="mt-3 min-h-5 text-sm">
        {add.isSuccess && t.productPage.added}
        {add.isError && <span className="text-[#d1342f]">{errorMessage(add.error, t)}</span>}
      </p>
    </div>
  );
}
