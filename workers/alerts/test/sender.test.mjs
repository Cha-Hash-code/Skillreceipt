import test from "node:test";
import assert from "node:assert/strict";
import { runSender, budgetFor, unsubUrl } from "../src/sender.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
import { handleAccounts } from "../../unlock/src/accounts-v38.js";
import { UPSELL_RE, AFFILIATE_RE } from "../../unlock/src/email-policy-v37.js";

const M1 = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const M2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const M5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;

function setup(extra = {}) {
  const db = makeD1(M1, M2, M5);
  const kvStore = new Map(); let kvWrites = 0;
  const kv = { async get(k) { return kvStore.has(k) ? kvStore.get(k) : null; }, async put(k, v) { kvWrites++; kvStore.set(k, v); } };
  const env = { ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-secret", RESEND_API_KEY: "test-key-not-real", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>",
    USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", SITE_URL: "https://skillreceipt.com", DRY_RUN: "false", ...extra };
  const q = (sql, ...a) => db.raw.prepare(sql).run(...a);
  const user = (id, email, { plus = false, alerts = null, reminderEmails = 0 } = {}) => {
    q("INSERT INTO users (id, email, name, created_at, updated_at) VALUES (?, ?, 'T', ?, ?)", id, email, NOW - 30 * DAY, NOW - 30 * DAY);
    if (plus) kvStore.set(`ent:${email}`, JSON.stringify({ email, plan: "monthly", status: "active", currentPeriodEnd: NOW + 20 * DAY }));
    if (alerts || reminderEmails) q("INSERT INTO alert_subscriptions (user_id, roles, locations, freq, status, confirmed_at, reminder_emails, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      id, JSON.stringify((alerts && alerts.roles || []).map((t) => ({ c: "x", t }))), JSON.stringify(alerts && alerts.locs || []), alerts && alerts.freq || "weekly", alerts ? alerts.status || "confirmed" : "off", NOW - 10 * DAY, reminderEmails, NOW);
  };
  const reminder = (uid, id, title, due, leadDays = 30) => q("INSERT INTO reminders (user_id, id, title, due_date, data, updated_at) VALUES (?, ?, ?, ?, ?, ?)", uid, id, title, due, JSON.stringify({ leadDays }), NOW);
  const calls = { usajobs: [], resend: [] };
  const usaFor = (kw) => /nothing/i.test(kw) ? [] : Array.from({ length: 4 }, (_, i) => ({ MatchedObjectId: `${kw.slice(0, 4)}${i}`, MatchedObjectDescriptor: { PositionTitle: `${kw} (GS-${7 + i})`, OrganizationName: "Department of Veterans Affairs", PositionLocationDisplay: "Denver, Colorado", PositionURI: i === 3 ? `https://evil.example.com/job/${i}` : `https://www.usajobs.gov/job/${kw.length}${i}`, ApplicationCloseDate: "2026-12-20T23:59:59" } }));
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "data.usajobs.gov") { calls.usajobs.push(u.searchParams.get("Keyword") + "|" + (u.searchParams.get("LocationName") || "")); return new Response(JSON.stringify({ SearchResult: { SearchResultItems: usaFor(u.searchParams.get("Keyword")) } })); }
    if (u.href === "https://api.resend.com/emails/batch") { const body = JSON.parse(init.body); calls.resend.push({ body, headers: init.headers }); return new Response(JSON.stringify({ data: body.map((_, i) => ({ id: "re_" + i })) })); }
    throw new Error("unexpected fetch " + u.href);
  };
  return { env, db, q, user, reminder, calls, kvWrites: () => kvWrites, rows: (sql, ...a) => db.raw.prepare(sql).all(...a) };
}

test("dry run: builds and checks emails, sends nothing, writes nothing but the job cache", async () => {
  const t = setup({ DRY_RUN: undefined }); /* default is dry */
  t.user("a".repeat(32), "pat@example.com", { alerts: { roles: ["Electricians"] } });
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.dryRun, true); assert.equal(s.digests, 1); assert.equal(t.calls.resend.length, 0);
  assert.equal(s.emails[0].to, "p***@example.com");
  assert.equal(t.rows("SELECT * FROM email_log").length, 0);
  assert.equal(t.rows("SELECT last_checked_at FROM alert_subscriptions")[0].last_checked_at, null);
  assert.equal(t.rows("SELECT * FROM job_cache").length, 1);
  assert.equal(t.kvWrites(), 0);
});

test("digests: one Resend batch, informational, USAJOBS links only, unsubscribe headers, free = 1 role weekly, Plus = all roles", async () => {
  const t = setup();
  t.user("a".repeat(32), "free@example.com", { alerts: { roles: ["Electricians", "Plumbers"], freq: "daily", locs: ["Denver, CO"] } });
  t.user("b".repeat(32), "plus@example.com", { plus: true, alerts: { roles: ["Electricians", "Plumbers"], freq: "daily" } });
  t.user("c".repeat(32), "pending@example.com", { alerts: { roles: ["Welders"], status: "pending" } });
  t.user("d".repeat(32), "none@example.com", { alerts: { roles: ["Nothing Matches"] } });
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []); assert.equal(s.sent, 2); assert.equal(t.calls.resend.length, 1);
  assert.equal(s.skipped.no_new_jobs, 1, "no empty digests");
  const batch = t.calls.resend[0].body;
  assert.match(t.calls.resend[0].headers["Idempotency-Key"], /^sr-/);
  const free = batch.find((e) => e.to[0] === "free@example.com"), plus = batch.find((e) => e.to[0] === "plus@example.com");
  assert.match(free.subject, /^Job alert: 3 new federal openings for Electricians$/);
  assert.doesNotMatch(free.text, /Plumbers/, "free accounts get 1 role");
  assert.match(free.text, /You're getting this weekly/);
  assert.match(plus.subject, /for Electricians, Plumbers$/); assert.match(plus.text, /getting this daily/);
  for (const e of batch) {
    assert.equal(e.from, "SkillReceipt <hello@skillreceipt.com>");
    assert.doesNotMatch(e.text, /evil\.example\.com/); assert.doesNotMatch(e.text, AFFILIATE_RE);
    for (const l of e.text.match(/https:\/\/\S+/g)) assert.match(l, /^https:\/\/(www\.usajobs\.gov|skillreceipt\.com)\//);
    assert.match(e.headers["List-Unsubscribe"], /^<https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?u=[0-9a-f]{32}&s=/);
    assert.equal(e.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.doesNotMatch(e.text.replace(/\n• [^\n]*/g, ""), UPSELL_RE);
  }
  assert.equal(t.rows("SELECT * FROM email_log WHERE status = 'sent'").length, 2);
  assert.equal(JSON.parse(t.rows("SELECT seen_jobs FROM alert_subscriptions WHERE user_id = ?", "a".repeat(32))[0].seen_jobs).length, 3);
  assert.deepEqual(t.calls.usajobs.sort(), ["Electricians|", "Electricians|Denver, CO", "Nothing Matches|", "Plumbers|"].sort());
  /* same day again: nothing new is sent, USAJOBS answered from the D1 cache */
  const s2 = await runSender(t.env, { now: NOW + 3600000 });
  assert.equal(s2.digests, 0); assert.equal(t.calls.resend.length, 1); assert.equal(t.calls.usajobs.length, 4);
  /* a week later only jobs not sent before go out; with the same feed there are none, so no email */
  const s3 = await runSender(t.env, { now: NOW + 7 * DAY });
  assert.equal(s3.digests, 0); assert.ok(s3.skipped.no_new_jobs >= 2);
});

test("budget: shared with site sign-ins, capped per day and per run; suppressed and unsubscribed members are skipped", async () => {
  const t = setup({ PER_RUN_MAX: "100", DAILY_EMAIL_BUDGET: "60", RESERVE_FOR_SITE: "30" });
  for (let i = 0; i < 60; i++) t.q("INSERT INTO email_log (kind, day, status, created_at) VALUES ('signin', '2026-12-01', 'sent', ?)", NOW);
  for (let i = 0; i < 5; i++) t.user(String(i).repeat(32).slice(0, 32).replace(/./g, String(i)), `u${i}@example.com`, { alerts: { roles: [`Role${i} Electricians`] } });
  t.q("INSERT INTO email_suppressions (email, reason, created_at) VALUES ('u4@example.com', 'complaint', ?)", NOW);
  let b = await budgetFor(t.env, NOW);
  assert.equal(b.left, 0, "hard ceiling 90 (even with RESEND_DAILY_CAP 100) - 30 reserve - 60 sent today = 0");
  assert.equal((await runSender(t.env, { now: NOW })).digests, 0);
  t.q("DELETE FROM email_log WHERE id > 58"); /* 58 sent: room for 2 */
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.sent, 2); assert.equal((await budgetFor(t.env, NOW)).left, 0);
  const s2 = await runSender(t.env, { now: NOW + 25 * 3600000 }); /* next UTC day */
  assert.equal(s2.sent, 2, "remaining 3 members minus the suppressed one");
  assert.ok(t.calls.resend.every((c) => c.body.every((e) => e.to[0] !== "u4@example.com")));
});

test("reminders: Plus + opted in only, at the lead window and the day before, never twice; unsubscribe link uses k=reminders", async () => {
  const t = setup();
  const P = "e".repeat(32), F = "f".repeat(32), O = "9".repeat(32);
  t.user(P, "plus@example.com", { plus: true, reminderEmails: 1 });
  t.user(F, "free@example.com", { reminderEmails: 1 });
  t.user(O, "optout@example.com", { plus: true, reminderEmails: 0 });
  t.reminder(P, "r1", "Journeyman electrician license", "2026-12-20", 30);   /* 19 days: inside 30-day window */
  t.reminder(P, "r2", "OSHA 30 card", "2027-06-01", 30);                     /* not yet */
  t.reminder(F, "r3", "CDL medical card", "2026-12-10", 30);
  t.reminder(O, "r4", "EPA 608", "2026-12-10", 30);
  const s = await runSender(t.env, { now: NOW });
  assert.equal(s.reminders, 1); assert.equal(s.skipped.reminder_not_plus, 1);
  const e = t.calls.resend[0].body[0];
  assert.equal(e.to[0], "plus@example.com");
  assert.equal(e.subject, "Reminder: Journeyman electrician license is due Dec 20, 2026");
  assert.match(e.headers["List-Unsubscribe"], /&k=reminders>$/);
  assert.equal((await runSender(t.env, { now: NOW + 2 * 3600000 })).reminders, 0, "not twice");
  assert.equal((await runSender(t.env, { now: Date.parse("2026-12-19T14:17:00Z") })).reminders, 1, "day-before touch");
  assert.equal((await runSender(t.env, { now: Date.parse("2026-12-19T18:17:00Z") })).reminders, 0);
});

test("the unsubscribe links the sender builds are accepted by the site's accounts-v38 handler", async () => {
  const t = setup();
  const uid = "a".repeat(32);
  t.user(uid, "pat@example.com", { alerts: { roles: ["Electricians"] }, reminderEmails: 1 });
  const env = { ...t.env, ACCOUNTS_ENABLED: "true" };
  for (const kind of ["reminders", "alerts"]) {
    const u = new URL(await unsubUrl(t.env, uid, kind));
    const r = await handleAccounts(new Request(u, { method: "POST", headers: { "User-Agent": "mail" } }), env, null);
    assert.equal(r.status, 200, kind);
  }
  const row = t.rows("SELECT status, reminder_emails FROM alert_subscriptions")[0];
  assert.equal(row.reminder_emails, 0); assert.equal(row.status, "off");
});

test("refuses to send with a placeholder From address or a failed Resend call (and logs one error row)", async () => {
  const t = setup({ ACCOUNTS_FROM_EMAIL: "REPLACE_WITH_SAME_VALUE_AS_PAGES_ACCOUNTS_FROM_EMAIL" });
  t.user("a".repeat(32), "pat@example.com", { alerts: { roles: ["Electricians"] } });
  assert.deepEqual((await runSender(t.env, { now: NOW })).errors, ["ACCOUNTS_FROM_EMAIL_not_set"]);
  const t2 = setup();
  t2.user("a".repeat(32), "pat@example.com", { alerts: { roles: ["Electricians"] } });
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url).includes("resend") ? new Response("{}", { status: 429 }) : real(url, init);
  const s = await runSender(t2.env, { now: NOW });
  assert.deepEqual(s.errors, ["resend_429"]);
  assert.equal(t2.rows("SELECT * FROM email_log WHERE status = 'error'").length, 1);
  assert.equal(t2.rows("SELECT last_sent_at FROM alert_subscriptions")[0].last_sent_at, null, "will retry next run");
});

/* ---------- v38 (MAR-55) additions ---------- */
const tracker = (t, uid, id, title, employer, status, f) => t.q("INSERT INTO tracker_items (user_id, id, status, data, updated_at) VALUES (?, ?, ?, ?, ?)", uid, id, status, JSON.stringify({ t: title, c: employer, s: status, f }), NOW);

test("tracker follow-ups: Plus + reminder emails on, sent once on the follow-up date (up to 3 days late), never for offers; unsubscribe k=reminders", async () => {
  const t = setup();
  const P = "e".repeat(32), F = "f".repeat(32), O = "9".repeat(32);
  t.user(P, "plus@example.com", { plus: true, reminderEmails: 1 });
  t.user(F, "free@example.com", { reminderEmails: 1 });
  t.user(O, "optout@example.com", { plus: true, reminderEmails: 0 });
  tracker(t, P, "t1", "Apprentice Electrician", "Acme Electric", "applied", "2026-12-01");  /* today */
  tracker(t, P, "t2", "Wind Technician", "", "interview", "2026-11-29");                    /* 2 days late: still sent */
  tracker(t, P, "t3", "Lineworker", "Grid Co", "applied", "2026-11-20");                     /* too old: skipped */
  tracker(t, P, "t4", "Welder", "Weld Co", "offer", "2026-12-01");                           /* offer: no follow-up */
  tracker(t, P, "t5", "Plumber", "Pipe Co", "applied", "2026-12-05");                        /* future */
  tracker(t, P, "t6", "No date", "X", "applied", undefined);
  tracker(t, F, "t7", "HVAC Tech", "Cool Co", "applied", "2026-12-01");
  tracker(t, O, "t8", "Roofer", "Roof Co", "applied", "2026-12-01");
  const s = await runSender(t.env, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.followups, 2); assert.equal(s.skipped.followup_not_plus, 1);
  const batch = t.calls.resend[0].body;
  assert.deepEqual(batch.map((e) => e.subject).sort(), ["Follow-up reminder: Apprentice Electrician at Acme Electric", "Follow-up reminder: Wind Technician"]);
  for (const e of batch) {
    assert.equal(e.to[0], "plus@example.com");
    assert.match(e.headers["List-Unsubscribe"], /&k=reminders>$/);
    assert.match(e.text, /Unsubscribe \(one click\): https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?/);
    assert.doesNotMatch(e.text, UPSELL_RE); assert.doesNotMatch(e.text, AFFILIATE_RE);
  }
  assert.match(batch.find((e) => /Electrician/.test(e.subject)).text, /Status: Applied\nFollow up on: Dec 1, 2026/);
  assert.equal(t.rows("SELECT COUNT(*) AS n FROM email_log WHERE kind = 'followup'")[0].n, 2);
  assert.equal((await runSender(t.env, { now: NOW + 3600000 })).followups, 0, "never twice");
  assert.equal((await runSender(t.env, { now: NOW + 2 * DAY })).followups, 0, "still never twice");
});

test("daily cap: what does not fit is deferred (not dropped) and goes out on a later run without duplicates", async () => {
  const t = setup({ DAILY_EMAIL_BUDGET: "2" });
  const P = "e".repeat(32);
  t.user(P, "plus@example.com", { plus: true, reminderEmails: 1 });
  for (let i = 0; i < 5; i++) t.reminder(P, "r" + i, "License " + i, "2026-12-15", 30);
  const s1 = await runSender(t.env, { now: NOW });
  assert.equal(s1.reminders, 2); assert.equal(s1.deferred, 3); assert.equal(s1.sent, 2);
  const s2 = await runSender(t.env, { now: NOW + 3600000 });
  assert.equal(s2.reminders, 0, "same UTC day: daily budget used up"); assert.equal(s2.deferred, 3);
  const s3 = await runSender(t.env, { now: NOW + DAY });
  const s4 = await runSender(t.env, { now: NOW + DAY + 3600000 });
  const s5 = await runSender(t.env, { now: NOW + 2 * DAY });
  assert.equal(s3.reminders + s4.reminders + s5.reminders, 3);
  const subjects = t.calls.resend.flatMap((c) => c.body.map((e) => e.subject));
  assert.equal(subjects.length, 5); assert.equal(new Set(subjects).size, 5, "no duplicates");
});

test("monthly ceiling: never plans past 2,700 emails in a UTC month (Resend Free 3,000), minus the site reserve", async () => {
  const t = setup({ RESEND_MONTHLY_CAP: "999999" });
  const ins = t.db.raw.prepare("INSERT INTO email_log (kind, day, status, created_at) VALUES ('signin', ?, 'sent', ?)");
  t.db.raw.exec("BEGIN"); for (let i = 0; i < 2400; i++) ins.run("2026-11-30", NOW - DAY); t.db.raw.exec("COMMIT");
  assert.ok((await budgetFor(t.env, NOW)).left > 0, "last month's emails do not count");
  t.q("UPDATE email_log SET day = '2026-12-05'");
  const b = await budgetFor(t.env, Date.parse("2026-12-20T14:17:00Z"));
  assert.equal(b.sentThisMonth, 2400); assert.equal(b.sentToday, 0);
  assert.equal(b.left, 0, "2,700 hard ceiling - 300 reserve - 2,400 = 0, even with RESEND_MONTHLY_CAP raised");
});

test("a 365-day lead reminder is not repeated after the 90-day log cleanup (refs are kept 400 days)", async () => {
  const t = setup();
  const P = "e".repeat(32);
  t.user(P, "plus@example.com", { plus: true, reminderEmails: 1 });
  t.reminder(P, "r1", "Board certification", "2027-11-01", 365);
  t.env.ENTITLEMENTS_KV = { async get() { return JSON.stringify({ status: "active", currentPeriodEnd: NOW + 400 * DAY }); }, async put() { throw new Error("sender must not write KV"); } };
  assert.equal((await runSender(t.env, { now: NOW })).reminders, 1);
  /* 100 days later another email triggers the cleanup batch */
  t.reminder(P, "r2", "CPR card", "2027-03-15", 30);
  const later = NOW + 100 * DAY;
  const s = await runSender(t.env, { now: later });
  assert.equal(s.reminders, 1);
  assert.equal(t.calls.resend[1].body[0].subject, "Reminder: CPR card is due Mar 15, 2027");
  assert.equal((await runSender(t.env, { now: later + DAY })).reminders, 0, "board certification lead reminder not sent again");
});

test("D1 work per run stays far below the Workers Free limit of 50 queries per invocation, even with many members", async () => {
  const t = setup({ DAILY_EMAIL_BUDGET: "50", PER_RUN_MAX: "25", MAX_SEARCHES_PER_RUN: "20" });
  const db = t.env.ACCOUNTS_DB; let queries = 0;
  const counted = { ...db, prepare: (sql) => { const st = db.prepare(sql); const wrap = (s) => ({ ...s, bind: (...a) => wrap(s.bind(...a)), first: (...a) => { queries++; return s.first(...a); }, all: (...a) => { queries++; return s.all(...a); }, run: (...a) => { queries++; return s.run(...a); } }); return wrap(st); },
    batch: (stmts) => { queries++; return db.batch(stmts); } };
  for (let i = 0; i < 120; i++) {
    const uid = i.toString(16).padStart(32, "0");
    t.user(uid, `m${i}@example.com`, { plus: i % 2 === 0, alerts: { roles: [`Role${i % 30} Electricians`], freq: "daily" }, reminderEmails: 1 });
    t.reminder(uid, "r", "License " + i, "2026-12-1" + (i % 10), 30);
    tracker(t, uid, "t", "Job " + i, "Co", "applied", "2026-12-01");
  }
  const s = await runSender({ ...t.env, ACCOUNTS_DB: counted }, { now: NOW });
  assert.deepEqual(s.errors, []);
  assert.equal(s.reminders + s.followups + s.digests, 25, "per-run max");
  assert.ok(s.deferred > 0);
  assert.ok(queries <= 12, `D1 queries this run: ${queries}`);
});
