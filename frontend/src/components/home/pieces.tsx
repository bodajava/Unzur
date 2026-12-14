"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFlyingAdd } from "@/components/cart/use-flying-add";
import { preloadChoices, useChoiceSheet } from "@/components/product/choice-sheet";
import { Stars } from "@/components/product/review-section";
import { useI18n } from "@/i18n/client";
import { fmt, formatPrice, isFallback, localized, plural } from "@/i18n/format";
import { errorMessage } from "@/lib/api/errors";
import type { ProductCard as Product } from "@/lib/api/types";
import { colorOf } from "@/lib/colors";
import { noSnippet } from "@/lib/seo";

const AUTO_ADVANCE_MS = 6500;

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
}

function cardPrice(product: Product) {
  const versions = product.variants ?? [];
  if (!versions.length) {
    return { price: product.salePrice ?? product.basePrice, was: product.salePrice !== null ? product.basePrice : null, from: false };
  }
  const prices = versions.map((v) => v.salePrice ?? v.price);
  const min = Math.min(...prices);
  return { price: min, was: null, from: new Set(prices).size > 1 };
}

/**
 * Full-width editorial campaign slider for Best Sellers (one piece at a time,
 * zero product cards). Shows ONLY the products marked Best Sellers (isFeatured)
 * in the admin dashboard, sitting cleanly above the regular Shop product grid.
 */
export function Pieces({ products }: { products: Product[] }) {
  const { lang, t, href } = useI18n();
  const count = products.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [choosingFor, setChoosingFor] = useState<string | null>(null);
  /** Locks the product that opened the size-chart sheet so slide changes can never unmount or swap it. */
  const [sheetProduct, setSheetProduct] = useState<Product | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);
  const pendingVariant = useRef<string | undefined>(undefined);
  const { add, run } = useFlyingAdd();

  const active = count > 0 ? index % count : 0;
  const product = products[active];
  const choosing = choosingFor === product?.id;

  const modalOwner = sheetProduct ?? product;
  const modalChart = modalOwner?.sizeChart?.options.length ? modalOwner.sizeChart : null;

  const lineNameOf = (owner: Product, variantId?: string, picked?: string) => {
    const v = (owner.variants ?? []).find((x) => x.id === variantId);
    return [owner.name, v ? localized(lang, v.name, v.nameAr) : null, picked].filter(Boolean).join(" · ");
  };

  const choice = useChoiceSheet(modalChart, (label, url, photo) => {
    if (!modalOwner) return;
    run(
      { productId: modalOwner.id, variantId: pendingVariant.current, quantity: 1, choice: label },
      {
        from: photo,
        image: url,
        name: lineNameOf(modalOwner, pendingVariant.current, label),
        onDone: () => {
          setChoosingFor(null);
          setSheetProduct(null);
        },
      },
    );
  });

  const choiceOpen = choice.sheet !== null;

  const go = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      add.reset();
      setChoosingFor(null);
      setIndex((cur) => (cur + delta + count) % count);
    },
    [count, add],
  );

  const select = useCallback(
    (next: number) => {
      add.reset();
      setChoosingFor(null);
      setIndex(next);
    },
    [add],
  );

  // Gentle auto-advance with full timer reset after every slide change; pauses on interaction or open modals.
  useEffect(() => {
    if (count <= 1 || paused || choosing || choiceOpen) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      setIndex((cur) => (cur + 1) % count);
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [count, paused, choosing, choiceOpen, active]);

  if (!product) return null;

  const versions = product.variants ?? [];
  const productChart = product.sizeChart?.options.length ? product.sizeChart : null;
  const url = href(`/products/${product.slug}`);
  const short = localized("ar", product.shortDescription, product.shortDescriptionAr);
  const { price, was, from } = cardPrice(product);
  const priceText = formatPrice(price, lang);
  const discountPct = was !== null && was > price ? Math.round(((was - price) / was) * 100) : null;
  const soldOut = versions.length ? versions.every((v) => v.stock <= 0) : product.stock <= 0;

  const addLine = (variantId: string | undefined, button: Element) => {
    add.reset();
    if (productChart) {
      pendingVariant.current = variantId;
      setSheetProduct(product);
      return choice.ask(button);
    }
    run(
      { productId: product.id, variantId, quantity: 1 },
      { from: button, image: product.primaryImage?.url, name: lineNameOf(product, variantId), onDone: () => setChoosingFor(null) },
    );
  };

  const counterCurrent = String(active + 1).padStart(2, "0");
  const counterTotal = String(count).padStart(2, "0");

  return (
    <section
      ref={stageRef}
      id="pieces"
      aria-roledescription="carousel"
      aria-labelledby="pieces-title"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!stageRef.current?.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      onKeyDown={(e) => {
        if (choiceOpen) return;
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
      }}
      onTouchStart={(e) => {
        setPaused(true);
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) >= 45) go(dx < 0 ? 1 : -1);
      }}
      className="relative z-10 flex min-h-[82svh] w-full flex-col justify-between overflow-hidden bg-[#12141b] text-haze motion-safe:-mt-[30svh] sm:min-h-[84svh] lg:min-h-[640px] dark:bg-[#070a1d]"
    >
      {choice.sheet}

      {/* Full-width ambient campaign backdrop (color-matched soft glow from the active piece's photo) */}
      <div className="pointer-events-none absolute inset-0">
        {products.map((item, i) => {
          const isCurrent = i === active;
          return (
            <div
              key={item.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-[900ms] ease-float ${
                isCurrent ? "z-10 opacity-100" : "z-0 opacity-0"
              }`}
            >
              {item.primaryImage ? (
                <Image
                  src={item.primaryImage.url}
                  alt=""
                  fill
                  priority={i === 0}
                  sizes="100vw"
                  className="scale-110 object-cover object-center opacity-35 blur-3xl saturate-125"
                />
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_72%_at_74%_46%,rgba(27,68,255,0.34),transparent_70%),linear-gradient(135deg,#181b24_0%,#11131b_55%,#0a0c12_100%)] dark:bg-[radial-gradient(ellipse_55%_72%_at_74%_46%,rgba(27,68,255,0.42),transparent_70%),linear-gradient(135deg,#111842_0%,#090d24_58%,#050716_100%)]" />
              )}
            </div>
          );
        })}
        <div className="absolute inset-0 z-10 opacity-[0.14] [background-image:linear-gradient(to_right,rgba(167,182,255,0.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(167,182,255,0.2)_1px,transparent_1px)] [background-size:60px_60px]" />
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#090b12]/92 via-[#090b12]/48 to-[#090b12]/45" />
      </div>

      {/* Top campaign bar: section label on left, architectural 01 / 05 counter on right */}
      <div className="relative z-20 mx-auto flex w-full max-w-[90rem] items-center justify-between gap-4 px-6 pt-7 sm:px-10 sm:pt-9 lg:px-14 lg:pt-10">
        <div className="flex items-center gap-3">
          <span aria-hidden className="size-2 rounded-full bg-blue shadow-[0_0_12px_rgba(27,68,255,0.9)]" />
          <h2 id="pieces-title" className="eyebrow text-haze">
            {t.pieces.title}
          </h2>
          <span aria-hidden className="text-haze/35">
            ·
          </span>
          <span className="eyebrow text-haze/65">{plural(lang, t.pieces.count, count)}</span>
        </div>

        <p aria-live="polite" className="text-sm font-semibold tracking-[0.22em] text-haze tabular-nums sm:text-base">
          <span>{counterCurrent}</span>
          <span className="mx-1.5 text-haze/35">/</span>
          <span className="text-haze/55">{counterTotal}</span>
        </p>
      </div>

      {/* Center stage: editorial copy on left, uncropped portrait-safe product showcase on right */}
      <div className="relative z-20 mx-auto my-auto grid w-full max-w-[90rem] items-center gap-6 px-6 py-6 sm:px-10 lg:grid-cols-12 lg:gap-12 lg:px-14 lg:py-8">
        {/* Left: Editorial headline, description, price & CTAs */}
        <div key={product.id} className="order-2 lg:order-1 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <span
              lang={isFallback(lang, product.category.nameAr) ? "en" : undefined}
              className="eyebrow rounded-full border border-white/18 bg-[#0b0d14]/55 px-3 py-1 text-[0.65rem] text-haze backdrop-blur-md"
            >
              {localized(lang, product.category.name, product.category.nameAr)}
            </span>
            {discountPct !== null && discountPct > 0 && (
              <span className="eyebrow rounded-full bg-blue px-2.5 py-1 text-[0.65rem] text-haze tabular-nums">
                -{discountPct}%
              </span>
            )}
          </div>

          <Link href={url} className="group mt-4 block focus-visible:outline-offset-4">
            <h3
              lang="en"
              className="display text-[clamp(2.4rem,6vw,5.5rem)] leading-[0.9] text-haze transition-colors duration-300 group-hover:text-pale"
            >
              {product.name}
            </h3>
          </Link>

          {short && (
            <p
              lang={product.shortDescriptionAr ? "ar" : "en"}
              className="mt-4 max-w-lg text-start text-sm leading-relaxed text-haze/75 sm:text-base"
            >
              <span dir="auto" data-nosnippet={noSnippet(short)}>
                {short}
              </span>
            </p>
          )}

          {product.rating && (
            <Link href={`${url}#reviews`} className="mt-3 inline-flex items-center gap-1.5 text-xs text-haze/75 hover:text-haze">
              <Stars value={product.rating.average} size="size-3.5" label={fmt(t.reviews.outOf, { rating: product.rating.average.toFixed(1) })} />
              <span className="tabular-nums">
                {product.rating.average.toFixed(1)} · {plural(lang, t.reviews.count, product.rating.count)}
              </span>
            </Link>
          )}

          {/* Price + Direct Add + Product Details */}
          <div className="mt-6 flex flex-wrap items-center gap-3 sm:gap-4">
            <p className="me-2 flex items-baseline gap-2.5 text-xl font-semibold text-haze tabular-nums sm:text-2xl">
              <span>{from ? fmt(t.productPage.from, { price: priceText }) : priceText}</span>
              {was !== null && (
                <span className="text-sm font-normal text-haze/50 line-through">
                  <span className="sr-only">{t.product.was} </span>
                  {formatPrice(was, lang)}
                </span>
              )}
            </p>

            {soldOut ? (
              <span className="eyebrow rounded-full border border-white/15 px-4 py-2.5 text-haze/55">
                {t.productPage.outOfStock}
              </span>
            ) : (
              <button
                type="button"
                disabled={add.isPending}
                onPointerEnter={() => preloadChoices(productChart)}
                onFocus={() => preloadChoices(productChart)}
                onClick={(e) =>
                  versions.length ? setChoosingFor((cur) => (cur === product.id ? null : product.id)) : addLine(undefined, e.currentTarget)
                }
                aria-label={versions.length ? fmt(t.product.chooseFor, { name: product.name }) : fmt(t.product.addNamed, { name: product.name })}
                aria-expanded={versions.length ? choosing : undefined}
                className="eyebrow inline-flex cursor-pointer items-center justify-center rounded-full bg-blue px-6 py-3 text-[0.72rem] text-haze transition-colors duration-300 hover:bg-blue-deep disabled:opacity-50"
              >
                {add.isPending ? t.productPage.adding : `+ ${t.productPage.addToCart}`}
              </button>
            )}

            <Link
              href={url}
              className="eyebrow inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-6 py-3 text-[0.72rem] text-haze backdrop-blur-md transition-colors duration-300 hover:border-white hover:bg-white hover:text-[#11131a]"
            >
              <span>{t.account.details}</span>
              <span aria-hidden>{t.common.arrow}</span>
            </Link>
          </div>

          {choosing && (
            <div role="group" aria-label={fmt(t.product.chooseFor, { name: product.name })} className="mt-4 flex flex-wrap gap-2">
              {versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  lang={isFallback(lang, v.nameAr) ? "en" : undefined}
                  disabled={v.stock <= 0 || add.isPending}
                  onClick={(e) => addLine(v.id, e.currentTarget)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-[#0b0d14]/65 px-3.5 py-1.5 text-xs text-haze backdrop-blur-md transition-colors hover:border-white hover:bg-white hover:text-[#11131a] disabled:pointer-events-none disabled:line-through disabled:opacity-40"
                >
                  {colorOf(v.attributes) && (
                    <span
                      aria-hidden="true"
                      className="size-3 rounded-full border border-current/30"
                      style={{ backgroundColor: colorOf(v.attributes) }}
                    />
                  )}
                  {localized(lang, v.name, v.nameAr)}
                </button>
              ))}
            </div>
          )}

          {add.isError && <p className="mt-3 text-xs text-[#ff8f8a]">{errorMessage(add.error, t)}</p>}
        </div>

        {/* Right: Clickable portrait-proportioned lookbook photo stage (preserves tall product photography without harsh cropping) */}
        <div className="order-1 lg:order-2 lg:col-span-6">
          <Link
            href={url}
            tabIndex={-1}
            aria-hidden
            className="group relative mx-auto block aspect-[4/5] w-full max-w-[18.5rem] overflow-hidden rounded-2xl bg-[#161924]/70 ring-1 ring-white/12 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.75)] sm:max-w-[21rem] lg:ms-auto lg:me-0 lg:aspect-[5/6] lg:h-[clamp(21rem,48svh,27rem)] lg:w-auto lg:max-w-none"
          >
            {products.map((item, i) => {
              const isCurrent = i === active;
              return (
                <div
                  key={item.id}
                  className={`absolute inset-0 transition-[opacity,transform] duration-[800ms] ease-float ${
                    isCurrent ? "z-10 scale-100 opacity-100" : "z-0 scale-[1.04] opacity-0"
                  }`}
                >
                  {item.primaryImage ? (
                    <Image
                      src={item.primaryImage.url}
                      alt=""
                      fill
                      priority={i === 0}
                      sizes="(min-width: 1024px) 480px, (min-width: 640px) 400px, 88vw"
                      className="object-cover object-center transition-transform duration-[1.1s] ease-float group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_75%_65%_at_50%_38%,rgba(27,68,255,0.34),transparent_72%),linear-gradient(160deg,#202436_0%,#111420_100%)]">
                      <span
                        lang="en"
                        className="display text-[clamp(5.5rem,13vw,10rem)] leading-none text-pale/28 transition-transform duration-[1.1s] ease-float select-none group-hover:scale-[1.06]"
                      >
                        {initials(item.name)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#090b12]/35 via-transparent to-transparent" />
          </Link>
        </div>
      </div>

      {/* Bottom campaign controls: named slide rail + prev/next arrows cleanly above the floating dock */}
      <div className="relative z-20 mx-auto w-full max-w-[90rem] px-6 pb-24 sm:px-10 sm:pb-24 lg:px-14">
        {count > 1 && (
          <div className="flex flex-col gap-5 border-t border-white/15 pt-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
            <div
              role="tablist"
              aria-label={t.pieces.title}
              className={
                count <= 6
                  ? "grid flex-1 gap-3"
                  : "flex flex-1 gap-4 overflow-x-auto pb-1 [scrollbar-width:none]"
              }
              style={count <= 6 ? { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` } : undefined}
            >
              {products.map((item, i) => {
                const isCurrent = i === active;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`${String(i + 1).padStart(2, "0")} ${item.name}`}
                    onClick={() => select(i)}
                    className={`group cursor-pointer text-start focus-visible:outline-offset-4 ${count > 6 ? "min-w-[8rem] shrink-0" : ""}`}
                  >
                    <span
                      aria-hidden
                      className={`block h-[2px] w-full rounded-full transition-colors duration-500 ${
                        isCurrent ? "bg-blue shadow-[0_0_10px_rgba(27,68,255,0.85)]" : "bg-white/20 group-hover:bg-white/45"
                      }`}
                    />
                    <span className="mt-2.5 hidden items-baseline gap-2 sm:flex">
                      <span className={`text-[0.68rem] font-semibold tabular-nums ${isCurrent ? "text-pale" : "text-haze/45"}`}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        lang="en"
                        className={`truncate text-xs font-semibold tracking-[0.06em] uppercase transition-colors ${
                          isCurrent ? "text-haze" : "text-haze/50 group-hover:text-haze/80"
                        }`}
                      >
                        {item.name}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label={t.shop.prev}
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/25 bg-[#0b0d14]/55 text-haze backdrop-blur-md transition-colors duration-300 hover:border-white hover:bg-white hover:text-[#11131a] sm:size-12"
              >
                <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label={t.shop.next}
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/25 bg-[#0b0d14]/55 text-haze backdrop-blur-md transition-colors duration-300 hover:border-white hover:bg-white hover:text-[#11131a] sm:size-12"
              >
                <ChevronRight className="size-5 rtl:rotate-180" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
