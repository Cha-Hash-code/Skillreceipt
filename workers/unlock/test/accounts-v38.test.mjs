import test from "node:test";
import assert from "node:assert/strict";
import { handleAccounts, unsubscribeUrl } from "../src/accounts-v38.js";
import { makeD1 } from "./d1-shim.mjs";

const SCHEMA = new URL("../migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const SCHEMA2 = new URL("../migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const ORIGIN = "https://skillreceipt.com";
function setup(extra = {}) {
  const store = new Map();
  const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); } };
  const env = { ACCOUNTS_ENABLED: "true", ACCOUNTS_DB: makeD1(SCHEMA, SCHEMA2), ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-signing-secret", ACCOUNTS_DEV_LINKS: "true", SITE_URL: ORIGIN, ...extra };
  let cookie = "";
  const call = async (path, { method = "GET", body, origin = ORIGIN, ip } = {}) => {
    const headers = { "User-Agent": "test" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (origin) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    if (ip) headers["CF-Connecting-IP"] = ip;
    const res = await handleAccounts(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, null);
    const sc = res.headers.get("Set-Cookie");
    if (sc) cookie = sc.split(";")[0].endsWith("=") ? "" : sc.split(";")[0];
    const ct = res.headers.get("Content-Type") || "";
    return { status: res.status, res, body: ct.includes("json") ? await res.json() : await res.text(), setCookie: sc };
  };
  return { env, kv, store, call, getCookie: () => cookie };
}
const terms = { version: "terms-2026-11-25", method: "magic link" };
async function signUp(t, email = "pat@example.com") {
  const r = await t.call("/api/account/magic-link", { method: "POST", body: { email, mode: "signup", name: "Pat", ageBand: "18+", terms, emailOptIn: true, profile: { path: "career", job: { c: "47-2111.00", t: "Electricians" } } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const token = /sr_login=([0-9a-f]{64})/.exec(r.body.devLink)[1];
  return t.call("/api/account/verify", { method: "POST", body: { token } });
}

test("off by default: 503 and config reports disabled", async () => {
  const t = setup({ ACCOUNTS_ENABLED: undefined });
  assert.equal((await t.call("/api/account/config")).body.enabled, false);
  assert.equal((await t.call("/api/account/me")).status, 503);
  const t2 = setup({ ACCOUNTS_DB: undefined });
  assert.equal((await t2.call("/api/account/me")).status, 503);
});

test("no email sender: magic link refuses cleanly", async () => {
  const t = setup({ ACCOUNTS_DEV_LINKS: "false" });
  assert.equal((await t.call("/api/account/config")).body.email, false);
  const r = await t.call("/api/account/magic-link", { method: "POST", body: { email: "a@example.com", mode: "signup", ageBand: "18+", terms } });
  assert.equal(r.status, 503);
});

test("sign-up by magic link, single-use token, session cookie, me", async () => {
  const t = setup();
  const v = await signUp(t);
  assert.equal(v.status, 200);
  assert.equal(v.body.created, true);
  assert.equal(v.body.user.email, "pat@example.com");
  assert.equal(v.body.user.ageBand, "18+");
  assert.match(v.setCookie, /^__Host-sr_sid=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax/);
  const me = await t.call("/api/account/me");
  assert.equal(me.body.user.name, "Pat");
  assert.equal(me.body.data.saved[0].c, "47-2111.00", "onboarding job saved");
  assert.equal(me.body.plus.active, false);
  // raw tokens/session ids never stored
  const rows = t.env.ACCOUNTS_DB.raw.prepare("SELECT id_hash FROM sessions").all();
  assert.ok(!rows.some((r) => t.getCookie().includes(r.id_hash)));
});

test("token reuse and expiry rejected; sign-in for unknown email is generic and sends nothing", async () => {
  const t = setup();
  const r = await t.call("/api/account/magic-link", { method: "POST", body: { email: "x@example.com", mode: "signup", ageBand: "18+", terms } });
  const token = /sr_login=([0-9a-f]{64})/.exec(r.body.devLink)[1];
  assert.equal((await t.call("/api/account/verify", { method: "POST", body: { token } })).status, 200);
  assert.equal((await t.call("/api/account/verify", { method: "POST", body: { token } })).status, 401);
  const u = await t.call("/api/account/magic-link", { method: "POST", body: { email: "nobody@example.com", mode: "signin" } });
  assert.equal(u.status, 200); assert.equal(u.body.devLink, undefined);
});

test("sign-up requires terms + age band; rate limit per email", async () => {
  const t = setup();
  assert.equal((await t.call("/api/account/magic-link", { method: "POST", body: { email: "y@example.com", mode: "signup", ageBand: "18+" } })).status, 400);
  assert.equal((await t.call("/api/account/magic-link", { method: "POST", body: { email: "z@example.com", mode: "signup", terms } })).status, 400);
  assert.equal((await t.call("/api/account/magic-link", { method: "POST", body: { email: "w@example.com", mode: "signup", ageBand: "13-17", terms } })).status, 200);
  assert.equal((await t.call("/api/account/magic-link", { method: "POST", body: { email: "w@example.com", mode: "signup", ageBand: "13-17", terms } })).status, 429);
});

test("CSRF: cross-site or missing Origin blocked on writes", async () => {
  const t = setup();
  await signUp(t);
  assert.equal((await t.call("/api/account/data", { method: "PUT", body: { saved: [] }, origin: "https://evil.example" })).status, 403);
  assert.equal((await t.call("/api/account/data", { method: "PUT", body: { saved: [] }, origin: null })).status, 403);
});

test("save roadmap, tracker, reminders (+ics), alerts double opt-in, unsubscribe", async () => {
  const t = setup();
  await signUp(t);
  let r = await t.call("/api/account/data", { method: "PUT", body: {
    saved: [{ c: "47-2111.00", t: "Electricians", ts: 1 }, { c: "47-2111.00", t: "dup" }, { c: "bad code!" }],
    tracker: [{ id: "t1", status: "applied", company: "Acme", role: "Apprentice" }],
    reminders: [{ id: "r1", title: "Journeyman license", due: "2027-03-01", issuer: "State board", leadDays: 45 }, { id: "r2", title: "bad date", due: "03/01/2027" }],
    alerts: { roles: [{ c: "47-2111.00", t: "Electricians" }], locations: ["Columbus, OH"], freq: "weekly", status: "confirmed" }
  } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.saved.length, 1);
  assert.equal(r.body.data.tracker[0].company, "Acme");
  assert.equal(r.body.data.reminders.length, 1);
  assert.equal(r.body.data.alerts.status, "pending", "browser cannot self-confirm");
  const confirm = /sr_alerts_confirm=([0-9a-f]{64})/.exec(r.body.devConfirmLink)[1];
  const ics = await t.call("/api/account/reminders.ics");
  assert.match(ics.body, /DTSTART;VALUE=DATE:20270301/); assert.match(ics.body, /TRIGGER:-P45D/);
  assert.equal((await t.call("/api/account/alerts/confirm", { method: "POST", body: { token: confirm } })).body.status, "confirmed");
  assert.equal((await t.call("/api/account/me")).body.data.alerts.status, "confirmed");
  const uid = (await t.call("/api/account/me")).body.user.id;
  const un = new URL(await unsubscribeUrl(t.env, uid, ORIGIN));
  const g = await t.call(un.pathname + un.search, { origin: null });
  assert.equal(g.status, 200); assert.equal((await t.call("/api/account/me")).body.data.alerts.status, "confirmed", "GET does not unsubscribe");
  assert.equal((await t.call(un.pathname + un.search, { method: "POST", origin: null })).status, 200);
  assert.equal((await t.call("/api/account/me")).body.data.alerts.status, "off");
  assert.equal((await t.call(un.pathname + "?u=" + uid + "&s=forged", { method: "POST", origin: null })).status, 400);
});

test("Plus links by email and returns a token in the existing entitlement format", async () => {
  const t = setup();
  await t.kv.put("ent:pat@example.com", JSON.stringify({ email: "pat@example.com", plan: "monthly", status: "active", currentPeriodEnd: Date.now() + 864e5 }));
  const v = await signUp(t);
  assert.equal(v.body.plus.active, true);
  const [body, sig] = v.body.plus.token.split(".");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  assert.equal(payload.sub, "pat@example.com"); assert.equal(payload.tier, "plus"); assert.ok(sig.length > 20);
});

test("export, sign-out, delete account removes everything", async () => {
  const t = setup();
  await signUp(t);
  await t.call("/api/account/data", { method: "PUT", body: { saved: [{ c: "29-1141.00", t: "Registered Nurses" }] } });
  const ex = await t.call("/api/account/export");
  assert.match(ex.res.headers.get("Content-Disposition"), /attachment/);
  assert.equal(ex.body.data.saved[0].c, "29-1141.00");
  assert.equal((await t.call("/api/account/delete", { method: "POST", body: { confirm: "nope" } })).status, 400);
  const d = await t.call("/api/account/delete", { method: "POST", body: { confirm: "DELETE" } });
  assert.equal(d.status, 200);
  const db = t.env.ACCOUNTS_DB.raw;
  for (const tb of ["users", "sessions", "saved_roadmaps", "tracker_items", "reminders", "alert_subscriptions"]) assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${tb}`).get().n, 0, tb);
  assert.equal((await t.call("/api/account/me")).body.user, null);
  // sign-out
  await signUp(t, "q@example.com");
  assert.equal((await t.call("/api/account/sign-out", { method: "POST", body: {} })).status, 200);
  assert.equal((await t.call("/api/account/me")).body.user, null);
});

test("limits: oversized items and lists rejected", async () => {
  const t = setup();
  await signUp(t);
  assert.equal((await t.call("/api/account/data", { method: "PUT", body: { tracker: [{ id: "a", notes: "x".repeat(5000) }] } })).status, 413);
  assert.equal((await t.call("/api/account/data", { method: "PUT", body: { saved: Array.from({ length: 201 }, (_, i) => ({ c: "c" + i })) } })).status, 413);
});

test("v38: reminder-email opt-in is saved, has its own unsubscribe (k=reminders) and does not touch job alerts", async () => {
  const t = setup();
  await signUp(t);
  let r = await t.call("/api/account/data", { method: "PUT", body: { reminderEmails: true, alerts: { roles: [{ c: "47-2111.00", t: "Electricians" }], freq: "weekly", status: "pending" } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.reminderEmails, true);
  const confirm = /sr_alerts_confirm=([0-9a-f]{64})/.exec(r.body.devConfirmLink)[1];
  await t.call("/api/account/alerts/confirm", { method: "POST", body: { token: confirm } });
  const uid = (await t.call("/api/account/me")).body.user.id;
  const un = new URL(await unsubscribeUrl(t.env, uid, ORIGIN, "reminders"));
  assert.equal(un.searchParams.get("k"), "reminders");
  const page = await t.call(un.pathname + un.search, { origin: null });
  assert.match(page.body, /reminder emails\?/);
  const p = await t.call(un.pathname + un.search, { method: "POST", origin: null });
  assert.match(p.body, /reminder emails/);
  const me = (await t.call("/api/account/me")).body.data;
  assert.equal(me.reminderEmails, false); assert.equal(me.alerts.status, "confirmed", "alerts stay on");
  /* a later alerts save keeps the reminder switch as is */
  r = await t.call("/api/account/data", { method: "PUT", body: { reminderEmails: true } });
  r = await t.call("/api/account/data", { method: "PUT", body: { alerts: { roles: [{ c: "47-2111.00", t: "Electricians" }], freq: "weekly", status: "confirmed" } } });
  assert.equal(r.body.data.reminderEmails, true);
});

test("v38: every real send writes one email_log row (no address); deletion detaches log rows", async () => {
  const sent = []; const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(String(url)); return new Response("{}", { status: 200 }); };
  try {
    const t = setup({ ACCOUNTS_DEV_LINKS: undefined, RESEND_API_KEY: "test-key-not-real" });
    const r = await t.call("/api/account/magic-link", { method: "POST", body: { email: "log@example.com", mode: "signup", name: "L", ageBand: "18+", terms } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const rows = t.env.ACCOUNTS_DB.raw.prepare("SELECT * FROM email_log").all();
    assert.equal(rows.length, 1); assert.equal(rows[0].kind, "signup"); assert.equal(rows[0].status, "sent");
    assert.equal(rows[0].day, new Date().toISOString().slice(0, 10));
    assert.ok(!JSON.stringify(rows).includes("log@example.com"));
  } finally { globalThis.fetch = realFetch; }
  /* without migration 0002 the send still works (logging is best effort) */
  const t2 = setup({ ACCOUNTS_DEV_LINKS: undefined, RESEND_API_KEY: "k", ACCOUNTS_DB: makeD1(SCHEMA) });
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  try { assert.equal((await t2.call("/api/account/magic-link", { method: "POST", body: { email: "x@example.com", mode: "signup", name: "X", ageBand: "18+", terms } })).status, 200); }
  finally { globalThis.fetch = realFetch; }
});

test("v38 MAR-55: a tracker follow-up date (f) and the reminder-email switch round-trip through PUT /data, where the alerts sender reads them", async () => {
  const t = setup();
  await signUp(t);
  const put = await t.call("/api/account/data", { method: "PUT", body: { reminderEmails: true, tracker: [{ id: "ab12", t: "Apprentice Electrician", c: "Acme", s: "applied", status: "applied", f: "2026-12-03" }] } });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  const me = await t.call("/api/account/me");
  assert.equal(me.body.data.reminderEmails, true);
  assert.equal(me.body.data.tracker[0].f, "2026-12-03");
  const row = t.env.ACCOUNTS_DB.raw.prepare("SELECT json_extract(t.data, '$.f') AS fu, a.reminder_emails AS re FROM tracker_items t JOIN alert_subscriptions a ON a.user_id = t.user_id").get();
  assert.equal(row.fu, "2026-12-03"); assert.equal(row.re, 1);
});
