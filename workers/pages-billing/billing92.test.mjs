import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { makeD1 } from "../unlock/test/d1-shim.mjs";
const M = new URL("../unlock/migrations/", import.meta.url).pathname;
const worker = (await import("../../site/_worker.js")).default;
const SECRET = "whsec_test_only";
function kv() { const m = new Map(); return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, list: async () => ({ keys: [] }), _m: m }; }
function env() {
  return { ACCOUNTS_DB: makeD1(M + "0001_accounts_v37.sql", M + "0002_alerts_sender_v38.sql", "" + M + "0009_plus_billing_v92.sql"),
    ENTITLEMENTS_KV: kv(), STRIPE_WEBHOOK_SECRET: SECRET, RESEND_API_KEY: "re_test", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>", ENTITLEMENT_SIGNING_SECRET: "x".repeat(32), SITE_URL: "https://skillreceipt.com" };
}
let sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith("https://api.resend.com/")) { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: "em_" + sent.length }), { status: 200 }); }
  throw new Error("unexpected fetch " + url);
};
function signed(body, secret = SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "Stripe-Signature": `t=${t},v1=${v1}`, "Content-Type": "application/json" };
}
async function hook(e, ev, secret) {
  const body = JSON.stringify(ev);
  const req = new Request("https://skillreceipt.com/api/stripe/webhook", { method: "POST", headers: signed(body, secret), body });
  const waits = []; const res = await worker.fetch(req, e, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); return res;
}
const sub = (o = {}) => ({ id: "sub_1", object: "subscription", customer: "cus_1", status: "active", start_date: 1795000000, cancel_at_period_end: false, metadata: { email: "a@example.com" },
  items: { data: [{ quantity: 1, current_period_end: 1797600000, price: { unit_amount: 299, currency: "usd", recurring: { interval: "month" } } }] }, ...o });

test("subscription.created records plus_billing, sends nothing", async () => {
  sent = []; const e = env();
  const r = await hook(e, { id: "evt_1", type: "customer.subscription.created", data: { object: sub() } });
  assert.equal(r.status, 200);
  const row = await e.ACCOUNTS_DB.prepare("SELECT * FROM plus_billing WHERE sub_id='sub_1'").first();
  assert.equal(row.plan, "monthly"); assert.equal(row.amount_cents, 299); assert.equal(row.email, "a@example.com");
  assert.equal(sent.length, 0);
});
test("cancel scheduled -> one confirmation, Terms wording, no 'free'", async () => {
  sent = []; const e = env();
  const ev = { id: "evt_2", type: "customer.subscription.updated", data: { object: sub({ cancel_at_period_end: true, cancel_at: 1797600000 }), previous_attributes: { cancel_at_period_end: false } } };
  await hook(e, ev); await hook(e, { ...ev, id: "evt_2b" });
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /cancellation is confirmed/);
  assert.match(sent[0].text, /Future charges stop/); assert.match(sent[0].text, /end of the period you already paid for/);
  assert.doesNotMatch(sent[0].text, /\bfree\b/i);
});
test("deleted for payment_failed is not a cancellation confirmation", async () => {
  sent = []; const e = env();
  await hook(e, { id: "evt_3", type: "customer.subscription.deleted", data: { object: sub({ status: "canceled", cancellation_details: { reason: "payment_failed" } }) } });
  assert.equal(sent.length, 0);
});
test("renewal payment failed -> one notice per invoice", async () => {
  sent = []; const e = env();
  const inv = { id: "in_1", object: "invoice", customer: "cus_1", customer_email: "a@example.com", subscription: "sub_1", billing_reason: "subscription_cycle", amount_due: 2999, lines: { data: [{ price: { recurring: { interval: "year" } }, period: { end: 1797600000 } }] } };
  await hook(e, { id: "evt_4", type: "invoice.payment_failed", data: { object: inv } });
  await hook(e, { id: "evt_4b", type: "invoice.payment_failed", data: { object: inv } });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /\$29\.99 per year/); assert.match(sent[0].text, /retry for up to 14 days/);
  const log = await e.ACCOUNTS_DB.prepare("SELECT status, kind FROM email_log WHERE ref='bill:fail:in_1'").first();
  assert.equal(log.status, "sent"); assert.equal(log.kind, "billing_failed");
});
test("first-checkout failure is ignored", async () => {
  sent = []; const e = env();
  await hook(e, { id: "evt_5", type: "invoice.payment_failed", data: { object: { id: "in_2", customer_email: "a@example.com", subscription: "sub_1", billing_reason: "subscription_create", lines: { data: [] } } } });
  assert.equal(sent.length, 0);
});
test("bad signature -> 400 and no email", async () => {
  sent = []; const e = env();
  const ev = { id: "evt_6", type: "customer.subscription.updated", data: { object: sub({ cancel_at_period_end: true }), previous_attributes: { cancel_at_period_end: false } } };
  const r = await hook(e, ev, "whsec_wrong");
  assert.notEqual(r.status, 200); assert.equal(sent.length, 0);
});
test("BILLING_EMAILS_OFF kill switch", async () => {
  sent = []; const e = { ...env(), BILLING_EMAILS_OFF: "true" };
  await hook(e, { id: "evt_7", type: "customer.subscription.updated", data: { object: sub({ cancel_at_period_end: true }), previous_attributes: { cancel_at_period_end: false } } });
  assert.equal(sent.length, 0);
});
test("price-notice route requires Access", async () => {
  const e = env();
  const r = await worker.fetch(new Request("https://skillreceipt.com/api/admin/billing/price-notice", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), e, {});
  assert.ok(r.status === 401 || r.status === 403 || r.status === 500 || r.status === 503, "status " + r.status);
});
