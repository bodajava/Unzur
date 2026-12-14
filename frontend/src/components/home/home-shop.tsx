import Link from "next/link";
import { ProductGrid } from "@/components/shop/product-grid";
import { localePath, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { plural } from "@/i18n/format";
import type { ProductCard } from "@/lib/api/types";

/**
 * The Shop section directly under Best Sellers on the home page.
 * Reuses the exact same ProductGrid + ProductCard look as /en/shop (regular
 * multi-column grid, no horizontal scrolling).
 */
export function HomeShop({
  products,
  lang,
  t,
  pullUp = false,
}: {
  products: ProductCard[];
  lang: Locale;
  t: Dictionary;
  /** True when Best Sellers is hidden so Shop connects directly beneath the hero. */
  pullUp?: boolean;
}) {
  return (
    <section
      id="home-shop"
      aria-labelledby="home-shop-title"
      className={`relative z-10 bg-page px-6 py-20 sm:px-10 lg:px-14 lg:py-28 ${pullUp ? "motion-safe:-mt-[30svh]" : "border-t border-ink/10"}`}
    >
      <div className="mx-auto max-w-[90rem]">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="eyebrow text-muted">{plural(lang, t.pieces.count, products.length)}</p>
            <h2 id="home-shop-title" className="display mt-3 text-[clamp(2.4rem,5.2vw,5rem)]">
              {t.shop.title}
            </h2>
          </div>
          <Link href={localePath(lang, "/shop")} className="nav-link mb-2 shrink-0">
            {t.pieces.shopAll} {t.common.arrow}
          </Link>
        </div>

        <div className="mt-12 lg:mt-14">
          {products.length ? (
            <ProductGrid products={products} priorityCount={0} />
          ) : (
            <p className="text-muted">{t.pieces.empty}</p>
          )}
        </div>
      </div>
    </section>
  );
}
