import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import worker from "../src/worker.js";

function makeKv() {
  const store = new Map();
  return {
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async put(key, value, opts = {}) {
      const expiresAt = opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : null;
      store.set(key, { value: String(value), expiresAt });
    },
    async delete(key) {
      store.delete(key);
    },
    _dump() {
      return store;
    }
  };
}

function makeEnv(overrides = {}) {
  return {
    ENTITLEMENTS_KV: makeKv(),
    STRIPE_WEBHOOK_SECRET: "whsec_test_unit_secret_1234567890",
    ENTITLEMENT_SIGNING_SECRET: "ent_sign_secret_abcdef0123456789",
    ALLOWED_ORIGIN: "https://skillreceipt.com",
    SITE_URL: "https://skillreceipt.com",
    ALLOW_DEV_MAGIC_LINK: "true",
    ...overrides
  };
}

function signStripePayload(payloadStr, secret, ts = Math.floor(Date.now() / 1000)) {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${payloadStr}`)
    .digest("hex");
  return `t=${ts},v1=${sig}`;
}

async function sendWebhook(env, eventObj, customSig) {
  const raw = JSON.stringify(eventObj);
  const sig = customSig ?? signStripePayload(raw, env.STRIPE_WEBHOOK_SECRET);
  const req = new Request("https://api.skillreceipt.com/stripe/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Stripe-Signature": sig
    },
    body: raw
  });
  return worker.fetch(req, env);
}

test("rejects invalid Stripe webhook signature", async () => {
  const env = makeEnv();
  const res = await sendWebhook(env, { id: "evt_bad", type: "checkout.session.completed", data: { object: {} } }, "t=12345,v1=deadbeef");
  assert.equal(res.status, 400);
});

test("monthly subscription webhook -> magic link -> signed token -> status -> cancel/expire", async () => {
  const env = makeEnv();
  const email = "Buyer@Example.com";

  // 1. checkout.session.completed for $2.99/mo subscription
  const w1 = await sendWebhook(env, {
    id: "evt_test_cs_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_a1b2c3",
        mode: "subscription",
        payment_status: "paid",
        customer: "cus_test_001",
        subscription: "sub_test_001",
        customer_details: { email },
        metadata: { plan: "plus_monthly" }
      }
    }
  });
  assert.equal(w1.status, 200);
  const w1Body = await w1.json();
  assert.equal(w1Body.received, true);
  assert.equal(w1Body.duplicate, false);

  // Duplicate event is ignored idempotently
  const wDup = await sendWebhook(env, {
    id: "evt_test_cs_1",
    type: "checkout.session.completed",
    data: { object: {} }
  });
  assert.equal((await wDup.json()).duplicate, true);

  // 2. Unknown email still gets generic response (no enumeration leak)
  const mlMiss = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://skillreceipt.com" },
      body: JSON.stringify({ email: "nobody@example.com" })
    }),
    env
  );
  assert.equal(mlMiss.status, 200);
  const mlMissJson = await mlMiss.json();
  assert.equal(mlMissJson.ok, true);
  assert.equal(mlMissJson.devPreviewLink, undefined);

  // 3. Paying email gets single-use magic link (dev preview mode)
  const mlHit = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://skillreceipt.com" },
      body: JSON.stringify({ email })
    }),
    env
  );
  assert.equal(mlHit.status, 200);
  assert.equal(mlHit.headers.get("Access-Control-Allow-Origin"), "https://skillreceipt.com");
  const mlHitJson = await mlHit.json();
  assert.ok(mlHitJson.devPreviewLink?.includes("#plus_magic="));
  const rawMagic = new URL(mlHitJson.devPreviewLink).hash.split("plus_magic=")[1];

  // 4. Verify magic token -> returns signed Plus token
  const ver = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/verify-magic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: decodeURIComponent(rawMagic) })
    }),
    env
  );
  assert.equal(ver.status, 200);
  const verJson = await ver.json();
  assert.equal(verJson.active, true);
  assert.equal(verJson.entitlement.email, "buyer@example.com");
  assert.equal(verJson.entitlement.plan, "monthly");
  assert.ok(verJson.token);

  // Magic token cannot be reused
  const verReplay = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/verify-magic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: decodeURIComponent(rawMagic) })
    }),
    env
  );
  assert.equal(verReplay.status, 401);

  // 5. Status check confirms active
  const st1 = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/status", {
      headers: { Authorization: `Bearer ${verJson.token}` }
    }),
    env
  );
  assert.equal(st1.status, 200);
  assert.equal((await st1.json()).active, true);

  // 6. Subscription deleted -> status immediately reflects inactive
  const wDel = await sendWebhook(env, {
    id: "evt_test_sub_del_1",
    type: "customer.subscription.deleted",
    data: {
      object: {
        id: "sub_test_001",
        customer: "cus_test_001",
        status: "canceled",
        current_period_end: Math.floor(Date.now() / 1000) - 60,
        items: { data: [{ price: { recurring: { interval: "month" } } }] }
      }
    }
  });
  assert.equal(wDel.status, 200);

  const st2 = await worker.fetch(
    new Request("https://api.skillreceipt.com/plus/status", {
      headers: { Authorization: `Bearer ${verJson.token}` }
    }),
    env
  );
  assert.equal(st2.status, 200);
  const st2Json = await st2.json();
  assert.equal(st2Json.active, false);
  assert.equal(st2Json.entitlement.status, "expired");
});

test("1-Year Pass webhook activates 365-day pass and refund revokes it", async () => {
  const env = makeEnv();
  const w1 = await sendWebhook(env, {
    id: "evt_test_pass_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_pass_1",
        mode: "payment",
        payment_status: "paid",
        customer: "cus_test_pass",
        payment_intent: "pi_test_pass",
        amount_total: 2999,
        customer_details: { email: "passbuyer@example.com" },
        metadata: { plan: "plus_1year_pass" }
      }
    }
  });
  assert.equal(w1.status, 200);

  const ent = JSON.parse(await env.ENTITLEMENTS_KV.get("ent:passbuyer@example.com"));
  assert.equal(ent.plan, "pass");
  assert.equal(ent.status, "active");
  assert.ok(ent.currentPeriodEnd > Date.now() + 360 * 86400 * 1000);

  // Full refund revokes pass
  const wRef = await sendWebhook(env, {
    id: "evt_test_refund_1",
    type: "charge.refunded",
    data: {
      object: {
        id: "ch_test_pass",
        customer: "cus_test_pass",
        amount: 2999,
        amount_refunded: 2999,
        refunded: true
      }
    }
  });
  assert.equal(wRef.status, 200);
  const entAfter = JSON.parse(await env.ENTITLEMENTS_KV.get("ent:passbuyer@example.com"));
  assert.equal(entAfter.status, "expired");
});
