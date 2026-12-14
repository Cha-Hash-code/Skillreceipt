/* SkillReceipt v25 live admin API (v24 + "count from" start date, internal-browser and bot exclusion).
   Bundled into _worker.js by make_zip_v25.py (wrapped in its own scope).
   Every /api/admin/* request must carry a valid Cloudflare Access JWT (Cf-Access-Jwt-Assertion header or
   CF_Authorization cookie) whose iss is the team domain, whose aud matches ACCESS_AUD and whose email is in
   ADMIN_EMAILS. Otherwise 401 (403 for a valid token with a non-admin email). The API never returns secret
   values, full emails or card data. Each widget returns status "ok", "needs_setup" (with `missing`),
   "needs_permission" or "error" instead of invented numbers.
   Env used (names only):
     ACCESS_TEAM_DOMAIN, ACCESS_AUD (comma list allowed), ADMIN_EMAILS (default admin@example.invalid)
     STRIPE_SECRET_KEY (restricted, read-only use here), ENTITLEMENTS_KV
     CF_API_TOKEN (Account Analytics: Read), CF_ACCOUNT_ID, CF_WA_SITE_TAG  -> Cloudflare Web Analytics
     GSC_SERVICE_ACCOUNT_JSON, GSC_SITE_URL (default sc-domain:skillreceipt.com) -> Search Console
     ANALYTICS_START (optional, e.g. 2026-11-26 or 2026-11-26T09:30, Eastern Time) -> default start date */

export const ADMIN_API_VERSION = "v25";
const TZ = "America/New_York";
const DAY_MS = 86400000;
const TTL = { stripe: 45, entitlements: 300, traffic: 60, search: 900, clicks: 120, health: 30, events: 15 };
const EVENTS_KEY = "admin:events";
const GSC_LAST_KEY = "admin:gsc:last";
const CLICK_DAILY_CAP = 800;
const MAX_EVENTS = 100;
const MAX_FAILS_PER_DAY = 200;
export const CLICK_KEYS = ["treehouse", "loopcv", "jobcopilot", "nclexdeck", "amazon", "coursera", "edx", "udemy", "simplilearn",
  "kaplan", "aceable", "springboard", "pluralsight", "udacity", "uworld", "other"];

const te = new TextEncoder();
const td = new TextDecoder();

/* ---------- small helpers ---------- */
function b64urlToBytes(s) {
  s = String(s).replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function maskEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  const at = e.indexOf("@");
  if (at < 1) return e ? "***" : null;
  const user = e.slice(0, at), dom = e.slice(at + 1);
  const dot = dom.lastIndexOf(".");
  const host = dot > 0 ? dom.slice(0, dot) : dom, tld = dot > 0 ? dom.slice(dot) : "";
  return `${user.slice(0, Math.min(2, user.length))}***@${host.slice(0, 1)}***${tld}`;
}
function maskId(id) {
  const s = String(id || "");
  return s.length > 8 ? `${s.slice(0, s.indexOf("_") + 1)}…${s.slice(-4)}` : s || null;
}
function scrub(msg) {
  return String(msg || "").replace(/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9*]+/g, "[key]").replace(/whsec_[A-Za-z0-9]+/g, "[secret]").slice(0, 200);
}
export function etDate(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function etMidnightMs(nowMs) {
  // ms of 00:00 America/New_York on the current ET day
  const d = etDate(nowMs);
  for (const off of [4, 5]) {
    const cand = Date.parse(`${d}T${String(off).padStart(2, "0")}:00:00Z`);
    if (etDate(cand) === d && etDate(cand - 1) !== d) return cand;
  }
  return nowMs - (nowMs % DAY_MS);
}
function adminJson(status, body, extraHeaders) {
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
function cookieValue(header, name) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

/* ---------- Cloudflare Access JWT verification ---------- */
const jwksCache = { team: "", at: 0, keys: [] };
export function _resetAccessCache() { jwksCache.team = ""; jwksCache.at = 0; jwksCache.keys = []; memCache.clear(); }
function normTeam(d) {
  d = String(d || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!d) return "";
  return d.includes(".") ? d : `${d}.cloudflareaccess.com`;
}
async function accessKeys(team, force) {
  if (!force && jwksCache.team === team && Date.now() - jwksCache.at < 600000 && jwksCache.keys.length) return jwksCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const j = await res.json();
  jwksCache.team = team; jwksCache.at = Date.now(); jwksCache.keys = Array.isArray(j.keys) ? j.keys : [];
  return jwksCache.keys;
}
export async function verifyAccess(request, env, nowSec = Math.floor(Date.now() / 1000)) {
  const team = normTeam(env.ACCESS_TEAM_DOMAIN);
  const auds = String(env.ACCESS_AUD || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!team || !auds.length) return { ok: false, status: 401, error: "Admin access is not configured (ACCESS_TEAM_DOMAIN / ACCESS_AUD missing)" };
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || cookieValue(request.headers.get("Cookie"), "CF_Authorization");
  if (!token) return { ok: false, status: 401, error: "Sign in through Cloudflare Access" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, status: 401, error: "Invalid access token" };
  let header, payload;
  try {
    header = JSON.parse(td.decode(b64urlToBytes(parts[0])));
    payload = JSON.parse(td.decode(b64urlToBytes(parts[1])));
  } catch { return { ok: false, status: 401, error: "Invalid access token" }; }
  if (header.alg !== "RS256" || !header.kid) return { ok: false, status: 401, error: "Invalid access token" };
  let keys;
  try {
    keys = await accessKeys(team, false);
    if (!keys.some((k) => k.kid === header.kid)) keys = await accessKeys(team, true);
  } catch { return { ok: false, status: 401, error: "Could not load Access signing keys" }; }
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return { ok: false, status: 401, error: "Invalid access token" };
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), te.encode(`${parts[0]}.${parts[1]}`));
  } catch { valid = false; }
  if (!valid) return { ok: false, status: 401, error: "Invalid access token" };
  if (payload.iss !== `https://${team}`) return { ok: false, status: 401, error: "Invalid access token issuer" };
  const tokAud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!tokAud.some((a) => auds.includes(a))) return { ok: false, status: 401, error: "Invalid access token audience" };
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return { ok: false, status: 401, error: "Access token expired" };
  if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) return { ok: false, status: 401, error: "Access token not yet valid" };
  const allowed = String(env.ADMIN_EMAILS || "admin@example.invalid").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const email = String(payload.email || "").toLowerCase();
  if (!email || !allowed.includes(email)) return { ok: false, status: 403, error: "This account is not an admin" };
  return { ok: true, email };
}

/* ---------- cache (isolate memory + Cache API) ---------- */
const memCache = new Map();
async function cached(origin, name, ttlSec, fn) {
  const now = Date.now();
  const m = memCache.get(name);
  if (m && now - m.at < ttlSec * 1000) return { ...m.value, cachedAt: new Date(m.at).toISOString() };
  const cache = typeof caches !== "undefined" && caches && caches.default ? caches.default : null;
  const key = `${origin}/api/admin/__cache/${encodeURIComponent(name)}`;
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) {
        const j = await hit.json();
        if (now - j.at < ttlSec * 1000) { memCache.set(name, j); return { ...j.value, cachedAt: new Date(j.at).toISOString() }; }
      }
    } catch { /* cache unavailable */ }
  }
  const value = await fn();
  const entry = { at: now, value };
  if (value && value.status !== "error") {
    memCache.set(name, entry);
    if (cache) {
      try {
        await cache.put(key, new Response(JSON.stringify(entry), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${ttlSec}` } }));
      } catch { /* ignore */ }
    }
  }
  return { ...value, cachedAt: new Date(now).toISOString() };
}

/* ---------- Stripe (read-only) ---------- */
class PermissionError extends Error {}
async function stripeGet(env, path) {
  const res = await fetch(`https://api.stripe.com${path}`, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Stripe ${res.status}`;
    if (res.status === 401 || res.status === 403 || /permission/i.test(msg)) throw new PermissionError(scrub(msg));
    throw new Error(scrub(msg));
  }
  return data;
}
async function stripeList(env, path, maxPages = 3) {
  const out = [];
  let after = "";
  for (let i = 0; i < maxPages; i++) {
    const sep = path.includes("?") ? "&" : "?";
    const page = await stripeGet(env, `${path}${sep}limit=100${after ? `&starting_after=${after}` : ""}`);
    const data = (page && page.data) || [];
    out.push(...data);
    if (!page.has_more || !data.length) return { items: out, truncated: false };
    after = data[data.length - 1].id;
  }
  return { items: out, truncated: true };
}
async function optional(fn) {
  try { return { ok: true, value: await fn() }; } catch (e) {
    if (e instanceof PermissionError) return { ok: false, permission: false, error: e.message };
    return { ok: false, permission: true, error: scrub(e.message) };
  }
}
function planOfSession(s) {
  const p = s && s.metadata && s.metadata.plan;
  if (p === "plus_monthly") return "monthly";
  if (p === "plus_yearly") return "yearly";
  if (p === "plus_1year_pass") return "pass";
  return s && s.mode === "payment" ? "pass" : "unknown";
}
function subMonthlyCents(sub) {
  let total = 0;
  for (const it of (sub.items && sub.items.data) || []) {
    const price = it.price || it.plan || {};
    const amt = Number(price.unit_amount != null ? price.unit_amount : price.amount) || 0;
    const qty = Number(it.quantity) || 1;
    const rec = price.recurring || { interval: price.interval, interval_count: price.interval_count };
    const n = Number(rec.interval_count) || 1;
    const perMonth = rec.interval === "year" ? amt / (12 * n) : rec.interval === "week" ? (amt * 52) / (12 * n)
      : rec.interval === "day" ? (amt * 365) / (12 * n) : amt / n;
    total += perMonth * qty;
  }
  return total;
}
function subPlan(sub) {
  const it = sub.items && sub.items.data && sub.items.data[0];
  const iv = it && ((it.price && it.price.recurring && it.price.recurring.interval) || (it.plan && it.plan.interval));
  return iv === "year" ? "yearly" : iv === "month" ? "monthly" : "unknown";
}
function subPeriodEnd(sub) {
  if (typeof sub.current_period_end === "number") return sub.current_period_end;
  const it = sub.items && sub.items.data && sub.items.data[0];
  return it && typeof it.current_period_end === "number" ? it.current_period_end : null;
}
function custEmail(c) { return c && typeof c === "object" ? c.email : null; }


/* ---------- v25: "count from" start date ---------- */
// Default start: 2026-11-26 00:00 America/New_York (EST, UTC-5). Override order: admin setting in KV
// (POST /api/admin/config) > ANALYTICS_START env var > this default. `?range=all` shows older data too.
export const DEFAULT_START_MS = Date.UTC(2026, 10, 26, 5, 0, 0);
const CONFIG_KEY = "admin:config";
const CAP_DAYS = { stripe: 90, traffic: 30, clicks: 90, search: 90 };
const ALL_DAYS = { stripe: null, traffic: 30, clicks: 90, search: 28 };
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|phantom|lighthouse|pingdom|uptime|curl|wget|python|httpclient|okhttp|go-http|java\/|axios|node-fetch|scrapy|facebookexternalhit|embedly|bingpreview/i;

function etParts(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
export function etLocalToUtc(y, mo, d, h = 0, mi = 0) {
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let guess = target + 5 * 3600000;
  for (let i = 0; i < 3; i++) {
    const p = etParts(guess);
    const diff = target - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
    if (!diff) break;
    guess += diff;
  }
  return guess;
}
export function parseStart(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) && v > 1e12 ? Math.floor(v) : null;
  const s = String(v).trim();
  if (/^\d{13}$/.test(s)) return Number(s);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/);
  if (m) {
    const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0];
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
    const t = etLocalToUtc(y, mo, d, h, mi);
    const p = etParts(t);
    return p.y === y && p.mo === mo && p.d === d ? t : null;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(s)) { const t = Date.parse(s); return Number.isFinite(t) ? t : null; }
  return null;
}
async function readConfig(env) {
  if (!env.ENTITLEMENTS_KV) return null;
  try { const raw = await env.ENTITLEMENTS_KV.get(CONFIG_KEY); const j = raw ? JSON.parse(raw) : null; return j && Number.isFinite(j.startMs) ? j : null; } catch { return null; }
}
export async function resolveRange(env, url, nowMs = Date.now()) {
  const cfg = await readConfig(env);
  const envStart = parseStart(env.ANALYTICS_START);
  let startMs, source;
  if (cfg) { startMs = cfg.startMs; source = "admin"; }
  else if (envStart != null) { startMs = envStart; source = "env"; }
  else { startMs = DEFAULT_START_MS; source = "default"; }
  const future = startMs > nowMs;
  if (future) startMs = nowMs;
  const all = !!(url && url.searchParams && url.searchParams.get("range") === "all");
  return { mode: all ? "all" : "since", startMs, source, setAt: cfg ? cfg.setAt || null : null, future, nowMs,
    envStartMs: envStart, defaultStartMs: DEFAULT_START_MS, key: all ? "all" : `s${startMs}` };
}
export function allRange(nowMs = Date.now(), startMs = DEFAULT_START_MS) {
  return { mode: "all", startMs: Math.min(startMs, nowMs), source: "default", nowMs, key: "all" };
}
function windowFor(range, section) {
  const nowMs = range.nowMs;
  if (range.mode === "all") {
    const d = ALL_DAYS[section];
    return { fromMs: d == null ? 0 : nowMs - d * DAY_MS, clamped: false, allDays: d };
  }
  const cap = nowMs - CAP_DAYS[section] * DAY_MS;
  return { fromMs: Math.max(range.startMs, cap), clamped: range.startMs < cap, capDays: CAP_DAYS[section] };
}
function publicRange(range) {
  return { mode: range.mode, startMs: range.startMs, source: range.source, setAt: range.setAt || null, future: !!range.future,
    envStartMs: range.envStartMs == null ? null : range.envStartMs, defaultStartMs: range.defaultStartMs, capDays: CAP_DAYS, allDays: ALL_DAYS };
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
export function isLikelyBot(ua) { return !ua || BOT_UA.test(ua); }

export async function stripeSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  if (!env.STRIPE_SECRET_KEY) return { status: "needs_setup", missing: ["STRIPE_SECRET_KEY (restricted key) in Cloudflare secrets"] };
  const w = windowFor(range, "stripe");
  const fromSec = Math.floor(w.fromMs / 1000);
  const startSec = Math.floor(range.startMs / 1000);
  const q = (p) => (fromSec > 0 ? `${p}${p.includes("?") ? "&" : "?"}created[gte]=${fromSec}` : p);
  const todayStart = Math.max(etMidnightMs(nowMs), w.fromMs);
  const permissions = {};
  let sessions, subs, charges;
  try {
    [sessions, subs, charges] = await Promise.all([
      stripeList(env, q("/v1/checkout/sessions")),
      stripeList(env, `/v1/subscriptions?status=all&expand[]=data.customer`),
      stripeList(env, q("/v1/charges"))
    ]);
  } catch (e) {
    if (e instanceof PermissionError) return { status: "needs_permission", missing: ["Restricted key needs Read on Checkout Sessions, Subscriptions, Customers and Charges"], error: e.message };
    return { status: "error", error: scrub(e.message) };
  }
  const [inv, bal, cust, olderOpen] = await Promise.all([
    optional(() => stripeList(env, q("/v1/invoices"), 2)),
    optional(() => stripeGet(env, "/v1/balance")),
    optional(() => stripeGet(env, q("/v1/customers?limit=100"))),
    range.mode === "since" ? optional(() => stripeList(env, `/v1/checkout/sessions?status=open&created[lt]=${startSec}`, 1)) : Promise.resolve(null)
  ]);
  permissions.invoices = inv.ok ? "ok" : inv.permission === false ? "needs_permission" : "error";
  permissions.balance = bal.ok ? "ok" : bal.permission === false ? "needs_permission" : "error";
  permissions.customers = cust.ok ? "ok" : cust.permission === false ? "needs_permission" : "error";

  // live-mode only, and only objects created inside the window (the API filter is repeated here on purpose)
  let testExcluded = 0;
  const keep = (o) => { if (o && o.livemode === false) { testExcluded++; return false; } return true; };
  const inWin = (o) => typeof o.created === "number" && o.created * 1000 >= w.fromMs;
  const sessItems = sessions.items.filter(keep).filter(inWin);
  const chargeItems = charges.items.filter(keep).filter(inWin);
  const subItems = subs.items.filter(keep);

  // revenue from succeeded charges (gross, net of refunds; Stripe fees not included)
  const days = dayList(Math.max(w.fromMs, nowMs - 90 * DAY_MS), nowMs);
  const byDay = Object.fromEntries(days.map((d) => [d, { date: d, gross: 0, refunded: 0, net: 0, count: 0 }]));
  let total = 0, today = 0, d7 = 0, d30 = 0, refundsTotal = 0, refundCount = 0, failedCount = 0, paidCount = 0;
  const failed = [], refunds = [];
  const since7 = nowMs - 7 * DAY_MS, since30 = nowMs - 30 * DAY_MS;
  let currency = "usd";
  for (const c of chargeItems) {
    const ms = c.created * 1000;
    if (c.status === "failed") {
      failedCount++;
      if (failed.length < 10) failed.push({ at: ms, amount: c.amount, currency: c.currency, reason: c.failure_code || c.outcome && c.outcome.reason || null, email: maskEmail(c.billing_details && c.billing_details.email || c.receipt_email) });
      continue;
    }
    if (c.status !== "succeeded" || !c.paid) continue;
    currency = c.currency || currency;
    paidCount++;
    const net = (c.amount || 0) - (c.amount_refunded || 0);
    const d = etDate(ms);
    if (byDay[d]) { byDay[d].gross += c.amount || 0; byDay[d].refunded += c.amount_refunded || 0; byDay[d].net += net; byDay[d].count++; }
    total += net;
    if (ms >= since30) d30 += net;
    if (ms >= since7) d7 += net;
    if (ms >= todayStart) today += net;
    if (c.amount_refunded > 0) {
      refundsTotal += c.amount_refunded; refundCount++;
      if (refunds.length < 10) refunds.push({ at: ms, amount: c.amount_refunded, currency: c.currency, full: !!c.refunded, email: maskEmail(c.billing_details && c.billing_details.email || c.receipt_email) });
    }
  }

  // subscriptions: "new" = started inside the window; "allActive" = every live subscription right now
  const activeStatuses = ["active", "past_due", "trialing"];
  let mrr = 0, active = 0, monthly = 0, yearly = 0, pastDue = 0, canceled = 0, started = 0, allMrr = 0, allActive = 0;
  const renewals = [], recentSubs = [];
  for (const s of subItems) {
    const end = subPeriodEnd(s);
    const isActive = activeStatuses.includes(s.status);
    if (isActive) { allActive++; if (s.status !== "trialing") allMrr += subMonthlyCents(s); }
    const endedAt = s.canceled_at || s.ended_at;
    if (endedAt && endedAt * 1000 >= w.fromMs && !isActive) canceled++;
    if (!inWin(s)) continue;
    started++;
    if (isActive) {
      active++;
      if (s.status === "past_due") pastDue++;
      const p = subPlan(s);
      if (p === "monthly") monthly++; else if (p === "yearly") yearly++;
      if (s.status !== "trialing") mrr += subMonthlyCents(s);
      if (end && end * 1000 <= nowMs + 30 * DAY_MS && end * 1000 >= nowMs) {
        renewals.push({ at: end * 1000, plan: p, amountMonthly: Math.round(subMonthlyCents(s)), cancelAtPeriodEnd: !!s.cancel_at_period_end, email: maskEmail(custEmail(s.customer)) });
      }
    }
    if (recentSubs.length < 15) recentSubs.push({ created: s.created * 1000, plan: subPlan(s), status: s.status, cancelAtPeriodEnd: !!s.cancel_at_period_end, periodEnd: end ? end * 1000 : null, email: maskEmail(custEmail(s.customer)), beforeStart: s.created * 1000 < range.startMs });
  }
  renewals.sort((a, b) => a.at - b.at);
  mrr = Math.round(mrr); allMrr = Math.round(allMrr);

  // checkout funnel (sessions created inside the window)
  const funnel = { opened: 0, completed: 0, expired: 0, open: 0, today: { opened: 0, completed: 0 }, byPlan: {} };
  const recentCheckouts = [];
  for (const s of sessItems) {
    funnel.opened++;
    const plan = planOfSession(s);
    funnel.byPlan[plan] = funnel.byPlan[plan] || { opened: 0, completed: 0 };
    funnel.byPlan[plan].opened++;
    const done = s.status === "complete";
    if (done) { funnel.completed++; funnel.byPlan[plan].completed++; } else if (s.status === "expired") funnel.expired++; else funnel.open++;
    if (s.created * 1000 >= todayStart) { funnel.today.opened++; if (done) funnel.today.completed++; }
    if (recentCheckouts.length < 15) recentCheckouts.push({ created: s.created * 1000, plan, amount: s.amount_total, currency: s.currency, status: s.status, paymentStatus: s.payment_status, email: maskEmail(s.customer_details && s.customer_details.email || s.customer_email), beforeStart: s.created * 1000 < range.startMs });
  }
  funnel.conversion = funnel.opened ? funnel.completed / funnel.opened : null;
  let beforeStart = null;
  if (olderOpen && olderOpen.ok) {
    const older = olderOpen.value.items.filter((s) => s.livemode !== false && s.status === "open" && s.created < startSec);
    beforeStart = { openSessions: older.length, note: older.length ? `${older.length} open checkout session${older.length === 1 ? "" : "s"} created before the start date ${older.length === 1 ? "is" : "are"} not counted.` : null };
  }

  let failedInvoices = null;
  if (inv.ok) failedInvoices = inv.value.items.filter((i) => i.livemode !== false && i.status === "open" && (i.attempt_count || 0) > 0 && (typeof i.created !== "number" || i.created * 1000 >= w.fromMs)).length;
  let balance = null;
  if (bal.ok) {
    const sum = (arr) => (arr || []).filter((x) => x.currency === currency).reduce((a, x) => a + (x.amount || 0), 0);
    balance = { available: sum(bal.value.available), pending: sum(bal.value.pending), currency, note: "Current balance (not limited by the start date)" };
  }
  const custList = cust.ok ? (cust.value.data || []).filter((c) => c.livemode !== false && (typeof c.created !== "number" || c.created * 1000 >= w.fromMs)) : null;
  const customers = cust.ok ? { count: custList.length, more: !!cust.value.has_more } : null;
  const churnBase = active + canceled;
  return {
    status: "ok",
    currency,
    permissions,
    window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode },
    revenue: { total, today, d7, d30, paidCount, refunds: refundsTotal, refunds30: refundsTotal, refundCount, byDay: days.map((d) => byDay[d]), note: "Charges net of refunds, before Stripe fees" },
    subscriptions: { started, active, monthly, yearly, pastDue, canceled, canceled30: canceled, mrr, arr: mrr * 12, arpu: active ? Math.round(mrr / active) : null, churn: churnBase ? canceled / churnBase : null, churn30: churnBase ? canceled / churnBase : null,
      allActive: { active: allActive, mrr: allMrr, arr: allMrr * 12 } },
    funnel,
    beforeStart,
    failed: { charges: failedCount, charges30: failedCount, invoicesOpenRetrying: failedInvoices, recent: failed },
    refunds,
    renewals: renewals.slice(0, 15),
    recentCheckouts,
    recentSubs,
    balance,
    customers,
    testExcluded,
    truncated: sessions.truncated || subs.truncated || charges.truncated
  };
}

/* ---------- Plus entitlements (counts only; this is the current state, not a range) ---------- */
function entActive(ent, nowMs) {
  if (!ent) return false;
  if (["expired", "unpaid", "incomplete_expired"].includes(ent.status)) return false;
  if (["active", "trialing", "canceled"].includes(ent.status)) return !ent.currentPeriodEnd || ent.currentPeriodEnd > nowMs;
  return false;
}
export async function entitlementsSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  const kv = env.ENTITLEMENTS_KV;
  if (!kv) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  if (typeof kv.list !== "function") return { status: "error", error: "KV list not available" };
  const counts = { total: 0, active: 0, monthly: 0, yearly: 0, pass: 0, canceledButActive: 0, pastDue: 0, expired: 0, changedSinceStart: 0, activeChangedSinceStart: 0 };
  let cursor, pages = 0, truncated = false;
  do {
    const page = await kv.list({ prefix: "ent:", cursor, limit: 1000 });
    for (const k of page.keys || []) {
      counts.total++;
      const raw = await kv.get(k.name);
      let ent = null;
      try { ent = raw ? JSON.parse(raw) : null; } catch { ent = null; }
      if (!ent) continue;
      const changed = typeof ent.updatedAt === "number" && ent.updatedAt >= range.startMs;
      if (changed) counts.changedSinceStart++;
      if (entActive(ent, nowMs)) {
        counts.active++;
        if (changed) counts.activeChangedSinceStart++;
        if (ent.plan === "monthly" || ent.plan === "yearly" || ent.plan === "pass") counts[ent.plan]++;
        if (ent.status === "canceled") counts.canceledButActive++;
      } else if (ent.status === "past_due") counts.pastDue++;
      else counts.expired++;
    }
    cursor = page.list_complete ? undefined : page.cursor;
    pages++;
    if (pages >= 5 && cursor) { truncated = true; break; }
  } while (cursor);
  return { status: "ok", counts, truncated, note: "Current members right now. 'Changed since start' counts records updated on or after the start date." };
}

/* ---------- webhook event log (written by the webhook wrapper) ---------- */
function eventSummary(event) {
  const o = (event && event.data && event.data.object) || {};
  const email = (o.customer_details && o.customer_details.email) || o.customer_email || o.receipt_email || (o.billing_details && o.billing_details.email) || null;
  const amount = o.amount_total != null ? o.amount_total : o.amount_paid != null ? o.amount_paid : o.amount_refunded != null && event.type === "charge.refunded" ? o.amount_refunded : o.amount != null ? o.amount : null;
  return {
    id: maskId(event.id), type: String(event.type || "unknown").slice(0, 60), at: Date.now(),
    created: typeof event.created === "number" ? event.created * 1000 : null, livemode: event.livemode !== false,
    status: o.status || o.payment_status || null, plan: (o.metadata && o.metadata.plan) || null,
    amount, currency: o.currency || null, email: maskEmail(email)
  };
}
async function readLog(kv) {
  const raw = await kv.get(EVENTS_KEY);
  try { const j = raw ? JSON.parse(raw) : null; if (j && Array.isArray(j.events)) { if (!Array.isArray(j.marks)) j.marks = []; return j; } } catch { /* reset */ }
  return { events: [], marks: [], stats: { ok: 0, duplicate: 0, failed: 0, lastOkAt: null, lastFailAt: null, failDay: null, failToday: 0 } };
}
export async function recordWebhookOutcome(env, outcome) {
  const kv = env.ENTITLEMENTS_KV;
  if (!kv) return;
  const log = await readLog(kv);
  const st = log.stats;
  const now = Date.now();
  if (outcome.ok) {
    if (outcome.duplicate) { st.duplicate++; log.marks.unshift({ at: now, k: "d" }); }
    else {
      st.ok++; st.lastOkAt = now;
      log.events.unshift(eventSummary(outcome.event));
      log.events = log.events.slice(0, MAX_EVENTS);
    }
  } else {
    const day = etDate(now);
    if (st.failDay !== day) { st.failDay = day; st.failToday = 0; }
    if (st.failToday >= MAX_FAILS_PER_DAY) return; // protect the KV write budget
    st.failToday++; st.failed++; st.lastFailAt = now; st.lastFailStatus = outcome.status || null;
    log.marks.unshift({ at: now, k: "f", s: outcome.status || null });
  }
  log.marks = log.marks.slice(0, 200);
  await kv.put(EVENTS_KEY, JSON.stringify(log));
}
export async function eventsSection(env, range = null) {
  range = range || allRange();
  if (!env.ENTITLEMENTS_KV) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  const log = await readLog(env.ENTITLEMENTS_KV);
  const live = log.events.filter((e) => e.livemode !== false);
  const testExcluded = log.events.length - live.length;
  if (range.mode === "all") {
    return { status: "ok", events: live.slice(0, 30), stats: log.stats, testExcluded, webhookSecretSet: !!env.STRIPE_WEBHOOK_SECRET,
      note: "All events logged by the Worker since v24 (last 100 kept)." };
  }
  const from = range.startMs;
  const evs = live.filter((e) => (e.created || e.at) >= from);
  const marks = log.marks.filter((m) => m.at >= from);
  const stats = { ok: evs.length, duplicate: marks.filter((m) => m.k === "d").length, failed: marks.filter((m) => m.k === "f").length,
    lastOkAt: evs.length ? evs[0].at : null, lastFailAt: (marks.find((m) => m.k === "f") || {}).at || null };
  const olderLogged = live.length - evs.length;
  return { status: "ok", events: evs.slice(0, 30), stats, testExcluded, olderLogged, webhookSecretSet: !!env.STRIPE_WEBHOOK_SECRET,
    note: olderLogged ? `${olderLogged} earlier event${olderLogged === 1 ? "" : "s"} from before the start date ${olderLogged === 1 ? "is" : "are"} hidden (see All time).` : null };
}

/* ---------- affiliate click beacon (counts only) ---------- */
export async function handleClick(request, env) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST" || !env.ENTITLEMENTS_KV) return done;
  if (cookieValue(request.headers.get("Cookie"), "sr_internal") === "1") return done;     // admin's own browser
  if (isLikelyBot(request.headers.get("User-Agent"))) return done;                         // obvious bots / scripts
  const sfs = request.headers.get("Sec-Fetch-Site");
  if (sfs && sfs !== "same-origin") return done;                                           // only beacons from our own pages
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > 512) return done;
  let body = {};
  try { body = JSON.parse((await request.text()).slice(0, 512)); } catch { return done; }
  const l = String(body.l || "").toLowerCase();
  if (!/^[a-z0-9_-]{2,32}$/.test(l) || !CLICK_KEYS.includes(l)) return done;
  const now = Date.now();
  const key = `clk:${etDate(now)}`;
  let rec = { counts: {}, total: 0, b: {} };
  try { const raw = await env.ENTITLEMENTS_KV.get(key); if (raw) rec = JSON.parse(raw); } catch { /* reset */ }
  if (rec.total >= CLICK_DAILY_CAP) return done;
  const p = etParts(now);
  const bk = `${p.h * 6 + Math.floor(p.mi / 10)}|${l}`; // 10-minute ET bucket, so a mid-day start date is exact to 10 minutes
  rec.counts = rec.counts || {}; rec.b = rec.b || {};
  rec.counts[l] = (rec.counts[l] || 0) + 1;
  rec.b[bk] = (rec.b[bk] || 0) + 1;
  rec.total = (rec.total || 0) + 1;
  await env.ENTITLEMENTS_KV.put(key, JSON.stringify(rec), { expirationTtl: 100 * 86400 });
  return done;
}
export async function clicksSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  if (!env.ENTITLEMENTS_KV) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  const w = windowFor(range, "clicks");
  const byDay = [], byLink = {};
  let total = 0, today = 0, capped = false, approx = false;
  const todayKey = etDate(nowMs);
  const firstDay = etDate(w.fromMs);
  const fp = etParts(w.fromMs);
  const fromMin = fp.h * 60 + fp.mi + (fp.s > 0 ? 1 : 0);
  const partialFirst = fromMin > 0;
  for (const d of dayList(w.fromMs, nowMs)) {
    let rec = null;
    try { const raw = await env.ENTITLEMENTS_KV.get(`clk:${d}`); rec = raw ? JSON.parse(raw) : null; } catch { rec = null; }
    let t = 0;
    const links = {};
    if (rec) {
      if (rec.total >= CLICK_DAILY_CAP) capped = true;
      if (d === firstDay && partialFirst) {
        if (rec.b) {
          for (const [bk, n] of Object.entries(rec.b)) {
            const [idx, link] = bk.split("|");
            if (Number(idx) * 10 >= fromMin) { t += n; links[link] = (links[link] || 0) + n; }
          }
        } else if (rec.total) approx = true; // v24 record without time buckets: left out of a mid-day start
      } else {
        t = rec.total || 0;
        for (const [k, v] of Object.entries(rec.counts || {})) links[k] = v;
      }
    }
    for (const [k, v] of Object.entries(links)) byLink[k] = (byLink[k] || 0) + v;
    byDay.push({ date: d, total: t });
    total += t;
    if (d === todayKey) today = t;
  }
  return { status: "ok", total, total30: total, today, byDay, window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode },
    byLink: Object.entries(byLink).sort((a, b) => b[1] - a[1]).map(([link, count]) => ({ link, count })), capped, approx,
    note: total ? null : "No clicks recorded in this range yet. Clicks from the admin's own browser and from bots are not counted." };
}

/* ---------- Cloudflare Web Analytics (GraphQL) ---------- */
const CF_FILTERS = [
  { name: "bots and admin/API paths excluded", f: `bot: 0, AND: [{requestPath_notlike: "/admin%"}, {requestPath_notlike: "/api/%"}]` },
  { name: "bots excluded (admin paths removed from tables only)", f: "bot: 0" },
  { name: "no filters accepted (admin paths removed from tables only)", f: "" }
];
function cfHint(msg, httpStatus) {
  if (httpStatus === 401 || httpStatus === 403 || /auth|permission|not authorized|access denied|forbidden/i.test(msg))
    return "The Cloudflare API refused the token. Check that CF_API_TOKEN has Account > Account Analytics > Read for this account and that CF_ACCOUNT_ID is the right account.";
  if (/siteTag|site tag/i.test(msg)) return "Check CF_WA_SITE_TAG (the Web Analytics site tag, not the beacon token or zone id).";
  if (/limit|range|time|too large|exceed/i.test(msg)) return "Cloudflare rejected the date range for this plan. Try a later start date.";
  return null;
}
export async function trafficSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  const missing = [];
  if (!env.CF_API_TOKEN) missing.push("CF_API_TOKEN secret (Account Analytics: Read)");
  if (!env.CF_ACCOUNT_ID) missing.push("CF_ACCOUNT_ID variable");
  if (!env.CF_WA_SITE_TAG) missing.push("CF_WA_SITE_TAG variable (Web Analytics site tag)");
  if (missing.length) return { status: "needs_setup", missing };
  const w = windowFor(range, "traffic");
  const end = new Date(nowMs).toISOString();
  const start = new Date(w.fromMs).toISOString();
  const startToday = new Date(Math.max(etMidnightMs(nowMs), w.fromMs)).toISOString();
  const attempts = [];
  let j = null, used = null, httpStatus = null;
  for (const flt of CF_FILTERS) {
    const extra = flt.f ? `, ${flt.f}` : "";
    const grp = (alias, lim, st, dim, order) => `${alias}: rumPageloadEventsAdaptiveGroups(limit: ${lim}, filter: {siteTag: $s${extra}, datetime_geq: ${st}, datetime_leq: $end}, orderBy: [${order}]) { count sum { visits } dimensions { ${dim} } }`;
    const query = `query SR($a: string!, $s: string!, $start: Time!, $today: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $a}) {
    ${grp("days", 40, "$start", "date", "date_ASC")}
    today: rumPageloadEventsAdaptiveGroups(limit: 1, filter: {siteTag: $s${extra}, datetime_geq: $today, datetime_leq: $end}) { count sum { visits } }
    total: rumPageloadEventsAdaptiveGroups(limit: 1, filter: {siteTag: $s${extra}, datetime_geq: $start, datetime_leq: $end}) { count sum { visits } }
    ${grp("paths", 20, "$start", "metric: requestPath", "count_DESC")}
    ${grp("countries", 8, "$start", "metric: countryName", "count_DESC")}
    ${grp("referrers", 8, "$start", "metric: refererHost", "count_DESC")}
    ${grp("devices", 5, "$start", "metric: deviceType", "count_DESC")}
  } } }`;
    let res;
    try {
      res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables: { a: env.CF_ACCOUNT_ID, s: env.CF_WA_SITE_TAG, start, today: startToday, end } })
      });
    } catch (e) {
      return { status: "error", error: `Could not reach the Cloudflare API: ${scrub(e && e.message)}`, attempts };
    }
    httpStatus = res.status;
    const body = await res.json().catch(() => null);
    const msg = scrub((body && body.errors && body.errors[0] && body.errors[0].message) || (!res.ok ? `Cloudflare API HTTP ${res.status}` : !body ? "Cloudflare API returned no JSON" : ""));
    if (res.ok && body && !(body.errors && body.errors.length)) { j = body; used = flt.name; break; }
    attempts.push({ filters: flt.name, httpStatus: res.status, error: msg });
    const hint = cfHint(msg, res.status);
    if (hint && /token|account/i.test(hint)) return { status: "needs_permission", error: msg, hint, httpStatus: res.status, attempts };
    // a schema/filter error: try the next, simpler filter set
    if (!/unknown|argument|field|filter|not defined|cannot|parse|syntax|type|expected|invalid/i.test(msg)) return { status: "error", error: msg, hint, httpStatus: res.status, attempts };
  }
  if (!j) {
    const last = attempts[attempts.length - 1] || {};
    return { status: "error", error: last.error || "Cloudflare API error", hint: cfHint(last.error || "", last.httpStatus), httpStatus, attempts };
  }
  const acct = j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
  if (!acct) return { status: "error", error: "Cloudflare returned no account. Check CF_ACCOUNT_ID.", httpStatus, attempts };
  const internalPath = (p) => /^\/(admin|api)(\/|\.|$|\?)/i.test(String(p || ""));
  const rows = (arr) => (arr || []).map((r) => ({ key: r.dimensions && r.dimensions.metric != null ? r.dimensions.metric : null, pageviews: r.count || 0, visits: (r.sum && r.sum.visits) || 0 }));
  const days = (acct.days || []).map((r) => ({ date: r.dimensions.date, pageviews: r.count || 0, visits: (r.sum && r.sum.visits) || 0 }));
  const t = acct.today && acct.today[0];
  const tot = acct.total && acct.total[0];
  const sumDays = (n) => days.slice(-n).reduce((a, d) => ({ pageviews: a.pageviews + d.pageviews, visits: a.visits + d.visits }), { pageviews: 0, visits: 0 });
  const totals = tot ? { pageviews: tot.count || 0, visits: (tot.sum && tot.sum.visits) || 0 } : sumDays(days.length);
  const pathsAll = rows(acct.paths);
  const adminInTables = pathsAll.filter((r) => internalPath(r.key));
  const adminExcludedFromTotals = used === CF_FILTERS[0].name;
  if (!adminExcludedFromTotals) for (const r of adminInTables) { totals.pageviews = Math.max(0, totals.pageviews - r.pageviews); }
  return {
    status: "ok",
    filters: used, adminExcludedFromTotals, botsExcluded: used !== CF_FILTERS[2].name,
    window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode },
    today: { pageviews: t ? t.count || 0 : 0, visits: t && t.sum ? t.sum.visits || 0 : 0 },
    total: totals, d7: sumDays(7), d30: sumDays(31), days,
    paths: pathsAll.filter((r) => !internalPath(r.key)).slice(0, 10), countries: rows(acct.countries), referrers: rows(acct.referrers), devices: rows(acct.devices),
    empty: !totals.pageviews,
    attempts: attempts.length ? attempts : undefined,
    note: `Cloudflare Web Analytics (cookieless). ${used}. Daily buckets are UTC days.` + (totals.pageviews ? "" : " No page views in this range yet.")
  };
}

/* ---------- Google Search Console (service account) ---------- */
function pemToPkcs8(pem) {
  const b64 = String(pem).replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
let gscToken = { at: 0, token: "", exp: 0 };
export function _resetGscToken() { gscToken = { at: 0, token: "", exp: 0 }; }
async function googleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (gscToken.token && gscToken.exp - 60 > now) return gscToken.token;
  const header = bytesToB64url(te.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = bytesToB64url(te.encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })));
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs8(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = bytesToB64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(`${header}.${claims}`)));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${sig}` }).toString()
  });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || !j.access_token) throw new Error(scrub((j && (j.error_description || j.error)) || `Google token ${res.status}`));
  gscToken = { at: now, token: j.access_token, exp: now + (j.expires_in || 3600) };
  return j.access_token;
}
export async function searchSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  const lastFor = async () => {
    if (!env.ENTITLEMENTS_KV) return null;
    try { const raw = await env.ENTITLEMENTS_KV.get(GSC_LAST_KEY); const p = raw ? JSON.parse(raw) : null; return p && (p.key || "all") === range.key ? p : null; } catch { return null; }
  };
  if (!env.GSC_SERVICE_ACCOUNT_JSON) {
    return { status: "needs_setup", missing: ["GSC_SERVICE_ACCOUNT_JSON secret (Google service account with Search Console access)"], lastSynced: await lastFor() };
  }
  let sa;
  try { sa = JSON.parse(env.GSC_SERVICE_ACCOUNT_JSON); } catch { return { status: "error", error: "GSC_SERVICE_ACCOUNT_JSON is not valid JSON" }; }
  if (!sa.client_email || !sa.private_key) return { status: "error", error: "Service account JSON is missing client_email or private_key" };
  const site = env.GSC_SITE_URL || "sc-domain:skillreceipt.com";
  const base = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}`;
  const w = windowFor(range, "search");
  try {
    const token = await googleAccessToken(sa);
    const end = etDate(nowMs);
    const startDate = etDate(w.fromMs);
    const s7 = etDate(Math.max(w.fromMs, nowMs - 6 * DAY_MS));
    const q = async (body) => {
      const r = await fetch(`${base}/searchAnalytics/query`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ dataState: "all", ...body }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { const m = scrub((j && j.error && j.error.message) || `Search Console ${r.status}`); const e = new Error(m); e.perm = r.status === 403; throw e; }
      return (j && j.rows) || [];
    };
    const [days, queries, pages, countries, devices, tot7, sitemapsRes] = await Promise.all([
      q({ startDate, endDate: end, dimensions: ["date"] }),
      q({ startDate, endDate: end, dimensions: ["query"], rowLimit: 10 }),
      q({ startDate, endDate: end, dimensions: ["page"], rowLimit: 10 }),
      q({ startDate, endDate: end, dimensions: ["country"], rowLimit: 8 }),
      q({ startDate, endDate: end, dimensions: ["device"], rowLimit: 5 }),
      q({ startDate: s7, endDate: end }),
      fetch(`${base}/sitemaps`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.ok ? r.json() : null).catch(() => null)
    ]);
    const m = (r) => ({ key: r.keys ? r.keys[0] : null, clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 });
    const totals = (rows) => { const c = rows.reduce((a, r) => a + (r.clicks || 0), 0), i = rows.reduce((a, r) => a + (r.impressions || 0), 0); return { clicks: c, impressions: i, ctr: i ? c / i : null }; };
    const total = totals(days);
    const recentStart = range.mode === "since" && nowMs - w.fromMs < 3 * DAY_MS;
    const out = {
      status: "ok", site, window: { fromMs: w.fromMs, clamped: w.clamped, mode: range.mode }, range: { start: startDate, end },
      total, d28: total, d7: tot7[0] ? m(tot7[0]) : { clicks: 0, impressions: 0, ctr: null, position: null },
      days: days.map(m), queries: queries.map(m), pages: pages.map(m), countries: countries.map(m), devices: devices.map(m),
      sitemaps: ((sitemapsRes && sitemapsRes.sitemap) || []).map((s) => ({ path: s.path, lastDownloaded: s.lastDownloaded, errors: Number(s.errors || 0), warnings: Number(s.warnings || 0), submitted: s.contents && s.contents[0] ? Number(s.contents[0].submitted || 0) : null, indexed: s.contents && s.contents[0] ? Number(s.contents[0].indexed || 0) : null })),
      note: "Search Console data lags 2 to 3 days and uses whole days (Google reports in Pacific Time)." + (recentStart ? " The start date is recent, so these numbers will fill in over the next few days." : "")
    };
    if (env.ENTITLEMENTS_KV) {
      try {
        const prev = await env.ENTITLEMENTS_KV.get(GSC_LAST_KEY);
        const p = prev ? JSON.parse(prev) : null;
        if (!p || nowMs - p.at > 6 * 3600000 || (p.key || "all") !== range.key) await env.ENTITLEMENTS_KV.put(GSC_LAST_KEY, JSON.stringify({ at: nowMs, key: range.key, d28: out.d28, d7: out.d7 }));
      } catch { /* ignore */ }
    }
    return out;
  } catch (e) {
    return { status: e.perm ? "needs_permission" : "error", error: scrub(e.message), missing: e.perm ? ["Add the service account email as a user on the Search Console property"] : undefined, lastSynced: await lastFor() };
  }
}

/* ---------- health ---------- */
export async function healthSection(env, origin) {
  const checks = [];
  if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
    for (const p of ["/", "/pricing.html", "/thanks.html", "/sitemap.xml", "/robots.txt", "/ads.txt"]) {
      const t0 = Date.now();
      try {
        const r = await env.ASSETS.fetch(new Request(origin + p));
        checks.push({ path: p, status: r.status, ms: Date.now() - t0, ok: r.status < 400 });
        try { await r.body?.cancel(); } catch { /* ignore */ }
      } catch (e) { checks.push({ path: p, status: 0, ms: Date.now() - t0, ok: false, error: scrub(e.message) }); }
    }
  }
  let kvOk = false, kvMs = null;
  if (env.ENTITLEMENTS_KV) { const t0 = Date.now(); try { await env.ENTITLEMENTS_KV.get("admin:ping"); kvOk = true; } catch { kvOk = false; } kvMs = Date.now() - t0; }
  const key = env.STRIPE_SECRET_KEY || "";
  return {
    status: "ok",
    workerVersion: ADMIN_API_VERSION,
    kv: { ok: kvOk, ms: kvMs },
    configured: {
      stripeKey: !!key, stripeKeyMode: key ? (/^(sk|rk)_live_/.test(key) ? "live" : "test") : null,
      webhookSecret: !!env.STRIPE_WEBHOOK_SECRET, signingSecret: !!env.ENTITLEMENT_SIGNING_SECRET,
      access: !!(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD), cloudflareAnalytics: !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_WA_SITE_TAG),
      searchConsole: !!env.GSC_SERVICE_ACCOUNT_JSON, magicLinkEmail: !!(env.CF_EMAIL_API_TOKEN || env.RESEND_API_KEY)
    },
    checks
  };
}

/* ---------- router ---------- */
async function safe(fn) {
  try { return await fn(); } catch (e) { return { status: "error", error: scrub(e && e.message) }; }
}
function internalCookie(url, val) {
  const dom = /(^|\.)skillreceipt\.com$/i.test(url.hostname) ? "; Domain=skillreceipt.com" : "";
  const sec = url.protocol === "https:" ? "; Secure" : "";
  return `sr_internal=${val}; Path=/; Max-Age=34560000; SameSite=Lax${sec}${dom}`;
}
async function handleAdminPost(request, env, url, route, auth) {
  const origin = request.headers.get("Origin");
  if (!origin || origin !== url.origin) return adminJson(403, { error: "Cross-site request refused" });
  if (!/application\/json/i.test(request.headers.get("Content-Type") || "")) return adminJson(415, { error: "Send JSON" });
  let body = {};
  try { body = JSON.parse((await request.text()).slice(0, 1024) || "{}"); } catch { return adminJson(400, { error: "Bad JSON" }); }
  const nowMs = Date.now();
  if (route === "internal") {
    const on = body.exclude !== false;
    return adminJson(200, { ok: true, internal: on ? "1" : "0" }, { "Set-Cookie": internalCookie(url, on ? "1" : "0") });
  }
  // route === "config"
  const kv = env.ENTITLEMENTS_KV;
  if (!kv) return adminJson(503, { error: "ENTITLEMENTS_KV binding missing" });
  const action = String(body.action || "");
  if (action === "default") {
    await kv.delete(CONFIG_KEY);
  } else {
    let startMs = null;
    if (action === "reset_now") startMs = nowMs;
    else if (action === "set") startMs = parseStart(body.start);
    else return adminJson(400, { error: "Unknown action (use reset_now, set or default)" });
    if (startMs == null) return adminJson(400, { error: "Could not read that date. Use YYYY-MM-DD or YYYY-MM-DDTHH:MM (Eastern Time)." });
    if (startMs > nowMs + 60000) return adminJson(400, { error: "The start date cannot be in the future." });
    if (startMs < Date.UTC(2025, 0, 1)) return adminJson(400, { error: "The start date is too far back." });
    await kv.put(CONFIG_KEY, JSON.stringify({ startMs, setAt: nowMs, by: maskEmail(auth.email) }));
  }
  memCache.clear();
  const range = await resolveRange(env, url, nowMs);
  // KV is eventually consistent; report what was just saved
  if (action !== "default") { const saved = JSON.parse(await kv.get(CONFIG_KEY) || "null"); if (saved) { range.startMs = saved.startMs; range.source = "admin"; range.setAt = saved.setAt; } }
  return adminJson(200, { ok: true, range: publicRange(range) });
}
export async function handleAdminRequest(request, env) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/admin\/?/, "").replace(/\/$/, "") || "summary";
  const isPost = request.method === "POST" && (route === "config" || route === "internal");
  if (request.method !== "GET" && !isPost) return adminJson(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return adminJson(auth.status, { error: auth.error });
  if (isPost) return handleAdminPost(request, env, url, route, auth);
  const origin = url.origin;
  const nowMs = Date.now();
  const range = await resolveRange(env, url, nowMs);
  const rk = range.key;
  const sections = {
    stripe: () => cached(origin, `stripe:${rk}`, TTL.stripe, () => safe(() => stripeSection(env, nowMs, range))),
    entitlements: () => cached(origin, `entitlements:${rk}`, TTL.entitlements, () => safe(() => entitlementsSection(env, nowMs, range))),
    events: () => safe(() => eventsSection(env, range)),
    traffic: () => cached(origin, `traffic:${rk}`, TTL.traffic, () => safe(() => trafficSection(env, nowMs, range))),
    search: () => cached(origin, `search:${rk}`, TTL.search, () => safe(() => searchSection(env, nowMs, range))),
    clicks: () => cached(origin, `clicks:${rk}`, TTL.clicks, () => safe(() => clicksSection(env, nowMs, range))),
    health: () => cached(origin, "health", TTL.health, () => safe(() => healthSection(env, origin)))
  };
  const internal = cookieValue(request.headers.get("Cookie"), "sr_internal") || null;
  // First authenticated load in a browser marks it as internal, unless the admin switched that off ("0").
  const extra = internal == null ? { "Set-Cookie": internalCookie(url, "1") } : undefined;
  const meta = { range: publicRange(range), internal: internal || "1" };
  if (route === "me") return adminJson(200, { ok: true, email: maskEmail(auth.email), version: ADMIN_API_VERSION, ...meta }, extra);
  if (route === "summary") {
    const names = Object.keys(sections);
    const vals = await Promise.all(names.map((n) => sections[n]()));
    const out = { ok: true, version: ADMIN_API_VERSION, generatedAt: new Date(nowMs).toISOString(), admin: maskEmail(auth.email), ...meta };
    names.forEach((n, i) => { out[n] = vals[i]; });
    return adminJson(200, out, extra);
  }
  if (sections[route]) return adminJson(200, { ok: true, generatedAt: new Date(nowMs).toISOString(), ...meta, [route]: await sections[route]() }, extra);
  return adminJson(404, { error: "Not found" });
}
