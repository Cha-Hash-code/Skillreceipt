/* SkillReceipt v36: live job openings for roadmaps and /jobs-openings.
   GET /api/jobs?source=usajobs|adzuna&q=<job title>&l=<city, state or ZIP (optional)>
   - USAJOBS Search API: headers Authorization-Key (env USAJOBS_API_KEY) and User-Agent (env USAJOBS_EMAIL).
   - Adzuna API (country us): env ADZUNA_APP_ID + ADZUNA_APP_KEY.
   Keys are read only from Cloudflare env secrets; they are never echoed, logged or sent to the browser.
   Responses (including "no results") are cached in ENTITLEMENTS_KV for JOBS_CACHE_HOURS (default 12) per
   source + normalized query + location, plus the Cloudflare edge cache, so repeated views cost no API call.
   Adzuna calls are capped per UTC day by ADZUNA_DAILY_LIMIT (default 20) to protect a small trial quota;
   USAJOBS by USAJOBS_DAILY_LIMIT (default 500). When a key is missing, the API errors, or a cap/quota is hit,
   the route returns {ok:false, reason} with HTTP 200 and the site shows only its prefilled search links.
   Automated user agents never trigger an upstream call (they only get cached data). */

export const JOBS_API_VERSION = "v36";
const MAX_Q = 80, MAX_L = 60, PER_SOURCE = 5;
const BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|lighthouse|pingdom|uptime/i;

function json(status, obj, maxAge) {
  return new Response(JSON.stringify(obj), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    "X-Content-Type-Options": "nosniff"
  } });
}
function clean(s, max) { return String(s || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max); }
function stripTags(s) { return String(s || "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim(); }
function httpsUrl(u) { try { const x = new URL(String(u || "")); return x.protocol === "https:" ? x.toString() : ""; } catch { return ""; } }
function money(n) { const v = Number(n); return isFinite(v) && v > 0 ? "$" + Math.round(v).toLocaleString("en-US") : ""; }
function payRange(min, max, per) {
  const a = money(min), b = money(max);
  if (!a && !b) return "";
  const r = a && b && a !== b ? `${a}–${b}` : (a || b);
  return per ? `${r} ${per}` : r;
}
const USA_INTERVAL = { PA: "per year", PH: "per hour", PM: "per month", BW: "every two weeks", WC: "", PD: "per day" };

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}
function hours(env) { const h = Number(env.JOBS_CACHE_HOURS); return isFinite(h) && h >= 1 && h <= 48 ? h : 12; }
function dayKey() { return new Date().toISOString().slice(0, 10); }

async function underCap(env, source) {
  const kv = env.ENTITLEMENTS_KV; if (!kv) return true;
  const lim = Number(source === "adzuna" ? (env.ADZUNA_DAILY_LIMIT ?? 20) : (env.USAJOBS_DAILY_LIMIT ?? 500));
  if (!(lim > 0)) return false;
  const k = `jobs:calls:${source}:${dayKey()}`;
  const n = Number(await kv.get(k)) || 0;
  if (n >= lim) return false;
  await kv.put(k, String(n + 1), { expirationTtl: 172800 });
  return true;
}

async function callUsajobs(env, q, l) {
  const u = new URL("https://data.usajobs.gov/api/Search");
  u.searchParams.set("Keyword", q);
  if (l) u.searchParams.set("LocationName", l);
  u.searchParams.set("ResultsPerPage", String(PER_SOURCE));
  u.searchParams.set("SortField", "OpenDate"); u.searchParams.set("SortDirection", "Desc");
  const res = await fetch(u.toString(), { headers: { "Host": "data.usajobs.gov", "User-Agent": env.USAJOBS_EMAIL, "Authorization-Key": env.USAJOBS_API_KEY, "Accept": "application/json" } });
  if (res.status === 401 || res.status === 403) return { ok: false, reason: "auth" };
  if (res.status === 429) return { ok: false, reason: "quota" };
  if (!res.ok) return { ok: false, reason: "upstream" };
  const data = await res.json();
  const items = (data && data.SearchResult && data.SearchResult.SearchResultItems) || [];
  const results = items.slice(0, PER_SOURCE).map((it) => {
    const m = it.MatchedObjectDescriptor || {};
    const rem = (m.PositionRemuneration || [])[0] || {};
    return {
      title: clean(m.PositionTitle, 140),
      org: clean(m.OrganizationName || m.DepartmentName, 120),
      loc: clean(m.PositionLocationDisplay, 120),
      pay: payRange(rem.MinimumRange, rem.MaximumRange, USA_INTERVAL[rem.RateIntervalCode] || ""),
      url: httpsUrl(m.PositionURI || (m.ApplyURI || [])[0]),
      posted: clean(m.PublicationStartDate, 30),
      closes: clean(m.ApplicationCloseDate, 30)
    };
  }).filter((x) => x.title && x.url);
  return { ok: true, results, total: Number(data && data.SearchResult && data.SearchResult.SearchResultCountAll) || results.length };
}

async function callAdzuna(env, q, l) {
  const u = new URL("https://api.adzuna.com/v1/api/jobs/us/search/1");
  u.searchParams.set("app_id", env.ADZUNA_APP_ID);
  u.searchParams.set("app_key", env.ADZUNA_APP_KEY);
  u.searchParams.set("results_per_page", String(PER_SOURCE));
  u.searchParams.set("what", q);
  if (l) u.searchParams.set("where", l);
  u.searchParams.set("content-type", "application/json");
  const res = await fetch(u.toString(), { headers: { "Accept": "application/json" } });
  if (res.status === 401 || res.status === 403) return { ok: false, reason: "auth" };
  if (res.status === 429) return { ok: false, reason: "quota" };
  if (!res.ok) return { ok: false, reason: "upstream" };
  const data = await res.json();
  const results = ((data && data.results) || []).slice(0, PER_SOURCE).map((r) => ({
    title: clean(stripTags(r.title), 140),
    org: clean(r.company && r.company.display_name, 120),
    loc: clean(r.location && r.location.display_name, 120),
    pay: r.salary_is_predicted === "1" || r.salary_is_predicted === 1 ? "" : payRange(r.salary_min, r.salary_max, "per year"),
    url: httpsUrl(r.redirect_url),
    posted: clean(r.created, 30),
    closes: ""
  })).filter((x) => x.title && x.url);
  return { ok: true, results, total: Number(data && data.count) || results.length };
}

export async function handleJobs(request, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { ok: false, reason: "method" });
  const url = new URL(request.url);
  const source = url.searchParams.get("source");
  if (source !== "usajobs" && source !== "adzuna") return json(400, { ok: false, reason: "source" });
  const q = clean(url.searchParams.get("q"), MAX_Q);
  const l = clean(url.searchParams.get("l"), MAX_L);
  if (q.length < 2) return json(400, { ok: false, reason: "query" });
  const configured = source === "usajobs" ? !!(env.USAJOBS_API_KEY && env.USAJOBS_EMAIL) : !!(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY);
  if (!configured) return json(200, { ok: false, source, reason: "not_configured", version: JOBS_API_VERSION }, 300);

  const norm = `${source}|${q.toLowerCase()}|${l.toLowerCase()}`;
  const key = `jobs:v36:${await sha(norm)}`;
  const ttl = Math.round(hours(env) * 3600);
  const edge = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const edgeKey = new Request(`https://jobs-cache.skillreceipt.internal/${key}`);
  if (edge) { const hit = await edge.match(edgeKey); if (hit) return hit; }
  const kv = env.ENTITLEMENTS_KV;
  if (kv) {
    const cached = await kv.get(key);
    if (cached) {
      const res = new Response(cached, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Jobs-Cache": "kv" } });
      if (edge && ctx && ctx.waitUntil) ctx.waitUntil(edge.put(edgeKey, new Response(cached, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${ttl}` } })));
      return res;
    }
  }
  if (BOT_RE.test(request.headers.get("User-Agent") || "")) return json(200, { ok: false, source, reason: "not_cached" }, 600);
  if (!(await underCap(env, source))) return json(200, { ok: false, source, reason: "daily_cap" }, 600);

  let out;
  try { out = source === "usajobs" ? await callUsajobs(env, q, l) : await callAdzuna(env, q, l); }
  catch { out = { ok: false, reason: "upstream" }; }
  if (!out.ok) {
    /* short negative cache so a failing or exhausted API is not hammered */
    const body = JSON.stringify({ ok: false, source, reason: out.reason, version: JOBS_API_VERSION });
    if (kv) await kv.put(key, body, { expirationTtl: out.reason === "quota" ? 3600 : 900 });
    return json(200, JSON.parse(body), 300);
  }
  const body = JSON.stringify({ ok: true, source, q, l, results: out.results, total: out.total, fetchedAt: new Date().toISOString(), version: JOBS_API_VERSION });
  if (kv) await kv.put(key, body, { expirationTtl: ttl });
  if (edge && ctx && ctx.waitUntil) ctx.waitUntil(edge.put(edgeKey, new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${ttl}` } })));
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Jobs-Cache": "miss" } });
}
