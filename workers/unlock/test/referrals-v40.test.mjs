// v40 referral rewards. Unbundled by default; set V40_BUNDLE=/tmp/v40_worker.mjs to run the same checks on the bundled _worker.js.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { makeD1 } from "./d1-shim.mjs";
import { canonicalEmail, emailBlockReason, addCalendarMonth, evaluateReferrer } from "../src/referrals-v40.js";

const M = (f) => new URL("../migrations/" + f, import.meta.url).pathname;
const MIGS = ["0001_accounts_v37.sql", "0002_alerts_sender_v38.sql", "0003_visitors_v38.sql", "0004_visit_sources_v39.sql", "0005_referrals_v40.sql"];
const ORIGIN = "https://skillreceipt.com";
const WHSEC = "whsec_test_only_not_real";
const DAY = 86400000;
const terms = { version: "terms-2026-11-25", method: "magic link" };
const entry = process.env.V40_BUNDLE ? pathToFileURL(process.env.V40_BUNDLE).href : new URL("../src/worker-v40.js", import.meta.url).href;

let clock = Date.UTC(2026, 11, 1, 15, 0, 0);
const realNow = Date.now;
Date.now = () => clock;

async function setup(extra = {}, migs = MIGS) {
  const worker = (await import(entry + "?t=" + Math.random())).default;
  const store = new Map();
  const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  const db = makeD1(...migs.map(M));
  const env = { ACCOUNTS_ENABLED: "true", REFERRALS_ENABLED: "true", ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-signing-secret",
    STRIPE_WEBHOOK_SECRET: WHSEC, ACCOUNTS_DEV_LINKS: "true", SITE_URL: ORIGIN, ALLOWED_ORIGIN: ORIGIN,
    ASSETS: { async fetch(r) { return new Response("static:" + new URL(r.url).pathname); } }, ...extra };
  const jars = new Map();
  const call = async (who, path, { method = "GET", body, headers = {} } = {}) => {
    const h = { "User-Agent": "test", Origin: ORIGIN, ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (jars.get(who)) h.Cookie = jars.get(who);
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) }), env, { waitUntil() {} });
    const sc = res.headers.get("Set-Cookie"); if (sc) jars.set(who, sc.split(";")[0]);
    const ct = res.headers.get("Content-Type") || "";
    return { status: res.status, body: ct.includes("json") ? await res.json() : await res.text() };
  };
  const signUp = async (email, ref, name = "Pat", ageBand = "18+") => {
    clock += 61000; /* per-address and per-IP link rate limits */
    const r = await call(email, "/api/account/magic-link", { method: "POST", body: { email, mode: "signup", name, ageBand, terms, ref } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const token = /sr_login=([0-9a-f]{64})/.exec(r.body.devLink)[1];
    return call(email, "/api/account/verify", { method: "POST", body: { token } });
  };
  const webhook = async (event) => {
    const raw = JSON.stringify(event), ts = Math.floor(clock / 1000);
    const sig = crypto.createHmac("sha256", WHSEC).update(`${ts}.${raw}`).digest("hex");
    return call("stripe", "/api/stripe/webhook", { method: "POST", body: raw, headers: { "Stripe-Signature": `t=${ts},v1=${sig}`, Origin: "" } });
  };
  return { worker, env, db, kv, store, call, signUp, webhook };
}
let evn = 0;
const paidSession = (email, extra = {}) => ({ id: "evt_" + (++evn), type: "checkout.session.completed", livemode: true, created: Math.floor(clock / 1000),
  data: { object: { id: "cs_" + evn, mode: "subscription", payment_status: "paid", amount_total: 299, customer: "cus_" + evn, customer_details: { email }, ...extra } } });

test("unit: canonical email, abuse rules, calendar month", () => {
  assert.equal(canonicalEmail("Pat.Smith+sr@GoogleMail.com"), "patsmith@gmail.com");
  assert.equal(canonicalEmail("pat.smith+x@work.org"), "pat.smith@work.org");
  assert.equal(emailBlockReason("p.a.t+1@gmail.com", "pat@gmail.com"), "self");
  assert.equal(emailBlockReason("x@mailinator.com", "pat@gmail.com"), "disposable_email");
  assert.equal(emailBlockReason("x@a.yopmail.com", "pat@gmail.com"), "disposable_email");
  assert.equal(emailBlockReason("x@acme.io", "pat@acme.io"), "same_domain");
  assert.equal(emailBlockReason("friend@gmail.com", "pat@gmail.com"), null);
  assert.equal(emailBlockReason("x@spam.example", "pat@gmail.com", { REFERRAL_EXTRA_BLOCKED_DOMAINS: "spam.example" }), "disposable_email");
  assert.equal(new Date(addCalendarMonth(Date.UTC(2027, 0, 31, 12))).toISOString(), "2027-02-28T12:00:00.000Z");
  assert.equal(new Date(addCalendarMonth(Date.UTC(2026, 11, 15))).toISOString(), "2027-01-15T00:00:00.000Z");
  assert.equal(new Date(addCalendarMonth(Date.UTC(2028, 0, 30))).toISOString(), "2028-02-29T00:00:00.000Z");
});

test("off unless REFERRALS_ENABLED=true: v39 behaviour, no referral fields", async () => {
  const t = await setup({ REFERRALS_ENABLED: undefined });
  const v = await t.signUp("pat@gmail.com");
  assert.equal(v.status, 200); assert.equal(v.body.referrals, undefined);
  const r = await t.call("pat@gmail.com", "/api/account/referrals");
  assert.equal(r.status, 404);
});

test("3 verified sign-ups -> 1 calendar month of Plus, once; card shows real progress; comp works in /plus/status", async () => {
  const t = await setup();
  const a = await t.signUp("pat@gmail.com");
  assert.equal(a.body.referrals.joins, 0);
  const code = a.body.referrals.code;
  assert.match(code, /^PAT-[A-Z2-9]{4}$/);
  assert.equal(a.body.referrals.link, `${ORIGIN}/?ref=${code}`);
  for (const [i, e] of ["ann@gmail.com", "bo@outlook.com"].entries()) {
    const v = await t.signUp(e, code, "F" + i);
    assert.deepEqual(v.body.referral, { applied: true, code });
  }
  /* asked for a link but has not opened it yet: shows as awaiting email, does not count */
  clock += 61000;
  await t.call("cy@yahoo.com", "/api/account/magic-link", { method: "POST", body: { email: "cy@yahoo.com", mode: "signup", ageBand: "18+", terms, ref: code.toLowerCase() } });
  let me = await t.call("pat@gmail.com", "/api/account/me");
  assert.equal(me.body.referrals.joins, 2); assert.equal(me.body.referrals.awaitingEmail, 1);
  assert.equal(me.body.plus.active, false);
  assert.equal(me.body.referrals.rows, undefined, "counts only: no per-person rows");
  assert.ok(!/ann@|bo@|•••/.test(JSON.stringify(me.body.referrals)), "no referee emails, masked or not");
  await t.signUp("dee@icloud.com", code);
  me = await t.call("pat@gmail.com", "/api/account/me");
  const R = me.body.referrals;
  assert.equal(R.joins, 3); assert.equal(R.rewards.month.status, "granted");
  assert.equal(R.rewards.month.until, addCalendarMonth(R.rewards.month.from));
  assert.equal(me.body.plus.active, true); assert.equal(me.body.plus.entitlement.plan, "referral");
  assert.equal(me.body.plus.entitlement.currentPeriodEnd, R.rewards.month.until);
  const until = R.rewards.month.until;
  /* more sign-ups never grant a second month */
  await t.signUp("eve@gmail.com", code);
  me = await t.call("pat@gmail.com", "/api/account/me");
  assert.equal(me.body.referrals.joins, 4); assert.equal(me.body.referrals.rewards.month.until, until);
  const n = t.db.raw.prepare("SELECT COUNT(*) AS n FROM referral_rewards").get().n; assert.equal(n, 1);
  /* token from /me keeps working through /api/plus/status (KV has no paid record) */
  const st = await t.call("pat@gmail.com", "/api/plus/status", { headers: { Authorization: "Bearer " + me.body.plus.token } });
  assert.equal(st.body.active, true); assert.equal(st.body.entitlement.plan, "referral");
  clock = until + 1000;
  const st2 = await t.call("pat@gmail.com", "/api/plus/status", { headers: { Authorization: "Bearer " + me.body.plus.token } });
  assert.equal(st2.body.active, false);
});

test("anti-abuse: self, plus-tag/dots, disposable, same private domain, unknown code, existing account, same person twice", async () => {
  const t = await setup();
  const code = (await t.signUp("pat.smith@gmail.com")).body.referrals.code;
  const boss = (await t.signUp("boss@acme.io", undefined, "Boss")).body.referrals.code;
  assert.equal((await t.signUp("patsmith+2@gmail.com", code)).body.referral.applied, false);           /* self via Gmail tricks */
  assert.equal((await t.signUp("x@mailinator.com", code)).body.referral.applied, false);              /* throwaway inbox */
  assert.equal((await t.signUp("worker2@acme.io", boss)).body.referral.applied, false);              /* same company domain */
  assert.equal((await t.signUp("new@gmail.com", "ZZZZ-2222")).body.referral, undefined);               /* unknown code: never stored */
  /* an existing member signing in with a ref link does not count */
  clock += 61000;
  const s = await t.call("boss@acme.io", "/api/account/magic-link", { method: "POST", body: { email: "boss@acme.io", mode: "signup", ageBand: "18+", terms, ref: code } });
  const tok = /sr_login=([0-9a-f]{64})/.exec(s.body.devLink)[1];
  const v = await t.call("boss@acme.io", "/api/account/verify", { method: "POST", body: { token: tok } });
  assert.equal(v.body.created, false); assert.equal(v.body.referral, undefined);
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referral_pending").get().n, 0, "pending ref dropped for existing member");
  /* same person, deleted and re-created, cannot be counted twice (canonical email hash) */
  assert.equal((await t.signUp("friend@gmail.com", code)).body.referral.applied, true);
  const del = await t.call("friend@gmail.com", "/api/account/delete", { method: "POST", body: { confirm: "DELETE" } });
  assert.equal(del.status, 200);
  assert.equal((await t.signUp("f.r.i.e.n.d@gmail.com", code)).body.referral.applied, false);
  const me = await t.call("pat.smith@gmail.com", "/api/account/me");
  assert.equal(me.body.referrals.joins, 1, "only the real friend counts (account since closed)");
  assert.equal(me.body.referrals.notCounted, 1);
});

test("daily cap: extra sign-ups in 24 h are recorded but never count", async () => {
  const t = await setup({ REFERRAL_DAILY_CAP: "2" });
  const code = (await t.signUp("pat@gmail.com")).body.referrals.code;
  for (const e of ["a1@gmail.com", "a2@gmail.com", "a3@gmail.com"]) await t.signUp(e, code);
  const me = await t.call("pat@gmail.com", "/api/account/me");
  assert.equal(me.body.referrals.joins, 2); assert.equal(me.body.referrals.notCounted, 1);
});

test("paid tier: 10 referred paid Plus past the 7-day window (refunds excluded) -> lifetime ALWAYS held for review", async () => {
  for (const auto of [false, true]) { /* auto=true sets the old REFERRAL_LIFETIME_AUTO flag to prove it is ignored now */
    const t = await setup({ REFERRAL_DAILY_CAP: "20", ...(auto ? { REFERRAL_LIFETIME_AUTO: "true" } : {}) });
    const owner = await t.signUp("pat@gmail.com");
    const code = owner.body.referrals.code;
    const ids = [];
    for (let i = 0; i < 11; i++) { const v = await t.signUp(`f${i}@gmail.com`, code); ids.push(v.body.user.id); }
    /* forged webhook (bad signature) changes nothing */
    const bad = await t.call("stripe", "/api/stripe/webhook", { method: "POST", body: JSON.stringify(paidSession("f0@gmail.com")), headers: { "Stripe-Signature": "t=1,v1=00", Origin: "" } });
    assert.equal(bad.status, 400);
    assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referrals WHERE paid_at IS NOT NULL").get().n, 0);
    /* 10 pay by email match, 1 pays via client_reference_id with a different checkout email */
    for (let i = 0; i < 10; i++) assert.equal((await t.webhook(paidSession(`f${i}@gmail.com`))).status, 200);
    await t.webhook(paidSession("other-checkout@yahoo.com", { client_reference_id: ids[10] }));
    /* replay of the same event is ignored */
    const ev = paidSession("f0@gmail.com"); await t.webhook(ev); await t.webhook(ev);
    let me = await t.call("pat@gmail.com", "/api/account/me");
    assert.equal(me.body.referrals.plus, 0); assert.equal(me.body.referrals.plusPending, 11);
    /* f3 refunded inside the window */
    await t.webhook({ id: "evt_r" + (++evn), type: "charge.refunded", livemode: true, created: Math.floor(clock / 1000), data: { object: { amount: 299, amount_refunded: 299, refunded: true, billing_details: { email: "f3@gmail.com" } } } });
    clock += 7 * DAY + 60000;
    me = await t.call("pat@gmail.com", "/api/account/me");
    assert.equal(me.body.referrals.plus, 10, "11 paid, 1 refunded");
    assert.equal(me.body.referrals.plusNotCounted, 1);
    const lt = me.body.referrals.rewards.lifetime;
    assert.equal(lt.status, "pending_review");
    assert.equal(me.body.referrals.comp.lifetime, false); /* month comp is active from the 3 sign-ups, lifetime not yet */
    assert.equal(t.db.raw.prepare("SELECT comp_lifetime FROM users WHERE email = 'pat@gmail.com'").get().comp_lifetime, 0);
    const adm = await t.call("x", "/api/admin/referrals");
    assert.equal(adm.status, 401, "owner review needs Cloudflare Access");
  }
});

test("under 18: a 13-17 referrer gets no code and earns nothing; 13-17 sign-ups never count", async () => {
  const t = await setup();
  const teen = await t.signUp("teen@gmail.com", undefined, "Teen", "13-17");
  assert.deepEqual({ eligible: teen.body.referrals.eligible, code: teen.body.referrals.code }, { eligible: false, code: undefined });
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referral_codes").get().n, 0);
  const r = await t.call("teen@gmail.com", "/api/account/referrals");
  assert.equal(r.body.eligible, false);
  const code = (await t.signUp("pat@gmail.com")).body.referrals.code;
  assert.equal((await t.signUp("kid1@gmail.com", code, "Kid", "13-17")).body.referral.applied, false);
  for (const e of ["a@gmail.com", "b@gmail.com"]) await t.signUp(e, code);
  let me = await t.call("pat@gmail.com", "/api/account/me");
  assert.equal(me.body.referrals.joins, 2); assert.equal(me.body.referrals.notCounted, 1); assert.equal(me.body.referrals.rewards.month, undefined);
  /* a referrer whose age band is not 18+ never gets a grant even with 3 counted joins */
  await t.signUp("c@gmail.com", code);
  t.db.raw.prepare("DELETE FROM referral_rewards").run(); t.db.raw.prepare("UPDATE users SET comp_until = NULL, age_band = '13-17' WHERE email = 'pat@gmail.com'").run();
  const pid = t.db.raw.prepare("SELECT id FROM users WHERE email = 'pat@gmail.com'").get().id;
  const out = await evaluateReferrer(t.env, pid, Date.now());
  assert.deepEqual(out.granted, []);
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referral_rewards").get().n, 0);
});

test("test-mode Stripe events never count unless REFERRALS_COUNT_TEST_MODE=true", async () => {
  const t = await setup();
  const code = (await t.signUp("pat@gmail.com")).body.referrals.code;
  await t.signUp("f@gmail.com", code);
  await t.webhook({ ...paidSession("f@gmail.com"), livemode: false });
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referrals WHERE paid_at IS NOT NULL").get().n, 0);
});

test("paying referrer: free month starts after the current paid period ends; Stripe billing is not touched", async () => {
  const t = await setup();
  const code = (await t.signUp("pat@gmail.com")).body.referrals.code;
  const periodEnd = clock + 20 * DAY;
  t.store.set("ent:pat@gmail.com", JSON.stringify({ email: "pat@gmail.com", plan: "monthly", status: "active", currentPeriodEnd: periodEnd }));
  for (const e of ["a@gmail.com", "b@gmail.com", "c@gmail.com"]) await t.signUp(e, code);
  const me = await t.call("pat@gmail.com", "/api/account/me");
  const m = me.body.referrals.rewards.month;
  assert.equal(m.from, periodEnd); assert.equal(m.until, addCalendarMonth(periodEnd)); assert.equal(m.afterPaidPeriod, true);
  assert.equal(me.body.plus.entitlement.plan, "monthly", "paid Plus still shown while it lasts");
});

test("before migration 0005: sign-up and /me still work (referral parts fail quietly)", async () => {
  const t = await setup({}, MIGS.slice(0, 4));
  const v = await t.signUp("pat@gmail.com");
  assert.equal(v.status, 200); assert.equal(v.body.created, true);
  const me = await t.call("pat@gmail.com", "/api/account/me");
  assert.equal(me.status, 200); assert.equal(me.body.user.email, "pat@gmail.com");
});

test("referrer deletes account: their referrals and rewards go with it (foreign keys)", async () => {
  const t = await setup();
  const code = (await t.signUp("pat@gmail.com")).body.referrals.code;
  await t.signUp("a@gmail.com", code);
  const d = await t.call("pat@gmail.com", "/api/account/delete", { method: "POST", body: { confirm: "DELETE" } });
  assert.equal(d.status, 200);
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referrals").get().n, 0);
  assert.equal(t.db.raw.prepare("SELECT COUNT(*) AS n FROM referral_codes").get().n, 1); /* only a@gmail.com's own code is left */
});

test.after(() => { Date.now = realNow; });
