import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrdersCleanupRepository } from '../../models/repositories/orders-cleanup.repository.js';

/**
 * Asked for on 2026-12-10 and again on 2026-12-13: clear every order except
 * ORD-20261210-E2CB4C, once, on the first production start after this deploy.
 * Everything touched is first copied to the backup schema below (each run has
 * its own, so the 12-10 backup in orders_cleanup_backup stays). Never runs
 * outside production.
 */
export const ORDERS_CLEANUP_KEY = 'orders_cleanup_2026_12_13';
export const ORDERS_CLEANUP_BACKUP = 'orders_cleanup_backup_2026_12_13';
export const ORDER_TO_KEEP = 'ORD-20261210-E2CB4C';

@Injectable()
export class OrdersCleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrdersCleanupService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly cleanup: OrdersCleanupRepository,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') !== 'production') return;
    try {
      const result = await this.cleanup.runOnce(ORDERS_CLEANUP_KEY, ORDER_TO_KEEP, ORDERS_CLEANUP_BACKUP);
      if (result.ran) this.logger.warn(`Orders cleanup done, kept ${ORDER_TO_KEEP} (backup in ${ORDERS_CLEANUP_BACKUP}): ${JSON.stringify(result.counts)}`);
      else this.logger.log(`Orders cleanup skipped: ${result.reason}`);
    } catch (error) {
      // Rolled back as a whole; the store keeps running.
      this.logger.error(`Orders cleanup failed, nothing was deleted: ${(error as Error).message}`);
    }
  }
}
