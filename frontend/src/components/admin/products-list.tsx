"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatPrice, localized, plural } from "@/i18n/format";
import { useAdminProducts, useToggleProductFlag } from "@/lib/admin/api";
import type { AdminProduct, AdminProductQuery } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import { useCategories } from "@/lib/api/hooks";
import { ChevronLeft, MoreHorizontal, Plus, Search } from "lucide-react";
import { EmptyRow, Meter, PageTitle, Pager, Pill, Skeleton, TableCard } from "./ui";

type Show = "all" | "visible" | "hidden" | "deleted";
const PAGE_SIZE = 20;

function readQuery(sp: URLSearchParams): { query: AdminProductQuery; show: Show } {
  const show = (["all", "visible", "hidden", "deleted"] as const).find((s) => s === sp.get("show")) ?? "all";
  const page = Number(sp.get("page"));
  return {
    show,
    query: {
      page: Number.isInteger(page) && page > 0 ? page : 1,
      limit: PAGE_SIZE,
      sort: "-createdAt",
      search: sp.get("q")?.trim() || undefined,
      category: sp.get("category") || undefined,
      isActive: show === "visible" ? true : show === "hidden" ? false : undefined,
      includeDeleted: show === "deleted" ? true : undefined,
    },
  };
}

function Thumb({ p }: { p: AdminProduct }) {
  const img = p.images.find((i) => i.isPrimary) ?? p.images[0];
  return (
    <div className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-ink/10 bg-canvas/70 dark:border-white/10">
      {img ? (
        <Image src={img.url} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        <span lang="en" className="display text-xs text-soft">
          {p.name.slice(0, 2)}
        </span>
      )}
    </div>
  );
}

function StockCell({ p, max }: { p: AdminProduct; max: number }) {
  const { lang, t } = useI18n();
  const s = p.stockStats;
  const tone = s.isOutOfStock ? "danger" : s.isLowStock ? "warning" : "success";
  const note = s.isOutOfStock ? t.admin.products.soldOut : s.isLowStock ? t.admin.products.lowStock : null;
  return (
    <div>
      <Meter value={s.totalStock} max={max} tone={tone} label={note ? `${s.totalStock} · ${note}` : s.totalStock} />
      {p.variants.length > 0 && <span className="mt-0.5 block text-[11px] text-muted">{plural(lang, t.admin.products.versions, p.variants.length)}</span>}
    </div>
  );
}

function State({ p }: { p: AdminProduct }) {
  const { t } = useI18n();
  const tp = t.admin.products;
  if (p.deletedAt) return <Pill tone="muted">{tp.deleted}</Pill>;
  return <Pill tone={p.isActive ? "success" : "muted"}>{p.isActive ? tp.visible : tp.hidden}</Pill>;
}

function FlagSwitch({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onToggle();
      }}
      className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-blue/40 focus-visible:outline-none disabled:cursor-wait disabled:opacity-50 ${
        checked ? "bg-blue" : "bg-ink/20 dark:bg-white/20"
      }`}
    >
      <span
        aria-hidden
        className={`block size-4 rounded-full bg-haze shadow-xs transition-transform ${
          checked ? "translate-x-4 rtl:-translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function ProductsList() {
  const { lang, t, href } = useI18n();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const sp = useSearchParams();
  const { query, show } = readQuery(new URLSearchParams(sp?.toString()));
  const products = useAdminProducts(query);
  const categories = useCategories();
  const toggleFlag = useToggleProductFlag();
  const [busyFlags, setBusyFlags] = useState<Set<string>>(() => new Set());
  const [pending, start] = useTransition();
  const [search, setSearch] = useState(sp?.get("q") ?? "");
  const uid = useId();
  const tp = t.admin.products;

  const flipFlag = (p: AdminProduct, field: "isFeatured" | "showInShop") => {
    const key = `${p.id}:${field}`;
    if (busyFlags.has(key)) return;
    setBusyFlags((prev) => new Set(prev).add(key));
    toggleFlag.mutate(
      { id: p.id, [field]: !p[field] },
      {
        onSettled: () =>
          setBusyFlags((prev) => {
            const next = new Set(prev);
            next.delete(key);
            return next;
          }),
      },
    );
  };

  const set = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp?.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    const s = next.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (search.trim() === (sp?.get("q") ?? "")) return;
    const timer = setTimeout(() => set({ q: search.trim() || undefined }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [search]);

  const data = products.data;
  // "Deleted" lists everything incl. deleted; show only the deleted ones there.
  const items = data ? (show === "deleted" ? data.items.filter((p) => p.deletedAt) : data.items) : [];
  const flatCategories = (categories.data ?? []).flatMap((c) => [c, ...c.children]);
  const priceText = (p: AdminProduct) => formatPrice(p.salePrice ?? p.basePrice, lang);

  const maxStock = Math.max(1, ...items.map((p) => p.stockStats.totalStock));
  const filtered = !!(query.search || query.category || show !== "all");

  return (
    <div>
      <PageTitle
        aside={
          <Link href={href("/admin/products/new")} className="ad-btn-primary">
            <Plus className="size-4" aria-hidden /> {tp.add}
          </Link>
        }
      >
        {tp.title}
      </PageTitle>

      {products.isError && <p className="mb-4 text-sm text-[#d1342f]">{errorMessage(products.error, t)}</p>}
      {toggleFlag.isError && <p className="mb-4 text-sm text-[#d1342f]">{errorMessage(toggleFlag.error, t)}</p>}

      <TableCard
        title={tp[show]}
        count={data ? (show === "deleted" ? items.length : data.meta.total) : undefined}
        actions={
          <div className="ad-tabs" role="radiogroup" aria-label={tp.show}>
            {(["all", "visible", "hidden", "deleted"] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={show === s} onClick={() => set({ show: s === "all" ? undefined : s })} className="ad-tab">
                {tp[s]}
              </button>
            ))}
          </div>
        }
        toolbar={
          <>
            <div className="relative min-w-[14rem] flex-1">
              <label htmlFor={`${uid}-q`} className="sr-only">
                {tp.searchLabel}
              </label>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input id={`${uid}-q`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tp.search} className="ad-input ps-9" />
            </div>
            <select aria-label={tp.col.category} value={query.category ?? ""} onChange={(e) => set({ category: e.target.value || undefined })} className="ad-select">
              <option value="">{tp.anyCategory}</option>
              {flatCategories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {localized(lang, c.name, c.nameAr)}
                </option>
              ))}
            </select>
            {data && <span className="ms-auto text-xs text-muted">{plural(lang, tp.count, show === "deleted" ? items.length : data.meta.total)}</span>}
          </>
        }
        footer={
          data && data.meta.totalPages > 1 ? (
            <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={(n) => set({ page: String(n) })} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
          ) : undefined
        }
      >
        <div className={`transition-opacity ${pending || products.isFetching ? "opacity-60" : ""}`}>
          {!data ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyRow>{filtered ? tp.empty : tp.none}</EmptyRow>
          ) : (
            <>
              <table className="ad-table hidden md:table">
                <thead>
                  <tr>
                    {[tp.col.product, tp.col.category, tp.col.price, tp.col.stock, tp.col.bestSellers, tp.col.shop, tp.col.state].map((h, i) => (
                      <th key={h} scope="col" className={i === 2 ? "text-end" : i === 4 || i === 5 ? "text-center" : undefined}>
                        {h}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">{tp.edit}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => {
                    const displayName = localized(lang, p.name, p.nameAr);
                    return (
                      <tr key={p.id} className="group cursor-pointer" onClick={() => router.push(href(`/admin/products/${p.id}`))}>
                        <td>
                          <div className="flex items-center gap-3">
                            <Thumb p={p} />
                            <div className="min-w-0">
                              <Link
                                href={href(`/admin/products/${p.id}`)}
                                className="block truncate font-medium transition-colors group-hover:text-blue dark:group-hover:text-pale"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {displayName}
                              </Link>
                              <span dir="ltr" className="font-mono text-[11px] text-muted">
                                {p.sku ?? "—"}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="text-muted">{localized(lang, p.category.name, p.category.nameAr)}</td>
                        <td className="text-end whitespace-nowrap tabular-nums">
                          <span className="font-semibold">{priceText(p)}</span>
                          {p.salePrice !== null && <span className="block text-xs text-muted line-through">{formatPrice(p.basePrice, lang)}</span>}
                        </td>
                        <td>
                          <StockCell p={p} max={maxStock} />
                        </td>
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          {p.deletedAt ? (
                            <span className="text-xs text-muted">—</span>
                          ) : (
                            <FlagSwitch
                              checked={p.isFeatured}
                              disabled={busyFlags.has(`${p.id}:isFeatured`)}
                              label={fmt(tp.toggleBestSeller, { name: displayName })}
                              onToggle={() => flipFlag(p, "isFeatured")}
                            />
                          )}
                        </td>
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          {p.deletedAt ? (
                            <span className="text-xs text-muted">—</span>
                          ) : (
                            <FlagSwitch
                              checked={p.showInShop}
                              disabled={busyFlags.has(`${p.id}:showInShop`)}
                              label={fmt(tp.toggleShop, { name: displayName })}
                              onToggle={() => flipFlag(p, "showInShop")}
                            />
                          )}
                        </td>
                        <td>
                          <State p={p} />
                        </td>
                        <td className="text-end">
                          <Link
                            href={href(`/admin/products/${p.id}`)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`${tp.edit}: ${displayName}`}
                            className="ad-btn-ghost size-7 px-0"
                          >
                            <MoreHorizontal className="size-4" aria-hidden />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ul className="divide-y divide-ink/8 md:hidden dark:divide-white/6">
                {items.map((p) => {
                  const displayName = localized(lang, p.name, p.nameAr);
                  return (
                    <li key={p.id} className="px-5 py-3.5">
                      <Link href={href(`/admin/products/${p.id}`)} className="flex items-center gap-3">
                        <Thumb p={p} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{displayName}</p>
                          <p className="mt-0.5 text-xs text-muted tabular-nums">
                            {priceText(p)} · {p.stockStats.totalStock}
                          </p>
                        </div>
                        <ChevronLeft className="size-4 shrink-0 text-muted ltr:rotate-180" aria-hidden />
                      </Link>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 ps-[3.25rem]">
                        <State p={p} />
                        {!p.deletedAt && (
                          <>
                            <span className="inline-flex items-center gap-2 text-xs text-muted">
                              <span>{tp.col.bestSellers}</span>
                              <FlagSwitch
                                checked={p.isFeatured}
                                disabled={busyFlags.has(`${p.id}:isFeatured`)}
                                label={fmt(tp.toggleBestSeller, { name: displayName })}
                                onToggle={() => flipFlag(p, "isFeatured")}
                              />
                            </span>
                            <span className="inline-flex items-center gap-2 text-xs text-muted">
                              <span>{tp.col.shop}</span>
                              <FlagSwitch
                                checked={p.showInShop}
                                disabled={busyFlags.has(`${p.id}:showInShop`)}
                                label={fmt(tp.toggleShop, { name: displayName })}
                                onToggle={() => flipFlag(p, "showInShop")}
                              />
                            </span>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </TableCard>
    </div>
  );
}
