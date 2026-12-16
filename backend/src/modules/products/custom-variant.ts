import { BadRequestException } from '@nestjs/common';
import { MAX_PRICE } from './dto/create-product.dto.js';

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
  /** Friendly dimension/shape note shown on the product page. */
  hint?: string;
  hintAr?: string;
  /** Optional per-size price in piasters; omit to use the Customize variant's price. */
  price?: number;
}

export interface CustomVariantConfig {
  enabled: true;
  sizes: CustomSizeOption[];
}

export interface ParsedCustomChoice {
  color: string;
  widthCm: number;
  heightCm: number;
  chartLabel?: string;
}

/** Default UNZUR Customize dimensions: 10×10, 14×10, and 22×22 cm. */
export const DEFAULT_CUSTOM_SIZES: readonly CustomSizeOption[] = [
  { widthCm: 10, heightCm: 10, sizeCm: 10, label: 'Small', labelAr: 'صغير', hint: 'Square · 10 × 10 cm', hintAr: 'مربع · 10 × 10 سم' },
  { widthCm: 14, heightCm: 10, label: 'Medium', labelAr: 'وسط', hint: 'Wide · 14 × 10 cm', hintAr: 'مستطيل · 14 × 10 سم' },
  { widthCm: 22, heightCm: 22, sizeCm: 22, label: 'Large', labelAr: 'كبير', hint: 'Statement · 22 × 22 cm', hintAr: 'مربع كبير · 22 × 22 سم' },
];

function cleanOptionalText(value: unknown, field: string, maxLen: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text`);
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLen) throw new BadRequestException(`${field} must be at most ${maxLen} characters`);
  return trimmed;
}

function isValidCm(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_CUSTOM_SIZE_CM && value <= MAX_CUSTOM_SIZE_CM;
}

function extractDims(entry: Record<string, unknown>): { widthCm: unknown; heightCm: unknown } {
  if (entry.widthCm !== undefined || entry.heightCm !== undefined) {
    return { widthCm: entry.widthCm, heightCm: entry.heightCm };
  }
  return { widthCm: entry.sizeCm, heightCm: entry.sizeCm };
}

function validateSizes(raw: unknown): CustomSizeOption[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BadRequestException('Customize requires at least one size');
  }
  if (raw.length > MAX_CUSTOM_SIZES) {
    throw new BadRequestException(`Customize supports at most ${MAX_CUSTOM_SIZES} sizes`);
  }

  const seen = new Set<string>();
  const cleaned: CustomSizeOption[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException('Each custom size must be an object');
    }
    const entry = item as Record<string, unknown>;
    const { widthCm, heightCm } = extractDims(entry);
    if (!isValidCm(widthCm) || !isValidCm(heightCm)) {
      throw new BadRequestException(
        `Dimensions must be whole numbers between ${MIN_CUSTOM_SIZE_CM} and ${MAX_CUSTOM_SIZE_CM} cm`,
      );
    }
    const key = `${widthCm}x${heightCm}`;
    if (seen.has(key)) {
      throw new BadRequestException(`Duplicate size: ${widthCm}×${heightCm} cm`);
    }
    seen.add(key);

    if (typeof entry.label !== 'string' || !entry.label.trim()) {
      throw new BadRequestException(`Size ${widthCm}×${heightCm} cm needs a label`);
    }
    const label = entry.label.trim();
    if (label.length > 40) throw new BadRequestException('Size label must be at most 40 characters');

    const labelAr = cleanOptionalText(entry.labelAr, 'labelAr', 40);
    const hint = cleanOptionalText(entry.hint, 'hint', 80);
    const hintAr = cleanOptionalText(entry.hintAr, 'hintAr', 80);

    let price: number | undefined;
    if (entry.price !== undefined && entry.price !== null) {
      if (typeof entry.price !== 'number' || !Number.isInteger(entry.price) || entry.price < 0 || entry.price > MAX_PRICE) {
        throw new BadRequestException(`Invalid price for size ${widthCm}×${heightCm} cm`);
      }
      price = entry.price;
    }

    cleaned.push({
      widthCm,
      heightCm,
      ...(widthCm === heightCm ? { sizeCm: widthCm } : {}),
      label,
      ...(labelAr ? { labelAr } : {}),
      ...(hint ? { hint } : {}),
      ...(hintAr ? { hintAr } : {}),
      ...(price !== undefined ? { price } : {}),
    });
  }

  return cleaned;
}

/**
 * Validates and normalizes `attributes.custom` and `attributes.customSizes`.
 * Other attribute keys (such as `imageId`) pass through untouched.
 */
export function withValidCustomAttributes<T extends Record<string, unknown> | null | undefined>(attributes: T): T {
  if (!attributes) return attributes;
  const { custom, customSizes } = attributes;

  if (custom === undefined && customSizes === undefined) return attributes;
  if (custom === false || custom === null || custom === undefined) {
    const rest = { ...attributes };
    delete rest.custom;
    delete rest.customSizes;
    return rest as T;
  }
  if (custom !== true) {
    throw new BadRequestException('custom must be true or false');
  }

  const sizes = customSizes === undefined ? DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s })) : validateSizes(customSizes);
  const next: Record<string, unknown> = { ...attributes, custom: true, customSizes: sizes };
  // Custom variants let the customer pick any color; remove any single fixed swatch.
  delete next.color;
  return next as T;
}

/** Detects the unmodified earlier 4-size default preset so existing products upgrade automatically to 10×10, 14×10, 22×22. */
function isLegacyDefaultSizes(sizes: CustomSizeOption[]): boolean {
  if (sizes.length !== 4) return false;
  const legacy: readonly [number, number, string][] = [
    [15, 15, 'Mini'],
    [20, 20, 'Small'],
    [25, 25, 'Medium'],
    [30, 30, 'Large'],
  ];
  return legacy.every(
    ([w, h, lbl], i) =>
      sizes[i].widthCm === w &&
      sizes[i].heightCm === h &&
      sizes[i].label === lbl &&
      sizes[i].price === undefined,
  );
}

/** Reads stored `variant.attributes` defensively; returns null for non-custom variants. */
export function readCustomVariant(attributes: unknown): CustomVariantConfig | null {
  if (!attributes || typeof attributes !== 'object') return null;
  const attrs = attributes as Record<string, unknown>;
  if (attrs.custom !== true) return null;

  const raw = Array.isArray(attrs.customSizes) ? attrs.customSizes : [];
  const sizes: CustomSizeOption[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const { widthCm, heightCm } = extractDims(entry);
    const label = typeof entry.label === 'string' ? entry.label.trim() : '';
    if (!isValidCm(widthCm) || !isValidCm(heightCm) || !label) continue;
    const key = `${widthCm}x${heightCm}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const price =
      typeof entry.price === 'number' && Number.isInteger(entry.price) && entry.price >= 0 && entry.price <= MAX_PRICE
        ? entry.price
        : undefined;
    sizes.push({
      widthCm,
      heightCm,
      ...(widthCm === heightCm ? { sizeCm: widthCm } : {}),
      label,
      ...(typeof entry.labelAr === 'string' && entry.labelAr.trim() ? { labelAr: entry.labelAr.trim() } : {}),
      ...(typeof entry.hint === 'string' && entry.hint.trim() ? { hint: entry.hint.trim() } : {}),
      ...(typeof entry.hintAr === 'string' && entry.hintAr.trim() ? { hintAr: entry.hintAr.trim() } : {}),
      ...(price !== undefined ? { price } : {}),
    });
  }

  return {
    enabled: true,
    sizes: sizes.length > 0 && !isLegacyDefaultSizes(sizes) ? sizes : DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s })),
  };
}

/** Parses "#1b44ff · 14×10 cm" or "English · #1b44ff · 22×22 cm". */
export function parseCustomChoice(choice: string | null | undefined): ParsedCustomChoice | null {
  if (!choice) return null;
  const parts = choice
    .split('·')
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

/** Canonical human-readable string persisted in CartItem.choice and OrderItem.choice. */
export function formatCustomChoice(input: ParsedCustomChoice): string {
  const color = input.color.trim().toLowerCase();
  const base = `${color} · ${input.widthCm}×${input.heightCm} cm`;
  return input.chartLabel ? `${input.chartLabel.trim()} · ${base}` : base;
}

/** Looks up the matching custom size option (and optional price override) for a cart line. */
export function matchCustomSize(
  attributes: unknown,
  choice: string | null | undefined,
): { isCustom: false } | { isCustom: true; option: CustomSizeOption | null } {
  const config = readCustomVariant(attributes);
  if (!config) return { isCustom: false };
  const parsed = parseCustomChoice(choice);
  if (!parsed) return { isCustom: true, option: null };
  const option =
    config.sizes.find((s) => s.widthCm === parsed.widthCm && s.heightCm === parsed.heightCm) ?? null;
  return { isCustom: true, option };
}
