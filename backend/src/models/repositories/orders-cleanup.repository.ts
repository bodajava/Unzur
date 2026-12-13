import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';

/** Tables copied to the run's backup schema before anything is deleted (restorable by hand). */
const BACKED_UP = [
  'orders', 'order_items', 'order_status_history', 'payments', 'coupon_usages',
  'loyalty_transactions', 'reviews', 'coupons', 'users',
] as const;

export type OrdersCleanupResult = { ran: false; reason: string } | { ran: true; counts: Record<string, number> };

/**
 * Deletes every order except one, with what belongs to those orders: items,
 * status history, payments, coupon uses and the loyalty points they earned or
 * spent (customers' balances are corrected). Coupon use counts are recounted.
 * Stock, customers, products and reviews stay (a review just loses its order
 * link). One transaction under an advisory lock; a settings marker makes it
 * run once per database; it refuses to run if the order to keep is missing.
 */
@Injectable()
export class OrdersCleanupRepository {
  constructor(private readonly prisma: PrismaService) {}

  async runOnce(markerKey: string, keepOrderNumber: string, backupSchema: string): Promise<OrdersCleanupResult> {
    if (!/^[a-z_][a-z0-9_]*$/.test(backupSchema)) throw new Error(`bad backup schema name: ${backupSchema}`);
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, markerKey);
        const done = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM settings WHERE key = $1`, markerKey);
        if (done.length) return { ran: false, reason: 'already done' } as const;

        const keep = await tx.$queryRawUnsafe<{ id: string }[]>(
          `SELECT id::text AS id FROM orders WHERE order_number = $1`,
          keepOrderNumber,
        );
        if (keep.length !== 1) return { ran: false, reason: `order ${keepOrderNumber} not found, nothing deleted` } as const;
        const keepId = keep[0].id;

        await tx.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS ${backupSchema}`);
        for (const table of BACKED_UP) {
          await tx.$executeRawUnsafe(`DROP TABLE IF EXISTS ${backupSchema}.${table}`);
          await tx.$executeRawUnsafe(`CREATE TABLE ${backupSchema}.${table} AS SELECT * FROM public.${table}`);
        }

        const run = (sql: string) => tx.$executeRawUnsafe(sql, keepId);
        const counts: Record<string, number> = {};
        counts.pointsBalancesFixed = await run(`
          UPDATE users u SET loyalty_points = GREATEST(0, u.loyalty_points - d.pts)
          FROM (SELECT user_id, SUM(points) AS pts FROM loyalty_transactions
                WHERE order_id IS NOT NULL AND order_id <> $1::uuid GROUP BY user_id) d
          WHERE u.id = d.user_id AND d.pts <> 0`);
        counts.loyaltyEntries = await run(`DELETE FROM loyalty_transactions WHERE order_id IS NOT NULL AND order_id <> $1::uuid`);
        counts.payments = await run(`DELETE FROM payments WHERE order_id IS NOT NULL AND order_id <> $1::uuid`);
        // Items, status history and coupon uses go with their order (ON DELETE CASCADE).
        counts.orders = await run(`DELETE FROM orders WHERE id <> $1::uuid`);
        counts.couponCountsFixed = await tx.$executeRawUnsafe(`
          UPDATE coupons c SET used_count = n.cnt
          FROM (SELECT c2.id, COUNT(cu.id)::int AS cnt FROM coupons c2
                LEFT JOIN coupon_usages cu ON cu.coupon_id = c2.id GROUP BY c2.id) n
          WHERE c.id = n.id AND c.used_count <> n.cnt`);

        await tx.$executeRawUnsafe(
          `INSERT INTO settings (id, key, value, is_public, updated_at) VALUES (gen_random_uuid(), $1, $2::jsonb, false, now())`,
          markerKey,
          JSON.stringify({ kept: keepOrderNumber, at: new Date().toISOString(), counts, backupSchema }),
        );
        return { ran: true, counts } as const;
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
  }
}
