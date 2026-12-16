"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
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
import { CUSTOMIZE_EYE_SRC, isCustomVariant, orderVariantsForDisplay, variantPrices } from "@/lib/custom-option";
import { noSnippet } from "@/lib/seo";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const AUTO_ADVANCE_SEC = 6.5;

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
}

function cardPrice(product: Product) {
  const versions = orderVariantsForDisplay(product.variants ?? []);
  if (!versions.length) {
    return { price: product.salePrice ?? product.basePrice, was: product.salePrice !== null ? product.basePrice : null, from: false };
  }
  const prices = versions.flatMap(variantPrices);
  const min = Math.min(...prices);
  return { price: min, was: null, from: new Set(prices).size > 1 };
}

/**
 * Framed, compact Best Sellers editorial showcase driven by GSAP:
 * - ScrollTrigger scrubbed card emergence (scale, rise, curved frame) + parallax depth
 * - Staggered ScrollTrigger content reveal
 * - Directional GSAP slide transitions (copy + showcase media)
 * - GSAP-driven active slide progress rail (pauses/resumes smoothly on hover)
 * - GSAP quickTo 3D pointer tilt on the showcase photo frame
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
  const copyRef = useRef<HTMLDivElement>(null);
  const mediaFrameRef = useRef<HTMLAnchorElement>(null);
  const progressTweenRef = useRef<gsap.core.Tween | null>(null);
  const hasSwitchedSlide = useRef(false);
  const slideDirRef = useRef<1 | -1>(1);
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
  const isPaused = paused || choosing || choiceOpen;

  const go = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      slideDirRef.current = delta >= 0 ? 1 : -1;
      hasSwitchedSlide.current = true;
      add.reset();
      setChoosingFor(null);
      setIndex((cur) => (cur + delta + count) % count);
    },
    [count, add],
  );

  const select = useCallback(
    (next: number) => {
      if (next === active) return;
      slideDirRef.current = next > active ? 1 : -1;
      hasSwitchedSlide.current = true;
      add.reset();
      setChoosingFor(null);
      setIndex(next);
    },
    [active, add],
  );

  // 1. GSAP ScrollTrigger choreography: scrubbed card emergence, parallax depth, staggered reveal, and 3D tilt.
  useGSAP(
    () => {
      const root = stageRef.current;
      if (!root) return;
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const card = q("[data-pieces-card]");
        const backdrop = q("[data-pieces-backdrop]");
        const mediaWrap = q("[data-pieces-media]");

        // Smooth scroll-scrubbed emergence of the curved dark card as the user scrolls in from Hero.
        gsap.fromTo(
          card,
          { y: 72, scale: 0.9, opacity: 0.72 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            ease: "power2.out",
            scrollTrigger: {
              trigger: root,
              start: "top 96%",
              end: "top 24%",
              scrub: 0.75,
              invalidateOnRefresh: true,
            },
          },
        );

        // Subtle continuous vertical parallax depth inside the card while scrolling through the section.
        gsap.fromTo(
          backdrop,
          { yPercent: -8, scale: 1.12 },
          {
            yPercent: 8,
            scale: 1.04,
            ease: "none",
            scrollTrigger: {
              trigger: root,
              start: "top bottom",
              end: "bottom top",
              scrub: 1,
              invalidateOnRefresh: true,
            },
          },
        );

        gsap.fromTo(
          mediaWrap,
          { y: 24 },
          {
            y: -18,
            ease: "none",
            scrollTrigger: {
              trigger: root,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.9,
              invalidateOnRefresh: true,
            },
          },
        );

        // Editorial content staggered entrance (replays cleanly if user scrolls back above Hero and down again).
        const reveal = gsap.timeline({
          defaults: { ease: "expo.out" },
          scrollTrigger: {
            trigger: root,
            start: "top 72%",
            toggleActions: "play none none reverse",
            fastScrollEnd: true,
            invalidateOnRefresh: true,
          },
        });

        reveal
          .from(q("[data-pieces-top]"), { y: 20, opacity: 0, duration: 0.7 })
          .from(q("[data-pieces-copy]"), { y: 30, opacity: 0, filter: "blur(6px)", duration: 0.85, stagger: 0.065, clearProps: "filter" }, 0.08)
          .from(q("[data-pieces-frame]"), { scale: 0.9, opacity: 0, duration: 0.95 }, 0.1)
          .from(q("[data-pieces-controls]"), { y: 20, opacity: 0, duration: 0.7 }, 0.24);

        // Interactive GSAP 3D pointer tilt on the product showcase frame (fine pointers only).
        const frame = mediaFrameRef.current;
        const cleanups: (() => void)[] = [];
        if (frame && window.matchMedia("(pointer: fine)").matches) {
          gsap.set(frame, { transformPerspective: 900, transformStyle: "preserve-3d" });
          const tiltX = gsap.quickTo(frame, "rotationY", { duration: 0.65, ease: "power3.out" });
          const tiltY = gsap.quickTo(frame, "rotationX", { duration: 0.65, ease: "power3.out" });

          const onMove = (e: PointerEvent) => {
            const rect = frame.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
            const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
            tiltX(nx * 7);
            tiltY(-ny * 6);
          };
          const onLeave = () => {
            tiltX(0);
            tiltY(0);
          };

          frame.addEventListener("pointermove", onMove);
          frame.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            frame.removeEventListener("pointermove", onMove);
            frame.removeEventListener("pointerleave", onLeave);
          });
        }

        // Refresh ScrollTrigger positions once Hero's pin spacer has settled.
        const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
        return () => {
          cancelAnimationFrame(raf);
          cleanups.forEach((fn) => fn());
        };
      });
    },
    { scope: stageRef },
  );

  // 2. GSAP directional slide transition (copy stagger + media scale/slide reveal).
  useGSAP(
    () => {
      if (!hasSwitchedSlide.current || !stageRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const dir = (lang === "ar" ? -1 : 1) * slideDirRef.current;
      const tl = gsap.timeline({ defaults: { ease: "expo.out", overwrite: "auto" } });

      if (copyRef.current) {
        const copyNodes = copyRef.current.querySelectorAll("[data-pieces-copy]");
        tl.fromTo(
          copyNodes,
          { x: dir * 28, y: 12, opacity: 0, filter: "blur(6px)" },
          { x: 0, y: 0, opacity: 1, filter: "blur(0px)", duration: 0.72, stagger: 0.05, clearProps: "transform,opacity,filter" },
          0,
        );
      }

      const slides = stageRef.current.querySelectorAll<HTMLElement>("[data-pieces-slide]");
      slides.forEach((slide) => {
        const slideIdx = Number(slide.dataset.piecesSlide);
        if (slideIdx === active) {
          tl.fromTo(
            slide,
            { x: dir * 32, scale: 1.08, opacity: 0 },
            { x: 0, scale: 1, opacity: 1, duration: 0.8, clearProps: "transform,opacity" },
            0,
          );
        } else {
          tl.to(slide, { opacity: 0, scale: 0.96, duration: 0.4, ease: "power2.out", clearProps: "transform,opacity" }, 0);
        }
      });

      const counterEl = stageRef.current.querySelector("[data-pieces-counter]");
      if (counterEl) {
        tl.fromTo(counterEl, { y: dir * 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, clearProps: "transform,opacity" }, 0);
      }
    },
    { scope: stageRef, dependencies: [active, lang] },
  );

  // 3. GSAP-driven active slide rail progress bar + auto-advance (syncs smoothly with pause/resume).
  useGSAP(
    () => {
      progressTweenRef.current?.kill();
      progressTweenRef.current = null;

      if (count <= 1 || !stageRef.current) return;
      const bar = stageRef.current.querySelector<HTMLElement>(`[data-pieces-progress="${active}"]`);
      if (!bar) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set(bar, { scaleX: 1 });
        return;
      }

      const tween = gsap.fromTo(
        bar,
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: AUTO_ADVANCE_SEC,
          ease: "none",
          onComplete: () => {
            slideDirRef.current = 1;
            hasSwitchedSlide.current = true;
            setIndex((cur) => (cur + 1) % count);
          },
        },
      );
      if (isPaused) tween.pause();
      progressTweenRef.current = tween;

      return () => {
        tween.kill();
      };
    },
    { scope: stageRef, dependencies: [active, count] },
  );

  useEffect(() => {
    const tween = progressTweenRef.current;
    if (!tween) return;
    if (isPaused) tween.pause();
    else tween.play();
  }, [isPaused]);

  if (!product) return null;

  const versions = orderVariantsForDisplay(product.variants ?? []);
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
      className="relative z-10 w-full bg-canvas px-4 pt-6 pb-10 motion-safe:-mt-[30svh] sm:px-8 sm:pt-8 sm:pb-12 lg:px-14 lg:pt-10 lg:pb-14 dark:bg-page"
    >
      {choice.sheet}

      {/* Compact framed UNZUR architectural showcase card with rounded corners on all 4 sides */}
      <div
        data-pieces-card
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
        className="relative mx-auto flex min-h-[440px] w-full max-w-[76rem] flex-col justify-between overflow-hidden rounded-[26px] border border-ink/14 bg-panel text-ink shadow-[0_24px_60px_-34px_rgba(27,68,255,0.22)] will-change-transform sm:min-h-[480px] sm:rounded-[32px] lg:min-h-[500px] lg:rounded-[38px] dark:border-white/10 dark:shadow-[0_28px_80px_-34px_rgba(27,68,255,0.35)] dark:backdrop-blur-md"
      >
        {/* Subtle UNZUR ambient backdrop (soft cobalt aura + faint architectural grid matching site aesthetic) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div data-pieces-backdrop className="absolute inset-0 will-change-transform">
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
                      className="scale-110 object-cover object-center opacity-[0.09] blur-3xl saturate-125 dark:opacity-20"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_52%_68%_at_76%_46%,rgba(27,68,255,0.09),transparent_72%)] dark:bg-[radial-gradient(ellipse_55%_72%_at_76%_46%,rgba(27,68,255,0.28),transparent_72%)]" />
                  )}
                </div>
              );
            })}
          </div>
          <div className="absolute inset-0 z-10 opacity-[0.22] [background-image:linear-gradient(to_right,rgba(27,68,255,0.1)_1px,transparent_1px),linear-gradient(to_bottom,rgba(27,68,255,0.1)_1px,transparent_1px)] [background-size:56px_56px] dark:opacity-[0.14] dark:[background-image:linear-gradient(to_right,rgba(167,182,255,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(167,182,255,0.22)_1px,transparent_1px)]" />
          <div className="absolute inset-0 z-10 bg-gradient-to-tr from-panel/90 via-transparent to-blue/[0.04] dark:from-transparent dark:via-transparent dark:to-blue/[0.08]" />
        </div>

        {/* Top campaign bar: section label on left, architectural 01 / 05 counter on right */}
        <div
          data-pieces-top
          className="relative z-20 flex w-full items-center justify-between gap-4 border-b border-ink/10 px-5 py-4 sm:px-8 sm:py-5 lg:px-10 dark:border-white/10"
        >
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="size-2 rounded-full bg-blue shadow-[0_0_10px_rgba(27,68,255,0.55)]" />
            <h2 id="pieces-title" className="eyebrow text-ink">
              {t.pieces.title}
            </h2>
            <span aria-hidden className="text-ink/30">
              ·
            </span>
            <span className="eyebrow text-muted">{plural(lang, t.pieces.count, count)}</span>
          </div>

          <p aria-live="polite" className="text-xs font-semibold tracking-[0.22em] text-ink tabular-nums sm:text-sm">
            <span data-pieces-counter className="inline-block">
              {counterCurrent}
            </span>
            <span className="mx-1.5 text-ink/30">/</span>
            <span className="text-muted">{counterTotal}</span>
          </p>
        </div>

        {/* Center stage: compact editorial copy on left, portrait-safe product showcase on right */}
        <div className="relative z-20 my-auto grid w-full items-center gap-5 px-5 py-5 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:px-10 lg:py-6">
          {/* Left: Editorial headline, description, price & CTAs */}
          <div ref={copyRef} className="order-2 lg:order-1 lg:col-span-7">
            <div data-pieces-copy className="flex flex-wrap items-center gap-2">
              <span
                lang={isFallback(lang, product.category.nameAr) ? "en" : undefined}
                className="eyebrow rounded-full border border-ink/15 bg-canvas/85 px-3 py-1 text-[0.62rem] text-ink backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              >
                {localized(lang, product.category.name, product.category.nameAr)}
              </span>
              {discountPct !== null && discountPct > 0 && (
                <span className="eyebrow rounded-full bg-blue px-2.5 py-1 text-[0.62rem] text-haze tabular-nums">
                  -{discountPct}%
                </span>
              )}
            </div>

            <Link href={url} data-pieces-copy className="group mt-3 block focus-visible:outline-offset-4">
              <h3
                lang="en"
                className="display text-[clamp(2rem,4.6vw,4.15rem)] leading-[0.92] text-ink transition-colors duration-300 group-hover:text-blue-deep dark:group-hover:text-pale"
              >
                {product.name}
              </h3>
            </Link>

            {short && (
              <p
                data-pieces-copy
                lang={product.shortDescriptionAr ? "ar" : "en"}
                className="mt-3 max-w-md text-start text-sm leading-relaxed text-muted sm:text-[0.95rem]"
              >
                <span dir="auto" data-nosnippet={noSnippet(short)}>
                  {short}
                </span>
              </p>
            )}

            {product.rating && (
              <Link
                data-pieces-copy
                href={`${url}#reviews`}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
              >
                <Stars value={product.rating.average} size="size-3.5" label={fmt(t.reviews.outOf, { rating: product.rating.average.toFixed(1) })} />
                <span className="tabular-nums">
                  {product.rating.average.toFixed(1)} · {plural(lang, t.reviews.count, product.rating.count)}
                </span>
              </Link>
            )}

            {/* Price + Direct Add + Product Details */}
            <div data-pieces-copy className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3.5">
              <p className="me-1.5 flex items-baseline gap-2 text-lg font-semibold text-ink tabular-nums sm:text-xl">
                <span>{from ? fmt(t.productPage.from, { price: priceText }) : priceText}</span>
                {was !== null && (
                  <span className="text-xs font-normal text-muted line-through sm:text-sm">
                    <span className="sr-only">{t.product.was} </span>
                    {formatPrice(was, lang)}
                  </span>
                )}
              </p>

              {soldOut ? (
                <span className="eyebrow rounded-full border border-ink/15 px-4 py-2 text-muted">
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
                  className="eyebrow inline-flex cursor-pointer items-center justify-center rounded-full bg-blue px-5 py-2.5 text-[0.7rem] text-haze transition-colors duration-300 hover:bg-blue-deep disabled:opacity-50"
                >
                  {add.isPending ? t.productPage.adding : `+ ${t.productPage.addToCart}`}
                </button>
              )}

              <Link
                href={url}
                className="eyebrow inline-flex items-center gap-2 rounded-full border border-ink/25 bg-canvas/70 px-5 py-2.5 text-[0.7rem] text-ink backdrop-blur-sm transition-colors duration-300 hover:border-blue hover:bg-blue hover:text-haze dark:border-white/20 dark:bg-white/[0.06] dark:hover:border-pale dark:hover:bg-pale dark:hover:text-night"
              >
                <span>{t.account.details}</span>
                <span aria-hidden>{t.common.arrow}</span>
              </Link>
            </div>

            {choosing && (
              <div role="group" aria-label={fmt(t.product.chooseFor, { name: product.name })} className="mt-3.5 flex flex-wrap gap-2">
                {versions.map((v) =>
                  isCustomVariant(v.attributes) ? (
                    <Link
                      key={v.id}
                      href={`${url}?customize=1`}
                      lang={isFallback(lang, v.nameAr) ? "en" : undefined}
                      aria-disabled={v.stock <= 0}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-blue/40 bg-blue/[0.08] px-3 py-1.5 text-xs font-medium text-blue backdrop-blur-sm transition-colors hover:border-blue hover:bg-blue hover:text-haze dark:border-pale/35 dark:bg-pale/10 dark:text-pale dark:hover:bg-pale dark:hover:text-night ${
                        v.stock <= 0 ? "pointer-events-none line-through opacity-40" : ""
                      }`}
                    >
                      <Image src={CUSTOMIZE_EYE_SRC} alt="" width={16} height={16} aria-hidden="true" className="size-4 shrink-0 object-contain" />
                      {localized(lang, v.name, v.nameAr)}
                    </Link>
                  ) : (
                    <button
                      key={v.id}
                      type="button"
                      lang={isFallback(lang, v.nameAr) ? "en" : undefined}
                      disabled={v.stock <= 0 || add.isPending}
                      onClick={(e) => addLine(v.id, e.currentTarget)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/20 bg-canvas/85 px-3 py-1.5 text-xs text-ink backdrop-blur-sm transition-colors hover:border-blue hover:bg-blue hover:text-haze disabled:pointer-events-none disabled:line-through disabled:opacity-40 dark:border-white/20 dark:bg-white/[0.06]"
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
                  ),
                )}
              </div>
            )}

            {add.isError && <p className="mt-3 text-xs text-red-600 dark:text-[#ff8f8a]">{errorMessage(add.error, t)}</p>}
          </div>

          {/* Right: Clickable compact portrait-proportioned lookbook photo stage with GSAP parallax + 3D tilt */}
          <div data-pieces-media className="order-1 will-change-transform lg:order-2 lg:col-span-5">
            <Link
              ref={mediaFrameRef}
              data-pieces-frame
              href={url}
              tabIndex={-1}
              aria-hidden
              className="group relative mx-auto block aspect-[4/5] w-full max-w-[14.5rem] overflow-hidden rounded-[20px] border border-ink/12 bg-canvas shadow-[0_18px_48px_-26px_rgba(27,68,255,0.28)] will-change-transform sm:max-w-[16.5rem] lg:ms-auto lg:me-0 lg:aspect-[5/6] lg:h-[clamp(17rem,36svh,21rem)] lg:w-auto lg:max-w-none dark:border-white/12 dark:bg-[#0d1230]/80"
            >
              {products.map((item, i) => {
                const isCurrent = i === active;
                return (
                  <div
                    key={item.id}
                    data-pieces-slide={i}
                    className={`absolute inset-0 will-change-transform ${
                      isCurrent ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0 transition-opacity duration-500"
                    }`}
                  >
                    {item.primaryImage ? (
                      <Image
                        src={item.primaryImage.url}
                        alt=""
                        fill
                        priority={i === 0}
                        sizes="(min-width: 1024px) 380px, (min-width: 640px) 300px, 72vw"
                        className="object-cover object-center transition-transform duration-[1.1s] ease-float group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_75%_65%_at_50%_38%,rgba(27,68,255,0.12),transparent_72%)] dark:bg-[radial-gradient(ellipse_75%_65%_at_50%_38%,rgba(27,68,255,0.34),transparent_72%)]">
                        <span
                          lang="en"
                          className="display text-[clamp(4.2rem,9vw,7.5rem)] leading-none text-soft transition-transform duration-[1.1s] ease-float select-none group-hover:scale-[1.06]"
                        >
                          {initials(item.name)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </Link>
          </div>
        </div>

        {/* Bottom campaign controls: GSAP-animated slide rail + prev/next arrows */}
        <div
          data-pieces-controls
          className="relative z-20 w-full px-5 pb-5 sm:px-8 sm:pb-7 lg:px-10 lg:pb-8"
        >
          {count > 1 && (
            <div className="flex flex-col gap-4 border-t border-ink/12 pt-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 dark:border-white/12">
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
                      <span aria-hidden className="relative block h-[2.5px] w-full overflow-hidden rounded-full bg-ink/14 dark:bg-white/15">
                        {isCurrent && (
                          <span
                            data-pieces-progress={i}
                            className="absolute inset-0 origin-left scale-x-0 rounded-full bg-blue shadow-[0_0_10px_rgba(27,68,255,0.65)] rtl:origin-right"
                          />
                        )}
                      </span>
                      <span className="mt-2 hidden items-baseline gap-2 sm:flex">
                        <span className={`text-[0.65rem] font-semibold tabular-nums ${isCurrent ? "text-blue dark:text-pale" : "text-muted"}`}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span
                          lang="en"
                          className={`truncate text-[0.72rem] font-semibold tracking-[0.06em] uppercase transition-colors ${
                            isCurrent ? "text-ink" : "text-muted group-hover:text-ink"
                          }`}
                        >
                          {item.name}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label={t.shop.prev}
                  className="grid size-10 cursor-pointer place-items-center rounded-full border border-ink/22 bg-canvas/80 text-ink backdrop-blur-sm transition-colors duration-300 hover:border-blue hover:bg-blue hover:text-haze sm:size-11 dark:border-white/20 dark:bg-white/[0.06] dark:hover:border-pale dark:hover:bg-pale dark:hover:text-night"
                >
                  <ChevronLeft className="size-4.5 rtl:rotate-180" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label={t.shop.next}
                  className="grid size-10 cursor-pointer place-items-center rounded-full border border-ink/22 bg-canvas/80 text-ink backdrop-blur-sm transition-colors duration-300 hover:border-blue hover:bg-blue hover:text-haze sm:size-11 dark:border-white/20 dark:bg-white/[0.06] dark:hover:border-pale dark:hover:bg-pale dark:hover:text-night"
                >
                  <ChevronRight className="size-4.5 rtl:rotate-180" aria-hidden />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
