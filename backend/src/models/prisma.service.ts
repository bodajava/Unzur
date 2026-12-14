import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Secret hashes are omitted from every query by default. Repositories that
 * genuinely need one opt in per query: omit: { passwordHash: false }.
 * Only repositories (models/repositories) may inject this service.
 */
const SECRET_FIELDS_OMIT = {
  user: { passwordHash: true },
  refreshToken: { tokenHash: true },
  otp: { codeHash: true },
} as const;

function createClientOptions(config: ConfigService) {
  return {
    adapter: new PrismaPg({ connectionString: config.getOrThrow<string>('DATABASE_URL') }),
    omit: SECRET_FIELDS_OMIT,
  };
}

/**
 * Additive columns the server applies itself on start-up, before any request
 * (each also has its migration). Production then never depends on someone
 * running `prisma migrate deploy` by hand. Must stay idempotent.
 */
const SCHEMA_PATCHES = [
  `ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "size_chart" JSONB`,
  `ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "show_in_shop" BOOLEAN NOT NULL DEFAULT true`,
  `CREATE INDEX IF NOT EXISTS "products_show_in_shop_idx" ON "products"("show_in_shop")`,
  `ALTER TABLE "cart_items" ADD COLUMN IF NOT EXISTS "choice" TEXT`,
  `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "choice" TEXT`,
  // One cart line per (product, version, choice): the Arabic and the English copy are two lines.
  `CREATE UNIQUE INDEX IF NOT EXISTS "cart_items_cart_id_product_id_variant_id_choice_key" ON "cart_items"("cart_id", "product_id", "variant_id", "choice") NULLS NOT DISTINCT`,
  `DROP INDEX IF EXISTS "cart_items_cart_id_product_id_variant_id_key"`,
  // Storefront page views (dashboard → Visitors).
  `CREATE TABLE IF NOT EXISTS "site_visits" ("id" UUID NOT NULL, "visitor_id" TEXT NOT NULL, "session_id" TEXT NOT NULL, "user_id" UUID, "path" TEXT NOT NULL, "referrer" TEXT, "source" TEXT NOT NULL, "device" TEXT NOT NULL, "browser" TEXT, "os" TEXT, "country" TEXT, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "site_visits_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "site_visits_created_at_idx" ON "site_visits"("created_at")`,
  `CREATE INDEX IF NOT EXISTS "site_visits_visitor_id_idx" ON "site_visits"("visitor_id")`,
  `CREATE INDEX IF NOT EXISTS "site_visits_session_id_idx" ON "site_visits"("session_id")`,
];

@Injectable()
export class PrismaService
  extends PrismaClient<ReturnType<typeof createClientOptions>>
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    super(createClientOptions(config));
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    if (await this.schemaIsPatched()) return;
    for (const sql of SCHEMA_PATCHES) {
      try {
        await this.$executeRawUnsafe(sql);
      } catch (error) {
        new Logger(PrismaService.name).error(`Schema patch failed (${sql}): ${(error as Error).message}`);
      }
    }
  }

  /**
   * True when every SCHEMA_PATCHES change is already in the database. Hostinger
   * stops the API after 5 idle minutes and starts it again on the next request,
   * and ALTER TABLE locks its table even when the column exists. One read of
   * the catalog lets a normal start skip them all. Update it with SCHEMA_PATCHES.
   */
  private async schemaIsPatched(): Promise<boolean> {
    try {
      const [row] = await this.$queryRawUnsafe<{ ok: boolean }[]>(`
        SELECT
          (SELECT count(*) FROM information_schema.columns
             WHERE table_schema = current_schema()
               AND (table_name, column_name) IN (('products','size_chart'), ('products','show_in_shop'), ('cart_items','choice'), ('order_items','choice'))) = 4
          AND to_regclass('products_show_in_shop_idx') IS NOT NULL
          AND to_regclass('site_visits') IS NOT NULL
          AND to_regclass('cart_items_cart_id_product_id_variant_id_choice_key') IS NOT NULL
          AND to_regclass('site_visits_created_at_idx') IS NOT NULL
          AND to_regclass('site_visits_visitor_id_idx') IS NOT NULL
          AND to_regclass('site_visits_session_id_idx') IS NOT NULL
          AND to_regclass('cart_items_cart_id_product_id_variant_id_key') IS NULL
          AS ok`);
      return row?.ok === true;
    } catch {
      return false; // can't tell: apply the patches as before
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

/** A client usable both outside and inside a transaction (keeps the omit typing). */
export type DbClient = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
