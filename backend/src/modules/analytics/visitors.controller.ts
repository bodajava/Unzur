import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { Public, RateLimit, Roles } from '../../common/decorators/index.js';
import { ADMIN_ROLES, UserRole } from '../../common/enums/index.js';
import type { AppRequest } from '../../common/interfaces/request.interface.js';
import { AnalyticsRangeDto, TrackVisitDto } from './dto/index.js';
import { VisitorsService } from './visitors.service.js';

const header = (req: AppRequest, name: string) => {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
};

@Controller()
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  /** The storefront reports each page a visitor opens. */
  @Public()
  @Post('analytics/visit')
  @RateLimit({ limit: 300, windowSeconds: 3600 })
  track(@Body() dto: TrackVisitDto, @Req() req: AppRequest): { received: true } {
    const country = header(req, 'cf-ipcountry') ?? header(req, 'x-country-code') ?? header(req, 'x-vercel-ip-country');
    this.visitors.track(dto, {
      userAgent: header(req, 'user-agent'),
      userId: req.user?.id,
      isStaff: !!req.user && ADMIN_ROLES.includes(req.user.role),
      country: country && /^[A-Z]{2}$/i.test(country) ? country.toUpperCase() : undefined,
    });
    return { received: true };
  }

  /** Dashboard → Visitors. */
  @Get('admin/analytics/visitors')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.STAFF)
  summary(@Query() range: AnalyticsRangeDto) {
    return this.visitors.summary(range);
  }
}
