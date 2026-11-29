import type { PublicSettings } from "@/lib/api/types";
import { site } from "@/lib/site";

/** The store's public contact details, set in Dashboard → Store (empty ones are hidden). */
export interface ContactInfo {
  email: string | null;
  phone: string | null;
  /** tel: and wa.me links, from the same number */
  tel: string | null;
  whatsapp: string | null;
  instagram: string | null;
  /** "@unzur" */
  instagramHandle: string | null;
  /** The business address in Egypt, in English and Arabic (Arabic may be missing). */
  address: string;
  addressAr: string | null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function contactInfo(settings: PublicSettings): ContactInfo {
  const email = str(settings.contact_email);
  const phone = str(settings.whatsapp_number);
  const digits = phone?.replace(/[^\d+]/g, "") ?? null;
  // wa.me wants the international number without "+": 010… (Egypt) → 2010…
  const intl = digits ? digits.replace(/^\+/, "").replace(/^0(?=1)/, "20") : null;
  const instagram = str(settings.instagram_url);
  const handle = instagram?.match(/instagram\.com\/([A-Za-z0-9._]+)/)?.[1] ?? null;
  // From Dashboard → Store when set there; otherwise the address in site.ts.
  const address = str(settings.store_address);
  return {
    email,
    phone,
    tel: digits ? `tel:${digits}` : null,
    whatsapp: intl ? `https://wa.me/${intl}` : null,
    instagram,
    instagramHandle: handle ? `@${handle}` : null,
    address: address ?? site.address.line,
    addressAr: address ? str(settings.store_address_ar) : (str(settings.store_address_ar) ?? site.address.lineAr),
  };
}
