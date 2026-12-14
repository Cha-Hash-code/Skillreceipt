-- SkillReceipt v38: alerts sender support (apply ONCE, before deploying v38 or the alerts-sender Worker):
--   npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0002_alerts_sender_v38.sql
-- Adds: reminder-email opt-in, per-subscription "already sent" job ids, a send log for the shared Resend
-- daily cap, and a small USAJOBS result cache so the sender stays inside Workers Free subrequest limits.
-- No email addresses are stored in the new tables.

ALTER TABLE alert_subscriptions ADD COLUMN reminder_emails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE alert_subscriptions ADD COLUMN seen_jobs TEXT NOT NULL DEFAULT '[]';   -- last 300 USAJOBS ids already emailed
ALTER TABLE alert_subscriptions ADD COLUMN last_checked_at INTEGER;                 -- last time the sender looked (sent or not)

CREATE TABLE IF NOT EXISTS email_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT,                                   -- NULL for sign-in/confirm emails and after account deletion
  kind        TEXT NOT NULL,                          -- signin | signup | alerts_confirm | alert_digest | reminder | account_notice
  ref         TEXT,                                   -- idempotency key, e.g. dig:<uid>:<day>, rem:<uid>:<id>:<due>:<lead>
  day         TEXT NOT NULL,                          -- UTC YYYY-MM-DD (Resend's daily cap)
  status      TEXT NOT NULL,                          -- sent | error
  provider_id TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS email_log_day ON email_log (day, status);
CREATE UNIQUE INDEX IF NOT EXISTS email_log_ref ON email_log (ref) WHERE ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS job_cache (
  qkey        TEXT PRIMARY KEY,                       -- lower(role)|lower(location)
  results     TEXT NOT NULL,                          -- JSON [{id,title,org,loc,url,closes}]
  fetched_at  INTEGER NOT NULL
);
