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
