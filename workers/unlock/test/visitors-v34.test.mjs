// v34 unique visitors, returning vs new, click attribution, pixel gating.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker-v34.js";
import {
  sanitizePath, sanitizePixelId, dailyHash, periodHash, newAid, recordVisit,
  visitorsSection, retargetingSection, handleVisit, handlePixelPublic, readPixels, defaultPixels
} from "../src/visitors-v34.js";
import { _resetAccessCache, DEFAULT_START_MS } from "../src/admin.js";

const TEAM = "unit34.cloudflareaccess.com", AUD = "aud_v34_unit";
const b64u = (b) => Buffer.from(b).toString("base64url");
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k34", alg: "RS256" };
async function jwt(email = "admin@example.invalid") {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k34" })), p = b64u(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], email, exp: now + 600, iat: now }));
  return `${h}.${p}.${b64u(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${h}.${p}`))))}`;
}
function makeKv() {
  const store = new Map();
  return { store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; } };
}
const assets = { async fetch(req) { return new Response("static:" + new URL(req.url).pathname); } };
const env = (kv, over = {}) => ({ ENTITLEMENTS_KV: kv, ASSETS: assets, STRIPE_SECRET_KEY: "rk_live_v34_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_v34", ENTITLEMENT_SIGNING_SECRET: "sign_v34_0123456789abcdef",
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...over });

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u.startsWith("https://api.stripe.com/")) return new Response(JSON.stringify({ object: "list", data: [], has_more: false }));
  if (u === "https://api.cloudflare.com/client/v4/graphql") return new Response(JSON.stringify({ data: { viewer: { accounts: [{ days: [], today: [], total: [], paths: [], countries: [], referrers: [], devices: [] }] } } }));
  if (typeof realFetch === "function") return realFetch(url, init);
  throw new Error("unexpected fetch " + u);
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36";
const visit = (e, body, { cookie, ip = "203.0.113.10", ua = UA } = {}) => {
  const h = { "User-Agent": ua, "Content-Type": "text/plain", "CF-Connecting-IP": ip, "Sec-Fetch-Site": "same-origin" };
  if (cookie) h.Cookie = cookie;
  return worker.fetch(new Request("https://skillreceipt.com/api/visit", { method: "POST", headers: h, body: JSON.stringify(body || { p: "/" }) }), e, { waitUntil() {} });
};
const click = (e, link, { cookie, ip = "203.0.113.10" } = {}) => {
  const h = { "User-Agent": UA, "Content-Type": "text/plain", "CF-Connecting-IP": ip, "Sec-Fetch-Site": "same-origin" };
  if (cookie) h.Cookie = cookie;
  return worker.fetch(new Request("https://skillreceipt.com/api/click", { method: "POST", headers: h, body: JSON.stringify({ l: link }) }), e, { waitUntil() {} });
};
const admin = async (e, path, { method = "GET", body, origin = "https://skillreceipt.com" } = {}) => {
  _resetAccessCache();
  const h = { "Cf-Access-Jwt-Assertion": await jwt(), Accept: "application/json" };
  if (method === "POST") { h["Content-Type"] = "application/json"; h.Origin = origin; }
  return worker.fetch(new Request("https://skillreceipt.com" + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), e, { waitUntil() {} });
};

test("sanitizePath strips query, html suffix, and blocks admin/api", () => {
  assert.equal(sanitizePath("/pricing.html?x=1"), "/pricing");
  assert.equal(sanitizePath("https://skillreceipt.com/roadmaps/web-developers"), "/roadmaps/web-developers");
  assert.equal(sanitizePath("/admin"), null);
  assert.equal(sanitizePath("/admin.html"), null);
  assert.equal(sanitizePath("/api/visit"), null);
  assert.equal(sanitizePath(""), "/");
});

test("sanitizePixelId accepts only Meta digits and TikTok C-codes", () => {
  assert.equal(sanitizePixelId("meta", "123456789012345"), "123456789012345");
  assert.equal(sanitizePixelId("meta", "<script>"), null);
  assert.equal(sanitizePixelId("meta", "https://evil"), null);
  assert.equal(sanitizePixelId("tiktok", "C1A2B3C4D5E6F7"), "C1A2B3C4D5E6F7");
  assert.equal(sanitizePixelId("tiktok", "nope"), null);
  assert.equal(sanitizePixelId("meta", ""), "");
});

test("daily hash changes with the day; period hash is stable; no IP in output", async () => {
  const e = env(makeKv());
  const a = await dailyHash(e, Date.UTC(2026, 10, 27, 17, 0, 0), "203.0.113.10", UA);
  const b = await dailyHash(e, Date.UTC(2026, 10, 28, 17, 0, 0), "203.0.113.10", UA);
  const c = await dailyHash(e, Date.UTC(2026, 10, 27, 17, 0, 0), "203.0.113.11", UA);
  assert.equal(a.length, 16);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.ok(!a.includes("203"));
  const p1 = await periodHash(e, "203.0.113.10", UA);
  const p2 = await periodHash(e, "203.0.113.10", UA);
  assert.equal(p1, p2);
  assert.match(p1, /^f[0-9a-f]{15}$/);
  assert.ok(!p1.includes("203"));
  assert.match(newAid(), /^a[0-9a-f]{32}$/);
});

test("same visitor two pageviews in one day counts as one unique", async () => {
  const kv = makeKv(), e = env(kv);
  const id = "a" + "11".repeat(16);
  const now = Date.now();
  await recordVisit(e, { id, kind: "cookie", path: "/", nowMs: now });
  await recordVisit(e, { id, kind: "cookie", path: "/pricing", nowMs: now + 1000 });
  const sec = await visitorsSection(e, now, { mode: "since", startMs: DEFAULT_START_MS, nowMs: now, key: "s" });
  assert.equal(sec.today.uniques, 1);
  assert.equal(sec.today.pageviews, 2);
  assert.equal(sec.today.new, 1);
  assert.equal(sec.today.returning, 0);
  assert.ok(!JSON.stringify(sec).includes(id), "raw visitor ids must not appear in the admin payload");
});

test("returning vs new across days, 7/30 unique union, warm audience", async () => {
  const kv = makeKv(), e = env(kv);
  const now = Date.now();
  const day = 86400000;
  const A = "a" + "aa".repeat(16), B = "a" + "bb".repeat(16), C = "a" + "cc".repeat(16);
  await recordVisit(e, { id: A, kind: "cookie", path: "/", nowMs: now - 2 * day });
  await recordVisit(e, { id: A, kind: "cookie", path: "/pricing", nowMs: now });
  await recordVisit(e, { id: B, kind: "cookie", path: "/", nowMs: now });
  await recordVisit(e, { id: C, kind: "fingerprint", path: "/roadmaps/web-developers", nowMs: now - 10 * day });
  await recordVisit(e, { id: C, kind: "fingerprint", path: "/roadmaps/web-developers", nowMs: now });
  const sec = await visitorsSection(e, now, { mode: "since", startMs: DEFAULT_START_MS, nowMs: now });
  assert.equal(sec.today.uniques, 3);
  assert.equal(sec.today.new, 1); // B
  assert.equal(sec.today.returning, 2); // A and C
  assert.equal(sec.d7.uniques, 3); // A,B and C (C also visited 10d ago plus today)
  assert.equal(sec.d30.uniques, 3);
  const rt = await retargetingSection(e, now, { mode: "since", startMs: DEFAULT_START_MS, nowMs: now });
  assert.equal(rt.warmAudience.size, 2); // A and C
  assert.equal(rt.newVsReturning.today.new, 1);
  assert.equal(rt.newVsReturning.today.returning, 2);
  assert.ok(rt.topReturnPages.some((r) => r.key === "/pricing" || r.key === "/roadmaps/web-developers"));
  assert.equal(rt.pixels.meta.enabled, false);
  assert.equal(rt.pixels.tiktok.enabled, false);
  assert.equal(rt.pixels.liveOnSite, false);
});

test("POST /api/visit skips admin cookie, bots, cross-site; sets sr_aid only with consent", async () => {
  const kv = makeKv(), e = env(kv);
  assert.equal((await visit(e, { p: "/" }, { cookie: "sr_internal=1" })).status, 204);
  assert.ok(![...kv.store.keys()].some((k) => k.startsWith("uv:")));
  assert.equal((await worker.fetch(new Request("https://skillreceipt.com/api/visit", { method: "POST", headers: { "User-Agent": "Googlebot/2.1", "CF-Connecting-IP": "1.1.1.1" }, body: "{\"p\":\"/\"}" }), e)).status, 204);
  assert.ok(![...kv.store.keys()].some((k) => k.startsWith("uv:")));
  assert.equal((await worker.fetch(new Request("https://skillreceipt.com/api/visit", { method: "POST", headers: { "User-Agent": UA, "Sec-Fetch-Site": "cross-site", "CF-Connecting-IP": "1.1.1.1" }, body: "{\"p\":\"/\"}" }), e)).status, 204);
  const r1 = await visit(e, { p: "/pricing" }); // no consent: fingerprint, no Set-Cookie
  assert.equal(r1.status, 204);
  assert.equal(r1.headers.get("Set-Cookie"), null);
  assert.ok([...kv.store.keys()].some((k) => k.startsWith("uv:p:f")));
  const r2 = await visit(e, { p: "/", c: "a" }, { ip: "203.0.113.20" });
  assert.equal(r2.status, 204);
  const sc = r2.headers.get("Set-Cookie") || "";
  assert.match(sc, /sr_aid=a[0-9a-f]{32}/);
  assert.match(sc, /HttpOnly/i);
  assert.ok(!sc.includes("203.0.113"));
});

test("repeat visits with sr_aid stay one unique; click attribution marks returning clicks", async () => {
  const kv = makeKv(), e = env(kv);
  const now = Date.now();
  const id = "a" + "dd".repeat(16);
  await recordVisit(e, { id, kind: "cookie", path: "/", nowMs: now - 86400000 });
  await recordVisit(e, { id, kind: "cookie", path: "/pricing", nowMs: now });
  assert.equal((await click(e, "coursera", { cookie: `sr_aid=${id}` })).status, 204);
  const rt = await retargetingSection(e, now, { mode: "since", startMs: DEFAULT_START_MS, nowMs: now });
  assert.ok(rt.topReturnClicks.some((r) => r.key === "coursera" && r.count >= 1));
  // existing click totals still written
  assert.ok([...kv.store.keys()].some((k) => k.startsWith("clk:")));
});

test("pixels stay empty by default; admin can save IDs; public endpoint hides them until enabled", async () => {
  const kv = makeKv(), e = env(kv);
  const pub0 = await (await handlePixelPublic(new Request("https://skillreceipt.com/api/pixels"), e)).json();
  assert.deepEqual(pub0, { ok: true, meta: null, tiktok: null });
  const locked = await worker.fetch(new Request("https://skillreceipt.com/api/admin/pixels", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://skillreceipt.com" }, body: JSON.stringify({ meta: { enabled: true, pixelId: "1234567890" } }) }), e);
  assert.equal(locked.status, 401);
  const bad = await (await admin(e, "/api/admin/pixels", { method: "POST", body: { meta: { enabled: true, pixelId: "<script>alert(1)</script>" } } })).json();
  assert.equal(bad.error.includes("Meta Pixel"), true);
  const saved = await admin(e, "/api/admin/pixels", { method: "POST", body: { meta: { enabled: false, pixelId: "123456789012345" }, tiktok: { enabled: false, pixelId: "" } } });
  assert.equal(saved.status, 200);
  const pub1 = await (await worker.fetch(new Request("https://skillreceipt.com/api/pixels"), e)).json();
  assert.equal(pub1.meta, null, "configured but not enabled must not be published");
  const on = await admin(e, "/api/admin/pixels", { method: "POST", body: { meta: { enabled: true, pixelId: "123456789012345" }, tiktok: { enabled: false, pixelId: "" } } });
  assert.equal(on.status, 200);
  const pub2 = await (await worker.fetch(new Request("https://skillreceipt.com/api/pixels"), e)).json();
  assert.equal(pub2.meta, "123456789012345");
  assert.equal(pub2.tiktok, null);
  const csrf = await admin(e, "/api/admin/pixels", { method: "POST", origin: "https://evil.example", body: { meta: { enabled: false, pixelId: "123456789012345" } } });
  assert.equal(csrf.status, 403);
});

test("GET /api/admin/visitors and summary include aggregates; admin routes stay Access-locked", async () => {
  const kv = makeKv(), e = env(kv);
  await visit(e, { p: "/", c: "a" }, { ip: "198.51.100.5" });
  const no = await worker.fetch(new Request("https://skillreceipt.com/api/admin/visitors"), e);
  assert.equal(no.status, 401);
  const r = await admin(e, "/api/admin/visitors");
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.visitors.status, "ok");
  assert.ok(j.visitors.today.uniques >= 1);
  const s = await admin(e, "/api/admin/summary");
  assert.equal(s.status, 200);
  const sum = await s.json();
  assert.equal(sum.visitorsVersion, "v34");
  assert.equal(sum.visitors.status, "ok");
  assert.equal(sum.retargeting.status, "ok");
  assert.equal(sum.retargeting.pixels.liveOnSite, false);
  assert.equal(sum.clicks.status, "ok"); // existing section still present
});

test("default pixel config is disabled with empty IDs", () => {
  const d = defaultPixels();
  assert.equal(d.meta.enabled, false);
  assert.equal(d.tiktok.enabled, false);
  assert.equal(d.meta.pixelId, "");
  assert.equal(d.tiktok.pixelId, "");
});
