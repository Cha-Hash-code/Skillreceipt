import test from "node:test";
import assert from "node:assert/strict";
import { runSender } from "../src/sender.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T16:17:00Z");
const DAY = 86400000, HOUR = 3600000;
const EMAIL = "skillreceipt.official@gmail.com";
const UID = "t".repeat(32);

function setup() {
  const db = makeD1(M1, M2, M5);
  const kvStore = new Map();
  const kv = { async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; }, async put(k, v) { kvStore.set(k, v); } };
  const env = {
    ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-secret",
    RESEND_API_KEY: "test-key-not-real", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com",
    DRY_RUN: "false", TEST_ONLY_EMAIL: EMAIL, PER_RUN_MAX: "25", DAILY_EMAIL_BUDGET: "50",
  };
  const q = (sql, ...a) => db.raw.prepare(sql).run(...a);
  const calls = { usajobs: 0, resend: 0 };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") {
      calls.usajobs++;
      return new Response(JSON.stringify({
        SearchResult: {
          SearchResultItems: [{
            MatchedObjectId: "job0",
            MatchedObjectDescriptor: {
              PositionTitle: "IT Specialist (INFOSEC)",
              OrganizationName: "Department of Veterans Affairs",
              PositionLocationDisplay: "Remote",
              PositionURI: "https://www.usajobs.gov/job/1000",
              ApplicationCloseDate: "2026-12-20T23:59:59",
            },
          }],
        },
      }));
    }
    if (u.href === "https://api.resend.com/emails/batch") {
      calls.resend++;
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "re_" + i })) }));
    }
    throw new Error("unexpected fetch " + u.href);
  };
  q("INSERT INTO users (id, email, name, created_at, updated_at) VALUES (?, ?, 'T', ?, ?)", UID, EMAIL, NOW - 30 * DAY, NOW - 30 * DAY);
  return { env, q, calls };
}

function insertAlert(q, lastChecked) {
  q(
    "INSERT INTO alert_subscriptions (user_id, roles, locations, freq, status, confirmed_at, reminder_emails, updated_at, last_checked_at, seen_jobs) VALUES (?, ?, ?, 'weekly', 'confirmed', ?, 0, ?, ?, '[]')",
    UID,
    JSON.stringify([{ c: "it", t: "IT Security Specialist" }]),
    JSON.stringify(["Remote"]),
    NOW - 10 * DAY,
    NOW,
    lastChecked,
  );
}

test("weekly mid-window candidate is skipped as not_due, with no USAJOBS call", async () => {
  const t = setup();
  insertAlert(t.q, NOW - 21 * HOUR);
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.candidates.digests, 1);
  assert.equal(s.skipped.not_due, 1);
  assert.equal(s.digests, 0);
  assert.deepEqual(s.usajobs, []);
  assert.equal(t.calls.usajobs, 0);
  assert.equal(t.calls.resend, 0);
  assert.equal(s.resend.attempted, false);
});

test("already-sent digest ref today is skipped as already_sent_today even if last_checked is null", async () => {
  const t = setup();
  insertAlert(t.q, null);
  t.q(
    "INSERT INTO email_log (user_id, kind, ref, day, status, provider_id, created_at) VALUES (?, 'alert_digest', ?, '2026-12-01', 'sent', 're_prev', ?)",
    UID, `dig:${UID}:2026-12-01`, NOW - 16 * HOUR,
  );
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.candidates.digests, 1);
  assert.equal(s.skipped.already_sent_today, 1);
  assert.equal(s.skipped.not_due, undefined);
  assert.equal(s.digests, 0);
  assert.equal(t.calls.usajobs, 0);
  assert.equal(t.calls.resend, 0);
});

test("due weekly row with no digest today still sends (Remote searches with a blank location)", async () => {
  const t = setup();
  insertAlert(t.q, null);
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.candidates.digests, 1);
  assert.deepEqual(s.skipped, {});
  assert.equal(s.digests, 1);
  assert.equal(t.calls.usajobs, 1);
  assert.equal(t.calls.resend, 1);
});
