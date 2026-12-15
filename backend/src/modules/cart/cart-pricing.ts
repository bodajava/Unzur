import type { CartDetailItemRow } from '../../models/schemas/cart.schema.js';
import { matchCustomSize } from '../products/custom-variant.js';
import type { CartLineModel } from './entities/cart.model.js';

/** The photo chosen for a version in the dashboard (attributes.imageId), if it still exists. */
export function variantImage<T extends { id: string }>(images: T[], attributes: unknown): T | undefined {
  const id = attributes && typeof attributes === 'object' ? (attributes as Record<string, unknown>).imageId : undefined;
  return typeof id === 'string' ? images.find((img) => img.id === id) : undefined;
}

/**
 * Pure pricing of cart lines (no I/O), shared by the cart and coupons.
 * Unit price = variant (sale ?? price) when a variant is chosen, else
 * product (sale ?? base). Unavailable lines are excluded from the subtotal.
 */
export function priceCartLines(rows: CartDetailItemRow[]): {
  lines: CartLineModel[];
  subtotal: number;
  itemCount: number;
  issues: string[];
} {
  const issues: string[] = [];
  const lines = rows.map((row): CartLineModel => {
    const { product, variant } = row;
    const customMatch = variant ? matchCustomSize(variant.attributes, row.choice) : { isCustom: false as const };
    const customPrice = customMatch.isCustom ? customMatch.option?.price : undefined;
    const customInvalid = customMatch.isCustom && !customMatch.option;

    const originalUnitPrice =
      customPrice !== undefined ? customPrice : variant ? variant.price : product.basePrice;
    const unitPrice =
      customPrice !== undefined
        ? customPrice
        : variant
          ? (variant.salePrice ?? variant.price)
          : (product.salePrice ?? product.basePrice);
    const availableStock = variant ? variant.stock : product.stock;
    const isAvailable =
      product.isActive &&
      product.deletedAt === null &&
      (variant === null || variant.isActive) &&
      !customInvalid;
    const hasEnoughStock = row.quantity <= availableStock;

    if (customInvalid) issues.push(`Selected custom size for "${product.name}" is no longer available`);
    else if (!isAvailable) issues.push(`"${product.name}" is no longer available`);
    else if (availableStock <= 0) issues.push(`"${product.name}" is out of stock`);
    else if (!hasEnoughStock) issues.push(`Only ${availableStock} of "${product.name}" left in stock`);

    return {
      id: row.id,
      productId: row.productId,
      variantId: row.variantId,
      choice: row.choice,
      quantity: row.quantity,
      product: {
        id: product.id,
        name: product.name,
        nameAr: product.nameAr,
        slug: product.slug,
        primaryImage: variantImage(product.images, variant?.attributes) ?? product.images[0] ?? null,
      },
      variant: variant
        ? { id: variant.id, name: variant.name, nameAr: variant.nameAr, sku: variant.sku, attributes: variant.attributes }
        : null,
      unitPrice,
      originalUnitPrice,
      lineTotal: unitPrice * row.quantity,
      availableStock,
      isAvailable,
      inStock: availableStock > 0,
      hasEnoughStock,
    };
  });

  const available = lines.filter((l) => l.isAvailable);
  return {
    lines,
    subtotal: available.reduce((sum, l) => sum + l.lineTotal, 0),
    itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
    issues,
  };
}
