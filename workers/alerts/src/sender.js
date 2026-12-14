/* SkillReceipt alerts sender (separate Cloudflare Worker with a Cron Trigger; Pages has no cron).
   Sends ONLY informational email: job-alert digests (USAJOBS openings matching the roles a member confirmed)
   and certification/license reminders the member opted into. Every email is built by the v37 templates and
   checked by assertInformational() (no affiliate links, promos, upsells or newsletter content; one-click
   unsubscribe headers + body link; links only to skillreceipt.com and usajobs.gov).

   Budget: Resend Free = 100 emails/day and 3,000/month (shared with sign-in emails from the site). The sender counts
   rows in email_log (the v38 site logs every sign-in/confirm send too) and never goes past
   min(DAILY_EMAIL_BUDGET, min(RESEND_DAILY_CAP, 90) - RESERVE_FOR_SITE - all sent today,
       min(RESEND_MONTHLY_CAP, 2700) - RESERVE_FOR_SITE_MONTH - all sent this month, PER_RUN_MAX).
   Whatever does not fit is "deferred" and picked up by a later hourly run (nothing is dropped).
   Workers Free: 50 external subrequests and 10 ms CPU per cron run, so each run does at most MAX_SEARCHES_PER_RUN
   USAJOBS calls (results cached in D1 job_cache for JOB_CACHE_HOURS) and ONE Resend batch call (<= 100 emails).

   DRY_RUN="true" (the default in wrangler.toml): builds and checks every email, calls USAJOBS, but sends nothing
   and writes nothing except job_cache, and returns/prints a summary.

   TEST_ONLY_EMAIL: when set to a single valid address, only that address can be sent (used for a controlled live
   test). Blank or unset = no filter. A malformed value is fail-closed: send nothing.

   v38 (MAR-55): also sends application-tracker follow-up reminders (a follow-up date the member set on a tracked
   application; same "reminder emails" opt-in and one-click unsubscribe as renewal reminders). D1 work is done in a
   fixed number of queries per run (Workers Free allows 50 D1 queries per invocation; a db.batch() counts as one):
   suppressions are joined in SQL, already-sent refs and the job cache are loaded once, and every write goes into a
   batch. Reminder/follow-up refs are kept 400 days so a 365-day lead reminder can never repeat.

   v42: USAJOBS keyword results are title-filtered so a digest only includes jobs whose title shares meaningful
   role words with the subscriber's role (stopwords and parentheticals ignored). If nothing remains, no email is sent.

   v45: isPlus() also honors referral free time from D1 users.comp_until (a future date) and users.comp_lifetime,
   matching referrals-v40 compFor / plusStatusWithComp, so Comp Plus members with freq=daily get daily digests.
   When a Plus subscription has interns=true, a second USAJOBS search with HiringPath=student;graduates is run
   (same key, job cache, and MAX_SEARCHES_PER_RUN budget). HiringPath results are exempt from the weak-token
   title rule (parentheticals kept) but still need a role word. Digests add an "Internships & Pathways" section.
   No email is sent when both sections are empty. Resend caps are unchanged (hard ceilings 90/day and 2,700/month). */
import { alertDigestEmail, reminderEmail, trackerFollowUpEmail } from "./email-templates-v45.js";
import { assertInformational } from "../../unlock/src/email-policy-v37.js";

export const SENDER_VERSION = "v45";
const DAY = 86400000, HOUR = 3600000;
const enc = new TextEncoder();
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : d; };
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function b64url(bytes) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
/* Same signature as accounts-v38 unsubscribeSig(): HMAC(ENTITLEMENT_SIGNING_SECRET, "unsub:"+uid), 32 chars. */
export async function unsubUrl(env, uid, kind) {
  const sig = b64url(await hmac(String(env.ENTITLEMENT_SIGNING_SECRET), "unsub:" + uid)).slice(0, 32);
  return `${site(env)}/api/email/unsubscribe?u=${encodeURIComponent(uid)}&s=${sig}${kind === "reminders" ? "&k=reminders" : ""}`;
}
const site = (env) => String(env.SITE_URL || "https://skillreceipt.com").replace(/\/+$/, "");

/* Paid Plus: same rule as the site (ENTITLEMENTS_KV "ent:<email>", read only). */
export function entIsPlus(ent, now) {
  if (!ent) return false;
  if (ent.status === "active" || ent.status === "trialing" || ent.status === "canceled") return !ent.currentPeriodEnd || ent.currentPeriodEnd > now;
  return false;
}
/* Referral comp Plus: same rule as referrals-v40 compFor (users.comp_lifetime, or users.comp_until in the future). */
export function compIsPlus(user, now) {
  if (!user) return false;
  if (user.comp_lifetime) return true;
  const until = Number(user.comp_until);
  return Number.isFinite(until) && until > now;
}
/* Plus = paid KV entitlement OR referral comp on the already-loaded users row (no extra D1 query). */
export async function isPlus(env, email, now, userRow) {
  if (compIsPlus(userRow, now)) return true;
  if (!env.ENTITLEMENTS_KV) return false;
  const ent = parse(await env.ENTITLEMENTS_KV.get(`ent:${String(email).trim().toLowerCase()}`), null);
  return entIsPlus(ent, now);
}

/* ---------- title filter (v42): USAJOBS Keyword search is loose; keep jobs that share meaningful role words. ---------- */
const TITLE_STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "for", "to", "in", "on", "at", "by", "from", "with", "as", "is", "are",
  "be", "this", "that", "its", "via", "per", "vs", "job", "jobs", "position", "positions", "opening", "openings",
  "vacancy", "vacancies", "role", "roles", "series", "grade", "gs", "wg", "temp", "temporary", "perm", "permanent",
  "ft", "pt", "full", "part", "time", "shift", "multiple", "various", "us", "usa", "federal", "term"
]);
/* Common title nouns that are too generic to count as a meaningful match on their own. */
const TITLE_WEAK = new Set([
  "specialist", "specialists", "technician", "technicians", "analyst", "analysts", "officer", "officers",
  "assistant", "assistants", "associate", "associates", "manager", "managers", "supervisor", "supervisors",
  "coordinator", "coordinators", "director", "directors", "clerk", "clerks", "intern", "interns", "apprentice",
  "apprentices", "trainee", "trainees", "aide", "aides", "worker", "workers", "representative", "representatives",
  "consultant", "consultants", "advisor", "advisors", "adviser", "advisers", "lead", "leads", "senior", "junior",
  "principal", "staff", "i", "ii", "iii", "iv", "v", "vi", "level", "entry"
]);

function stemToken(w) {
  if (w.length >= 4 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** Tokens from a job or role title: drop parentheticals (unless keepParens) and stopwords, lowercase, light plural stem. */
export function roleTitleTokens(text, { keepWeak = true, keepParens = false } = {}) {
  const stripped = keepParens ? String(text || "") : String(text || "").replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");
  const out = [];
  const seen = new Set();
  for (const raw of stripped.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || TITLE_STOPWORDS.has(raw)) continue;
    const w = stemToken(raw);
    if (w.length < 2 || TITLE_STOPWORDS.has(w)) continue;
    if (!keepWeak && TITLE_WEAK.has(w)) continue;
    if (seen.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

/** True when the USAJOBS title shares at least one meaningful (non-generic) word with the saved role.
    If the role has only generic words (e.g. just "Specialist"), any shared token is enough. */
export function titleMatchesRole(jobTitle, role, { internPath = false } = {}) {
  /* HiringPath (intern/Pathways) results: keep parentheticals so "Student Trainee (IT)" still has a role word.
     Weak-token titles like Intern/Trainee are allowed, but a role word is still required. */
  const allOpts = { keepWeak: true, keepParens: internPath };
  const roleAll = roleTitleTokens(role, allOpts);
  const jobAll = new Set(roleTitleTokens(jobTitle, allOpts));
  if (!roleAll.length || !jobAll.size) return false;
  const roleStrong = roleTitleTokens(role, { keepWeak: false, keepParens: internPath });
  const check = roleStrong.length ? roleStrong : roleAll;
  return check.some((w) => jobAll.has(w));
}

export function filterJobsByRoles(jobs, roles, { internPath = false } = {}) {
  const titles = (roles || []).map((r) => (typeof r === "string" ? r : r && r.t)).filter(Boolean);
  return (jobs || []).filter((j) => titles.some((t) => titleMatchesRole(j.title, t, { internPath })));
}

/* Temporary test allowlist. mode "off" = no filter; "on" = only this lowercase address;
   "invalid" = var is set but not a single simple email, so send nothing. */
export function parseTestOnlyEmail(env) {
  if (env.TEST_ONLY_EMAIL == null) return { mode: "off" };
  const s = String(env.TEST_ONLY_EMAIL).trim().toLowerCase();
  if (!s) return { mode: "off" };
  if (!/^[a-z0-9._%+\-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) return { mode: "invalid" };
  return { mode: "on", email: s };
}

/* Counts only: never log the search query text in a way that could include an address. */
function noteUsajobs(st, jobs, cached, ok) {
  if (!st.usajobs) st.usajobs = [];
  st.usajobs.push({ jobs: Number(jobs) || 0, cached: !!cached, ok: !!ok });
}

/* ---------- USAJOBS (cached in D1; the cache is loaded once per run) ---------- */
function httpsUsajobs(u) { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)usajobs\.gov$/i.test(x.hostname) ? x.toString() : ""; } catch { return ""; } }
const clean = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
function fmtDate(s) { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
export const INTERN_HIRING_PATH = "student;graduates";
async function searchUsajobs(env, role, loc, st, { hiringPath } = {}) {
  const qkey = `${role.toLowerCase()}|${(loc || "").toLowerCase()}${hiringPath ? `|hp:${String(hiringPath).toLowerCase()}` : ""}`;
  if (st.memo.has(qkey)) { const cached = st.memo.get(qkey); noteUsajobs(st, cached ? cached.length : 0, true, true); return cached; }
  if (st.searches >= num(env.MAX_SEARCHES_PER_RUN, 20)) { noteUsajobs(st, 0, false, false); return null; } /* try again next run */
  st.searches++;
  const u = new URL("https://data.usajobs.gov/api/Search");
  u.searchParams.set("Keyword", role);
  if (loc) u.searchParams.set("LocationName", loc);
  if (hiringPath) u.searchParams.set("HiringPath", hiringPath);
  u.searchParams.set("ResultsPerPage", "10"); u.searchParams.set("SortField", "OpenDate"); u.searchParams.set("SortDirection", "Desc");
  u.searchParams.set("DatePosted", String(num(env.USAJOBS_DATE_POSTED_DAYS, 14)));
  let res;
  try { res = await fetch(u.toString(), { headers: { "Host": "data.usajobs.gov", "User-Agent": env.USAJOBS_EMAIL, "Authorization-Key": env.USAJOBS_API_KEY, "Accept": "application/json" } }); }
  catch { st.errors.push("usajobs_network"); noteUsajobs(st, 0, false, false); return null; }
  if (!res.ok) { st.errors.push("usajobs_" + res.status); noteUsajobs(st, 0, false, false); return null; }
  const data = await res.json().catch(() => null);
  const items = (data && data.SearchResult && data.SearchResult.SearchResultItems) || [];
  const results = items.map((it) => {
    const m = it.MatchedObjectDescriptor || {};
    return { id: clean(it.MatchedObjectId || m.PositionID, 40), title: clean(m.PositionTitle, 140), org: clean(m.OrganizationName || m.DepartmentName, 100), loc: clean(m.PositionLocationDisplay, 100), url: httpsUsajobs(m.PositionURI), closes: fmtDate(m.ApplicationCloseDate) };
  }).filter((x) => x.id && x.title && x.url);
  st.cacheWrites.push(env.ACCOUNTS_DB.prepare("INSERT INTO job_cache (qkey, results, fetched_at) VALUES (?1, ?2, ?3) ON CONFLICT(qkey) DO UPDATE SET results = excluded.results, fetched_at = excluded.fetched_at")
    .bind(qkey, JSON.stringify(results), st.now));
  st.memo.set(qkey, results);
  noteUsajobs(st, results.length, false, true);
  return results;
}

/* ---------- budget (one query) ---------- */
/* Resend Free: 100 emails/day and 3,000/month, shared with the site's sign-in and confirmation emails (which the
   site logs in email_log from v38 on). Hard ceilings live in code so a mistyped var can never plan past them. */
export const HARD_DAILY_CEILING = 90;     /* all SkillReceipt email in a UTC day, site + sender (Resend cap 100) */
export const HARD_MONTHLY_CEILING = 2700; /* all SkillReceipt email in a UTC month (Resend cap 3,000) */
const SENDER_KINDS = "('alert_digest','reminder','followup')";
export async function budgetFor(env, now) {
  const day = utcDay(now), month = day.slice(0, 7) + "-01";
  const r = await env.ACCOUNTS_DB.prepare(`SELECT COALESCE(SUM(CASE WHEN day = ?1 THEN 1 ELSE 0 END), 0) AS n,
      COALESCE(SUM(CASE WHEN day = ?1 AND kind IN ${SENDER_KINDS} THEN 1 ELSE 0 END), 0) AS mine, COUNT(*) AS m
      FROM email_log WHERE day >= ?2 AND day <= ?1 AND status = 'sent'`).bind(day, month).first();
  const all = Number(r && r.n) || 0, mine = Number(r && r.mine) || 0, monthAll = Number(r && r.m) || 0;
  const cap = Math.min(num(env.RESEND_DAILY_CAP, 100), HARD_DAILY_CEILING), reserve = num(env.RESERVE_FOR_SITE, 30);
  const mcap = Math.min(num(env.RESEND_MONTHLY_CAP, 3000), HARD_MONTHLY_CEILING), mreserve = num(env.RESERVE_FOR_SITE_MONTH, 300);
  const daily = num(env.DAILY_EMAIL_BUDGET, 50), perRun = Math.min(num(env.PER_RUN_MAX, 25), 100);
  return { day, sentToday: all, senderToday: mine, sentThisMonth: monthAll,
    left: Math.max(0, Math.min(daily - mine, cap - reserve - all, mcap - mreserve - monthAll, perRun)) };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_LABEL = { saved: "Saved", applied: "Applied", interview: "Interviewing", offer: "Offer" };

/* Counts-only log line for cron. Never include recipient addresses, message bodies, or secrets. */
export function senderLogLine(s, ms, errName) {
  const emailsQueued = Array.isArray(s && s.emails) ? s.emails.length : Number(s && s.emails) || 0;
  return "sr-sender " + JSON.stringify({
    msg: errName ? "sr-sender error" : "sr-sender run",
    version: (s && s.version) || SENDER_VERSION,
    dryRun: !!(s && s.dryRun),
    testFilter: (s && s.testFilter) || "no",
    candidates: (s && s.candidates) || {},
    skipped: (s && s.skipped) || {},
    titleFilter: (s && s.titleFilter) || {},
    usajobs: (s && s.usajobs) || [],
    queued: { reminders: (s && s.reminders) || 0, followups: (s && s.followups) || 0, digests: (s && s.digests) || 0, emails: emailsQueued, sent: (s && s.sent) || 0, deferred: (s && s.deferred) || 0 },
    resend: (s && s.resend) || { attempted: false },
    errors: (s && s.errors) || [],
    budgetLeft: s && s.budget ? s.budget.left : undefined,
    ms, ...(errName ? { err: errName } : {})
  });
}

/* ---------- main ---------- */
export async function runSender(env, { now = Date.now(), dryRun } = {}) {
  const dry = dryRun !== undefined ? !!dryRun : String(env.DRY_RUN ?? "true").toLowerCase() !== "false";
  const db = env.ACCOUNTS_DB;
  const st = { now, memo: new Map(), searches: 0, errors: [], cacheWrites: [], usajobs: [] };
  const summary = { version: SENDER_VERSION, dryRun: dry, at: new Date(now).toISOString(), reminders: 0, followups: 0, digests: 0, deferred: 0, skipped: {}, errors: st.errors, emails: [], titleFilter: { kept: 0, dropped: 0 } };
  const skip = (k) => { summary.skipped[k] = (summary.skipped[k] || 0) + 1; };
  if (!db) { st.errors.push("no_ACCOUNTS_DB"); return summary; }
  if (!env.ENTITLEMENT_SIGNING_SECRET) { st.errors.push("no_ENTITLEMENT_SIGNING_SECRET"); return summary; }
  if (!dry && !env.RESEND_API_KEY) { st.errors.push("no_RESEND_API_KEY"); return summary; }
  if (!dry && (!env.ACCOUNTS_FROM_EMAIL || /REPLACE_WITH/.test(env.ACCOUNTS_FROM_EMAIL))) { st.errors.push("ACCOUNTS_FROM_EMAIL_not_set"); return summary; }
  const b = await budgetFor(env, now);
  summary.budget = b;
  let left = b.left;
  const out = []; /* { msg, to, after: [stmts], ref, uid, kind } */
  const today = utcDay(now);
  const plusCache = new Map();
  const plusFor = async (uid, email, userRow) => { if (!plusCache.has(uid)) plusCache.set(uid, await isPlus(env, email, now, userRow)); return plusCache.get(uid); };
  /* refs already sent: reminders/follow-ups (kept 400 days) and today's digests. One query. */
  const sent = new Set(((await db.prepare("SELECT ref FROM email_log WHERE ref IS NOT NULL AND (kind IN ('reminder','followup') OR day = ?1)").bind(today).all()).results || []).map((r) => r.ref));
  /* Anything that wanted an email but did not fit today's budget is counted as deferred (it is picked up next run). */
  const take = () => { if (left > 0) { left--; return true; } summary.deferred++; return false; };
  const testOnly = parseTestOnlyEmail(env);
  if (testOnly.mode === "invalid") st.errors.push("TEST_ONLY_EMAIL_invalid");
  const allow = (email) => {
    if (testOnly.mode === "off") return true;
    if (testOnly.mode === "invalid") return false;
    return String(email || "").trim().toLowerCase() === testOnly.email;
  };
  summary.testFilter = testOnly.mode === "on" ? "yes" : testOnly.mode === "invalid" ? "invalid" : "no";
  summary.candidates = { reminders: 0, followups: 0, digests: 0 };
  summary.usajobs = st.usajobs;
  summary.resend = { attempted: false };

  /* 1) Renewal reminders (time-sensitive). Plus only, opted in, due within each reminder's lead window. */
  {
    const rows = (await db.prepare(
      `SELECT r.user_id, r.id, r.title, r.due_date, r.data, u.email, u.comp_until, u.comp_lifetime, (s.email IS NOT NULL) AS supp FROM reminders r
         JOIN alert_subscriptions a ON a.user_id = r.user_id JOIN users u ON u.id = r.user_id
         LEFT JOIN email_suppressions s ON s.email = u.email
        WHERE a.reminder_emails = 1 AND r.due_date IS NOT NULL AND r.due_date >= ?1 AND r.due_date <= ?2
        ORDER BY r.due_date LIMIT 300`).bind(today, utcDay(now + 366 * DAY)).all()).results || [];
    summary.candidates.reminders = rows.length;
    for (const r of rows) {
      const daysLeft = Math.round((Date.parse(r.due_date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / DAY);
      const lead = Math.min(365, Math.max(1, num(parse(r.data, {}).leadDays, 30)));
      /* two touches: when the lead window opens, and the day before */
      const stage = daysLeft <= 1 ? 1 : daysLeft <= lead ? lead : 0;
      if (!stage) continue;
      const ref = `rem:${r.user_id}:${r.id}:${r.due_date}:${stage}`;
      if (sent.has(ref)) continue;
      if (!allow(r.email)) { skip("test_only"); continue; }
      if (!(await plusFor(r.user_id, r.email, r))) { skip("reminder_not_plus"); continue; }
      if (r.supp) { skip("suppressed"); continue; }
      if (!take()) continue;
      const msg = reminderEmail(env, { title: r.title, due: fmtDate(r.due_date + "T00:00:00Z"), manageUrl: `${site(env)}/account.html#reminders`, unsubUrl: await unsubUrl(env, r.user_id, "reminders") });
      try { assertInformational(msg, env); } catch (e) { st.errors.push("policy:" + e.message); left++; continue; }
      sent.add(ref);
      out.push({ msg, to: r.email, ref, uid: r.user_id, kind: "reminder", after: [] });
      summary.reminders++;
    }
  }

  /* 2) Application-tracker follow-ups: the member set a follow-up date (data.f, YYYY-MM-DD) on a tracked application.
        Sent once, on that date (or up to 3 days late if the budget deferred it). Plus only, same opt-in as reminders. */
  {
    const rows = (await db.prepare(
      `SELECT t.user_id, t.id, t.status, t.data, json_extract(t.data, '$.f') AS fu, u.email, u.comp_until, u.comp_lifetime, (s.email IS NOT NULL) AS supp FROM tracker_items t
         JOIN alert_subscriptions a ON a.user_id = t.user_id JOIN users u ON u.id = t.user_id
         LEFT JOIN email_suppressions s ON s.email = u.email
        WHERE a.reminder_emails = 1 AND json_extract(t.data, '$.f') >= ?1 AND json_extract(t.data, '$.f') <= ?2 AND COALESCE(t.status, '') <> 'offer'
        ORDER BY fu LIMIT 300`).bind(utcDay(now - 3 * DAY), today).all()).results || [];
    summary.candidates.followups = rows.length;
    for (const t of rows) {
      if (!DATE_RE.test(String(t.fu || ""))) continue;
      const ref = `fu:${t.user_id}:${t.id}:${t.fu}`;
      if (sent.has(ref)) continue;
      if (!allow(t.email)) { skip("test_only"); continue; }
      if (!(await plusFor(t.user_id, t.email, t))) { skip("followup_not_plus"); continue; }
      if (t.supp) { skip("suppressed"); continue; }
      if (!take()) continue;
      const d = parse(t.data, {});
      const msg = trackerFollowUpEmail(env, { title: clean(d.t, 120) || "Tracked application", employer: clean(d.c, 80), status: STATUS_LABEL[t.status] || "Saved", date: fmtDate(t.fu + "T00:00:00Z"), manageUrl: `${site(env)}/account.html#tracker`, unsubUrl: await unsubUrl(env, t.user_id, "reminders") });
      try { assertInformational(msg, env); } catch (e) { st.errors.push("policy:" + e.message); left++; continue; }
      sent.add(ref);
      out.push({ msg, to: t.email, ref, uid: t.user_id, kind: "followup", after: [] });
      summary.followups++;
    }
  }

  /* 3) Job-alert digests: confirmed subscriptions that are due. Free accounts: 1 role, weekly. */
  if (left > 0) {
    const rows = (await db.prepare(
      `SELECT a.*, u.email, u.comp_until, u.comp_lifetime, (s.email IS NOT NULL) AS supp FROM alert_subscriptions a JOIN users u ON u.id = a.user_id
         LEFT JOIN email_suppressions s ON s.email = u.email
        WHERE a.status = 'confirmed' AND (a.last_checked_at IS NULL OR a.last_checked_at < ?1)
        ORDER BY COALESCE(a.last_checked_at, 0) LIMIT ?2`).bind(now - 20 * HOUR, Math.max(left * 3, 10)).all()).results || [];
    summary.candidates.digests = rows.length;
    /* fresh USAJOBS results already cached in D1: one query */
    for (const c of ((await db.prepare("SELECT qkey, results FROM job_cache WHERE fetched_at > ?1").bind(now - num(env.JOB_CACHE_HOURS, 12) * HOUR).all()).results || []))
      st.memo.set(c.qkey, parse(c.results, []));
    const checkedUpdates = [];
    for (const a of rows) {
      if (left <= 0) { summary.deferred++; continue; }
      const ref = `dig:${a.user_id}:${today}`;
      if (sent.has(ref)) { skip("already_sent_today"); continue; }
      if (!allow(a.email)) { skip("test_only"); continue; }
      const plus = await plusFor(a.user_id, a.email, a);
      const freq = plus && a.freq === "daily" ? "daily" : "weekly";
      const since = now - (freq === "daily" ? 20 * HOUR : 6.5 * DAY);
      if (a.last_checked_at && a.last_checked_at >= since) { skip("not_due"); continue; }
      const roles = parse(a.roles, []).filter((x) => x && x.t).slice(0, plus ? 10 : 1);
      if (!roles.length) { skip("no_roles"); continue; }
      if (a.supp) { skip("suppressed"); continue; }
      const locs = parse(a.locations, []).filter(Boolean);
      const loc = locs[0] && !/^remote$/i.test(locs[0]) ? locs[0] : "";
      const seen = new Set(parse(a.seen_jobs, []));
      const raw = []; const internRaw = []; let incomplete = false;
      const wantInterns = plus && !!a.interns;
      for (const role of roles) {
        const res = await searchUsajobs(env, role.t, loc, st);
        if (res === null) { incomplete = true; break; }
        for (const j of res) if (!seen.has(j.id) && !raw.some((f) => f.id === j.id)) raw.push(j);
      }
      if (!incomplete && wantInterns) {
        for (const role of roles) {
          const res = await searchUsajobs(env, role.t, loc, st, { hiringPath: INTERN_HIRING_PATH });
          if (res === null) { incomplete = true; break; }
          for (const j of res) if (!seen.has(j.id) && !raw.some((f) => f.id === j.id) && !internRaw.some((f) => f.id === j.id)) internRaw.push(j);
        }
      }
      if (incomplete) { skip("search_limit_next_run"); continue; }
      const fresh = filterJobsByRoles(raw, roles);
      const internFresh = wantInterns ? filterJobsByRoles(internRaw, roles, { internPath: true }) : [];
      summary.titleFilter.dropped += Math.max(0, raw.length - fresh.length) + Math.max(0, internRaw.length - internFresh.length);
      summary.titleFilter.kept += fresh.length + internFresh.length;
      if (!raw.length && !internRaw.length) { skip("no_new_jobs"); checkedUpdates.push(db.prepare("UPDATE alert_subscriptions SET last_checked_at = ?2 WHERE user_id = ?1").bind(a.user_id, now)); continue; }
      if (!fresh.length && !internFresh.length) { skip("title_filtered"); checkedUpdates.push(db.prepare("UPDATE alert_subscriptions SET last_checked_at = ?2 WHERE user_id = ?1").bind(a.user_id, now)); continue; } /* no empty emails */
      const jobs = fresh.slice(0, 10);
      const internJobs = internFresh.slice(0, 10);
      const msg = alertDigestEmail(env, { roles: roles.map((r) => r.t).join(", "), freq, jobs, internJobs, manageUrl: `${site(env)}/account.html#alerts`, unsubUrl: await unsubUrl(env, a.user_id, "alerts") });
      try { assertInformational(msg, env); } catch (e) { st.errors.push("policy:" + e.message); continue; }
      const newSeen = [...jobs.map((j) => j.id), ...internJobs.map((j) => j.id), ...seen].slice(0, 300);
      sent.add(ref); left--;
      out.push({ msg, to: a.email, ref, uid: a.user_id, kind: "alert_digest",
        after: [db.prepare("UPDATE alert_subscriptions SET last_checked_at = ?2, last_sent_at = ?2, seen_jobs = ?3 WHERE user_id = ?1").bind(a.user_id, now, JSON.stringify(newSeen))] });
      summary.digests++;
    }
    /* job cache (also in dry run) + "checked, nothing new" marks (real runs only): one batch */
    const pre = [...st.cacheWrites, ...(dry ? [] : checkedUpdates)];
    if (pre.length) await db.batch(pre);
  }

  /* Fail-closed: a malformed allowlist, or any recipient that slipped past the loop filters, must not send. */
  if (testOnly.mode === "invalid") out.length = 0;
  else if (testOnly.mode === "on") {
    for (let i = out.length - 1; i >= 0; i--) {
      if (String(out[i].to || "").trim().toLowerCase() !== testOnly.email) { out.splice(i, 1); skip("test_only"); }
    }
  }
  summary.emails = out.map((o) => ({ kind: o.kind, subject: o.msg.subject, to: o.to.replace(/^(.).*(@.*)$/, "$1***$2") }));
  if (dry || !out.length) return summary;

  /* 4) One Resend batch call (<= 100). Idempotency-Key makes a retried run within 24 h a no-op at Resend. */
  const from = env.ACCOUNTS_FROM_EMAIL;
  const payload = out.map((o) => ({ from, to: [o.to], subject: o.msg.subject, text: o.msg.text, headers: o.msg.headers || undefined }));
  const idem = "sr-" + b64url(await hmac(String(env.ENTITLEMENT_SIGNING_SECRET), out.map((o) => o.ref).join("|"))).slice(0, 40);
  let res;
  summary.resend = { attempted: true, ok: false, status: 0, ids: [] };
  try { res = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idem }, body: JSON.stringify(payload) }); }
  catch { st.errors.push("resend_network"); summary.resend.status = 0; return summary; }
  summary.resend.status = res.status;
  if (!res.ok) {
    st.errors.push("resend_" + res.status);
    await db.prepare("INSERT INTO email_log (user_id, kind, ref, day, status, created_at) VALUES (NULL, 'sender_error', NULL, ?1, 'error', ?2)").bind(today, now).run();
    return summary;
  }
  const ids = ((await res.json().catch(() => ({}))).data || []).map((d) => d && d.id).filter(Boolean).map((id) => String(id).slice(0, 80));
  summary.resend.ok = true;
  summary.resend.ids = ids;
  const stmts = [];
  out.forEach((o, i) => {
    stmts.push(db.prepare("INSERT OR IGNORE INTO email_log (user_id, kind, ref, day, status, provider_id, created_at) VALUES (?1, ?2, ?3, ?4, 'sent', ?5, ?6)").bind(o.uid, o.kind, o.ref, today, ids[i] || null, now));
    stmts.push(...o.after);
  });
  /* housekeeping: plain log rows 90 days; reminder/follow-up refs 400 days (so a long lead window never repeats); job cache 2 days */
  stmts.push(db.prepare("DELETE FROM email_log WHERE created_at < ?1 AND (ref IS NULL OR kind NOT IN ('reminder','followup'))").bind(now - 90 * DAY));
  stmts.push(db.prepare("DELETE FROM email_log WHERE created_at < ?1").bind(now - 400 * DAY));
  stmts.push(db.prepare("DELETE FROM job_cache WHERE fetched_at < ?1").bind(now - 2 * DAY));
  await db.batch(stmts);
  summary.sent = out.length;
  return summary;
}
