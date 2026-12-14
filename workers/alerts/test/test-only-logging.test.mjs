import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
import mod from "../src/index.js";
import { runSender } from "../src/sender.js";

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;
const ONLY = "skillreceipt.official@gmail.com";
const OTHER = "other.member@example.com";
const FORBIDDEN = [ONLY, OTHER, "test-secret-not-real", "test-key-not-real", "Bearer ", "Authorization"];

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
      return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "email_" + i })) }));
    }
    throw new Error("unexpected fetch " + u.href);
  };
  seed("a".repeat(32), ONLY);
  seed("b".repeat(32), OTHER);
  return { env, calls, recipients: () => calls.resend.flatMap((b) => b.map((e) => e.to[0])) };
}

function captureLogs(fn) {
  const logs = [];
  const orig = console.log;
  console.log = (s) => logs.push(String(s));
  return Promise.resolve().then(fn).finally(() => { console.log = orig; }).then((result) => ({ result, logs }));
}

function assertLogsSafe(logs) {
  const text = logs.join("\n");
  for (const bad of FORBIDDEN) assert.doesNotMatch(text, new RegExp(bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
}

test("logging bundle: allowlist still sends only the test address", async () => {
  const t = setup({ TEST_ONLY_EMAIL: ONLY });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.testFilter, "yes");
  assert.equal(s.sent, 3);
  assert.equal(s.reminders, 1);
  assert.equal(s.followups, 1);
  assert.equal(s.digests, 1);
  assert.ok(s.skipped.test_only >= 3);
  assert.deepEqual([...new Set(t.recipients())], [ONLY]);
  assert.equal(s.resend.ok, true);
  assert.equal(s.resend.status, 200);
  assert.deepEqual(s.resend.ids, ["email_0", "email_1", "email_2"]);
  assert.equal(s.candidates.reminders, 2);
  assert.equal(s.candidates.followups, 2);
  assert.equal(s.candidates.digests, 2);
  assert.ok(s.usajobs.some((u) => u.jobs === 3 && u.ok === true));
});

test("logging bundle: malformed allowlist still sends nothing", async () => {
  const t = setup({ TEST_ONLY_EMAIL: "not-an-email" });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, ["TEST_ONLY_EMAIL_invalid"]);
  assert.equal(s.testFilter, "invalid");
  assert.equal(s.sent, undefined);
  assert.equal(t.calls.resend.length, 0);
  assert.equal(s.resend.attempted, false);
});

test("scheduled() logs dryRun, test filter, counts, USAJOBS jobs, Resend status; no addresses or keys", async () => {
  const t = setup({ TEST_ONLY_EMAIL: ONLY });
  const { logs } = await captureLogs(() => mod.scheduled({ scheduledTime: NOW }, t.env, {}));
  assert.ok(logs.some((l) => l === "sr-sender start"));
  const run = logs.find((l) => l.startsWith("sr-sender {") || l.startsWith("sr-sender {".slice(0, 10)) && l.includes("sr-sender run"));
  const line = logs.find((l) => l.includes("sr-sender run"));
  assert.ok(line, "expected sr-sender run line, got: " + JSON.stringify(logs));
  const payload = JSON.parse(line.slice(line.indexOf("{")));
  assert.equal(payload.dryRun, false);
  assert.equal(payload.testFilter, "yes");
  assert.equal(payload.candidates.digests, 2);
  assert.ok(payload.skipped.test_only >= 3);
  assert.ok(payload.usajobs.length >= 1);
  assert.equal(payload.queued.emails, 3);
  assert.equal(payload.queued.sent, 3);
  assert.equal(payload.resend.ok, true);
  assert.equal(payload.resend.status, 200);
  assert.deepEqual(payload.resend.ids, ["email_0", "email_1", "email_2"]);
  assertLogsSafe(logs);
  assert.equal(payload.testFilter, "yes");
  assert.ok(!("emails" in payload) || typeof payload.emails !== "object");
});

test("scheduled() dry run logs dryRun true and does not call Resend", async () => {
  const t = setup({ TEST_ONLY_EMAIL: ONLY, DRY_RUN: "true" });
  const { logs } = await captureLogs(() => mod.scheduled({ scheduledTime: NOW }, t.env, {}));
  const line = logs.find((l) => l.includes("sr-sender run"));
  const payload = JSON.parse(line.slice(line.indexOf("{")));
  assert.equal(payload.dryRun, true);
  assert.equal(payload.testFilter, "yes");
  assert.equal(payload.queued.emails, 3);
  assert.equal(payload.queued.sent, 0);
  assert.equal(payload.resend.attempted, false);
  assert.equal(t.calls.resend.length, 0);
  assertLogsSafe(logs);
});

test("scheduled worker fetch() is 404", async () => {
  assert.equal((await mod.fetch(new Request("https://x/"))).status, 404);
});
