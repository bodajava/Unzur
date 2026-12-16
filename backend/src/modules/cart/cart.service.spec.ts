import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_CUSTOM_SIZES,
  formatCustomChoice,
  parseCustomChoice,
  readCustomVariant,
  withValidCustomAttributes,
} from '../products/custom-variant.js';
import { priceCartLines } from './cart-pricing.js';
import { CartService } from './cart.service.js';

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    cartId: 'cart1',
    productId: 'p1',
    variantId: null,
    quantity: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
    product: {
      id: 'p1',
      name: 'Coffee',
      slug: 'coffee',
      basePrice: 10_000,
      salePrice: 8_000,
      stock: 5,
      isActive: true,
      deletedAt: null,
      images: [],
    },
    variant: null,
    ...overrides,
  } as never;
}

describe('priceCartLines', () => {
  it('uses the sale price, the variant price when chosen, and skips unavailable lines', () => {
    const variantLine = row({
      id: 'i2',
      variantId: 'v1',
      quantity: 1,
      variant: { id: 'v1', name: '1kg', sku: 'K', price: 30_000, salePrice: null, stock: 0, isActive: true, attributes: null },
    });
    const gone = row({ id: 'i3', product: { ...(row() as { product: object }).product, deletedAt: new Date() } });
    const { lines, subtotal, itemCount, issues } = priceCartLines([row(), variantLine, gone]);

    expect(lines.map((l) => [l.unitPrice, l.lineTotal])).toEqual([[8_000, 16_000], [30_000, 30_000], [8_000, 16_000]]);
    expect(subtotal).toBe(46_000); // deleted product excluded
    expect(itemCount).toBe(5);
    expect(lines[1]).toMatchObject({ inStock: false, hasEnoughStock: false });
    expect(issues).toHaveLength(2);
  });

  it('prices custom dimensions (square and rectangular) using per-size overrides and flags removed sizes', () => {
    const customAttrs = {
      custom: true,
      customSizes: [
        { widthCm: 10, heightCm: 10, label: 'Small', price: 110_000 },
        { widthCm: 14, heightCm: 10, label: 'Medium', price: 135_000 },
        { widthCm: 22, heightCm: 22, label: 'Large' },
      ],
    };
    const customVariant = {
      id: 'vc1',
      name: 'Customize',
      sku: 'M-CUST',
      price: 160_000,
      salePrice: null,
      stock: 5,
      isActive: true,
      attributes: customAttrs,
    };
    const pricedRect = row({ id: 'c1', variantId: 'vc1', choice: '#1b44ff · 14×10 cm', quantity: 1, variant: customVariant });
    const pricedFallback = row({ id: 'c2', variantId: 'vc1', choice: '#c85a32 · 22×22 cm', quantity: 2, variant: customVariant });
    const removedSize = row({ id: 'c3', variantId: 'vc1', choice: '#111111 · 30×30 cm', quantity: 1, variant: customVariant });

    const { lines, subtotal, issues } = priceCartLines([pricedRect, pricedFallback, removedSize]);
    expect(lines[0]).toMatchObject({ unitPrice: 135_000, lineTotal: 135_000, isAvailable: true });
    expect(lines[1]).toMatchObject({ unitPrice: 160_000, lineTotal: 320_000, isAvailable: true });
    expect(lines[2]).toMatchObject({ isAvailable: false });
    expect(subtotal).toBe(455_000);
    expect(issues).toHaveLength(1);
  });
});

describe('custom-variant helpers', () => {
  it('validates custom attributes (10x10, 14x10, 22x22), strips fixed color, and rejects duplicates', () => {
    const clean = withValidCustomAttributes({ custom: true, color: '#ffffff' });
    expect(clean).toEqual({ custom: true, customSizes: DEFAULT_CUSTOM_SIZES.map((s) => ({ ...s })) });

    expect(() =>
      withValidCustomAttributes({
        custom: true,
        customSizes: [
          { widthCm: 14, heightCm: 10, label: 'Medium' },
          { widthCm: 14, heightCm: 10, label: 'Duplicate' },
        ],
      }),
    ).toThrow(BadRequestException);

    expect(parseCustomChoice('#1B44FF · 14x10 cm')).toEqual({ color: '#1b44ff', widthCm: 14, heightCm: 10 });
    expect(formatCustomChoice({ color: '#1B44FF', widthCm: 22, heightCm: 22, chartLabel: 'عربي' })).toBe(
      'عربي · #1b44ff · 22×22 cm',
    );

    const upgraded = readCustomVariant({
      custom: true,
      customSizes: [
        { sizeCm: 15, label: 'Mini' },
        { sizeCm: 20, label: 'Small' },
        { sizeCm: 25, label: 'Medium' },
        { sizeCm: 30, label: 'Large' },
      ],
    });
    expect(upgraded?.sizes.map((s) => `${s.widthCm}x${s.heightCm}`)).toEqual(['10x10', '14x10', '22x22']);
  });
});

function setup() {
  const carts = { findByOwner: vi.fn().mockResolvedValue({ id: 'cart1' }), findDetailByOwner: vi.fn() };
  const cartItems = { findInCart: vi.fn().mockResolvedValue(null), updateById: vi.fn(), delete: vi.fn() };
  const products = { findPublicById: vi.fn().mockResolvedValue({ id: 'p1', stock: 3, categoryId: 'c' }) };
  const variants = { exists: vi.fn().mockResolvedValue(false), findById: vi.fn() };
  const service = new CartService(
    carts as never,
    cartItems as never,
    products as never,
    variants as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, carts, cartItems, variants };
}

describe('CartService', () => {
  it("404s on another actor's cart item (ownership check)", async () => {
    const { service, cartItems } = setup();
    await expect(service.updateItem({ guestId: 'guest_x' }, 'i9', { quantity: 1 })).rejects.toThrow(NotFoundException);
    expect(cartItems.findInCart).toHaveBeenCalledWith('i9', 'cart1');
    expect(cartItems.updateById).not.toHaveBeenCalled();
  });

  it('rejects a quantity above the stock', async () => {
    const { service, cartItems } = setup();
    cartItems.findInCart.mockResolvedValue({ id: 'i1', productId: 'p1', variantId: null, quantity: 1 });
    await expect(service.updateItem({ guestId: 'guest_x' }, 'i1', { quantity: 4 })).rejects.toThrow(
      new BadRequestException('Only 3 left in stock'),
    );
  });

  it('requires a variant when the product has active variants', async () => {
    const { service, cartItems, variants } = setup();
    cartItems.findInCart.mockResolvedValue({ id: 'i1', productId: 'p1', variantId: null, quantity: 1 });
    variants.exists.mockResolvedValue(true);
    await expect(service.updateItem({ userId: 'u1' }, 'i1', { quantity: 1 })).rejects.toThrow('Please choose a variant');
  });

  it('validates custom color and allowed dimensions (including 14×10 and 22×22) on addItem', async () => {
    const carts = {
      findByOwner: vi.fn().mockResolvedValue({ id: 'cart1' }),
      findDetailByOwner: vi.fn().mockResolvedValue(null),
      upsertForOwner: vi.fn().mockResolvedValue({ id: 'cart1' }),
      withTx: vi.fn(),
    };
    carts.withTx.mockReturnValue(carts);
    const cartItems = {
      lockLine: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      updateById: vi.fn(),
      withTx: vi.fn(),
    };
    cartItems.withTx.mockReturnValue(cartItems);
    const products = { findPublicById: vi.fn().mockResolvedValue({ id: 'p1', stock: 5, sizeChart: null }) };
    const variants = {
      exists: vi.fn().mockResolvedValue(true),
      findById: vi.fn().mockResolvedValue({
        id: 'vc1',
        productId: 'p1',
        stock: 5,
        isActive: true,
        attributes: {
          custom: true,
          customSizes: [
            { widthCm: 10, heightCm: 10, label: 'Small' },
            { widthCm: 14, heightCm: 10, label: 'Medium' },
            { widthCm: 22, heightCm: 22, label: 'Large' },
          ],
        },
      }),
    };
    const tx = { run: vi.fn((fn: (client: unknown) => unknown) => fn({})) };
    const service = new CartService(
      carts as never,
      cartItems as never,
      products as never,
      variants as never,
      tx as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.addItem({ userId: 'u1' }, { productId: 'p1', variantId: 'vc1', quantity: 1 }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.addItem({ userId: 'u1' }, { productId: 'p1', variantId: 'vc1', quantity: 1, choice: '#1b44ff · 30×30 cm' }),
    ).rejects.toThrow(BadRequestException);

    await service.addItem(
      { userId: 'u1' },
      { productId: 'p1', variantId: 'vc1', quantity: 1, choice: '#1B44FF · 14x10 cm' },
    );
    expect(cartItems.create).toHaveBeenCalledWith({
      cartId: 'cart1',
      productId: 'p1',
      variantId: 'vc1',
      choice: '#1b44ff · 14×10 cm',
      quantity: 1,
    });
  });
});
