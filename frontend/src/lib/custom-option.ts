/**
 * Shared helpers for "Customize" product variants (customer-picked Kazaloon stained-glass
 * color + custom width × height dimensions in cm) across the Admin Dashboard,
 * Storefront, Cart, Checkout, and Orders.
 */

export const MIN_CUSTOM_SIZE_CM = 5;
export const MAX_CUSTOM_SIZE_CM = 200;
export const MAX_CUSTOM_SIZES = 12;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DIMENSIONS_CM = /^(\d{1,3})\s*[×xX]\s*(\d{1,3})\s*cm$/i;

export interface CustomSizeOption {
  /** Width in centimeters. */
  widthCm: number;
  /** Height in centimeters (equals widthCm for squares). */
  heightCm: number;
  /** Mirror of widthCm when square, kept for backward compatibility. */
  sizeCm?: number;
  label: string;
  labelAr?: string;
  /** Friendly shape/dimension note shown on the product page. */
  hint?: string;
  hintAr?: string;
  /** Optional per-size price in piasters; omitted uses the Customize variant price. */
  price?: number;
}

export interface CustomGlassColor {
  code: string;
  hex: string;
  name: string;
  nameAr: string;
}

export interface ParsedCustomChoice {
  color: string;
  widthCm: number;
  heightCm: number;
  chartLabel?: string;
}

/** Default UNZUR Customize dimensions: 10×10, 14×10, and 22×22 cm. */
export const DEFAULT_CUSTOM_SIZES: readonly CustomSizeOption[] = [
  { widthCm: 10, heightCm: 10, sizeCm: 10, label: "Small", labelAr: "صغير", hint: "Square · 10 × 10 cm", hintAr: "مربع · 10 × 10 سم" },
  { widthCm: 14, heightCm: 10, label: "Medium", labelAr: "وسط", hint: "Wide · 14 × 10 cm", hintAr: "مستطيل · 14 × 10 سم" },
  { widthCm: 22, heightCm: 22, sizeCm: 22, label: "Large", labelAr: "كبير", hint: "Statement · 22 × 22 cm", hintAr: "مربع كبير · 22 × 22 سم" },
];

/**
 * The 8 UNZUR Crystal Stained Glass shades available for custom pieces.
 * Hex values are sampled directly from the studio glass tiles.
 */
export const CUSTOM_COLOR_PRESETS: readonly CustomGlassColor[] = [
  { code: "HPF041", hex: "#f2bfa9", name: "PINKY WINKY", nameAr: "PINKY WINKY" },
  { code: "HPF029", hex: "#fa7101", name: "MANGO TANGO", nameAr: "MANGO TANGO" },
  { code: "HPA022", hex: "#fbdf05", name: "LEMON SQUEEZY", nameAr: "LEMON SQUEEZY" },
  { code: "HP9202 F015", hex: "#7abb01", name: "LIMEY SLIMEY", nameAr: "LIMEY SLIMEY" },
  { code: "HPF054", hex: "#02ab9b", name: "MINTY FRESH", nameAr: "MINTY FRESH" },
  { code: "HP7503", hex: "#eab44a", name: "HONEY BUNNY", nameAr: "HONEY BUNNY" },
  { code: "HP1086", hex: "#0003c5", name: "SEA OCEAN", nameAr: "SEA OCEAN" },
  { code: "287-1", hex: "#81d5e6", name: "SKY HIGH", nameAr: "SKY HIGH" },
];

/** Earlier photo-sampled hexes mapped back to the same 8 shades for backward compatibility. */
const LEGACY_HEX_TO_CODE: Record<string, string> = {
  "#e6b1a5": "HPF041",
  "#dc750e": "HPF029",
  "#eacf0c": "HPA022",
  "#78a32a": "HP9202 F015",
  "#259084": "HPF054",
  "#d6a74e": "HP7503",
  "#021298": "HP1086",
  "#6babb8": "287-1",
};

/** Multi-spectrum conic gradient used for the Customize swatch circle. */
export const CUSTOM_WHEEL_BG =
  "conic-gradient(from 0deg, #f2bfa9, #fa7101, #fbdf05, #7abb01, #02ab9b, #81d5e6, #0003c5, #eab44a, #f2bfa9)";

export const customSizeKey = (s: Pick<CustomSizeOption, "widthCm" | "heightCm">) => `${s.widthCm}x${s.heightCm}`;

/** Looks up one of the 8 UNZUR stained glass presets by its hex code. */
export function findGlassColor(hex: string): CustomGlassColor | undefined {
  const lower = hex.trim().toLowerCase();
  const exact = CUSTOM_COLOR_PRESETS.find((c) => c.hex === lower);
  if (exact) return exact;
  const legacyCode = LEGACY_HEX_TO_CODE[lower];
  return legacyCode ? CUSTOM_COLOR_PRESETS.find((c) => c.code === legacyCode) : undefined;
}

function isValidCm(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_CUSTOM_SIZE_CM && value <= MAX_CUSTOM_SIZE_CM;
}

/** Detects the unmodified earlier 4-size default preset so existing products upgrade automatically to 10×10, 14×10, 22×22. */
function isLegacyDefaultSizes(sizes: CustomSizeOption[]): boolean {
  if (sizes.length !== 4) return false;
  const legacy: readonly [number, number, string][] = [
    [15, 15, "Mini"],
    [20, 20, "Small"],
    [25, 25, "Medium"],
    [30, 30, "Large"],
  ];
  return legacy.every(
    ([w, h, lbl], i) =>
      sizes[i].widthCm === w &&
      sizes[i].heightCm === h &&
      sizes[i].label === lbl &&
      sizes[i].price === undefined,
  );
}

export function isCustomVariant(attributes: unknown): boolean {
  return Boolean(attributes && typeof attributes === "object" && (attributes as Record<string, unknown>).custom === true);
}

/** Extracts validated dimensions (supporting both widthCm×heightCm and legacy sizeCm) from a Customize variant. */
export function customSizesOf(attributes: unknown): CustomSizeOption[] {
  if (!isCustomVariant(attributes)) return [];
  const raw = (attributes as Record<string, unknown>).customSizes;
  if (!Array.isArray(raw)) return DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s }));

  const seen = new Set<string>();
  const out: CustomSizeOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    const widthCm = e.widthCm !== undefined ? e.widthCm : e.sizeCm;
    const heightCm = e.heightCm !== undefined ? e.heightCm : e.sizeCm;
    const label = typeof e.label === "string" ? e.label.trim() : "";
    if (!isValidCm(widthCm) || !isValidCm(heightCm) || !label) continue;
    const key = `${widthCm}x${heightCm}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const price = typeof e.price === "number" && Number.isInteger(e.price) && e.price >= 0 ? e.price : undefined;
    out.push({
      widthCm,
      heightCm,
      ...(widthCm === heightCm ? { sizeCm: widthCm } : {}),
      label,
      ...(typeof e.labelAr === "string" && e.labelAr.trim() ? { labelAr: e.labelAr.trim() } : {}),
      ...(typeof e.hint === "string" && e.hint.trim() ? { hint: e.hint.trim() } : {}),
      ...(typeof e.hintAr === "string" && e.hintAr.trim() ? { hintAr: e.hintAr.trim() } : {}),
      ...(price !== undefined ? { price } : {}),
    });
  }
  return out.length > 0 && !isLegacyDefaultSizes(out) ? out : DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s }));
}

/** Parses "#259084 · 14×10 cm" or "عربي · #259084 · 22×22 cm". */
export function parseCustomChoice(choice: string | null | undefined): ParsedCustomChoice | null {
  if (!choice) return null;
  const parts = choice
    .split("·")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length !== 2 && parts.length !== 3) return null;

  const chartLabel = parts.length === 3 ? parts[0] : undefined;
  const colorPart = parts.length === 3 ? parts[1] : parts[0];
  const sizePart = parts.length === 3 ? parts[2] : parts[1];

  if (!HEX_COLOR.test(colorPart)) return null;
  const match = sizePart.match(DIMENSIONS_CM);
  if (!match) return null;
  const widthCm = Number(match[1]);
  const heightCm = Number(match[2]);
  if (!isValidCm(widthCm) || !isValidCm(heightCm)) return null;

  return {
    color: colorPart.toLowerCase(),
    widthCm,
    heightCm,
    ...(chartLabel ? { chartLabel } : {}),
  };
}

/** Formats canonical choice sent to POST /cart/items. */
export function formatCustomChoice(input: ParsedCustomChoice): string {
  const color = input.color.trim().toLowerCase();
  const base = `${color} · ${input.widthCm}×${input.heightCm} cm`;
  return input.chartLabel ? `${input.chartLabel.trim()} · ${base}` : base;
}

/** All effective unit prices (in piasters) offered by a variant, including per-size custom overrides. */
export function variantPrices(v: { price: number; salePrice: number | null; attributes?: unknown }): number[] {
  const base = v.salePrice ?? v.price;
  if (!isCustomVariant(v.attributes)) return [base];
  const sizes = customSizesOf(v.attributes);
  const prices = sizes.map((s) => s.price ?? base);
  return prices.length > 0 ? prices : [base];
}

/** Keeps standard variants first and places Customize options right beside them at the end. */
export function orderVariantsForDisplay<T extends { attributes?: unknown }>(variants: T[]): T[] {
  const regular: T[] = [];
  const custom: T[] = [];
  for (const v of variants) {
    if (isCustomVariant(v.attributes)) custom.push(v);
    else regular.push(v);
  }
  return [...regular, ...custom];
}
