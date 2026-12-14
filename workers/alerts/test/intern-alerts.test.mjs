import test from "node:test";
import assert from "node:assert/strict";
import { titleMatchesRole, filterJobsByRoles, runSender, INTERN_HIRING_PATH } from "../src/sender.js";
import { alertDigestEmail } from "../src/email-templates-v45.js";
import { assertInformational, UPSELL_RE, AFFILIATE_RE } from "../../unlock/src/email-policy-v37.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";

const ROLE = "IT Security Specialist";
const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;
const UID = "a".repeat(32);

test("HiringPath titles: intern/trainee kept when a role word is present, including in parentheticals", () => {
  assert.equal(titleMatchesRole("Student Trainee (IT)", ROLE, { internPath: true }), true);
  assert.equal(titleMatchesRole("IT Intern", ROLE, { internPath: true }), true);
  assert.equal(titleMatchesRole("Cybersecurity Pathways Intern", "Cybersecurity Analyst", { internPath: true }), true);
  assert.equal(titleMatchesRole("Information Security Trainee", ROLE, { internPath: true }), true);
});

test("HiringPath titles still require role relevance; weak intern/trainee tokens alone are not enough", () => {
  assert.equal(titleMatchesRole("Student Trainee", ROLE, { internPath: true }), false);
  assert.equal(titleMatchesRole("Pathways Intern", ROLE, { internPath: true }), false);
  assert.equal(titleMatchesRole("Clinical Laboratory Intern", ROLE, { internPath: true }), false);
  /* without internPath, parentheticals are stripped and Student Trainee (IT) would drop */
  assert.equal(titleMatchesRole("Student Trainee (IT)", ROLE), false);
  assert.equal(titleMatchesRole("IT Intern", ROLE), true, "IT is a strong role word even under the regular rule");
});

test("filterJobsByRoles internPath keeps role-relevant intern titles only", () => {
  const jobs = [
    { id: "1", title: "Student Trainee (IT)" },
    { id: "2", title: "Clinical Laboratory Intern" },
    { id: "3", title: "Pathways Intern" }
  ];
  assert.deepEqual(filterJobsByRoles(jobs, [{ t: ROLE }], { internPath: true }).map((j) => j.id), ["1"]);
  assert.deepEqual(filterJobsByRoles(jobs, [{ t: ROLE }]).map((j) => j.id), []);
});

function setup({ regular = [], intern = [], plus = true, interns = true, freq = "weekly", lastChecked = null, seen = [], extra = {} } = {}) {
  const db = makeD1(M1, M2, M5);
  const kvStore = new Map();
  const kv = { async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; }, async put() { throw new Error("sender must not write KV"); } };
  const env = {
    ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-secret",
    RESEND_API_KEY: "test-key-not-real", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com",
    DRY_RUN: "false", ...extra
  };
  db.raw.prepare("INSERT INTO users (id, email, name, created_at, updated_at) VALUES (?, ?, 'T', ?, ?)").run(UID, "pat@example.com", NOW - 30 * DAY, NOW);
  if (plus) kvStore.set("ent:pat@example.com", JSON.stringify({ email: "pat@example.com", plan: "monthly", status: "active", currentPeriodEnd: NOW + 20 * DAY }));
  db.raw.prepare("INSERT INTO alert_subscriptions (user_id, roles, locations, freq, interns, status, confirmed_at, reminder_emails, updated_at, last_checked_at, seen_jobs) VALUES (?, ?, '[]', ?, ?, 'confirmed', ?, 0, ?, ?, ?)").run(
    UID, JSON.stringify([{ c: "x", t: ROLE }]), freq, interns ? 1 : 0, NOW - 10 * DAY, NOW, lastChecked, JSON.stringify(seen));
  const calls = { usajobs: [], resend: [] };
  const item = (id, title) => ({
    MatchedObjectId: id,
    MatchedObjectDescriptor: {
      PositionTitle: title, OrganizationName: "Department of Veterans Affairs",
      PositionLocationDisplay: "Remote", PositionURI: `https://www.usajobs.gov/job/${id}`, ApplicationCloseDate: "2026-12-20T23:59:59"
    }
  });
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") {
      const hp = u.searchParams.get("HiringPath") || "";
      calls.usajobs.push({ kw: u.searchParams.get("Keyword"), loc: u.searchParams.get("LocationName") || "", hp });
      const feed = hp ? intern : regular;
      return new Response(JSON.stringify({ SearchResult: { SearchResultItems: feed.map((j) => item(j.id, j.title)) } }));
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

test("Plus + interns=true queries HiringPath=student;graduates, adds Internships & Pathways section, stays informational", async () => {
  const t = setup({
    regular: [{ id: "it1", title: "IT Specialist (INFOSEC)" }],
    intern: [{ id: "in1", title: "Student Trainee (IT)" }, { id: "lab", title: "Clinical Laboratory Intern" }]
  });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.digests, 1);
  assert.equal(s.sent, 1);
  assert.equal(t.calls.usajobs.length, 2);
  assert.equal(t.calls.usajobs[0].hp, "");
  assert.equal(t.calls.usajobs[1].hp, INTERN_HIRING_PATH);
  assert.equal(t.calls.usajobs[1].kw, ROLE);
  const e = t.calls.resend[0].body[0];
  assert.match(e.subject, /Job alert: 2 new federal openings for IT Security Specialist/);
  assert.match(e.text, /IT Specialist \(INFOSEC\)/);
  assert.match(e.text, /Internships & Pathways/);
  assert.match(e.text, /Student Trainee \(IT\)/);
  assert.match(e.text, /Federal internships and Pathways roles from USAJOBS/);
  assert.match(e.text, /Private-sector internships and apprenticeships are not included/);
  assert.doesNotMatch(e.text, /Clinical Laboratory Intern/);
  assert.match(e.text, /Change what you get: https:\/\/skillreceipt\.com\/account\.html#alerts/);
  assert.match(e.text, /Unsubscribe \(one click\): https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?/);
  assert.match(e.headers["List-Unsubscribe"], /^<https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?u=/);
  assert.equal(e.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  for (const l of e.text.match(/https:\/\/\S+/g)) assert.match(l, /^https:\/\/(www\.usajobs\.gov|skillreceipt\.com)\//);
  assert.doesNotMatch(e.text, AFFILIATE_RE);
  assert.doesNotMatch(e.text.replace(/\n• [^\n]*/g, ""), UPSELL_RE);
  const seen = JSON.parse(t.db.raw.prepare("SELECT seen_jobs FROM alert_subscriptions").get().seen_jobs);
  assert.deepEqual(new Set(seen), new Set(["it1", "in1"]));
});

test("intern-only digest is sent; both sections empty means no email", async () => {
  const only = setup({
    regular: [{ id: "lab1", title: "Clinical Laboratory Scientist" }],
    intern: [{ id: "in1", title: "Student Trainee (IT)" }]
  });
  const s = await runSender(only.env, { now: NOW });
  assert.equal(s.digests, 1);
  const e = only.calls.resend[0].body[0];
  assert.match(e.subject, /Job alert: 1 new federal internship & Pathways roles for IT Security Specialist/);
  assert.match(e.text, /Internships & Pathways/);
  assert.doesNotMatch(e.text, /Clinical Laboratory Scientist/);

  const empty = setup({
    regular: [{ id: "lab1", title: "Clinical Laboratory Scientist" }],
    intern: [{ id: "lab2", title: "Medical Technologist Intern" }]
  });
  const s2 = await runSender(empty.env, { now: NOW });
  assert.equal(s2.digests, 0);
  assert.equal(empty.calls.resend.length, 0);
  assert.equal(s2.skipped.title_filtered, 1);
  const row = empty.db.raw.prepare("SELECT last_checked_at, last_sent_at FROM alert_subscriptions").get();
  assert.equal(row.last_checked_at, NOW);
  assert.equal(row.last_sent_at, null);
});

test("intern jobs already in seen_jobs or the regular section are not repeated", async () => {
  const t = setup({
    regular: [{ id: "it1", title: "IT Specialist (INFOSEC)" }],
    intern: [{ id: "it1", title: "IT Specialist (INFOSEC)" }, { id: "in1", title: "Student Trainee (IT)" }],
    seen: ["in1"]
  });
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.digests, 1);
  const e = t.calls.resend[0].body[0];
  assert.match(e.text, /IT Specialist \(INFOSEC\)/);
  assert.doesNotMatch(e.text, /Internships & Pathways/);
  assert.doesNotMatch(e.text, /Student Trainee/);
  assert.equal(e.subject, "Job alert: 1 new federal opening for IT Security Specialist");
});

test("free accounts and Plus with interns off do not run the HiringPath search", async () => {
  const free = setup({ plus: false, interns: true, regular: [{ id: "it1", title: "IT Specialist (INFOSEC)" }], intern: [{ id: "in1", title: "Student Trainee (IT)" }] });
  const s = await runSender(free.env, { now: NOW });
  assert.equal(s.digests, 1);
  assert.equal(free.calls.usajobs.length, 1);
  assert.equal(free.calls.usajobs[0].hp, "");
  assert.doesNotMatch(free.calls.resend[0].body[0].text, /Internships & Pathways/);

  const off = setup({ plus: true, interns: false, regular: [{ id: "it1", title: "IT Specialist (INFOSEC)" }], intern: [{ id: "in1", title: "Student Trainee (IT)" }] });
  await runSender(off.env, { now: NOW });
  assert.equal(off.calls.usajobs.length, 1);
  assert.doesNotMatch(off.calls.resend[0].body[0].text, /Internships & Pathways/);
});

test("HiringPath searches count against MAX_SEARCHES_PER_RUN and defer when the budget is hit", async () => {
  const t = setup({
    regular: [{ id: "it1", title: "IT Specialist (INFOSEC)" }],
    intern: [{ id: "in1", title: "Student Trainee (IT)" }],
    extra: { MAX_SEARCHES_PER_RUN: "1" }
  });
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.digests, 0);
  assert.equal(s.skipped.search_limit_next_run, 1);
  assert.equal(t.calls.resend.length, 0);
  assert.equal(t.calls.usajobs.length, 1, "regular search used the only slot");
  const row = t.db.raw.prepare("SELECT last_checked_at, last_sent_at FROM alert_subscriptions").get();
  assert.equal(row.last_checked_at, null, "incomplete intern search does not mark the subscription checked");
});

test("intern digest template is informational with manage and unsubscribe links", () => {
  const msg = alertDigestEmail({ SITE_URL: "https://skillreceipt.com" }, {
    roles: ROLE, freq: "weekly",
    jobs: [],
    internJobs: [{ title: "Student Trainee (IT)", org: "VA", loc: "Remote", url: "https://www.usajobs.gov/job/1", closes: "Dec 20, 2026" }],
    manageUrl: "https://skillreceipt.com/account.html#alerts",
    unsubUrl: "https://skillreceipt.com/api/email/unsubscribe?u=abc&s=def"
  });
  assertInformational(msg, { SITE_URL: "https://skillreceipt.com" });
  assert.match(msg.text, /Internships & Pathways/);
  assert.match(msg.text, /Unsubscribe \(one click\)/);
  assert.match(msg.text, /Change what you get/);
});
