import { isLight } from "@/lib/colors";
import { parseCustomChoice } from "@/lib/custom-option";

/**
 * Renders a cart or order line's `choice`.
 * Custom choices ("#1b44ff · 25×25 cm") display a live colored square swatch,
 * hex code, and square dimensions; standard size-chart choices render as text.
 */
export function ChoiceBadge({ choice, className = "" }: { choice: string; className?: string }) {
  const custom = parseCustomChoice(choice);
  if (!custom) {
    return (
      <span dir="auto" className={className}>
        <bdi>{choice}</bdi>
      </span>
    );
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 align-middle ${className}`}>
      {custom.chartLabel && (
        <>
          <bdi>{custom.chartLabel}</bdi>
          <span aria-hidden className="opacity-45">
            ·
          </span>
        </>
      )}
      <span
        aria-hidden
        className={`inline-block size-3.5 shrink-0 rounded-[3px] ${
          isLight(custom.color) ? "border border-ink/30" : "ring-1 ring-ink/15"
        }`}
        style={{ backgroundColor: custom.color }}
      />
      <span dir="ltr" className="font-mono text-[0.92em] uppercase">
        {custom.color}
      </span>
      <span aria-hidden className="opacity-45">
        ·
      </span>
      <span dir="ltr" className="tabular-nums">
        {custom.sizeCm}×{custom.sizeCm} cm
      </span>
    </span>
  );
}
