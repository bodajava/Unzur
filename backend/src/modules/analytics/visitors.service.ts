import { Injectable } from '@nestjs/common';
import { runInBackground } from '../../common/utilities/background.js';
import { SiteVisitRepository } from '../../models/repositories/site-visit.repository.js';
import { AnalyticsService } from './analytics.service.js';
import type { AnalyticsRangeDto, TrackVisitDto } from './dto/index.js';

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|python|curl|wget|axios|node-fetch|go-http/i;

/** Named sites a visit can come from, matched on the referrer's host. */
const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)(instagram\.com|ig\.me)$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)(snapchat\.com)$/, 'Snapchat'],
  [/(^|\.)paymob\.com$/, 'Paymob'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT'],
];
const UTM: Record<string, string> = {
  ig: 'Instagram', instagram: 'Instagram', fb: 'Facebook', facebook: 'Facebook', google: 'Google',
  tiktok: 'TikTok', whatsapp: 'WhatsApp', wa: 'WhatsApp', twitter: 'X', x: 'X', snapchat: 'Snapchat',
};

/** Where a visit came from: UTM tag first, then the referring site, else "Direct". */
export function sourceOf(referrer: string | undefined, utm: string | undefined, ownHosts: string[]): string {
  const tag = utm?.trim().toLowerCase();
  if (tag) return UTM[tag] ?? tag.slice(0, 40);
  if (!referrer) return 'Direct';
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'Direct';
  }
  if (ownHosts.some((h) => host === h || host.endsWith(`.${h}`))) return 'Direct';
  return SOURCES.find(([re]) => re.test(host))?.[1] ?? host;
}

/** Device type, browser and OS from a user agent (enough for the dashboard, no library). */
export function deviceOf(ua: string) {
  const device = /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? 'Tablet' : /mobi|iphone|ipod|android/i.test(ua) ? 'Mobile' : 'Desktop';
  const browser = /instagram/i.test(ua) ? 'Instagram app'
    : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook app'
    : /tiktok|musical_ly|bytedance/i.test(ua) ? 'TikTok app'
    : /edg\//i.test(ua) ? 'Edge'
    : /opr\/|opera/i.test(ua) ? 'Opera'
    : /samsungbrowser/i.test(ua) ? 'Samsung Internet'
    : /firefox|fxios/i.test(ua) ? 'Firefox'
    : /chrome|crios/i.test(ua) ? 'Chrome'
    : /safari/i.test(ua) ? 'Safari'
    : null;
  const os = /iphone|ipad|ipod/i.test(ua) ? 'iOS'
    : /android/i.test(ua) ? 'Android'
    : /windows/i.test(ua) ? 'Windows'
    : /mac os x|macintosh/i.test(ua) ? 'macOS'
    : /linux/i.test(ua) ? 'Linux'
    : null;
  return { device, browser, os };
}

export interface VisitContext {
  userAgent?: string;
  userId?: string;
  isStaff: boolean;
  country?: string;
}

/** Storefront visitor counts for the dashboard. */
@Injectable()
export class VisitorsService {
  private readonly ownHosts = ['unzur.net', 'unzur.store', 'localhost'];

  constructor(
    private readonly visits: SiteVisitRepository,
    private readonly analytics: AnalyticsService,
  ) {}

  /** Records one page view in the background. Bots and the store's own team are not counted. */
  track(dto: TrackVisitDto, ctx: VisitContext): void {
    const ua = ctx.userAgent ?? '';
    if (ctx.isStaff || !ua || BOT.test(ua)) return;
    const { device, browser, os } = deviceOf(ua);
    runInBackground('site-visit', () =>
      this.visits.create({
        visitorId: dto.visitorId,
        sessionId: dto.sessionId,
        userId: ctx.userId ?? null,
        path: dto.path,
        referrer: dto.referrer?.slice(0, 500) || null,
        source: sourceOf(dto.referrer, dto.utm, this.ownHosts),
        device,
        browser,
        os,
        country: ctx.country ?? null,
      }),
    );
  }

  async summary(range: AnalyticsRangeDto) {
    const { from, to } = this.analytics.period(range, 30);
    const [totals, daily, pages, sources, devices, browsers, countries, recent, products] = await Promise.all([
      this.visits.totals(from, to),
      this.visits.daily(from, to),
      this.visits.countBy('path', from, to, 10),
      this.visits.countBy('source', from, to, 8),
      this.visits.countBy('device', from, to, 3),
      this.visits.countBy('browser', from, to, 6),
      this.visits.countBy('country', from, to, 8),
      this.visits.recentSessions(from, to, 40),
      this.visits.productVisitors(from, to),
    ]);
    return { totals, daily, pages, sources, devices, browsers, countries, recent, products };
  }
}
