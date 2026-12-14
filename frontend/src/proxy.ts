import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, LOCALE_COOKIE, locales, type Locale } from "@/i18n/config";

/** Picks a language from the saved choice, then the browser's Accept-Language. */
function preferredLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  const header = request.headers.get("accept-language") ?? "";
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      return { base: tag.toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);
  return ranked.find((r) => isLocale(r.base))?.base as Locale | undefined ?? defaultLocale;
}

/** The storefront speaks English (with Arabic touches); the dashboard (/en/admin, /ar/admin) keeps both. */
const STORE_LOCALE: Locale = "en";
const PRIVATE_SEGMENTS = new Set(["admin", "account", "cart", "checkout", "search"]);

/** True when an AI agent explicitly negotiates Markdown instead of HTML. */
function wantsMarkdown(request: NextRequest): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  return /\btext\/markdown\b/i.test(request.headers.get("accept") ?? "");
}

/**
 * Every page lives under /en or /ar. Storefront pages are always /en: an
 * /ar storefront link (old bookmarks, search results) moves there for good.
 * Paths without a language go to /en, or to the visitor's language for /admin.
 * Public storefront requests with `Accept: text/markdown` are rewritten to
 * a lightweight Markdown representation for AI agents.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first, second] = pathname.split("/");
  const hasLocale = locales.some((l) => l === first);
  const isAdmin = first === "admin" || (hasLocale && second === "admin");
  const isPrivate = PRIVATE_SEGMENTS.has(hasLocale ? (second ?? "") : (first ?? ""));

  if (!isPrivate && wantsMarkdown(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/api/markdown";
    url.search = `?path=${encodeURIComponent(pathname)}`;
    return NextResponse.rewrite(url);
  }

  if (hasLocale) {
    if (first === STORE_LOCALE || isAdmin) {
      if (isAdmin || isPrivate) return;
      // No Link header here: Next.js stores a cached page together with the
      // headers of the response that rendered it, so a header added in the
      // proxy was saved into the page and then added again on every refresh.
      // The home page's Link header grew each minute until LiteSpeed refused
      // the response with a 500 (2026-12-13/14). Only Vary, which is merged.
      const res = NextResponse.next();
      res.headers.append("Vary", "Accept");
      return res;
    }
    const url = request.nextUrl.clone();
    url.pathname = `/${STORE_LOCALE}${pathname.slice(first.length + 1)}`;
    return NextResponse.redirect(url, 308);
  }

  const url = request.nextUrl.clone();
  const lang = isAdmin ? preferredLocale(request) : STORE_LOCALE;
  url.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url, isAdmin ? 307 : 308);
}

export const config = {
  // Skip Next internals, files with an extension (icons, robots.txt, sitemap.xml…) and generated OG images.
  matcher: ["/((?!_next|api|opengraph-image|.*\\..*).*)"],
};
