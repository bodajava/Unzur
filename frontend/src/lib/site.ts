/** Brand facts used across metadata, JSON-LD and the UI. */
export const site = {
  name: "UNZUR",
  nameAr: "أنظر",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  title: "UNZUR أنظر — Creative Decor cool Lighting",
  description:
    "Creative Decor cool Lighting by UNZUR. Pieces shaped by architecture and imagination: shop decor, lamps and lights made to be looked at.",
  descriptionAr:
    "أنظر: قطع أثاث وإضاءة متجرّدة في الفن، تستلهم أشكالها من العمارة والهندسة والخيال.",
  taglineAr: "انظر أو كُفّ عن النظر",
  locale: "en_US",
  /** Every spelling people type when they look for the brand (search engines match these). */
  alternateNames: ["أنظر", "انظر", "Unzur", "أنظر UNZUR", "UNZUR Egypt", "Unzor", "Anzur", "Onzur", "انضر", "أنضر", "انزور"],
  /** Official profiles, so search engines tie them to the site (Organization.sameAs). */
  sameAs: ["https://www.instagram.com/unzur.eg"],
  /** Public business defaults (overridden by Dashboard → Store settings when set). */
  email: "contact@unzur.net",
  phone: "+20 109 210 6797",
  currency: "EGP",
  /**
   * Delivery and returns as Google reads them (product structured data). Keep in
   * step with Merchant Center → Delivery and returns and with src/content/legal.ts.
   */
  commerce: {
    /** Flat fee shown to Google (EGP): the highest governorate fee, so it is never under the real one. */
    shippingFee: 120,
    handlingDays: { min: 0, max: 1 },
    transitDays: { min: 1, max: 7 },
    returnDays: 14,
  },
  /** The business address (the Central Bank of Egypt asks payment sites to show one). */
  address: {
    street: "77 El Horreya St, El Matareya",
    locality: "Cairo",
    region: "Cairo",
    country: "EG",
    countryName: "Egypt",
    /** One line for the footer and the contact page. */
    line: "77 El Horreya St, El Matareya, Cairo, Egypt",
    lineAr: "٧٧ ش الحرية، المطرية، القاهرة، مصر",
  },
  keywords: [
    "UNZUR",
    "UNZUR Egypt",
    "Creative Decor",
    "cool Lighting",
    "creative decor Egypt",
    "cool lighting Egypt",
    "lighting",
    "lamps",
    "lamps Egypt",
    "lighting Egypt",
    "home decor Egypt",
    "decor Cairo",
  ],
} as const;

export const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1").replace(/\/+$/, "");

/**
 * Where the server itself reaches the API. In production the browser calls
 * the API through this site (/api/v1 is proxied, see next.config.mjs) so the
 * session cookies stay first-party; server code skips that hop and goes to
 * API_ORIGIN directly. Without API_ORIGIN both use NEXT_PUBLIC_API_URL.
 */
export const serverApiUrl = process.env.API_ORIGIN
  ? `${process.env.API_ORIGIN.replace(/\/+$/, "")}/api/v1`
  : apiUrl;
