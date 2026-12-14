/* v38 (MAR-55): visitor counter root cause (reproduced against Cloudflare KV's documented behaviour) and the D1 fix;
   tracker follow-up email template + policy. */
import test from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./d1-shim.mjs";
import worker38 from "../src/worker-v38.js";
import { handleVisit, recordClickForVisitor, visitorsSection, retargetingSection, etDate } from "../src/visitors-v34.js";
import { clicksSection, handleClick } from "../src/admin.js";
import { withD1Counters, recordVisitD1, PV_DAILY_CEILING, CLICK_DAILY_CEILING } from "../src/visitors-v38.js";
import { trackerFollowUpEmail } from "../src/email-templates-v37.js";
import { assertInformational } from "../src/email-policy-v37.js";

const M = (f) => new URL("../migrations/" + f, import.meta.url).pathname;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const req = (path, ip, body, extra = {}) => new Request("https://skillreceipt.com" + path, { method: "POST",
  headers: { "Content-Type": "text/plain", "User-Agent": UA, "Sec-Fetch-Site": "same-origin", "CF-Connecting-IP": ip, ...extra }, body: JSON.stringify(body) });

/* Workers KV as documented (https://developers.cloudflare.com/kv/concepts/how-kv-works/ and /kv/platform/limits/):
   - reads at a location are cached for 60 s (cacheTtl default); a location sees its own writes, other locations
     keep their cached copy until it expires;
   - at most 1 write per second to the same key (else the put throws, like the 429 the runtime returns);
   - Workers Free: 1,000 writes per day per account (else the put throws). */
function documentedKV() {
  const central = new Map(); const lastWrite = new Map(); const caches = new Map();
  let clock = 0, writes = 0, failed = 0;
  const at = (loc) => ({
    async get(k) {
      const c = caches.get(loc) || new Map(); caches.set(loc, c);
      const hit = c.get(k);
      if (hit && clock - hit.t < 60000) return hit.v;
      const v = central.has(k) ? central.get(k) : null; c.set(k, { v, t: clock }); return v;
    },
    async put(k, v) {
      if (writes >= 1000) { failed++; throw new Error("KV PUT failed: 429 daily write limit exceeded"); }
      if (lastWrite.has(k) && clock - lastWrite.get(k) < 1000) { failed++; throw new Error("KV PUT failed: 429 Too Many Requests"); }
      writes++; lastWrite.set(k, clock); central.set(k, v);
      const c = caches.get(loc) || new Map(); caches.set(loc, c); c.set(k, { v, t: clock });
    },
    async delete() {}
  });
  return { at, tick: (ms) => { clock += ms; }, stats: () => ({ writes, failed }), central };
}

test("ROOT CAUSE (v34): read-modify-write on one KV key per day loses page views and throws under KV's documented limits", async () => {
  const kv = documentedKV();
  const day = etDate(Date.now());
  let thrown = 0;
  /* 40 page views from 40 different people over 20 seconds, served by 2 Cloudflare locations */
  for (let i = 0; i < 40; i++) {
    const env = { ENTITLEMENTS_KV: kv.at(i % 2 ? "MIA" : "IAD"), VISITOR_HASH_SECRET: "s" };
    try { await handleVisit(req("/api/visit", `198.51.100.${i}`, { p: "/" }), env); } catch { thrown++; }
    kv.tick(500);
  }
  const rec = JSON.parse(kv.central.get(`uv:${day}`));
  assert.ok(thrown > 0, "some beacons failed with an uncaught KV 429");
  assert.ok(rec.pv < 40, `v34 recorded ${rec.pv} of 40 page views`);
  assert.ok(Object.keys(rec.ids).length < 40, `v34 recorded ${Object.keys(rec.ids).length} of 40 unique visitors`);
  console.log(`  v34 under documented KV behaviour: recorded ${rec.pv}/40 page views, ${Object.keys(rec.ids).length}/40 uniques, ${thrown} beacons threw`);
});

test("ROOT CAUSE (v34): even at low traffic (1 view every 20 s) two Cloudflare locations overwrite each other's counts (60 s cached reads)", async () => {
  const kv = documentedKV();
  const day = etDate(Date.now());
  let thrown = 0;
  for (let i = 0; i < 30; i++) {
    try { await handleVisit(req("/api/visit", `198.51.100.${i}`, { p: "/" }), { ENTITLEMENTS_KV: kv.at(i % 2 ? "MIA" : "IAD"), VISITOR_HASH_SECRET: "s" }); } catch { thrown++; }
    kv.tick(20000);
  }
  const rec = JSON.parse(kv.central.get(`uv:${day}`));
  assert.equal(thrown, 0, "no rate-limit errors at this pace");
  assert.ok(rec.pv < 30, `v34 recorded ${rec.pv} of 30 page views`);
  console.log(`  v34 at 1 view/20 s across 2 locations: recorded ${rec.pv}/30 page views, ${Object.keys(rec.ids).length}/30 uniques`);
});

test("ROOT CAUSE (v34): 2 KV writes per page view exhaust the 1,000/day Free limit (~500 views) and then Plus entitlement writes fail too", async () => {
  const kv = documentedKV();
  const loc = kv.at("IAD");
  let ok = 0;
  for (let i = 0; i < 600; i++) {
    try { await handleVisit(req("/api/visit", `203.0.113.${i % 250}`, { p: "/p" + i }), { ENTITLEMENTS_KV: loc, VISITOR_HASH_SECRET: "s" }); ok++; } catch { /* dropped */ }
    kv.tick(61000); /* spaced out, so only the daily write limit matters here */
  }
  assert.equal(kv.stats().writes, 1000);
  assert.ok(ok <= 500, `${ok} of 600 page views stored before the limit`);
  await assert.rejects(loc.put("ent:buyer@example.com", "{}"), /daily write limit/, "a Stripe webhook's entitlement write would fail for the rest of the day");
});

function setup() {
  const db = makeD1(M("0001_accounts_v37.sql"), M("0002_alerts_sender_v38.sql"), M("0003_visitors_v38.sql"));
  const store = new Map(); let kvWrites = 0;
  const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { kvWrites++; store.set(k, v); }, async delete(k) { store.delete(k); } };
  const tasks = [];
  const ctx = { waitUntil: (p) => tasks.push(p) };
  const env = { ACCOUNTS_DB: db, ENTITLEMENTS_KV: kv, VISITOR_HASH_SECRET: "s" };
  return { db, env, store, ctx, kvWrites: () => kvWrites, settle: () => Promise.all(tasks.splice(0)), rows: (sql, ...a) => db.raw.prepare(sql).all(...a) };
}

test("v38 fix: 200 simultaneous page views + 30 clicks are all counted exactly in D1, with zero KV writes", async () => {
  const t = setup();
  const day = etDate(Date.now());
  const res = await Promise.all(Array.from({ length: 200 }, (_, i) => worker38.fetch(req("/api/visit", `198.51.100.${i % 50}`, { p: i % 2 ? "/pricing.html" : "/" }), t.env, t.ctx)));
  assert.ok(res.every((r) => r.status === 204));
  await Promise.all(Array.from({ length: 30 }, (_, i) => worker38.fetch(req("/api/click", `198.51.100.${i}`, { l: i % 3 ? "treehouse" : "loopcv" }), t.env, t.ctx)));
  await t.settle();
  assert.equal(t.kvWrites(), 0);
  assert.equal(t.rows("SELECT pv FROM uv_day_paths WHERE day = ? AND path = ''", day)[0].pv, 200);
  assert.equal(t.rows("SELECT COUNT(*) AS n FROM uv_day_ids WHERE day = ?", day)[0].n, 50);
  assert.equal(t.rows("SELECT SUM(n) AS n FROM uv_day_ids WHERE day = ?", day)[0].n, 200);
  assert.deepEqual(t.rows("SELECT path, pv FROM uv_day_paths WHERE day = ? AND path <> '' ORDER BY path", day).map((r) => [r.path, r.pv]), [["/", 100], ["/pricing", 100]]);
  assert.equal(t.rows("SELECT n FROM uv_clicks WHERE day = ? AND bucket = -1", day)[0].n, 30);
});

test("v38 fix: the unchanged admin sections read D1 through withD1Counters, merged with legacy KV records for history", async () => {
  const t = setup();
  const now = Date.now(), day = etDate(now), yesterday = etDate(now - 86400000);
  /* a legacy v34 KV record from before the switch (same shape v34 wrote) */
  t.store.set(`uv:${yesterday}`, JSON.stringify({ pv: 7, ids: { f1: { n: 4, ret: 0, k: "f", p: "/" }, f2: { n: 3, ret: 0, k: "f", p: "/" } }, paths: { "/": 7 }, retPaths: {}, clicks: { loopcv: 1 }, retClicks: {} }));
  t.store.set(`clk:${yesterday}`, JSON.stringify({ counts: { loopcv: 1 }, total: 1, b: { "60|loopcv": 1 } }));
  for (let i = 0; i < 12; i++) await worker38.fetch(req("/api/visit", `192.0.2.${i % 4}`, { p: "/" }), t.env, null);
  for (let i = 0; i < 5; i++) await worker38.fetch(req("/api/click", `192.0.2.${i % 4}`, { l: "treehouse" }), t.env, null);
  const env = withD1Counters(t.env, now);
  const v = await visitorsSection(env, now);
  assert.equal(v.today.uniques, 4); assert.equal(v.today.pageviews, 12);
  assert.equal(v.d7.uniques, 6, "4 today (D1) + 2 yesterday (legacy KV)");
  const c = await clicksSection(env, now);
  assert.equal(c.today, 5); assert.ok(c.byLink.some((x) => x.link === "treehouse" && x.count === 5));
  const r = await retargetingSection(env, now);
  assert.equal(r.status, "ok");
  assert.equal(t.kvWrites(), 0);
});

test("v38 fix: daily ceilings keep counter writes under D1 Free (100,000 rows/day) so sign-ins are never starved", async () => {
  const t = setup();
  const now = Date.now(), day = etDate(now);
  t.db.raw.prepare("INSERT INTO uv_day_paths (day, path, pv, ret_pv) VALUES (?, '', ?, 0)").run(day, PV_DAILY_CEILING);
  const r = await recordVisitD1(t.db, { id: "fabc", kind: "fingerprint", path: "/", nowMs: now });
  assert.equal(r.capped, true);
  assert.equal(t.rows("SELECT COUNT(*) AS n FROM uv_day_ids")[0].n, 0);
  t.db.raw.prepare("INSERT INTO uv_clicks (day, bucket, link, n, ret_n) VALUES (?, -1, '*', ?, 0)").run(day, CLICK_DAILY_CEILING);
  await worker38.fetch(req("/api/click", "192.0.2.1", { l: "treehouse" }), t.env, null);
  assert.equal(t.rows("SELECT COUNT(*) AS n FROM uv_clicks WHERE bucket >= 0")[0].n, 0);
  /* row-write budget per page view: 3 (+1 for a visitor's first view of the day) => 20,000 views <= 80,000 rows */
  assert.ok(PV_DAILY_CEILING * 4 <= 80000);
});

test("v38: bots, the admin's own browser, cross-site posts, the off switch and a missing D1 binding never write anything", async () => {
  const t = setup();
  const cases = [
    [req("/api/visit", "1.1.1.1", { p: "/" }, { "User-Agent": "curl/8.0" }), t.env],
    [req("/api/visit", "1.1.1.1", { p: "/" }, { Cookie: "sr_internal=1" }), t.env],
    [req("/api/visit", "1.1.1.1", { p: "/" }, { "Sec-Fetch-Site": "cross-site" }), t.env],
    [req("/api/visit", "1.1.1.1", { p: "/admin" }), t.env],
    [req("/api/visit", "1.1.1.1", { p: "/" }), { ...t.env, VISITS_COUNTER_OFF: "true" }],
    [req("/api/click", "1.1.1.1", { l: "not-a-partner" }), t.env],
    [req("/api/visit", "1.1.1.1", { p: "/" }), { ENTITLEMENTS_KV: t.env.ENTITLEMENTS_KV, VISITOR_HASH_SECRET: "s" }]
  ];
  for (const [r, env] of cases) assert.equal((await worker38.fetch(r, env, null)).status, 204);
  assert.equal(t.rows("SELECT COUNT(*) AS n FROM uv_day_ids")[0].n, 0);
  assert.equal(t.kvWrites(), 0);
});

test("v38: a D1 error never breaks the beacon (still 204), and a consented visitor still gets the sr_aid cookie", async () => {
  const t = setup();
  t.db.raw.exec("DROP TABLE uv_day_ids");
  const r = await worker38.fetch(req("/api/visit", "1.1.1.1", { p: "/", c: "a" }), t.env, t.ctx);
  assert.equal(r.status, 204);
  assert.match(r.headers.get("Set-Cookie") || "", /^sr_aid=a[0-9a-f]{32}; Path=\/; Max-Age=34560000; SameSite=Lax; HttpOnly; Secure; Domain=skillreceipt\.com$/);
  await t.settle();
});

test("tracker follow-up email is informational, has one-click unsubscribe, and the policy blocks it without one", () => {
  const msg = trackerFollowUpEmail({}, { title: "Apprentice Electrician", employer: "Acme", status: "Applied", date: "Dec 3, 2026", manageUrl: "https://skillreceipt.com/account.html#tracker", unsubUrl: "https://skillreceipt.com/api/email/unsubscribe?u=x&s=y&k=reminders" });
  assert.equal(msg.kind, "followup");
  assert.equal(assertInformational(msg, {}), true);
  assert.throws(() => assertInformational({ ...msg, headers: {} }, {}), /missing one-click unsubscribe headers/);
  assert.throws(() => assertInformational({ ...msg, text: msg.text + "\nhttps://www.udemy.com/course/x" }, {}), /affiliate|not allowed/);
});
