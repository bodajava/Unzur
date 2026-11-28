"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EyeMorph } from "@/components/brand/eye-morph";
import { useCartDrawer } from "@/components/cart/cart-drawer-context";
import { useIsland } from "@/components/island/island-context";
import { useI18n } from "@/i18n/client";
import { fmt, isFallback, localized, plural } from "@/i18n/format";
import { useCartSummary } from "@/lib/api/hooks";
import type { CategoryNode } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const SPRING = { type: "spring", bounce: 0.22, duration: 0.6 } as const;

interface Item {
  key: string;
  label: string;
  lang?: string;
  /** Where it goes (links), or what it does (buttons). */
  href?: string;
  onClick?: () => void;
  /** Shown from this breakpoint up ("all" = always). */
  from: "all" | "sm" | "lg";
  icon?: ReactNode;
  cart?: boolean;
}

/**
 * The floating dock at the bottom of the screen once the header has scrolled
 * away: the logo (an eye that opens into UNZUR and back), the main links and
 * search / cart. A blue pill marks the current page and glides to whatever
 * the pointer is on, like a segmented control.
 */
export function Dock({
  categories,
  visible,
  onSearch,
  onMenu,
}: {
  categories: CategoryNode[];
  visible: boolean;
  onSearch: () => void;
  onMenu: () => void;
}) {
  const { lang, t, href } = useI18n();
  const pathname = usePathname();
  const { openCart } = useCartDrawer();
  const { data } = useCartSummary();
  const { show } = useIsland();
  const [hover, setHover] = useState<string | null>(null);
  const count = data?.itemCount ?? 0;

  const items: Item[] = [
    { key: "menu", label: t.nav.menu, onClick: onMenu, from: "all" },
    { key: "best", label: t.nav.bestSellers, href: href("/#pieces"), from: "lg" },
    ...categories.slice(0, 2).map(
      (c): Item => ({
        key: c.id,
        label: localized(lang, c.name, c.nameAr),
        lang: isFallback(lang, c.nameAr) ? "en" : undefined,
        href: href(`/category/${c.slug}`),
        from: "lg",
      }),
    ),
    { key: "account", label: t.nav.account, href: href("/account"), from: "sm" },
    {
      key: "search",
      label: t.nav.search,
      onClick: onSearch,
      from: "all",
      icon: (
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden className="sm:hidden">
          <circle cx="8.5" cy="8.5" r="6" stroke="currentColor" strokeWidth="1.9" />
          <path d="m13 13 5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      ),
    },
    { key: "cart", label: fmt(t.nav.cart, { count }), onClick: openCart, from: "all", cart: true },
  ];

  const activeKey = items.find((i) => i.href && !i.href.includes("#") && pathname.startsWith(i.href))?.key ?? null;
  const pill = hover ?? activeKey;

  return (
    <motion.div
      className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-3"
      initial={false}
      animate={visible ? { y: 0, opacity: 1, scale: 1 } : { y: 110, opacity: 0, scale: 0.92 }}
      transition={SPRING}
    >
      <nav
        aria-label={t.nav.dock}
        inert={!visible}
        onPointerLeave={() => setHover(null)}
        className={cn(
          "flex max-w-full items-center gap-0.5 rounded-full bg-glass p-1.5 text-ink ring-1 ring-ink/10 backdrop-blur-xl backdrop-saturate-150",
          "shadow-[0_18px_50px_-18px_rgba(27,68,255,0.45),0_2px_6px_-2px_rgba(5,6,15,0.12)]",
          visible && "pointer-events-auto",
        )}
      >
        <Link
          href={href("/")}
          aria-label={t.nav.homeLabel}
          onClick={() => show({ kind: "page", title: "UNZUR" })}
          className="grid h-10 place-items-center rounded-full px-3 transition-colors hover:bg-ink/6"
        >
          <EyeMorph className="h-[18px]" />
        </Link>
        <span aria-hidden className="mx-1 h-5 w-px bg-ink/15" />

        {items.map((item) => {
          const on = pill === item.key;
          const inner = (
            <>
              {on && (
                <motion.span
                  layoutId="dock-pill"
                  transition={SPRING}
                  className="absolute inset-0 rounded-full bg-blue shadow-[0_6px_20px_-6px_rgba(27,68,255,0.8)]"
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {item.icon}
                <span className={cn(item.icon && "max-sm:sr-only")}>{item.label}</span>
              </span>
            </>
          );
          const className = cn(
            "relative flex h-10 shrink-0 items-center rounded-full px-3.5 text-[14px] font-semibold whitespace-nowrap tabular-nums transition-colors duration-300 sm:px-4",
            on ? "text-haze" : "text-ink/75 hover:text-ink",
            item.from === "sm" && "max-sm:hidden",
            item.from === "lg" && "max-lg:hidden",
            item.key === "menu" && "lg:hidden",
          );
          const common = {
            onPointerEnter: () => setHover(item.key),
            onFocus: () => setHover(item.key),
            onBlur: () => setHover(null),
            className,
            lang: item.lang,
          };
          return item.href ? (
            <Link
              key={item.key}
              href={item.href}
              aria-current={activeKey === item.key ? "page" : undefined}
              onClick={() => show({ kind: "page", title: item.label })}
              {...common}
            >
              {inner}
            </Link>
          ) : (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-label={item.cart ? plural(lang, t.nav.cartLabel, count) : undefined}
              aria-haspopup={item.key === "menu" ? undefined : "dialog"}
              data-cart-target={item.cart ? true : undefined}
              {...common}
            >
              {inner}
            </button>
          );
        })}
      </nav>
    </motion.div>
  );
}
