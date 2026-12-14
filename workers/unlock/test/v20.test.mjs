import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

function makeKv() {
  const store = new Map();
  return {
    async get(k) { const e = store.get(k); if (!e) return null; if (e.exp && Date.now() > e.exp) { store.delete(k); return null; } return e.v; },
    async put(k, v, o = {}) { store.set(k, { v: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : null }); },
    async delete(k) { store.delete(k); }
  };
}
const assets = { calls: 0, async fetch(req) { this.calls++; return new Response("static:" + new URL(req.url).pathname, { status: 200 }); } };
function env(over = {}) {
  return {
    ENTITLEMENTS_KV: makeKv(),
    ASSETS: assets,
    STRIPE_SECRET_KEY: "rk_live_unit_test_placeholder",
    STRIPE_WEBHOOK_SECRET: "whsec_unit",
    ENTITLEMENT_SIGNING_SECRET: "sign_unit_0123456789abcdef",
    SITE_URL: "https://skillreceipt.com",
    ...over
  };
}
const nowSec = Math.floor(Date.now() / 1000);
let stripeSessions = {};
let stripeCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions/")) {
    stripeCalls++;
    assert.match(init.headers.Authorization, /^Bearer rk_live_/);
    const id = decodeURIComponent(u.split("/v1/checkout/sessions/")[1].split("?")[0]);
    const s = stripeSessions[id];
    if (!s) return new Response(JSON.stringify({ error: { message: "No such checkout.session" } }), { status: 404 });
    return new Response(JSON.stringify(s), { status: 200 });
  }
  return realFetch(url, init);
};
const post = (e, path, body) => worker.fetch(new Request("https://skillreceipt.com" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), e);

test("non-/api paths are served from Pages static assets", async () => {
  const e = env();
  const r = await worker.fetch(new Request("https://skillreceipt.com/pricing.html"), e);
  assert.equal(await r.text(), "static:/pricing.html");
  const r2 = await worker.fetch(new Request("https://skillreceipt.com/apiary.html"), e);
  assert.equal(await r2.text(), "static:/apiary.html");
});

test("/api/health reports configuration presence, not values", async () => {
  const r = await worker.fetch(new Request("https://skillreceipt.com/api/health"), env());
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(j.configured.stripeKeyMode, "live");
  assert.equal(j.configured.email, null);
  assert.ok(!JSON.stringify(j).includes("rk_live_unit"));
});

test("claim-session: pass unlocks, restore link works on 3 browsers, no period extension, 4th is refused", async () => {
  const e = env();
  const created = nowSec - 86400 * 10;
  stripeSessions.cs_live_pass1 = {
    id: "cs_live_pass1", status: "complete", payment_status: "paid", mode: "payment", created,
    customer: "cus_live_1", customer_details: { email: "Pass@Example.com" }, amount_total: 2999,
    payment_intent: { id: "pi_1", latest_charge: { id: "ch_1", refunded: false } }
  };
  let first;
  for (let i = 1; i <= 3; i++) {
    const r = await post(e, "/api/plus/claim-session", { sessionId: "cs_live_pass1" });
    assert.equal(r.status, 200, "claim " + i);
    const j = await r.json();
    assert.equal(j.active, true);
    assert.equal(j.entitlement.plan, "pass");
    if (!first) first = j;
    assert.equal(j.entitlement.currentPeriodEnd, created * 1000 + 365 * 86400 * 1000);
  }
  const r4 = await post(e, "/api/plus/claim-session", { sessionId: "cs_live_pass1" });
  assert.equal(r4.status, 409);

  // status returns a refreshed token while active
  const st = await worker.fetch(new Request("https://skillreceipt.com/api/plus/status", { headers: { Authorization: "Bearer " + first.token } }), e);
  const sj = await st.json();
  assert.equal(sj.active, true);
  assert.ok(sj.token && sj.token !== "");
});

test("claim-session: refunded pass is refused; unpaid session is pending; bad id rejected", async () => {
  const e = env();
  stripeSessions.cs_live_ref = {
    id: "cs_live_ref", status: "complete", payment_status: "paid", mode: "payment", created: nowSec,
    customer_details: { email: "r@example.com" }, payment_intent: { id: "pi_r", latest_charge: { id: "ch_r", refunded: true } }
  };
  assert.equal((await post(e, "/api/plus/claim-session", { sessionId: "cs_live_ref" })).status, 403);
  stripeSessions.cs_live_open = { id: "cs_live_open", status: "open", payment_status: "unpaid", mode: "payment", created: nowSec };
  assert.equal((await post(e, "/api/plus/claim-session", { sessionId: "cs_live_open" })).status, 202);
  assert.equal((await post(e, "/api/plus/claim-session", { sessionId: "{CHECKOUT_SESSION_ID}" })).status, 400);
});

test("claim-session: canceled subscription does not unlock; cancel-at-period-end stays active until end", async () => {
  const e = env();
  stripeSessions.cs_live_subgone = {
    id: "cs_live_subgone", status: "complete", payment_status: "paid", mode: "subscription", created: nowSec - 86400 * 40,
    customer: "cus_g", customer_details: { email: "g@example.com" },
    subscription: { id: "sub_g", status: "canceled", current_period_end: nowSec - 60, items: { data: [{ price: { recurring: { interval: "month" } } }] } }
  };
  assert.equal((await post(e, "/api/plus/claim-session", { sessionId: "cs_live_subgone" })).status, 403);
  stripeSessions.cs_live_subcape = {
    id: "cs_live_subcape", status: "complete", payment_status: "paid", mode: "subscription", created: nowSec,
    customer: "cus_c", customer_details: { email: "c@example.com" },
    subscription: { id: "sub_c", status: "active", cancel_at_period_end: true, current_period_end: nowSec + 86400 * 300, items: { data: [{ price: { recurring: { interval: "year" } } }] } }
  };
  const r = await post(e, "/api/plus/claim-session", { sessionId: "cs_live_subcape" });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.entitlement.plan, "yearly");
  assert.equal(j.entitlement.status, "canceled");
  assert.equal(j.active, true);
});

test("claim-session without the Stripe key returns 503 (safe before secrets are set)", async () => {
  const e = env({ STRIPE_SECRET_KEY: undefined });
  assert.equal((await post(e, "/api/plus/claim-session", { sessionId: "cs_live_pass1" })).status, 503);
});

test("magic-link is off (503) with no email sender; rate-limited when on", async () => {
  assert.equal((await post(env(), "/api/plus/magic-link", { email: "a@example.com" })).status, 503);
  const e = env({ ALLOW_DEV_MAGIC_LINK: "true", STRIPE_SECRET_KEY: undefined });
  assert.equal((await post(e, "/api/plus/magic-link", { email: "a@example.com" })).status, 200);
  assert.equal((await post(e, "/api/plus/magic-link", { email: "a@example.com" })).status, 429);
});

test("webhook path works under /api prefix", async () => {
  const r = await worker.fetch(new Request("https://skillreceipt.com/api/stripe/webhook", { method: "POST", headers: { "Stripe-Signature": "t=1,v1=00" }, body: "{}" }), env());
  assert.equal(r.status, 400);
});
