import test from "node:test";
import assert from "node:assert/strict";
import { titleMatchesRole, roleTitleTokens, filterJobsByRoles, runSender } from "../src/sender.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
import { UPSELL_RE, AFFILIATE_RE } from "../../unlock/src/email-policy-v37.js";

const ROLE = "IT Security Specialist";

test("title filter: Clinical Laboratory Scientist is dropped for IT Security Specialist", () => {
  assert.equal(titleMatchesRole("Clinical Laboratory Scientist", ROLE), false);
});

test("title filter: IT Specialist (INFOSEC) is kept for IT Security Specialist (parentheticals ignored)", () => {
  assert.equal(titleMatchesRole("IT Specialist (INFOSEC)", ROLE), true);
  assert.ok(roleTitleTokens("IT Specialist (INFOSEC)").includes("it"));
  assert.ok(!roleTitleTokens("IT Specialist (INFOSEC)").includes("infosec"));
});

test("title filter: shares a meaningful word, not only a generic title noun", () => {
  assert.equal(titleMatchesRole("Information Security Specialist", ROLE), true, "security is meaningful");
  assert.equal(titleMatchesRole("Human Resources Specialist", ROLE), false, "specialist alone is not enough");
  assert.equal(titleMatchesRole("IT Manager", ROLE), true, "IT is meaningful");
  assert.equal(titleMatchesRole("Security Guard", ROLE), true, "security is meaningful");
});

test("title filter: stopwords and empty titles do not match", () => {
  assert.equal(titleMatchesRole("", ROLE), false);
  assert.equal(titleMatchesRole("The and of for", ROLE), false);
  assert.equal(titleMatchesRole("Clinical Laboratory Scientist", ""), false);
});

test("filterJobsByRoles keeps matching titles only", () => {
  const jobs = [
    { id: "1", title: "Clinical Laboratory Scientist", url: "https://www.usajobs.gov/job/1" },
    { id: "2", title: "IT Specialist (INFOSEC)", url: "https://www.usajobs.gov/job/2" },
    { id: "3", title: "Nurse (Clinical)", url: "https://www.usajobs.gov/job/3" }
  ];
  const kept = filterJobsByRoles(jobs, [{ t: ROLE }]);
  assert.deepEqual(kept.map((j) => j.id), ["2"]);
});

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;
const UID = "a".repeat(32);

function setupFeed(items, extra = {}) {
  const db = makeD1(M1, M2, M5);
  const env = {
    ACCOUNTS_DB: db, ENTITLEMENTS_KV: { async get() { return null; }, async put() {} },
    ENTITLEMENT_SIGNING_SECRET: "test-secret", RESEND_API_KEY: "test-key-not-real",
    ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com",
    DRY_RUN: "false", ...extra
  };
  db.raw.prepare("INSERT INTO users (id, email, name, created_at, updated_at) VALUES (?, ?, 'T', ?, ?)").run(UID, "pat@example.com", NOW - 30 * DAY, NOW);
  db.raw.prepare("INSERT INTO alert_subscriptions (user_id, roles, locations, freq, status, confirmed_at, reminder_emails, updated_at) VALUES (?, ?, '[]', 'weekly', 'confirmed', ?, 0, ?)").run(
    UID, JSON.stringify([{ c: "x", t: ROLE }]), NOW - 10 * DAY, NOW);
  const calls = { resend: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") {
      return new Response(JSON.stringify({ SearchResult: { SearchResultItems: items } }));
    }
    if (u.href === "https://api.resend.com/emails/batch") {
      const body = JSON.parse(init.body);
      calls.resend.push({ body, headers: init.headers });
      return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "re_" + i })) }));
    }
    throw new Error("unexpected fetch " + u.href);
  };
  return { env, db, calls };
}

const job = (id, title, url = `https://www.usajobs.gov/job/${id}`) => ({
  MatchedObjectId: id,
  MatchedObjectDescriptor: {
    PositionTitle: title, OrganizationName: "Department of Veterans Affairs",
    PositionLocationDisplay: "Remote", PositionURI: url, ApplicationCloseDate: "2026-12-20T23:59:59"
  }
});

test("digest drops Clinical Laboratory Scientist, keeps IT Specialist (INFOSEC), has manage + unsubscribe links, stays informational", async () => {
  const t = setupFeed([
    job("lab1", "Clinical Laboratory Scientist"),
    job("it1", "IT Specialist (INFOSEC)"),
    job("bad", "IT Specialist (INFOSEC)", "https://evil.example.com/job/9")
  ]);
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.digests, 1);
  assert.equal(s.sent, 1);
  assert.equal(s.titleFilter.dropped, 1);
  assert.equal(s.titleFilter.kept, 1);
  const e = t.calls.resend[0].body[0];
  assert.match(e.subject, /Job alert: 1 new federal opening for IT Security Specialist/);
  assert.match(e.text, /IT Specialist \(INFOSEC\)/);
  assert.doesNotMatch(e.text, /Clinical Laboratory Scientist/);
  assert.match(e.text, /Change what you get: https:\/\/skillreceipt\.com\/account\.html#alerts/);
  assert.match(e.text, /Unsubscribe \(one click\): https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?/);
  assert.match(e.headers["List-Unsubscribe"], /^<https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?u=/);
  assert.equal(e.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  for (const l of e.text.match(/https:\/\/\S+/g)) assert.match(l, /^https:\/\/(www\.usajobs\.gov|skillreceipt\.com)\//);
  assert.doesNotMatch(e.text, AFFILIATE_RE);
  assert.doesNotMatch(e.text.replace(/\n• [^\n]*/g, ""), UPSELL_RE);
  assert.doesNotMatch(e.text, /upgrade to plus|newsletter|postal address|mailing address/i);
  assert.match(e.text, /Unsubscribe/);
  assert.doesNotMatch(e.text, /(?<!un)subscribe to/i);
  assert.match(e.from, /skillreceipt\.com/);
});

test("empty result after title filter means no email, not an empty digest", async () => {
  const t = setupFeed([job("lab1", "Clinical Laboratory Scientist"), job("lab2", "Medical Technologist")]);
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.digests, 0);
  assert.equal(s.sent, undefined);
  assert.equal(t.calls.resend.length, 0);
  assert.equal(s.skipped.title_filtered, 1);
  assert.equal(s.titleFilter.dropped, 2);
  assert.equal(s.titleFilter.kept, 0);
  const row = t.db.raw.prepare("SELECT last_checked_at, last_sent_at, seen_jobs FROM alert_subscriptions").get();
  assert.equal(row.last_checked_at, NOW, "checked so we do not retry every hour");
  assert.equal(row.last_sent_at, null);
});
