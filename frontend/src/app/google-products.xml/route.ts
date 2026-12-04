import { getAllProductCards } from "@/lib/api/server";
import type { ProductCard } from "@/lib/api/types";
import { englishOnly } from "@/lib/seo";
import { site } from "@/lib/site";

/**
 * Google Merchant Center product feed (RSS 2.0 with the g: namespace).
 * Add https://unzur.net/google-products.xml as a scheduled feed in Merchant Center:
 * Google fetches it on its own, so new pieces, prices, photos and stock reach
 * Google Search and Shopping without anyone resubmitting anything. It is built
 * from the same cached catalog as the store, so a dashboard edit updates it at once.
 */

const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const money = (piasters: number) => `${(piasters / 100).toFixed(2)} ${site.currency}`;

function item(p: ProductCard): string | null {
  const image = p.primaryImage?.url;
  if (!image) return null; // Merchant Center rejects items without a photo
  // With versions, the cheapest one is the listed price (as on the product card).
  const options = p.variants?.length ? p.variants : [{ price: p.basePrice, salePrice: p.salePrice, stock: p.stock }];
  const cheapest = options.reduce((a, b) => ((b.salePrice ?? b.price) < (a.salePrice ?? a.price) ? b : a));
  const inStock = options.some((o) => o.stock > 0);
  const description =
    englishOnly(p.shortDescription) ?? `${p.name} by ${site.name}. Creative Decor cool Lighting, designed in Egypt.`;
  const fields = [
    ["g:id", p.id],
    ["g:title", p.name],
    ["g:description", description],
    ["g:link", `${site.url}/en/products/${p.slug}`],
    ["g:image_link", image],
    ["g:price", money(cheapest.price)],
    ...(cheapest.salePrice != null && cheapest.salePrice < cheapest.price ? [["g:sale_price", money(cheapest.salePrice)]] : []),
    ["g:availability", inStock ? "in_stock" : "out_of_stock"],
    ["g:condition", "new"],
    ["g:brand", p.brand?.name ?? site.name],
    ["g:product_type", p.category.name],
    // Handmade pieces have no barcode (GTIN/MPN).
    ["g:identifier_exists", "no"],
  ];
  return `<item>${fields.map(([k, v]) => `<${k}>${xml(String(v))}</${k}>`).join("")}</item>`;
}

export async function GET() {
  const products = await getAllProductCards();
  const items = products.map(item).filter(Boolean).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${xml(site.name)}</title>
<link>${site.url}/en</link>
<description>${xml(site.description)}</description>
${items}
</channel>
</rss>
`;
  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}
