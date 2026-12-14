-- SkillReceipt v39 (P0-4 Fix A): where visits come from, as daily totals only.
-- Apply ONCE, before (or right after) deploying v39 (same database as accounts/visitors; no new binding):
--   npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0004_visit_sources_v39.sql
-- Until it is applied, /api/visit keeps counting page views exactly as v38 and the source write fails quietly (logged).
-- One row per Eastern Time day + source combination. No visitor id, IP, user agent or full referrer URL is stored:
--   src/med/camp = utm_source / utm_medium / utm_campaign ([a-z0-9_-], max 64), ref = referring hostname ([a-z0-9.-], max 64).
-- Row with src = '*' and the other columns '' = the day's counted first views (used for the daily write ceiling).
CREATE TABLE IF NOT EXISTS uv_day_sources (
  day   TEXT NOT NULL,
  src   TEXT NOT NULL DEFAULT '',
  med   TEXT NOT NULL DEFAULT '',
  camp  TEXT NOT NULL DEFAULT '',
  ref   TEXT NOT NULL DEFAULT '',
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, src, med, camp, ref)
) WITHOUT ROWID;
