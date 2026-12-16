"use client";

import { useI18n } from "@/i18n/client";
import { localized } from "@/i18n/format";
import { isLight } from "@/lib/colors";
import { findGlassColor, parseCustomChoice } from "@/lib/custom-option";

/**
 * Renders a cart or order line's `choice`.
 * Custom choices ("#259084 · 14×10 cm") display a live colored glass swatch,
 * Kazaloon glass name + code (when matched) or hex, and dimensions.
 */
export function ChoiceBadge({ choice, className = "" }: { choice: string; className?: string }) {
  const { lang } = useI18n();
  const custom = parseCustomChoice(choice);
  if (!custom) {
    return (
      <span dir="auto" className={className}>
        <bdi>{choice}</bdi>
      </span>
    );
  }
  const glass = findGlassColor(custom.color);
  const isWide = custom.widthCm > custom.heightCm;
  const isTall = custom.heightCm > custom.widthCm;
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
        className={`inline-block shrink-0 rounded-[3px] ${
          isWide ? "h-3 w-4" : isTall ? "h-4 w-3" : "size-3.5"
        } ${isLight(custom.color) ? "border border-ink/30" : "ring-1 ring-ink/15"}`}
        style={{ backgroundColor: custom.color }}
      />
      {glass ? (
        <span>
          <bdi>{localized(lang, glass.name, glass.nameAr)}</bdi>{" "}
          <span dir="ltr" className="font-mono text-[0.88em] opacity-75">
            ({glass.code})
          </span>
        </span>
      ) : (
        <span dir="ltr" className="font-mono text-[0.92em] uppercase">
          {custom.color}
        </span>
      )}
      <span aria-hidden className="opacity-45">
        ·
      </span>
      <span dir="ltr" className="tabular-nums">
        {custom.widthCm}×{custom.heightCm} cm
      </span>
    </span>
  );
}
