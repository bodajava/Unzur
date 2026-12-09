import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const ID = /^[A-Za-z0-9_-]{8,64}$/;

/** POST /analytics/visit: one storefront page view, sent by the browser. */
export class TrackVisitDto {
  /** Random id the browser keeps (one per device/browser). */
  @IsString() @Matches(ID) visitorId!: string;
  /** Random id for this tab's visit. */
  @IsString() @Matches(ID) sessionId!: string;
  /** Page path without the language prefix, e.g. /products/glassblock. */
  @IsString() @MaxLength(300) @Matches(/^\//) path!: string;
  /** Where the visit came from (document.referrer of its first page). */
  @IsOptional() @IsString() @MaxLength(500) referrer?: string;
  /** utm_source, or "facebook"/"google" from an fbclid/gclid in the first URL. */
  @IsOptional() @IsString() @MaxLength(60) utm?: string;
}
