// v27: SEO redirect for pre-rendered roadmaps; everything else still reaches the v24 entry unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import worker, { roadmapRedirect } from "../src/worker-v27.js";
import { ROADMAP_SLUGS } from "../src/roadmap-redirects.js";
const store = new Map();
const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
const env = { ENTITLEMENTS_KV: kv, ASSETS: { async fetch(r) { const u = new URL(r.url); return new Response("static:" + u.pathname + u.search); } },
  STRIPE_SECRET_KEY: "rk_live_v27_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_v27", ENTITLEMENT_SIGNING_SECRET: "sign_v27_0123456789", ACCESS_TEAM_DOMAIN: "x.cloudflareaccess.com", ACCESS_AUD: "aud" };
const go = (p, init) => worker.fetch(new Request("https://skillreceipt.com" + p, init), env, { waitUntil() {} });
test("slug map covers the batch and the original 14", () => {
  assert.equal(ROADMAP_SLUGS["29-1141.00"], "registered-nurses");
  assert.equal(ROADMAP_SLUGS["47-2111.00"], "electricians");
  assert.ok(Object.keys(ROADMAP_SLUGS).length >= 140);
  assert.equal(new Set(Object.values(ROADMAP_SLUGS)).size, Object.keys(ROADMAP_SLUGS).length);
});
test("job.html?c=<static SOC> -> 301 to clean roadmap URL", async () => {
  for (const p of ["/job.html?c=47-2111.00", "/job?c=47-2111.00"]) {
    const r = await go(p);
    assert.equal(r.status, 301); assert.equal(r.headers.get("Location"), "https://skillreceipt.com/roadmaps/electricians");
  }
  const u = await go("/job?c=29-1141.00&utm_source=x");
  assert.equal(u.headers.get("Location"), "https://skillreceipt.com/roadmaps/registered-nurses?utm_source=x");
  assert.equal((await go("/job?c=47-2111.00", { method: "HEAD" })).status, 301);
});
test("non-static SOCs, variants, titles, combos and POSTs pass through to static assets", async () => {
  assert.equal(await (await go("/job.html?c=11-1011.00")).text(), "static:/job.html?c=11-1011.00");
  assert.equal(await (await go("/job?c=47-2111.00&v=apprentice")).text(), "static:/job?c=47-2111.00&v=apprentice");
  assert.equal(await (await go("/job?c=29-1141.00&t=School%20Nurse")).text(), "static:/job?c=29-1141.00&t=School%20Nurse");
  assert.equal(await (await go("/job?c=49-9092.00+51-4121.00")).text(), "static:/job?c=49-9092.00+51-4121.00");
  assert.equal(await (await go("/job")).text(), "static:/job");
  assert.equal(roadmapRedirect(new Request("https://skillreceipt.com/job?c=47-2111.00", { method: "POST" })), null);
  assert.equal(await (await go("/roadmaps/electricians")).text(), "static:/roadmaps/electricians");
  assert.equal(await (await go("/index.html")).text(), "static:/index.html");
});
test("API routes still reach the unlock/admin worker", async () => {
  const h = await go("/api/health"); assert.equal(h.status, 200); assert.equal((await h.json()).ok, true);
  assert.equal((await go("/api/admin/summary")).status, 401);
  assert.equal((await go("/api/stripe/webhook", { method: "POST", headers: { "Stripe-Signature": "t=1,v1=00" }, body: "{}" })).status, 400);
});
