-- SkillReceipt v40: server-side referral rewards (PREPARED, NOT APPLIED).
-- Apply ONCE, before deploying v40 (same database as accounts; no new binding):
--   npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0005_referrals_v40.sql
-- Until it is applied AND the Pages variable REFERRALS_ENABLED="true" is set, v40 behaves exactly like v39.
-- Privacy: referred people are stored by user id plus a SHA-256 hash of their canonical email (for "each person counts
-- once"); no raw referee email, IP address or user agent is stored in these tables.

-- Applied Plus comp (the grant). comp_until = epoch ms when free Plus ends; comp_lifetime = 1 means "Plus free for life".
ALTER TABLE users ADD COLUMN comp_until INTEGER;
ALTER TABLE users ADD COLUMN comp_lifetime INTEGER NOT NULL DEFAULT 0;

-- One server-issued code per member, e.g. PAT-7KQ2 (same shape the site already parses from ?ref=).
CREATE TABLE IF NOT EXISTS referral_codes (
  code        TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL
);

-- A ref code captured when someone asks for a sign-up link, kept until they open the link (account created) or 24 h.
CREATE TABLE IF NOT EXISTS referral_pending (
  email_hash  TEXT PRIMARY KEY,
  code        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS referral_pending_code ON referral_pending (code, expires_at);

-- One row per referred person (ever). status 'verified' = counts toward the 3-sign-up reward; 'blocked' = recorded, never counts.
CREATE TABLE IF NOT EXISTS referrals (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id        TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  referee_id         TEXT UNIQUE REFERENCES users (id) ON DELETE SET NULL,
  referee_email_hash TEXT NOT NULL UNIQUE,            -- canonical email hash: one referral per person, ever
  code               TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('verified','blocked')),
  block_reason       TEXT,
  verified_at        INTEGER NOT NULL,                -- = account created by opening the emailed link
  paid_at            INTEGER,                         -- first paid Stripe payment after the referral (webhook)
  paid_plan          TEXT,
  refunded_at        INTEGER,                         -- any refund or dispute seen
  paid_counted_at    INTEGER,                         -- passed the 7-day refund window and counts toward lifetime
  paid_disqualified  TEXT,                            -- 'refunded' | 'disputed' | 'ended_in_window'
  review_flag        TEXT,                            -- e.g. refunded after it already counted (owner review)
  created_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS referrals_referrer ON referrals (referrer_id, status);

-- The reward ledger: one row per referrer per tier (PRIMARY KEY = "each milestone can be earned once").
CREATE TABLE IF NOT EXISTS referral_rewards (
  referrer_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tier           TEXT NOT NULL CHECK (tier IN ('month','lifetime')),
  status         TEXT NOT NULL CHECK (status IN ('granted','pending_review','revoked')),
  earned_at      INTEGER NOT NULL,
  granted_at     INTEGER,
  comp_from      INTEGER,
  comp_until     INTEGER,                             -- NULL for lifetime
  billing_action INTEGER NOT NULL DEFAULT 0,          -- 1 = referrer had paid Stripe Plus when earned: free time starts after that paid period (billing is never changed)
  basis          TEXT NOT NULL DEFAULT '[]',          -- referral ids that earned it
  PRIMARY KEY (referrer_id, tier)
);

-- Stripe event ids already applied to referrals (the unlock worker keeps its own 7-day KV dedupe).
CREATE TABLE IF NOT EXISTS referral_events (
  event_id    TEXT PRIMARY KEY,
  created_at  INTEGER NOT NULL
);
