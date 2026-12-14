import test from "node:test";
import assert from "node:assert/strict";
import { handleAccounts } from "../patches/accounts-v38.js";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";

const SCHEMA = new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname;
const SCHEMA2 = new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname;
const SCHEMA5 = new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname;
const ORIGIN = "https://skillreceipt.com";
const NOW = Date.parse("2026-12-01T14:17:00Z");
const DAY = 86400000;

function setup(extra = {}) {
  const store = new Map();
  const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); } };
  const env = { ACCOUNTS_ENABLED: "true", ACCOUNTS_DB: makeD1(SCHEMA, SCHEMA2, SCHEMA5), ENTITLEMENTS_KV: kv, ENTITLEMENT_SIGNING_SECRET: "test-signing-secret", ACCOUNTS_DEV_LINKS: "true", SITE_URL: ORIGIN, ...extra };
  let cookie = "";
  const call = async (path, { method = "GET", body, origin = ORIGIN } = {}) => {
    const headers = { "User-Agent": "test" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (origin) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    const res = await handleAccounts(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, null);
    const sc = res.headers.get("Set-Cookie");
    if (sc) cookie = sc.split(";")[0].endsWith("=") ? "" : sc.split(";")[0];
    const ct = res.headers.get("Content-Type") || "";
    return { status: res.status, res, body: ct.includes("json") ? await res.json() : await res.text(), setCookie: sc };
  };
  return { env, store, call };
}
const terms = { version: "terms-2026-11-25", method: "magic link" };
async function signUp(t, email = "pat@example.com") {
  const r = await t.call("/api/account/magic-link", { method: "POST", body: { email, mode: "signup", name: "Pat", ageBand: "18+", terms, emailOptIn: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const token = /sr_login=([0-9a-f]{64})/.exec(r.body.devLink)[1];
  return t.call("/api/account/verify", { method: "POST", body: { token } });
}
const alertsBody = { roles: [{ c: "47-2111.00", t: "Electricians" }], locations: ["Denver, CO"], freq: "daily", interns: true, status: "pending" };
function row(t) {
  return t.env.ACCOUNTS_DB.raw.prepare("SELECT freq, interns FROM alert_subscriptions").get();
}

test("free account cannot save freq=daily or interns=true (coerced to weekly / off)", async () => {
  const t = setup();
  await signUp(t);
  const r = await t.call("/api/account/data", { method: "PUT", body: { alerts: alertsBody } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.alerts.freq, "weekly");
  assert.equal(r.body.data.alerts.interns, false);
  const db = row(t);
  assert.equal(db.freq, "weekly");
  assert.equal(db.interns, 0);
});

test("paid Plus can save freq=daily and interns=true", async () => {
  const t = setup();
  await signUp(t);
  t.store.set("ent:pat@example.com", JSON.stringify({ email: "pat@example.com", plan: "monthly", status: "active", currentPeriodEnd: Date.now() + 20 * DAY }));
  const r = await t.call("/api/account/data", { method: "PUT", body: { alerts: alertsBody } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.alerts.freq, "daily");
  assert.equal(r.body.data.alerts.interns, true);
  const db = row(t);
  assert.equal(db.freq, "daily");
  assert.equal(db.interns, 1);
});

test("referral comp_until in the future can save daily and interns", async () => {
  const t = setup();
  await signUp(t);
  t.env.ACCOUNTS_DB.raw.prepare("UPDATE users SET comp_until = ?").run(Date.now() + 20 * DAY);
  const r = await t.call("/api/account/data", { method: "PUT", body: { alerts: alertsBody } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.alerts.freq, "daily");
  assert.equal(r.body.data.alerts.interns, true);
});

test("comp_lifetime can save daily and interns", async () => {
  const t = setup();
  await signUp(t);
  t.env.ACCOUNTS_DB.raw.prepare("UPDATE users SET comp_lifetime = 1").run();
  const r = await t.call("/api/account/data", { method: "PUT", body: { alerts: alertsBody } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.alerts.freq, "daily");
  assert.equal(r.body.data.alerts.interns, true);
});

test("expired comp_until cannot save daily or interns", async () => {
  const t = setup();
  await signUp(t);
  t.env.ACCOUNTS_DB.raw.prepare("UPDATE users SET comp_until = ?").run(Date.now() - DAY);
  const r = await t.call("/api/account/data", { method: "PUT", body: { alerts: alertsBody } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.alerts.freq, "weekly");
  assert.equal(r.body.data.alerts.interns, false);
});
