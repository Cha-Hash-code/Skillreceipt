// v25: "count from" start date, all-time toggle, internal-browser cookie, bot filtering, test-mode exclusion.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker-v24.js";
import { _resetAccessCache, _resetGscToken, parseStart, etLocalToUtc, DEFAULT_START_MS, clicksSection, eventsSection, recordWebhookOutcome, isLikelyBot } from "../src/admin.js";

const TEAM = "unit25.cloudflareaccess.com", AUD = "aud_v25_unit";
const b64u = (b) => Buffer.from(b).toString("base64url");
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k25", alg: "RS256" };
async function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k25" })), p = b64u(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], email: "admin@example.invalid", exp: now + 600, iat: now }));
  return `${h}.${p}.${b64u(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${h}.${p}`))))}`;
}
function makeKv() {
  const store = new Map();
  return { store, writes: 0,
    async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { this.writes++; store.set(k, String(v)); }, async delete(k) { this.writes++; store.delete(k); },
    async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; } };
}
const assets = { async fetch(req) { return new Response("static:" + new URL(req.url).pathname); } };
const env = (over = {}) => ({ ENTITLEMENTS_KV: makeKv(), ASSETS: assets, STRIPE_SECRET_KEY: "rk_live_v25_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_v25", ENTITLEMENT_SIGNING_SECRET: "sign_v25_0123456789abcdef",
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, CF_API_TOKEN: "cf_v25_token", CF_ACCOUNT_ID: "acct25", CF_WA_SITE_TAG: "site25", ...over });

const NOW = Date.now(), nowSec = Math.floor(NOW / 1000);
const startSec = Math.floor(DEFAULT_START_MS / 1000);
// Sessions: 7 open ones from before the default start (Nov 25), one completed before, one test-mode, two after.
const sessions = [
  ...Array.from({ length: 7 }, (_, i) => ({ id: `cs_live_old${i}`, created: startSec - 3600 * (i + 2), status: "open", payment_status: "unpaid", mode: "subscription", amount_total: 299, currency: "usd", livemode: true, metadata: { plan: "plus_monthly" } })),
  { id: "cs_live_oldpaid", created: startSec - 7200, status: "complete", payment_status: "paid", mode: "subscription", amount_total: 2999, currency: "usd", livemode: true, metadata: { plan: "plus_yearly" }, customer_details: { email: "early.bird@example.com" } },
  { id: "cs_test_x", created: nowSec - 60, status: "complete", payment_status: "paid", mode: "subscription", amount_total: 299, currency: "usd", livemode: false, metadata: { plan: "plus_monthly" } },
  { id: "cs_live_new1", created: nowSec - 120, status: "complete", payment_status: "paid", mode: "subscription", amount_total: 299, currency: "usd", livemode: true, metadata: { plan: "plus_monthly" }, customer_details: { email: "new.buyer@example.com" } },
  { id: "cs_live_new2", created: nowSec - 100, status: "open", payment_status: "unpaid", mode: "subscription", amount_total: 2999, currency: "usd", livemode: true, metadata: { plan: "plus_yearly" } }
];
const subs = [
  { id: "sub_old", created: startSec - 7200, status: "active", livemode: true, current_period_end: nowSec + 86400 * 300, customer: { email: "early.bird@example.com" }, items: { data: [{ quantity: 1, price: { unit_amount: 2999, recurring: { interval: "year" } } }] } },
  { id: "sub_new", created: nowSec - 120, status: "active", livemode: true, current_period_end: nowSec + 86400 * 29, customer: { email: "new.buyer@example.com" }, items: { data: [{ quantity: 1, price: { unit_amount: 299, recurring: { interval: "month" } } }] } },
  { id: "sub_test", created: nowSec - 60, status: "active", livemode: false, current_period_end: nowSec + 86400 * 29, customer: { email: "t@example.com" }, items: { data: [{ quantity: 1, price: { unit_amount: 299, recurring: { interval: "month" } } }] } }
];
const charges = [
  { id: "ch_old", created: startSec - 7200, status: "succeeded", paid: true, livemode: true, amount: 2999, amount_refunded: 0, currency: "usd" },
  { id: "ch_test", created: nowSec - 60, status: "succeeded", paid: true, livemode: false, amount: 299, amount_refunded: 0, currency: "usd" },
  { id: "ch_new", created: nowSec - 120, status: "succeeded", paid: true, livemode: true, amount: 299, amount_refunded: 0, currency: "usd" }
];
let cfMode = "ok", cfQueries = [], gscBodies = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u.startsWith("https://api.stripe.com/")) {
    const x = new URL(u), p = x.pathname;
    const gte = Number(x.searchParams.get("created[gte]") || 0), lt = Number(x.searchParams.get("created[lt]") || Infinity), st = x.searchParams.get("status");
    const f = (arr) => arr.filter((o) => o.created >= gte && o.created < lt && (!st || st === "all" || o.status === st));
    if (p === "/v1/balance" || p === "/v1/invoices") return new Response(JSON.stringify({ error: { message: "does not have the required permissions" } }), { status: 403 });
    const data = p === "/v1/checkout/sessions" ? f(sessions) : p === "/v1/subscriptions" ? f(subs) : p === "/v1/charges" ? f(charges) : p === "/v1/customers" ? [] : null;
    return new Response(JSON.stringify({ object: "list", data: data || [], has_more: false }));
  }
  if (u === "https://api.cloudflare.com/client/v4/graphql") {
    const body = JSON.parse(init.body);
    cfQueries.push(body);
    if (cfMode === "auth") return new Response(JSON.stringify({ errors: [{ message: "Authentication error" }] }), { status: 403 });
    if (cfMode === "nofilter" && /notlike/.test(body.query)) return new Response(JSON.stringify({ data: null, errors: [{ message: "unknown field \"requestPath_notlike\" in filter" }] }));
    const r = (n, v, m) => ({ count: n, sum: { visits: v }, dimensions: m === undefined ? undefined : { metric: m } });
    return new Response(JSON.stringify({ data: { viewer: { accounts: [{
      days: [{ count: 12, sum: { visits: 5 }, dimensions: { date: "2026-11-26" } }], today: [r(12, 5)], total: [r(12, 5)],
      paths: [r(6, 3, "/"), r(4, 1, "/admin"), r(1, 1, "/api/admin/summary"), r(1, 1, "/pricing.html")], countries: [r(12, 5, "United States")], referrers: [], devices: [r(12, 5, "desktop")] }] } } }));
  }
  if (u === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({ access_token: "ya29.v25", expires_in: 3600 }));
  if (u.startsWith("https://www.googleapis.com/webmasters/v3/sites/")) {
    if (u.endsWith("/sitemaps")) return new Response(JSON.stringify({ sitemap: [] }));
    gscBodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ rows: [] }));
  }
  throw new Error("unexpected fetch " + u);
};
const call = async (e, path, { method = "GET", body, cookie, origin, ctype = "application/json", auth = true } = {}) => {
  _resetAccessCache();
  const h = {};
  if (auth) h["Cf-Access-Jwt-Assertion"] = await jwt();
  if (cookie) h.Cookie = cookie;
  if (origin) h.Origin = origin;
  if (body !== undefined) h["Content-Type"] = ctype;
  return worker.fetch(new Request("https://skillreceipt.com" + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), e, { waitUntil() {} });
};

test("start dates are read as Eastern Time and validated", () => {
  assert.equal(parseStart("2026-11-26"), DEFAULT_START_MS);
  assert.equal(new Date(DEFAULT_START_MS).toISOString(), "2026-11-26T05:00:00.000Z");
  assert.equal(new Date(parseStart("2026-07-04T09:30")).toISOString(), "2026-07-04T13:30:00.000Z"); // EDT
  assert.equal(new Date(etLocalToUtc(2026, 3, 8, 3, 0)).toISOString(), "2026-03-08T07:00:00.000Z"); // after the DST jump
  assert.equal(parseStart("2026-02-30"), null);
  assert.equal(parseStart("2026-11-26T12:00:00Z"), Date.parse("2026-11-26T12:00:00Z"));
  assert.equal(parseStart("tomorrow"), null);
  assert.equal(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(isLikelyBot("Mozilla/5.0 HeadlessChrome/130"), true);
  assert.equal(isLikelyBot(""), true);
  assert.equal(isLikelyBot("Mozilla/5.0 (iPhone) Safari/605.1"), false);
});

test("Stripe counts only live objects from the start date; the 7 earlier open sessions are labeled, All time shows them", async () => {
  const e = env();
  let j = await (await call(e, "/api/admin/stripe")).json();
  assert.equal(j.range.mode, "since"); assert.equal(j.range.source, "default"); assert.equal(j.range.startMs, Math.min(DEFAULT_START_MS, NOW));
  const s = j.stripe;
  assert.equal(s.status, "ok");
  assert.equal(s.funnel.opened, 2); assert.equal(s.funnel.completed, 1);
  assert.equal(s.revenue.total, 299);
  assert.equal(s.subscriptions.started, 1); assert.equal(s.subscriptions.mrr, 299);
  assert.equal(s.subscriptions.allActive.active, 2, "current state still visible, test-mode sub left out");
  assert.equal(s.beforeStart.openSessions, 7);
  assert.match(s.beforeStart.note, /7 open checkout sessions created before the start date are not counted/);
  assert.ok(s.testExcluded >= 2);
  assert.ok(s.recentCheckouts.every((r) => !r.beforeStart));
  j = await (await call(e, "/api/admin/stripe?range=all")).json();
  assert.equal(j.range.mode, "all");
  assert.equal(j.stripe.funnel.opened, 10, "7 old open + old paid + 2 new; test session excluded");
  assert.equal(j.stripe.revenue.total, 299 + 2999);
  assert.equal(j.stripe.recentCheckouts.filter((r) => r.beforeStart).length, 8);
  assert.equal(j.stripe.beforeStart, null);
});

test("start date: env ANALYTICS_START, then the admin setting in KV; POST is Access + same-origin + JSON only", async () => {
  const e = env({ ANALYTICS_START: "2026-11-20" });
  let j = await (await call(e, "/api/admin/me")).json();
  assert.equal(j.range.source, "env"); assert.equal(new Date(j.range.startMs).toISOString(), "2026-11-20T05:00:00.000Z");
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "reset_now" }, auth: false, origin: "https://skillreceipt.com" })).status, 401);
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "reset_now" } })).status, 403, "no Origin");
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "reset_now" }, origin: "https://evil.example" })).status, 403);
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "reset_now" }, origin: "https://skillreceipt.com", ctype: "text/plain" })).status, 415);
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "set", start: "2099-01-01" }, origin: "https://skillreceipt.com" })).status, 400);
  assert.equal((await call(e, "/api/admin/config", { method: "POST", body: { action: "set", start: "nope" }, origin: "https://skillreceipt.com" })).status, 400);
  assert.equal((await call(e, "/api/admin/config", { method: "PUT", body: {}, origin: "https://skillreceipt.com" })).status, 405);
  let r = await call(e, "/api/admin/config", { method: "POST", body: { action: "reset_now" }, origin: "https://skillreceipt.com" });
  assert.equal(r.status, 200);
  j = await r.json();
  assert.equal(j.range.source, "admin"); assert.ok(Math.abs(j.range.startMs - Date.now()) < 5000);
  j = await (await call(e, "/api/admin/stripe")).json();
  assert.equal(j.stripe.funnel.opened, 0, "everything is before a start of 'now'");
  assert.equal(j.stripe.beforeStart.openSessions, 8);
  r = await call(e, "/api/admin/config", { method: "POST", body: { action: "set", start: "2026-11-26T00:00" }, origin: "https://skillreceipt.com" });
  assert.equal((await r.json()).range.startMs, DEFAULT_START_MS);
  r = await call(e, "/api/admin/config", { method: "POST", body: { action: "default" }, origin: "https://skillreceipt.com" });
  j = await r.json();
  assert.equal(j.range.source, "env");
  assert.equal(e.ENTITLEMENTS_KV.store.has("admin:config"), false);
});

test("admin browser gets a first-party sr_internal cookie; the toggle can switch it off; clicks skip it, bots and cross-site posts", async () => {
  const e = env();
  let r = await call(e, "/api/admin/me");
  const sc = r.headers.get("Set-Cookie");
  assert.match(sc, /^sr_internal=1; Path=\/; Max-Age=34560000; SameSite=Lax; Secure; Domain=skillreceipt\.com$/);
  assert.ok(!/HttpOnly/.test(sc), "sr-track.js must be able to read it");
  r = await call(e, "/api/admin/me", { cookie: "sr_internal=0" });
  assert.equal(r.headers.get("Set-Cookie"), null, "an explicit opt-out is respected");
  assert.equal((await r.json()).internal, "0");
  r = await call(e, "/api/admin/internal", { method: "POST", body: { exclude: false }, origin: "https://skillreceipt.com" });
  assert.match(r.headers.get("Set-Cookie"), /^sr_internal=0;/);
  r = await call(e, "/api/admin/internal", { method: "POST", body: { exclude: true }, origin: "https://skillreceipt.com" });
  assert.match(r.headers.get("Set-Cookie"), /^sr_internal=1;/);

  const ua = "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15";
  const click = (h) => worker.fetch(new Request("https://skillreceipt.com/api/click", { method: "POST", headers: { "Content-Type": "text/plain", ...h }, body: JSON.stringify({ l: "treehouse" }) }), e);
  for (const h of [{ "User-Agent": ua, Cookie: "a=b; sr_internal=1" }, { "User-Agent": "Googlebot/2.1" }, {}, { "User-Agent": ua, "Sec-Fetch-Site": "cross-site" }]) assert.equal((await click(h)).status, 204);
  assert.equal([...e.ENTITLEMENTS_KV.store.keys()].filter((k) => k.startsWith("clk:")).length, 0, "nothing counted");
  await click({ "User-Agent": ua, "Sec-Fetch-Site": "same-origin", Cookie: "sr_internal=0" });
  await click({ "User-Agent": ua });
  const rec = JSON.parse([...e.ENTITLEMENTS_KV.store.entries()].find(([k]) => k.startsWith("clk:"))[1]);
  assert.equal(rec.total, 2); assert.equal(Object.values(rec.b).reduce((a, b) => a + b, 0), 2);
});

test("clicks respect a mid-day start to the 10 minutes; older v24 day records are left out of a partial first day", async () => {
  const e = env();
  const nowMs = Date.parse("2026-11-27T20:00:00Z");      // 3:00 PM ET Nov 27
  const startMs = Date.parse("2026-11-26T17:30:00Z");     // 12:30 PM ET Nov 26
  e.ENTITLEMENTS_KV.store.set("clk:2026-11-26", JSON.stringify({ total: 5, counts: { treehouse: 5 }, b: { "72|treehouse": 2, "75|treehouse": 3 } })); // 12:00 and 12:30
  e.ENTITLEMENTS_KV.store.set("clk:2026-11-27", JSON.stringify({ total: 4, counts: { loopcv: 4 } }));
  e.ENTITLEMENTS_KV.store.set("clk:2026-11-25", JSON.stringify({ total: 9, counts: { udemy: 9 } }));
  let c = await clicksSection(e, nowMs, { mode: "since", startMs, nowMs, key: "x" });
  assert.equal(c.total, 3 + 4); assert.equal(c.today, 4);
  assert.deepEqual(c.byLink, [{ link: "loopcv", count: 4 }, { link: "treehouse", count: 3 }]);
  e.ENTITLEMENTS_KV.store.set("clk:2026-11-26", JSON.stringify({ total: 5, counts: { treehouse: 5 } }));
  c = await clicksSection(e, nowMs, { mode: "since", startMs, nowMs, key: "x" });
  assert.equal(c.total, 4); assert.equal(c.approx, true);
  c = await clicksSection(e, nowMs, { mode: "since", startMs: Date.parse("2026-11-26T05:00:00Z"), nowMs, key: "y" });
  assert.equal(c.total, 9, "midnight start takes whole days");
  c = await clicksSection(e, nowMs, { mode: "all", startMs, nowMs, key: "all" });
  assert.equal(c.total, 18);
});

test("webhook events: hidden before the start date, test-mode excluded, duplicates/rejections counted from the start", async () => {
  const e = env();
  const ev = (id, created, livemode = true) => ({ id, type: "checkout.session.completed", created, livemode, data: { object: { amount_total: 299, currency: "usd", customer_details: { email: "pay.er@example.com" } } } });
  await recordWebhookOutcome(e, { ok: true, event: ev("evt_old_1234567", startSec - 3600) });
  await recordWebhookOutcome(e, { ok: true, event: ev("evt_test_1234567", nowSec, false) });
  await recordWebhookOutcome(e, { ok: true, event: ev("evt_new_1234567", nowSec) });
  await recordWebhookOutcome(e, { ok: true, duplicate: true, event: ev("evt_new_1234567", nowSec) });
  await recordWebhookOutcome(e, { ok: false, status: 400 });
  let s = await eventsSection(e, { mode: "since", startMs: DEFAULT_START_MS, nowMs: NOW, key: "s" });
  assert.equal(s.events.length, 1); assert.equal(s.stats.ok, 1); assert.equal(s.stats.duplicate, 1); assert.equal(s.stats.failed, 1);
  assert.equal(s.testExcluded, 1); assert.equal(s.olderLogged, 1);
  assert.ok(!JSON.stringify(s).includes("pay.er@example.com"));
  s = await eventsSection(e, { mode: "since", startMs: Date.now() + 1, nowMs: NOW, key: "s2" });
  assert.equal(s.stats.ok, 0); assert.equal(s.stats.failed, 0);
  s = await eventsSection(e, { mode: "all", startMs: DEFAULT_START_MS, nowMs: NOW, key: "all" });
  assert.equal(s.events.length, 2); assert.equal(s.stats.ok, 3);
});

test("traffic: starts at the start date, bots and admin/API paths filtered, falls back cleanly, reports token errors clearly", async () => {
  cfMode = "ok"; cfQueries = [];
  let j = await (await call(env(), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "ok");
  assert.equal(cfQueries.length, 1);
  assert.equal(cfQueries[0].variables.start, new Date(Math.min(DEFAULT_START_MS, NOW)).toISOString());
  assert.match(cfQueries[0].query, /bot: 0, AND: \[\{requestPath_notlike: "\/admin%"\}, \{requestPath_notlike: "\/api\/%"\}\]/);
  assert.equal(j.traffic.adminExcludedFromTotals, true);
  assert.deepEqual(j.traffic.paths.map((p) => p.key), ["/", "/pricing.html"]);
  assert.equal(j.traffic.total.pageviews, 12);
  cfMode = "nofilter"; cfQueries = [];
  j = await (await call(env(), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "ok"); assert.equal(cfQueries.length, 2);
  assert.equal(j.traffic.adminExcludedFromTotals, false); assert.equal(j.traffic.botsExcluded, true);
  assert.equal(j.traffic.total.pageviews, 12 - 4 - 1, "admin rows subtracted from totals");
  assert.deepEqual(j.traffic.paths.map((p) => p.key), ["/", "/pricing.html"]);
  cfMode = "auth";
  j = await (await call(env(), "/api/admin/traffic")).json();
  assert.equal(j.traffic.status, "needs_permission"); assert.equal(j.traffic.httpStatus, 403);
  assert.match(j.traffic.hint, /Account Analytics > Read/);
  assert.ok(!JSON.stringify(j).includes("cf_v25_token"));
  cfMode = "ok";
  j = await (await call(env(), "/api/admin/traffic?range=all")).json();
  assert.equal(j.range.mode, "all");
  assert.ok(Math.abs(Date.parse(cfQueries.at(-1).variables.start) - (Date.now() - 30 * 86400000)) < 10000);
});

test("Search Console queries start at the start date", async () => {
  const pk = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign"]);
  const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey("pkcs8", pk.privateKey)).toString("base64")}\n-----END PRIVATE KEY-----\n`;
  _resetGscToken(); gscBodies = [];
  const j = await (await call(env({ GSC_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: "x@y.iam.gserviceaccount.com", private_key: pem }), ANALYTICS_START: "2026-11-20" }), "/api/admin/search")).json();
  assert.equal(j.search.status, "ok");
  assert.ok(gscBodies.length >= 5 && gscBodies.slice(0, 5).every((b) => b.startDate === "2026-11-20"));
});

test("summary carries the range and internal flag, no secrets", async () => {
  const j = await (await call(env({ CF_API_TOKEN: "" }), "/api/admin/summary")).json();
  assert.equal(j.version, "v25");
  assert.equal(j.range.mode, "since"); assert.equal(j.internal, "1");
  for (const k of ["stripe", "entitlements", "events", "traffic", "search", "clicks", "health"]) assert.ok(j[k] && j[k].status, k);
  const txt = JSON.stringify(j);
  for (const leak of ["rk_live_v25", "whsec_v25", "sign_v25", AUD, "admin@example.invalid"]) assert.ok(!txt.includes(leak), leak);
});
