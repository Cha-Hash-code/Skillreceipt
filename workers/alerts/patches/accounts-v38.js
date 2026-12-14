/* SkillReceipt v38 member accounts (Cloudflare-native). v38 adds: reminderEmails opt-in (column reminder_emails,
   migration 0002), unsubscribe links with k=reminders, and an email_log row per send so the separate alerts-sender
   Worker can keep the shared Resend daily cap (100/day on the free plan). Needs migrations/0002_alerts_sender_v38.sql.
   v37 header follows. FEATURE-FLAGGED OFF until:
     env.ACCOUNTS_ENABLED === "true"  AND  a D1 binding named ACCOUNTS_DB  (schema: migrations/0001_accounts_v37.sql)
   Sign-in is passwordless: a one-time email link (15 min, single use, stored as a SHA-256 hash).
   Sessions: random 32-byte id in an HttpOnly, Secure, SameSite=Lax cookie "__Host-sr_sid" (30 days); only the hash is stored.
   Plus linking: the Stripe webhook already writes ENTITLEMENTS_KV "ent:<email>". Signing in with the same email
   returns a signed entitlement token in the existing format, so Plus unlocks on any device the member signs in on.
   Email: RESEND_API_KEY (Resend) or CF_EMAIL_API_TOKEN + CF_ACCOUNT_ID (Cloudflare Email Sending, Workers Paid).
   Secrets/vars used (names only, values live in Cloudflare): ACCOUNTS_ENABLED, ACCOUNTS_DB, ENTITLEMENTS_KV,
   ENTITLEMENT_SIGNING_SECRET, RESEND_API_KEY | CF_EMAIL_API_TOKEN + CF_ACCOUNT_ID, ACCOUNTS_FROM_EMAIL, SITE_URL,
   POSTAL_ADDRESS (optional; shown in the email footer only if set), ACCOUNTS_DEV_LINKS ("true" only in tests/local dev).
   Emails: all text comes from email-templates-v37.js and passes email-policy-v37.js (informational only, no
   affiliate links, promos, upsells or newsletter content) before any channel, including dev.
   Routes (all under /api/account and /api/email, so _routes.json is unchanged):
     GET    /api/account/config            {enabled, email}
     POST   /api/account/magic-link        {email, mode, name?, ageBand?, terms?, emailOptIn?, profile?}
     POST   /api/account/verify            {token}  -> sets session cookie, returns account
     GET    /api/account/me                account + data + plus
     PUT    /api/account/data              {profile?, saved?, tracker?, reminders?, alerts?}  (section replace)
     POST   /api/account/sign-out
     GET    /api/account/export            JSON download of everything we hold
     POST   /api/account/delete            {confirm: "DELETE"}
     GET    /api/account/reminders.ics     calendar file of all reminders
     POST   /api/account/alerts/confirm    {token}   (double opt-in link target)
     GET    /api/email/unsubscribe?u=&s=   confirmation page;  POST same URL = RFC 8058 one-click unsubscribe */
import { assertInformational } from "../../unlock/src/email-policy-v37.js";
import { signInEmail, alertsConfirmEmail } from "../../unlock/src/email-templates-v37.js";

export const ACCOUNTS_API_VERSION = "v38";

const SESSION_COOKIE = "__Host-sr_sid";
const SESSION_TTL_MS = 30 * 86400 * 1000;
const LINK_TTL_MS = 15 * 60 * 1000;
const CONFIRM_TTL_MS = 7 * 86400 * 1000;
const LINK_RATE_MS = 60 * 1000;
const ENT_TOKEN_TTL_S = 2592000;
const MAX_BODY = 262144;
const LIMITS = { saved: 200, tracker: 500, reminders: 200, roles: 10, locations: 5, item: 4096 };
const enc = new TextEncoder();

class AcctError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- small helpers ---------- */
const normEmail = (e) => String(e || "").trim().toLowerCase();
const validEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
function randomHex(n = 32) { const a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a); }
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function b64url(bytes) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function safeEq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const clip = (s, n) => (s == null ? null : String(s).slice(0, n));
function siteUrl(env, request) {
  const s = String(env.SITE_URL || "").replace(/\/+$/, "");
  return s || new URL(request.url).origin;
}
export function accountsEnabled(env) { return String(env.ACCOUNTS_ENABLED || "").toLowerCase() === "true" && !!env.ACCOUNTS_DB; }
function emailChannel(env) {
  if (env.RESEND_API_KEY) return "resend";
  if (env.CF_EMAIL_API_TOKEN && env.CF_ACCOUNT_ID) return "cloudflare_api";
  if (String(env.ACCOUNTS_DEV_LINKS || "").toLowerCase() === "true") return "dev";
  return null;
}

function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
}
async function readJson(request) {
  const ct = request.headers.get("Content-Type") || "";
  if (!ct.includes("application/json")) throw new AcctError(415, "Send JSON");
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_BODY) throw new AcctError(413, "Too much data");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new AcctError(413, "Too much data");
  try { const v = JSON.parse(text || "{}"); return v && typeof v === "object" ? v : {}; } catch { throw new AcctError(400, "Invalid JSON"); }
}
/* CSRF: state-changing calls must come from our own pages (same origin as the request or SITE_URL). */
function checkOrigin(request, env) {
  const o = request.headers.get("Origin");
  const ok = [new URL(request.url).origin, String(env.SITE_URL || "").replace(/\/+$/, "")].filter(Boolean);
  if (!o || !ok.includes(o)) throw new AcctError(403, "Cross-site request blocked");
}
function getCookie(request, name) {
  const c = request.headers.get("Cookie") || "";
  for (const part of c.split(/;\s*/)) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); }
  return "";
}
const sessionCookie = (id, maxAgeS) => `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeS}`;

async function rateLimit(db, key, ms, now) {
  const row = await db.prepare("SELECT until FROM rate_limits WHERE key = ?1").bind(key).first();
  if (row && row.until > now) return false;
  await db.prepare("INSERT INTO rate_limits (key, until) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET until = excluded.until").bind(key, now + ms).run();
  return true;
}

/* ---------- email ---------- */
/* v38: one email_log row per real send (no address stored) so the alerts-sender Worker can see today's total
   against the Resend daily cap. A missing table (migration 0002 not applied yet) never blocks sign-in. */
async function logSend(env, kind) {
  try {
    const now = Date.now();
    await env.ACCOUNTS_DB.prepare("INSERT INTO email_log (user_id, kind, ref, day, status, created_at) VALUES (NULL, ?1, NULL, ?2, 'sent', ?3)")
      .bind(String(kind || "other"), new Date(now).toISOString().slice(0, 10), now).run();
  } catch { /* logging is best effort */ }
}
async function sendEmail(env, msg) {
  assertInformational(msg, env); /* throws EmailPolicyError: nothing promotional can be sent */
  const ch = emailChannel(env);
  const from = env.ACCOUNTS_FROM_EMAIL || env.FROM_EMAIL || "SkillReceipt <hello@skillreceipt.com>";
  if (ch === "resend") {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, headers: msg.headers || undefined })
    });
    if (!r.ok) throw new AcctError(502, "We couldn't send the email. Try again in a minute.");
    await logSend(env, msg.kind);
    return { sent: true };
  }
  if (ch === "cloudflare_api") {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/email/sending/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CF_EMAIL_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: msg.to, from, subject: msg.subject, text: msg.text, headers: msg.headers || undefined })
    });
    if (!r.ok) throw new AcctError(502, "We couldn't send the email. Try again in a minute.");
    await logSend(env, msg.kind);
    return { sent: true };
  }
  if (ch === "dev") return { sent: false, devLink: msg.link };
  throw new AcctError(503, "Email sign-in is not available yet.");
}

/* ---------- Plus entitlement (same token format as worker.js signEntitlementToken) ---------- */
function entActive(ent, now) { /* mirrors worker.js isEntitlementActive */
  if (!ent) return false;
  if (ent.status === "active" || ent.status === "trialing" || ent.status === "canceled") return !ent.currentPeriodEnd || ent.currentPeriodEnd > now;
  return false;
}
async function plusFor(env, email, now) {
  if (!env.ENTITLEMENTS_KV) return null;
  const raw = await env.ENTITLEMENTS_KV.get(`ent:${normEmail(email)}`);
  const ent = raw ? JSON.parse(raw) : null;
  if (!ent || !entActive(ent, now)) return { active: false };
  const view = { email: ent.email, plan: ent.plan, status: ent.status, currentPeriodEnd: ent.currentPeriodEnd || null };
  if (!env.ENTITLEMENT_SIGNING_SECRET) return { active: true, entitlement: view, token: null };
  const payload = { v: 1, sub: ent.email, tier: "plus", plan: ent.plan, status: ent.status, periodEnd: ent.currentPeriodEnd || null, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + ENT_TOKEN_TTL_S };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(env.ENTITLEMENT_SIGNING_SECRET, body));
  return { active: true, entitlement: view, token: `${body}.${sig}` };
}
/* v45: same Plus rule as the alerts sender / referrals-v40 compFor. Used at save time so a free
   account cannot persist freq=daily or interns=true. Comp fields come from the already-loaded users row. */
function compIsPlus(user, now) {
  if (!user) return false;
  if (user.comp_lifetime) return true;
  const until = Number(user.comp_until);
  return Number.isFinite(until) && until > now;
}
async function isPlusMember(env, user, now) {
  if (compIsPlus(user, now)) return true;
  const p = await plusFor(env, user && user.email, now);
  return !!(p && p.active);
}

/* ---------- sessions ---------- */
async function currentUser(request, env, now) {
  const sid = getCookie(request, SESSION_COOKIE);
  if (!/^[0-9a-f]{64}$/.test(sid)) return null;
  const row = await env.ACCOUNTS_DB.prepare(
    "SELECT u.*, s.id_hash AS sid_hash, s.expires_at AS s_exp FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?1"
  ).bind(await sha256(sid)).first();
  if (!row || row.s_exp <= now) return null;
  return row;
}
async function requireUser(request, env, now) {
  const u = await currentUser(request, env, now);
  if (!u) throw new AcctError(401, "Please sign in again.");
  return u;
}

/* ---------- account view ---------- */
const parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
async function loadData(db, uid) {
  const [saved, tracker, reminders, alerts] = await db.batch([
    db.prepare("SELECT item_key, code, variant, title, data, created_at FROM saved_roadmaps WHERE user_id = ?1 ORDER BY created_at DESC").bind(uid),
    db.prepare("SELECT id, status, data, updated_at FROM tracker_items WHERE user_id = ?1 ORDER BY updated_at DESC").bind(uid),
    db.prepare("SELECT id, title, due_date, data, updated_at FROM reminders WHERE user_id = ?1 ORDER BY due_date").bind(uid),
    db.prepare("SELECT * FROM alert_subscriptions WHERE user_id = ?1").bind(uid)
  ]);
  const a = (alerts.results || [])[0];
  return {
    saved: (saved.results || []).map((r) => ({ ...parse(r.data, {}), c: r.code, v: r.variant || null, t: r.title, ts: r.created_at })),
    tracker: (tracker.results || []).map((r) => ({ ...parse(r.data, {}), id: r.id, status: r.status, updated: r.updated_at })),
    reminders: (reminders.results || []).map((r) => ({ ...parse(r.data, {}), id: r.id, title: r.title, due: r.due_date, updated: r.updated_at })),
    alerts: a ? { roles: parse(a.roles, []), locations: parse(a.locations, []), freq: a.freq, interns: !!a.interns, news: parse(a.news, {}), status: a.status, confirmedAt: a.confirmed_at || null, lastSentAt: a.last_sent_at || null }
              : { roles: [], locations: [], freq: "weekly", interns: false, news: {}, status: "off", confirmedAt: null, lastSentAt: null },
    reminderEmails: !!(a && a.reminder_emails)
  };
}
async function accountView(env, u, now) {
  return {
    user: { id: u.id, email: u.email, name: u.name, ageBand: u.age_band, created: u.created_at, emailOptIn: !!u.email_opt_in, profile: parse(u.profile, {}) },
    data: await loadData(env.ACCOUNTS_DB, u.id),
    plus: await plusFor(env, u.email, now)
  };
}

/* ---------- validation for PUT /data ---------- */
function itemJson(o) { const s = JSON.stringify(o || {}); if (s.length > LIMITS.item) throw new AcctError(413, "One item is too large"); return s; }
const idOk = (s) => typeof s === "string" && /^[A-Za-z0-9_.:+\-]{1,80}$/.test(s);
const dateOk = (s) => s == null || s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s);
function strip(o, keys) { const c = { ...(o || {}) }; keys.forEach((k) => delete c[k]); return c; }

async function putData(env, u, body, now, request) {
  const db = env.ACCOUNTS_DB, uid = u.id, stmts = [];
  if (body.profile && typeof body.profile === "object") {
    stmts.push(db.prepare("UPDATE users SET profile = ?2, name = COALESCE(?3, name), updated_at = ?4 WHERE id = ?1").bind(uid, itemJson(body.profile), clip(body.name, 40), now));
  }
  if (Array.isArray(body.saved)) {
    if (body.saved.length > LIMITS.saved) throw new AcctError(413, `Up to ${LIMITS.saved} saved roadmaps`);
    stmts.push(db.prepare("DELETE FROM saved_roadmaps WHERE user_id = ?1").bind(uid));
    const seen = new Set();
    for (const s of body.saved) {
      if (!s || !idOk(String(s.c || ""))) continue;
      const key = String(s.c) + (s.v ? "~" + s.v : "");
      if (seen.has(key)) continue; seen.add(key);
      stmts.push(db.prepare("INSERT INTO saved_roadmaps (user_id, item_key, code, variant, title, data, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
        .bind(uid, clip(key, 120), clip(s.c, 80), s.v ? clip(s.v, 80) : null, clip(s.t, 160), itemJson(strip(s, ["c", "v", "t", "ts"])), Number(s.ts) || now));
    }
  }
  if (Array.isArray(body.tracker)) {
    if (body.tracker.length > LIMITS.tracker) throw new AcctError(413, `Up to ${LIMITS.tracker} tracked applications`);
    stmts.push(db.prepare("DELETE FROM tracker_items WHERE user_id = ?1").bind(uid));
    for (const t of body.tracker) {
      if (!t || !idOk(String(t.id || ""))) continue;
      stmts.push(db.prepare("INSERT OR REPLACE INTO tracker_items (user_id, id, status, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(uid, String(t.id), clip(t.status, 30), itemJson(strip(t, ["id", "status", "updated"])), Number(t.updated) || now));
    }
  }
  if (Array.isArray(body.reminders)) {
    if (body.reminders.length > LIMITS.reminders) throw new AcctError(413, `Up to ${LIMITS.reminders} reminders`);
    stmts.push(db.prepare("DELETE FROM reminders WHERE user_id = ?1").bind(uid));
    for (const r of body.reminders) {
      if (!r || !idOk(String(r.id || "")) || !r.title || !dateOk(r.due)) continue;
      stmts.push(db.prepare("INSERT OR REPLACE INTO reminders (user_id, id, title, due_date, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
        .bind(uid, String(r.id), clip(r.title, 160), r.due || null, itemJson(strip(r, ["id", "title", "due", "updated"])), Number(r.updated) || now));
    }
  }
  let confirmMail = null;
  if (typeof body.reminderEmails === "boolean") { /* v38: optional reminder emails (sent by the alerts-sender Worker, Plus only) */
    stmts.push(db.prepare(`INSERT INTO alert_subscriptions (user_id, reminder_emails, updated_at) VALUES (?1, ?2, ?3)
       ON CONFLICT(user_id) DO UPDATE SET reminder_emails = excluded.reminder_emails, updated_at = excluded.updated_at`).bind(uid, body.reminderEmails ? 1 : 0, now));
  }
  if (body.alerts && typeof body.alerts === "object") {
    const a = body.alerts;
    const roles = (Array.isArray(a.roles) ? a.roles : []).slice(0, LIMITS.roles).map((x) => ({ c: clip(x && x.c, 80), v: x && x.v ? clip(x.v, 80) : null, t: clip(x && x.t, 160) })).filter((x) => x.c);
    const locs = (Array.isArray(a.locations) ? a.locations : []).slice(0, LIMITS.locations).map((x) => clip(x, 80)).filter(Boolean);
    const plus = await isPlusMember(env, u, now);
    const freq = plus && a.freq === "daily" ? "daily" : "weekly";
    const internOn = plus && !!a.interns;
    const prev = await db.prepare("SELECT status FROM alert_subscriptions WHERE user_id = ?1").bind(uid).first();
    const prevStatus = prev ? prev.status : "off";
    /* The browser can only ask for "on" or "off". "confirmed" is set only by the emailed confirmation link. */
    const wantOn = a.status === "pending" || a.status === "confirmed" || a.on === true;
    const status = !wantOn ? "off" : prevStatus === "confirmed" ? "confirmed" : "pending";
    stmts.push(db.prepare(
      `INSERT INTO alert_subscriptions (user_id, roles, locations, freq, interns, news, status, requested_at, unsub_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT(user_id) DO UPDATE SET roles = excluded.roles, locations = excluded.locations, freq = excluded.freq, interns = excluded.interns,
         news = excluded.news, status = excluded.status, requested_at = COALESCE(excluded.requested_at, alert_subscriptions.requested_at),
         unsub_at = excluded.unsub_at, updated_at = excluded.updated_at`
    ).bind(uid, JSON.stringify(roles), JSON.stringify(locs), freq, internOn ? 1 : 0, itemJson(a.news || {}), status,
      status === "pending" && prevStatus !== "pending" ? now : null, status === "off" && prevStatus !== "off" ? now : null, now));
    if (status === "pending" && prevStatus !== "pending") confirmMail = true;
  }
  if (stmts.length) await db.batch(stmts);
  let devLink;
  if (confirmMail && emailChannel(env)) {
    const raw = randomHex(32);
    await db.prepare("INSERT INTO login_tokens (token_hash, email, purpose, user_id, meta, created_at, expires_at) VALUES (?1, ?2, 'alerts_confirm', ?3, '{}', ?4, ?5)")
      .bind(await sha256(raw), u.email, uid, now, now + CONFIRM_TTL_MS).run();
    const link = `${siteUrl(env, request)}/account.html#sr_alerts_confirm=${raw}`;
    const r = await sendEmail(env, { to: u.email, link, ...alertsConfirmEmail(env, { link }) });
    devLink = r.devLink;
  }
  return { ...(await accountView(env, u, now)), ...(devLink ? { devConfirmLink: devLink } : {}) };
}

/* ---------- unsubscribe links (no login needed) ---------- */
export async function unsubscribeSig(env, uid) { return b64url(await hmac(String(env.ENTITLEMENT_SIGNING_SECRET || ""), "unsub:" + uid)).slice(0, 32); }
export async function unsubscribeUrl(env, uid, base, kind) { return `${base}/api/email/unsubscribe?u=${encodeURIComponent(uid)}&s=${await unsubscribeSig(env, uid)}${kind === "reminders" ? "&k=reminders" : ""}`; }

/* ---------- ICS ---------- */
function icsEscape(s) { return String(s || "").replace(/[\\;,]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n"); }
function remindersIcs(rows, now) {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const ev = rows.filter((r) => r.due).map((r) => {
    const d = r.due.replace(/-/g, ""), lead = Math.max(0, Math.min(365, Number(r.leadDays) || 30));
    return ["BEGIN:VEVENT", `UID:${r.id}@skillreceipt.com`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${icsEscape("Renew: " + r.title)}`,
      `DESCRIPTION:${icsEscape((r.issuer ? "Issuer: " + r.issuer + "\n" : "") + "Check the official renewal rules with the issuing board or agency.")}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-P${lead}D`, `DESCRIPTION:${icsEscape(r.title + " renewal due")}`, "END:VALARM", "END:VEVENT"].join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SkillReceipt//Reminders//EN", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR", ""].join("\r\n");
}

/* ---------- main handler ---------- */
export async function handleAccounts(request, env, ctx, nowMs) {
  const now = nowMs || Date.now();
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, "");
  const m = request.method;
  try {
    if (path === "/account/config" && m === "GET") return json(200, { enabled: accountsEnabled(env), email: accountsEnabled(env) && !!emailChannel(env), version: ACCOUNTS_API_VERSION });
    if (!accountsEnabled(env)) return json(503, { enabled: false, error: "Member accounts are not turned on yet." });
    const db = env.ACCOUNTS_DB;

    if (path === "/email/unsubscribe") {
      const uid = url.searchParams.get("u") || "", sig = url.searchParams.get("s") || "";
      const good = /^[0-9a-f]{32}$/.test(uid) && env.ENTITLEMENT_SIGNING_SECRET && safeEq(sig, await unsubscribeSig(env, uid));
      if (!good) return new Response("This unsubscribe link is not valid.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const rem = url.searchParams.get("k") === "reminders"; /* v38: reminder emails have their own switch */
      if (m === "POST") {
        if (rem) await db.prepare("UPDATE alert_subscriptions SET reminder_emails = 0, updated_at = ?2 WHERE user_id = ?1").bind(uid, now).run();
        else await db.prepare("UPDATE alert_subscriptions SET status = 'off', unsub_at = ?2, updated_at = ?2 WHERE user_id = ?1").bind(uid, now).run();
        return new Response(rem ? "You're unsubscribed from SkillReceipt reminder emails. Your reminders and calendar file still work." : "You're unsubscribed from SkillReceipt job alert emails.", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      /* GET never changes anything (mail scanners open links); the button POSTs. */
      return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe · SkillReceipt</title><body style="font:16px system-ui;max-width:32rem;margin:3rem auto;padding:0 1rem"><h1>Unsubscribe from ${rem ? "reminder" : "job alert"} emails?</h1><form method="post"><button style="font:inherit;padding:.6rem 1.2rem">Unsubscribe</button></form><p><a href="/">Back to SkillReceipt</a></p></body>`,
        { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }

    if (path === "/account/magic-link" && m === "POST") {
      checkOrigin(request, env);
      const b = await readJson(request);
      const email = normEmail(b.email);
      if (!validEmail(email)) throw new AcctError(400, "Enter a valid email address.");
      if (!emailChannel(env)) throw new AcctError(503, "Email sign-in is not available yet.");
      if (!(await rateLimit(db, "link:" + (await sha256(email)), LINK_RATE_MS, now))) throw new AcctError(429, "Please wait a minute before asking for another link.");
      const ip = request.headers.get("CF-Connecting-IP") || "";
      if (ip && !(await rateLimit(db, "ip:" + (await sha256(ip + ":" + Math.floor(now / 10000))), 1000, now))) throw new AcctError(429, "Too many requests. Try again shortly.");
      const existing = await db.prepare("SELECT id FROM users WHERE email = ?1").bind(email).first();
      const generic = { ok: true, message: "Check your email for a sign-in link. It works once and expires in 15 minutes." };
      if (!existing && b.mode !== "signup") return json(200, generic); /* don't reveal which emails have accounts */
      let meta = {};
      if (!existing) {
        if (!b.terms || !b.terms.version) throw new AcctError(400, "Please agree to the Terms and Privacy Policy.");
        if (b.ageBand !== "13-17" && b.ageBand !== "18+") throw new AcctError(400, "Please enter your birth month and year.");
        meta = { name: clip(b.name, 40), ageBand: b.ageBand, termsVersion: clip(b.terms.version, 40), termsMethod: clip(b.terms.method, 30) || "magic link", emailOptIn: !!b.emailOptIn, profile: b.profile && typeof b.profile === "object" ? b.profile : {} };
        itemJson(meta);
      }
      const raw = randomHex(32);
      await db.prepare("INSERT INTO login_tokens (token_hash, email, purpose, meta, created_at, expires_at) VALUES (?1, ?2, 'login', ?3, ?4, ?5)")
        .bind(await sha256(raw), email, JSON.stringify(meta), now, now + LINK_TTL_MS).run();
      const link = `${siteUrl(env, request)}/account.html#sr_login=${raw}`;
      const r = await sendEmail(env, { to: email, link, ...signInEmail(env, { link, isNew: !existing }) });
      if (ctx && ctx.waitUntil) ctx.waitUntil(db.prepare("DELETE FROM login_tokens WHERE expires_at < ?1").bind(now).run());
      return json(200, r.devLink ? { ...generic, devLink: r.devLink } : generic);
    }

    if (path === "/account/verify" && m === "POST") {
      checkOrigin(request, env);
      const b = await readJson(request);
      const raw = String(b.token || "");
      if (!/^[0-9a-f]{64}$/.test(raw)) throw new AcctError(400, "This sign-in link isn't valid. Request a new one.");
      const th = await sha256(raw);
      const tok = await db.prepare("SELECT * FROM login_tokens WHERE token_hash = ?1 AND purpose = 'login'").bind(th).first();
      await db.prepare("DELETE FROM login_tokens WHERE token_hash = ?1").bind(th).run(); /* single use */
      if (!tok || tok.expires_at <= now) throw new AcctError(401, "This sign-in link expired or was already used. Request a new one.");
      let u = await db.prepare("SELECT * FROM users WHERE email = ?1").bind(tok.email).first();
      let created = false;
      if (!u) {
        const meta = parse(tok.meta, {});
        if (!meta.termsVersion) throw new AcctError(400, "Please start sign-up again.");
        const id = randomHex(16);
        await db.prepare(`INSERT INTO users (id, email, name, age_band, terms_version, terms_accepted_at, terms_method, email_opt_in, profile, created_at, updated_at, last_login_at)
                          VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?6, ?6, ?6)`)
          .bind(id, tok.email, meta.name || null, meta.ageBand || null, meta.termsVersion, now, meta.termsMethod || "magic link", meta.emailOptIn ? 1 : 0, JSON.stringify(meta.profile || {})).run();
        u = await db.prepare("SELECT * FROM users WHERE id = ?1").bind(id).first();
        created = true;
        const job = meta.profile && meta.profile.job; /* onboarding pick becomes the first saved roadmap */
        if (job && idOk(String(job.c || ""))) {
          await db.prepare("INSERT OR IGNORE INTO saved_roadmaps (user_id, item_key, code, variant, title, data, created_at) VALUES (?1, ?2, ?3, ?4, ?5, '{}', ?6)")
            .bind(id, String(job.c) + (job.v ? "~" + job.v : ""), clip(job.c, 80), job.v ? clip(job.v, 80) : null, clip(job.t, 160), now).run();
        }
      } else {
        await db.prepare("UPDATE users SET last_login_at = ?2 WHERE id = ?1").bind(u.id, now).run();
      }
      const sid = randomHex(32);
      await db.prepare("INSERT INTO sessions (id_hash, user_id, created_at, expires_at, user_agent) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(await sha256(sid), u.id, now, now + SESSION_TTL_MS, clip(request.headers.get("User-Agent"), 160)).run();
      return json(200, { created, ...(await accountView(env, u, now)) }, { "Set-Cookie": sessionCookie(sid, SESSION_TTL_MS / 1000) });
    }

    if (path === "/account/me" && m === "GET") {
      const u = await currentUser(request, env, now);
      if (!u) return json(200, { user: null });
      return json(200, await accountView(env, u, now));
    }

    if (path === "/account/data" && m === "PUT") {
      checkOrigin(request, env);
      const u = await requireUser(request, env, now);
      return json(200, await putData(env, u, await readJson(request), now, request));
    }

    if (path === "/account/sign-out" && m === "POST") {
      checkOrigin(request, env);
      const sid = getCookie(request, SESSION_COOKIE);
      if (/^[0-9a-f]{64}$/.test(sid)) await db.prepare("DELETE FROM sessions WHERE id_hash = ?1").bind(await sha256(sid)).run();
      return json(200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
    }

    if (path === "/account/export" && m === "GET") {
      const u = await requireUser(request, env, now);
      const v = await accountView(env, u, now);
      const out = { exported: new Date(now).toISOString(), user: { ...v.user, termsVersion: u.terms_version, termsAcceptedAt: u.terms_accepted_at, lastLoginAt: u.last_login_at }, data: v.data, plus: v.plus && v.plus.entitlement ? v.plus.entitlement : null };
      return new Response(JSON.stringify(out, null, 2), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="skillreceipt-my-data.json"', "Cache-Control": "no-store" } });
    }

    if (path === "/account/delete" && m === "POST") {
      checkOrigin(request, env);
      const u = await requireUser(request, env, now);
      const b = await readJson(request);
      if (b.confirm !== "DELETE") throw new AcctError(400, 'Type DELETE to confirm.');
      const plus = await plusFor(env, u.email, now);
      await db.batch(["saved_roadmaps", "tracker_items", "reminders", "alert_subscriptions", "sessions"].map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?1`).bind(u.id))
        .concat([db.prepare("DELETE FROM login_tokens WHERE email = ?1").bind(u.email), db.prepare("DELETE FROM users WHERE id = ?1").bind(u.id)]));
      try { await db.prepare("UPDATE email_log SET user_id = NULL, ref = NULL WHERE user_id = ?1").bind(u.id).run(); } catch { /* table may not exist yet */ }
      /* Stripe billing is separate: the purchase record stays with Stripe/ENTITLEMENTS_KV so refunds and cancels keep working. */
      return json(200, { ok: true, plusStillBilled: !!(plus && plus.active && plus.entitlement && plus.entitlement.plan !== "pass" && plus.entitlement.status !== "canceled") }, { "Set-Cookie": sessionCookie("", 0) });
    }

    if (path === "/account/reminders.ics" && m === "GET") {
      const u = await requireUser(request, env, now);
      const d = await loadData(db, u.id);
      return new Response(remindersIcs(d.reminders, now), { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="skillreceipt-reminders.ics"', "Cache-Control": "no-store" } });
    }

    if (path === "/account/alerts/confirm" && m === "POST") {
      checkOrigin(request, env);
      const b = await readJson(request);
      const raw = String(b.token || "");
      if (!/^[0-9a-f]{64}$/.test(raw)) throw new AcctError(400, "This confirmation link isn't valid.");
      const th = await sha256(raw);
      const tok = await db.prepare("SELECT * FROM login_tokens WHERE token_hash = ?1 AND purpose = 'alerts_confirm'").bind(th).first();
      if (!tok || tok.expires_at <= now) throw new AcctError(401, "This confirmation link expired. Turn alerts on again to get a new one.");
      await db.batch([
        db.prepare("DELETE FROM login_tokens WHERE token_hash = ?1").bind(th),
        db.prepare("UPDATE alert_subscriptions SET status = 'confirmed', confirmed_at = ?2, updated_at = ?2 WHERE user_id = ?1 AND status = 'pending'").bind(tok.user_id, now),
        db.prepare("DELETE FROM email_suppressions WHERE email = ?1 AND reason = 'unsubscribe'").bind(tok.email)
      ]);
      return json(200, { ok: true, status: "confirmed" });
    }

    return json(404, { error: "Not found" });
  } catch (e) {
    if (e instanceof AcctError) return json(e.status, { error: e.message });
    console.error("[accounts]", e && e.stack || e);
    return json(500, { error: "Something went wrong. Please try again." });
  }
}
