import { Collections } from "@/components/home/collections";
import { Concept } from "@/components/home/concept";
import { Hero } from "@/components/home/hero";
import { HomeShop } from "@/components/home/home-shop";
import { Pieces } from "@/components/home/pieces";
import { JsonLd } from "@/components/ui/json-ld";
import { localePath } from "@/i18n/config";
import { getDictionary, getLang } from "@/i18n/server";
import { getBestSellers, getCategories, getHomeShopProducts, getPublicSettings } from "@/lib/api/server";
import { FloatingGrids } from "@/components/layout/floating-grids";
import { Marquee } from "@/components/layout/marquee";
import { marqueeLines } from "@/lib/promo";
import { englishOnly, productPhotos } from "@/lib/seo";
import { site } from "@/lib/site";

export default async function HomePage() {
  const lang = await getLang();
  const [t, bestSellers, shopProducts, categories, settings] = await Promise.all([
    getDictionary(lang),
    getBestSellers(12),
    getHomeShopProducts(48),
    getCategories(),
    getPublicSettings(),
  ]);
  const band = marqueeLines(settings.marquee_bottom, lang, t.nav.marquee);
  // The hero is English on every page, so its words are too.
  const words = categories.length ? [...categories.map((c) => c.name), "Pieces"] : [];
  // Deduplicated products shown on the home page for structured data.
  const seenIds = new Set<string>();
  const products = [...bestSellers, ...shopProducts].filter((p) => {
    if (seenIds.has(p.id)) return false;
    seenIds.add(p.id);
    return true;
  });

  const egp = (piasters: number) => (piasters / 100).toFixed(2);
  const productEntries = products.map((p) => {
    const url = `${site.url}${localePath(lang, `/products/${p.slug}`)}`;
    const productId = `${url}#product`;
    const prices = p.variants?.length
      ? p.variants.map((v) => v.salePrice ?? v.price)
      : [p.salePrice ?? p.basePrice];
    const minPrice = egp(Math.min(...prices));
    const maxPrice = egp(Math.max(...prices));
    const inStock = p.variants?.length ? p.variants.some((v) => v.stock > 0) : p.stock > 0;
    const availability = `https://schema.org/${inStock ? "InStock" : "OutOfStock"}`;

    const offers =
      prices.length > 1
        ? {
            "@type": "AggregateOffer",
            priceCurrency: site.currency,
            lowPrice: minPrice,
            highPrice: maxPrice,
            offerCount: prices.length,
            availability,
            url,
          }
        : {
            "@type": "Offer",
            priceCurrency: site.currency,
            price: minPrice,
            availability,
            url,
          };

    const productNode = {
      "@type": "Product",
      "@id": productId,
      name: p.name,
      url,
      ...(p.primaryImage ? { image: p.primaryImage.url } : {}),
      description: englishOnly(p.shortDescription) ?? `${p.name} by UNZUR. Creative Decor cool Lighting.`,
      brand: { "@type": "Brand", name: p.brand?.name ?? site.name },
      offers,
    };

    const offerNode = {
      "@type": "Offer",
      "@id": `${url}#offer`,
      name: p.name,
      price: minPrice,
      priceCurrency: site.currency,
      availability,
      url,
      seller: { "@id": `${site.url}/#organization` },
      itemOffered: { "@id": productId },
    };

    return { p, url, productId, productNode, offerNode };
  });

  return (
    <>
      <JsonLd
        data={[
          // The photo Google may show next to the home page: a current piece (link previews keep the brand card).
          ...productPhotos(products, 1).map(({ url }) => ({
            "@type": "WebPage",
            "@id": `${site.url}${localePath(lang)}#webpage`,
            url: `${site.url}${localePath(lang)}`,
            primaryImageOfPage: { "@type": "ImageObject", url },
          })),
          {
            "@type": "ItemList",
            name: t.meta.bestSellersList,
            inLanguage: lang,
            itemListElement: productEntries.map(({ url }, i) => ({
              "@type": "ListItem",
              position: i + 1,
              // Summary-list format: url only (url and item together are invalid).
              url,
            })),
          },
          ...productEntries.map((e) => e.productNode),
          ...productEntries.map((e) => e.offerNode),
        ]}
      />
      <Hero words={words} />
      <div className="relative isolate z-10 overflow-x-clip bg-canvas motion-safe:-mt-[30svh] dark:bg-page">
        <FloatingGrids mode="scoped" />
        {bestSellers.length > 0 && <Pieces products={bestSellers} />}
        <HomeShop products={shopProducts} lang={lang} t={t} pullUp={bestSellers.length === 0} />
        {band && <Marquee items={band} tone="blue" />}
        <Concept />
        <Collections categories={categories} />
      </div>
    </>
  );
}
