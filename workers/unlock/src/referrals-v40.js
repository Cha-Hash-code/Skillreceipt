/* SkillReceipt v40: automatic server-side referral rewards (PREPARED, NOT DEPLOYED).
   Rules (Referral Program Terms):
     - 3 referred people who sign up with the link AND verify their email -> 1 calendar month of Plus free (once per account).
       "Verified" = the account exists: accounts-v38 only creates a users row after the emailed one-time link is opened.
     - 10 referred people who start paid Plus and stay past the 7-day refund window (no refund) -> Plus free for life
       (once per account; ALWAYS held for owner review, applied only by POST /api/admin/referrals approve_lifetime).
     - Only members 18 or older (users.age_band = '18+', from the birth month/year asked at sign-up) can earn rewards,
       and only referred people 18 or older count. Under-18 members get no code; under-18 sign-ups are recorded as blocked.
     - Existing payers: free time is added after the current paid period ends; Stripe billing is never paused or changed.
     - Referrers only ever see counts (no names or emails of the people they referred).
   OFF unless REFERRALS_ENABLED="true" (plus ACCOUNTS_ENABLED="true" and the ACCOUNTS_DB D1 binding). Needs migration 0005.
   Stripe use is read-only: the existing signed webhook (unlock worker) is processed first; this module only reads the
   already-verified event and the existing ENTITLEMENTS_KV records. It never calls the Stripe API and never writes KV.
   Grants: users.comp_until / users.comp_lifetime in D1, served as a signed entitlement token in the existing format
   (plan "referral"), so the browser's existing Plus checks work without changes to worker.js.
   Secrets used by name only: ENTITLEMENT_SIGNING_SECRET (token signing). Nothing here logs emails or secret values. */
import { verifyAccess } from "./admin.js";

export const REFERRALS_VERSION = "v40";
export const JOIN_GOAL = 3;
export const PLUS_GOAL = 10;
export const REFUND_WINDOW_MS = 7 * 86400000;
const PENDING_TTL_MS = 86400000;          /* ref code captured at sign-up request lives 24 h (link itself lives 15 min) */
const DEFAULT_DAILY_CAP = 10;             /* referrals counted per referrer per rolling 24 h; extras are recorded as blocked */
const MAX_REFERRALS = 500;                /* lifetime rows per referrer */
const ENT_TOKEN_TTL_S = 2592000;          /* same 30 days as worker.js */
const CODE_RE = /^[A-Z]{1,4}-[A-Z2-9]{4}$/;
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const enc = new TextEncoder(), dec = new TextDecoder();

/* Free webmail: two different people on gmail.com is normal, so "same domain" only blocks private/company domains. */
const PUBLIC_MAIL = new Set(["gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me", "gmx.com", "gmx.us", "mail.com", "zoho.com", "yandex.com",
  "comcast.net", "att.net", "sbcglobal.net", "verizon.net", "cox.net", "charter.net", "bellsouth.net", "earthlink.net", "fastmail.com", "hey.com", "tutanota.com", "tuta.io"]);
/* Throwaway inbox services (any subdomain too). Small built-in list; extend with REFERRAL_EXTRA_BLOCKED_DOMAINS (comma list). */
const DISPOSABLE = ["mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "sharklasers.com", "grr.la", "10minutemail.com", "10minutemail.net",
  "temp-mail.org", "tempmail.com", "tempmail.net", "tempmailo.com", "temp-mail.io", "tmpmail.org", "tmpmail.net", "yopmail.com", "yopmail.net", "trashmail.com", "trashmail.de",
  "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mintemail.com", "moakt.com", "emailondeck.com", "mailnesia.com",
  "mohmal.com", "burnermail.io", "spamgourmet.com", "mailcatch.com", "mytemp.email", "tempinbox.com", "discard.email", "33mail.com", "inboxkitten.com", "mail.tm",
  "emailfake.com", "fakemail.net", "spambox.us", "mailpoof.com", "dropmail.me", "1secmail.com", "1secmail.net", "1secmail.org", "harakirimail.com", "anonaddy.me"];

/* ---------- helpers ---------- */
const normEmail = (e) => String(e || "").trim().toLowerCase();
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
function b64url(bytes) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function b64urlDecode(str) { const p = str.replace(/-/g, "+").replace(/_/g, "/"); const b = atob(p + "===".slice((p.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function safeEqBytes(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i]; return r === 0; }
function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
}
function getCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(/;\s*/)) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); }
  return "";
}
function maskEmail(e) { e = String(e || ""); const p = e.split("@"); return p.length < 2 ? "•••" : p[0].slice(0, 2) + "•••@" + p[1]; }
/* Adds one calendar month, clamped to the last day of the next month (Jan 31 -> Feb 28/29). UTC calendar. */
export function addCalendarMonth(ms) {
  const d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 2, 0)).getUTCDate();
  return Date.UTC(y, m + 1, Math.min(day, last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}
export function referralsEnabled(env) {
  return String(env.REFERRALS_ENABLED || "").toLowerCase() === "true" && String(env.ACCOUNTS_ENABLED || "").toLowerCase() === "true" && !!env.ACCOUNTS_DB;
}
const dailyCap = (env) => Math.max(1, Math.min(100, parseInt(env.REFERRAL_DAILY_CAP || "", 10) || DEFAULT_DAILY_CAP));

/* ---------- anti-abuse ---------- */
/* One person = one canonical address: lower-case, "+tag" removed, and for Gmail dots removed / googlemail = gmail. */
export function canonicalEmail(e) {
  e = normEmail(e); const at = e.lastIndexOf("@"); if (at < 1) return e;
  let local = e.slice(0, at), dom = e.slice(at + 1);
  if (dom === "googlemail.com") dom = "gmail.com";
  local = local.split("+")[0];
  if (dom === "gmail.com") local = local.replace(/\./g, "");
  return local + "@" + dom;
}
const domainOf = (e) => normEmail(e).split("@").pop();
export function isDisposable(email, env = {}) {
  const dom = domainOf(email);
  const extra = String(env.REFERRAL_EXTRA_BLOCKED_DOMAINS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return DISPOSABLE.concat(extra).some((d) => dom === d || dom.endsWith("." + d));
}
/* null = may count; otherwise the reason it never counts. */
export function emailBlockReason(refereeEmail, referrerEmail, env = {}) {
  if (canonicalEmail(refereeEmail) === canonicalEmail(referrerEmail)) return "self";
  if (isDisposable(refereeEmail, env)) return "disposable_email";
  const a = domainOf(refereeEmail), b = domainOf(referrerEmail);
  if (a === b && !PUBLIC_MAIL.has(a)) return "same_domain";
  return null;
}
const emailHash = async (e) => sha256("ref:" + canonicalEmail(e));
/* Rewards are 18+ only. age_band comes from the birth month/year every account gives at sign-up (accounts-v38). */
export const isAdult = (u) => !!u && u.age_band === "18+";

/* ---------- entitlement token (same format as worker.js signEntitlementToken / verifyEntitlementToken) ---------- */
async function signEnt(env, ent, now) {
  if (!env.ENTITLEMENT_SIGNING_SECRET) return null;
  const payload = { v: 1, sub: ent.email, tier: "plus", plan: ent.plan, status: ent.status, periodEnd: ent.currentPeriodEnd || null, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + ENT_TOKEN_TTL_S };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(env.ENTITLEMENT_SIGNING_SECRET, body))}`;
}
async function verifyEnt(env, token, now) {
  if (!env.ENTITLEMENT_SIGNING_SECRET || !token) return null;
  const dot = token.indexOf("."); if (dot <= 0) return null;
  const body = token.slice(0, dot);
  let sig; try { sig = b64urlDecode(token.slice(dot + 1)); } catch { return null; }
  if (!safeEqBytes(sig, await hmac(env.ENTITLEMENT_SIGNING_SECRET, body))) return null;
  let p; try { p = JSON.parse(dec.decode(b64urlDecode(body))); } catch { return null; }
  if (!p || !p.sub || !p.exp || p.exp * 1000 <= now) return null;
  return p;
}
/* Paid Plus as the unlock worker sees it (read-only KV). Mirrors worker.js isEntitlementActive. */
async function paidEnt(env, email) {
  if (!env.ENTITLEMENTS_KV || !email) return null;
  try { const raw = await env.ENTITLEMENTS_KV.get(`ent:${normEmail(email)}`); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function entActive(ent, now) {
  if (!ent) return false;
  if (ent.status === "active" || ent.status === "trialing" || ent.status === "canceled") return !ent.currentPeriodEnd || ent.currentPeriodEnd > now;
  return false;
}
/* Referral comp for an email: { email, plan:"referral", status:"active", currentPeriodEnd, lifetime } or null. */
export async function compFor(env, email, now) {
  try {
    const u = await env.ACCOUNTS_DB.prepare("SELECT email, comp_until, comp_lifetime FROM users WHERE email = ?1").bind(normEmail(email)).first();
    if (!u) return null;
    if (u.comp_lifetime) return { email: u.email, plan: "referral", status: "active", currentPeriodEnd: null, lifetime: true };
    if (u.comp_until && u.comp_until > now) return { email: u.email, plan: "referral", status: "active", currentPeriodEnd: u.comp_until, lifetime: false };
  } catch (e) { console.error("[referrals] comp read", e && e.message); }
  return null;
}

/* ---------- codes ---------- */
export async function ensureCode(db, user) {
  const row = await db.prepare("SELECT code FROM referral_codes WHERE user_id = ?1").bind(user.id).first();
  if (row) return row.code;
  const prefix = String(user.name || user.email || "SR").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "SR";
  for (let i = 0; i < 8; i++) {
    const a = new Uint8Array(4); crypto.getRandomValues(a);
    const code = prefix + "-" + [...a].map((b) => ALPH[b % ALPH.length]).join("");
    const r = await db.prepare("INSERT OR IGNORE INTO referral_codes (code, user_id, created_at) VALUES (?1, ?2, ?3)").bind(code, user.id, Date.now()).run();
    if (r.meta && r.meta.changes) return code;
    const again = await db.prepare("SELECT code FROM referral_codes WHERE user_id = ?1").bind(user.id).first();
    if (again) return again.code;
  }
  throw new Error("could not allocate a referral code");
}

/* ---------- 1. attribution: ref code sent with the sign-up link request ---------- */
export async function captureRefFromSignup(env, rawBody, now = Date.now()) {
  let b; try { b = JSON.parse(rawBody || "{}"); } catch { return { stored: false }; }
  if (!b || b.mode !== "signup") return { stored: false };
  const code = String(b.ref || "").trim().toUpperCase(), email = normEmail(b.email);
  if (!CODE_RE.test(code) || !email) return { stored: false };
  const db = env.ACCOUNTS_DB;
  const known = await db.prepare("SELECT user_id FROM referral_codes WHERE code = ?1").bind(code).first();
  if (!known) return { stored: false };
  await db.prepare(`INSERT INTO referral_pending (email_hash, code, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(email_hash) DO UPDATE SET code = excluded.code, created_at = excluded.created_at, expires_at = excluded.expires_at`)
    .bind(await emailHash(email), code, now, now + PENDING_TTL_MS).run();
  return { stored: true };
}

/* ---------- 2. verification: called right after /api/account/verify created a NEW account ---------- */
const NOTE = { unknown: "That referral code wasn't found, so it wasn't applied.", self: "You can't use your own referral link.",
  already: "This email was already referred, so the code wasn't applied again.",
  blocked: "This sign-up can't count toward referral rewards. See the Referral Terms." };
export async function attributeNewUser(env, user, now = Date.now()) {
  const db = env.ACCOUNTS_DB;
  const h = await emailHash(user.email);
  const pend = await db.prepare("SELECT code, expires_at FROM referral_pending WHERE email_hash = ?1").bind(h).first();
  if (!pend) return null;
  await db.prepare("DELETE FROM referral_pending WHERE email_hash = ?1").bind(h).run();
  if (pend.expires_at <= now) return null;
  const owner = await db.prepare("SELECT u.id, u.email, u.age_band FROM referral_codes c JOIN users u ON u.id = c.user_id WHERE c.code = ?1").bind(pend.code).first();
  if (!owner) return { applied: false, note: NOTE.unknown };
  if (owner.id === user.id) return { applied: false, note: NOTE.self };
  if (!isAdult(owner)) return { applied: false, note: NOTE.unknown }; /* under-18 members can't earn rewards (no code is issued to them) */
  const me = await db.prepare("SELECT age_band FROM users WHERE id = ?1").bind(user.id).first();
  if (await db.prepare("SELECT id FROM referrals WHERE referee_email_hash = ?1").bind(h).first()) return { applied: false, note: NOTE.already };
  let reason = emailBlockReason(user.email, owner.email, env);
  if (reason === "self") return { applied: false, note: NOTE.self };
  if (!reason && !isAdult(me)) reason = "under_18";
  if (!reason) {
    const day = await db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?1 AND created_at > ?2").bind(owner.id, now - 86400000).first();
    const all = await db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?1").bind(owner.id).first();
    if ((day && day.n) >= dailyCap(env)) reason = "daily_cap";
    else if ((all && all.n) >= MAX_REFERRALS) reason = "total_cap";
  }
  await db.prepare(`INSERT OR IGNORE INTO referrals (referrer_id, referee_id, referee_email_hash, code, status, block_reason, verified_at, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)`).bind(owner.id, user.id, h, pend.code, reason ? "blocked" : "verified", reason, now).run();
  if (!reason) await evaluateReferrer(env, owner.id, now);
  return reason ? { applied: false, note: NOTE.blocked } : { applied: true, code: pend.code };
}

/* Existing member opened a sign-in link that carried a ref: nothing counts, drop the pending row. */
export async function clearPending(env, email) {
  await env.ACCOUNTS_DB.prepare("DELETE FROM referral_pending WHERE email_hash = ?1").bind(await emailHash(email)).run();
}

/* ---------- 3. paid tier: read the already-verified Stripe webhook event ---------- */
const HOOK_TYPES = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded", "invoice.paid", "charge.refunded"]);
async function refereeFor(env, obj) {
  const db = env.ACCOUNTS_DB;
  const cri = String(obj.client_reference_id || "");
  if (/^[0-9a-f]{32}$/.test(cri)) { const u = await db.prepare("SELECT id, email FROM users WHERE id = ?1").bind(cri).first(); if (u) return u; }
  let email = normEmail((obj.customer_details && obj.customer_details.email) || obj.customer_email || (obj.billing_details && obj.billing_details.email) || obj.receipt_email);
  if (!email && obj.customer && env.ENTITLEMENTS_KV) { try { email = normEmail(await env.ENTITLEMENTS_KV.get(`cust:${typeof obj.customer === "string" ? obj.customer : obj.customer.id}`)); } catch { /* read only */ } }
  if (!email) return null;
  return db.prepare("SELECT id, email FROM users WHERE email = ?1").bind(email).first();
}
export async function referralStripeHook(env, event, now = Date.now()) {
  if (!event || !event.id || !HOOK_TYPES.has(event.type) || event.livemode === false && String(env.REFERRALS_COUNT_TEST_MODE || "") !== "true") return { skipped: true };
  const db = env.ACCOUNTS_DB;
  if (await db.prepare("SELECT event_id FROM referral_events WHERE event_id = ?1").bind(event.id).first()) return { duplicate: true };
  const obj = (event.data && event.data.object) || {};
  const evMs = typeof event.created === "number" ? event.created * 1000 : now;
  let changed = null;
  const user = await refereeFor(env, obj);
  const row = user && await db.prepare("SELECT * FROM referrals WHERE referee_id = ?1 AND status = 'verified'").bind(user.id).first();
  if (row) {
    const paidNow = (event.type === "invoice.paid" && Number(obj.amount_paid) > 0) ||
      ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") && obj.payment_status === "paid" && Number(obj.amount_total) > 0);
    if (paidNow && !row.paid_at && evMs >= Math.floor(row.created_at / 1000) * 1000) { /* Stripe times are whole seconds */
      const line = obj.lines && obj.lines.data && obj.lines.data[0];
      const interval = line && ((line.price && line.price.recurring && line.price.recurring.interval) || (line.plan && line.plan.interval));
      const plan = obj.mode === "payment" ? "pass" : interval === "year" ? "yearly" : interval === "month" ? "monthly" : (obj.mode === "subscription" ? "subscription" : "plus");
      await db.prepare("UPDATE referrals SET paid_at = ?2, paid_plan = ?3 WHERE id = ?1 AND paid_at IS NULL").bind(row.id, evMs, plan).run();
      changed = "paid";
    } else if (event.type === "charge.refunded" && Number(obj.amount_refunded) > 0 && row.paid_at) {
      if (row.paid_counted_at) await db.prepare("UPDATE referrals SET review_flag = 'refunded_after_count' WHERE id = ?1").bind(row.id).run();
      else await db.prepare("UPDATE referrals SET refunded_at = ?2, paid_disqualified = 'refunded' WHERE id = ?1").bind(row.id, evMs).run();
      changed = "refund";
    }
  }
  await db.prepare("INSERT OR IGNORE INTO referral_events (event_id, created_at) VALUES (?1, ?2)").bind(event.id, now).run();
  if (row) await evaluateReferrer(env, row.referrer_id, now);
  return { changed };
}

/* ---------- 4. evaluate + grant (idempotent; run on /me, on sign-up attribution and on webhook events) ---------- */
export async function evaluateReferrer(env, referrerId, now = Date.now()) {
  const db = env.ACCOUNTS_DB;
  const rows = (await db.prepare(`SELECT r.id, r.status, r.paid_at, r.refunded_at, r.paid_counted_at, r.paid_disqualified, u.email AS referee_email
      FROM referrals r LEFT JOIN users u ON u.id = r.referee_id WHERE r.referrer_id = ?1`).bind(referrerId).all()).results || [];
  for (const r of rows) {
    if (r.status !== "verified" || !r.paid_at || r.paid_counted_at || r.paid_disqualified || now < r.paid_at + REFUND_WINDOW_MS) continue;
    const windowEnd = r.paid_at + REFUND_WINDOW_MS;
    let disq = r.refunded_at ? "refunded" : null;
    if (!disq) {
      const ent = await paidEnt(env, r.referee_email);
      if (ent && ["expired", "unpaid", "incomplete_expired"].includes(ent.status) && ent.currentPeriodEnd && ent.currentPeriodEnd < windowEnd) disq = "ended_in_window";
    }
    if (disq) { await db.prepare("UPDATE referrals SET paid_disqualified = ?2 WHERE id = ?1").bind(r.id, disq).run(); r.paid_disqualified = disq; }
    else { await db.prepare("UPDATE referrals SET paid_counted_at = ?2 WHERE id = ?1 AND paid_counted_at IS NULL").bind(r.id, windowEnd).run(); r.paid_counted_at = windowEnd; }
  }
  const joins = rows.filter((r) => r.status === "verified");
  const counted = joins.filter((r) => r.paid_counted_at && !r.paid_disqualified);
  const out = { joins: joins.length, plus: counted.length, granted: [] };
  if (joins.length >= JOIN_GOAL || counted.length >= PLUS_GOAL) {
    const me = await db.prepare("SELECT id, email, age_band, comp_until, comp_lifetime FROM users WHERE id = ?1").bind(referrerId).first();
    if (!me || !isAdult(me)) return out;
    const ent = await paidEnt(env, me.email);
    const paying = entActive(ent, now) && ent.plan !== "pass" && ent.status !== "canceled";
    if (joins.length >= JOIN_GOAL) {
      /* Free month is added after any free time already granted and after the current paid period. Billing is not touched. */
      const start = Math.max(now, me.comp_until || 0, entActive(ent, now) && ent.currentPeriodEnd ? ent.currentPeriodEnd : 0);
      const until = addCalendarMonth(start);
      const basis = JSON.stringify(joins.slice(0, JOIN_GOAL).map((r) => r.id));
      const ins = await db.prepare(`INSERT OR IGNORE INTO referral_rewards (referrer_id, tier, status, earned_at, granted_at, comp_from, comp_until, billing_action, basis)
          VALUES (?1, 'month', 'granted', ?2, ?2, ?3, ?4, ?5, ?6)`).bind(referrerId, now, start, until, paying ? 1 : 0, basis).run();
      if (ins.meta && ins.meta.changes) {
        await db.prepare("UPDATE users SET comp_until = MAX(COALESCE(comp_until, 0), ?2), updated_at = ?3 WHERE id = ?1").bind(referrerId, until, now).run();
        out.granted.push("month");
      }
    }
    if (counted.length >= PLUS_GOAL) { /* always held for the owner's manual review; never granted automatically */
      const basis = JSON.stringify(counted.slice(0, PLUS_GOAL).map((r) => r.id));
      const ins = await db.prepare(`INSERT OR IGNORE INTO referral_rewards (referrer_id, tier, status, earned_at, granted_at, comp_from, comp_until, billing_action, basis)
          VALUES (?1, 'lifetime', 'pending_review', ?2, NULL, NULL, NULL, ?3, ?4)`).bind(referrerId, now, paying ? 1 : 0, basis).run();
      if (ins.meta && ins.meta.changes) out.granted.push("lifetime_pending_review");
    }
  }
  return out;
}

/* ---------- 5. what the account card shows: COUNTS ONLY (no names, emails or per-person dates) ---------- */
export async function referralView(env, user, now = Date.now(), origin = "") {
  const db = env.ACCOUNTS_DB;
  const goals = { join: JOIN_GOAL, plus: PLUS_GOAL, refundWindowDays: REFUND_WINDOW_MS / 86400000 };
  const u = await db.prepare("SELECT id, email, name, age_band FROM users WHERE id = ?1").bind(user.id).first();
  if (!isAdult(u)) return { version: REFERRALS_VERSION, eligible: false, reason: "age", goals };
  const code = await ensureCode(db, u);
  const [counts, pend, rewards] = await db.batch([
    db.prepare(`SELECT
        SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS joins,
        SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) AS not_counted,
        SUM(CASE WHEN status = 'verified' AND paid_counted_at IS NOT NULL AND paid_disqualified IS NULL THEN 1 ELSE 0 END) AS plus,
        SUM(CASE WHEN status = 'verified' AND paid_at IS NOT NULL AND paid_counted_at IS NULL AND paid_disqualified IS NULL THEN 1 ELSE 0 END) AS plus_pending,
        SUM(CASE WHEN status = 'verified' AND paid_disqualified IS NOT NULL THEN 1 ELSE 0 END) AS plus_not_counted
      FROM referrals WHERE referrer_id = ?1`).bind(u.id),
    db.prepare("SELECT COUNT(*) AS n FROM referral_pending WHERE code = ?1 AND expires_at > ?2").bind(code, now),
    db.prepare("SELECT tier, status, earned_at, granted_at, comp_from, comp_until, billing_action FROM referral_rewards WHERE referrer_id = ?1").bind(u.id)
  ]);
  const c = (counts.results || [])[0] || {};
  const rw = {}; for (const r of rewards.results || []) rw[r.tier] = { status: r.status, earnedAt: r.earned_at, grantedAt: r.granted_at, from: r.comp_from, until: r.comp_until, afterPaidPeriod: !!r.billing_action };
  const base = String(env.SITE_URL || origin || "").replace(/\/+$/, "");
  const comp = await compFor(env, u.email, now);
  return {
    version: REFERRALS_VERSION, eligible: true, code, link: `${base}/?ref=${encodeURIComponent(code)}`, goals,
    joins: c.joins || 0, notCounted: c.not_counted || 0, awaitingEmail: (pend.results && pend.results[0] && pend.results[0].n) || 0,
    plus: c.plus || 0, plusPending: c.plus_pending || 0, plusNotCounted: c.plus_not_counted || 0,
    rewards: rw, comp: comp ? { until: comp.currentPeriodEnd, lifetime: comp.lifetime } : null
  };
}

/* ---------- route helpers used by worker-v40.js ---------- */
async function sessionUser(request, env, now) {
  const sid = getCookie(request, "__Host-sr_sid");
  if (!/^[0-9a-f]{64}$/.test(sid)) return null;
  const row = await env.ACCOUNTS_DB.prepare("SELECT u.id, u.email, u.name, s.expires_at AS s_exp FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?1").bind(await sha256(sid)).first();
  return row && row.s_exp > now ? row : null;
}
export async function referralsRoute(request, env, now = Date.now()) {
  if (request.method !== "GET") return json(405, { error: "Method not allowed" });
  const u = await sessionUser(request, env, now);
  if (!u) return json(401, { error: "Please sign in again." });
  try { await evaluateReferrer(env, u.id, now); return json(200, await referralView(env, u, now, new URL(request.url).origin)); }
  catch (e) { console.error("[referrals] view", e && e.message); return json(503, { error: "Referral progress isn't available right now." }); }
}
/* Adds referral progress and any referral comp to the /api/account/me and /verify JSON (body object, mutated). */
export async function augmentAccount(env, body, now = Date.now(), origin = "") {
  if (!body || !body.user || !body.user.id) return body;
  try {
    await evaluateReferrer(env, body.user.id, now);
    body.referrals = await referralView(env, { id: body.user.id, email: body.user.email, name: body.user.name }, now, origin);
    const comp = await compFor(env, body.user.email, now);
    if (comp && !(body.plus && body.plus.active)) {
      const ent = { email: comp.email, plan: comp.plan, status: comp.status, currentPeriodEnd: comp.currentPeriodEnd };
      body.plus = { active: true, entitlement: ent, token: await signEnt(env, ent, now), source: "referral" };
    }
  } catch (e) { console.error("[referrals] augment", e && e.message); }
  return body;
}
/* /api/plus/status: if paid Plus says inactive but the token is ours and the member has referral comp, answer active. */
export async function plusStatusWithComp(request, env, inner, now = Date.now()) {
  if (inner.status !== 200) return inner;
  let d; try { d = await inner.clone().json(); } catch { return inner; }
  if (d && d.active) return inner;
  const auth = request.headers.get("Authorization") || "";
  const claims = await verifyEnt(env, auth.startsWith("Bearer ") ? auth.slice(7).trim() : "", now);
  if (!claims) return inner;
  const comp = await compFor(env, claims.sub, now);
  if (!comp) return inner;
  const ent = { email: comp.email, plan: comp.plan, status: comp.status, currentPeriodEnd: comp.currentPeriodEnd };
  const h = new Headers(inner.headers); h.delete("Content-Length");
  return new Response(JSON.stringify({ active: true, token: await signEnt(env, ent, now), entitlement: ent }), { status: 200, headers: h });
}

/* ---------- owner review: GET/POST /api/admin/referrals (Cloudflare Access, same check as the rest of /api/admin) ---------- */
export async function referralsAdmin(request, env, now = Date.now()) {
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return json(auth.status, { error: auth.error });
  const db = env.ACCOUNTS_DB;
  if (request.method === "GET") {
    const [rw, flagged, totals] = await db.batch([
      db.prepare(`SELECT w.referrer_id, w.tier, w.status, w.earned_at, w.granted_at, w.comp_until, w.billing_action, u.email FROM referral_rewards w JOIN users u ON u.id = w.referrer_id
          WHERE w.status = 'pending_review' OR w.billing_action = 1 ORDER BY w.earned_at DESC LIMIT 200`),
      db.prepare("SELECT id, referrer_id, review_flag, paid_disqualified FROM referrals WHERE review_flag IS NOT NULL ORDER BY created_at DESC LIMIT 200"),
      db.prepare(`SELECT (SELECT COUNT(*) FROM referrals WHERE status='verified') AS verified, (SELECT COUNT(*) FROM referrals WHERE status='blocked') AS blocked,
          (SELECT COUNT(*) FROM referrals WHERE paid_counted_at IS NOT NULL AND paid_disqualified IS NULL) AS paid_counted,
          (SELECT COUNT(*) FROM referral_rewards WHERE tier='month' AND status='granted') AS months, (SELECT COUNT(*) FROM referral_rewards WHERE tier='lifetime' AND status='granted') AS lifetimes`)
    ]);
    return json(200, { ok: true, version: REFERRALS_VERSION, totals: (totals.results || [])[0] || {},
      review: (rw.results || []).map((r) => ({ ...r, email: maskEmail(r.email) })), flagged: flagged.results || [] });
  }
  if (request.method === "POST") {
    let b; try { b = await request.json(); } catch { return json(400, { error: "Send JSON" }); }
    const uid = String(b.userId || "");
    if (!/^[0-9a-f]{32}$/.test(uid)) return json(400, { error: "userId required" });
    if (b.action === "approve_lifetime") {
      const r = await db.prepare("UPDATE referral_rewards SET status = 'granted', granted_at = ?2, comp_from = ?2 WHERE referrer_id = ?1 AND tier = 'lifetime' AND status = 'pending_review'").bind(uid, now).run();
      if (!(r.meta && r.meta.changes)) return json(409, { error: "No lifetime reward waiting for review" });
      await db.prepare("UPDATE users SET comp_lifetime = 1, updated_at = ?2 WHERE id = ?1").bind(uid, now).run();
      return json(200, { ok: true });
    }
    if (b.action === "revoke" && (b.tier === "month" || b.tier === "lifetime")) {
      await db.batch([
        db.prepare("UPDATE referral_rewards SET status = 'revoked' WHERE referrer_id = ?1 AND tier = ?2").bind(uid, b.tier),
        b.tier === "lifetime" ? db.prepare("UPDATE users SET comp_lifetime = 0, updated_at = ?2 WHERE id = ?1").bind(uid, now)
          : db.prepare("UPDATE users SET comp_until = NULL, updated_at = ?2 WHERE id = ?1").bind(uid, now)
      ]);
      return json(200, { ok: true });
    }
    if (b.action === "billing_done") {
      await db.prepare("UPDATE referral_rewards SET billing_action = 0 WHERE referrer_id = ?1").bind(uid).run();
      return json(200, { ok: true });
    }
    return json(400, { error: "Unknown action" });
  }
  return json(405, { error: "Method not allowed" });
}
