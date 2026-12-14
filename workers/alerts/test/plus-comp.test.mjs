import test from "node:test";
import assert from "node:assert/strict";
import { runSender, isPlus, compIsPlus, entIsPlus, budgetFor, HARD_DAILY_CEILING, HARD_MONTHLY_CEILING } from "../src/sender.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;
const HOUR = 3600000;

function setup(extra = {}) {
  const db = makeD1(M1, M2, M5);
  const kvStore = new Map();
  const kv = { async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; }, async put() { throw new Error("sender must not write KV"); } };
  const env = {
    ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-secret",
    RESEND_API_KEY: "test-key-not-real", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com",
    DRY_RUN: "false", ...extra
  };
  const q = (sql, ...a) => db.raw.prepare(sql).run(...a);
  const user = (id, email, { plus = false, compUntil = null, compLifetime = 0, alerts = null } = {}) => {
    q("INSERT INTO users (id, email, name, created_at, updated_at, comp_until, comp_lifetime) VALUES (?, ?, 'T', ?, ?, ?, ?)",
      id, email, NOW - 30 * DAY, NOW - 30 * DAY, compUntil, compLifetime);
    if (plus) kvStore.set(`ent:${email}`, JSON.stringify({ email, plan: "monthly", status: "active", currentPeriodEnd: NOW + 20 * DAY }));
    if (alerts) q("INSERT INTO alert_subscriptions (user_id, roles, locations, freq, status, confirmed_at, reminder_emails, updated_at, last_checked_at) VALUES (?, ?, '[]', ?, 'confirmed', ?, 0, ?, ?)",
      id, JSON.stringify((alerts.roles || []).map((t) => ({ c: "x", t }))), alerts.freq || "weekly", NOW - 10 * DAY, NOW, alerts.lastChecked ?? null);
  };
  const calls = { usajobs: [], resend: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") {
      const kw = u.searchParams.get("Keyword");
      calls.usajobs.push(kw + "|" + (u.searchParams.get("LocationName") || "") + (u.searchParams.get("HiringPath") ? "|hp:" + u.searchParams.get("HiringPath") : ""));
      const items = Array.from({ length: 3 }, (_, i) => ({
        MatchedObjectId: `${kw.slice(0, 4)}${i}`,
        MatchedObjectDescriptor: { PositionTitle: `${kw} Specialist`, OrganizationName: "Department of Veterans Affairs", PositionLocationDisplay: "Denver, Colorado", PositionURI: `https://www.usajobs.gov/job/${kw.length}${i}`, ApplicationCloseDate: "2026-12-20T23:59:59" }
      }));
      return new Response(JSON.stringify({ SearchResult: { SearchResultItems: items } }));
    }
    if (u.href === "https://api.resend.com/emails/batch") {
      const body = JSON.parse(init.body);
      calls.resend.push({ body, headers: init.headers });
      return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "re_" + i })) }));
    }
    throw new Error("unexpected fetch " + u.href);
  };
  return { env, db, q, user, calls, kvStore };
}

test("compIsPlus / entIsPlus match referrals-v40 compFor and paid entitlement rules", () => {
  assert.equal(compIsPlus({ comp_lifetime: 1 }, NOW), true);
  assert.equal(compIsPlus({ comp_lifetime: 0, comp_until: NOW + DAY }, NOW), true);
  assert.equal(compIsPlus({ comp_until: NOW }, NOW), false, "comp_until must be strictly in the future");
  assert.equal(compIsPlus({ comp_until: NOW - 1 }, NOW), false);
  assert.equal(compIsPlus({ comp_lifetime: 0, comp_until: null }, NOW), false);
  assert.equal(compIsPlus(null, NOW), false);
  assert.equal(entIsPlus({ status: "active", currentPeriodEnd: NOW + DAY }, NOW), true);
  assert.equal(entIsPlus({ status: "canceled", currentPeriodEnd: NOW + DAY }, NOW), true);
  assert.equal(entIsPlus({ status: "canceled", currentPeriodEnd: NOW - DAY }, NOW), false);
  assert.equal(entIsPlus({ status: "past_due", currentPeriodEnd: NOW + DAY }, NOW), false);
});

test("isPlus: paid KV, future comp_until, and comp_lifetime each count; expired comp does not", async () => {
  const t = setup();
  const env = t.env;
  assert.equal(await isPlus(env, "none@example.com", NOW, { email: "none@example.com" }), false);
  assert.equal(await isPlus(env, "none@example.com", NOW, { comp_until: NOW + DAY }), true);
  assert.equal(await isPlus(env, "none@example.com", NOW, { comp_until: NOW - DAY }), false);
  assert.equal(await isPlus(env, "none@example.com", NOW, { comp_lifetime: 1 }), true);
  t.kvStore.set("ent:paid@example.com", JSON.stringify({ email: "paid@example.com", plan: "monthly", status: "active", currentPeriodEnd: NOW + DAY }));
  assert.equal(await isPlus(env, "paid@example.com", NOW, { comp_until: null, comp_lifetime: 0 }), true);
  t.kvStore.set("ent:ended@example.com", JSON.stringify({ email: "ended@example.com", plan: "monthly", status: "canceled", currentPeriodEnd: NOW - DAY }));
  assert.equal(await isPlus(env, "ended@example.com", NOW, { comp_until: NOW + DAY }), true, "expired paid + live comp is Plus");
  assert.equal(await isPlus(env, "ended@example.com", NOW, { comp_lifetime: 0, comp_until: NOW - 1 }), false);
});

test("comp_until in the future with freq=daily gets a daily digest (no paid KV)", async () => {
  const t = setup();
  t.user("a".repeat(32), "comp@example.com", { compUntil: NOW + 20 * DAY, alerts: { roles: ["Electricians"], freq: "daily" } });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.digests, 1);
  assert.equal(s.sent, 1);
  assert.match(t.calls.resend[0].body[0].text, /getting this daily/);
  /* 25 hours later, daily is due again */
  const s2 = await runSender(t.env, { now: NOW + 25 * HOUR });
  assert.equal(s2.digests, 0, "same jobs already seen");
  assert.equal(s2.skipped.no_new_jobs, 1);
});

test("comp_lifetime with freq=daily gets a daily digest", async () => {
  const t = setup();
  t.user("b".repeat(32), "life@example.com", { compLifetime: 1, alerts: { roles: ["Electricians"], freq: "daily" } });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.digests, 1);
  assert.match(t.calls.resend[0].body[0].text, /getting this daily/);
});

test("expired comp_until with freq=daily is treated as weekly (free)", async () => {
  const t = setup();
  t.user("c".repeat(32), "expired@example.com", { compUntil: NOW - DAY, alerts: { roles: ["Electricians"], freq: "daily" } });
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.digests, 1);
  assert.match(t.calls.resend[0].body[0].text, /getting this weekly/);
  /* a day later, weekly is not due */
  const s2 = await runSender(t.env, { now: NOW + 25 * HOUR });
  assert.equal(s2.digests, 0);
});

test("free account with freq=daily still gets weekly, paid Plus still gets daily", async () => {
  const t = setup();
  t.user("d".repeat(32), "free@example.com", { alerts: { roles: ["Electricians"], freq: "daily" } });
  t.user("e".repeat(32), "paid@example.com", { plus: true, alerts: { roles: ["Electricians"], freq: "daily" } });
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.digests, 2);
  const free = t.calls.resend[0].body.find((e) => e.to[0] === "free@example.com");
  const paid = t.calls.resend[0].body.find((e) => e.to[0] === "paid@example.com");
  assert.match(free.text, /getting this weekly/);
  assert.match(paid.text, /getting this daily/);
});

test("Resend Free caps still hold: hard ceilings 90/day and 2,700/month, reserves unchanged", async () => {
  assert.equal(HARD_DAILY_CEILING, 90);
  assert.equal(HARD_MONTHLY_CEILING, 2700);
  const t = setup({ RESEND_DAILY_CAP: "100", RESERVE_FOR_SITE: "30", DAILY_EMAIL_BUDGET: "50", PER_RUN_MAX: "25" });
  const b = await budgetFor(t.env, NOW);
  assert.equal(b.left, 25, "per-run max is the tightest with an empty log");
  const t2 = setup({ RESEND_DAILY_CAP: "999", RESERVE_FOR_SITE: "30", DAILY_EMAIL_BUDGET: "50" });
  const ins = t2.db.raw.prepare("INSERT INTO email_log (kind, day, status, created_at) VALUES ('signin', ?, 'sent', ?)");
  t2.db.raw.exec("BEGIN"); for (let i = 0; i < 60; i++) ins.run("2026-12-01", NOW); t2.db.raw.exec("COMMIT");
  const b2 = await budgetFor(t2.env, NOW);
  assert.equal(b2.left, 0, "90 hard ceiling - 30 reserve - 60 already sent = 0, even if RESEND_DAILY_CAP is raised");
});
