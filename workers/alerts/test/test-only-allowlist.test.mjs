import test from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
import { runSender } from "../src/sender.js";

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;
const ONLY = "skillreceipt.official@gmail.com";
const OTHER = "other.member@example.com";

function setup(extra = {}) {
  const db = makeD1(M1, M2, M5);
  const kvStore = new Map();
  const kv = { async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; }, async put(k, v) { kvStore.set(k, v); } };
  const env = {
    ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-secret-not-real",
    RESEND_API_KEY: "test-key-not-real", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com",
    DRY_RUN: "false", ...extra
  };
  const q = (sql, ...a) => db.raw.prepare(sql).run(...a);
  const seed = (id, email) => {
    q("INSERT INTO users (id, email, name, created_at, updated_at) VALUES (?, ?, 'T', ?, ?)", id, email, NOW - 30 * DAY, NOW - 30 * DAY);
    kvStore.set(`ent:${email}`, JSON.stringify({ email, plan: "monthly", status: "active", currentPeriodEnd: NOW + 20 * DAY }));
    q("INSERT INTO alert_subscriptions (user_id, roles, locations, freq, status, confirmed_at, reminder_emails, updated_at) VALUES (?, ?, '[]', 'weekly', 'confirmed', ?, 1, ?)",
      id, JSON.stringify([{ c: "x", t: "Electricians" }]), NOW - 10 * DAY, NOW);
    q("INSERT INTO reminders (user_id, id, title, due_date, data, updated_at) VALUES (?, 'r1', 'Journeyman license', '2026-12-20', '{\"leadDays\":30}', ?)", id, NOW);
    q("INSERT INTO tracker_items (user_id, id, status, data, updated_at) VALUES (?, 't1', 'applied', ?, ?)",
      id, JSON.stringify({ t: "Apprentice Electrician", c: "Acme Electric", s: "applied", f: "2026-12-01" }), NOW);
  };
  const calls = { usajobs: [], resend: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") {
      calls.usajobs.push(u.searchParams.get("Keyword"));
      const items = Array.from({ length: 3 }, (_, i) => ({
        MatchedObjectId: "job" + i,
        MatchedObjectDescriptor: {
          PositionTitle: "Electrician (GS-7)", OrganizationName: "Department of Veterans Affairs",
          PositionLocationDisplay: "Denver, Colorado", PositionURI: `https://www.usajobs.gov/job/${i}`,
          ApplicationCloseDate: "2026-12-20T23:59:59"
        }
      }));
      return new Response(JSON.stringify({ SearchResult: { SearchResultItems: items } }));
    }
    if (u.href === "https://api.resend.com/emails/batch") {
      const body = JSON.parse(init.body);
      calls.resend.push(body);
      return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "re_" + i })) }));
    }
    throw new Error("unexpected fetch " + u.href);
  };
  seed("a".repeat(32), ONLY);
  seed("b".repeat(32), OTHER);
  return { env, calls, recipients: () => calls.resend.flatMap((b) => b.map((e) => e.to[0])) };
}

test("TEST_ONLY_EMAIL allowlist: only skillreceipt.official@gmail.com is sent (digest, reminder, follow-up)", async () => {
  const t = setup({ TEST_ONLY_EMAIL: ONLY });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.reminders, 1);
  assert.equal(s.followups, 1);
  assert.equal(s.digests, 1);
  assert.equal(s.sent, 3);
  assert.ok(s.skipped.test_only >= 3, "other member's reminder, follow-up and digest skipped");
  assert.deepEqual([...new Set(t.recipients())], [ONLY]);
  assert.equal(t.calls.resend.length, 1);
});

test("TEST_ONLY_EMAIL comparison is case-insensitive and trims whitespace", async () => {
  const t = setup({ TEST_ONLY_EMAIL: "  SKILLRECEIPT.OFFICIAL@GMAIL.COM  " });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.sent, 3);
  assert.deepEqual([...new Set(t.recipients())], [ONLY]);
});

test("unset or blank TEST_ONLY_EMAIL does not filter (same as original)", async () => {
  for (const extra of [{}, { TEST_ONLY_EMAIL: "" }, { TEST_ONLY_EMAIL: "   " }]) {
    const t = setup(extra);
    const s = await runSender(t.env, { now: NOW });
    assert.deepEqual(s.errors, []);
    assert.equal(s.sent, 6, `expected both members when ${JSON.stringify(extra)}`);
    assert.equal(s.skipped.test_only, undefined);
    assert.deepEqual([...new Set(t.recipients())].sort(), [OTHER, ONLY]);
  }
});

test("malformed TEST_ONLY_EMAIL is fail-closed: send nothing", async () => {
  const bad = [
    "not-an-email",
    "foo@",
    "@gmail.com",
    "a@b,c@d.com",
    "SkillReceipt <skillreceipt.official@gmail.com>",
    "skillreceipt.official@gmail.com,other@example.com",
    "*",
    "true"
  ];
  for (const val of bad) {
    const t = setup({ TEST_ONLY_EMAIL: val });
    const s = await runSender(t.env, { now: NOW });
    assert.deepEqual(s.errors, ["TEST_ONLY_EMAIL_invalid"], JSON.stringify(val));
    assert.equal(s.sent, undefined, JSON.stringify(val));
    assert.equal(s.reminders, 0, JSON.stringify(val));
    assert.equal(s.followups, 0, JSON.stringify(val));
    assert.equal(s.digests, 0, JSON.stringify(val));
    assert.equal(t.calls.resend.length, 0, JSON.stringify(val));
    assert.equal((s.emails || []).length, 0);
  }
});

