"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatDate, formatDateTime } from "@/i18n/format";
import { marketingApi, useMessageChange, useMessages } from "@/lib/admin/api";
import { ADMIN_ROLES, type ContactMessage } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/api/hooks";
import { Check, Mail, MailOpen, MessageCircle, Reply, Trash2 } from "lucide-react";
import { Avatar, EmptyRow, PageTitle, Pager, Pill, Skeleton, TableCard } from "./ui";

/** Contact-form messages: unread first, with reply shortcuts (email, WhatsApp). */
export function MessagesInbox() {
  const { t } = useI18n();
  const tm = t.admin.messages;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const list = useMessages({ page, limit: 20, isRead: unreadOnly ? false : undefined, sort: "-createdAt" });
  const data = list.data;

  return (
    <div>
      <PageTitle>{tm.title}</PageTitle>
      {list.isError && <p className="mb-4 text-sm text-[#d1342f]">{errorMessage(list.error, t)}</p>}

      <TableCard
        title={unreadOnly ? tm.unread : tm.all}
        count={data?.meta.total}
        actions={
          <div role="tablist" aria-label={tm.title} className="ad-tabs">
            {[false, true].map((u) => (
              <button
                key={String(u)}
                type="button"
                role="tab"
                aria-selected={unreadOnly === u}
                onClick={() => {
                  setUnreadOnly(u);
                  setPage(1);
                }}
                className="ad-tab"
              >
                {u ? tm.unread : tm.all}
              </button>
            ))}
          </div>
        }
        footer={
          data && data.meta.totalPages > 1 ? (
            <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={setPage} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
          ) : undefined
        }
      >
        {!data ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyRow>{unreadOnly ? tm.emptyUnread : tm.empty}</EmptyRow>
        ) : (
          <ul className={`divide-y divide-ink/8 transition-opacity dark:divide-white/6 ${list.isFetching ? "opacity-70" : ""}`}>
            {data.items.map((m) => (
              <Message key={m.id} m={m} />
            ))}
          </ul>
        )}
      </TableCard>
    </div>
  );
}

function Message({ m }: { m: ContactMessage }) {
  const { lang, t } = useI18n();
  const tm = t.admin.messages;
  const { user } = useSession();
  const update = useMessageChange((body: { isRead?: boolean; replied?: boolean }) => marketingApi.updateMessage(m.id, body));
  const remove = useMessageChange(() => marketingApi.deleteMessage(m.id));
  const canDelete = !!user && ADMIN_ROLES.includes(user.role);
  const phone = m.phone?.replace(/[^\d+]/g, "");
  const subject = encodeURIComponent(`Re: ${m.subject ?? ""}`.trim());
  return (
    <li className={`relative px-5 py-4 transition-colors ${m.isRead ? "" : "bg-blue/[0.05] dark:bg-blue/10"}`}>
      {!m.isRead && <span aria-hidden className="absolute start-0 top-0 h-full w-[3px] bg-blue dark:bg-pale" />}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={m.name} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <span dir="auto">{m.name}</span>
              {!m.isRead && <Pill tone="accent">{tm.new}</Pill>}
            </p>
            <p dir="ltr" className="truncate text-xs text-muted rtl:text-right">
              {m.email}
              {m.phone && ` · ${m.phone}`}
            </p>
          </div>
        </div>
        <p className="text-xs text-muted tabular-nums">{formatDateTime(m.createdAt, lang)}</p>
      </div>
      <div className="mt-3 ps-11">
        <p dir="auto" className="text-sm font-semibold">
          {m.subject || <span className="text-muted">{tm.noSubject}</span>}
        </p>
        <p dir="auto" className="mt-1 text-sm whitespace-pre-line text-ink/85">
          {m.message}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a href={`mailto:${m.email}?subject=${subject}`} onClick={() => !m.isRead && update.mutate({ isRead: true })} className="ad-btn ad-btn-sm">
            <Reply className="size-3.5 rtl:-scale-x-100" aria-hidden /> {tm.reply}
          </a>
          {phone && (
            <a href={`https://wa.me/${phone.replace(/^\+/, "").replace(/^0/, "20")}`} target="_blank" rel="noopener noreferrer" className="ad-btn ad-btn-sm">
              <MessageCircle className="size-3.5" aria-hidden /> {tm.whatsapp}
            </a>
          )}
          <button type="button" disabled={update.isPending} onClick={() => update.mutate({ isRead: !m.isRead })} className="ad-btn ad-btn-sm">
            {m.isRead ? <Mail className="size-3.5" aria-hidden /> : <MailOpen className="size-3.5" aria-hidden />} {m.isRead ? tm.markUnread : tm.markRead}
          </button>
          {m.repliedAt ? (
            <Pill tone="success">{fmt(tm.replied, { date: formatDate(m.repliedAt, lang) })}</Pill>
          ) : (
            <button type="button" disabled={update.isPending} onClick={() => update.mutate({ replied: true })} className="ad-btn ad-btn-sm">
              <Check className="size-3.5" aria-hidden /> {tm.markReplied}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() => window.confirm(tm.confirmRemove) && remove.mutate(undefined)}
              className="ad-btn-ghost ms-auto text-xs text-[#b02a26] hover:text-[#b02a26] dark:text-[#ff8f8a]"
            >
              <Trash2 className="size-3.5" aria-hidden /> {tm.remove}
            </button>
          )}
        </div>
        {(update.isError || remove.isError) && <p className="mt-2 text-xs text-[#d1342f]">{errorMessage(update.error ?? remove.error, t)}</p>}
      </div>
    </li>
  );
}
