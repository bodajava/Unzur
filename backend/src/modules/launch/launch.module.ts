import { Module } from '@nestjs/common';
import { LaunchResetService } from './launch-reset.service.js';
import { OrdersCleanupService } from './orders-cleanup.service.js';

/** One-time data clean-ups on production start (see each service). */
@Module({ providers: [LaunchResetService, OrdersCleanupService] })
export class LaunchModule {}
