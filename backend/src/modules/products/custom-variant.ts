import { BadRequestException } from '@nestjs/common';
import { MAX_PRICE } from './dto/create-product.dto.js';

export const MIN_CUSTOM_SIZE_CM = 5;
export const MAX_CUSTOM_SIZE_CM = 200;
export const MAX_CUSTOM_SIZES = 12;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const SQUARE_SIZE = /^(\d{1,3})\s*[×xX]\s*(\d{1,3})\s*cm$/i;

export interface CustomSizeOption {
  /** Square side length in centimeters (width === height === sizeCm). */
  sizeCm: number;
  label: string;
  labelAr?: string;
  /** Friendly scale reference shown on the product page (e.g. "~MacBook Air size"). */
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
  sizeCm: number;
  chartLabel?: string;
}

/**
 * Default square dimensions scaled around a 13" MacBook Air (30.4 x 21.5 cm ~ 653 cm²)
 * and progressively smaller compact squares.
 */
export const DEFAULT_CUSTOM_SIZES: readonly CustomSizeOption[] = [
  { sizeCm: 15, label: 'Mini', labelAr: 'صغير جداً', hint: 'Compact desk square', hintAr: 'مربع مكتب صغير' },
  { sizeCm: 20, label: 'Small', labelAr: 'صغير', hint: 'Smaller than MacBook Air', hintAr: 'أصغر من ماك بوك إير' },
  { sizeCm: 25, label: 'Medium', labelAr: 'وسط', hint: '~MacBook Air scale', hintAr: 'بحجم ماك بوك إير تقريباً' },
  { sizeCm: 30, label: 'Large', labelAr: 'كبير', hint: '~MacBook 13" width', hintAr: 'بعرض ماك بوك 13 بوصة' },
];

function cleanOptionalText(value: unknown, field: string, maxLen: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text`);
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLen) throw new BadRequestException(`${field} must be at most ${maxLen} characters`);
  return trimmed;
}

function validateSizes(raw: unknown): CustomSizeOption[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BadRequestException('Customize requires at least one square size');
  }
  if (raw.length > MAX_CUSTOM_SIZES) {
    throw new BadRequestException(`Customize supports at most ${MAX_CUSTOM_SIZES} square sizes`);
  }

  const seen = new Set<number>();
  const cleaned: CustomSizeOption[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException('Each custom size must be an object');
    }
    const entry = item as Record<string, unknown>;
    const sizeCm = entry.sizeCm;
    if (
      typeof sizeCm !== 'number' ||
      !Number.isInteger(sizeCm) ||
      sizeCm < MIN_CUSTOM_SIZE_CM ||
      sizeCm > MAX_CUSTOM_SIZE_CM
    ) {
      throw new BadRequestException(
        `Square size must be a whole number between ${MIN_CUSTOM_SIZE_CM} and ${MAX_CUSTOM_SIZE_CM} cm`,
      );
    }
    if (seen.has(sizeCm)) {
      throw new BadRequestException(`Duplicate square size: ${sizeCm}×${sizeCm} cm`);
    }
    seen.add(sizeCm);

    if (typeof entry.label !== 'string' || !entry.label.trim()) {
      throw new BadRequestException(`Size ${sizeCm}×${sizeCm} cm needs a label`);
    }
    const label = entry.label.trim();
    if (label.length > 40) throw new BadRequestException('Size label must be at most 40 characters');

    const labelAr = cleanOptionalText(entry.labelAr, 'labelAr', 40);
    const hint = cleanOptionalText(entry.hint, 'hint', 80);
    const hintAr = cleanOptionalText(entry.hintAr, 'hintAr', 80);

    let price: number | undefined;
    if (entry.price !== undefined && entry.price !== null) {
      if (typeof entry.price !== 'number' || !Number.isInteger(entry.price) || entry.price < 0 || entry.price > MAX_PRICE) {
        throw new BadRequestException(`Invalid price for size ${sizeCm}×${sizeCm} cm`);
      }
      price = entry.price;
    }

    cleaned.push({
      sizeCm,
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

/** Reads stored `variant.attributes` defensively; returns null for non-custom variants. */
export function readCustomVariant(attributes: unknown): CustomVariantConfig | null {
  if (!attributes || typeof attributes !== 'object') return null;
  const attrs = attributes as Record<string, unknown>;
  if (attrs.custom !== true) return null;

  const raw = Array.isArray(attrs.customSizes) ? attrs.customSizes : [];
  const sizes: CustomSizeOption[] = [];
  const seen = new Set<number>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const sizeCm = entry.sizeCm;
    const label = typeof entry.label === 'string' ? entry.label.trim() : '';
    if (
      typeof sizeCm !== 'number' ||
      !Number.isInteger(sizeCm) ||
      sizeCm < MIN_CUSTOM_SIZE_CM ||
      sizeCm > MAX_CUSTOM_SIZE_CM ||
      seen.has(sizeCm) ||
      !label
    ) {
      continue;
    }
    seen.add(sizeCm);
    const price =
      typeof entry.price === 'number' && Number.isInteger(entry.price) && entry.price >= 0 && entry.price <= MAX_PRICE
        ? entry.price
        : undefined;
    sizes.push({
      sizeCm,
      label,
      ...(typeof entry.labelAr === 'string' && entry.labelAr.trim() ? { labelAr: entry.labelAr.trim() } : {}),
      ...(typeof entry.hint === 'string' && entry.hint.trim() ? { hint: entry.hint.trim() } : {}),
      ...(typeof entry.hintAr === 'string' && entry.hintAr.trim() ? { hintAr: entry.hintAr.trim() } : {}),
      ...(price !== undefined ? { price } : {}),
    });
  }

  return {
    enabled: true,
    sizes: sizes.length > 0 ? sizes : DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s })),
  };
}

/** Parses "#1b44ff · 25×25 cm" or "English · #1b44ff · 25×25 cm". */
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
  const match = sizePart.match(SQUARE_SIZE);
  if (!match) return null;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (w !== h || w < MIN_CUSTOM_SIZE_CM || w > MAX_CUSTOM_SIZE_CM) return null;

  return {
    color: colorPart.toLowerCase(),
    sizeCm: w,
    ...(chartLabel ? { chartLabel } : {}),
  };
}

/** Canonical human-readable string persisted in CartItem.choice and OrderItem.choice. */
export function formatCustomChoice(input: ParsedCustomChoice): string {
  const color = input.color.trim().toLowerCase();
  const base = `${color} · ${input.sizeCm}×${input.sizeCm} cm`;
  return input.chartLabel ? `${input.chartLabel.trim()} · ${base}` : base;
}

/** Looks up the matching custom square size option (and optional price override) for a cart line. */
export function matchCustomSize(
  attributes: unknown,
  choice: string | null | undefined,
): { isCustom: false } | { isCustom: true; option: CustomSizeOption | null } {
  const config = readCustomVariant(attributes);
  if (!config) return { isCustom: false };
  const parsed = parseCustomChoice(choice);
  if (!parsed) return { isCustom: true, option: null };
  const option = config.sizes.find((s) => s.sizeCm === parsed.sizeCm) ?? null;
  return { isCustom: true, option };
}
