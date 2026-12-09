"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import {
  BarChart3,
  Bell,
  ChevronDown,
  ExternalLink,
  Eye,
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Store,
  Users2,
  X,
} from "lucide-react";
import { EyeMark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { useMessages } from "@/lib/admin/api";
import type { User } from "@/lib/api/types";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
interface NavItem {
  href: string;
  label: string;
  icon: Icon;
  exact?: boolean;
}

function useNav() {
  const { t, href } = useI18n();
  const pathname = usePathname() ?? "";
  const n = t.admin.nav;
  const main: NavItem[] = [
    { href: href("/admin"), label: n.overview, icon: LayoutGrid, exact: true },
    { href: href("/admin/orders"), label: n.orders, icon: ShoppingBag },
    { href: href("/admin/analytics"), label: n.analytics, icon: BarChart3 },
    { href: href("/admin/visitors"), label: n.visitors, icon: Eye },
    { href: href("/admin/products"), label: n.products, icon: Package },
    { href: href("/admin/customers"), label: n.customers, icon: Users2 },
    { href: href("/admin/messages"), label: n.messages, icon: Mail },
    { href: href("/admin/marketing"), label: n.marketing, icon: Megaphone },
    { href: href("/admin/catalog"), label: n.catalog, icon: Layers },
  ];
  const settings: NavItem = { href: href("/admin/store"), label: n.store, icon: Store };
  const active = (l: NavItem) => (l.exact ? pathname === l.href : pathname.startsWith(l.href));
  return { main, settings, active };
}

const initials = (u: User) =>
  ((u.firstName?.[0] ?? "") + (u.lastName?.[0] ?? "")).toUpperCase() || u.email[0].toUpperCase();

/**
 * The narrow rail at the reading edge: the eye mark, one icon per section, the
 * store settings and the person at the bottom. Labels show as tooltips and are
 * read out by screen readers.
 */
export function AdminRail({ user }: { user: User }) {
  const { t, href } = useI18n();
  const { main, settings, active } = useNav();

  const item = (l: NavItem) => {
    const on = active(l);
    const I = l.icon;
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-label={l.label}
        aria-current={on ? "page" : undefined}
        className={`rail-item group relative grid size-10 place-items-center rounded-xl transition-colors ${
          on ? "bg-haze text-blue shadow-sm dark:bg-blue dark:text-haze" : "text-haze/70 hover:bg-white/12 hover:text-haze dark:text-ink/70 dark:hover:bg-ink/10 dark:hover:text-ink"
        }`}
      >
        <I className="size-[18px]" aria-hidden />
        {on && <span aria-hidden className="absolute -end-[7px] top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-haze dark:bg-pale" />}
        <span role="tooltip" className="rail-tip">
          {l.label}
        </span>
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 start-0 z-40 hidden w-[4.5rem] flex-col items-center justify-between border-e border-white/10 bg-blue py-5 md:flex dark:border-ink/10 dark:bg-[#080a1c]">
      <div className="flex flex-col items-center gap-6">
        <Link href={href("/admin")} aria-label="UNZUR" className="grid size-10 place-items-center rounded-xl bg-haze/12 text-haze dark:bg-ink/10 dark:text-ink">
          <EyeMark idle className="w-6" />
        </Link>
        <nav aria-label={t.admin.nav.main} className="flex flex-col items-center gap-1.5">
          {main.map(item)}
        </nav>
      </div>
      <div className="flex flex-col items-center gap-3">
        {item(settings)}
        <span
          title={`${user.firstName} ${user.lastName}`.trim() || user.email}
          className="grid size-8 place-items-center rounded-full bg-haze text-[11px] font-semibold text-blue dark:bg-ink/15 dark:text-ink"
          lang="en"
        >
          {initials(user)}
        </span>
      </div>
    </aside>
  );
}

/** Unread contact messages, for the bell. */
function useUnread() {
  const q = useMessages({ page: 1, limit: 1, isRead: false });
  return q.data?.meta.total ?? 0;
}

/**
 * The bar across the top: search (orders), language, theme, the bell (unread
 * messages) and the person's menu. On phones it also opens the sections.
 */
export function AdminTopbar({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const { t, href } = useI18n();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const n = t.admin.nav;
  const { main, settings, active } = useNav();
  const unread = useUnread();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [q, setQ] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);
  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;

  // Close both menus on navigation (adjusting state during render, not in an effect)…
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setMenu(false);
    setAccount(false);
  }
  // …and the account menu on an outside click or Escape.
  useEffect(() => {
    if (!account) return;
    const onDown = (e: MouseEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setAccount(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAccount(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [account]);

  const search = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `${href("/admin/orders")}?q=${encodeURIComponent(term)}` : href("/admin/orders"));
  };

  const iconBtn =
    "relative grid size-9 place-items-center rounded-lg border border-ink/12 bg-panel text-ink/75 transition-colors hover:border-ink/25 hover:text-ink";

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-canvas/90 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" className={`${iconBtn} md:hidden`} aria-expanded={menu} aria-controls="admin-menu" aria-label={n.menu} onClick={() => setMenu((v) => !v)}>
          {menu ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
        </button>
        <Link href={href("/admin")} className="md:hidden" aria-label="UNZUR">
          <EyeMark idle className="w-7 text-ink" />
        </Link>

        <form role="search" onSubmit={search} className="relative hidden w-full max-w-sm sm:block">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={n.search}
            placeholder={n.searchHint}
            className="h-9 w-full rounded-lg border border-ink/12 bg-panel ps-9 pe-3 text-sm text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
          />
        </form>

        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          <LanguageSwitch className="nav-link hidden text-sm md:inline" />
          <ThemeToggle className="nav-link hidden text-sm md:inline-flex" />
          <Link href={href("/")} className={`${iconBtn} hidden lg:grid`} title={n.viewStore} aria-label={n.viewStore}>
            <ExternalLink className="size-4" aria-hidden />
          </Link>
          <Link
            href={href("/admin/messages")}
            className={iconBtn}
            aria-label={unread ? fmt(n.unread, { count: unread }) : n.noUnread}
            title={unread ? fmt(n.unread, { count: unread }) : n.noUnread}
          >
            <Bell className="size-4" aria-hidden />
            {unread > 0 && (
              <span aria-hidden className="absolute -end-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-blue px-1 text-[10px] font-semibold text-haze tabular-nums dark:bg-pale dark:text-night">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>

          <div ref={accountRef} className="relative">
            <button
              type="button"
              onClick={() => setAccount((v) => !v)}
              aria-expanded={account}
              aria-haspopup="menu"
              aria-label={n.account}
              className="flex items-center gap-2 rounded-lg py-1 ps-1 pe-2 transition-colors hover:bg-ink/6"
            >
              <span lang="en" className="grid size-8 place-items-center rounded-lg bg-blue text-xs font-semibold text-haze">
                {initials(user)}
              </span>
              <span className="hidden text-start leading-tight lg:block">
                <span className="block max-w-[10rem] truncate text-sm font-semibold">{name}</span>
                <span className="block text-xs text-muted">{t.admin.roles[user.role]}</span>
              </span>
              <ChevronDown className="size-3.5 text-muted" aria-hidden />
            </button>
            {account && (
              <div role="menu" className="absolute end-0 top-full mt-2 w-60 overflow-hidden rounded-xl border border-ink/12 bg-canvas shadow-xl">
                <div className="border-b border-ink/10 px-4 py-3">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  <p lang="en" className="truncate text-xs text-muted">
                    {user.email}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-3 text-sm md:hidden">
                  <LanguageSwitch />
                  <ThemeToggle />
                </div>
                <Link role="menuitem" href={href("/")} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-ink/6">
                  <ExternalLink className="size-4" aria-hidden /> {n.viewStore}
                </Link>
                <button role="menuitem" type="button" onClick={onSignOut} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-ink/6">
                  <LogOut className="size-4 rtl:-scale-x-100" aria-hidden /> {n.signOut}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {menu && (
        <nav id="admin-menu" aria-label={n.main} className="border-t border-ink/10 px-3 pt-2 pb-4 md:hidden">
          <form role="search" onSubmit={search} className="relative mb-2 sm:hidden">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={n.search}
              placeholder={n.searchHint}
              className="h-10 w-full rounded-lg border border-ink/12 bg-panel ps-9 pe-3 text-sm placeholder:text-muted focus:border-ink/40 focus:outline-none"
            />
          </form>
          {[...main, settings].map((l) => {
            const I = l.icon;
            const on = active(l);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-base ${on ? "bg-blue font-semibold text-haze" : "hover:bg-ink/6"}`}
              >
                <I className="size-[18px]" aria-hidden /> {l.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
