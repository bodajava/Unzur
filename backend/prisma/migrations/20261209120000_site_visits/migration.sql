-- Storefront page views for the dashboard's Visitors page.
-- IF NOT EXISTS: the server also applies this on start-up (PrismaService), so either may run first.
CREATE TABLE IF NOT EXISTS "site_visits" (
    "id" UUID NOT NULL,
    "visitor_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" UUID,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "source" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "browser" TEXT,
    "os" TEXT,
    "country" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "site_visits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "site_visits_created_at_idx" ON "site_visits"("created_at");
CREATE INDEX IF NOT EXISTS "site_visits_visitor_id_idx" ON "site_visits"("visitor_id");
CREATE INDEX IF NOT EXISTS "site_visits_session_id_idx" ON "site_visits"("session_id");
