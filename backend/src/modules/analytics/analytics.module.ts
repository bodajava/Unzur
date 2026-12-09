import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsResolver } from './analytics.resolver.js';
import { AnalyticsService } from './analytics.service.js';
import { VisitorsController } from './visitors.controller.js';
import { VisitorsService } from './visitors.service.js';

@Module({
  controllers: [AnalyticsController, VisitorsController],
  providers: [AnalyticsService, AnalyticsResolver, VisitorsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
