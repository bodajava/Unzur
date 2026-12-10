import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { num, STORE_TZ } from '../analytics-sql.js';
import type { DbClient } from '../prisma.service.js';
import type { SiteVisitEntity } from '../schemas/site-visit.schema.js';
import { BaseRepository } from './base.repository.js';

const TZ = Prisma.raw(`'${STORE_TZ}'`);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Storefront page views and the numbers the dashboard's Visitors page reads. */
@Injectable()
export class SiteVisitRepository extends BaseRepository<
  SiteVisitEntity,
  Prisma.SiteVisitWhereInput,
  Prisma.SiteVisitWhereUniqueInput,
  Prisma.SiteVisitUncheckedCreateInput,
  Prisma.SiteVisitUncheckedUpdateInput,
  Prisma.SiteVisitOrderByWithRelationInput
> {
  protected delegate(db: DbClient) {
    return db.siteVisit;
  }

  /** Visitors, visits and page views in [from, to), plus who is on the site now and today. */
  async totals(from: Date, to: Date) {
    const [row] = await this.db.$queryRaw<Record<string, unknown>[]>`
      SELECT COUNT(DISTINCT visitor_id) AS visitors,
             COUNT(DISTINCT session_id) AS sessions,
             COUNT(*) AS page_views,
             COUNT(DISTINCT user_id) AS signed_in,
             COUNT(DISTINCT visitor_id) FILTER (WHERE visitor_id IN (
               SELECT visitor_id FROM site_visits WHERE created_at < ${from})) AS returning,
             (SELECT COUNT(DISTINCT visitor_id) FROM site_visits
               WHERE created_at >= now() - interval '5 minutes') AS online_now,
             (SELECT COUNT(DISTINCT visitor_id) FROM site_visits
               WHERE created_at >= (date_trunc('day', now() AT TIME ZONE ${TZ}) AT TIME ZONE ${TZ})) AS today
      FROM site_visits WHERE created_at >= ${from} AND created_at < ${to}`;
    return {
      visitors: num(row.visitors),
      sessions: num(row.sessions),
      pageViews: num(row.page_views),
      signedIn: num(row.signed_in),
      returning: num(row.returning),
      onlineNow: num(row.online_now),
      today: num(row.today),
    };
  }

  /** One point per Cairo day in [from, to), empty days included. */
  async daily(from: Date, to: Date) {
    const rows = await this.db.$queryRaw<Record<string, unknown>[]>`
      WITH days AS (
        SELECT generate_series(date_trunc('day', ${from}::timestamptz AT TIME ZONE ${TZ}),
                               date_trunc('day', ${to}::timestamptz AT TIME ZONE ${TZ}), interval '1 day') AS day
      ), v AS (
        SELECT date_trunc('day', created_at AT TIME ZONE ${TZ}) AS day, visitor_id
        FROM site_visits WHERE created_at >= ${from} AND created_at < ${to}
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             COUNT(DISTINCT v.visitor_id) AS visitors,
             COUNT(v.visitor_id) AS page_views
      FROM days d LEFT JOIN v ON v.day = d.day
      GROUP BY d.day ORDER BY d.day`;
    return rows.map((r) => ({ date: String(r.date), visitors: num(r.visitors), pageViews: num(r.page_views) }));
  }

  /** Visitors (and views) per value of one column, biggest first. */
  async countBy(column: 'path' | 'source' | 'device' | 'browser' | 'country', from: Date, to: Date, limit = 10) {
    const col = Prisma.raw(`"${column}"`);
    const rows = await this.db.$queryRaw<Record<string, unknown>[]>`
      SELECT ${col} AS key, COUNT(DISTINCT visitor_id) AS visitors, COUNT(*) AS views
      FROM site_visits
      WHERE created_at >= ${from} AND created_at < ${to} AND ${col} IS NOT NULL
      GROUP BY ${col} ORDER BY visitors DESC, views DESC LIMIT ${limit}`;
    return rows.map((r) => ({ key: String(r.key), visitors: num(r.visitors), views: num(r.views) }));
  }

  /** Every live product with how many visitors opened its page in [from, to), most visited first. */
  async productVisitors(from: Date, to: Date, limit = 50) {
    const rows = await this.db.$queryRaw<Record<string, unknown>[]>`
      SELECT p.id, p.name, p.name_ar, p.slug,
             (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id
               ORDER BY pi.is_primary DESC, pi.sort_order, pi.created_at LIMIT 1) AS image,
             COUNT(DISTINCT v.visitor_id) AS visitors,
             COUNT(v.id) AS views
      FROM products p
      LEFT JOIN site_visits v
        ON v.path = '/products/' || p.slug AND v.created_at >= ${from} AND v.created_at < ${to}
      WHERE p.deleted_at IS NULL AND p.is_active
      GROUP BY p.id
      ORDER BY visitors DESC, views DESC, p.name
      LIMIT ${limit}`;
    return rows.map((r) => ({
      productId: String(r.id),
      name: String(r.name),
      nameAr: str(r.name_ar),
      slug: String(r.slug),
      image: str(r.image),
      visitors: num(r.visitors),
      views: num(r.views),
    }));
  }

  /** The latest visits (one row per tab session), with the customer's name when signed in. */
  async recentSessions(from: Date, to: Date, limit = 40) {
    const rows = await this.db.$queryRaw<Record<string, unknown>[]>`
      WITH s AS (
        SELECT session_id,
               MIN(visitor_id) AS visitor_id,
               (array_agg(user_id) FILTER (WHERE user_id IS NOT NULL))[1] AS user_id,
               MIN(created_at) AS started_at,
               MAX(created_at) AS last_seen,
               COUNT(*) AS pages,
               (array_agg(path ORDER BY created_at))[1] AS landing,
               (array_agg(path ORDER BY created_at DESC))[1] AS last_path,
               (array_agg(source ORDER BY created_at))[1] AS source,
               (array_agg(device ORDER BY created_at))[1] AS device,
               (array_agg(browser ORDER BY created_at))[1] AS browser,
               (array_agg(os ORDER BY created_at))[1] AS os,
               (array_agg(country ORDER BY created_at))[1] AS country
        FROM site_visits
        WHERE created_at >= ${from} AND created_at < ${to}
        GROUP BY session_id
        ORDER BY MAX(created_at) DESC
        LIMIT ${limit}
      )
      SELECT s.*, u.first_name, u.last_name, u.email,
             (SELECT COUNT(DISTINCT session_id) FROM site_visits sv WHERE sv.visitor_id = s.visitor_id) AS visits_total
      FROM s LEFT JOIN users u ON u.id = s.user_id
      ORDER BY s.last_seen DESC`;
    return rows.map((r) => ({
      sessionId: String(r.session_id),
      visitorId: String(r.visitor_id),
      customer: r.user_id
        ? { name: `${str(r.first_name) ?? ''} ${str(r.last_name) ?? ''}`.trim(), email: str(r.email) ?? '' }
        : null,
      startedAt: new Date(r.started_at as string | Date).toISOString(),
      lastSeen: new Date(r.last_seen as string | Date).toISOString(),
      pages: num(r.pages),
      landing: String(r.landing),
      lastPath: String(r.last_path),
      source: String(r.source),
      device: String(r.device),
      browser: str(r.browser),
      os: str(r.os),
      country: str(r.country),
      visitsTotal: num(r.visits_total),
    }));
  }
}
