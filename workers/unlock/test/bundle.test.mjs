// Checks the bundled _worker.js produced by make_zip_v25.py (python3 make_zip_v25.py --variant preview --worker-out /tmp/v25_worker.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
const file = process.env.V25_BUNDLE || process.env.V24_BUNDLE || "/tmp/v25_worker.mjs";
assert.ok(fs.existsSync(file), "build the bundle first");
const worker = (await import(pathToFileURL(file).href)).default;
const store = new Map();
const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
const env = { ENTITLEMENTS_KV: kv, ASSETS: { async fetch(r) { return new Response("static:" + new URL(r.url).pathname); } }, STRIPE_SECRET_KEY: "rk_live_bundle_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_b", ENTITLEMENT_SIGNING_SECRET: "sign_bundle_0123456789", ACCESS_TEAM_DOMAIN: "x.cloudflareaccess.com", ACCESS_AUD: "aud" };
const req = (p, init) => worker.fetch(new Request("https://skillreceipt.com" + p, init), env);
test("bundle: static passthrough, health, admin locked, click beacon, webhook signature still enforced", async () => {
  assert.equal(await (await req("/index.html")).text(), "static:/index.html");
  const h = await (await req("/api/health")).json();
  assert.equal(h.ok, true); assert.equal(h.configured.stripeKeyMode, "live");
  const a = await req("/api/admin/summary");
  assert.equal(a.status, 401);
  const ua = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36" };
  assert.equal((await req("/api/click", { method: "POST", headers: { ...ua, Cookie: "sr_internal=1" }, body: JSON.stringify({ l: "treehouse" }) })).status, 204);
  assert.ok(![...store.keys()].some((k) => k.startsWith("clk:")), "admin browser not counted");
  assert.equal((await req("/api/click", { method: "POST", headers: ua, body: JSON.stringify({ l: "treehouse" }) })).status, 204);
  assert.ok([...store.keys()].some((k) => k.startsWith("clk:")));
  assert.equal((await req("/api/admin/config", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://skillreceipt.com" }, body: "{\"action\":\"reset_now\"}" })).status, 401);
  assert.ok(!store.has("admin:config"));
  assert.equal((await req("/api/stripe/webhook", { method: "POST", headers: { "Stripe-Signature": "t=1,v1=00" }, body: "{}" })).status, 400);
  assert.equal(JSON.parse(store.get("admin:events")).stats.failed, 1);
});
