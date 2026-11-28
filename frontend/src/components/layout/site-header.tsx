"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCartSummary } from "@/lib/api/hooks";
import type { CategoryNode } from "@/lib/api/types";
import { lockScroll } from "@/lib/motion/scroll-state";
import { Logo } from "@/components/brand/logo";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { useCartDrawer } from "@/components/cart/cart-drawer-context";
import { useIsland } from "@/components/island/island-context";
import { Notch } from "@/components/island/notch";
import { Dock } from "./dock";
import { useI18n } from "@/i18n/client";
import { fmt, isFallback, localized, plural } from "@/i18n/format";
import { Marquee } from "./marquee";
import { MobileMenu } from "./mobile-menu";
import { SearchPanel } from "./search-panel";

gsap.registerPlugin(ScrollTrigger, useGSAP);

function CartLink() {
  const { lang, t } = useI18n();
  const { openCart } = useCartDrawer();
  const { data } = useCartSummary();
  const count = data?.itemCount ?? 0;
  return (
    <button
      type="button"
      onClick={openCart}
      aria-haspopup="dialog"
      data-cart-target
      className="nav-link inline-block whitespace-nowrap tabular-nums"
      aria-label={plural(lang, t.nav.cartLabel, count)}
    >
      {fmt(t.nav.cart, { count })}
    </button>
  );
}

/** `marquee`: the lines of the top strip (from the dashboard), or null to hide it. */
export function SiteHeader({ categories, marquee }: { categories: CategoryNode[]; marquee: string[] | null }) {
  const { lang, t, href } = useI18n();
  const ref = useRef<HTMLElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tone, setTone] = useState<"auto" | "light" | "blue">("auto");
  const pathname = usePathname();
  const topCategories = categories.slice(0, 2);
  const { docked, setDocked } = useIsland();

  // The header belongs to the first screen. Past it, the header slides away
  // and the dock (bottom) and the notch (top) take over; back up, it returns.
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      setDocked(window.scrollY > Math.max(220, window.innerHeight * 0.55));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname, setDocked]);

  useGSAP(
    () => {
      gsap.to(ref.current, { yPercent: docked ? -130 : 0, duration: 0.6, ease: "power3.out", overwrite: true });
    },
    { scope: ref, dependencies: [docked] },
  );

  // Lets other floating buttons (the prize wheel) make room for the dock.
  useEffect(() => {
    document.documentElement.dataset.dock = docked ? "on" : "off";
  }, [docked]);

  // Like Apple's glass, the bar adapts to what is under it: clear with light
  // text over the blue hero, tinted with blue text over the light sections.
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const bar = ref.current;
      if (!bar) return;
      const line = bar.getBoundingClientRect().bottom - 8;
      const overBlue = [...document.querySelectorAll<HTMLElement>("[data-header-tone='blue']")].some((el) => {
        const box = el.getBoundingClientRect();
        return box.top <= line && box.bottom >= line;
      });
      setTone(overBlue ? "blue" : "light");
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);

  const openSearch = () => {
    setSearchOpen(true);
    lockScroll(true);
  };
  const closeSearch = () => {
    setSearchOpen(false);
    lockScroll(false);
  };
  const toggleMenu = (open: boolean) => {
    setMenuOpen(open);
    lockScroll(open);
  };

  return (
    <>
      <header ref={ref} inert={docked} className="fixed inset-x-0 top-0 z-50 px-2.5 pt-2.5 sm:px-4 sm:pt-4">
        <LiquidGlass radius={14} tone={tone}>
          {marquee && <Marquee items={marquee} />}
          <nav aria-label={t.nav.main} className="grid h-14 grid-cols-[1fr_auto_1fr] items-center px-4 sm:h-16 sm:px-6">
            <div className="flex items-center gap-7">
              <button
                type="button"
                className="nav-link lg:hidden"
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                onClick={() => toggleMenu(true)}
              >
                {t.nav.menu}
              </button>
              <Link href={href("/#pieces")} className="nav-link hidden lg:inline">
                {t.nav.bestSellers}
              </Link>
              {topCategories.map((c) => (
                <Link key={c.id} href={href(`/category/${c.slug}`)} lang={isFallback(lang, c.nameAr) ? "en" : undefined} className="nav-link hidden lg:inline">
                  {localized(lang, c.name, c.nameAr)}
                </Link>
              ))}
            </div>

            <Link href={href("/")} aria-label={t.nav.homeLabel} className="block py-1">
              <Logo idle className="block h-7 w-auto sm:h-8" />
            </Link>

            <div className="flex items-center justify-end gap-5 sm:gap-6 xl:gap-7">
              <Link href={href("/account")} className="nav-link hidden lg:inline">
                {t.nav.account}
              </Link>
              <button type="button" className="nav-link hidden sm:inline" onClick={openSearch}>
                {t.nav.search}
              </button>
              <button type="button" className="nav-link sm:hidden" onClick={openSearch} aria-label={t.nav.search}>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
                  <circle cx="8.5" cy="8.5" r="6" stroke="currentColor" strokeWidth="1.8" />
                  <path d="m13 13 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
              <CartLink />
            </div>
          </nav>
        </LiquidGlass>
      </header>
      <Notch />
      <Dock categories={categories} visible={docked} onSearch={openSearch} onMenu={() => toggleMenu(true)} />
      <SearchPanel open={searchOpen} onClose={closeSearch} />
      <MobileMenu open={menuOpen} onClose={() => toggleMenu(false)} categories={categories} />
    </>
  );
}
