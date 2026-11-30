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
