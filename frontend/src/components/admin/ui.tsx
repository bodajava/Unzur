import type { ReactNode } from "react";

/**
 * A card in the dashboard: a header row (title + actions) over a hairline,
 * then the content. Same surface in every section.
 */
export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    // min-w-0: inside a grid, a wide table must scroll in its panel, not stretch the page.
    <section className={`min-w-0 rounded-xl border border-ink/10 bg-panel p-4 sm:p-5 dark:border-white/8 ${className}`}>
      {(title || action) && (
        <div className="-mx-4 mb-4 flex min-h-8 items-center justify-between gap-4 border-b border-ink/10 px-4 pb-3 sm:-mx-5 sm:px-5 dark:border-white/8">
          {title && <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** The page's title row: the heading on one side, filters and actions on the other. */
export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-5">
      <h1 className="text-[clamp(1.6rem,2.6vw,2.1rem)] font-semibold tracking-tight [font-variation-settings:'wdth'_100,'wght'_650]">{children}</h1>
      {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
    </div>
  );
}

/** A small square button for a card's header (filters, more…). */
export function IconButton({ label, children, onClick }: { label: string; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-ink/8 hover:text-ink"
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-ink/8 ${className}`} />;
}

/**
 * A card that holds a list: header (title, a count, actions), an optional
 * toolbar row for search and filters, the table flush to the edges, and a
 * footer (paging). The reference layout for every list in the dashboard.
 */
export function TableCard({
  title,
  count,
  actions,
  toolbar,
  footer,
  children,
  className = "",
}: {
  title?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl border border-ink/10 bg-panel dark:border-white/8 ${className}`}>
      {(title || actions) && (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-3 dark:border-white/8">
          <div className="flex items-center gap-2">
            {title && <h2 className="text-sm font-semibold tracking-tight">{title}</h2>}
            {count !== undefined && count !== null && <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[11px] text-muted tabular-nums">{count}</span>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {toolbar && <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 px-5 py-3 dark:border-white/8">{toolbar}</div>}
      <div className="overflow-x-auto">{children}</div>
      {footer && <div className="border-t border-ink/10 px-5 py-3 dark:border-white/8">{footer}</div>}
    </section>
  );
}

/** Previous / next with "page / pages" between. */
export function Pager({
  page,
  pages,
  onPage,
  prev,
  next,
  label,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
  prev: string;
  next: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="ad-btn ad-btn-sm">
        {prev}
      </button>
      <span className="text-xs text-muted tabular-nums">
        {page} / {pages}
      </span>
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="ad-btn ad-btn-sm">
        {next}
      </button>
    </nav>
  );
}

/** An empty list: a quiet line in the middle of the card. */
export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-6 py-14 text-center text-sm text-muted">{children}</p>;
}

/** A person's initials on a tinted square (customers, staff). */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  const letters =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  return (
    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-lg border border-ink/10 bg-ink/6 text-[11px] font-semibold text-ink dark:border-white/10 ${className}`}>
      {letters}
    </span>
  );
}

export type Tone = "success" | "warning" | "danger" | "info" | "accent" | "muted";
const TONE: Record<Tone, string> = {
  success: "border-[#1f9d55]/30 bg-[#1f9d55]/10 text-[#16773f] dark:text-[#7ee2a8]",
  warning: "border-[#f5b301]/35 bg-[#f5b301]/10 text-[#a87900] dark:text-[#ffd45c]",
  danger: "border-[#d1342f]/30 bg-[#d1342f]/10 text-[#b02a26] dark:text-[#ff8f8a]",
  info: "border-[#0ea5b7]/30 bg-[#0ea5b7]/10 text-[#08788a] dark:text-[#6fe3f0]",
  accent: "border-blue/30 bg-blue/10 text-blue dark:bg-blue/20 dark:text-pale",
  muted: "border-ink/15 bg-ink/6 text-muted",
};

/** A rounded state label with a dot (visible, hidden, active, expired…). */
export function Pill({ tone = "muted", children, dot = true }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE[tone]}`}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** A thin bar with its number beside it (stock left, usage, share). */
export function Meter({ value, max, label, tone = "accent" }: { value: number; max: number; label: ReactNode; tone?: "accent" | "success" | "warning" | "danger" }) {
  const fill = { accent: "bg-blue dark:bg-pale", success: "bg-[#1f9d55]", warning: "bg-[#f5b301]", danger: "bg-[#d1342f]" }[tone];
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/10 sm:w-24" aria-hidden>
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${value > 0 ? Math.max(3, pct) : 0}%` }} />
      </div>
      <span className="text-xs whitespace-nowrap text-muted tabular-nums">{label}</span>
    </div>
  );
}
