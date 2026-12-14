/* SkillReceipt v38 (MAR-55): visitor + affiliate-click counters on D1 instead of Workers KV.

   Root cause of the v34 counter loss (see migrations/0003_visitors_v38.sql and test/v38-mar55.test.mjs):
   every page view did GET uv:<date> -> modify -> PUT uv:<date> on ONE KV key per day (clicks: clk:<date>), plus a
   PUT of uv:p:<id>. Workers KV is eventually consistent (reads can be cached up to 60 s) and allows 1 write per
   second to the same key, so near-simultaneous page views overwrote each other (lost updates) or failed with
   a 429; the exception was not caught, so that page view was dropped. Each page view also cost 2 KV writes (each
   click 2 more) against the Workers Free limit of 1,000 KV writes/day, which is shared with Plus entitlements in
   ENTITLEMENTS_KV, so after roughly 500 page views in a UTC day every KV write failed until the reset.

   v38: the counters use atomic SQL upserts in the D1 database the site already binds for accounts (ACCOUNTS_DB,
   or an optional VISITS_DB). No KV writes at all. Per page view: 2 reads (by primary key) and 3 row writes, plus
   1 for a visitor's first view of the day. A hard ceiling (20,000 counted page views and 800 clicks per Eastern
   day) keeps the counters below D1 Free's 100,000 rows written/day so they can never starve sign-ins.
   Writes run in ctx.waitUntil and errors are caught, so the beacon always answers 204 quickly.

   Admin reads: withD1Counters(env) wraps ENTITLEMENTS_KV for the admin API only, so the unchanged v25 admin.js
   and v34 visitors code see "uv:<date>" / "clk:<date>" records built from D1 (merged with any legacy KV record
   for the same day, so history from before v38 still shows until its KV TTL expires). */
import { isLikelyBot, CLICK_KEYS } from "./admin.js";
import { etDate, sanitizePath, resolveVisitorId } from "./visitors-v34.js";

export const VISITORS_D1_VERSION = "v38";
export const PV_DAILY_CEILING = 20000;
export const CLICK_DAILY_CEILING = 800;   /* same as the v24 click cap */
const DAY_MS = 86400000;
const KEEP_DAYS = 120, PROFILE_KEEP_DAYS = 400, READ_DAYS = 100;
const TOTAL = "";                          /* uv_day_paths row with path "" = the day's counted page views */
const TOTAL_BUCKET = -1, TOTAL_LINK = "*"; /* uv_clicks row = the day's counted clicks */

export function countersDb(env) { return (env && (env.VISITS_DB || env.ACCOUNTS_DB)) || null; }

function cookieValue(header, name) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
function aidCookie(url, val) { /* same cookie as v34 (only set when the visitor turned Analytics on) */
  const dom = /(^|\.)skillreceipt\.com$/i.test(url.hostname) ? "; Domain=skillreceipt.com" : "";
  const sec = url.protocol === "https:" ? "; Secure" : "";
  return `sr_aid=${val}; Path=/; Max-Age=34560000; SameSite=Lax; HttpOnly${sec}${dom}`;
}
function etBucket(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return (+p.hour % 24) * 6 + Math.floor(+p.minute / 10);
}
const noContent = (extra) => new Response(null, { status: 204, headers: { "Cache-Control": "no-store", ...(extra || {}) } });
function later(ctx, p) {
  const task = p.catch((e) => console.error("uv_d1_error", e && e.message));
  if (ctx && typeof ctx.waitUntil === "function") { ctx.waitUntil(task); return null; }
  return task;
}

/* ---------- writes ---------- */
export async function recordVisitD1(db, { id, kind, path, nowMs }, opts = {}) {
  const day = etDate(nowMs);
  const k = kind === "cookie" || kind === "cookie-new" ? "c" : "f";
  const [profR, totR] = await db.batch([
    db.prepare("SELECT first_ms, last_day FROM uv_profile WHERE id = ?1").bind(id),
    db.prepare("SELECT pv FROM uv_day_paths WHERE day = ?1 AND path = ?2").bind(day, TOTAL)
  ]);
  const prof = (profR.results || [])[0] || null;
  const total = Number(((totR.results || [])[0] || {}).pv) || 0;
  if (total >= PV_DAILY_CEILING) return { ok: false, capped: true, day };
  const returning = !!(prof && etDate(prof.first_ms) !== day);
  const s = [];
  if (!prof) s.push(db.prepare("INSERT INTO uv_profile (id, first_ms, last_day, days, kind) VALUES (?1, ?2, ?3, 1, ?4) ON CONFLICT(id) DO NOTHING").bind(id, nowMs, day, k));
  else if (prof.last_day !== day) s.push(db.prepare("UPDATE uv_profile SET last_day = ?2, days = days + 1, kind = ?3 WHERE id = ?1").bind(id, day, k));
  s.push(db.prepare(`INSERT INTO uv_day_ids (day, id, n, ret, k, p) VALUES (?1, ?2, 1, ?3, ?4, ?5)
      ON CONFLICT(day, id) DO UPDATE SET n = n + 1, k = excluded.k, p = excluded.p`).bind(day, id, returning ? 1 : 0, k, path || "/"));
  s.push(db.prepare(`INSERT INTO uv_day_paths (day, path, pv, ret_pv) VALUES (?1, ?2, 1, ?3)
      ON CONFLICT(day, path) DO UPDATE SET pv = pv + 1, ret_pv = ret_pv + excluded.ret_pv`).bind(day, path || "/", returning ? 1 : 0));
  s.push(db.prepare(`INSERT INTO uv_day_paths (day, path, pv, ret_pv) VALUES (?1, ?2, 1, 0)
      ON CONFLICT(day, path) DO UPDATE SET pv = pv + 1`).bind(day, TOTAL));
  if ((opts.random || Math.random)() < 0.001) s.push(...housekeeping(db, nowMs));
  await db.batch(s);
  return { ok: true, returning, isNew: !returning, day };
}
export function housekeeping(db, nowMs) {
  const cut = etDate(nowMs - KEEP_DAYS * DAY_MS), pcut = etDate(nowMs - PROFILE_KEEP_DAYS * DAY_MS);
  return [
    db.prepare("DELETE FROM uv_day_ids WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_day_paths WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_clicks WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_profile WHERE last_day < ?1").bind(pcut)
  ];
}
export async function recordClickD1(db, { id, nowMs, link }) {
  const day = etDate(nowMs);
  const [profR, totR] = await db.batch([
    db.prepare("SELECT first_ms FROM uv_profile WHERE id = ?1").bind(id),
    db.prepare("SELECT n FROM uv_clicks WHERE day = ?1 AND bucket = ?2 AND link = ?3").bind(day, TOTAL_BUCKET, TOTAL_LINK)
  ]);
  const prof = (profR.results || [])[0] || null;
  if ((Number(((totR.results || [])[0] || {}).n) || 0) >= CLICK_DAILY_CEILING) return { ok: false, capped: true };
  const ret = prof && etDate(prof.first_ms) !== day ? 1 : 0;
  const up = `INSERT INTO uv_clicks (day, bucket, link, n, ret_n) VALUES (?1, ?2, ?3, 1, ?4)
      ON CONFLICT(day, bucket, link) DO UPDATE SET n = n + 1, ret_n = ret_n + excluded.ret_n`;
  await db.batch([db.prepare(up).bind(day, etBucket(nowMs), link, ret), db.prepare(up).bind(day, TOTAL_BUCKET, TOTAL_LINK, 0)]);
  return { ok: true, returning: !!ret };
}

/* ---------- routes ---------- */
function gate(request) {
  if (request.method !== "POST") return false;
  if (cookieValue(request.headers.get("Cookie"), "sr_internal") === "1") return false; /* admin's own browser */
  if (isLikelyBot(request.headers.get("User-Agent"))) return false;
  const sfs = request.headers.get("Sec-Fetch-Site");
  if (sfs && sfs !== "same-origin") return false;
  if (Number(request.headers.get("Content-Length") || 0) > 512) return false;
  return true;
}
async function body512(request) { try { return JSON.parse((await request.text()).slice(0, 512) || "{}"); } catch { return null; } }

export async function handleVisitD1(request, env, ctx, opts = {}) {
  const db = countersDb(env);
  if (!db || !gate(request)) return noContent();
  const body = await body512(request);
  if (!body) return noContent();
  const path = sanitizePath(body.p || body.path);
  if (path == null) return noContent();
  const nowMs = opts.nowMs || Date.now();
  const vis = await resolveVisitorId(request, env, nowMs, body);
  const wait = later(ctx, recordVisitD1(db, { id: vis.id, kind: vis.kind, path, nowMs }, opts));
  if (wait) await wait;
  return noContent(vis.setCookie ? { "Set-Cookie": aidCookie(new URL(request.url), vis.setCookie) } : undefined);
}
export async function handleClickD1(request, env, ctx, opts = {}) {
  const db = countersDb(env);
  if (!db || !gate(request)) return noContent();
  const body = await body512(request);
  if (!body) return noContent();
  const l = String(body.l || "").toLowerCase();
  if (!/^[a-z0-9_-]{2,32}$/.test(l) || !CLICK_KEYS.includes(l)) return noContent();
  const nowMs = opts.nowMs || Date.now();
  const vis = await resolveVisitorId(request, env, nowMs, body);
  const wait = later(ctx, recordClickD1(db, { id: vis.id, nowMs, link: l }));
  if (wait) await wait;
  return noContent();
}

/* ---------- admin reads: KV-shaped day records built from D1 ---------- */
function mergeUv(a, b) {
  if (!a) return b; if (!b) return a;
  const out = { pv: (a.pv || 0) + (b.pv || 0), ids: { ...(a.ids || {}) }, paths: { ...(a.paths || {}) }, retPaths: { ...(a.retPaths || {}) }, clicks: { ...(a.clicks || {}) }, retClicks: { ...(a.retClicks || {}) }, capped: !!(a.capped || b.capped) };
  for (const [id, v] of Object.entries(b.ids || {})) { const p = out.ids[id]; out.ids[id] = p ? { ...v, n: (p.n || 0) + (v.n || 0), ret: p.ret || v.ret ? 1 : 0 } : v; }
  for (const f of ["paths", "retPaths", "clicks", "retClicks"]) for (const [k, n] of Object.entries(b[f] || {})) out[f][k] = (out[f][k] || 0) + n;
  return out;
}
function mergeClk(a, b) {
  if (!a) return b; if (!b) return a;
  const out = { counts: { ...(a.counts || {}) }, total: (a.total || 0) + (b.total || 0), b: { ...(a.b || {}) } };
  for (const [k, n] of Object.entries(b.counts || {})) out.counts[k] = (out.counts[k] || 0) + n;
  for (const [k, n] of Object.entries(b.b || {})) out.b[k] = (out.b[k] || 0) + n;
  return out;
}
export function withD1Counters(env, nowMs = Date.now()) {
  const db = countersDb(env), kv = env && env.ENTITLEMENTS_KV;
  if (!db || !kv) return env;
  let uvDays = null, clkDays = null;
  const from = etDate(nowMs - READ_DAYS * DAY_MS);
  async function loadUv() {
    if (uvDays) return uvDays;
    const [ids, paths, clicks] = await db.batch([
      db.prepare("SELECT day, id, n, ret, k, p FROM uv_day_ids WHERE day >= ?1").bind(from),
      db.prepare("SELECT day, path, pv, ret_pv FROM uv_day_paths WHERE day >= ?1").bind(from),
      db.prepare("SELECT day, link, SUM(n) AS n, SUM(ret_n) AS r FROM uv_clicks WHERE day >= ?1 AND bucket >= 0 GROUP BY day, link").bind(from)
    ]);
    const m = new Map();
    const day = (d) => { if (!m.has(d)) m.set(d, { pv: 0, ids: {}, paths: {}, retPaths: {}, clicks: {}, retClicks: {}, capped: false }); return m.get(d); };
    for (const r of ids.results || []) day(r.day).ids[r.id] = { n: r.n, ret: r.ret ? 1 : 0, k: r.k, p: r.p };
    for (const r of paths.results || []) {
      const d = day(r.day);
      if (r.path === TOTAL) { d.pv = r.pv; d.capped = r.pv >= PV_DAILY_CEILING; continue; }
      d.paths[r.path] = r.pv; if (r.ret_pv) d.retPaths[r.path] = r.ret_pv;
    }
    for (const r of clicks.results || []) { const d = day(r.day); d.clicks[r.link] = r.n; if (r.r) d.retClicks[r.link] = r.r; }
    return (uvDays = m);
  }
  async function loadClk() {
    if (clkDays) return clkDays;
    const [rows] = await db.batch([db.prepare("SELECT day, bucket, link, n FROM uv_clicks WHERE day >= ?1 AND bucket >= 0").bind(from)]);
    const m = new Map();
    for (const r of rows.results || []) {
      if (!m.has(r.day)) m.set(r.day, { counts: {}, total: 0, b: {} });
      const d = m.get(r.day);
      d.counts[r.link] = (d.counts[r.link] || 0) + r.n; d.total += r.n; d.b[`${r.bucket}|${r.link}`] = r.n;
    }
    return (clkDays = m);
  }
  const legacy = async (key) => { try { const raw = await kv.get(key); return raw ? JSON.parse(raw) : null; } catch { return null; } };
  const wrapped = {
    async get(key, opts) {
      const mu = /^uv:(\d{4}-\d{2}-\d{2})$/.exec(key), mc = /^clk:(\d{4}-\d{2}-\d{2})$/.exec(key);
      try {
        if (mu) { const r = mergeUv(await legacy(key), (await loadUv()).get(mu[1]) || null); return r ? JSON.stringify(r) : null; }
        if (mc) { const r = mergeClk(await legacy(key), (await loadClk()).get(mc[1]) || null); return r ? JSON.stringify(r) : null; }
      } catch (e) { console.error("uv_d1_read_error", e && e.message); /* table missing: fall back to KV only */ }
      return kv.get(key, opts);
    },
    put: (...a) => kv.put(...a),
    delete: (...a) => kv.delete(...a),
    list: (...a) => kv.list(...a),
    getWithMetadata: (...a) => kv.getWithMetadata(...a)
  };
  return { ...env, ENTITLEMENTS_KV: wrapped };
}
