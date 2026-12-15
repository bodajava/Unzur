/**
 * Shared helpers for "Customize" product variants (customer-picked hex color +
 * custom width × height dimensions in cm) across the Admin Dashboard,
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

/** Curated studio quick-pick shades for customers customizing their piece. */
export const CUSTOM_COLOR_PRESETS = [
  { hex: "#111111", name: "Obsidian" },
  { hex: "#f4f1ea", name: "Warm Ivory" },
  { hex: "#1b44ff", name: "UNZUR Blue" },
  { hex: "#c85a32", name: "Terracotta" },
  { hex: "#d99b26", name: "Ochre" },
  { hex: "#6b8e78", name: "Sage" },
  { hex: "#1b4d3e", name: "Forest" },
  { hex: "#e8a598", name: "Blush" },
  { hex: "#7a1f3d", name: "Burgundy" },
  { hex: "#4f6272", name: "Slate" },
  { hex: "#8f7cc4", name: "Lavender" },
  { hex: "#e05a47", name: "Coral" },
] as const;

/** Multi-spectrum conic gradient used for the Customize swatch circle. */
export const CUSTOM_WHEEL_BG =
  "conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #007aff, #af52de, #ff2d55, #ff3b30)";

export const customSizeKey = (s: Pick<CustomSizeOption, "widthCm" | "heightCm">) => `${s.widthCm}x${s.heightCm}`;

function isValidCm(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_CUSTOM_SIZE_CM && value <= MAX_CUSTOM_SIZE_CM;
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
  return out.length > 0 ? out : DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s }));
}

/** Parses "#1b44ff · 14×10 cm" or "عربي · #1b44ff · 22×22 cm". */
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
