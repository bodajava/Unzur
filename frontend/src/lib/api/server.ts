import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { serverApiUrl as apiUrl } from "@/lib/site";
import type {
  ApiEnvelope,
  Brand,
  CategoryNode,
  Paginated,
  ProductCard,
  ProductDetail,
  ProductQuery,
  PublicSettings,
  ReviewPage,
} from "./types";

/**
 * Server-side reads for public pages. Results are cached (Cache Components)
 * so pages are prerendered with real data, which is what search engines see.
 *
 * The API sometimes stalls (a request can hang for over a minute). A failed
 * read must never blank the store ("0 pieces", no categories in the menu):
 *   1. each read is tried twice, a few seconds each (`get`);
 *   2. if both fail, the last good answer is served again (`remembered`),
 *      kept for one minute only (RETRY) so it is refreshed as soon as the
 *      API answers. Good answers are kept in memory and in a file in
 *      .next/cache, so a server that just started (or another of the site's
 *      processes) still has the copy the build fetched;
 *   3. only with no good answer anywhere is the empty fallback used (also
 *      for a minute); a product or category page throws instead, so Next.js
 *      keeps the last good page rather than showing "not found".
 * Shorter lifetimes than RETRY would turn the data into a request-time "dynamic hole".
 */
const RETRY = { stale: 60, revalidate: 60, expire: 60 * 60 * 24 * 30 } as const;

/**
 * How long a page built from these reads may still be served while a fresh
 * copy is made in the background. The built-in "minutes" and "hours" profiles
 * expire after an hour or a day; once a page is expired Next.js must render
 * it during the request, with nothing to fall back on. On Hostinger that
 * request-time render of the home page failed and answered 500 until the
 * next deploy (2026-12-13, twice). With a long expiry the last good page is
 * always there to serve, and refreshing it happens after the response.
 * Dashboard edits still show at once: /api/revalidate expires their tags.
 */
const KEEP = 60 * 60 * 24 * 30;
const MINUTES = { stale: 300, revalidate: 60, expire: KEEP } as const;
const HOURS = { stale: 300, revalidate: 3600, expire: KEEP } as const;

class NotFoundError extends Error {}

/**
 * True while `next build` prerenders pages. If the API can't be reached then
 * (first deploy, DNS or TLS not ready yet), a single page must not fail the
 * whole build: it is rendered empty and refreshed within a minute (RETRY).
 */
const building = process.env.NEXT_PHASE === "phase-production-build";

/**
 * A slow or restarting API must not hang a page (a crawler waiting on
 * /sitemap.xml got a 500 after ~5 s): each attempt gives up after this long.
 */
const API_TIMEOUT_MS = 4_000;

async function getOnce<T>(path: string): Promise<T> {
  const res = await fetch(`${apiUrl}${path}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  if (res.status === 404) throw new NotFoundError(path);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  const envelope = (await res.json()) as ApiEnvelope<T> | null;
  if (!envelope || envelope.success === false || envelope.data === undefined) {
    throw new Error(`${path} -> invalid API envelope`);
  }
  return envelope.data;
}

/** A stalled request usually goes through on a second try (a fresh connection). */
async function get<T>(path: string): Promise<T> {
  try {
    return await getOnce<T>(path);
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    return getOnce<T>(path);
  }
}

/**
 * Runs background disk persistence outside any active Next.js prerender /
 * "use cache" AsyncLocalStorage context so it can never trigger dynamic
 * bailouts or abort a prerender. Captured at module load (no active render).
 */
const outsideRender = AsyncLocalStorage.snapshot();

/** The last good answer per read: bounded in memory, and on disk for restarts and other workers. */
const MAX_LAST_GOOD = 200;
const lastGood = new Map<string, unknown>();
const LAST_GOOD_DIR = join(process.cwd(), ".next", "cache", "unzur-last-good");
let diskSeq = 0;

function setLastGood(key: string, data: unknown): void {
  if (lastGood.has(key)) lastGood.delete(key);
  lastGood.set(key, data);
  while (lastGood.size > MAX_LAST_GOOD) {
    const oldest = lastGood.keys().next().value;
    if (oldest === undefined) break;
    lastGood.delete(oldest);
  }
}

/** One file per read, so the build's parallel workers never overwrite each other. */
const fileOf = (key: string) => join(LAST_GOOD_DIR, `${createHash("sha1").update(key).digest("hex")}.json`);

/** The saved answer, or undefined (no file, or a broken one). */
async function diskCopy(key: string): Promise<{ data: unknown } | undefined> {
  try {
    return { data: JSON.parse(await readFile(fileOf(key), "utf8")) as unknown };
  } catch {
    return undefined;
  }
}

/** Saves one answer (written whole, then renamed, so a reader never sees half a file). */
function saveToDisk(key: string, data: unknown): void {
  const seq = ++diskSeq;
  outsideRender(() => {
    void (async () => {
      const tmp = `${fileOf(key)}.${process.pid}.${seq}.tmp`;
      try {
        await mkdir(LAST_GOOD_DIR, { recursive: true });
        await writeFile(tmp, JSON.stringify(data));
        await rename(tmp, fileOf(key));
      } catch {
        await unlink(tmp).catch(() => {});
        /* a read-only disk only loses the restart copy */
      }
    })();
  });
}

/** The built-in cache profiles these reads use for a good answer. */
type Life = "minutes" | "hours";

/**
 * Runs `load` inside a "use cache" read. Success: cached for `life` and
 * remembered (memory and disk). Failure: the remembered answer, cached for a
 * minute only; without one, `fallback()` (a `strict` read throws at run time
 * instead, so Next.js keeps the last good page). NotFoundError goes to
 * `onNotFound` when given.
 */
async function remembered<T>(
  key: string,
  life: Life,
  load: () => Promise<T>,
  fallback: () => T,
  onNotFound?: () => T,
  strict = false,
  persistToDisk = true,
): Promise<T> {
  try {
    const data = await load();
    const before = lastGood.get(key);
    setLastGood(key, data);
    if (persistToDisk && JSON.stringify(before) !== JSON.stringify(data)) saveToDisk(key, data);
    cacheLife(life === "hours" ? HOURS : MINUTES);
    return data;
  } catch (error) {
    cacheLife(RETRY);
    if (error instanceof NotFoundError && onNotFound) return onNotFound();
    if (lastGood.has(key)) return lastGood.get(key) as T;
    if (persistToDisk) {
      const saved = await diskCopy(key);
      if (saved) {
        setLastGood(key, saved.data);
        return saved.data as T;
      }
    }
    if (strict && !building) throw error;
    return fallback();
  }
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") out.set(k, String(v));
  const str = out.toString();
  return str ? `?${str}` : "";
}

export async function getCategories(): Promise<CategoryNode[]> {
  "use cache";
  cacheTag("categories");
  return remembered("categories", "hours", () => get<CategoryNode[]>("/categories"), () => []);
}

/** Best sellers for the home page: ONLY products the admin picked as Best Sellers (isFeatured=true). */
export async function getBestSellers(limit = 12): Promise<ProductCard[]> {
  "use cache";
  cacheTag("products");
  return remembered(
    `best:${limit}`,
    "minutes",
    async () => (await get<Paginated<ProductCard>>(`/products?isFeatured=true&limit=${limit}&sort=-createdAt`)).items,
    () => [],
  );
}

/** Shop grid for the home page: products the admin turned "Show in Shop" on for (isActive && showInShop). */
export async function getHomeShopProducts(limit = 48): Promise<ProductCard[]> {
  "use cache";
  cacheTag("products");
  return remembered(
    `home-shop:${limit}`,
    "minutes",
    async () => (await get<Paginated<ProductCard>>(`/products?showInShop=true&limit=${limit}&sort=-createdAt`)).items,
    () => [],
  );
}

/** Every public product slug, with its main photo and last edit (sitemap). */
export async function getAllProductSlugs(): Promise<{ slug: string; createdAt: string; updatedAt?: string; image?: string }[]> {
  "use cache";
  cacheTag("products");
  return remembered(
    "slugs",
    "hours",
    async () => {
      const out: { slug: string; createdAt: string; updatedAt?: string; image?: string }[] = [];
      for (let page = 1; page <= 50; page++) {
        const res = await get<Paginated<ProductCard>>(`/products?page=${page}&limit=100`);
        out.push(
          ...res.items.map((p) => ({ slug: p.slug, createdAt: p.createdAt, updatedAt: p.updatedAt, image: p.primaryImage?.url })),
        );
        if (!res.meta.hasNextPage) break;
      }
      return out;
    },
    () => [],
  );
}

/** Every public product as a card, for the Google product feed. */
export async function getAllProductCards(): Promise<ProductCard[]> {
  "use cache";
  cacheTag("products");
  return remembered(
    "all-cards",
    "hours",
    async () => {
      const out: ProductCard[] = [];
      for (let page = 1; page <= 50; page++) {
        const res = await get<Paginated<ProductCard>>(`/products?page=${page}&limit=100`);
        out.push(...res.items);
        if (!res.meta.hasNextPage) break;
      }
      return out;
    },
    () => [],
  );
}

/** One product page (by slug). null when it doesn't exist, so the page can call notFound(). */
export async function getProduct(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheTag("products", `product:${slug}`);
  return remembered<ProductDetail | null>(
    `product:${slug}`,
    "minutes",
    () => get<ProductDetail>(`/products/${encodeURIComponent(slug)}`),
    () => null,
    () => {
      lastGood.delete(`product:${slug}`);
      return null;
    },
    true,
  );
}

/** Product grid for shop / category pages. */
export async function getProducts(params: ProductQuery = {}): Promise<Paginated<ProductCard>> {
  "use cache";
  cacheTag("products");
  const limit = params.limit ?? 20;
  // Arbitrary search queries are unbounded: never fill .next/cache/unzur-last-good with them.
  const persistToDisk = !params.search;
  return remembered(
    `products:${query({ ...params })}`,
    "minutes",
    () => get<Paginated<ProductCard>>(`/products${query({ ...params })}`),
    () => ({
      items: [],
      meta: { total: 0, page: params.page ?? 1, limit, totalPages: 0, hasNextPage: false, hasPrevPage: false },
    }),
    undefined,
    false,
    persistToDisk,
  );
}

/**
 * How many products a category shows (subcategories included), or null when
 * the API can't be reached. An empty category page looks like a "soft 404"
 * to Google, so it is kept out of the index until it has products; null
 * (unknown) never hides a category.
 */
export async function getCategoryProductCount(slug: string): Promise<number | null> {
  "use cache";
  cacheTag("products", "categories");
  return remembered<number | null>(
    `count:${slug}`,
    "minutes",
    async () => (await get<Paginated<ProductCard>>(`/products${query({ category: slug, limit: 1 })}`)).meta.total,
    () => null,
  );
}

/** One category (by slug). null when it doesn't exist. */
export async function getCategory(slug: string): Promise<CategoryNode | null> {
  "use cache";
  cacheTag("categories");
  return remembered<CategoryNode | null>(
    `category:${slug}`,
    "hours",
    () => get<CategoryNode>(`/categories/${encodeURIComponent(slug)}`),
    () => null,
    () => {
      lastGood.delete(`category:${slug}`);
      return null;
    },
    true,
  );
}

export async function getBrands(): Promise<Brand[]> {
  "use cache";
  cacheTag("brands");
  return remembered("brands", "hours", () => get<Brand[]>("/brands"), () => []);
}

/** First page of approved reviews (for the product page and its JSON-LD rating). */
export async function getProductReviews(productId: string): Promise<ReviewPage | null> {
  "use cache";
  cacheTag("reviews", `reviews:${productId}`);
  return remembered<ReviewPage | null>(
    `reviews:${productId}`,
    "minutes",
    () => get<ReviewPage>(`/products/${encodeURIComponent(productId)}/reviews?limit=10`),
    () => null,
  );
}

export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag("settings");
  return remembered("settings", "hours", () => get<PublicSettings>("/settings/public"), () => ({}));
}
