-- Show-in-shop visibility toggle on products (default true so every existing product stays visible).
-- IF NOT EXISTS: the server also applies this on start-up (PrismaService), so either may run first.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "show_in_shop" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS "products_show_in_shop_idx" ON "products"("show_in_shop");
