/* SkillReceipt v34 unique-visitor tracking and retargeting helpers.
   Bundled into _worker.js by make_zip_v34.py. Uses the existing ENTITLEMENTS_KV
   binding (no new KV/D1 required). Never stores raw IPs, user-agents, or emails.
   Daily uniqueness can be counted without cookies (HMAC of IP+UA+day+secret).
   Returning/warm-audience stats prefer a first-party anonymous cookie (sr_aid),
   set only when the visitor has consented to analytics; otherwise a 30-day
   period hash of IP+UA is used as a cookieless fallback (see section notes). */
import { isLikelyBot, verifyAccess, resolveRange, allRange, DEFAULT_START_MS } from "./admin.js";

export const VISITORS_API_VERSION = "v34";
const TZ = "America/New_York";
const DAY_MS = 86400000;
const AID_COOKIE = "sr_aid";
const AID_MAX_AGE = 34560000; // 400 days
const UV_DAILY_CAP = 20000;
const UV_TTL = 120 * 86400;
const PROFILE_TTL = 400 * 86400;
const PIXELS_KEY = "admin:pixels";
const PATH_MAX = 80;
const CAP_DAYS = 90;
const AID_RE = /^a[0-9a-f]{32}$/i;
const META_ID_RE = /^\d{5,20}$/;
const TIKTOK_ID_RE = /^C[A-Z0-9]{10,30}$/i;
const te = new TextEncoder();

function cookieValue(header, name) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
export function etDate(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function etParts(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
function dayList(fromMs, nowMs) {
  const out = [], last = etDate(nowMs);
  let t = fromMs;
  for (let i = 0; i < 800; i++) {
    const d = etDate(t);
    if (!out.length || out[out.length - 1] !== d) out.push(d);
    if (d === last) break;
    t += DAY_MS / 2;
  }
  return out;
}
function visitorWindow(range) {
  const nowMs = range.nowMs;
  if (range.mode === "all") return { fromMs: nowMs - CAP_DAYS * DAY_MS, clamped: false, allDays: CAP_DAYS };
  const cap = nowMs - CAP_DAYS * DAY_MS;
  return { fromMs: Math.max(range.startMs, cap), clamped: range.startMs < cap, capDays: CAP_DAYS };
}
function jsonRes(status, body, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...(extraHeaders || {}),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }
  });
}
function hashSecret(env) {
  return String(env.VISITOR_HASH_SECRET || env.ENTITLEMENT_SIGNING_SECRET || "sr-dev-visitor-salt");
}
function clientIp(request) {
  const cf = request.headers.get("CF-Connecting-IP");
  if (cf) return cf.trim();
  const xff = request.headers.get("X-Forwarded-For");
  if (xff) return xff.split(",")[0].trim();
  return "";
}
function uaNorm(ua) { return String(ua || "").slice(0, 180); }

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function dailyHash(env, nowMs, ip, ua) {
  return (await hmacHex(hashSecret(env), `d|${etDate(nowMs)}|${ip}|${uaNorm(ua)}`)).slice(0, 16);
}
export async function periodHash(env, ip, ua) {
  // Stable within the hashing secret. Used only as a cookieless fallback when
  // sr_aid is absent. Rotating the optional VISITOR_HASH_SECRET starts a new series.
  return "f" + (await hmacHex(hashSecret(env), `p|v1|${ip}|${uaNorm(ua)}`)).slice(0, 15);
}
export function newAid() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return "a" + [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function aidCookie(url, val) {
  const dom = /(^|\.)skillreceipt\.com$/i.test(url.hostname) ? "; Domain=skillreceipt.com" : "";
  const sec = url.protocol === "https:" ? "; Secure" : "";
  return `${AID_COOKIE}=${val}; Path=/; Max-Age=${AID_MAX_AGE}; SameSite=Lax; HttpOnly${sec}${dom}`;
}
export function sanitizePath(p) {
  try {
    if (p == null || p === "") return "/";
    let path = String(p);
    if (/^https?:/i.test(path)) path = new URL(path).pathname;
    path = path.split("?")[0].split("#")[0];
    if (!path.startsWith("/")) path = "/" + path;
    path = path.replace(/\/index\.html$/i, "/").replace(/\.html$/i, "");
    if (path.length > 1) path = path.replace(/\/+$/, "");
    if (/^\/admin(\/|$|\.html$)/i.test(path) || /^\/api(\/|$)/i.test(path)) return null;
    return path.slice(0, PATH_MAX) || "/";
  } catch { return "/"; }
}

export async function resolveVisitorId(request, env, nowMs, body) {
  const existing = cookieValue(request.headers.get("Cookie"), AID_COOKIE);
  if (AID_RE.test(existing)) return { id: existing.toLowerCase(), kind: "cookie", setCookie: null };
  const consent = !!(body && (body.c === "a" || body.c === true || body.analytics === true));
  const ip = clientIp(request);
  const ua = request.headers.get("User-Agent") || "";
  if (consent) {
    const id = newAid();
    return { id, kind: "cookie-new", setCookie: id };
  }
  return { id: await periodHash(env, ip, ua), kind: "fingerprint", setCookie: null };
}

async function readJson(kv, key, fallback) {
  try { const raw = await kv.get(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

export async function recordVisit(env, { id, kind, path, nowMs }) {
  if (!env.ENTITLEMENTS_KV) return { ok: false };
  const date = etDate(nowMs);
  const pKey = `uv:p:${id}`;
  const prof = await readJson(env.ENTITLEMENTS_KV, pKey, null);
  const firstDay = prof && prof.first ? etDate(prof.first) : null;
  const returning = !!(firstDay && firstDay !== date);
  const sameDay = !!(prof && etDate(prof.last || prof.first) === date);
  const days = (prof && prof.days ? prof.days : 0) + (sameDay ? 0 : 1);
  await env.ENTITLEMENTS_KV.put(pKey, JSON.stringify({
    first: prof && prof.first ? prof.first : nowMs,
    last: nowMs,
    days,
    visits: (prof && prof.visits ? prof.visits : 0) + 1,
    kind: kind === "cookie" || kind === "cookie-new" ? "c" : "f"
  }), { expirationTtl: PROFILE_TTL });

  const dKey = `uv:${date}`;
  const rec = await readJson(env.ENTITLEMENTS_KV, dKey, { pv: 0, ids: {}, paths: {}, retPaths: {}, clicks: {}, retClicks: {} });
  rec.ids = rec.ids || {}; rec.paths = rec.paths || {}; rec.retPaths = rec.retPaths || {};
  rec.clicks = rec.clicks || {}; rec.retClicks = rec.retClicks || {};
  rec.pv = (rec.pv || 0) + 1;
  const already = !!rec.ids[id];
  if (!already && Object.keys(rec.ids).length >= UV_DAILY_CAP) rec.capped = true;
  else rec.ids[id] = { n: (already ? rec.ids[id].n : 0) + 1, ret: returning ? 1 : 0, k: kind === "cookie" || kind === "cookie-new" ? "c" : "f", p: path || (already ? rec.ids[id].p : "/") };
  if (path) {
    rec.paths[path] = (rec.paths[path] || 0) + 1;
    if (returning) rec.retPaths[path] = (rec.retPaths[path] || 0) + 1;
  }
  await env.ENTITLEMENTS_KV.put(dKey, JSON.stringify(rec), { expirationTtl: UV_TTL });
  return { ok: true, returning, isNew: !returning, date, capped: !!rec.capped };
}

export async function recordClickAttribution(env, { id, nowMs, link }) {
  if (!env.ENTITLEMENTS_KV || !link) return;
  const date = etDate(nowMs);
  const prof = await readJson(env.ENTITLEMENTS_KV, `uv:p:${id}`, null);
  const firstDay = prof && prof.first ? etDate(prof.first) : null;
  const returning = !!(firstDay && firstDay !== date);
  const rec = await readJson(env.ENTITLEMENTS_KV, `uv:${date}`, { pv: 0, ids: {}, paths: {}, retPaths: {}, clicks: {}, retClicks: {} });
  rec.clicks = rec.clicks || {}; rec.retClicks = rec.retClicks || {};
  rec.clicks[link] = (rec.clicks[link] || 0) + 1;
  if (returning) rec.retClicks[link] = (rec.retClicks[link] || 0) + 1;
  await env.ENTITLEMENTS_KV.put(`uv:${date}`, JSON.stringify(rec), { expirationTtl: UV_TTL });
}

function noContent(extra) {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store", ...(extra || {}) } });
}

export async function handleVisit(request, env) {
  if (request.method !== "POST" || !env.ENTITLEMENTS_KV) return noContent();
  if (cookieValue(request.headers.get("Cookie"), "sr_internal") === "1") return noContent();
  if (isLikelyBot(request.headers.get("User-Agent"))) return noContent();
  const sfs = request.headers.get("Sec-Fetch-Site");
  if (sfs && sfs !== "same-origin") return noContent();
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > 512) return noContent();
  let body = {};
  try { body = JSON.parse((await request.text()).slice(0, 512) || "{}"); } catch { return noContent(); }
  const path = sanitizePath(body.p || body.path);
  if (path == null) return noContent();
  const nowMs = Date.now();
  const vis = await resolveVisitorId(request, env, nowMs, body);
  await recordVisit(env, { id: vis.id, kind: vis.kind, path, nowMs });
  const headers = vis.setCookie ? { "Set-Cookie": aidCookie(new URL(request.url), vis.setCookie) } : undefined;
  return noContent(headers);
}

export async function recordClickForVisitor(request, env) {
  try {
    if (request.method !== "POST" || !env.ENTITLEMENTS_KV) return;
    if (cookieValue(request.headers.get("Cookie"), "sr_internal") === "1") return;
    if (isLikelyBot(request.headers.get("User-Agent"))) return;
    const sfs = request.headers.get("Sec-Fetch-Site");
    if (sfs && sfs !== "same-origin") return;
    let body = {};
    try { body = JSON.parse((await request.text()).slice(0, 512) || "{}"); } catch { return; }
    const l = String(body.l || "").toLowerCase();
    if (!/^[a-z0-9_-]{2,32}$/.test(l)) return;
    const nowMs = Date.now();
    const vis = await resolveVisitorId(request, env, nowMs, body);
    await recordClickAttribution(env, { id: vis.id, nowMs, link: l });
  } catch (e) { console.error("uv_click_error", e && e.message); }
}

function emptyDay() { return { pv: 0, ids: {}, paths: {}, retPaths: {}, clicks: {}, retClicks: {}, capped: false }; }
function idMeta(rec) {
  const ids = rec && rec.ids ? rec.ids : {};
  let nu = 0, ret = 0, cookie = 0, fp = 0;
  for (const v of Object.values(ids)) {
    if (v && v.ret) ret++; else nu++;
    if (v && v.k === "c") cookie++; else fp++;
  }
  return { uniques: Object.keys(ids).length, new: nu, returning: ret, cookie, fingerprint: fp, ids };
}

export async function visitorsSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs, DEFAULT_START_MS);
  if (!env.ENTITLEMENTS_KV) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  const w = visitorWindow(range);
  const today = etDate(nowMs);
  const days = [];
  const idSets = { today: new Set(), d7: new Set(), d30: new Set(), range: new Set() };
  const retToday = new Set(), newToday = new Set();
  const allIds = new Map(); // id -> { days: Set, retAny, cookie }
  let pageviews = 0, todayPv = 0, capped = false;
  const last7 = new Set(dayList(nowMs - 6 * DAY_MS, nowMs));
  const last30 = new Set(dayList(nowMs - 29 * DAY_MS, nowMs));
  // Trailing 7/30-day uniques are always last N Eastern Time days, even if "since start" is shorter.
  const scanFrom = Math.min(w.fromMs, nowMs - 29 * DAY_MS);
  const rangeDays = new Set(dayList(w.fromMs, nowMs));
  for (const d of dayList(scanFrom, nowMs)) {
    const rec = await readJson(env.ENTITLEMENTS_KV, `uv:${d}`, emptyDay()) || emptyDay();
    if (rec.capped) capped = true;
    const m = idMeta(rec);
    if (rangeDays.has(d)) {
      days.push({ date: d, pageviews: rec.pv || 0, uniques: m.uniques, new: m.new, returning: m.returning });
      pageviews += rec.pv || 0;
    }
    if (d === today) {
      todayPv = rec.pv || 0;
      for (const [id, v] of Object.entries(m.ids)) {
        idSets.today.add(id);
        if (v && v.ret) retToday.add(id); else newToday.add(id);
      }
    }
    for (const [id, v] of Object.entries(m.ids)) {
      if (last7.has(d)) idSets.d7.add(id);
      if (last30.has(d)) idSets.d30.add(id);
      if (rangeDays.has(d)) {
        idSets.range.add(id);
        const prev = allIds.get(id) || { days: new Set(), retAny: false, cookie: false };
        prev.days.add(d);
        if (v && v.ret) prev.retAny = true;
        if (v && v.k === "c") prev.cookie = true;
        allIds.set(id, prev);
      }
    }
  }
  // New in range: first seen in this window (single day and never marked returning).
  let newInRange = 0, retInRange = 0;
  for (const [id, info] of allIds) {
    if (!idSets.range.has(id)) continue;
    if (info.retAny || info.days.size > 1) retInRange++; else newInRange++;
  }
  const sample = env.ADMIN_SAMPLE_LABEL === "1" || env.ADMIN_SAMPLE_LABEL === "true";
  return {
    status: "ok",
    sample,
    today: { uniques: idSets.today.size, pageviews: todayPv, new: newToday.size, returning: retToday.size },
    d7: { uniques: idSets.d7.size },
    d30: { uniques: idSets.d30.size },
    range: { uniques: idSets.range.size, pageviews, new: newInRange, returning: retInRange },
    days,
    window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode, capDays: CAP_DAYS },
    capped,
    note: (sample ? "Sample / local data — not live SkillReceipt traffic. " : "") +
      "First-party unique visitors (Eastern Time days). Unique today is exact. Last 7 / 30 days are distinct IDs across those days (not a sum of daily uniques). " +
      "IDs are an anonymous first-party cookie (sr_aid) when the visitor consents to analytics, otherwise a hashed network+browser fingerprint. Raw IPs are not stored. " +
      "The Cloudflare “Visits” figure above is a session count from Web Analytics and is not the same metric." +
      (capped ? " A daily unique cap was reached on at least one day." : "")
  };
}

function topMap(maps, n = 8) {
  const acc = {};
  for (const m of maps) {
    for (const [k, v] of Object.entries(m || {})) acc[k] = (acc[k] || 0) + (Number(v) || 0);
  }
  return Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, n).map(([key, count]) => ({ key, count }));
}

export function defaultPixels() {
  return { meta: { enabled: false, pixelId: "" }, tiktok: { enabled: false, pixelId: "" }, updatedAt: null };
}
export function sanitizePixelId(kind, raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (kind === "meta") return META_ID_RE.test(s) ? s : null;
  if (kind === "tiktok") return TIKTOK_ID_RE.test(s) ? s.toUpperCase() : null;
  return null;
}
export async function readPixels(env) {
  const j = env.ENTITLEMENTS_KV ? await readJson(env.ENTITLEMENTS_KV, PIXELS_KEY, null) : null;
  const d = defaultPixels();
  if (!j) return d;
  d.meta.pixelId = typeof j.meta?.pixelId === "string" && META_ID_RE.test(j.meta.pixelId) ? j.meta.pixelId : "";
  d.tiktok.pixelId = typeof j.tiktok?.pixelId === "string" && TIKTOK_ID_RE.test(j.tiktok.pixelId) ? j.tiktok.pixelId : "";
  d.meta.enabled = !!(j.meta && j.meta.enabled && d.meta.pixelId);
  d.tiktok.enabled = !!(j.tiktok && j.tiktok.enabled && d.tiktok.pixelId);
  d.updatedAt = j.updatedAt || null;
  return d;
}
function publicPixels(p) {
  return {
    ok: true,
    meta: p.meta.enabled && p.meta.pixelId ? p.meta.pixelId : null,
    tiktok: p.tiktok.enabled && p.tiktok.pixelId ? p.tiktok.pixelId : null
  };
}
function adminPixelsView(p) {
  return {
    meta: { enabled: !!p.meta.enabled, configured: !!p.meta.pixelId, pixelId: p.meta.pixelId || "" },
    tiktok: { enabled: !!p.tiktok.enabled, configured: !!p.tiktok.pixelId, pixelId: p.tiktok.pixelId || "" },
    updatedAt: p.updatedAt,
    liveOnSite: !!(p.meta.enabled || p.tiktok.enabled),
    note: "Pixels stay off until an ID is saved, the toggle is on, and the visitor has accepted marketing cookies. Global Privacy Control opts them out. No pixel scripts ship with empty IDs."
  };
}

export async function retargetingSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs, DEFAULT_START_MS);
  if (!env.ENTITLEMENTS_KV) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  const w = visitorWindow(range);
  const today = etDate(nowMs);
  const last30days = new Set(dayList(nowMs - 29 * DAY_MS, nowMs));
  const id30 = new Map();
  const retPaths = [], retClicks = [], allClicks = [];
  let todayNew = 0, todayRet = 0, rangeNew = 0, rangeRet = 0, cookieIds = 0, fpIds = 0;
  const rangeIds = new Map();
  for (const d of dayList(Math.min(w.fromMs, nowMs - 29 * DAY_MS), nowMs)) {
    const rec = await readJson(env.ENTITLEMENTS_KV, `uv:${d}`, emptyDay()) || emptyDay();
    const inRange = d >= etDate(w.fromMs);
    if (inRange) { retPaths.push(rec.retPaths || {}); retClicks.push(rec.retClicks || {}); allClicks.push(rec.clicks || {}); }
    for (const [id, v] of Object.entries(rec.ids || {})) {
      if (last30days.has(d)) {
        const prev = id30.get(id) || { days: 0, ret: false, cookie: false };
        prev.days += 1;
        if (v && v.ret) prev.ret = true;
        if (v && v.k === "c") prev.cookie = true;
        id30.set(id, prev);
      }
      if (inRange) {
        const prev = rangeIds.get(id) || { days: 0, ret: false, cookie: false };
        prev.days += 1;
        if (v && v.ret) prev.ret = true;
        if (v && v.k === "c") prev.cookie = true;
        rangeIds.set(id, prev);
      }
      if (d === today) { if (v && v.ret) todayRet++; else todayNew++; }
    }
  }
  for (const info of rangeIds.values()) {
    if (info.ret || info.days > 1) rangeRet++; else rangeNew++;
    if (info.cookie) cookieIds++; else fpIds++;
  }
  let warm = 0, warmCookie = 0;
  for (const info of id30.values()) {
    if (info.days >= 2 || info.ret) { warm++; if (info.cookie) warmCookie++; }
  }
  const pixels = adminPixelsView(await readPixels(env));
  const sample = env.ADMIN_SAMPLE_LABEL === "1" || env.ADMIN_SAMPLE_LABEL === "true";
  const totalToday = todayNew + todayRet;
  const totalRange = rangeNew + rangeRet;
  return {
    status: "ok",
    sample,
    newVsReturning: {
      today: { new: todayNew, returning: todayRet, returningShare: totalToday ? todayRet / totalToday : null },
      range: { new: rangeNew, returning: rangeRet, returningShare: totalRange ? rangeRet / totalRange : null }
    },
    warmAudience: {
      size: warm,
      windowDays: 30,
      withConsentCookie: warmCookie,
      cookielessEstimate: Math.max(0, warm - warmCookie),
      definition: "Distinct visitors seen on more than one day in the last 30 Eastern Time days, or who returned after a previous day."
    },
    topReturnPages: topMap(retPaths, 8),
    topReturnClicks: topMap(retClicks, 8),
    identityMix: { cookie: cookieIds, fingerprint: fpIds },
    pixels,
    window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode, capDays: CAP_DAYS },
    note: (sample ? "Sample / local data — not live SkillReceipt traffic. " : "") +
      "Returning vs new uses the anonymous first-party cookie when present, otherwise a hashed network+browser fingerprint. " +
      "Shared networks can merge people; changing IPs or browsers can split them. Warm audience is a first-party estimate for a remarketing list size, not a third-party audience. " +
      "Meta and TikTok pixels are off by default and do not load until an ID is saved, enabled here, and the visitor consents to marketing (GPC is treated as opt-out). Update the privacy and cookie policies before enabling any pixel."
  };
}

export async function handlePixelPublic(request, env) {
  if (request.method !== "GET") return jsonRes(405, { error: "Method not allowed" });
  const p = await readPixels(env);
  return new Response(JSON.stringify(publicPixels(p)), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, max-age=60",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }
  });
}

export async function handlePixelAdmin(request, env, auth) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!origin || origin !== url.origin) return jsonRes(403, { error: "Cross-site request refused" });
  if (!/application\/json/i.test(request.headers.get("Content-Type") || "")) return jsonRes(415, { error: "Send JSON" });
  let body = {};
  try { body = JSON.parse((await request.text()).slice(0, 2048) || "{}"); } catch { return jsonRes(400, { error: "Bad JSON" }); }
  if (!env.ENTITLEMENTS_KV) return jsonRes(503, { error: "ENTITLEMENTS_KV binding missing" });
  const cur = await readPixels(env);
  const metaId = body.meta && "pixelId" in body.meta ? sanitizePixelId("meta", body.meta.pixelId) : cur.meta.pixelId;
  const ttId = body.tiktok && "pixelId" in body.tiktok ? sanitizePixelId("tiktok", body.tiktok.pixelId) : cur.tiktok.pixelId;
  if (metaId == null) return jsonRes(400, { error: "That does not look like a Meta Pixel ID (digits only)." });
  if (ttId == null) return jsonRes(400, { error: "That does not look like a TikTok Pixel ID (starts with C, letters and numbers)." });
  const metaEnabled = !!(body.meta && body.meta.enabled && metaId);
  const ttEnabled = !!(body.tiktok && body.tiktok.enabled && ttId);
  if (body.meta && body.meta.enabled && !metaId) return jsonRes(400, { error: "Add a Meta Pixel ID before turning it on." });
  if (body.tiktok && body.tiktok.enabled && !ttId) return jsonRes(400, { error: "Add a TikTok Pixel ID before turning it on." });
  const saved = { meta: { enabled: metaEnabled, pixelId: metaId }, tiktok: { enabled: ttEnabled, pixelId: ttId }, updatedAt: Date.now(), by: auth && auth.email ? "admin" : null };
  await env.ENTITLEMENTS_KV.put(PIXELS_KEY, JSON.stringify(saved));
  return jsonRes(200, { ok: true, pixels: adminPixelsView(saved) });
}

export async function enhanceAdmin(request, env, deps) {
  const { handleAdminRequest, verifyAccess, resolveRange } = deps;
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/admin\/?/, "").replace(/\/$/, "") || "summary";
  if (request.method === "POST" && route === "pixels") {
    const auth = await verifyAccess(request, env);
    if (!auth.ok) return jsonRes(auth.status, { error: auth.error });
    return handlePixelAdmin(request, env, auth);
  }
  if (route === "visitors" || route === "retargeting") {
    if (request.method !== "GET") return jsonRes(405, { error: "Method not allowed" });
    const auth = await verifyAccess(request, env);
    if (!auth.ok) return jsonRes(auth.status, { error: auth.error });
    const nowMs = Date.now();
    const range = await resolveRange(env, url, nowMs);
    const section = route === "visitors" ? await visitorsSection(env, nowMs, range) : await retargetingSection(env, nowMs, range);
    return jsonRes(200, { ok: true, version: VISITORS_API_VERSION, generatedAt: new Date(nowMs).toISOString(), range: { mode: range.mode, startMs: range.startMs, source: range.source, setAt: range.setAt || null }, [route]: section });
  }
  const res = await handleAdminRequest(request, env);
  if (route === "summary" && res.status === 200) {
    try {
      const nowMs = Date.now();
      const range = await resolveRange(env, url, nowMs);
      const body = await res.json();
      body.visitorsVersion = VISITORS_API_VERSION;
      body.visitors = await visitorsSection(env, nowMs, range);
      body.retargeting = await retargetingSection(env, nowMs, range);
      const headers = new Headers(res.headers);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify(body), { status: 200, headers });
    } catch (e) {
      return res;
    }
  }
  return res;
}
