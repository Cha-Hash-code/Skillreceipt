-- SkillReceipt v92: Plus billing notices (annual reminder, price-change notice, failed payment, cancellation).
-- Apply ONCE (additive; v91 ignores it). Database skillreceipt-accounts (binding ACCOUNTS_DB):
--   npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0009_plus_billing_v92.sql
-- or paste into Cloudflare dashboard -> D1 -> skillreceipt-accounts -> Console.
-- One row per Stripe subscription, kept current by the Stripe webhook (customer.subscription.*, invoice.paid).
-- The email is the checkout email, needed to send the notices the Plus Terms promise. No card data is stored.
CREATE TABLE IF NOT EXISTS plus_billing (
  sub_id               TEXT PRIMARY KEY,            -- Stripe subscription id
  email                TEXT NOT NULL,               -- lower-cased checkout email
  customer_id          TEXT,                        -- Stripe customer id
  plan                 TEXT NOT NULL CHECK (plan IN ('monthly','yearly')),
  amount_cents         INTEGER,                     -- the subscriber's own (locked) price
  currency             TEXT,
  started_at           INTEGER,                     -- epoch ms (Stripe start_date)
  period_end           INTEGER,                     -- epoch ms, next renewal
  status               TEXT NOT NULL,               -- Stripe status (active, past_due, canceled, ...)
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  annual_sent_n        INTEGER NOT NULL DEFAULT 0,  -- how many yearly reminders were sent (one per subscription year)
  annual_sent_at       INTEGER,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS plus_billing_status ON plus_billing (status, plan);
CREATE INDEX IF NOT EXISTS plus_billing_customer ON plus_billing (customer_id);
