import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker-v24.js"; // v25 admin.js is used through the same entry
import { _resetAccessCache, _resetGscToken, maskEmail, CLICK_KEYS } from "../src/admin.js";

const TEAM = "skillreceipt.cloudflareaccess.com";
const AUD = "aud_unit_test_0123456789";
const te = new TextEncoder();
const b64u = (b) => Buffer.from(b).toString("base64url");

const accessKey = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const rogueKey = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pubJwk = { ...(await crypto.subtle.exportKey("jwk", accessKey.publicKey)), kid: "kid1", alg: "RS256" };
async function jwt(claims = {}, { key = accessKey.privateKey, kid = "kid1" } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const p = b64u(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], email: "admin@example.invalid", exp: now + 600, iat: now, nbf: now, ...claims }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(new Uint8Array(sig))}`;
}

function makeKv() {
  const store = new Map();
  return {
    store, writes: 0,
    async get(k) { const e = store.get(k); return e ? e.v : null; },
    async put(k, v) { this.writes++; store.set(k, { v: String(v) }); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "", cursor, limit = 1000 } = {}) {
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const slice = keys.slice(start, start + limit);
      const next = start + limit;
      return { keys: slice.map((name) => ({ name })), list_complete: next >= keys.length, cursor: next >= keys.length ? undefined : String(next) };
    }
  };
}
const assets = { async fetch(req) { const p = new URL(req.url).pathname; return new Response("static:" + p, { status: p === "/missing" ? 404 : 200 }); } };
function env(over = {}) {
  return {
    ENTITLEMENTS_KV: makeKv(), ASSETS: assets,
    STRIPE_SECRET_KEY: "rk_live_unit_test_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_unit", ENTITLEMENT_SIGNING_SECRET: "sign_unit_0123456789abcdef",
    SITE_URL: "https://skillreceipt.com", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ANALYTICS_START: "2026-09-01", ...over
  };
}

// ---------- mock network ----------
const nowSec = Math.floor(Date.now() / 1000);
let stripeData, denyBalance = true, certsCalls = 0, cfGraphql = null, gscMode = "ok";
function resetStripe() {
  stripeData = {
    "/v1/checkout/sessions": [
      { id: "cs_live_a", created: nowSec - 60, status: "complete", payment_status: "paid", mode: "subscription", amount_total: 299, currency: "usd", metadata: { plan: "plus_monthly" }, customer_details: { email: "buyer.one@example.com" } },
      { id: "cs_live_b", created: nowSec - 120, status: "open", payment_status: "unpaid", mode: "subscription", amount_total: 2999, currency: "usd", metadata: { plan: "plus_yearly" } },
      { id: "cs_live_c", created: nowSec - 86400 * 3, status: "expired", payment_status: "unpaid", mode: "payment", amount_total: 2999, currency: "usd", metadata: { plan: "plus_1year_pass" } },
      { id: "cs_live_d", created: nowSec - 86400 * 2, status: "complete", payment_status: "paid", mode: "subscription", amount_total: 2999, currency: "usd", metadata: { plan: "plus_yearly" }, customer_details: { email: "second.buyer@example.org" } }
    ],
    "/v1/subscriptions": [
      { id: "sub_1", created: nowSec - 60, status: "active", cancel_at_period_end: false, current_period_end: nowSec + 86400 * 20, customer: { id: "cus_1", email: "buyer.one@example.com" }, items: { data: [{ quantity: 1, price: { unit_amount: 299, recurring: { interval: "month", interval_count: 1 } } }] } },
      { id: "sub_2", created: nowSec - 86400 * 2, status: "active", cancel_at_period_end: true, current_period_end: nowSec + 86400 * 363, customer: { id: "cus_2", email: "second.buyer@example.org" }, items: { data: [{ quantity: 1, price: { unit_amount: 2999, recurring: { interval: "year", interval_count: 1 } } }] } },
      { id: "sub_3", created: nowSec - 86400 * 40, status: "canceled", canceled_at: nowSec - 86400 * 5, customer: { id: "cus_3", email: "gone@example.com" }, items: { data: [{ quantity: 1, price: { unit_amount: 299, recurring: { interval: "month" } } }] } }
    ],
    "/v1/charges": [
      { id: "ch_1", created: nowSec - 60, status: "succeeded", paid: true, amount: 299, amount_refunded: 0, currency: "usd", billing_details: { email: "buyer.one@example.com" } },
      { id: "ch_2", created: nowSec - 86400 * 2, status: "succeeded", paid: true, amount: 2999, amount_refunded: 1000, refunded: false, currency: "usd", billing_details: { email: "second.buyer@example.org" } },
      { id: "ch_3", created: nowSec - 86400 * 10, status: "failed", paid: false, amount: 299, currency: "usd", failure_code: "card_declined", billing_details: { email: "declined.person@example.net" } }
    ],
    "/v1/invoices": [{ id: "in_1", status: "open", attempt_count: 2 }],
    "/v1/customers": [{ id: "cus_1" }, { id: "cus_2" }, { id: "cus_3" }]
  };
}
resetStripe();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) { certsCalls++; return new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200 }); }
  if (u.startsWith("https://api.stripe.com/")) {
    assert.match(init.headers.Authorization, /^Bearer rk_live_/);
    const path = new URL(u).pathname;
    if (path === "/v1/balance") {
      if (denyBalance) return new Response(JSON.stringify({ error: { message: "The provided key 'rk_live_*********abcd' does not have the required permissions for this endpoint" } }), { status: 403 });
      return new Response(JSON.stringify({ available: [{ amount: 1234, currency: "usd" }], pending: [{ amount: 50, currency: "usd" }] }), { status: 200 });
    }
    if (path.startsWith("/v1/checkout/sessions/")) return new Response(JSON.stringify({ error: { message: "No such session" } }), { status: 404 });
    const data = stripeData[path];
    if (!data) return new Response(JSON.stringify({ error: { message: "mock not found" } }), { status: 404 });
    return new Response(JSON.stringify({ object: "list", data, has_more: false }), { status: 200 });
  }
  if (u === "https://api.cloudflare.com/client/v4/graphql") {
    assert.match(init.headers.Authorization, /^Bearer cf_unit/);
    const body = JSON.parse(init.body);
    assert.equal(body.variables.a, "acct_unit"); assert.equal(body.variables.s, "site_unit");
    return new Response(JSON.stringify(cfGraphql), { status: 200 });
  }
  if (u === "https://oauth2.googleapis.com/token") {
    if (gscMode === "badtoken") return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
    return new Response(JSON.stringify({ access_token: "ya29.unit", expires_in: 3600 }), { status: 200 });
  }
  if (u.startsWith("https://www.googleapis.com/webmasters/v3/sites/")) {
    assert.equal(init.headers.Authorization, "Bearer ya29.unit");
    if (u.endsWith("/sitemaps")) return new Response(JSON.stringify({ sitemap: [{ path: "https://skillreceipt.com/sitemap.xml", errors: "0", warnings: "0", contents: [{ submitted: "45", indexed: "2" }] }] }), { status: 200 });
    if (gscMode === "forbidden") return new Response(JSON.stringify({ error: { message: "User does not have sufficient permission" } }), { status: 403 });
    const b = JSON.parse(init.body);
    const dim = b.dimensions && b.dimensions[0];
    const rows = dim === "date" ? [{ keys: ["2026-11-25"], clicks: 3, impressions: 40, ctr: 0.075, position: 12 }, { keys: ["2026-11-26"], clicks: 1, impressions: 10, ctr: 0.1, position: 9 }]
      : dim ? [{ keys: [dim + "-x"], clicks: 2, impressions: 20, ctr: 0.1, position: 8 }] : [{ clicks: 4, impressions: 50, ctr: 0.08, position: 11 }];
    return new Response(JSON.stringify({ rows }), { status: 200 });
  }
  return realFetch(url, init);
};

const get = async (e, path, headers = {}) => worker.fetch(new Request("https://skillreceipt.com" + path, { headers }), e);
const authed = async (e, path, claims) => get(e, path, { "Cf-Access-Jwt-Assertion": await jwt(claims) });
test.beforeEach(() => { _resetAccessCache(); _resetGscToken(); resetStripe(); denyBalance = true; gscMode = "ok"; });

test("admin API refuses requests without a valid Cloudflare Access JWT", async () => {
  const e = env();
  assert.equal((await get(e, "/api/admin/summary")).status, 401);
  assert.equal((await get(env({ ACCESS_AUD: "" }), "/api/admin/summary", { "Cf-Access-Jwt-Assertion": await jwt() })).status, 401, "not configured => 401");
  assert.equal((await get(e, "/api/admin/summary", { "Cf-Access-Jwt-Assertion": "a.b.c" })).status, 401);
  assert.equal((await authed(e, "/api/admin/summary", { aud: ["someone-else"] })).status, 401, "wrong aud");
  assert.equal((await authed(e, "/api/admin/summary", { iss: "https://evil.cloudflareaccess.com" })).status, 401, "wrong iss");
  assert.equal((await authed(e, "/api/admin/summary", { exp: nowSec - 10 })).status, 401, "expired");
  const forged = await jwt({}, { key: rogueKey.privateKey });
  assert.equal((await get(e, "/api/admin/summary", { "Cf-Access-Jwt-Assertion": forged })).status, 401, "bad signature");
  const r = await authed(e, "/api/admin/summary", { email: "stranger@example.com" });
  assert.equal(r.status, 403, "valid token, not an admin");
  const r401 = await get(e, "/api/admin/summary");
  assert.equal(r401.headers.get("Cache-Control"), "no-store");
  assert.equal(r401.headers.get("Access-Control-Allow-Origin"), null);
});

test("valid Access JWT (header or CF_Authorization cookie) returns the summary; non-GET refused", async () => {
  const e = env();
  const r = await authed(e, "/api/admin/me");
  assert.equal(r.status, 200);
  assert.equal((await r.json()).email, "ad***@e***.invalid");
  const c = await get(e, "/api/admin/me", { Cookie: `foo=1; CF_Authorization=${await jwt()}` });
  assert.equal(c.status, 200);
  const p = await worker.fetch(new Request("https://skillreceipt.com/api/admin/summary", { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await jwt() } }), e);
  assert.equal(p.status, 405);
  assert.equal(certsCalls > 0, true);
});

test("stripe section: MRR/ARR, revenue windows, funnel, failures, renewals, permissions, masking", async () => {
  const e = env();
  const j = await (await authed(e, "/api/admin/stripe")).json();
  const s = j.stripe;
  assert.equal(s.status, "ok");
  assert.equal(s.subscriptions.active, 2);
  assert.equal(s.subscriptions.mrr, Math.round(299 + 2999 / 12));
  assert.equal(s.subscriptions.arr, s.subscriptions.mrr * 12);
  assert.equal(s.subscriptions.canceled30, 1);
  assert.equal(s.revenue.today, 299);
  assert.equal(s.revenue.d7, 299 + 1999);
  assert.equal(s.revenue.d30, 299 + 1999);
  assert.equal(s.revenue.refunds30, 1000);
  assert.ok(s.revenue.byDay.length >= 80 && s.revenue.byDay.length <= 92, "one point per ET day since the start date (capped at 90 days)");
  assert.equal(s.funnel.opened, 4); assert.equal(s.funnel.completed, 2); assert.equal(s.funnel.conversion, 0.5);
  assert.equal(s.failed.charges30, 1); assert.equal(s.failed.invoicesOpenRetrying, 1);
  assert.equal(s.renewals.length, 1); assert.equal(s.renewals[0].plan, "monthly");
  assert.equal(s.permissions.balance, "needs_permission"); assert.equal(s.balance, null);
  assert.equal(s.customers.count, 3);
  const txt = JSON.stringify(j);
  for (const leak of ["buyer.one@example.com", "second.buyer@example.org", "declined.person@example.net", "gone@example.com", "rk_live_", "whsec_unit", "sign_unit"]) assert.ok(!txt.includes(leak), "leaked " + leak);
  assert.ok(txt.includes("bu***@e***.com"));
  denyBalance = false; _resetAccessCache();
  const j2 = await (await authed(e, "/api/admin/stripe")).json();
  assert.equal(j2.stripe.balance.available, 1234);
});

test("stripe section reports needs_setup without a key (never fake numbers)", async () => {
  const j = await (await authed(env({ STRIPE_SECRET_KEY: "" }), "/api/admin/stripe")).json();
  assert.equal(j.stripe.status, "needs_setup");
  assert.ok(j.stripe.missing[0].includes("STRIPE_SECRET_KEY"));
  assert.equal(j.stripe.revenue, undefined);
});

test("entitlements: counts only, from KV ent:* records", async () => {
  const e = env();
  const kv = e.ENTITLEMENTS_KV;
  const future = Date.now() + 86400000 * 10;
  await kv.put("ent:a@example.com", JSON.stringify({ email: "a@example.com", plan: "monthly", status: "active", currentPeriodEnd: future }));
  await kv.put("ent:b@example.com", JSON.stringify({ email: "b@example.com", plan: "yearly", status: "canceled", currentPeriodEnd: future }));
  await kv.put("ent:c@example.com", JSON.stringify({ email: "c@example.com", plan: "pass", status: "active", currentPeriodEnd: future }));
  await kv.put("ent:d@example.com", JSON.stringify({ email: "d@example.com", plan: "monthly", status: "expired", currentPeriodEnd: Date.now() - 1 }));
  await kv.put("claimed:cs_x", "1");
  const j = await (await authed(e, "/api/admin/entitlements")).json();
  const { changedSinceStart, activeChangedSinceStart, ...base } = j.entitlements.counts;
  assert.deepEqual(base, { total: 4, active: 3, monthly: 1, yearly: 1, pass: 1, canceledButActive: 1, pastDue: 0, expired: 1 });
  assert.ok(!JSON.stringify(j).includes("@example.com"));
});

async function stripeSig(body, secret = "whsec_unit") {
  const t = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = Buffer.from(await crypto.subtle.sign("HMAC", key, te.encode(`${t}.${body}`))).toString("hex");
  return `t=${t},v1=${sig}`;
}
test("webhook: still handled by the unlock worker, and logged to the admin event log with a masked email", async () => {
  const e = env();
  const event = { id: "evt_unit_123456789", type: "checkout.session.completed", created: nowSec, livemode: true, data: { object: { id: "cs_live_w", object: "checkout.session", mode: "payment", payment_status: "paid", status: "complete", amount_total: 2999, currency: "usd", created: nowSec, metadata: { plan: "plus_1year_pass" }, customer: "cus_w", customer_details: { email: "webhook.buyer@example.com" }, payment_intent: "pi_w" } } };
  const body = JSON.stringify(event);
  const send = async (sig) => worker.fetch(new Request("https://skillreceipt.com/api/stripe/webhook", { method: "POST", headers: { "Stripe-Signature": sig, "Content-Type": "application/json" }, body }), e);
  const r = await send(await stripeSig(body));
  assert.equal(r.status, 200);
  assert.ok(await e.ENTITLEMENTS_KV.get("ent:webhook.buyer@example.com"), "entitlement still written by base worker");
  assert.equal((await send(await stripeSig(body))).status, 200); // duplicate
  assert.equal((await send("t=1,v1=00")).status, 400);
  const j = await (await authed(e, "/api/admin/events")).json();
  assert.equal(j.events.events.length, 1);
  assert.equal(j.events.events[0].email, "we***@e***.com");
  assert.equal(j.events.events[0].type, "checkout.session.completed");
  assert.deepEqual([j.events.stats.ok, j.events.stats.duplicate, j.events.stats.failed], [1, 1, 1]);
  assert.ok(!JSON.stringify(j).includes("webhook.buyer@example.com"));
});

test("click beacon counts allowlisted partner keys only, and the admin clicks view sums them", async () => {
  const e = env();
  const click = (b) => worker.fetch(new Request("https://skillreceipt.com/api/click", { method: "POST", headers: { "Content-Type": "text/plain", "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36", "Sec-Fetch-Site": "same-origin" }, body: typeof b === "string" ? b : JSON.stringify(b) }), e);
  assert.equal((await click({ l: "treehouse" })).status, 204);
  await click({ l: "treehouse" }); await click({ l: "loopcv" });
  assert.equal((await click({ l: "amazon" })).status, 204);
  await click({ l: "evil.com" }); await click({ l: "notapartner" }); await click("not json");
  assert.equal((await worker.fetch(new Request("https://skillreceipt.com/api/click"), e)).status, 204);
  const j = await (await authed(e, "/api/admin/clicks")).json();
  assert.equal(j.clicks.total30, 4);
  assert.equal(j.clicks.today, 4);
  assert.deepEqual(j.clicks.byLink[0], { link: "treehouse", count: 2 });
  assert.equal(j.clicks.byLink.find((x) => x.link === "amazon").count, 1);
  assert.ok(CLICK_KEYS.includes("nclexdeck"));
  assert.ok(CLICK_KEYS.includes("amazon"));
});

test("traffic: needs_setup without CF token; parses Web Analytics GraphQL when configured", async () => {
  let j = await (await authed(env(), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "needs_setup");
  assert.equal(j.traffic.missing.length, 3);
  _resetAccessCache();
  cfGraphql = { data: { viewer: { accounts: [{
    days: [{ count: 10, sum: { visits: 4 }, dimensions: { date: "2026-11-25" } }, { count: 6, sum: { visits: 3 }, dimensions: { date: "2026-11-26" } }],
    today: [{ count: 6, sum: { visits: 3 } }],
    paths: [{ count: 9, sum: { visits: 3 }, dimensions: { metric: "/" } }], countries: [{ count: 9, sum: { visits: 3 }, dimensions: { metric: "US" } }],
    referrers: [], devices: [{ count: 9, sum: { visits: 3 }, dimensions: { metric: "mobile" } }] }] } } };
  j = await (await authed(env({ CF_API_TOKEN: "cf_unit_token", CF_ACCOUNT_ID: "acct_unit", CF_WA_SITE_TAG: "site_unit" }), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "ok");
  assert.equal(j.traffic.today.visits, 3);
  assert.equal(j.traffic.d7.pageviews, 16);
  assert.equal(j.traffic.paths[0].key, "/");
  assert.ok(!JSON.stringify(j).includes("cf_unit_token"));
  _resetAccessCache();
  cfGraphql = { errors: [{ message: "not authorized for that account" }] };
  j = await (await authed(env({ CF_API_TOKEN: "cf_unit_token", CF_ACCOUNT_ID: "acct_unit", CF_WA_SITE_TAG: "site_unit" }), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "needs_permission");
});

test("search console: needs_setup without service account; live data with a (mock) service account", async () => {
  let j = await (await authed(env(), "/api/admin/search")).json();
  assert.equal(j.search.status, "needs_setup");
  const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64");
  const sa = JSON.stringify({ client_email: "sr-gsc@unit.iam.gserviceaccount.com", private_key: `-----BEGIN PRIVATE KEY-----\n${pkcs8}\n-----END PRIVATE KEY-----\n` });
  _resetAccessCache();
  const e = env({ GSC_SERVICE_ACCOUNT_JSON: sa });
  j = await (await authed(e, "/api/admin/search")).json();
  assert.equal(j.search.status, "ok");
  assert.equal(j.search.d28.clicks, 4); assert.equal(j.search.d28.impressions, 50);
  assert.equal(j.search.d7.clicks, 4);
  assert.equal(j.search.sitemaps[0].submitted, 45);
  assert.ok(await e.ENTITLEMENTS_KV.get("admin:gsc:last"), "last-synced snapshot saved");
  assert.ok(!JSON.stringify(j).includes("PRIVATE KEY"));
  _resetAccessCache(); _resetGscToken(); gscMode = "forbidden";
  j = await (await authed(e, "/api/admin/search")).json();
  assert.equal(j.search.status, "needs_permission");
  assert.equal(j.search.lastSynced.d28.clicks, 4);
});

test("summary has every widget, health reports presence only, and nothing secret leaks", async () => {
  const e = env({ CF_API_TOKEN: "", GSC_SERVICE_ACCOUNT_JSON: "" });
  const r = await authed(e, "/api/admin/summary");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const j = await r.json();
  for (const k of ["stripe", "entitlements", "events", "traffic", "search", "clicks", "health"]) assert.ok(j[k] && j[k].status, k);
  assert.equal(j.health.configured.access, true);
  assert.equal(j.health.checks.length, 6);
  assert.ok(j.health.checks.every((c) => c.ok));
  const txt = JSON.stringify(j);
  for (const leak of ["rk_live_unit", "whsec_unit", "sign_unit", AUD, "admin@example.invalid"]) assert.ok(!txt.includes(leak), "leaked " + leak);
});

test("existing routes pass through the v24 wrapper unchanged", async () => {
  const e = env();
  assert.equal(await (await get(e, "/pricing.html")).text(), "static:/pricing.html");
  const h = await (await get(e, "/api/health")).json();
  assert.equal(h.ok, true);
  assert.equal(h.configured.stripeKeyMode, "live");
  const s = await (await get(e, "/api/plus/status")).json();
  assert.ok(s.error || s.tier !== undefined);
  assert.equal(maskEmail("x@y.co"), "x***@y***.co");
});
