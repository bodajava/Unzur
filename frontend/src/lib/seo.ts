import type { ProductCard } from "@/lib/api/types";

const ARABIC = /[؀-ۿ]/;

/**
 * Search results are English only. Product copy is often typed in Arabic, even
 * in the English fields, so check the text itself: Arabic (or empty) gives undefined.
 */
export function englishOnly(text?: string | null): string | undefined {
  const value = text?.replace(/\s+/g, " ").trim();
  return value && !ARABIC.test(value) ? value : undefined;
}

/**
 * For `data-nosnippet`: Arabic text stays on the page, but Google doesn't quote
 * it under the link. Google reads the attribute on div, span and section only.
 */
export function noSnippet(text?: string | null): "" | undefined {
  return text && ARABIC.test(text) ? "" : undefined;
}

/** Shortens copy for a search description: ends on a full sentence if one fits, otherwise on a whole word. */
export function clip(text: string, max = 120): string {
  if (text.length <= max) return /[.!?]$/.test(text) ? text : `${text}.`;
  const cut = text.slice(0, max + 1);
  const sentence = cut.match(/^.*[.!?](?=\s)/)?.[0];
  if (sentence && sentence.length >= 40) return sentence;
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:–—-]+$/, "")}…`;
}

/**
 * The photos a listing page offers Google (and link previews): its current
 * products' own photos, so they change with the dashboard. Without them Google
 * picks a photo itself and can keep one from a product that is long gone.
 */
export function productPhotos(products: ProductCard[], max = 4): { url: string; alt: string }[] {
  return products
    .flatMap((p) => (p.primaryImage ? [{ url: p.primaryImage.url, alt: p.primaryImage.altText ?? p.name }] : []))
    .slice(0, max);
}
