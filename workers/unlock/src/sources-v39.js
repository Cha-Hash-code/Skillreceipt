/* SkillReceipt v39 (P0-4 Fix A): visit sources (referrer host + UTM tags), first page view of a session only.
   sr-track.js adds f:1 and optional r/us/um/uc to the normal /api/visit beacon on the first view of a session.
   Stored as daily totals in D1 table uv_day_sources (migrations/0004_visit_sources_v39.sql); nothing is tied to a
   visitor id. Page-view counting itself is unchanged (v38 handleVisitD1 gets the same body).
   Admin: GET /api/admin/sources?days=7 (Cloudflare Access, same check as the rest of /api/admin). */
import { isLikelyBot, verifyAccess } from "./admin.js";
import { etDate, sanitizePath } from "./visitors-v34.js";
import { countersDb } from "./visitors-v38.js";

export const SOURCES_VERSION = "v39";
export const SOURCE_DAILY_CEILING = 3000;   /* counted first views per Eastern day (2 row writes each) */
const DAY_MS = 86400000, KEEP_DAYS = 120;

export function cleanTag(v) {
  return String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}
export function cleanHost(v) {
  let h = String(v == null ? "" : v).toLowerCase().trim();
  if (/^https?:\/\//.test(h)) { try { h = new URL(h).hostname; } catch { return ""; } }
  h = h.replace(/^www\./, "").replace(/[^a-z0-9.-]+/g, "");
  if (h.length > 64) h = h.slice(-64).replace(/^[.-]+/, "");
  return /^[a-z0-9][a-z0-9.-]*$/.test(h) ? h : "";
}
function cookieValue(header, name) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
/* same gate as the v38 visit counter */
function gate(request) {
  if (request.method !== "POST") return false;
  if (cookieValue(request.headers.get("Cookie"), "sr_internal") === "1") return false;
  if (isLikelyBot(request.headers.get("User-Agent"))) return false;
  const sfs = request.headers.get("Sec-Fetch-Site");
  if (sfs && sfs !== "same-origin") return false;
  if (Number(request.headers.get("Content-Length") || 0) > 512) return false;
  return true;
}
export function sourceFields(body, selfHost) {
  if (!body || (body.f !== 1 && body.f !== "1")) return null;
  let ref = cleanHost(body.r);
  const self = cleanHost(selfHost || "");
  if (ref && self && (ref === self || ref.endsWith("." + self))) ref = "";
  return { src: cleanTag(body.us), med: cleanTag(body.um), camp: cleanTag(body.uc), ref };
}
export async function recordSourceD1(db, f, nowMs) {
  const day = etDate(nowMs);
  const [tot] = await db.batch([db.prepare("SELECT n FROM uv_day_sources WHERE day = ?1 AND src = '*' AND med = '' AND camp = '' AND ref = ''").bind(day)]);
  if ((Number(((tot.results || [])[0] || {}).n) || 0) >= SOURCE_DAILY_CEILING) return { ok: false, capped: true };
  const up = `INSERT INTO uv_day_sources (day, src, med, camp, ref, n) VALUES (?1, ?2, ?3, ?4, ?5, 1)
      ON CONFLICT(day, src, med, camp, ref) DO UPDATE SET n = n + 1`;
  const s = [db.prepare(up).bind(day, f.src, f.med, f.camp, f.ref), db.prepare(up).bind(day, "*", "", "", "")];
  if (Math.random() < 0.001) s.push(db.prepare("DELETE FROM uv_day_sources WHERE day < ?1").bind(etDate(nowMs - KEEP_DAYS * DAY_MS)));
  await db.batch(s);
  return { ok: true, day };
}
/* /api/visit in v39: read the body once, count the page view with the unchanged v38 handler, then the source. */
export async function handleVisitV39(request, env, ctx, handleVisitD1, opts = {}) {
  if (request.method !== "POST") return handleVisitD1(request, env, ctx, opts);
  let text = "";
  try { text = (await request.text()).slice(0, 4096); } catch { text = ""; }
  const fwd = new Request(request.url, { method: "POST", headers: request.headers, body: text });
  const res = await handleVisitD1(fwd, env, ctx, opts);
  const db = countersDb(env);
  if (!db || !gate(request)) return res;
  let body = null;
  try { body = JSON.parse(text.slice(0, 512) || "{}"); } catch { return res; }
  if (!body || sanitizePath(body.p || body.path) == null) return res;
  const f = sourceFields(body, new URL(request.url).hostname);
  if (!f) return res;
  const task = recordSourceD1(db, f, opts.nowMs || Date.now()).catch((e) => console.error("uv_src_error", e && e.message));
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
  return res;
}
const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
export async function sourcesAdmin(request, env, nowMs = Date.now()) {
  if (request.method !== "GET") return json(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return json(auth.status, { error: auth.error });
  const days = Math.max(1, Math.min(90, parseInt(new URL(request.url).searchParams.get("days") || "7", 10) || 7));
  return json(200, await sourcesReport(countersDb(env), days, nowMs));
}
export async function sourcesReport(db, days = 7, nowMs = Date.now()) {
  const from = etDate(nowMs - (days - 1) * DAY_MS), to = etDate(nowMs);
  const out = { ok: true, version: SOURCES_VERSION, days, from, to, generatedAt: new Date(nowMs).toISOString(), total: 0, rows: [], bySource: [], byCampaign: [], byReferrer: [], tableMissing: false };
  if (!db) return { ...out, note: "No D1 binding (ACCOUNTS_DB / VISITS_DB)" };
  try {
    const [rows] = await db.batch([db.prepare("SELECT src, med, camp, ref, SUM(n) AS n FROM uv_day_sources WHERE day >= ?1 AND day <= ?2 GROUP BY src, med, camp, ref ORDER BY n DESC").bind(from, to)]);
    const add = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
    const bs = new Map(), bc = new Map(), br = new Map();
    for (const r of rows.results || []) {
      const n = Number(r.n) || 0;
      if (r.src === "*") { out.total += n; continue; }
      out.rows.push({ utm_source: r.src, utm_medium: r.med, utm_campaign: r.camp, referrer: r.ref, visits: n });
      add(bs, r.src || "(none)", n); add(bc, r.camp ? (r.src || "(none)") + " / " + r.camp : "(none)", n); add(br, r.ref || (r.src ? "(tagged link, no referrer)" : "(direct or hidden)"), n);
    }
    const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([key, visits]) => ({ key, visits }));
    out.rows = out.rows.slice(0, 200); out.bySource = top(bs); out.byCampaign = top(bc); out.byReferrer = top(br);
  } catch (e) {
    console.error("uv_src_read_error", e && e.message);
    out.tableMissing = true; out.note = "uv_day_sources table not found: apply migrations/0004_visit_sources_v39.sql";
  }
  return out;
}
