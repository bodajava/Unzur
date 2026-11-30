import type { MetadataRoute } from "next";
import { localePath } from "@/i18n/config";
import { getAllProductSlugs, getCategories, getCategoryProductCount } from "@/lib/api/server";
import { site } from "@/lib/site";

type Entry = {
  path: string;
  changeFrequency: "daily" | "weekly";
  priority: number;
  lastModified?: string;
  /** Current photos for Google Images; a deleted piece takes its photo out with it. */
  images?: string[];
};

/** Every public page in both languages, each pointing at its translation (hreflang). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products] = await Promise.all([getCategories(), getAllProductSlugs()]);
  // Empty categories stay out until they have products (their pages are noindex meanwhile).
  const allCategories = categories.flatMap((c) => [c, ...c.children]);
  const counts = await Promise.all(allCategories.map((c) => getCategoryProductCount(c.slug)));
  const listedCategories = allCategories.filter((_, i) => counts[i] !== 0);
  const pages: Entry[] = [
    { path: "/", changeFrequency: "daily", priority: 1 },
    {
      path: "/shop",
      changeFrequency: "daily",
      priority: 0.9,
      images: products.flatMap((p) => (p.image ? [p.image] : [])),
    },
    { path: "/about", changeFrequency: "weekly", priority: 0.7 },
    { path: "/contact", changeFrequency: "weekly", priority: 0.5 },
    { path: "/track", changeFrequency: "weekly", priority: 0.3 },
    ...["returns", "shipping", "privacy", "terms"].map((s) => ({ path: `/legal/${s}`, changeFrequency: "weekly" as const, priority: 0.3 })),
    ...listedCategories.map((c) => ({ path: `/category/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({
      path: `/products/${p.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
      lastModified: p.createdAt,
      images: p.image ? [p.image] : [],
    })),
  ];

  // The storefront is served in English (/ar storefront URLs redirect to /en).
  return pages.map((page) => ({
    url: `${site.url}${localePath("en", page.path)}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
    ...(page.lastModified ? { lastModified: page.lastModified } : {}),
    ...(page.images?.length ? { images: page.images } : {}),
  }));
}
