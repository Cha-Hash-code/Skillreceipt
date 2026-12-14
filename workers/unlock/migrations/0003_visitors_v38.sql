-- SkillReceipt v38 (MAR-55): visitor + affiliate-click counters move from Workers KV to the existing D1 database.
-- Apply ONCE, before deploying v38 (same database as accounts; no new binding):
--   npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0003_visitors_v38.sql
-- Why: the v34 counters did read-modify-write on ONE KV key per day (uv:<date>, clk:<date>). KV is eventually
-- consistent (cached reads up to 60 s) and allows 1 write per second per key, so concurrent page views overwrote
-- each other or failed, and every page view cost 2 KV writes against the 1,000/day Free limit shared with Plus
-- entitlements. D1 upserts are atomic increments, and D1 Free allows 100,000 rows written/day.
-- Ids are the same anonymous values as v34 (random sr_aid cookie or an HMAC hash); no IPs, user agents or emails.
-- WITHOUT ROWID tables: the primary key is the only index, so each upsert writes one row.

CREATE TABLE IF NOT EXISTS uv_profile (            -- one row per anonymous visitor id (first seen, distinct days)
  id        TEXT PRIMARY KEY,
  first_ms  INTEGER NOT NULL,
  last_day  TEXT NOT NULL,                         -- Eastern Time YYYY-MM-DD
  days      INTEGER NOT NULL DEFAULT 1,
  kind      TEXT NOT NULL DEFAULT 'f'              -- c = consented cookie, f = hashed fallback
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS uv_day_ids (            -- unique visitors per Eastern Time day
  day   TEXT NOT NULL,
  id    TEXT NOT NULL,
  n     INTEGER NOT NULL DEFAULT 1,                -- page views by this id that day
  ret   INTEGER NOT NULL DEFAULT 0,                -- 1 = first seen on an earlier day
  k     TEXT NOT NULL DEFAULT 'f',
  p     TEXT,                                      -- last page path
  PRIMARY KEY (day, id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS uv_day_paths (          -- page views per path per day
  day     TEXT NOT NULL,
  path    TEXT NOT NULL,
  pv      INTEGER NOT NULL DEFAULT 0,
  ret_pv  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS uv_clicks (             -- approved-partner link clicks per 10-minute Eastern Time bucket
  day     TEXT NOT NULL,
  bucket  INTEGER NOT NULL,                        -- hour*6 + minute/10 (same as the v24 clk:<date> "b" map)
  link    TEXT NOT NULL,
  n       INTEGER NOT NULL DEFAULT 0,
  ret_n   INTEGER NOT NULL DEFAULT 0,              -- clicks by returning visitors
  PRIMARY KEY (day, bucket, link)
) WITHOUT ROWID;
