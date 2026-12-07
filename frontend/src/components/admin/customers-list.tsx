"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatDate, formatPrice, plural } from "@/i18n/format";
import { useCustomers } from "@/lib/admin/api";
import { errorMessage } from "@/lib/api/errors";
import { ArrowUpRight, Search } from "lucide-react";
import { Avatar, EmptyRow, Meter, PageTitle, Pager, Pill, Skeleton, TableCard } from "./ui";

/** Everyone who bought something (with or without an account), biggest spenders first. */
export function CustomersList() {
  const { lang, t, href } = useI18n();
  const tc = t.admin.customers;
  const uid = useId();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const customers = useCustomers({ page, limit: 25, search: query || undefined });

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const data = customers.data;
  const pageOf = (identifier: string) => href(`/admin/customers/${encodeURIComponent(identifier)}`);

  const maxSpent = Math.max(1, ...(data?.items ?? []).map((c) => c.totalSpent));

  return (
    <div>
      <PageTitle aside={data && <p className="text-sm text-muted">{plural(lang, tc.count, data.meta.total)}</p>}>{tc.title}</PageTitle>
      {customers.isError && <p className="mb-4 text-sm text-[#d1342f]">{errorMessage(customers.error, t)}</p>}

      <TableCard
        title={tc.title}
        count={data?.meta.total}
        toolbar={
          <div className="relative w-full max-w-md">
            <label htmlFor={`${uid}-q`} className="sr-only">
              {tc.searchLabel}
            </label>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id={`${uid}-q`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tc.search} className="ad-input ps-9" />
          </div>
        }
        footer={
          data && data.meta.totalPages > 1 ? (
            <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={setPage} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
          ) : undefined
        }
      >
        <div className={`transition-opacity ${customers.isFetching ? "opacity-60" : ""}`}>
          {!data ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyRow>{query ? tc.empty : tc.none}</EmptyRow>
          ) : (
            <>
              <table className="ad-table hidden md:table">
                <thead>
                  <tr>
                    {[tc.col.customer, tc.col.orders, tc.col.spent, tc.col.last, tc.col.points].map((h, i) => (
                      <th key={i} scope="col" className={i === 1 ? "text-end" : undefined}>
                        {h}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">{tc.viewOrders}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.identifier} className="group">
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar name={c.name} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={pageOf(c.identifier)} className="font-medium transition-colors group-hover:text-blue dark:group-hover:text-pale">
                                {c.name}
                              </Link>
                              <Pill tone={c.isRegistered ? "accent" : "muted"} dot={false}>
                                {c.isRegistered ? tc.registered : tc.guest}
                              </Pill>
                            </div>
                            <span dir="ltr" className="block truncate text-xs text-muted rtl:text-right">
                              {c.email}
                              {c.phone && ` · ${c.phone}`}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="text-end tabular-nums">{c.ordersCount}</td>
                      <td>
                        <Meter value={c.totalSpent} max={maxSpent} label={<span className="font-semibold text-ink">{formatPrice(c.totalSpent, lang)}</span>} />
                      </td>
                      <td className="whitespace-nowrap text-muted">
                        {c.lastOrderAt ? formatDate(c.lastOrderAt, lang) : "—"}
                        <span className="block text-xs">{fmt(tc.since, { date: formatDate(c.firstSeenAt, lang) })}</span>
                      </td>
                      <td className="tabular-nums">{c.isRegistered ? c.loyaltyPoints : "—"}</td>
                      <td className="text-end">
                        <Link href={pageOf(c.identifier)} className="ad-btn ad-btn-sm">
                          {tc.viewOrders} <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-ink/8 md:hidden dark:divide-white/6">
                {data.items.map((c) => (
                  <li key={c.identifier}>
                    <Link href={pageOf(c.identifier)} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-ink/[0.035]">
                      <Avatar name={c.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="text-xs text-muted">
                          {c.isRegistered ? tc.registered : tc.guest} · {c.ordersCount} {tc.col.orders}
                        </p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">{formatPrice(c.totalSpent, lang)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </TableCard>
    </div>
  );
}
