"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt, formatDate, formatPrice } from "@/i18n/format";
import { marketingApi, useGiftCards, useMarketingChange } from "@/lib/admin/api";
import type { AdminGiftCard } from "@/lib/admin/types";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { MONEY, toPiasters } from "./money";
import { Plus } from "lucide-react";
import { EmptyRow, Meter, Pager, Pill, Skeleton, TableCard } from "./ui";

const field = "ad-input mt-1.5";

function IssueForm({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const tm = t.admin.marketing;
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [expires, setExpires] = useState("");
  const [bad, setBad] = useState(false);
  const issue = useMarketingChange("gift-cards", marketingApi.issueGiftCard);
  const serverErrors = issue.error instanceof ApiError && Array.isArray(issue.error.errors) ? (issue.error.errors as string[]) : [];
  return (
    <form
      noValidate
      className="rounded-xl border border-ink/10 bg-canvas/40 p-4 dark:border-white/8"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = MONEY.test(amount) && toPiasters(amount) >= 5000 && toPiasters(amount) <= 1_000_000;
        setBad(!ok);
        if (!ok) return;
        issue.mutate(
          {
            amountPiasters: toPiasters(amount),
            recipientEmail: recipient.trim() || undefined,
            message: message.trim() || undefined,
            expiresAt: expires ? `${expires}T23:59:59+02:00` : undefined,
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium text-muted">
          {tm.amount}
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" dir="ltr" aria-invalid={bad || undefined} className={`${field} rtl:text-right`} />
          <span className="mt-1 block text-xs font-normal text-muted">{tm.amountHint}</span>
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.expiresOn}
          <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.recipient}
          <input type="email" value={recipient} onChange={(e) => setRecipient(e.target.value)} dir="ltr" className={`${field} rtl:text-right`} />
        </label>
        <label className="text-xs font-medium text-muted">
          {tm.giftMessage}
          <input value={message} maxLength={300} onChange={(e) => setMessage(e.target.value)} className={field} />
        </label>
      </div>
      {issue.isError && <p lang={serverErrors.length ? "en" : undefined} className="mt-3 text-xs text-[#d1342f]">{serverErrors.length ? serverErrors.join(" · ") : errorMessage(issue.error, t)}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="ad-btn-ghost h-9 px-3.5">{tm.cancel}</button>
        <button type="submit" disabled={issue.isPending} className="ad-btn-primary">
          {issue.isPending ? tm.saving : tm.issue}
        </button>
      </div>
    </form>
  );
}

function Row({ card }: { card: AdminGiftCard }) {
  const { lang, t } = useI18n();
  const tm = t.admin.marketing;
  const toggle = useMarketingChange("gift-cards", () => marketingApi.updateGiftCard(card.id, { isActive: !card.isActive }));
  const unpaid = card.source === "PURCHASE" && card.paymentStatus !== "PAID";
  return (
    <tr>
      <td>
        <span dir="ltr" className="block font-mono font-semibold tracking-wide rtl:text-right">
          {card.code ?? <span className="font-sans text-xs font-normal text-muted">{tm.hiddenCode}</span>}
        </span>
        {card.recipientEmail && (
          <span dir="ltr" className="block max-w-56 truncate text-xs text-muted rtl:text-right">
            {card.recipientEmail}
          </span>
        )}
      </td>
      <td>
        <Pill tone={unpaid ? "warning" : card.isActive ? "success" : "muted"}>{unpaid ? tm.unpaid : card.isActive ? tm.active : tm.status.INACTIVE}</Pill>
      </td>
      <td>
        <Meter
          value={card.currentBalance}
          max={card.initialBalance}
          label={fmt(tm.balance, { balance: formatPrice(card.currentBalance, lang), initial: formatPrice(card.initialBalance, lang) })}
        />
      </td>
      <td className="text-xs text-muted">
        {card.source === "ADMIN" ? tm.fromAdmin : tm.fromPurchase}
        {card.expiresAt && (
          <span className="block tabular-nums">
            {tm.expires} {formatDate(card.expiresAt, lang)}
          </span>
        )}
      </td>
      <td className="text-end">
        {!unpaid && (
          <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate(undefined)} className="ad-btn ad-btn-sm">
            {card.isActive ? tm.switchOff : tm.switchOn}
          </button>
        )}
        {toggle.isError && <p className="mt-1 text-xs text-[#d1342f]">{errorMessage(toggle.error, t)}</p>}
      </td>
    </tr>
  );
}

export function GiftCardsManager() {
  const { t } = useI18n();
  const tm = t.admin.marketing;
  const [page, setPage] = useState(1);
  const [issuing, setIssuing] = useState(false);
  const cards = useGiftCards({ page, limit: 20, sort: "-createdAt" });
  const data = cards.data;
  return (
    <TableCard
      title={tm.giftCards}
      count={data?.meta.total}
      actions={
        !issuing && (
          <button type="button" onClick={() => setIssuing(true)} className="ad-btn ad-btn-sm">
            <Plus className="size-3.5" aria-hidden /> {tm.issue}
          </button>
        )
      }
      toolbar={<p className="text-xs text-muted">{tm.giftCardsHint}</p>}
      footer={
        data && data.meta.totalPages > 1 ? (
          <Pager page={data.meta.page} pages={data.meta.totalPages} onPage={setPage} prev={t.shop.prev} next={t.shop.next} label={t.shop.pagination} />
        ) : undefined
      }
    >
      {(issuing || cards.isError) && (
        <div className="space-y-3 border-b border-ink/10 p-5 dark:border-white/8">
          {issuing && <IssueForm onDone={() => setIssuing(false)} />}
          {cards.isError && <p className="text-sm text-[#d1342f]">{errorMessage(cards.error, t)}</p>}
        </div>
      )}
      {!data ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : data.items.length === 0 ? (
        <EmptyRow>{tm.noGiftCards}</EmptyRow>
      ) : (
        <table className="ad-table min-w-[44rem]">
          <thead>
            <tr>
              <th scope="col">{tm.col.code}</th>
              <th scope="col">{tm.col.status}</th>
              <th scope="col">{tm.col.balance}</th>
              <th scope="col">{tm.col.source}</th>
              <th scope="col">
                <span className="sr-only">{tm.switchOff}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((c) => (
              <Row key={`${c.id}-${c.isActive}`} card={c} />
            ))}
          </tbody>
        </table>
      )}
    </TableCard>
  );
}
