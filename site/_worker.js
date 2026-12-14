/* SkillReceipt v40 _worker.js (bundled by make_zip_v40_referrals.py; v39 logic + v40 referral rewards behind REFERRALS_ENABLED; edit the sources in unlock-worker/src). */
const base = (() => {
/* SkillReceipt Plus Unlock (v20). Runs as the Cloudflare Pages advanced-mode _worker.js for the
   skillreceipt Pages project: requests under /api/* are handled here, everything else is served
   from static assets via env.ASSETS. The same file also works as a standalone Worker (no ASSETS
   binding), with or without the /api prefix.
   Endpoints (shown with the /api prefix used on skillreceipt.com):
   - POST /api/stripe/webhook      : verifies Stripe-Signature, syncs Plus entitlement in ENTITLEMENTS_KV
   - POST /api/plus/claim-session  : PRIMARY unlock. Verifies a Checkout Session ID with Stripe (restricted key)
                                     and returns a signed token. A session can be claimed on up to 3 browsers.
   - POST /api/plus/magic-link     : OPTIONAL. Emails a 15-min single-use link (needs an email sender)
   - POST /api/plus/verify-magic   : exchanges a magic token for a signed Plus entitlement token
   - GET  /api/plus/status         : verifies the token, re-checks KV (cancels/refunds), returns a refreshed token
   - POST /api/plus/portal         : creates a Stripe Customer Portal session (needs portal write on the key)
   - GET  /api/health              : health check (reports which settings are present, never their values)
   No secret values live in this file. Secrets: STRIPE_SECRET_KEY (restricted), STRIPE_WEBHOOK_SECRET,
   ENTITLEMENT_SIGNING_SECRET, optional CF_EMAIL_API_TOKEN or RESEND_API_KEY.
*/

const MAX_WEBHOOK_BYTES = 262144; // 256 KB
const MAX_JSON_BYTES = 16384;     // 16 KB
const MAGIC_TTL_SECONDS = 900;    // 15 minutes
const EVENT_TTL_SECONDS = 604800; // 7 days
const TOKEN_TTL_SECONDS = 2592000; // 30 days; refreshed by /plus/status while active
const MAX_SESSION_CLAIMS = 3;      // browsers/devices per checkout session restore link
const CLAIM_TTL_SECONDS = 34560000; // 400 days
const MAGIC_RATE_SECONDS = 60;     // one magic-link email per address per minute
const ONE_YEAR_MS = 365 * 86400 * 1000;
const FALLBACK_SUB_MS = 35 * 86400 * 1000;

const enc = new TextEncoder();
const dec = new TextDecoder();

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function b64urlEncode(bytes) {
  let s = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hmacSha256(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return toHex(digest);
}

function randomToken(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return b64urlEncode(buf);
}

function parseAllowedOrigin(request, env) {
  const reqOrigin = request.headers.get("Origin");
  if (!reqOrigin) return null;
  const raw = String(env.ALLOWED_ORIGIN || "https://skillreceipt.com");
  const allowed = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.includes("*")) return reqOrigin;
  return allowed.includes(reqOrigin) ? reqOrigin : null;
}

function corsHeaders(request, env) {
  const origin = parseAllowedOrigin(request, env);
  const headers = {
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function jsonResponse(request, env, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request, env)
    }
  });
}

async function readBoundedText(request, maxBytes) {
  const lenHeader = request.headers.get("Content-Length");
  if (lenHeader && Number(lenHeader) > maxBytes) {
    throw new HttpError(413, "Payload too large");
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "Payload too large");
    }
    chunks.push(value);
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    combined.set(c, offset);
    offset += c.byteLength;
  }
  return dec.decode(combined);
}

async function readJson(request) {
  const raw = await readBoundedText(request, MAX_JSON_BYTES);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ---------- Stripe signature verification ---------- */
async function verifyStripeSignature(rawBody, sigHeader, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!secret) throw new HttpError(500, "STRIPE_WEBHOOK_SECRET not configured");
  if (!sigHeader) throw new HttpError(400, "Missing Stripe-Signature header");

  let timestamp = null;
  const v1Sigs = [];
  for (const part of sigHeader.split(",")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === "t") timestamp = Number(v);
    else if (k === "v1") v1Sigs.push(v);
  }
  if (!Number.isFinite(timestamp) || v1Sigs.length === 0) {
    throw new HttpError(400, "Malformed Stripe-Signature header");
  }
  if (Math.abs(nowSec - timestamp) > 300) {
    throw new HttpError(400, "Stripe webhook timestamp outside tolerance");
  }

  const expected = await hmacSha256(secret, `${timestamp}.${rawBody}`);
  for (const sigHex of v1Sigs) {
    const cand = fromHex(sigHex);
    if (cand && timingSafeEqual(cand, expected)) return true;
  }
  throw new HttpError(400, "Invalid Stripe signature");
}

/* ---------- Signed entitlement token ---------- */
async function signEntitlementToken(entitlement, secret, nowMs = Date.now()) {
  if (!secret) throw new HttpError(500, "ENTITLEMENT_SIGNING_SECRET not configured");
  const payload = {
    v: 1,
    sub: entitlement.email,
    tier: isEntitlementActive(entitlement, nowMs) ? "plus" : "free",
    plan: entitlement.plan,
    status: entitlement.status,
    periodEnd: entitlement.currentPeriodEnd || null,
    iat: Math.floor(nowMs / 1000),
    exp: Math.floor(nowMs / 1000) + TOKEN_TTL_SECONDS
  };
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = b64urlEncode(await hmacSha256(secret, body));
  return `${body}.${sig}`;
}

async function verifyEntitlementToken(token, secret, nowMs = Date.now()) {
  if (!secret) throw new HttpError(500, "ENTITLEMENT_SIGNING_SECRET not configured");
  if (!token || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sigPart = token.slice(dot + 1);
  let providedSig;
  try {
    providedSig = b64urlDecode(sigPart);
  } catch {
    return null;
  }
  const expectedSig = await hmacSha256(secret, body);
  if (!timingSafeEqual(providedSig, expectedSig)) return null;
  let payload;
  try {
    payload = JSON.parse(dec.decode(b64urlDecode(body)));
  } catch {
    return null;
  }
  if (!payload || !payload.sub || !payload.exp) return null;
  if (payload.exp * 1000 <= nowMs) return null;
  return payload;
}

function isEntitlementActive(ent, nowMs = Date.now()) {
  if (!ent) return false;
  if (ent.status === "expired" || ent.status === "unpaid" || ent.status === "incomplete_expired") return false;
  if (ent.status === "active" || ent.status === "trialing" || ent.status === "canceled") {
    return !ent.currentPeriodEnd || ent.currentPeriodEnd > nowMs;
  }
  return false;
}

/* ---------- KV helpers ---------- */
async function getEntitlementByEmail(kv, email) {
  const raw = await kv.get(`ent:${normEmail(email)}`);
  return raw ? JSON.parse(raw) : null;
}

async function putEntitlement(kv, ent) {
  const email = normEmail(ent.email);
  const record = { ...ent, email };
  await kv.put(`ent:${email}`, JSON.stringify(record));
  if (record.stripeCustomerId) {
    await kv.put(`cust:${record.stripeCustomerId}`, email);
  }
  return record;
}

async function resolveEmailForCustomer(kv, customerId, fallbackEmail) {
  const direct = normEmail(fallbackEmail);
  if (direct) return direct;
  if (!customerId) return "";
  return normEmail(await kv.get(`cust:${customerId}`));
}

/* ---------- Stripe API helper (for /plus/claim-session, /plus/portal, optional lookup) ---------- */
async function stripeApi(env, path, opts = {}) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const method = opts.method || "GET";
  const headers = {
    "Authorization": `Bearer ${env.STRIPE_SECRET_KEY}`
  };
  let body;
  if (opts.form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(opts.form).toString();
  }
  const res = await fetch(`https://api.stripe.com${path}`, { method, headers, body });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Stripe API error (${res.status})`;
    throw new HttpError(502, msg);
  }
  return data;
}

function inferPlanFromSession(session) {
  const metaPlan = session && session.metadata && session.metadata.plan;
  if (metaPlan === "plus_monthly") return "monthly";
  if (metaPlan === "plus_yearly") return "yearly";
  if (metaPlan === "plus_1year_pass") return "pass";
  if (session && session.mode === "payment") return "pass";
  if (session && session.amount_total === 2999) return "yearly";
  return "monthly";
}

function inferPlanFromSubscription(sub, prevEnt) {
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  const interval = item && item.price && item.price.recurring && item.price.recurring.interval;
  if (interval === "year") return "yearly";
  if (interval === "month") return "monthly";
  return (prevEnt && prevEnt.plan) || "monthly";
}

function extractPeriodEndMs(sub, nowMs) {
  if (sub && typeof sub.current_period_end === "number") return sub.current_period_end * 1000;
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  if (item && typeof item.current_period_end === "number") return item.current_period_end * 1000;
  return nowMs + FALLBACK_SUB_MS;
}

async function applyCheckoutSessionPaid(kv, session, eventId, nowMs = Date.now()) {
  const email = normEmail(
    (session.customer_details && session.customer_details.email) ||
    session.customer_email ||
    (await resolveEmailForCustomer(kv, session.customer, ""))
  );
  if (!email) return null;

  const existing = await getEntitlementByEmail(kv, email);
  const subObj = typeof session.subscription === "object" && session.subscription ? session.subscription : null;
  const plan = subObj ? inferPlanFromSubscription(subObj, existing) : inferPlanFromSession(session);
  const isPass = session.mode === "payment" || plan === "pass";
  const subId = subObj ? subObj.id : (typeof session.subscription === "string" ? session.subscription : null);
  const createdMs = typeof session.created === "number" ? session.created * 1000 : nowMs;
  const periodEnd = isPass
    ? createdMs + ONE_YEAR_MS
    : (subObj ? extractPeriodEndMs(subObj, nowMs) : nowMs + FALLBACK_SUB_MS);
  let status = "active";
  if (subObj && subObj.status) {
    status = subObj.cancel_at_period_end && subObj.status === "active" ? "canceled" : subObj.status;
    if (subObj.status === "canceled") status = "expired";
  }
  if (isPass && existing && existing.plan === "pass" && existing.status === "expired" &&
      existing.lastPaymentIntentId && existing.lastPaymentIntentId === session.payment_intent) {
    status = "expired"; // refunded pass: never revive it from a replayed session
  }

  return putEntitlement(kv, {
    email,
    stripeCustomerId: typeof session.customer === "string" ? session.customer : (session.customer && session.customer.id) || (existing && existing.stripeCustomerId) || null,
    stripeSubscriptionId: subId || (existing && existing.stripeSubscriptionId) || null,
    lastPaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : (existing && existing.lastPaymentIntentId) || null,
    plan,
    status,
    currentPeriodEnd: status === "expired" ? Math.min(periodEnd, nowMs) : periodEnd,
    updatedAt: nowMs,
    lastEventId: eventId || "session_claim"
  });
}

async function handleStripeEvent(env, event, nowMs = Date.now()) {
  const kv = env.ENTITLEMENTS_KV;
  if (event.id) {
    const seen = await kv.get(`evt:${event.id}`);
    if (seen) return { duplicate: true };
  }

  const obj = event.data && event.data.object ? event.data.object : {};
  let updated = null;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      if (obj.payment_status === "paid") {
        updated = await applyCheckoutSessionPaid(kv, obj, event.id, nowMs);
      }
      break;
    }

    case "checkout.session.async_payment_failed": {
      const email = await resolveEmailForCustomer(kv, obj.customer, (obj.customer_details && obj.customer_details.email) || obj.customer_email);
      if (email) {
        const cur = await getEntitlementByEmail(kv, email);
        if (cur && cur.status !== "active") {
          updated = await putEntitlement(kv, { ...cur, status: "unpaid", updatedAt: nowMs, lastEventId: event.id });
        }
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const email = await resolveEmailForCustomer(kv, obj.customer, obj.metadata && obj.metadata.email);
      if (email) {
        const cur = await getEntitlementByEmail(kv, email);
        const status = obj.cancel_at_period_end && obj.status === "active" ? "canceled" : obj.status;
        updated = await putEntitlement(kv, {
          email,
          stripeCustomerId: obj.customer || (cur && cur.stripeCustomerId) || null,
          stripeSubscriptionId: obj.id,
          plan: inferPlanFromSubscription(obj, cur),
          status,
          currentPeriodEnd: extractPeriodEndMs(obj, nowMs),
          updatedAt: nowMs,
          lastEventId: event.id
        });
      }
      break;
    }

    case "customer.subscription.deleted": {
      const email = await resolveEmailForCustomer(kv, obj.customer, obj.metadata && obj.metadata.email);
      if (email) {
        const cur = await getEntitlementByEmail(kv, email);
        updated = await putEntitlement(kv, {
          email,
          stripeCustomerId: obj.customer || (cur && cur.stripeCustomerId) || null,
          stripeSubscriptionId: obj.id,
          plan: inferPlanFromSubscription(obj, cur),
          status: "expired",
          currentPeriodEnd: Math.min(extractPeriodEndMs(obj, nowMs), nowMs),
          updatedAt: nowMs,
          lastEventId: event.id
        });
      }
      break;
    }

    case "invoice.paid": {
      const email = await resolveEmailForCustomer(kv, obj.customer, obj.customer_email);
      if (email) {
        const cur = await getEntitlementByEmail(kv, email);
        const line = obj.lines && obj.lines.data && obj.lines.data[0];
        const lineEnd = line && line.period && typeof line.period.end === "number" ? line.period.end * 1000 : null;
        const interval = line && line.price && line.price.recurring && line.price.recurring.interval;
        updated = await putEntitlement(kv, {
          email,
          stripeCustomerId: obj.customer || (cur && cur.stripeCustomerId) || null,
          stripeSubscriptionId: obj.subscription || (cur && cur.stripeSubscriptionId) || null,
          plan: interval === "year" ? "yearly" : interval === "month" ? "monthly" : (cur && cur.plan) || "monthly",
          status: "active",
          currentPeriodEnd: lineEnd || (cur && cur.currentPeriodEnd) || (nowMs + FALLBACK_SUB_MS),
          updatedAt: nowMs,
          lastEventId: event.id
        });
      }
      break;
    }

    case "invoice.payment_failed": {
      const email = await resolveEmailForCustomer(kv, obj.customer, obj.customer_email);
      if (email) {
        const cur = await getEntitlementByEmail(kv, email);
        if (cur) {
          updated = await putEntitlement(kv, {
            ...cur,
            status: "past_due",
            updatedAt: nowMs,
            lastEventId: event.id
          });
        }
      }
      break;
    }

    case "charge.refunded": {
      if (obj.refunded === true || (obj.amount_refunded && obj.amount && obj.amount_refunded >= obj.amount)) {
        const email = await resolveEmailForCustomer(kv, obj.customer, obj.billing_details && obj.billing_details.email);
        if (email) {
          const cur = await getEntitlementByEmail(kv, email);
          if (cur) {
            updated = await putEntitlement(kv, {
              ...cur,
              status: "expired",
              currentPeriodEnd: nowMs,
              updatedAt: nowMs,
              lastEventId: event.id
            });
          }
        }
      }
      break;
    }

    default:
      break;
  }

  if (event.id) {
    await kv.put(`evt:${event.id}`, "1", { expirationTtl: EVENT_TTL_SECONDS });
  }
  return { duplicate: false, updated };
}

/* ---------- Email delivery for magic links ---------- */
function magicEmailBody(verifyUrl) {
  return `Open this one-time link within 15 minutes to restore the Plus access you already have in this browser:\n\n${verifyUrl}\n\nIf you did not ask for this link, you can ignore this email.`;
}

function emailChannel(env) {
  if (env.EMAIL && typeof env.EMAIL.send === "function") return "cloudflare_binding";
  if (env.CF_EMAIL_API_TOKEN && env.CF_ACCOUNT_ID) return "cloudflare_api";
  if (env.RESEND_API_KEY) return "resend";
  if (String(env.ALLOW_DEV_MAGIC_LINK).toLowerCase() === "true") return "dev_preview";
  return null;
}

async function sendMagicLinkEmail(env, email, verifyUrl) {
  const from = env.FROM_EMAIL_ADDRESS || "hello@skillreceipt.com";
  const subject = "Your SkillReceipt access link";
  const channel = emailChannel(env);
  if (channel === "cloudflare_binding") {
    // Cloudflare Email Sending Workers binding (standalone Worker only; Pages has no send_email binding).
    await env.EMAIL.send({ to: email, from, subject, text: magicEmailBody(verifyUrl) });
    return { sent: true, channel };
  }
  if (channel === "cloudflare_api") {
    // Cloudflare Email Sending REST API. Sending to customers (non-verified addresses) needs Workers Paid.
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/email/sending/send`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.CF_EMAIL_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: email, from, subject, text: magicEmailBody(verifyUrl) })
    });
    if (!res.ok) throw new HttpError(502, "Failed to send magic-link email");
    return { sent: true, channel };
  }
  if (channel === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.FROM_EMAIL || "SkillReceipt <hello@skillreceipt.com>",
        to: [email],
        subject: "Your SkillReceipt access link",
        text: magicEmailBody(verifyUrl)
      })
    });
    if (!res.ok) {
      throw new HttpError(502, "Failed to send magic-link email");
    }
    return { sent: true, channel: "resend" };
  }
  if (String(env.ALLOW_DEV_MAGIC_LINK).toLowerCase() === "true") {
    return { sent: false, channel: "dev_preview", devPreviewLink: verifyUrl };
  }
  throw new HttpError(503, "Email unlock links are not available yet. Use the restore link from your checkout.");
}

/* ---------- Fallback Stripe customer lookup when KV has no record yet ---------- */
async function lookupStripeEntitlementByEmail(env, email, nowMs = Date.now()) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const custRes = await stripeApi(env, `/v1/customers?email=${encodeURIComponent(email)}&limit=3`);
  const customers = (custRes && custRes.data) || [];
  for (const cust of customers) {
    const subs = await stripeApi(env, `/v1/subscriptions?customer=${encodeURIComponent(cust.id)}&status=all&limit=5`);
    const match = ((subs && subs.data) || []).find((s) => s.status === "active" || s.status === "trialing");
    if (match) {
      return putEntitlement(env.ENTITLEMENTS_KV, {
        email,
        stripeCustomerId: cust.id,
        stripeSubscriptionId: match.id,
        plan: inferPlanFromSubscription(match, null),
        status: match.cancel_at_period_end ? "canceled" : match.status,
        currentPeriodEnd: extractPeriodEndMs(match, nowMs),
        updatedAt: nowMs,
        lastEventId: "stripe_email_lookup"
      });
    }
  }
  return null;
}

function entitlementView(ent) {
  return ent ? { email: ent.email, plan: ent.plan, status: ent.status, currentPeriodEnd: ent.currentPeriodEnd } : null;
}

return {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi = url.pathname === "/api" || url.pathname.startsWith("/api/");
    if (!isApi && env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request); // Pages advanced mode: static site untouched
    }
    if (isApi) {
      url.pathname = url.pathname.slice(4) || "/";
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    const nowMs = Date.now();

    try {
      if (!env.ENTITLEMENTS_KV) {
        throw new HttpError(500, "ENTITLEMENTS_KV binding missing");
      }

      if (request.method === "GET" && url.pathname === "/health") {
        return jsonResponse(request, env, 200, {
          ok: true,
          service: "skillreceipt-plus-unlock",
          version: "v20",
          configured: {
            kv: true,
            stripeKey: Boolean(env.STRIPE_SECRET_KEY),
            stripeKeyMode: env.STRIPE_SECRET_KEY ? (/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY) ? "live" : "test") : null,
            webhookSecret: Boolean(env.STRIPE_WEBHOOK_SECRET),
            signingSecret: Boolean(env.ENTITLEMENT_SIGNING_SECRET),
            email: emailChannel(env)
          }
        });
      }

      if (request.method === "POST" && url.pathname === "/stripe/webhook") {
        const rawBody = await readBoundedText(request, MAX_WEBHOOK_BYTES);
        await verifyStripeSignature(
          rawBody,
          request.headers.get("Stripe-Signature"),
          env.STRIPE_WEBHOOK_SECRET,
          Math.floor(nowMs / 1000)
        );
        let event;
        try {
          event = JSON.parse(rawBody);
        } catch {
          throw new HttpError(400, "Invalid JSON payload");
        }
        const res = await handleStripeEvent(env, event, nowMs);
        return jsonResponse(request, env, 200, { received: true, duplicate: res.duplicate });
      }

      if (request.method === "POST" && url.pathname === "/plus/claim-session") {
        const body = await readJson(request);
        const sessionId = String(body.sessionId || "").trim();
        if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
          throw new HttpError(400, "Invalid Checkout Session ID");
        }
        const claimKey = `claimed:${sessionId}`;
        let claim = null;
        const rawClaim = await env.ENTITLEMENTS_KV.get(claimKey);
        if (rawClaim) {
          try { claim = JSON.parse(rawClaim); } catch { claim = { count: MAX_SESSION_CLAIMS }; }
        }
        if (claim && claim.count >= MAX_SESSION_CLAIMS) {
          throw new HttpError(409, "This restore link has been used on the maximum number of browsers. Email hello@skillreceipt.com from your checkout email for help.");
        }
        if (!env.STRIPE_SECRET_KEY) {
          throw new HttpError(503, "Plus unlock is not switched on yet. Your payment is safe; reload this page later or email hello@skillreceipt.com.");
        }
        const session = await stripeApi(
          env,
          `/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription&expand[]=payment_intent.latest_charge`
        );
        if (!session) throw new HttpError(503, "Stripe lookup unavailable");
        if (session.status !== "complete" || session.payment_status !== "paid") {
          return jsonResponse(request, env, 202, { active: false, pending: true, message: "Payment is still processing. Reload this page in a few minutes." });
        }
        const pi = session.payment_intent && typeof session.payment_intent === "object" ? session.payment_intent : null;
        const charge = pi && pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
        if (charge && charge.refunded === true) {
          throw new HttpError(403, "This purchase was refunded, so Plus is no longer active.");
        }
        const sessionForApply = { ...session, payment_intent: pi ? pi.id : session.payment_intent };
        const ent = await applyCheckoutSessionPaid(env.ENTITLEMENTS_KV, sessionForApply, `claim:${sessionId}`, nowMs);
        if (!ent) throw new HttpError(400, "No customer email found on checkout session");
        if (!isEntitlementActive(ent, nowMs)) {
          throw new HttpError(403, "This Plus plan is no longer active.");
        }
        await env.ENTITLEMENTS_KV.put(
          claimKey,
          JSON.stringify({ email: ent.email, count: ((claim && claim.count) || 0) + 1, lastAt: nowMs }),
          { expirationTtl: CLAIM_TTL_SECONDS }
        );
        const token = await signEntitlementToken(ent, env.ENTITLEMENT_SIGNING_SECRET, nowMs);
        return jsonResponse(request, env, 200, {
          active: isEntitlementActive(ent, nowMs),
          token,
          entitlement: {
            email: ent.email,
            plan: ent.plan,
            status: ent.status,
            currentPeriodEnd: ent.currentPeriodEnd
          }
        });
      }

      if (request.method === "POST" && url.pathname === "/plus/magic-link") {
        /* v56: scripts and crawlers get the same generic answer a non-Plus email gets, with no KV write, no D1 write and no Stripe call. */
        const gate56 = __srMagic56.gate(request, env, nowMs);
        if (gate56 && gate56.generic) return jsonResponse(request, env, 200, { ok: true, message: __srMagic56.GENERIC });
        if (gate56 && gate56.limit) throw new HttpError(429, gate56.limit);
        const body = await readJson(request);
        const email = normEmail(body.email);
        if (!validEmail(email)) throw new HttpError(400, "Enter a valid email address");
        if (!emailChannel(env)) {
          throw new HttpError(503, "Email unlock links are not available yet. Use the restore link from your checkout.");
        }
        /* v56: the per-email limit (was KV key rl:magic:<hash>, written for any valid email) and the daily ceiling now live in D1,
           with an in-memory fallback. The only KV write left on this route is magic:<token> for an email with active Plus. */
        const limited56 = await __srMagic56.limit(env, email, nowMs, MAGIC_RATE_SECONDS);
        if (limited56) throw new HttpError(429, limited56);

        let ent = await getEntitlementByEmail(env.ENTITLEMENTS_KV, email);
        if (!isEntitlementActive(ent, nowMs)) {
          const fromStripe = await lookupStripeEntitlementByEmail(env, email, nowMs);
          if (fromStripe) ent = fromStripe;
        }

        const generic = {
          ok: true,
          message: "If an active Plus purchase matches that email, we sent a sign-in link."
        };
        if (!isEntitlementActive(ent, nowMs)) {
          return jsonResponse(request, env, 200, generic);
        }

        const rawToken = randomToken(32);
        const tokenHash = await sha256Hex(rawToken);
        await env.ENTITLEMENTS_KV.put(
          `magic:${tokenHash}`,
          JSON.stringify({ email, createdAt: nowMs }),
          { expirationTtl: MAGIC_TTL_SECONDS }
        );
        const siteUrl = String(env.SITE_URL || "https://skillreceipt.com").replace(/\/+$/, "");
        const verifyUrl = `${siteUrl}/thanks.html#plus_magic=${encodeURIComponent(rawToken)}`;
        const delivery = await sendMagicLinkEmail(env, email, verifyUrl);
        if (delivery.devPreviewLink) {
          return jsonResponse(request, env, 200, { ...generic, devPreviewLink: delivery.devPreviewLink });
        }
        return jsonResponse(request, env, 200, generic);
      }

      if (request.method === "POST" && url.pathname === "/plus/verify-magic") {
        const body = await readJson(request);
        const rawToken = String(body.token || "").trim();
        if (!rawToken || rawToken.length < 20) throw new HttpError(400, "Invalid or expired link");

        const tokenHash = await sha256Hex(rawToken);
        const key = `magic:${tokenHash}`;
        const rawMagic = await env.ENTITLEMENTS_KV.get(key);
        if (!rawMagic) throw new HttpError(401, "This sign-in link has expired or already been used.");
        await env.ENTITLEMENTS_KV.delete(key);

        const { email } = JSON.parse(rawMagic);
        const ent = await getEntitlementByEmail(env.ENTITLEMENTS_KV, email);
        if (!isEntitlementActive(ent, nowMs)) {
          throw new HttpError(403, "No active Plus plan was found for this email.");
        }
        const token = await signEntitlementToken(ent, env.ENTITLEMENT_SIGNING_SECRET, nowMs);
        return jsonResponse(request, env, 200, {
          active: true,
          token,
          entitlement: {
            email: ent.email,
            plan: ent.plan,
            status: ent.status,
            currentPeriodEnd: ent.currentPeriodEnd
          }
        });
      }

      if (request.method === "GET" && url.pathname === "/plus/status") {
        const auth = request.headers.get("Authorization") || "";
        const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
        const claims = await verifyEntitlementToken(bearer, env.ENTITLEMENT_SIGNING_SECRET, nowMs);
        if (!claims) {
          return jsonResponse(request, env, 401, { active: false, error: "Invalid or expired token" });
        }
        const ent = await getEntitlementByEmail(env.ENTITLEMENTS_KV, claims.sub);
        const active = isEntitlementActive(ent, nowMs);
        const fresh = active ? await signEntitlementToken(ent, env.ENTITLEMENT_SIGNING_SECRET, nowMs) : null;
        return jsonResponse(request, env, 200, {
          active,
          token: fresh,
          entitlement: ent ? {
            email: ent.email,
            plan: ent.plan,
            status: ent.status,
            currentPeriodEnd: ent.currentPeriodEnd
          } : null
        });
      }

      if (request.method === "POST" && url.pathname === "/plus/portal") {
        const auth = request.headers.get("Authorization") || "";
        const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
        const claims = await verifyEntitlementToken(bearer, env.ENTITLEMENT_SIGNING_SECRET, nowMs);
        if (!claims) throw new HttpError(401, "Sign in with your checkout email first");
        const ent = await getEntitlementByEmail(env.ENTITLEMENTS_KV, claims.sub);
        if (!ent || !ent.stripeCustomerId || !env.STRIPE_SECRET_KEY) {
          throw new HttpError(404, "Direct portal session unavailable; use the Stripe customer portal login link.");
        }
        const body = await readJson(request);
        const siteUrl = String(env.SITE_URL || "https://skillreceipt.com").replace(/\/+$/, "");
        const returnUrl = typeof body.returnUrl === "string" && body.returnUrl.startsWith(siteUrl)
          ? body.returnUrl
          : `${siteUrl}/account.html`;
        const session = await stripeApi(env, "/v1/billing_portal/sessions", {
          method: "POST",
          form: { customer: ent.stripeCustomerId, return_url: returnUrl }
        });
        return jsonResponse(request, env, 200, { url: session.url });
      }

      return jsonResponse(request, env, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof HttpError) {
        return jsonResponse(request, env, err.status, { error: err.message });
      }
      console.error("worker_error", err && err.message ? err.message : String(err));
      return jsonResponse(request, env, 500, { error: "Internal server error" });
    }
  }
};

})();
const __srMagic56 = (() => {
/* SkillReceipt v56: protects POST /api/plus/magic-link (Plus sign-in links) so scripts cannot burn Workers KV writes or Stripe lookups.
   Background: the route wrote KV key rl:magic:<hash> for EVERY valid email (Plus customer or not), and for emails with Plus a
   second key magic:<token>. Workers Free allows 1,000 KV writes/day, shared with Stripe entitlements, so a script posting random
   emails could lock Plus sign-in and purchases out for the rest of the day (the v55 notes list this as the main remaining KV writer).
   v56:
   1. gate(): a crawler/script User-Agent, a request that does not come from one of our own pages (Sec-Fetch-Site same-origin and not a
      navigation; or, on older browsers, a same-host Origin/Referer), or a body that is not JSON gets the SAME generic 200 answer a
      non-Plus email gets. No KV, no D1, no Stripe, no email, so the answer does not reveal whether an email has Plus.
   2. gate(): an in-memory limit per address (5 requests per 10 minutes per isolate; address never stored) answers 429.
   3. limit(): the one-link-per-email-per-minute rule and a daily ceiling (MAGIC_DAILY_LIMIT, default 200 requests per UTC day, which also
      bounds Stripe lookups) are atomic D1 upserts (migration 0008: magic_rl, magic_day). Only a SHA-256 of the email is stored, for 1 minute.
      If D1 is missing or errors, limits fall back to memory (per isolate, ceiling min(limit, 60)); KV is never used for limits.
      MAGIC_DB_OFF="true" forces the memory fallback.
   After this, an unknown email costs zero KV writes; a real Plus email costs 1 (magic:<token>). */
const GENERIC = "If an active Plus purchase matches that email, we sent a sign-in link.";
const RATE_MSG = "Please wait a minute before requesting another link.";
const ADDR_MSG = "Please wait a few minutes before requesting another link.";
const CEIL_MSG = "We are getting a lot of sign-in requests right now. Please try again later today, or use the restore link from your checkout.";
const BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|lighthouse|pingdom|uptime|scrapy|okhttp|phantom|embedly|ahrefs|semrush|mj12|petal|bytespider|gptbot|claude|perplexity|google-inspectiontool|apis-google|mediapartners|feedfetcher|preview|postman|insomnia|httpie|libwww|requests|aiohttp|undici|deno|bun\//i;
const IP_WINDOW_MS = 600000, IP_MAX = 5, MEM_CAP = 60, DEFAULT_DAILY = 200;
const ipHits = new Map(), memEmail = new Map(), memDay = { day: "", n: 0 };
let rand = Math.random;

function lookedLikeBot(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (!ua.trim() || BOT_RE.test(ua)) return true;
  if (/headless/i.test(ua)) return String(request.headers.get("Sec-Fetch-Site") || "").toLowerCase() !== "same-origin";
  return false;
}
function fromOwnPage(request, url) {
  const h = (n) => String(request.headers.get(n) || "").toLowerCase();
  const site = h("Sec-Fetch-Site");
  if (site) {
    if (site !== "same-origin") return false;
    const mode = h("Sec-Fetch-Mode"), dest = h("Sec-Fetch-Dest");
    return !(mode === "navigate" || (dest && dest !== "empty"));
  }
  const origin = request.headers.get("Origin");
  if (origin && origin !== "null") { try { return new URL(origin).host === url.host; } catch { return false; } }
  const ref = request.headers.get("Referer");
  if (!ref) return false;
  try { return new URL(ref).host === url.host; } catch { return false; }
}
function db(env) {
  if (String((env && env.MAGIC_DB_OFF) || "").toLowerCase() === "true") return null;
  return (env && (env.VISITS_DB || env.ACCOUNTS_DB)) || null;
}
function dailyLimit(env) { const n = Number(env.MAGIC_DAILY_LIMIT ?? DEFAULT_DAILY); return Number.isFinite(n) ? Math.floor(n) : DEFAULT_DAILY; }
async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
function logErr(tag, e) { try { console.error(tag, String((e && e.message) || e).slice(0, 160)); } catch { /* ignore */ } }

/* Synchronous, no I/O. Returns null (go on), { generic: true } or { limit: message }. */
function gate(request, env, nowMs) {
  const url = new URL(request.url);
  if (lookedLikeBot(request) || !fromOwnPage(request, url) || !/json/i.test(request.headers.get("Content-Type") || "")) return { generic: true };
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (ip) {
    if (ipHits.size > 5000) ipHits.clear();
    const r = ipHits.get(ip);
    if (!r || nowMs - r.t > IP_WINDOW_MS) ipHits.set(ip, { t: nowMs, n: 1 });
    else if (++r.n > IP_MAX) return { limit: ADDR_MSG };
  }
  return null;
}

/* Returns null when the request may go on, or the message to send with HTTP 429. Never throws, never touches KV. */
async function limit(env, email, nowMs, windowSec) {
  const lim = dailyLimit(env);
  if (!(lim > 0)) return CEIL_MSG;
  const h = await sha("rl:magic:" + email), day = new Date(nowMs).toISOString().slice(0, 10);
  const d = db(env);
  if (d) {
    try {
      const r = await d.batch([
        d.prepare("DELETE FROM magic_rl WHERE h IN (SELECT h FROM magic_rl WHERE until_ms < ?1 LIMIT 100)").bind(nowMs),
        d.prepare(`INSERT INTO magic_rl (h, until_ms) VALUES (?1, ?2) ON CONFLICT(h) DO UPDATE SET until_ms = excluded.until_ms
            WHERE magic_rl.until_ms <= ?3 RETURNING h`).bind(h, nowMs + windowSec * 1000, nowMs)
      ]);
      if (!((r[1] && r[1].results) || []).length) return RATE_MSG;
      const c = await d.prepare(`INSERT INTO magic_day (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n`).bind(day, lim).first();
      if (!c) return CEIL_MSG;
      if (rand() < 0.05) { try { await d.prepare("DELETE FROM magic_day WHERE day < ?1").bind(new Date(nowMs - 7 * 86400000).toISOString().slice(0, 10)).run(); } catch (e) { logErr("magic_d1_clean_error", e); } }
      return null;
    } catch (e) { logErr("magic_d1_error", e); /* fall through to memory */ }
  }
  if (memEmail.size > 2000) memEmail.clear();
  const until = memEmail.get(h);
  if (until && until > nowMs) return RATE_MSG;
  if (memDay.day !== day) { memDay.day = day; memDay.n = 0; }
  if (memDay.n >= Math.min(lim, MEM_CAP)) return CEIL_MSG;
  memEmail.set(h, nowMs + windowSec * 1000); memDay.n++;
  return null;
}
return { GENERIC, gate, limit, _test: { ipHits, memEmail, memDay, setRandom: (f) => { rand = f || Math.random; } } };
})();
const __srAdmin = (() => {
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

const ADMIN_API_VERSION = "v53";
const TZ = "America/New_York";
const DAY_MS = 86400000;
const TTL = { stripe: 45, entitlements: 300, traffic: 60, search: 900, clicks: 120, health: 30, events: 15 };
const EVENTS_KEY = "admin:events";
const GSC_LAST_KEY = "admin:gsc:last";
const CLICK_DAILY_CAP = 800;
const MAX_EVENTS = 100;
const MAX_FAILS_PER_DAY = 20;  // v56: was 200. Each failed-webhook log entry is a KV write, and anyone can post a bad signature
const CLICK_KEYS = ["treehouse", "loopcv", "jobcopilot", "nclexdeck", "amazon", "coursera", "edx", "udemy", "simplilearn",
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
function maskEmail(email) {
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
function etDate(ms) {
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
function _resetAccessCache() { jwksCache.team = ""; jwksCache.at = 0; jwksCache.keys = []; memCache.clear(); }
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
async function verifyAccess(request, env, nowSec = Math.floor(Date.now() / 1000)) {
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
const DEFAULT_START_MS = Date.UTC(2026, 10, 26, 5, 0, 0);
const CONFIG_KEY = "admin:config";
const CAP_DAYS = { stripe: 90, traffic: 30, clicks: 90, search: 90 };
const ALL_DAYS = { stripe: null, traffic: 30, clicks: 90, search: 28 };
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|phantom|lighthouse|pingdom|uptime|curl|wget|python|httpclient|okhttp|go-http|java\/|axios|node-fetch|scrapy|facebookexternalhit|embedly|bingpreview/i;

function etParts(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
function etLocalToUtc(y, mo, d, h = 0, mi = 0) {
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
function parseStart(v) {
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
async function resolveRange(env, url, nowMs = Date.now()) {
  const cfg = await readConfig(env);
  const envStart = parseStart(env.ANALYTICS_START);
  let startMs, source;
  if (cfg) { startMs = cfg.startMs; source = "admin"; }
  else if (envStart != null) { startMs = envStart; source = "env"; }
  else { startMs = DEFAULT_START_MS; source = "default"; }
  const qs = url && url.searchParams;
  const all = !!(qs && qs.get("range") === "all");
  const fromQ = qs && qs.get("from") ? parseStart(qs.get("from")) : null;
  if (fromQ != null && !all) { startMs = fromQ; source = "custom"; }
  const excludeTest = !(qs && qs.get("test") === "include");
  const future = startMs > nowMs;
  if (future) startMs = nowMs;
  return { mode: all ? "all" : "since", startMs, source, setAt: cfg ? cfg.setAt || null : null, future, nowMs,
    envStartMs: envStart, defaultStartMs: DEFAULT_START_MS, excludeTest, key: (all ? "all" : `s${startMs}`) + (excludeTest ? "" : ":t") };
}
function allRange(nowMs = Date.now(), startMs = DEFAULT_START_MS) {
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
    envStartMs: range.envStartMs == null ? null : range.envStartMs, defaultStartMs: range.defaultStartMs, excludeTest: range.excludeTest !== false, capDays: CAP_DAYS, allDays: ALL_DAYS };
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
function isLikelyBot(ua) { return !ua || BOT_UA.test(ua); }
/* v52: test / internal accounts. Matches ADMIN_EMAILS, the optional ADMIN_TEST_EMAILS list (exact emails, or "@domain" suffixes),
   reserved sample domains (example.com/org/net, *.invalid, localhost) and "+test" / "+qa" plus-addresses. */
function testEmailMatch(env, email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e) return false;
  if (/@(example\.(com|org|net)|[^@]*\.invalid|localhost)$/.test(e)) return true;
  if (/\+(test|qa|sr-?test)[^@]*@/.test(e)) return true;
  const list = [env && env.ADMIN_EMAILS || "admin@example.invalid", env && env.ADMIN_TEST_EMAILS || ""].join(",").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.some((t) => (t.startsWith("@") ? e.endsWith(t) : e === t));
}

async function stripeSection(env, nowMs = Date.now(), range = null) {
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
  let internalExcluded = 0;
  const hideTest = range.excludeTest !== false;
  const notTest = (email) => { if (hideTest && testEmailMatch(env, email)) { internalExcluded++; return false; } return true; };
  const sessItems = sessions.items.filter(keep).filter(inWin).filter((s) => notTest(s.customer_details && s.customer_details.email || s.customer_email));
  const chargeItems = charges.items.filter(keep).filter(inWin).filter((c) => notTest(c.billing_details && c.billing_details.email || c.receipt_email));
  const subItems = subs.items.filter(keep).filter((s) => notTest(custEmail(s.customer)));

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
    if (isActive && end && end * 1000 <= nowMs + 30 * DAY_MS && end * 1000 >= nowMs) {
      renewals.push({ at: end * 1000, plan: subPlan(s), amountMonthly: Math.round(subMonthlyCents(s)), cancelAtPeriodEnd: !!s.cancel_at_period_end, email: maskEmail(custEmail(s.customer)) });
    }
    if (!inWin(s)) continue;
    if (s.status === "incomplete" || s.status === "incomplete_expired") continue; /* v52: an abandoned first payment is not a new subscription */
    started++;
    if (isActive) {
      active++;
      if (s.status === "past_due") pastDue++;
      const p = subPlan(s);
      if (p === "monthly") monthly++; else if (p === "yearly") yearly++;
      if (s.status !== "trialing") mrr += subMonthlyCents(s);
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
  const custList = cust.ok ? (cust.value.data || []).filter((c) => c.livemode !== false && (typeof c.created !== "number" || c.created * 1000 >= w.fromMs) && !(hideTest && testEmailMatch(env, c.email))) : null;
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
    internalExcluded,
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
async function entitlementsSection(env, nowMs = Date.now(), range = null) {
  range = range || allRange(nowMs);
  const kv = env.ENTITLEMENTS_KV;
  if (!kv) return { status: "needs_setup", missing: ["ENTITLEMENTS_KV binding"] };
  if (typeof kv.list !== "function") return { status: "error", error: "KV list not available" };
  const counts = { internalExcluded: 0, total: 0, active: 0, monthly: 0, yearly: 0, pass: 0, canceledButActive: 0, pastDue: 0, expired: 0, changedSinceStart: 0, activeChangedSinceStart: 0 };
  let cursor, pages = 0, truncated = false;
  do {
    const page = await kv.list({ prefix: "ent:", cursor, limit: 1000 });
    for (const k of page.keys || []) {
      counts.total++;
      const raw = await kv.get(k.name);
      let ent = null;
      try { ent = raw ? JSON.parse(raw) : null; } catch { ent = null; }
      if (!ent) continue;
      if (range.excludeTest !== false && testEmailMatch(env, ent.email || String(k.name).slice(4))) { counts.internalExcluded++; continue; }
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
async function recordWebhookOutcome(env, outcome) {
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
async function eventsSection(env, range = null) {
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
async function handleClick(request, env) {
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
async function clicksSection(env, nowMs = Date.now(), range = null) {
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
async function trafficSection(env, nowMs = Date.now(), range = null) {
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
    total: totals, d7: sumDays(7), d30: sumDays(31), days, dayBuckets: "UTC",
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
function _resetGscToken() { gscToken = { at: 0, token: "", exp: 0 }; }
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
async function searchSection(env, nowMs = Date.now(), range = null) {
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
      sitemaps: ((sitemapsRes && sitemapsRes.sitemap) || []).map((s) => ({ path: s.path, lastDownloaded: s.lastDownloaded, errors: Number(s.errors || 0), warnings: Number(s.warnings || 0), submitted: s.contents && s.contents[0] ? Number(s.contents[0].submitted || 0) : null, indexed: null })),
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
async function healthSection(env, origin) {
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
async function handleAdminRequest(request, env) {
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

return { ADMIN_API_VERSION, CLICK_KEYS, testEmailMatch, maskEmail, etDate, _resetAccessCache, verifyAccess, DEFAULT_START_MS, etLocalToUtc, parseStart, resolveRange, allRange, isLikelyBot, stripeSection, entitlementsSection, recordWebhookOutcome, eventsSection, handleClick, clicksSection, trafficSection, _resetGscToken, searchSection, healthSection, handleAdminRequest };
})();
const { handleAdminRequest, handleClick, recordWebhookOutcome, resolveRange, verifyAccess } = __srAdmin;
const __srV34 = (({ isLikelyBot, verifyAccess, resolveRange, allRange, DEFAULT_START_MS }) => {
/* SkillReceipt v34 unique-visitor tracking and retargeting helpers.
   Bundled into _worker.js by make_zip_v34.py. Uses the existing ENTITLEMENTS_KV
   binding (no new KV/D1 required). Never stores raw IPs, user-agents, or emails.
   Daily uniqueness can be counted without cookies (HMAC of IP+UA+day+secret).
   Returning/warm-audience stats prefer a first-party anonymous cookie (sr_aid),
   set only when the visitor has consented to analytics; otherwise a 30-day
   period hash of IP+UA is used as a cookieless fallback (see section notes). */

const VISITORS_API_VERSION = "v34";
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
function etDate(ms) {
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
async function dailyHash(env, nowMs, ip, ua) {
  return (await hmacHex(hashSecret(env), `d|${etDate(nowMs)}|${ip}|${uaNorm(ua)}`)).slice(0, 16);
}
async function periodHash(env, ip, ua) {
  // Stable within the hashing secret. Used only as a cookieless fallback when
  // sr_aid is absent. Rotating the optional VISITOR_HASH_SECRET starts a new series.
  return "f" + (await hmacHex(hashSecret(env), `p|v1|${ip}|${uaNorm(ua)}`)).slice(0, 15);
}
function newAid() {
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
function sanitizePath(p) {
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

async function resolveVisitorId(request, env, nowMs, body) {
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

async function recordVisit(env, { id, kind, path, nowMs }) {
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

async function recordClickAttribution(env, { id, nowMs, link }) {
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

async function handleVisit(request, env) {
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

async function recordClickForVisitor(request, env) {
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

async function visitorsSection(env, nowMs = Date.now(), range = null) {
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

function defaultPixels() {
  return { meta: { enabled: false, pixelId: "" }, tiktok: { enabled: false, pixelId: "" }, updatedAt: null };
}
function sanitizePixelId(kind, raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (kind === "meta") return META_ID_RE.test(s) ? s : null;
  if (kind === "tiktok") return TIKTOK_ID_RE.test(s) ? s.toUpperCase() : null;
  return null;
}
async function readPixels(env) {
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

async function retargetingSection(env, nowMs = Date.now(), range = null) {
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

async function handlePixelPublic(request, env) {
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

async function handlePixelAdmin(request, env, auth) {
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

async function enhanceAdmin(request, env, deps) {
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
return { VISITORS_API_VERSION, etDate, dailyHash, periodHash, newAid, sanitizePath, resolveVisitorId, recordVisit, recordClickAttribution, handleVisit, recordClickForVisitor, visitorsSection, defaultPixels, sanitizePixelId, readPixels, retargetingSection, handlePixelPublic, handlePixelAdmin, enhanceAdmin };
})(__srAdmin);
const { handleVisit, handlePixelPublic, enhanceAdmin, recordClickForVisitor } = __srV34;
/* SkillReceipt v24/v25 Pages _worker.js entry: the unchanged v20+ unlock worker plus the live admin API.
   v25 adds (inside admin.js): POST /api/admin/config (start date) and POST /api/admin/internal (exclude-this-browser cookie).
   New routes (all under /api, so _routes.json is unchanged):
   - GET  /api/admin/summary|stripe|entitlements|events|traffic|search|clicks|health|me  (Cloudflare Access JWT required)
   - POST /api/click   affiliate click beacon, counts only
   The existing POST /api/stripe/webhook is passed through untouched; after it answers, a short masked
   entry is appended to the admin event log in KV. */

const __v24 = {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/admin" || path.startsWith("/api/admin/")) return handleAdminRequest(request, env);
    if (path === "/api/click") return handleClick(request, env);
    if (request.method === "POST" && path === "/api/stripe/webhook" && env.ENTITLEMENTS_KV) {
      const copy = request.clone();
      const res = await base.fetch(request, env, ctx);
      const task = (async () => {
        try {
          if (res.status === 200) {
            const out = await res.clone().json().catch(() => ({}));
            const event = JSON.parse(await copy.text());
            await recordWebhookOutcome(env, { ok: true, duplicate: !!out.duplicate, event });
          } else {
            try { await copy.body?.cancel(); } catch { /* ignore */ }
            await recordWebhookOutcome(env, { ok: false, status: res.status });
          }
        } catch (e) { console.error("admin_log_error", e && e.message); }
      })();
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
      return res;
    }
    return base.fetch(request, env, ctx);
  }
};
/* Generated by /workspace/skillreceipt-v27-seo-tools (roadmap-slugs.json). SOC code -> pre-rendered roadmap slug. */
const ROADMAP_SLUGS = {
 "11-3021.00": "computer-and-information-systems-managers",
 "11-9021.00": "construction-managers",
 "11-9111.00": "medical-and-health-services-managers",
 "13-1031.00": "claims-adjusters-examiners-and-investigators",
 "13-1071.00": "human-resources-specialists",
 "13-1081.00": "logisticians",
 "13-1082.00": "project-management-specialists",
 "13-1111.00": "management-analysts",
 "13-1151.00": "training-and-development-specialists",
 "13-1161.00": "market-research-analysts-and-marketing-specialists",
 "13-2011.00": "accountants-and-auditors",
 "13-2051.00": "financial-and-investment-analysts",
 "13-2052.00": "personal-financial-advisors",
 "13-2053.00": "insurance-underwriters",
 "13-2072.00": "loan-officers",
 "13-2082.00": "tax-preparers",
 "15-1211.00": "computer-systems-analysts",
 "15-1211.01": "health-informatics-specialists",
 "15-1212.00": "information-security-analysts",
 "15-1221.00": "computer-and-information-research-scientists",
 "15-1231.00": "computer-network-support-specialists",
 "15-1232.00": "computer-user-support-specialists",
 "15-1241.00": "computer-network-architects",
 "15-1242.00": "database-administrators",
 "15-1243.00": "database-architects",
 "15-1244.00": "network-and-computer-systems-administrators",
 "15-1251.00": "computer-programmers",
 "15-1252.00": "software-developers",
 "15-1253.00": "software-qa-analysts-testers",
 "15-1254.00": "web-developers",
 "15-1255.00": "web-digital-interface-designers",
 "15-1255.01": "video-game-designers",
 "15-1299.01": "web-administrators",
 "15-1299.02": "geographic-information-systems-technologists-and-technicians",
 "15-1299.04": "penetration-testers",
 "15-1299.05": "information-security-engineers",
 "15-1299.06": "digital-forensics-analysts",
 "15-1299.07": "blockchain-engineers",
 "15-1299.08": "computer-systems-engineers-architects",
 "15-1299.09": "information-technology-project-managers",
 "15-2011.00": "actuaries",
 "15-2031.00": "operations-research-analysts",
 "15-2041.00": "statisticians",
 "15-2051.00": "data-scientists",
 "15-2051.01": "business-intelligence-analysts",
 "23-2011.00": "paralegals-and-legal-assistants",
 "25-2021.00": "elementary-school-teachers-except-special-education",
 "29-1011.00": "chiropractors",
 "29-1021.00": "dentists-general",
 "29-1031.00": "dietitians-and-nutritionists",
 "29-1051.00": "pharmacists",
 "29-1071.00": "physician-assistants",
 "29-1122.00": "occupational-therapists",
 "29-1123.00": "physical-therapists",
 "29-1124.00": "radiation-therapists",
 "29-1126.00": "respiratory-therapists",
 "29-1127.00": "speech-language-pathologists",
 "29-1131.00": "veterinarians",
 "29-1141.00": "registered-nurses",
 "29-1141.01": "acute-care-nurses",
 "29-1141.02": "advanced-practice-psychiatric-nurses",
 "29-1141.03": "critical-care-nurses",
 "29-1141.04": "clinical-nurse-specialists",
 "29-1151.00": "nurse-anesthetists",
 "29-1161.00": "nurse-midwives",
 "29-1171.00": "nurse-practitioners",
 "29-1215.00": "family-medicine-physicians",
 "29-1292.00": "dental-hygienists",
 "29-2011.00": "medical-and-clinical-laboratory-technologists",
 "29-2012.00": "medical-and-clinical-laboratory-technicians",
 "29-2031.00": "cardiovascular-technologists-and-technicians",
 "29-2032.00": "diagnostic-medical-sonographers",
 "29-2034.00": "radiologic-technologists-and-technicians",
 "29-2035.00": "magnetic-resonance-imaging-technologists",
 "29-2042.00": "emergency-medical-technicians",
 "29-2043.00": "paramedics",
 "29-2052.00": "pharmacy-technicians",
 "29-2053.00": "psychiatric-technicians",
 "29-2055.00": "surgical-technologists",
 "29-2056.00": "veterinary-technologists-and-technicians",
 "29-2061.00": "licensed-practical-nurses",
 "29-2072.00": "medical-records-specialists",
 "29-2081.00": "opticians-dispensing",
 "29-9091.00": "athletic-trainers",
 "31-1121.00": "home-health-aides",
 "31-1122.00": "personal-care-aides",
 "31-1131.00": "nursing-assistants",
 "31-1133.00": "psychiatric-aides",
 "31-2011.00": "occupational-therapy-assistants",
 "31-2021.00": "physical-therapist-assistants",
 "31-9011.00": "massage-therapists",
 "31-9091.00": "dental-assistants",
 "31-9092.00": "medical-assistants",
 "31-9093.00": "medical-equipment-preparers",
 "31-9096.00": "veterinary-assistants-and-laboratory-animal-caretakers",
 "31-9097.00": "phlebotomists",
 "33-2011.00": "firefighters",
 "33-3012.00": "correctional-officers-and-jailers",
 "33-3051.00": "police-and-sheriffs-patrol-officers",
 "33-9032.00": "security-guards",
 "39-5012.00": "hairdressers-hairstylists-and-cosmetologists",
 "39-9011.00": "childcare-workers",
 "41-9022.00": "real-estate-sales-agents",
 "43-3031.00": "bookkeeping-accounting-and-auditing-clerks",
 "43-4051.00": "customer-service-representatives",
 "43-6013.00": "medical-secretaries-and-administrative-assistants",
 "47-1011.00": "first-line-supervisors-of-construction-trades-and-extraction-workers",
 "47-2021.00": "brickmasons-and-blockmasons",
 "47-2031.00": "carpenters",
 "47-2051.00": "cement-masons-and-concrete-finishers",
 "47-2061.00": "construction-laborers",
 "47-2073.00": "operating-engineers-and-other-construction-equipment-operators",
 "47-2111.00": "electricians",
 "47-2141.00": "painters-construction-and-maintenance",
 "47-2152.00": "plumbers-pipefitters-and-steamfitters",
 "47-2181.00": "roofers",
 "47-2211.00": "sheet-metal-workers",
 "47-2221.00": "structural-iron-and-steel-workers",
 "47-2231.00": "solar-photovoltaic-installers",
 "47-4011.00": "construction-and-building-inspectors",
 "47-4021.00": "elevator-and-escalator-installers-and-repairers",
 "49-2022.00": "telecommunications-equipment-installers-and-repairers-except-line-installers",
 "49-3011.00": "aircraft-mechanics-and-service-technicians",
 "49-3021.00": "automotive-body-and-related-repairers",
 "49-3023.00": "automotive-service-technicians-and-mechanics",
 "49-3031.00": "bus-and-truck-mechanics-and-diesel-engine-specialists",
 "49-3042.00": "mobile-heavy-equipment-mechanics-except-engines",
 "49-9021.00": "heating-air-conditioning-and-refrigeration-mechanics-and-installers",
 "49-9041.00": "industrial-machinery-mechanics",
 "49-9051.00": "electrical-power-line-installers-and-repairers",
 "49-9062.00": "medical-equipment-repairers",
 "49-9071.00": "maintenance-and-repair-workers-general",
 "49-9081.00": "wind-turbine-service-technicians",
 "51-4041.00": "machinists",
 "51-4121.00": "welders-cutters-solderers-and-brazers",
 "51-8031.00": "water-and-wastewater-treatment-plant-and-system-operators",
 "51-9161.00": "computer-numerically-controlled-tool-operators",
 "53-2011.00": "airline-pilots-copilots-and-flight-engineers",
 "53-2012.00": "commercial-pilots",
 "53-2021.00": "air-traffic-controllers",
 "53-3032.00": "heavy-and-tractor-trailer-truck-drivers",
 "53-3033.00": "light-truck-drivers",
 "53-3051.00": "bus-drivers-school",
 "53-3052.00": "bus-drivers-transit-and-intercity",
 "53-3053.00": "shuttle-drivers-and-chauffeurs",
 "53-7021.00": "crane-and-tower-operators",
 "53-7051.00": "industrial-truck-and-tractor-operators"
};

/* SkillReceipt v27 Pages _worker.js entry: v24/v25 entry (unlock worker + admin API) unchanged, plus one SEO redirect.
   GET/HEAD /job.html?c=<SOC> or /job?c=<SOC> -> 301 /roadmaps/<slug>, only for SOC codes that have a pre-rendered page
   and only when no variant (v=), title (t=) or code= parameter is present. Every other request goes to the v24 entry.
   _routes.json adds "/job" and "/job.html" so these two paths reach the Worker; non-matching requests pass to static assets. */

function roadmapRedirect(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return null;
  const c = (url.searchParams.get("c") || "").trim();
  if (!c || url.searchParams.has("v") || url.searchParams.has("t") || url.searchParams.has("code")) return null;
  if (url.searchParams.getAll("c").length !== 1) return null;
  const slug = Object.prototype.hasOwnProperty.call(ROADMAP_SLUGS, c) ? ROADMAP_SLUGS[c] : null;
  if (!slug) return null;
  const rest = new URLSearchParams(url.search); rest.delete("c");
  const qs = rest.toString();
  return new Response(null, { status: 301, headers: { Location: `${url.origin}/roadmaps/${slug}${qs ? "?" + qs : ""}${url.hash}`, "Cache-Control": "public, max-age=3600" } });
}

const __v27 = {
  async fetch(request, env, ctx) {
    const r = roadmapRedirect(request);
    if (r) return r;
    return __v24.fetch(request, env, ctx);
  }
};
/* SkillReceipt v34 Pages _worker.js entry: v27 (unlock + admin + roadmap redirects)
   plus first-party unique visitors, retargeting aggregates, and pixel config.
   New routes (all under /api, so _routes.json is unchanged):
   - POST /api/visit     pageview beacon (hashes only; optional sr_aid cookie if consented)
   - GET  /api/pixels    public pixel config (IDs only when enabled; otherwise null)
   - GET  /api/admin/visitors|retargeting
   - POST /api/admin/pixels
   Existing /api/click also attributes returning-visitor clicks. */

const __v34 = {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/visit") return handleVisit(request, env);
    if (path === "/api/pixels") return handlePixelPublic(request, env);
    if (path === "/api/admin" || path.startsWith("/api/admin/")) {
      return enhanceAdmin(request, env, { handleAdminRequest, verifyAccess, resolveRange });
    }
    if (path === "/api/click") {
      const copy = request.clone();
      const res = await handleClick(request, env);
      const task = recordClickForVisitor(copy, env);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
      return res;
    }
    return __v27.fetch(request, env, ctx);
  }
};
const __srJobs = (() => {
/* SkillReceipt v37: live job openings for roadmaps and /jobs-openings — USAJOBS ONLY.
   Adzuna was dropped on Nov 28, 2026 (commercial use needs a licence; owner decision). source=adzuna is accepted
   for old cached pages but always answers {ok:false, reason:"disabled"} and never makes an outbound call.
   GET /api/jobs?source=usajobs&q=<job title>&l=<city, state or ZIP (optional)>&remote=true&series=2210&n=50
   - remote=true|1|yes passes RemoteIndicator=true to USAJOBS. The cache key includes that flag
     only when remote is on, so existing non-remote cache entries stay valid.
   - series= is one or more 4-digit OPM occupational series, passed as JobCategoryCode (semicolon-delimited).
     Keyword search does not treat "2210" as a series (live probe: Keyword=2210&RemoteIndicator=true returned 0).
     Keyword also searches the whole announcement, so a title like "IT Specialist" can return off-topic jobs.
   - q may be omitted when remote=true (all remote jobs) or when series= is set. Keyword is optional
     in the USAJOBS Search API; we only send it when q is at least 2 characters.
   - n= raises ResultsPerPage (default 6, max 50) for browse/series feeds. The cache key includes n only
     when it is not the default, so existing 6-result cache entries stay valid.
   - USAJOBS Search API: headers Authorization-Key (env USAJOBS_API_KEY) and User-Agent (env USAJOBS_EMAIL).
   Keys are read only from Cloudflare env secrets; they are never echoed, logged or sent to the browser.
   v55: answers are cached in D1 (ACCOUNTS_DB table jobs_api_cache, migration 0007) for JOBS_CACHE_HOURS (default 12)
   per query + location + remote + series + non-default n, plus the Cloudflare edge cache. Upstream calls are capped per
   UTC day by USAJOBS_DAILY_LIMIT (default 500) with an atomic D1 counter (jobs_api_calls). /api/jobs never reads or
   writes Workers KV any more: on Dec 2, 2026 a crawler burst made 500 uncached lookups (2 KV writes each) and used up
   the Free plan's 1,000 KV writes/day that Plus sign-in links and Stripe entitlements need. See v55 notes below.
   When the key is missing, the API errors, or the cap is hit, the route returns {ok:false, reason} with HTTP 200
   and the site shows only its prefilled search links. Bots never trigger an upstream call (cached data only),
   and bot misses are Cache-Control: no-store so they cannot occupy the public edge cache. */

const JOBS_API_VERSION = "v37";
const MAX_Q = 80, MAX_L = 60, PER_SOURCE = 6, MAX_PAGE = 50, MAX_SERIES = 30;
const BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|lighthouse|pingdom|uptime/i;

function json(status, obj, maxAge) {
  return new Response(JSON.stringify(obj), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    "X-Content-Type-Options": "nosniff"
  } });
}
function clean(s, max) { return String(s || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max); }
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

/* ---------- v55: D1 store (no Workers KV) ----------
   Tables (migration 0007, D1 database skillreceipt-accounts via ACCOUNTS_DB, or VISITS_DB like the v38 counters):
     jobs_api_cache (k PK, body, ok, fetched_ms, expires_ms)   jobs_api_calls (source, day) PK, n
   Writes per UTC day are bounded: 1 counter row per upstream call (<= USAJOBS_DAILY_LIMIT), 1 cache row per upstream
   call, and a clean-up batch (<= 200 expired cache rows + old counter rows) on about 2% of cache writes.
   With the default limit that is at most about 1,000-3,000 rows written/day, far under D1 Free's 100,000.
   Bots, direct visits to the API URL, cross-site callers and capped/rate-limited requests write nothing.
   If the binding/table is missing or D1 errors: reads count as a miss, writes are skipped (logged), and the daily cap
   falls back to an in-memory per-isolate counter (MEM_CAP) so real users still get openings. JOBS_DB_OFF="true" forces
   that fallback (edge cache + in-memory cap only). Nothing here ever throws to the caller. */
const JOBS_STORE_VERSION = "v55";
const MEM_CAP = 50;                       /* per isolate per UTC day, only while D1 is unavailable */
const CLEAN_ROWS = 200, CLEAN_P = 0.02, CALLS_KEEP_DAYS = 7, MAX_BODY = 250000;
const IP_WINDOW_MS = 600000, IP_MAX_UNCACHED = 40; /* uncached upstream lookups per address per 10 min (per isolate, in memory, never stored) */
const memCalls = new Map();               /* `${source}|${day}` -> n */
const ipHits = new Map();                 /* address -> { t, n } (in memory only) */
let __rand = Math.random;                 /* swappable for tests */

function jobsDb(env) {
  if (String((env && env.JOBS_DB_OFF) || "").toLowerCase() === "true") return null;
  return (env && (env.VISITS_DB || env.ACCOUNTS_DB)) || null;
}
function dailyLimit(env) { const lim = Number(env.USAJOBS_DAILY_LIMIT ?? 500); return Number.isFinite(lim) ? Math.floor(lim) : 500; }
function logErr(tag, e) { try { console.error(tag, String((e && e.message) || e).slice(0, 160)); } catch { /* ignore */ } }

async function cacheGet(db, key, nowMs) {
  if (!db) return null;
  try {
    const row = await db.prepare("SELECT body, ok FROM jobs_api_cache WHERE k = ?1 AND expires_ms > ?2").bind(key, nowMs).first();
    return row && typeof row.body === "string" ? { body: row.body, ok: Number(row.ok) === 1 } : null;
  } catch (e) { logErr("jobs_d1_read_error", e); return null; }
}

async function cachePut(db, key, body, ok, ttlSec, nowMs) {
  if (!db || typeof body !== "string" || body.length > MAX_BODY) return false;
  try {
    const s = [db.prepare(`INSERT INTO jobs_api_cache (k, body, ok, fetched_ms, expires_ms) VALUES (?1, ?2, ?3, ?4, ?5)
        ON CONFLICT(k) DO UPDATE SET body = excluded.body, ok = excluded.ok, fetched_ms = excluded.fetched_ms, expires_ms = excluded.expires_ms`)
      .bind(key, body, ok ? 1 : 0, nowMs, nowMs + ttlSec * 1000)];
    if (__rand() < CLEAN_P) {
      s.push(db.prepare("DELETE FROM jobs_api_cache WHERE k IN (SELECT k FROM jobs_api_cache WHERE expires_ms < ?1 LIMIT ?2)").bind(nowMs, CLEAN_ROWS));
      s.push(db.prepare("DELETE FROM jobs_api_calls WHERE day < ?1").bind(new Date(nowMs - CALLS_KEEP_DAYS * 86400000).toISOString().slice(0, 10)));
    }
    await db.batch(s);
    return true;
  } catch (e) { logErr("jobs_d1_write_error", e); return false; }
}

/* Atomic daily cap: one statement increments only while n < limit and returns the new n; no row back = capped.
   Returns { ok, n, store: "d1" | "memory" }. */
async function claimCall(env, source, nowMs) {
  const lim = dailyLimit(env);
  if (!(lim > 0)) return { ok: false, n: 0, store: "off" };
  const day = new Date(nowMs).toISOString().slice(0, 10);
  const db = jobsDb(env);
  if (db) {
    try {
      const row = await db.prepare(`INSERT INTO jobs_api_calls (source, day, n) VALUES (?1, ?2, 1)
          ON CONFLICT(source, day) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n`).bind(source, day, lim).first();
      return row ? { ok: true, n: Number(row.n) || 0, store: "d1" } : { ok: false, n: lim, store: "d1" };
    } catch (e) { logErr("jobs_d1_counter_error", e); }
  }
  const mk = `${source}|${day}`;
  if (memCalls.size > 20) memCalls.clear();
  const n = memCalls.get(mk) || 0;
  if (n >= Math.min(lim, MEM_CAP)) return { ok: false, n, store: "memory" };
  memCalls.set(mk, n + 1);
  return { ok: true, n: n + 1, store: "memory" };
}

/* Only our own pages may spend an upstream call. Browsers send Sec-Fetch-* on fetch(): require same-origin, a
   non-navigation request (Mode is not "navigate", Dest is "empty"). Older browsers without Sec-Fetch-* must send
   an Origin or Referer from this same host (fetch() from our pages does by default). Anything else (crawlers that
   found the API URL, curl, other sites) gets cached answers only. */
function fromOwnPage(request, url) {
  const h = (n) => String(request.headers.get(n) || "").toLowerCase();
  const site = h("Sec-Fetch-Site");
  if (site) {
    if (site !== "same-origin") return false;
    const mode = h("Sec-Fetch-Mode"), dest = h("Sec-Fetch-Dest");
    if (mode === "navigate" || (dest && dest !== "empty")) return false;
    return true;
  }
  const origin = request.headers.get("Origin");
  if (origin && origin !== "null") { try { return new URL(origin).host === url.host; } catch { return false; } }
  const ref = request.headers.get("Referer");
  if (!ref) return false;
  try { return new URL(ref).host === url.host; } catch { return false; }
}

function overIpBudget(request, nowMs) {
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!ip) return false;
  if (ipHits.size > 5000) ipHits.clear();
  const r = ipHits.get(ip);
  if (!r || nowMs - r.t > IP_WINDOW_MS) { ipHits.set(ip, { t: nowMs, n: 1 }); return false; }
  r.n++;
  return r.n > IP_MAX_UNCACHED;
}

function wantRemote(url) {
  const v = String(url.searchParams.get("remote") || "").toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/* Bot check (v55). v37-v54 let ANY bot User-Agent through when Sec-Fetch-Site was same-origin, so a crawler that
   renders pages with real Chromium (Googlebot, Bingbot and others do) spent upstream calls and cache writes for every
   roadmap page it rendered. Now a named crawler / script UA is always a bot; only the generic "HeadlessChrome" token
   (local previews, some privacy browsers) is still allowed from our own pages. An empty User-Agent is a bot.
   Bot "not_cached" answers must never be public-cached: a public max-age on
   that body was served to later real browsers and to curl with a Chrome UA. */
const HEADLESS_ONLY_RE = /headless/i;
const NAMED_BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|lighthouse|pingdom|uptime|scrapy|okhttp|phantom|embedly|ahrefs|semrush|mj12|petal|bytespider|gptbot|claude|perplexity|google-inspectiontool|apis-google|mediapartners|feedfetcher|preview/i;
function looksLikeBot(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (!ua.trim()) return true;
  if (NAMED_BOT_RE.test(ua)) return true;
  if (!HEADLESS_ONLY_RE.test(ua) && !BOT_RE.test(ua)) return false;
  const site = String(request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  return site !== "same-origin";
}

function wantSeries(url) {
  const raw = clean(url.searchParams.get("series"), 200);
  const out = [];
  const seen = new Set();
  for (const part of raw.split(/[;,]/)) {
    const c = part.replace(/\s+/g, "");
    if (!/^\d{4}$/.test(c) || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
    if (out.length >= MAX_SERIES) break;
  }
  return out;
}

function wantLimit(url, { q, remote, series } = {}) {
  const n = Number(url.searchParams.get("n"));
  const browse = (!q || q.length < 2) && (remote || (series && series.length));
  const def = browse ? MAX_PAGE : PER_SOURCE;
  if (Number.isFinite(n) && n >= 1) return Math.min(MAX_PAGE, Math.floor(n));
  return def;
}

function categoryCodes(m) {
  const raw = m.JobCategory || m.JobCategories || [];
  const list = Array.isArray(raw) ? raw : [raw];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const c = String((item && (item.Code || item.JobCategoryCode || item.code)) || "").replace(/\D/g, "").slice(0, 4);
    if (!/^\d{4}$/.test(c) || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

async function callUsajobs(env, { q, l, remote, series, limit }) {
  const u = new URL("https://data.usajobs.gov/api/Search");
  if (q) u.searchParams.set("Keyword", q);
  if (l) u.searchParams.set("LocationName", l);
  if (remote) u.searchParams.set("RemoteIndicator", "true");
  if (series && series.length) u.searchParams.set("JobCategoryCode", series.join(";"));
  u.searchParams.set("ResultsPerPage", String(limit || PER_SOURCE));
  u.searchParams.set("SortField", "OpenDate"); u.searchParams.set("SortDirection", "Desc");
  const res = await fetch(u.toString(), { headers: { "Host": "data.usajobs.gov", "User-Agent": env.USAJOBS_EMAIL, "Authorization-Key": env.USAJOBS_API_KEY, "Accept": "application/json" } });
  if (res.status === 401 || res.status === 403) return { ok: false, reason: "auth" };
  if (res.status === 429) return { ok: false, reason: "quota" };
  if (!res.ok) return { ok: false, reason: "upstream" };
  const data = await res.json();
  const items = (data && data.SearchResult && data.SearchResult.SearchResultItems) || [];
  const results = items.slice(0, limit || PER_SOURCE).map((it) => {
    const m = it.MatchedObjectDescriptor || {};
    const rem = (m.PositionRemuneration || [])[0] || {};
    const cats = categoryCodes(m);
    const row = {
      title: clean(m.PositionTitle, 140),
      org: clean(m.OrganizationName || m.DepartmentName, 120),
      loc: clean(m.PositionLocationDisplay, 120),
      pay: payRange(rem.MinimumRange, rem.MaximumRange, USA_INTERVAL[rem.RateIntervalCode] || ""),
      url: httpsUrl(m.PositionURI || (m.ApplyURI || [])[0]),
      posted: clean(m.PublicationStartDate, 30),
      closes: clean(m.ApplicationCloseDate, 30)
    };
    if (cats.length) row.cats = cats;
    return row;
  }).filter((x) => x.title && x.url);
  return { ok: true, results, total: Number(data && data.SearchResult && data.SearchResult.SearchResultCountAll) || results.length };
}

async function handleJobs(request, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { ok: false, reason: "method" });
  const url = new URL(request.url);
  const source = url.searchParams.get("source");
  if (source === "adzuna") return json(200, { ok: false, source, reason: "disabled", version: JOBS_API_VERSION }, 86400);
  if (source !== "usajobs") return json(400, { ok: false, reason: "source" });
  const q = clean(url.searchParams.get("q"), MAX_Q);
  const l = clean(url.searchParams.get("l"), MAX_L);
  const remote = wantRemote(url);
  const series = wantSeries(url);
  const limit = wantLimit(url, { q, remote, series });
  if (q.length < 2 && !remote && !series.length) return json(400, { ok: false, reason: "query" });
  const configured = !!(env.USAJOBS_API_KEY && env.USAJOBS_EMAIL);
  if (!configured) return json(200, { ok: false, source, reason: "not_configured", version: JOBS_API_VERSION }, 300);

  const norm = `${source}|${q.toLowerCase()}|${l.toLowerCase()}${remote ? "|remote" : ""}${series.length ? "|series:" + series.join(",") : ""}${limit !== PER_SOURCE ? "|n:" + limit : ""}`;
  const key = `jobs:v37:${await sha(norm)}`; /* same key as v37-v54 so the warm edge cache keeps working */
  const ttl = Math.round(hours(env) * 3600);
  const nowMs = Date.now();
  const JH = { "Content-Type": "application/json; charset=utf-8" };
  const edge = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const edgeKey = new Request(`https://jobs-cache.skillreceipt.internal/${key}`);
  const bg = (p) => { const t = Promise.resolve(p).catch((e) => logErr("jobs_bg_error", e)); if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(t); };
  const edgePut = (body, maxAge) => { if (edge) bg(edge.put(edgeKey, new Response(body, { headers: { ...JH, "Cache-Control": `public, max-age=${maxAge}` } }))); };
  if (edge) { try { const hit = await edge.match(edgeKey); if (hit) return hit; } catch (e) { logErr("jobs_edge_error", e); } }

  /* v55: D1 cache (replaces the v37 ENTITLEMENTS_KV jobs:v37:* read; old KV entries are ignored and expire on their own within 12 h). */
  const db = jobsDb(env);
  const cached = await cacheGet(db, key, nowMs);
  if (cached) {
    edgePut(cached.body, cached.ok ? ttl : 300);
    return new Response(cached.body, { headers: { ...JH, "Cache-Control": `public, max-age=${cached.ok ? 3600 : 300}`, "X-Jobs-Cache": "d1" } });
  }

  /* Uncached: only real visitors on our own pages may spend an upstream call (and the D1 writes that follow). */
  if (looksLikeBot(request) || !fromOwnPage(request, url)) return json(200, { ok: false, source, reason: "not_cached" }); /* no-store: do not poison the edge cache */
  if (overIpBudget(request, nowMs)) return json(200, { ok: false, source, reason: "busy" });
  const claim = await claimCall(env, source, nowMs);
  if (!claim.ok) return json(200, { ok: false, source, reason: "daily_cap" }, 600);

  let out;
  try { out = await callUsajobs(env, { q, l, remote, series, limit }); }
  catch { out = { ok: false, reason: "upstream" }; }
  if (!out.ok) {
    /* short negative cache so a failing or exhausted API is not hammered */
    const negTtl = out.reason === "quota" ? 3600 : 900;
    const body = JSON.stringify({ ok: false, source, reason: out.reason, version: JOBS_API_VERSION });
    bg(cachePut(db, key, body, false, negTtl, nowMs));
    edgePut(body, Math.min(negTtl, 300));
    return json(200, JSON.parse(body), 300);
  }
  const body = JSON.stringify({ ok: true, source, q, l, remote, series: series.join(";"), n: limit, results: out.results, total: out.total, fetchedAt: new Date(nowMs).toISOString(), version: JOBS_API_VERSION });
  bg(cachePut(db, key, body, true, ttl, nowMs));
  edgePut(body, ttl);
  return new Response(body, { headers: { ...JH, "Cache-Control": "public, max-age=3600", "X-Jobs-Cache": "miss", "X-Jobs-Store": claim.store } });
}

return { handleJobs, JOBS_API_VERSION, JOBS_STORE_VERSION, looksLikeBot, fromOwnPage, claimCall, _test: { memCalls, ipHits, setRandom: (f) => { __rand = f || Math.random; } } };
})();
const { handleJobs } = __srJobs;
/* SkillReceipt v36 Pages _worker.js entry: v34 (unlock + admin + redirects + visitors/pixels)
   plus GET /api/jobs (live USAJOBS / Adzuna openings, keys server-side, cached). _routes.json unchanged. */

const __v36 = {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/jobs") return handleJobs(request, env, ctx);
    return __v34.fetch(request, env, ctx);
  }
};
const __srAccounts = (() => {
/* SkillReceipt v37 email policy: every email the worker sends is transactional or relationship content under
   CAN-SPAM (15 U.S.C. 7702(17)): sign-in links, account notices, alert confirmations, the job-alert digests and
   reminders a member asked for. No affiliate links, course promos, Plus upsells, newsletter content or marketing CTAs.
   sendEmail() calls assertInformational() before ANY channel (including dev), so a template that breaks the rules
   cannot be sent. The same lists are used by test/email-v37.test.mjs and make_zip_v37.py. */

/* Hosts an email may link to. Job postings link only to USAJOBS. */
const ALLOWED_LINK_HOSTS = ["skillreceipt.com", "www.skillreceipt.com", "usajobs.gov", "www.usajobs.gov"];

/* Affiliate / course / shopping / checkout domains and tracking parameters. */
const AFFILIATE_RE = /amazon\.|amzn\.|coursera|udemy|edx\.org|linkedin\.com\/learning|skillshare|pluralsight|datacamp|udacity|comptia\.org\/(?:store|shop)|impact\.com|sjv\.io|pxf\.io|ojrq\.net|anrdoezrs|jdoqocy|tkqlhce|dpbolvw|kqzyfj|commission-junction|cj\.com|awin1?\.|shareasale|partnerize|flexoffers|rakuten|linksynergy|clickbank|buy\.stripe\.com|checkout\.stripe\.com|paypal\.com\/(?:webapps|checkoutnow)|[?&](?:tag|aff(?:id|_id)?|affiliate|ref|refid|irclickid|clickid|subid|utm_[a-z]+)=/i;

/* Upsell / promotional wording. Checked against each template's fixed wording (user and job data excluded). */
const UPSELL_RE = /\b(?:upgrade|go plus|get plus|try plus|join plus|with plus|plus members|skillreceipt plus|unlock (?:more|premium|everything|all)|premium|subscribe now|sign up now|\d+\s?% off|discount|coupon|promo(?:tion|code)?|deals?|on sale|limited[- ]time|special offer|free trial|enrol(?:l|ment)|courses?|bootcamp|sponsored|advertis\w*|newsletter|recommended for you|shop now|buy now|order now|act now|don['’]t miss|last chance|earn money|refer a friend|referral|affiliate)\b/i;

class EmailPolicyError extends Error {}

function emailLinks(text) { return String(text || "").match(/https?:\/\/[^\s<>"')]+/g) || []; }

function linkAllowed(url, extraHosts = []) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" && !(u.hostname === "localhost" || u.hostname === "127.0.0.1")) return false;
  const host = u.hostname.toLowerCase();
  return [...ALLOWED_LINK_HOSTS, ...extraHosts].includes(host) && !AFFILIATE_RE.test(url);
}

/* msg = { kind, subject, text, skeleton, skeletonSubject, headers }. skeleton/skeletonSubject = the template rendered with placeholder data. */
function assertInformational(msg, env = {}) {
  const extra = [];
  try { if (env.SITE_URL) extra.push(new URL(env.SITE_URL).hostname.toLowerCase()); } catch {}
  if (!msg || !msg.kind || !msg.subject || !msg.text || msg.skeleton === undefined) throw new EmailPolicyError("email must come from email-templates-v37.js");
  const all = `${msg.subject}\n${msg.text}`;
  if (AFFILIATE_RE.test(all)) throw new EmailPolicyError(`${msg.kind}: affiliate, shopping or tracking link`);
  for (const l of emailLinks(all)) if (!linkAllowed(l, extra)) throw new EmailPolicyError(`${msg.kind}: link host not allowed (${l.slice(0, 60)})`);
  const fixed = `${msg.skeletonSubject || msg.subject}\n${msg.skeleton}`;
  if (UPSELL_RE.test(fixed)) throw new EmailPolicyError(`${msg.kind}: promotional wording (${UPSELL_RE.exec(fixed)[0]})`);
  if (/^(alert_digest|reminder|followup)$/.test(msg.kind)) { /* v38: tracker follow-up reminders too */
    const h = msg.headers || {};
    if (!/^<https:\/\/[^>]+\/api\/email\/unsubscribe\?/.test(h["List-Unsubscribe"] || "") || h["List-Unsubscribe-Post"] !== "List-Unsubscribe=One-Click")
      throw new EmailPolicyError(`${msg.kind}: missing one-click unsubscribe headers`);
    if (!/Unsubscribe \(one click\): https:\/\//.test(msg.text)) throw new EmailPolicyError(`${msg.kind}: missing unsubscribe link in body`);
  }
  return true;
}

/* SkillReceipt v37 email templates. Plain text only, no tracking. Every email is informational
   (see email-policy-v37.js). Each template returns { kind, subject, text, skeleton, headers? };
   "skeleton" is the same email rendered with placeholder data, so the wording check never trips on
   a member's own job titles or roles. POSTAL_ADDRESS is optional: shown in the footer only if set. */

const P = { link: "https://skillreceipt.com/x", url: "https://skillreceipt.com/x", s: "X" };

function footer(env, why, unsubUrl, manageUrl) {
  const lines = ["", "", "--", why];
  if (manageUrl) lines.push(`Change what you get: ${manageUrl}`);
  if (unsubUrl) lines.push(`Unsubscribe (one click): ${unsubUrl}`);
  lines.push("SkillReceipt · skillreceipt.com" + (env && env.POSTAL_ADDRESS ? ` · ${String(env.POSTAL_ADDRESS).trim()}` : ""));
  return lines.join("\n");
}
const oneLine = (s, n = 140) => String(s == null ? "" : s).replace(/[\r\n\t]+/g, " ").trim().slice(0, n);
function unsubHeaders(unsubUrl) { return { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }; }
function make(kind, render, data, env) {
  const r = render(data, env);
  const sk = render(Object.fromEntries(Object.keys(data).map((k) => [k, Array.isArray(data[k]) ? data[k].map(() => ({ title: "X", org: "X", loc: "X", url: P.url, closes: "" })) : typeof data[k] === "boolean" ? data[k] : P[k] || P.s])), {});
  return { kind, subject: r.subject, text: r.text, skeleton: sk.text, skeletonSubject: sk.subject, ...(r.headers ? { headers: r.headers } : {}) };
}

/* Sign-in or account-creation link (sent only when the person asks). */
function signInEmail(env, { link, isNew }) {
  return make(isNew ? "signup" : "signin", (d, e) => ({
    subject: d.isNew ? "Finish creating your SkillReceipt account" : "Your SkillReceipt sign-in link",
    text: `${d.isNew ? "Finish creating your SkillReceipt account" : "Sign in to SkillReceipt"} by opening this one-time link within 15 minutes:\n\n${d.link}\n\nThe link works once. If you didn't ask for it, ignore this email and nothing will change.` +
      footer(e, "You're getting this because someone entered this email address on skillreceipt.com.")
  }), { link, isNew: !!isNew }, env);
}

/* Double opt-in confirmation for job alerts. */
function alertsConfirmEmail(env, { link, freq }) {
  return make("alerts_confirm", (d, e) => ({
    subject: "Confirm your SkillReceipt job alerts",
    text: `Please confirm you want SkillReceipt job alert emails by opening this link within 7 days:\n\n${d.link}\n\nAfter you confirm, you'll get ${d.freq === "daily" ? "up to one email a day" : "about one email a week"} when new federal openings from USAJOBS match your saved roles. If you didn't ask for alerts, ignore this email and you won't get any.` +
      footer(e, "You're getting this because job alerts were turned on for this email address in a SkillReceipt account.")
  }), { link, freq: freq === "daily" ? "daily" : "weekly" }, env);
}

/* Job-alert digest: federal openings from USAJOBS that match the roles the member saved. */
function alertDigestEmail(env, { roles, freq, jobs, manageUrl, unsubUrl }) {
  return make("alert_digest", (d, e) => {
    const list = (d.jobs || []).slice(0, 10);
    const body = list.length
      ? list.map((j) => `• ${oneLine(j.title)}\n  ${[oneLine(j.org, 80), oneLine(j.loc, 80)].filter(Boolean).join(" · ")}${j.closes ? `\n  Closes ${oneLine(j.closes, 20)}` : ""}\n  ${j.url}`).join("\n\n")
      : "No new federal openings matched your roles this time.";
    return {
      subject: `Job alert: ${list.length} new federal opening${list.length === 1 ? "" : "s"} for ${oneLine(d.roles, 60)}`,
      text: `New federal openings from USAJOBS that match your saved roles (${oneLine(d.roles, 200)}):\n\n${body}\n\nEach link opens the original posting on USAJOBS. Check every posting at its source, and never pay to apply.` +
        footer(e, `You're getting this ${d.freq === "daily" ? "daily" : "weekly"} because you confirmed SkillReceipt job alerts.`, d.unsubUrl, d.manageUrl),
      headers: unsubHeaders(d.unsubUrl)
    };
  }, { roles, freq, jobs, manageUrl, unsubUrl }, env);
}

/* Renewal reminder for a certification or license the member added. */
function reminderEmail(env, { title, due, manageUrl, unsubUrl }) {
  return make("reminder", (d, e) => ({
    subject: `Reminder: ${oneLine(d.title, 80)} is due ${oneLine(d.due, 20)}`,
    text: `This is the reminder you set in your SkillReceipt account:\n\n${oneLine(d.title)}\nDue: ${oneLine(d.due, 20)}\n\nCheck the official renewal requirements before the date.` +
      footer(e, "You're getting this because you added this reminder and turned on reminder emails.", d.unsubUrl, d.manageUrl),
    headers: unsubHeaders(d.unsubUrl)
  }), { title, due, manageUrl, unsubUrl }, env);
}

/* v38: application-tracker follow-up reminder (the member set a follow-up date on a tracked application). */
function trackerFollowUpEmail(env, { title, employer, status, date, manageUrl, unsubUrl }) {
  return make("followup", (d, e) => ({
    subject: `Follow-up reminder: ${oneLine(d.title, 70)}${d.employer ? ` at ${oneLine(d.employer, 50)}` : ""}`,
    text: `This is the follow-up date you set in your SkillReceipt application tracker:\n\n${oneLine(d.title)}${d.employer ? `\nEmployer: ${oneLine(d.employer, 80)}` : ""}\nStatus: ${oneLine(d.status, 30)}\nFollow up on: ${oneLine(d.date, 20)}\n\nIf you haven't heard back yet, this is the date you planned to check in with the employer.` +
      footer(e, "You're getting this because you set a follow-up date on this application and turned on reminder emails.", d.unsubUrl, d.manageUrl),
    headers: unsubHeaders(d.unsubUrl)
  }), { title, employer: employer || "", status, date, manageUrl, unsubUrl }, env);
}

/* Account notices: factual confirmations of changes the member made. */
const NOTICES = {
  deleted: ["Your SkillReceipt account was deleted", "Your SkillReceipt account and the data saved in it were deleted, as you asked. Backups expire within 30 days. If you didn't do this, reply to this email."],
  alerts_off: ["SkillReceipt job alerts are off", "Job alert emails are now off for this address. You won't get more alert emails unless you turn them on again in your account."],
  alerts_confirmed: ["SkillReceipt job alerts confirmed", "Your job alerts are confirmed. You can change roles, locations or frequency in your account at any time."]
};
function accountNoticeEmail(env, { notice }) {
  if (!NOTICES[notice]) throw new Error("unknown notice " + notice);
  return make("account_notice", (d, e) => ({ subject: NOTICES[notice][0], text: NOTICES[notice][1] + footer(e, "You're getting this because of a change to your SkillReceipt account.") }), { notice }, env);
}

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

const ACCOUNTS_API_VERSION = "v38";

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
function accountsEnabled(env) { return String(env.ACCOUNTS_ENABLED || "").toLowerCase() === "true" && !!env.ACCOUNTS_DB; }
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
  let confirmFreq = "weekly";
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
    confirmFreq = freq;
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
    const r = await sendEmail(env, { to: u.email, link, ...alertsConfirmEmail(env, { link, freq: confirmFreq }) });
    devLink = r.devLink;
  }
  return { ...(await accountView(env, u, now)), ...(devLink ? { devConfirmLink: devLink } : {}) };
}

/* ---------- unsubscribe links (no login needed) ---------- */
async function unsubscribeSig(env, uid) { return b64url(await hmac(String(env.ENTITLEMENT_SIGNING_SECRET || ""), "unsub:" + uid)).slice(0, 32); }
async function unsubscribeUrl(env, uid, base, kind) { return `${base}/api/email/unsubscribe?u=${encodeURIComponent(uid)}&s=${await unsubscribeSig(env, uid)}${kind === "reminders" ? "&k=reminders" : ""}`; }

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
async function handleAccounts(request, env, ctx, nowMs) {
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
return { ACCOUNTS_API_VERSION, accountsEnabled, unsubscribeSig, unsubscribeUrl, handleAccounts };
})();
const { handleAccounts } = __srAccounts;
const __srV38v = (({ isLikelyBot, CLICK_KEYS }, { etDate, sanitizePath, resolveVisitorId }) => {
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

const VISITORS_D1_VERSION = "v38";
const PV_DAILY_CEILING = 20000;
const CLICK_DAILY_CEILING = 800;   /* same as the v24 click cap */
const DAY_MS = 86400000;
const KEEP_DAYS = 120, PROFILE_KEEP_DAYS = 400, READ_DAYS = 100;
const TOTAL = "";                          /* uv_day_paths row with path "" = the day's counted page views */
const TOTAL_BUCKET = -1, TOTAL_LINK = "*"; /* uv_clicks row = the day's counted clicks */

function countersDb(env) { return (env && (env.VISITS_DB || env.ACCOUNTS_DB)) || null; }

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
async function recordVisitD1(db, { id, kind, path, nowMs }, opts = {}) {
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
function housekeeping(db, nowMs) {
  const cut = etDate(nowMs - KEEP_DAYS * DAY_MS), pcut = etDate(nowMs - PROFILE_KEEP_DAYS * DAY_MS);
  return [
    db.prepare("DELETE FROM uv_day_ids WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_day_paths WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_clicks WHERE day < ?1").bind(cut),
    db.prepare("DELETE FROM uv_profile WHERE last_day < ?1").bind(pcut)
  ];
}
async function recordClickD1(db, { id, nowMs, link }) {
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

async function handleVisitD1(request, env, ctx, opts = {}) {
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
async function handleClickD1(request, env, ctx, opts = {}) {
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
function withD1Counters(env, nowMs = Date.now()) {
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
return { VISITORS_D1_VERSION, PV_DAILY_CEILING, CLICK_DAILY_CEILING, countersDb, recordVisitD1, housekeeping, recordClickD1, handleVisitD1, handleClickD1, withD1Counters };
})(__srAdmin, __srV34);
const { handleVisitD1, handleClickD1, withD1Counters } = __srV38v;
/* SkillReceipt v38 Pages _worker.js entry.
   v38 (MAR-55): visitor + affiliate-click counters write to D1 (visitors-v38.js) instead of Workers KV; the admin API
   reads them through withD1Counters(); accounts-v38 (reminder-email opt-in, email log for the alerts sender).
   v37 notes: v36 (unlock + admin + redirects + visitors/pixels + jobs) plus GET /api/jobs USAJOBS-only (jobs-v37.js) and
   member accounts under /api/account/* and /api/email/* (off unless ACCOUNTS_ENABLED="true" and the ACCOUNTS_DB binding exist).
   _routes.json unchanged. */

const off = (env) => String(env.VISITS_COUNTER_OFF || env.VISITS_KV_OFF || "").toLowerCase() === "true";

const __v38 = {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/visit" || path === "/api/click") {
      /* Emergency switch: VISITS_COUNTER_OFF="true" stops counting entirely. The v34 KV writes are gone in v38 either way. */
      if (off(env)) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      return path === "/api/visit" ? handleVisitD1(request, env, ctx) : handleClickD1(request, env, ctx);
    }
    if (path === "/api/jobs") return handleJobs(request, env, ctx); /* v37: USAJOBS only */
    if (path.startsWith("/api/account/") || path.startsWith("/api/email/")) return handleAccounts(request, env, ctx);
    if (path === "/api/admin" || path.startsWith("/api/admin/")) return __v36.fetch(request, withD1Counters(env), ctx);
    return __v36.fetch(request, env, ctx);
  }
};
const __srJobSeo = (() => {
/* SkillReceipt v39 (P0-3): /job?c=<SOC> and /job.html?c=<SOC>.
   1. Redirect: when the SOC has a pre-rendered /roadmaps/<slug> page, 301 to https://skillreceipt.com/roadmaps/<slug>
      (preview/other hosts: same origin). v27 already did this without v=; v39 also redirects v= unless that v= is a
      real variant of this SOC (data/certs.js variants; none of them are on SOCs with a static page today), and drops v.
      t= (specialty title pages), code= and combined c=a+b URLs keep their own pages.
   2. Head: for every other /job?c=<SOC> (no static page), the HTML from static assets gets a unique <title>, meta
      description, og:title/og:description/og:url and <link rel="canonical" href="https://skillreceipt.com/job?c=<SOC>">
      (plus &v=<variant> for a real variant), server-rendered. Same wording as js/jobs-directory.js updateJobSeo(),
      which still runs in the browser and sets the same values. t= pages are left to the browser (needs title data).
   JOB_SEO / JOB_VARIANTS are generated from data/jobs.json and data/certs.js by make_zip_v39.py. */
const JOBSEO_VERSION = "v39";
const CANON = "https://skillreceipt.com";
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const canonOrigin = (url) => (/^(www\.)?skillreceipt\.com$/i.test(url.hostname) ? CANON : url.origin);

function jobRedirectV39(request, SLUGS, VARIANTS) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return null;
  if (url.searchParams.getAll("c").length !== 1 || url.searchParams.has("t") || url.searchParams.has("code")) return null;
  const c = (url.searchParams.get("c") || "").trim();
  if (!c || !has(SLUGS, c)) return null;
  if (url.searchParams.has("v")) {
    if (url.searchParams.getAll("v").length !== 1) return null;
    const v = url.searchParams.get("v") || "";
    if (v && has(VARIANTS, v) && VARIANTS[v].c === c) return null; /* the variant is its own page */
  }
  const rest = new URLSearchParams(url.search); rest.delete("c"); rest.delete("v");
  const qs = rest.toString();
  return new Response(null, { status: 301, headers: { Location: `${canonOrigin(url)}/roadmaps/${SLUGS[c]}${qs ? "?" + qs : ""}`, "Cache-Control": "public, max-age=3600" } });
}

function escHtml(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])); }
function money(w) { return "$" + Math.round(w).toLocaleString("en-US"); }
/* mirrors updateJobSeo() in js/jobs-directory.js */
function jobSeoFor(c, v, JOB_SEO, VARIANTS) {
  if (!has(JOB_SEO, c)) return null;
  const [t, edu, w, L] = JOB_SEO[c];
  let title = t, vkey = "";
  if (v) { if (!has(VARIANTS, v) || VARIANTS[v].c !== c) return null; title = VARIANTS[v].t; vkey = v; }
  let short = title + " Career Roadmap: Steps, Pay & Skills — SkillReceipt";
  if (short.length > 68) short = title + " Roadmap: Steps & Pay — SkillReceipt";
  if (short.length > 68) short = title + " roadmap — SkillReceipt";
  const payTxt = w ? "BLS May 2025 median pay " + money(w) + "/yr" : "BLS and O*NET official data";
  const licTxt = L === 4 ? "federal licensing, " : L ? "state licensing, " : "";
  let desc = "Step-by-step " + title + " roadmap: " + edu + " entry path, " + licTxt + "certifications, and " + payTxt + ".";
  if (desc.length > 160) desc = title + " roadmap: " + edu + " entry, " + licTxt + "certifications" + (w ? ", BLS median pay " + money(w) + "/yr." : ", BLS and O*NET data.");
  if (desc.length > 160) desc = desc.slice(0, 157).replace(/[\s,;:]+\S*$/, "") + "…";
  const canonical = CANON + "/job?c=" + encodeURIComponent(c) + (vkey ? "&v=" + encodeURIComponent(vkey) : "");
  return { title: short, desc, canonical, name: title };
}
/* v58: static fallback heading + intro for crawlers and no-JS visitors; js/jobs-directory.js replaces #job-app on load */
const JOB_APP_PH = '<div id="job-app"><div class="wrap section"><p>Loading roadmap…</p></div></div>';
const JOB_TITLE_TAG = "<title>Job roadmap — SkillReceipt</title>";
const JOB_DESC_TAG = '<meta name="description" content="Roadmap for one occupation: education, licensing, pay, outlook, and matched courses.">';

async function jobHeadV39(request, res, SLUGS, JOB_SEO, VARIANTS) {
  if (request.method !== "GET" || !res || res.status !== 200) return res;
  if (!/text\/html/i.test(res.headers.get("Content-Type") || "")) return res;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return res;
  if (url.searchParams.getAll("c").length !== 1 || url.searchParams.has("t") || url.searchParams.has("code")) return res;
  const c = (url.searchParams.get("c") || "").trim(), v = url.searchParams.has("v") ? (url.searchParams.get("v") || "") : "";
  if (!v && has(SLUGS, c)) return res; /* would have been redirected */
  const seo = jobSeoFor(c, v, JOB_SEO, VARIANTS);
  if (!seo) return res;
  let html = await res.text();
  if (!html.includes(JOB_TITLE_TAG) || !html.includes(JOB_DESC_TAG)) return new Response(html, res); /* unexpected shell: leave it */
  const e = { t: escHtml(seo.title), d: escHtml(seo.desc), u: escHtml(seo.canonical) };
  html = html.replace(JOB_TITLE_TAG, `<title>${e.t}</title>`)
    .replace(JOB_DESC_TAG, `<meta name="description" content="${e.d}">\n  <link rel="canonical" href="${e.u}">\n  <meta property="og:title" content="${e.t}">\n  <meta property="og:description" content="${e.d}">\n  <meta property="og:url" content="${e.u}">\n  <meta property="og:type" content="website">`);
  if (html.includes(JOB_APP_PH)) html = html.replace(JOB_APP_PH, `<div id="job-app"><div class="wrap section"><h1>${escHtml(seo.name)} career roadmap</h1><p>${e.d}</p><p>Loading roadmap…</p></div></div>`);
  const h = new Headers(res.headers); h.delete("Content-Length"); h.delete("ETag"); h.set("X-SR-Job-SEO", "v39");
  return new Response(html, { status: 200, headers: h });
}

return { JOBSEO_VERSION, jobRedirectV39, jobSeoFor, JOB_TITLE_TAG, JOB_DESC_TAG, jobHeadV39 };
})();
const { jobRedirectV39, jobHeadV39 } = __srJobSeo;
const __srSources = (({ isLikelyBot, verifyAccess }, { etDate, sanitizePath }, { countersDb }) => {
/* SkillReceipt v39 (P0-4 Fix A): visit sources (referrer host + UTM tags), first page view of a session only.
   sr-track.js adds f:1 and optional r/us/um/uc to the normal /api/visit beacon on the first view of a session.
   Stored as daily totals in D1 table uv_day_sources (migrations/0004_visit_sources_v39.sql); nothing is tied to a
   visitor id. Page-view counting itself is unchanged (v38 handleVisitD1 gets the same body).
   Admin: GET /api/admin/sources?days=7 (Cloudflare Access, same check as the rest of /api/admin). */

const SOURCES_VERSION = "v39";
const SOURCE_DAILY_CEILING = 3000;   /* counted first views per Eastern day (2 row writes each) */
const DAY_MS = 86400000, KEEP_DAYS = 120;

function cleanTag(v) {
  return String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}
function cleanHost(v) {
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
function sourceFields(body, selfHost) {
  if (!body || (body.f !== 1 && body.f !== "1")) return null;
  let ref = cleanHost(body.r);
  const self = cleanHost(selfHost || "");
  if (ref && self && (ref === self || ref.endsWith("." + self))) ref = "";
  return { src: cleanTag(body.us), med: cleanTag(body.um), camp: cleanTag(body.uc), ref };
}
async function recordSourceD1(db, f, nowMs) {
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
async function handleVisitV39(request, env, ctx, handleVisitD1, opts = {}) {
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
async function sourcesAdmin(request, env, nowMs = Date.now()) {
  if (request.method !== "GET") return json(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return json(auth.status, { error: auth.error });
  const days = Math.max(1, Math.min(90, parseInt(new URL(request.url).searchParams.get("days") || "7", 10) || 7));
  return json(200, await sourcesReport(countersDb(env), days, nowMs));
}
async function sourcesReport(db, days = 7, nowMs = Date.now()) {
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
return { SOURCES_VERSION, SOURCE_DAILY_CEILING, cleanTag, cleanHost, sourceFields, recordSourceD1, handleVisitV39, sourcesAdmin, sourcesReport };
})(__srAdmin, __srV34, __srV38v);
const { handleVisitV39, sourcesAdmin } = __srSources;
/* GENERATED by make_zip_v39.py from data/jobs.json + data/certs.js. Do not edit. */
const JOB_SEO = {"11-1011.00":["Chief Executives","Bachelor's degree",213990,0],"11-1011.03":["Chief Sustainability Officers","Bachelor's degree",213990,0],"11-1021.00":["General and Operations Managers","Bachelor's degree",105770,1],"11-1031.00":["Legislators","Considerable preparation (O*NET Job Zone 4)",null,0],"11-2011.00":["Advertising and Promotions Managers","Bachelor's degree",133660,0],"11-2021.00":["Marketing Managers","Bachelor's degree",166790,0],"11-2022.00":["Sales Managers","Bachelor's degree",148270,2],"11-2032.00":["Public Relations Managers","Bachelor's degree",146910,0],"11-2033.00":["Fundraising Managers","Bachelor's degree",125470,0],"11-3012.00":["Administrative Services Managers","Bachelor's degree",114130,0],"11-3013.00":["Facilities Managers","Bachelor's degree",106660,0],"11-3013.01":["Security Managers","Bachelor's degree",106660,0],"11-3021.00":["Computer and Information Systems Managers","Bachelor's degree",175140,0],"11-3031.00":["Financial Managers","Bachelor's degree",166570,1],"11-3031.01":["Treasurers and Controllers","Bachelor's degree",166570,0],"11-3031.03":["Investment Fund Managers","Bachelor's degree",166570,0],"11-3051.00":["Industrial Production Managers","Bachelor's degree",126060,1],"11-3051.01":["Quality Control Systems Managers","Bachelor's degree",126060,1],"11-3051.02":["Geothermal Production Managers","Bachelor's degree",126060,1],"11-3051.03":["Biofuels Production Managers","Bachelor's degree",126060,1],"11-3051.04":["Biomass Power Plant Managers","Bachelor's degree",126060,1],"11-3051.06":["Hydroelectric Production Managers","Bachelor's degree",126060,1],"11-3061.00":["Purchasing Managers","Bachelor's degree",148080,0],"11-3071.00":["Transportation, Storage, and Distribution Managers","High school diploma or equivalent",107230,1],"11-3071.04":["Supply Chain Managers","High school diploma or equivalent",107230,0],"11-3111.00":["Compensation and Benefits Managers","Bachelor's degree",149230,0],"11-3121.00":["Human Resources Managers","Bachelor's degree",149280,0],"11-3131.00":["Training and Development Managers","Bachelor's degree",133000,0],"11-9013.00":["Farmers, Ranchers, and Other Agricultural Managers","High school diploma or equivalent",89900,1],"11-9021.00":["Construction Managers","Bachelor's degree",114990,2],"11-9031.00":["Education and Childcare Administrators, Preschool and Daycare","Bachelor's degree",59300,2],"11-9032.00":["Education Administrators, Kindergarten through Secondary","Master's degree",105870,2],"11-9033.00":["Education Administrators, Postsecondary","Master's degree",104590,0],"11-9039.00":["Education Administrators, All Other","Bachelor's degree",95200,0],"11-9041.00":["Architectural and Engineering Managers","Bachelor's degree",171270,1],"11-9041.01":["Biofuels/Biodiesel Technology and Product Development Managers","Bachelor's degree",171270,0],"11-9051.00":["Food Service Managers","High school diploma or equivalent",69390,1],"11-9071.00":["Gambling Managers","High school diploma or equivalent",93220,1],"11-9072.00":["Entertainment and Recreation Managers, Except Gambling","Bachelor's degree",79520,1],"11-9081.00":["Lodging Managers","High school diploma or equivalent",69250,1],"11-9111.00":["Medical and Health Services Managers","Bachelor's degree",123860,3],"11-9121.00":["Natural Sciences Managers","Bachelor's degree",167220,1],"11-9121.01":["Clinical Research Coordinators","Bachelor's degree",167220,0],"11-9121.02":["Water Resource Specialists","Bachelor's degree",167220,0],"11-9131.00":["Postmasters and Mail Superintendents","High school diploma or equivalent",96660,0],"11-9141.00":["Property, Real Estate, and Community Association Managers","High school diploma or equivalent",69990,2],"11-9151.00":["Social and Community Service Managers","Bachelor's degree",80390,1],"11-9161.00":["Emergency Management Directors","Bachelor's degree",93330,0],"11-9171.00":["Funeral Home Managers","Associate's degree",78790,3],"11-9179.00":["Personal Service Managers, All Other","High school diploma or equivalent",69770,1],"11-9179.01":["Fitness and Wellness Coordinators","High school diploma or equivalent",69770,0],"11-9179.02":["Spa Managers","High school diploma or equivalent",69770,0],"11-9199.00":["Managers, All Other","Bachelor's degree",141900,1],"11-9199.01":["Regulatory Affairs Managers","Bachelor's degree",141900,1],"11-9199.02":["Compliance Managers","Bachelor's degree",141900,0],"11-9199.08":["Loss Prevention Managers","Bachelor's degree",141900,0],"11-9199.09":["Wind Energy Operations Managers","Bachelor's degree",141900,0],"11-9199.10":["Wind Energy Development Managers","Bachelor's degree",141900,0],"11-9199.11":["Brownfield Redevelopment Specialists and Site Managers","Bachelor's degree",141900,0],"13-1011.00":["Agents and Business Managers of Artists, Performers, and Athletes","Bachelor's degree",82890,2],"13-1021.00":["Buyers and Purchasing Agents, Farm Products","Bachelor's degree",77710,1],"13-1022.00":["Wholesale and Retail Buyers, Except Farm Products","Bachelor's degree",77710,1],"13-1023.00":["Purchasing Agents, Except Wholesale, Retail, and Farm Products","Bachelor's degree",77710,0],"13-1031.00":["Claims Adjusters, Examiners, and Investigators","High school diploma or equivalent",78000,2],"13-1032.00":["Insurance Appraisers, Auto Damage","Postsecondary nondegree award",78240,3],"13-1041.00":["Compliance Officers","Bachelor's degree",80730,1],"13-1041.01":["Environmental Compliance Inspectors","Bachelor's degree",80730,2],"13-1041.03":["Equal Opportunity Representatives and Officers","Bachelor's degree",80730,1],"13-1041.04":["Government Property Inspectors and Investigators","Bachelor's degree",80730,1],"13-1041.06":["Coroners","Bachelor's degree",80730,1],"13-1041.07":["Regulatory Affairs Specialists","Bachelor's degree",80730,0],"13-1041.08":["Customs Brokers","Bachelor's degree",80730,4],"13-1051.00":["Cost Estimators","Bachelor's degree",78740,1],"13-1071.00":["Human Resources Specialists","Bachelor's degree",75940,1],"13-1074.00":["Farm Labor Contractors","No formal educational credential",58460,1],"13-1075.00":["Labor Relations Specialists","Bachelor's degree",95420,0],"13-1081.00":["Logisticians","Bachelor's degree",82320,1],"13-1081.01":["Logistics Engineers","Bachelor's degree",82320,1],"13-1081.02":["Logistics Analysts","Bachelor's degree",82320,1],"13-1082.00":["Project Management Specialists","Bachelor's degree",102320,0],"13-1111.00":["Management Analysts","Bachelor's degree",101860,1],"13-1121.00":["Meeting, Convention, and Event Planners","Bachelor's degree",61160,1],"13-1131.00":["Fundraisers","Bachelor's degree",72550,1],"13-1141.00":["Compensation, Benefits, and Job Analysis Specialists","Bachelor's degree",78210,0],"13-1151.00":["Training and Development Specialists","Bachelor's degree",69280,0],"13-1161.00":["Market Research Analysts and Marketing Specialists","Bachelor's degree",78760,0],"13-1161.01":["Search Marketing Strategists","Bachelor's degree",78760,0],"13-1199.00":["Business Operations Specialists, All Other","Bachelor's degree",83050,0],"13-1199.04":["Business Continuity Planners","Bachelor's degree",83050,0],"13-1199.05":["Sustainability Specialists","Bachelor's degree",83050,0],"13-1199.06":["Online Merchants","Bachelor's degree",83050,0],"13-1199.07":["Security Management Specialists","Bachelor's degree",83050,1],"13-2011.00":["Accountants and Auditors","Bachelor's degree",83680,3],"13-2022.00":["Appraisers of Personal and Business Property","Bachelor's degree",67960,3],"13-2023.00":["Appraisers and Assessors of Real Estate","Bachelor's degree",67960,3],"13-2031.00":["Budget Analysts","Bachelor's degree",91640,0],"13-2041.00":["Credit Analysts","Bachelor's degree",83510,1],"13-2051.00":["Financial and Investment Analysts","Bachelor's degree",102740,0],"13-2052.00":["Personal Financial Advisors","Bachelor's degree",105070,2],"13-2053.00":["Insurance Underwriters","Bachelor's degree",81370,3],"13-2054.00":["Financial Risk Specialists","Bachelor's degree",117330,1],"13-2061.00":["Financial Examiners","Bachelor's degree",94160,0],"13-2071.00":["Credit Counselors","Bachelor's degree",52230,1],"13-2072.00":["Loan Officers","Bachelor's degree",76690,2],"13-2081.00":["Tax Examiners and Collectors, and Revenue Agents","Bachelor's degree",62370,0],"13-2082.00":["Tax Preparers","High school diploma or equivalent",54920,1],"13-2099.00":["Financial Specialists, All Other","Bachelor's degree",81100,0],"13-2099.01":["Financial Quantitative Analysts","Bachelor's degree",81100,0],"13-2099.04":["Fraud Examiners, Investigators and Analysts","Bachelor's degree",81100,0],"15-1211.00":["Computer Systems Analysts","Bachelor's degree",105850,1],"15-1211.01":["Health Informatics Specialists","Bachelor's degree",105850,1],"15-1212.00":["Information Security Analysts","Bachelor's degree",129180,0],"15-1221.00":["Computer and Information Research Scientists","Master's degree",140300,0],"15-1231.00":["Computer Network Support Specialists","Associate's degree",76220,0],"15-1232.00":["Computer User Support Specialists","Some college, no degree",61860,0],"15-1241.00":["Computer Network Architects","Bachelor's degree",134050,0],"15-1241.01":["Telecommunications Engineering Specialists","Bachelor's degree",134050,1],"15-1242.00":["Database Administrators","Bachelor's degree",104620,0],"15-1243.00":["Database Architects","Bachelor's degree",139500,0],"15-1243.01":["Data Warehousing Specialists","Bachelor's degree",139500,0],"15-1244.00":["Network and Computer Systems Administrators","Bachelor's degree",99130,0],"15-1251.00":["Computer Programmers","Bachelor's degree",100390,0],"15-1252.00":["Software Developers","Bachelor's degree",135980,1],"15-1253.00":["Software Quality Assurance Analysts and Testers","Bachelor's degree",104300,1],"15-1254.00":["Web Developers","Bachelor's degree",92650,0],"15-1255.00":["Web and Digital Interface Designers","Bachelor's degree",104000,0],"15-1255.01":["Video Game Designers","Bachelor's degree",104000,0],"15-1299.00":["Computer Occupations, All Other","Bachelor's degree",116580,1],"15-1299.01":["Web Administrators","Bachelor's degree",116580,0],"15-1299.02":["Geographic Information Systems Technologists and Technicians","Bachelor's degree",116580,0],"15-1299.03":["Document Management Specialists","Bachelor's degree",116580,1],"15-1299.04":["Penetration Testers","Bachelor's degree",116580,0],"15-1299.05":["Information Security Engineers","Bachelor's degree",116580,0],"15-1299.06":["Digital Forensics Analysts","Bachelor's degree",116580,0],"15-1299.07":["Blockchain Engineers","Bachelor's degree",116580,0],"15-1299.08":["Computer Systems Engineers/Architects","Bachelor's degree",116580,0],"15-1299.09":["Information Technology Project Managers","Bachelor's degree",116580,0],"15-2011.00":["Actuaries","Bachelor's degree",130000,1],"15-2021.00":["Mathematicians","Master's degree",126710,0],"15-2031.00":["Operations Research Analysts","Bachelor's degree",88940,0],"15-2041.00":["Statisticians","Master's degree",105650,0],"15-2041.01":["Biostatisticians","Master's degree",105650,0],"15-2051.00":["Data Scientists","Bachelor's degree",120230,0],"15-2051.01":["Business Intelligence Analysts","Bachelor's degree",120230,0],"15-2051.02":["Clinical Data Managers","Bachelor's degree",120230,0],"15-2099.00":["Mathematical Science Occupations, All Other","Bachelor's degree",81490,0],"15-2099.01":["Bioinformatics Technicians","Bachelor's degree",81490,0],"17-1011.00":["Architects, Except Landscape and Naval","Bachelor's degree",99280,3],"17-1012.00":["Landscape Architects","Bachelor's degree",79870,3],"17-1021.00":["Cartographers and Photogrammetrists","Bachelor's degree",81390,1],"17-1022.00":["Surveyors","Bachelor's degree",75440,3],"17-1022.01":["Geodetic Surveyors","Bachelor's degree",75440,1],"17-2011.00":["Aerospace Engineers","Bachelor's degree",134960,3],"17-2021.00":["Agricultural Engineers","Bachelor's degree",98590,3],"17-2031.00":["Bioengineers and Biomedical Engineers","Bachelor's degree",109370,3],"17-2041.00":["Chemical Engineers","Bachelor's degree",125040,3],"17-2051.00":["Civil Engineers","Bachelor's degree",100840,3],"17-2051.01":["Transportation Engineers","Bachelor's degree",100840,3],"17-2051.02":["Water/Wastewater Engineers","Bachelor's degree",100840,2],"17-2061.00":["Computer Hardware Engineers","Bachelor's degree",161740,3],"17-2071.00":["Electrical Engineers","Bachelor's degree",120630,3],"17-2072.00":["Electronics Engineers, Except Computer","Bachelor's degree",130220,3],"17-2072.01":["Radio Frequency Identification Device Specialists","Bachelor's degree",130220,3],"17-2081.00":["Environmental Engineers","Bachelor's degree",107110,3],"17-2111.00":["Health and Safety Engineers, Except Mining Safety Engineers and Inspectors","Bachelor's degree",115160,3],"17-2111.02":["Fire-Prevention and Protection Engineers","Bachelor's degree",115160,3],"17-2112.00":["Industrial Engineers","Bachelor's degree",102440,3],"17-2112.01":["Human Factors Engineers and Ergonomists","Bachelor's degree",102440,3],"17-2112.02":["Validation Engineers","Bachelor's degree",102440,2],"17-2112.03":["Manufacturing Engineers","Bachelor's degree",102440,2],"17-2121.00":["Marine Engineers and Naval Architects","Bachelor's degree",112230,3],"17-2131.00":["Materials Engineers","Bachelor's degree",112860,3],"17-2141.00":["Mechanical Engineers","Bachelor's degree",104110,3],"17-2141.01":["Fuel Cell Engineers","Bachelor's degree",104110,3],"17-2141.02":["Automotive Engineers","Bachelor's degree",104110,3],"17-2151.00":["Mining and Geological Engineers, Including Mining Safety Engineers","Bachelor's degree",106220,3],"17-2161.00":["Nuclear Engineers","Bachelor's degree",133970,3],"17-2171.00":["Petroleum Engineers","Bachelor's degree",144910,3],"17-2199.00":["Engineers, All Other","Bachelor's degree",122930,3],"17-2199.03":["Energy Engineers, Except Wind and Solar","Bachelor's degree",122930,3],"17-2199.05":["Mechatronics Engineers","Bachelor's degree",122930,3],"17-2199.06":["Microsystems Engineers","Bachelor's degree",122930,3],"17-2199.07":["Photonics Engineers","Bachelor's degree",122930,3],"17-2199.08":["Robotics Engineers","Bachelor's degree",122930,3],"17-2199.09":["Nanosystems Engineers","Bachelor's degree",122930,3],"17-2199.10":["Wind Energy Engineers","Bachelor's degree",122930,3],"17-2199.11":["Solar Energy Systems Engineers","Bachelor's degree",122930,3],"17-3011.00":["Architectural and Civil Drafters","Associate's degree",66150,1],"17-3012.00":["Electrical and Electronics Drafters","Associate's degree",76870,1],"17-3013.00":["Mechanical Drafters","Associate's degree",71550,1],"17-3019.00":["Drafters, All Other","Associate's degree",63520,1],"17-3021.00":["Aerospace Engineering and Operations Technologists and Technicians","Associate's degree",82890,0],"17-3022.00":["Civil Engineering Technologists and Technicians","Associate's degree",64950,0],"17-3023.00":["Electrical and Electronic Engineering Technologists and Technicians","Associate's degree",78190,1],"17-3024.00":["Electro-Mechanical and Mechatronics Technologists and Technicians","Associate's degree",73900,1],"17-3024.01":["Robotics Technicians","Associate's degree",73900,0],"17-3025.00":["Environmental Engineering Technologists and Technicians","Associate's degree",59920,1],"17-3026.00":["Industrial Engineering Technologists and Technicians","Associate's degree",66120,0],"17-3026.01":["Nanotechnology Engineering Technologists and Technicians","Associate's degree",66120,0],"17-3027.00":["Mechanical Engineering Technologists and Technicians","Associate's degree",74510,0],"17-3027.01":["Automotive Engineering Technicians","Associate's degree",74510,0],"17-3028.00":["Calibration Technologists and Technicians","Associate's degree",67820,0],"17-3029.00":["Engineering Technologists and Technicians, Except Drafters, All Other","Associate's degree",78350,0],"17-3029.01":["Non-Destructive Testing Specialists","Associate's degree",78350,0],"17-3029.08":["Photonics Technicians","Associate's degree",78350,0],"17-3031.00":["Surveying and Mapping Technicians","High school diploma or equivalent",54240,0],"19-1011.00":["Animal Scientists","Bachelor's degree",68940,0],"19-1012.00":["Food Scientists and Technologists","Bachelor's degree",88720,0],"19-1013.00":["Soil and Plant Scientists","Bachelor's degree",78850,2],"19-1021.00":["Biochemists and Biophysicists","Doctoral or professional degree",127410,0],"19-1022.00":["Microbiologists","Bachelor's degree",87990,1],"19-1023.00":["Zoologists and Wildlife Biologists","Bachelor's degree",76780,0],"19-1029.00":["Biological Scientists, All Other","Bachelor's degree",98920,1],"19-1029.01":["Bioinformatics Scientists","Bachelor's degree",98920,1],"19-1029.02":["Molecular and Cellular Biologists","Bachelor's degree",98920,1],"19-1029.03":["Geneticists","Bachelor's degree",98920,1],"19-1029.04":["Biologists","Bachelor's degree",98920,1],"19-1031.00":["Conservation Scientists","Bachelor's degree",73010,1],"19-1031.02":["Range Managers","Bachelor's degree",73010,1],"19-1031.03":["Park Naturalists","Bachelor's degree",73010,0],"19-1032.00":["Foresters","Bachelor's degree",76400,2],"19-1041.00":["Epidemiologists","Master's degree",87220,0],"19-1042.00":["Medical Scientists, Except Epidemiologists","Doctoral or professional degree",103410,1],"19-1099.00":["Life Scientists, All Other","Bachelor's degree",93750,0],"19-2011.00":["Astronomers","Doctoral or professional degree",128820,0],"19-2012.00":["Physicists","Doctoral or professional degree",172250,1],"19-2021.00":["Atmospheric and Space Scientists","Bachelor's degree",99070,0],"19-2031.00":["Chemists","Bachelor's degree",91240,1],"19-2032.00":["Materials Scientists","Bachelor's degree",117790,0],"19-2041.00":["Environmental Scientists and Specialists, Including Health","Bachelor's degree",82220,0],"19-2041.01":["Climate Change Policy Analysts","Bachelor's degree",82220,0],"19-2041.02":["Environmental Restoration Planners","Bachelor's degree",82220,0],"19-2041.03":["Industrial Ecologists","Bachelor's degree",82220,0],"19-2042.00":["Geoscientists, Except Hydrologists and Geographers","Bachelor's degree",101920,2],"19-2043.00":["Hydrologists","Bachelor's degree",96600,1],"19-2099.00":["Physical Scientists, All Other","Bachelor's degree",122570,0],"19-2099.01":["Remote Sensing Scientists and Technologists","Bachelor's degree",122570,0],"19-3011.00":["Economists","Master's degree",124720,0],"19-3011.01":["Environmental Economists","Master's degree",124720,0],"19-3022.00":["Survey Researchers","Master's degree",69460,0],"19-3032.00":["Industrial-Organizational Psychologists","Master's degree",193950,3],"19-3033.00":["Clinical and Counseling Psychologists","Doctoral or professional degree",100580,3],"19-3034.00":["School Psychologists","Master's degree",95990,3],"19-3039.00":["Psychologists, All Other","Master's degree",110840,3],"19-3039.02":["Neuropsychologists","Master's degree",110840,2],"19-3039.03":["Clinical Neuropsychologists","Master's degree",110840,2],"19-3041.00":["Sociologists","Master's degree",106030,0],"19-3051.00":["Urban and Regional Planners","Master's degree",89320,1],"19-3091.00":["Anthropologists and Archeologists","Master's degree",70770,1],"19-3092.00":["Geographers","Bachelor's degree",102040,0],"19-3093.00":["Historians","Master's degree",76750,0],"19-3094.00":["Political Scientists","Master's degree",142080,0],"19-3099.00":["Social Scientists and Related Workers, All Other","Bachelor's degree",101110,0],"19-3099.01":["Transportation Planners","Bachelor's degree",101110,0],"19-4012.00":["Agricultural Technicians","Associate's degree",49630,1],"19-4012.01":["Precision Agriculture Technicians","Associate's degree",49630,1],"19-4013.00":["Food Science Technicians","Associate's degree",52130,1],"19-4021.00":["Biological Technicians","Bachelor's degree",57510,1],"19-4031.00":["Chemical Technicians","Associate's degree",60390,0],"19-4042.00":["Environmental Science and Protection Technicians, Including Health","Associate's degree",55090,2],"19-4043.00":["Geological Technicians, Except Hydrologic Technicians","Associate's degree",53350,0],"19-4044.00":["Hydrologic Technicians","Associate's degree",64790,0],"19-4051.00":["Nuclear Technicians","Associate's degree",110240,0],"19-4051.02":["Nuclear Monitoring Technicians","Associate's degree",110240,0],"19-4061.00":["Social Science Research Assistants","Bachelor's degree",61990,0],"19-4071.00":["Forest and Conservation Technicians","Associate's degree",54560,1],"19-4092.00":["Forensic Science Technicians","Bachelor's degree",72060,2],"19-4099.00":["Life, Physical, and Social Science Technicians, All Other","Associate's degree",62280,0],"19-4099.01":["Quality Control Analysts","Associate's degree",62280,0],"19-4099.03":["Remote Sensing Technicians","Associate's degree",62280,0],"19-5011.00":["Occupational Health and Safety Specialists","Bachelor's degree",90150,1],"19-5012.00":["Occupational Health and Safety Technicians","High school diploma or equivalent",61560,0],"21-1011.00":["Substance Abuse and Behavioral Disorder Counselors","Extensive preparation (O*NET Job Zone 5)",60320,3],"21-1012.00":["Educational, Guidance, and Career Counselors and Advisors","Master's degree",64330,3],"21-1013.00":["Marriage and Family Therapists","Master's degree",66940,3],"21-1014.00":["Mental Health Counselors","Extensive preparation (O*NET Job Zone 5)",60320,3],"21-1015.00":["Rehabilitation Counselors","Master's degree",46850,2],"21-1019.00":["Counselors, All Other","Master's degree",50860,2],"21-1021.00":["Child, Family, and School Social Workers","Bachelor's degree",59550,2],"21-1022.00":["Healthcare Social Workers","Master's degree",67880,3],"21-1023.00":["Mental Health and Substance Abuse Social Workers","Master's degree",60280,3],"21-1029.00":["Social Workers, All Other","Bachelor's degree",71900,3],"21-1091.00":["Health Education Specialists","Bachelor's degree",64070,1],"21-1092.00":["Probation Officers and Correctional Treatment Specialists","Bachelor's degree",66270,2],"21-1093.00":["Social and Human Service Assistants","High school diploma or equivalent",45930,1],"21-1094.00":["Community Health Workers","High school diploma or equivalent",51850,1],"21-1099.00":["Community and Social Service Specialists, All Other","Bachelor's degree",56730,0],"21-2011.00":["Clergy","Bachelor's degree",60810,1],"21-2021.00":["Directors, Religious Activities and Education","Bachelor's degree",52100,0],"21-2099.00":["Religious Workers, All Other","Bachelor's degree",45280,0],"23-1011.00":["Lawyers","Doctoral or professional degree",159670,3],"23-1012.00":["Judicial Law Clerks","Doctoral or professional degree",64920,0],"23-1021.00":["Administrative Law Judges, Adjudicators, and Hearing Officers","Doctoral or professional degree",117860,0],"23-1022.00":["Arbitrators, Mediators, and Conciliators","Bachelor's degree",75530,1],"23-1023.00":["Judges, Magistrate Judges, and Magistrates","Doctoral or professional degree",153990,0],"23-2011.00":["Paralegals and Legal Assistants","Associate's degree",62890,1],"23-2093.00":["Title Examiners, Abstractors, and Searchers","High school diploma or equivalent",58650,1],"23-2099.00":["Legal Support Workers, All Other","Associate's degree",72110,0],"25-1011.00":["Business Teachers, Postsecondary","Doctoral or professional degree",99080,0],"25-1021.00":["Computer Science Teachers, Postsecondary","Doctoral or professional degree",96980,0],"25-1022.00":["Mathematical Science Teachers, Postsecondary","Doctoral or professional degree",79940,0],"25-1031.00":["Architecture Teachers, Postsecondary","Doctoral or professional degree",96870,0],"25-1032.00":["Engineering Teachers, Postsecondary","Doctoral or professional degree",109270,0],"25-1041.00":["Agricultural Sciences Teachers, Postsecondary","Doctoral or professional degree",98700,0],"25-1042.00":["Biological Science Teachers, Postsecondary","Doctoral or professional degree",84620,0],"25-1043.00":["Forestry and Conservation Science Teachers, Postsecondary","Doctoral or professional degree",101420,0],"25-1051.00":["Atmospheric, Earth, Marine, and Space Sciences Teachers, Postsecondary","Doctoral or professional degree",103170,0],"25-1052.00":["Chemistry Teachers, Postsecondary","Doctoral or professional degree",93250,0],"25-1053.00":["Environmental Science Teachers, Postsecondary","Doctoral or professional degree",94980,0],"25-1054.00":["Physics Teachers, Postsecondary","Doctoral or professional degree",100310,0],"25-1061.00":["Anthropology and Archeology Teachers, Postsecondary","Doctoral or professional degree",99650,0],"25-1062.00":["Area, Ethnic, and Cultural Studies Teachers, Postsecondary","Doctoral or professional degree",85020,0],"25-1063.00":["Economics Teachers, Postsecondary","Doctoral or professional degree",123920,0],"25-1064.00":["Geography Teachers, Postsecondary","Doctoral or professional degree",97590,0],"25-1065.00":["Political Science Teachers, Postsecondary","Doctoral or professional degree",98070,0],"25-1066.00":["Psychology Teachers, Postsecondary","Doctoral or professional degree",80340,0],"25-1067.00":["Sociology Teachers, Postsecondary","Doctoral or professional degree",84290,0],"25-1069.00":["Social Sciences Teachers, Postsecondary, All Other","Doctoral or professional degree",72990,0],"25-1071.00":["Health Specialties Teachers, Postsecondary","Doctoral or professional degree",107310,1],"25-1072.00":["Nursing Instructors and Teachers, Postsecondary","Doctoral or professional degree",80250,0],"25-1081.00":["Education Teachers, Postsecondary","Doctoral or professional degree",75350,0],"25-1082.00":["Library Science Teachers, Postsecondary","Doctoral or professional degree",80340,0],"25-1111.00":["Criminal Justice and Law Enforcement Teachers, Postsecondary","Doctoral or professional degree",76590,0],"25-1112.00":["Law Teachers, Postsecondary","Doctoral or professional degree",128500,1],"25-1113.00":["Social Work Teachers, Postsecondary","Doctoral or professional degree",77570,0],"25-1121.00":["Art, Drama, and Music Teachers, Postsecondary","Master's degree",78620,0],"25-1122.00":["Communications Teachers, Postsecondary","Doctoral or professional degree",78580,0],"25-1123.00":["English Language and Literature Teachers, Postsecondary","Doctoral or professional degree",78760,0],"25-1124.00":["Foreign Language and Literature Teachers, Postsecondary","Doctoral or professional degree",79350,0],"25-1125.00":["History Teachers, Postsecondary","Doctoral or professional degree",83820,0],"25-1126.00":["Philosophy and Religion Teachers, Postsecondary","Doctoral or professional degree",80260,0],"25-1192.00":["Family and Consumer Sciences Teachers, Postsecondary","Doctoral or professional degree",75870,0],"25-1193.00":["Recreation and Fitness Studies Teachers, Postsecondary","Doctoral or professional degree",77270,0],"25-1194.00":["Career/Technical Education Teachers, Postsecondary","Bachelor's degree",63820,3],"25-1199.00":["Postsecondary Teachers, All Other","Doctoral or professional degree",77640,0],"25-2011.00":["Preschool Teachers, Except Special Education","Associate's degree",38140,2],"25-2012.00":["Kindergarten Teachers, Except Special Education","Bachelor's degree",62680,3],"25-2021.00":["Elementary School Teachers, Except Special Education","Bachelor's degree",63970,3],"25-2022.00":["Middle School Teachers, Except Special and Career/Technical Education","Bachelor's degree",64370,3],"25-2023.00":["Career/Technical Education Teachers, Middle School","Bachelor's degree",65030,3],"25-2031.00":["Secondary School Teachers, Except Special and Career/Technical Education","Bachelor's degree",72040,3],"25-2032.00":["Career/Technical Education Teachers, Secondary School","Bachelor's degree",66270,3],"25-2051.00":["Special Education Teachers, Preschool","Bachelor's degree",64830,2],"25-2055.00":["Special Education Teachers, Kindergarten","Considerable preparation (O*NET Job Zone 4)",67170,3],"25-2056.00":["Special Education Teachers, Elementary School","Considerable preparation (O*NET Job Zone 4)",67170,3],"25-2057.00":["Special Education Teachers, Middle School","Bachelor's degree",66810,3],"25-2058.00":["Special Education Teachers, Secondary School","Bachelor's degree",74260,3],"25-2059.00":["Special Education Teachers, All Other","Bachelor's degree",76580,2],"25-2059.01":["Adapted Physical Education Specialists","Bachelor's degree",76580,1],"25-3011.00":["Adult Basic Education, Adult Secondary Education, and English as a Second Language Instructors","Bachelor's degree",61540,3],"25-3021.00":["Self-Enrichment Teachers","High school diploma or equivalent",46800,2],"25-3031.00":["Substitute Teachers, Short-Term","Bachelor's degree",41670,1],"25-3041.00":["Tutors","Some college, no degree",43350,1],"25-3099.00":["Teachers and Instructors, All Other","Bachelor's degree",66140,1],"25-4011.00":["Archivists","Master's degree",64550,0],"25-4012.00":["Curators","Master's degree",63420,0],"25-4013.00":["Museum Technicians and Conservators","Bachelor's degree",51440,0],"25-4022.00":["Librarians and Media Collections Specialists","Master's degree",68270,2],"25-4031.00":["Library Technicians","Postsecondary nondegree award",44580,0],"25-9021.00":["Farm and Home Management Educators","Master's degree",60220,1],"25-9031.00":["Instructional Coordinators","Master's degree",77440,1],"25-9042.00":["Teaching Assistants, Preschool, Elementary, Middle, and Secondary School, Except Special Education","Medium preparation (O*NET Job Zone 3)",37010,1],"25-9043.00":["Teaching Assistants, Special Education","Medium preparation (O*NET Job Zone 3)",37010,1],"25-9044.00":["Teaching Assistants, Postsecondary","Bachelor's degree",42910,0],"25-9049.00":["Teaching Assistants, All Other","Not listed",37010,1],"25-9099.00":["Educational Instruction and Library Workers, All Other","Bachelor's degree",50890,0],"27-1011.00":["Art Directors","Bachelor's degree",114850,0],"27-1012.00":["Craft Artists","No formal educational credential",46080,0],"27-1013.00":["Fine Artists, Including Painters, Sculptors, and Illustrators","Bachelor's degree",55490,0],"27-1014.00":["Special Effects Artists and Animators","Bachelor's degree",102030,0],"27-1019.00":["Artists and Related Workers, All Other","No formal educational credential",71240,2],"27-1021.00":["Commercial and Industrial Designers","Bachelor's degree",83910,0],"27-1022.00":["Fashion Designers","Bachelor's degree",80960,0],"27-1023.00":["Floral Designers","High school diploma or equivalent",37360,1],"27-1024.00":["Graphic Designers","Bachelor's degree",62960,0],"27-1025.00":["Interior Designers","Bachelor's degree",67190,2],"27-1026.00":["Merchandise Displayers and Window Trimmers","High school diploma or equivalent",39390,0],"27-1027.00":["Set and Exhibit Designers","Bachelor's degree",75240,0],"27-1029.00":["Designers, All Other","Bachelor's degree",64950,0],"27-2011.00":["Actors","Some college, no degree",null,1],"27-2012.00":["Producers and Directors","Bachelor's degree",90360,1],"27-2012.03":["Media Programming Directors","Bachelor's degree",90360,1],"27-2012.04":["Talent Directors","Bachelor's degree",90360,1],"27-2012.05":["Media Technical Directors/Managers","Bachelor's degree",90360,1],"27-2021.00":["Athletes and Sports Competitors","No formal educational credential",66710,2],"27-2022.00":["Coaches and Scouts","Bachelor's degree",47320,1],"27-2023.00":["Umpires, Referees, and Other Sports Officials","High school diploma or equivalent",40710,2],"27-2031.00":["Dancers","No formal educational credential",null,0],"27-2032.00":["Choreographers","High school diploma or equivalent",55310,0],"27-2041.00":["Music Directors and Composers","Bachelor's degree",73710,0],"27-2042.00":["Musicians and Singers","No formal educational credential",null,0],"27-2091.00":["Disc Jockeys, Except Radio","High school diploma or equivalent",null,0],"27-2099.00":["Entertainers and Performers, Sports and Related Workers, All Other","No formal educational credential",null,1],"27-3011.00":["Broadcast Announcers and Radio Disc Jockeys","Bachelor's degree",47340,1],"27-3023.00":["News Analysts, Reporters, and Journalists","Bachelor's degree",62200,0],"27-3031.00":["Public Relations Specialists","Bachelor's degree",74750,1],"27-3041.00":["Editors","Bachelor's degree",77920,0],"27-3042.00":["Technical Writers","Bachelor's degree",90390,0],"27-3043.00":["Writers and Authors","Bachelor's degree",76910,0],"27-3043.05":["Poets, Lyricists and Creative Writers","Bachelor's degree",76910,0],"27-3091.00":["Interpreters and Translators","Bachelor's degree",60170,2],"27-3092.00":["Court Reporters and Simultaneous Captioners","Postsecondary nondegree award",72420,2],"27-3099.00":["Media and Communication Workers, All Other","High school diploma or equivalent",73620,1],"27-4011.00":["Audio and Video Technicians","Postsecondary nondegree award",58100,1],"27-4012.00":["Broadcast Technicians","Associate's degree",59570,4],"27-4014.00":["Sound Engineering Technicians","Postsecondary nondegree award",73130,0],"27-4015.00":["Lighting Technicians","Postsecondary nondegree award",68060,0],"27-4021.00":["Photographers","High school diploma or equivalent",44660,1],"27-4031.00":["Camera Operators, Television, Video, and Film","Bachelor's degree",74990,4],"27-4032.00":["Film and Video Editors","Bachelor's degree",75420,0],"27-4099.00":["Media and Communication Equipment Workers, All Other","High school diploma or equivalent",70720,0],"29-1011.00":["Chiropractors","Doctoral or professional degree",79200,3],"29-1021.00":["Dentists, General","Doctoral or professional degree",170950,3],"29-1022.00":["Oral and Maxillofacial Surgeons","Doctoral or professional degree",352220,3],"29-1023.00":["Orthodontists","Doctoral or professional degree",289140,3],"29-1024.00":["Prosthodontists","Doctoral or professional degree",311180,3],"29-1029.00":["Dentists, All Other Specialists","Doctoral or professional degree",224990,3],"29-1031.00":["Dietitians and Nutritionists","Bachelor's degree",76400,3],"29-1041.00":["Optometrists","Doctoral or professional degree",136570,3],"29-1051.00":["Pharmacists","Doctoral or professional degree",140910,3],"29-1071.00":["Physician Assistants","Master's degree",135880,3],"29-1071.01":["Anesthesiologist Assistants","Master's degree",135880,2],"29-1081.00":["Podiatrists","Doctoral or professional degree",160300,3],"29-1122.00":["Occupational Therapists","Master's degree",100330,3],"29-1122.01":["Low Vision Therapists, Orientation and Mobility Specialists, and Vision Rehabilitation Therapists","Master's degree",100330,3],"29-1123.00":["Physical Therapists","Doctoral or professional degree",102760,3],"29-1124.00":["Radiation Therapists","Associate's degree",105310,2],"29-1125.00":["Recreational Therapists","Bachelor's degree",61960,2],"29-1126.00":["Respiratory Therapists","Associate's degree",82280,3],"29-1127.00":["Speech-Language Pathologists","Master's degree",97870,3],"29-1128.00":["Exercise Physiologists","Bachelor's degree",59460,1],"29-1129.00":["Therapists, All Other","Bachelor's degree",77930,1],"29-1129.01":["Art Therapists","Bachelor's degree",77930,2],"29-1129.02":["Music Therapists","Bachelor's degree",77930,1],"29-1131.00":["Veterinarians","Doctoral or professional degree",130100,3],"29-1141.00":["Registered Nurses","Bachelor's degree",97550,3],"29-1141.01":["Acute Care Nurses","Bachelor's degree",97550,2],"29-1141.02":["Advanced Practice Psychiatric Nurses","Bachelor's degree",97550,2],"29-1141.03":["Critical Care Nurses","Bachelor's degree",97550,2],"29-1141.04":["Clinical Nurse Specialists","Bachelor's degree",97550,3],"29-1151.00":["Nurse Anesthetists","Master's degree",236590,3],"29-1161.00":["Nurse Midwives","Master's degree",134040,3],"29-1171.00":["Nurse Practitioners","Master's degree",132300,3],"29-1181.00":["Audiologists","Doctoral or professional degree",95780,3],"29-1211.00":["Anesthesiologists","Doctoral or professional degree",391490,3],"29-1212.00":["Cardiologists","Doctoral or professional degree",496010,3],"29-1213.00":["Dermatologists","Doctoral or professional degree",328730,3],"29-1214.00":["Emergency Medicine Physicians","Doctoral or professional degree",335550,3],"29-1215.00":["Family Medicine Physicians","Doctoral or professional degree",244180,3],"29-1216.00":["General Internal Medicine Physicians","Doctoral or professional degree",256560,3],"29-1217.00":["Neurologists","Doctoral or professional degree",248560,3],"29-1218.00":["Obstetricians and Gynecologists","Doctoral or professional degree",292910,3],"29-1221.00":["Pediatricians, General","Doctoral or professional degree",210040,3],"29-1222.00":["Physicians, Pathologists","Doctoral or professional degree",312400,3],"29-1223.00":["Psychiatrists","Doctoral or professional degree",281870,3],"29-1224.00":["Radiologists","Doctoral or professional degree",420860,3],"29-1229.00":["Physicians, All Other","Doctoral or professional degree",265930,3],"29-1229.01":["Allergists and Immunologists","Doctoral or professional degree",265930,3],"29-1229.02":["Hospitalists","Doctoral or professional degree",265930,3],"29-1229.03":["Urologists","Doctoral or professional degree",265930,3],"29-1229.04":["Physical Medicine and Rehabilitation Physicians","Doctoral or professional degree",265930,3],"29-1229.05":["Preventive Medicine Physicians","Doctoral or professional degree",265930,3],"29-1229.06":["Sports Medicine Physicians","Doctoral or professional degree",265930,3],"29-1241.00":["Ophthalmologists, Except Pediatric","Doctoral or professional degree",300080,3],"29-1242.00":["Orthopedic Surgeons, Except Pediatric","Doctoral or professional degree",358550,3],"29-1243.00":["Pediatric Surgeons","Doctoral or professional degree",559030,3],"29-1249.00":["Surgeons, All Other","Doctoral or professional degree",414010,3],"29-1291.00":["Acupuncturists","Master's degree",76040,3],"29-1292.00":["Dental Hygienists","Associate's degree",98100,3],"29-1299.00":["Healthcare Diagnosing or Treating Practitioners, All Other","Master's degree",115210,2],"29-1299.01":["Naturopathic Physicians","Master's degree",115210,1],"29-1299.02":["Orthoptists","Master's degree",115210,1],"29-2011.00":["Medical and Clinical Laboratory Technologists","Bachelor's degree",62930,2],"29-2011.01":["Cytogenetic Technologists","Bachelor's degree",62930,1],"29-2011.02":["Cytotechnologists","Bachelor's degree",62930,1],"29-2011.04":["Histotechnologists","Bachelor's degree",62930,1],"29-2012.00":["Medical and Clinical Laboratory Technicians","Bachelor's degree",62930,2],"29-2012.01":["Histology Technicians","Bachelor's degree",62930,1],"29-2031.00":["Cardiovascular Technologists and Technicians","Associate's degree",74310,1],"29-2032.00":["Diagnostic Medical Sonographers","Associate's degree",96590,1],"29-2033.00":["Nuclear Medicine Technologists","Associate's degree",101370,2],"29-2034.00":["Radiologic Technologists and Technicians","Associate's degree",80110,3],"29-2035.00":["Magnetic Resonance Imaging Technologists","Associate's degree",95480,1],"29-2036.00":["Medical Dosimetrists","Bachelor's degree",147470,1],"29-2042.00":["Emergency Medical Technicians","Postsecondary nondegree award",44470,3],"29-2043.00":["Paramedics","Postsecondary nondegree award",60600,3],"29-2051.00":["Dietetic Technicians","Associate's degree",37640,1],"29-2052.00":["Pharmacy Technicians","High school diploma or equivalent",45750,3],"29-2053.00":["Psychiatric Technicians","Postsecondary nondegree award",45130,1],"29-2055.00":["Surgical Technologists","Postsecondary nondegree award",64650,1],"29-2056.00":["Veterinary Technologists and Technicians","Associate's degree",47380,2],"29-2057.00":["Ophthalmic Medical Technicians","Postsecondary nondegree award",45570,0],"29-2061.00":["Licensed Practical and Licensed Vocational Nurses","Postsecondary nondegree award",64400,3],"29-2072.00":["Medical Records Specialists","Postsecondary nondegree award",51140,0],"29-2081.00":["Opticians, Dispensing","High school diploma or equivalent",47260,2],"29-2091.00":["Orthotists and Prosthetists","Master's degree",81110,2],"29-2092.00":["Hearing Aid Specialists","High school diploma or equivalent",65160,3],"29-2099.00":["Health Technologists and Technicians, All Other","Postsecondary nondegree award",50290,1],"29-2099.01":["Neurodiagnostic Technologists","Postsecondary nondegree award",50290,2],"29-2099.05":["Ophthalmic Medical Technologists","Postsecondary nondegree award",50290,0],"29-2099.08":["Patient Representatives","Postsecondary nondegree award",50290,0],"29-9021.00":["Health Information Technologists and Medical Registrars","Associate's degree",68020,1],"29-9091.00":["Athletic Trainers","Master's degree",62520,3],"29-9092.00":["Genetic Counselors","Master's degree",100040,2],"29-9093.00":["Surgical Assistants","Postsecondary nondegree award",66800,1],"29-9099.00":["Healthcare Practitioners and Technical Workers, All Other","Postsecondary nondegree award",65790,1],"29-9099.01":["Midwives","Postsecondary nondegree award",65790,3],"31-1121.00":["Home Health Aides","High school diploma or equivalent",35800,2],"31-1122.00":["Personal Care Aides","High school diploma or equivalent",35800,2],"31-1131.00":["Nursing Assistants","Postsecondary nondegree award",42260,2],"31-1132.00":["Orderlies","High school diploma or equivalent",38290,0],"31-1133.00":["Psychiatric Aides","High school diploma or equivalent",44910,2],"31-2011.00":["Occupational Therapy Assistants","Associate's degree",72300,3],"31-2012.00":["Occupational Therapy Aides","High school diploma or equivalent",39160,2],"31-2021.00":["Physical Therapist Assistants","Associate's degree",68380,3],"31-2022.00":["Physical Therapist Aides","High school diploma or equivalent",35240,2],"31-9011.00":["Massage Therapists","Postsecondary nondegree award",58450,3],"31-9091.00":["Dental Assistants","Postsecondary nondegree award",48070,3],"31-9092.00":["Medical Assistants","Postsecondary nondegree award",45690,2],"31-9093.00":["Medical Equipment Preparers","High school diploma or equivalent",47700,0],"31-9094.00":["Medical Transcriptionists","Postsecondary nondegree award",40410,0],"31-9095.00":["Pharmacy Aides","High school diploma or equivalent",37680,1],"31-9096.00":["Veterinary Assistants and Laboratory Animal Caretakers","High school diploma or equivalent",38150,1],"31-9097.00":["Phlebotomists","Postsecondary nondegree award",45230,1],"31-9099.00":["Healthcare Support Workers, All Other","High school diploma or equivalent",48430,0],"31-9099.01":["Speech-Language Pathology Assistants","High school diploma or equivalent",48430,2],"31-9099.02":["Endoscopy Technicians","High school diploma or equivalent",48430,0],"33-1011.00":["First-Line Supervisors of Correctional Officers","High school diploma or equivalent",77970,0],"33-1012.00":["First-Line Supervisors of Police and Detectives","High school diploma or equivalent",106040,0],"33-1021.00":["First-Line Supervisors of Firefighting and Prevention Workers","Postsecondary nondegree award",93530,0],"33-1091.00":["First-Line Supervisors of Security Workers","High school diploma or equivalent",55940,1],"33-1099.00":["First-Line Supervisors of Protective Service Workers, All Other","High school diploma or equivalent",76400,1],"33-2011.00":["Firefighters","Postsecondary nondegree award",59280,1],"33-2021.00":["Fire Inspectors and Investigators","Postsecondary nondegree award",75920,1],"33-2022.00":["Forest Fire Inspectors and Prevention Specialists","High school diploma or equivalent",56870,0],"33-3011.00":["Bailiffs","High school diploma or equivalent",56600,0],"33-3012.00":["Correctional Officers and Jailers","High school diploma or equivalent",58940,1],"33-3021.00":["Detectives and Criminal Investigators","High school diploma or equivalent",93790,1],"33-3021.02":["Police Identification and Records Officers","High school diploma or equivalent",93790,0],"33-3021.06":["Intelligence Analysts","High school diploma or equivalent",93790,0],"33-3031.00":["Fish and Game Wardens","Bachelor's degree",74060,1],"33-3041.00":["Parking Enforcement Workers","High school diploma or equivalent",46730,0],"33-3051.00":["Police and Sheriff's Patrol Officers","High school diploma or equivalent",76210,2],"33-3051.04":["Customs and Border Protection Officers","High school diploma or equivalent",76210,0],"33-3052.00":["Transit and Railroad Police","High school diploma or equivalent",90230,0],"33-9011.00":["Animal Control Workers","High school diploma or equivalent",45660,1],"33-9021.00":["Private Detectives and Investigators","High school diploma or equivalent",51220,3],"33-9031.00":["Gambling Surveillance Officers and Gambling Investigators","High school diploma or equivalent",43370,1],"33-9032.00":["Security Guards","High school diploma or equivalent",38020,2],"33-9091.00":["Crossing Guards and Flaggers","No formal educational credential",38100,0],"33-9092.00":["Lifeguards, Ski Patrol, and Other Recreational Protective Service Workers","No formal educational credential",33580,1],"33-9093.00":["Transportation Security Screeners","High school diploma or equivalent",66770,0],"33-9094.00":["School Bus Monitors","High school diploma or equivalent",35100,0],"33-9099.00":["Protective Service Workers, All Other","High school diploma or equivalent",42540,0],"33-9099.02":["Retail Loss Prevention Specialists","High school diploma or equivalent",42540,0],"35-1011.00":["Chefs and Head Cooks","High school diploma or equivalent",62470,1],"35-1012.00":["First-Line Supervisors of Food Preparation and Serving Workers","High school diploma or equivalent",44080,1],"35-2011.00":["Cooks, Fast Food","No formal educational credential",30890,1],"35-2012.00":["Cooks, Institution and Cafeteria","No formal educational credential",37450,1],"35-2013.00":["Cooks, Private Household","Postsecondary nondegree award",47940,0],"35-2014.00":["Cooks, Restaurant","No formal educational credential",37390,0],"35-2015.00":["Cooks, Short Order","No formal educational credential",35880,1],"35-2019.00":["Cooks, All Other","No formal educational credential",37690,0],"35-2021.00":["Food Preparation Workers","No formal educational credential",35320,1],"35-3011.00":["Bartenders","No formal educational credential",34340,1],"35-3023.00":["Fast Food and Counter Workers","No formal educational credential",31200,1],"35-3023.01":["Baristas","No formal educational credential",31200,0],"35-3031.00":["Waiters and Waitresses","No formal educational credential",35230,1],"35-3041.00":["Food Servers, Nonrestaurant","No formal educational credential",35360,1],"35-9011.00":["Dining Room and Cafeteria Attendants and Bartender Helpers","No formal educational credential",33980,1],"35-9021.00":["Dishwashers","No formal educational credential",34810,0],"35-9031.00":["Hosts and Hostesses, Restaurant, Lounge, and Coffee Shop","No formal educational credential",31200,0],"35-9099.00":["Food Preparation and Serving Related Workers, All Other","No formal educational credential",35840,1],"37-1011.00":["First-Line Supervisors of Housekeeping and Janitorial Workers","High school diploma or equivalent",49100,1],"37-1012.00":["First-Line Supervisors of Landscaping, Lawn Service, and Groundskeeping Workers","High school diploma or equivalent",58430,1],"37-2011.00":["Janitors and Cleaners, Except Maids and Housekeeping Cleaners","No formal educational credential",36840,1],"37-2012.00":["Maids and Housekeeping Cleaners","No formal educational credential",35510,0],"37-2019.00":["Building Cleaning Workers, All Other","No formal educational credential",44040,0],"37-2021.00":["Pest Control Workers","High school diploma or equivalent",45250,2],"37-3011.00":["Landscaping and Groundskeeping Workers","No formal educational credential",39150,1],"37-3012.00":["Pesticide Handlers, Sprayers, and Applicators, Vegetation","High school diploma or equivalent",46340,2],"37-3013.00":["Tree Trimmers and Pruners","High school diploma or equivalent",50960,1],"37-3019.00":["Grounds Maintenance Workers, All Other","No formal educational credential",46860,0],"39-1013.00":["First-Line Supervisors of Gambling Services Workers","High school diploma or equivalent",63820,1],"39-1014.00":["First-Line Supervisors of Entertainment and Recreation Workers, Except Gambling Services","High school diploma or equivalent",48560,0],"39-1022.00":["First-Line Supervisors of Personal Service Workers","High school diploma or equivalent",48590,0],"39-2011.00":["Animal Trainers","High school diploma or equivalent",39990,2],"39-2021.00":["Animal Caretakers","High school diploma or equivalent",35360,2],"39-3011.00":["Gambling Dealers","High school diploma or equivalent",34320,1],"39-3012.00":["Gambling and Sports Book Writers and Runners","High school diploma or equivalent",34980,1],"39-3019.00":["Gambling Service Workers, All Other","High school diploma or equivalent",36310,1],"39-3021.00":["Motion Picture Projectionists","No formal educational credential",38270,0],"39-3031.00":["Ushers, Lobby Attendants, and Ticket Takers","No formal educational credential",32910,0],"39-3091.00":["Amusement and Recreation Attendants","No formal educational credential",32150,1],"39-3092.00":["Costume Attendants","High school diploma or equivalent",50400,0],"39-3093.00":["Locker Room, Coatroom, and Dressing Room Attendants","High school diploma or equivalent",36300,0],"39-3099.00":["Entertainment Attendants and Related Workers, All Other","High school diploma or equivalent",32640,0],"39-4011.00":["Embalmers","Associate's degree",58780,2],"39-4012.00":["Crematory Operators","High school diploma or equivalent",43650,1],"39-4021.00":["Funeral Attendants","High school diploma or equivalent",35680,2],"39-4031.00":["Morticians, Undertakers, and Funeral Arrangers","Associate's degree",55010,3],"39-5011.00":["Barbers","Postsecondary nondegree award",38210,3],"39-5012.00":["Hairdressers, Hairstylists, and Cosmetologists","Postsecondary nondegree award",35790,3],"39-5091.00":["Makeup Artists, Theatrical and Performance","Postsecondary nondegree award",97150,1],"39-5092.00":["Manicurists and Pedicurists","Postsecondary nondegree award",35760,3],"39-5093.00":["Shampooers","No formal educational credential",32600,1],"39-5094.00":["Skincare Specialists","Postsecondary nondegree award",45330,3],"39-6011.00":["Baggage Porters and Bellhops","High school diploma or equivalent",37080,0],"39-6012.00":["Concierges","High school diploma or equivalent",38950,0],"39-7011.00":["Tour Guides and Escorts","High school diploma or equivalent",38120,1],"39-7012.00":["Travel Guides","High school diploma or equivalent",38120,2],"39-9011.00":["Childcare Workers","High school diploma or equivalent",34980,1],"39-9011.01":["Nannies","High school diploma or equivalent",34980,0],"39-9031.00":["Exercise Trainers and Group Fitness Instructors","High school diploma or equivalent",47160,0],"39-9032.00":["Recreation Workers","High school diploma or equivalent",36560,0],"39-9041.00":["Residential Advisors","High school diploma or equivalent",42240,0],"39-9099.00":["Personal Care and Service Workers, All Other","High school diploma or equivalent",41600,1],"41-1011.00":["First-Line Supervisors of Retail Sales Workers","High school diploma or equivalent",48520,1],"41-1012.00":["First-Line Supervisors of Non-Retail Sales Workers","High school diploma or equivalent",87520,0],"41-2011.00":["Cashiers","No formal educational credential",32880,0],"41-2012.00":["Gambling Change Persons and Booth Cashiers","No formal educational credential",36220,1],"41-2021.00":["Counter and Rental Clerks","No formal educational credential",41300,0],"41-2022.00":["Parts Salespersons","No formal educational credential",38630,0],"41-2031.00":["Retail Salespersons","No formal educational credential",35410,2],"41-3011.00":["Advertising Sales Agents","High school diploma or equivalent",64820,1],"41-3021.00":["Insurance Sales Agents","High school diploma or equivalent",62280,3],"41-3031.00":["Securities, Commodities, and Financial Services Sales Agents","Bachelor's degree",78660,2],"41-3041.00":["Travel Agents","High school diploma or equivalent",50160,1],"41-3091.00":["Sales Representatives of Services, Except Advertising, Insurance, Financial Services, and Travel","High school diploma or equivalent",69990,2],"41-4011.00":["Sales Representatives, Wholesale and Manufacturing, Technical and Scientific Products","Bachelor's degree",104920,1],"41-4011.07":["Solar Sales Representatives and Assessors","Bachelor's degree",104920,0],"41-4012.00":["Sales Representatives, Wholesale and Manufacturing, Except Technical and Scientific Products","High school diploma or equivalent",72080,2],"41-9011.00":["Demonstrators and Product Promoters","No formal educational credential",39320,0],"41-9012.00":["Models","No formal educational credential",48470,0],"41-9021.00":["Real Estate Brokers","High school diploma or equivalent",73220,3],"41-9022.00":["Real Estate Sales Agents","High school diploma or equivalent",52830,3],"41-9031.00":["Sales Engineers","Bachelor's degree",124900,0],"41-9041.00":["Telemarketers","No formal educational credential",35450,1],"41-9091.00":["Door-to-Door Sales Workers, News and Street Vendors, and Related Workers","No formal educational credential",41380,0],"41-9099.00":["Sales and Related Workers, All Other","High school diploma or equivalent",48280,1],"43-1011.00":["First-Line Supervisors of Office and Administrative Support Workers","High school diploma or equivalent",69500,0],"43-2011.00":["Switchboard Operators, Including Answering Service","High school diploma or equivalent",38630,0],"43-2021.00":["Telephone Operators","High school diploma or equivalent",41740,1],"43-2099.00":["Communications Equipment Operators, All Other","High school diploma or equivalent",54680,0],"43-3011.00":["Bill and Account Collectors","High school diploma or equivalent",47030,2],"43-3021.00":["Billing and Posting Clerks","High school diploma or equivalent",48500,0],"43-3031.00":["Bookkeeping, Accounting, and Auditing Clerks","Some college, no degree",50670,0],"43-3041.00":["Gambling Cage Workers","High school diploma or equivalent",37580,1],"43-3051.00":["Payroll and Timekeeping Clerks","High school diploma or equivalent",58260,0],"43-3061.00":["Procurement Clerks","High school diploma or equivalent",50580,0],"43-3071.00":["Tellers","High school diploma or equivalent",43030,0],"43-3099.00":["Financial Clerks, All Other","High school diploma or equivalent",53830,1],"43-4011.00":["Brokerage Clerks","High school diploma or equivalent",65750,0],"43-4021.00":["Correspondence Clerks","High school diploma or equivalent",46800,0],"43-4031.00":["Court, Municipal, and License Clerks","High school diploma or equivalent",48700,1],"43-4041.00":["Credit Authorizers, Checkers, and Clerks","High school diploma or equivalent",50080,0],"43-4051.00":["Customer Service Representatives","High school diploma or equivalent",44770,0],"43-4061.00":["Eligibility Interviewers, Government Programs","High school diploma or equivalent",54210,0],"43-4071.00":["File Clerks","High school diploma or equivalent",43600,0],"43-4081.00":["Hotel, Motel, and Resort Desk Clerks","High school diploma or equivalent",35070,0],"43-4111.00":["Interviewers, Except Eligibility and Loan","High school diploma or equivalent",45920,0],"43-4121.00":["Library Assistants, Clerical","High school diploma or equivalent",36910,0],"43-4131.00":["Loan Interviewers and Clerks","High school diploma or equivalent",50020,0],"43-4141.00":["New Accounts Clerks","High school diploma or equivalent",47670,0],"43-4151.00":["Order Clerks","Some college, no degree",46170,0],"43-4161.00":["Human Resources Assistants, Except Payroll and Timekeeping","Associate's degree",50610,0],"43-4171.00":["Receptionists and Information Clerks","High school diploma or equivalent",38010,0],"43-4181.00":["Reservation and Transportation Ticket Agents and Travel Clerks","High school diploma or equivalent",44390,0],"43-4199.00":["Information and Record Clerks, All Other","High school diploma or equivalent",49500,0],"43-5011.00":["Cargo and Freight Agents","High school diploma or equivalent",52260,0],"43-5011.01":["Freight Forwarders","High school diploma or equivalent",52260,0],"43-5021.00":["Couriers and Messengers","High school diploma or equivalent",39200,1],"43-5031.00":["Public Safety Telecommunicators","High school diploma or equivalent",53040,2],"43-5032.00":["Dispatchers, Except Police, Fire, and Ambulance","High school diploma or equivalent",50340,1],"43-5041.00":["Meter Readers, Utilities","High school diploma or equivalent",48150,0],"43-5051.00":["Postal Service Clerks","No formal educational credential",62130,0],"43-5052.00":["Postal Service Mail Carriers","No formal educational credential",60550,0],"43-5053.00":["Postal Service Mail Sorters, Processors, and Processing Machine Operators","No formal educational credential",58470,0],"43-5061.00":["Production, Planning, and Expediting Clerks","High school diploma or equivalent",59650,0],"43-5071.00":["Shipping, Receiving, and Inventory Clerks","High school diploma or equivalent",45260,0],"43-5111.00":["Weighers, Measurers, Checkers, and Samplers, Recordkeeping","High school diploma or equivalent",46380,2],"43-6011.00":["Executive Secretaries and Executive Administrative Assistants","High school diploma or equivalent",76590,0],"43-6012.00":["Legal Secretaries and Administrative Assistants","High school diploma or equivalent",55570,0],"43-6013.00":["Medical Secretaries and Administrative Assistants","High school diploma or equivalent",45930,1],"43-6014.00":["Secretaries and Administrative Assistants, Except Legal, Medical, and Executive","High school diploma or equivalent",47540,1],"43-9021.00":["Data Entry Keyers","High school diploma or equivalent",41340,0],"43-9022.00":["Word Processors and Typists","High school diploma or equivalent",49280,0],"43-9031.00":["Desktop Publishers","Associate's degree",55290,0],"43-9041.00":["Insurance Claims and Policy Processing Clerks","High school diploma or equivalent",49230,3],"43-9051.00":["Mail Clerks and Mail Machine Operators, Except Postal Service","High school diploma or equivalent",39280,0],"43-9061.00":["Office Clerks, General","High school diploma or equivalent",45010,0],"43-9071.00":["Office Machine Operators, Except Computer","High school diploma or equivalent",40960,0],"43-9081.00":["Proofreaders and Copy Markers","Bachelor's degree",51120,0],"43-9111.00":["Statistical Assistants","Bachelor's degree",50330,0],"43-9199.00":["Office and Administrative Support Workers, All Other","High school diploma or equivalent",45670,0],"45-1011.00":["First-Line Supervisors of Farming, Fishing, and Forestry Workers","High school diploma or equivalent",59320,0],"45-2011.00":["Agricultural Inspectors","Bachelor's degree",49940,1],"45-2021.00":["Animal Breeders","High school diploma or equivalent",51130,1],"45-2041.00":["Graders and Sorters, Agricultural Products","No formal educational credential",35730,2],"45-2091.00":["Agricultural Equipment Operators","No formal educational credential",41730,0],"45-2092.00":["Farmworkers and Laborers, Crop, Nursery, and Greenhouse","No formal educational credential",35660,1],"45-2093.00":["Farmworkers, Farm, Ranch, and Aquacultural Animals","No formal educational credential",36670,0],"45-2099.00":["Agricultural Workers, All Other","No formal educational credential",39850,0],"45-3031.00":["Fishing and Hunting Workers","No formal educational credential",null,2],"45-4011.00":["Forest and Conservation Workers","High school diploma or equivalent",43680,1],"45-4021.00":["Fallers","High school diploma or equivalent",52100,0],"45-4022.00":["Logging Equipment Operators","High school diploma or equivalent",49740,0],"45-4023.00":["Log Graders and Scalers","High school diploma or equivalent",46330,0],"45-4029.00":["Logging Workers, All Other","High school diploma or equivalent",50840,0],"47-1011.00":["First-Line Supervisors of Construction Trades and Extraction Workers","High school diploma or equivalent",79920,1],"47-1011.03":["Solar Energy Installation Managers","High school diploma or equivalent",79920,1],"47-2011.00":["Boilermakers","High school diploma or equivalent",76410,0],"47-2021.00":["Brickmasons and Blockmasons","High school diploma or equivalent",62120,1],"47-2022.00":["Stonemasons","High school diploma or equivalent",57390,1],"47-2031.00":["Carpenters","High school diploma or equivalent",60580,1],"47-2041.00":["Carpet Installers","No formal educational credential",50340,1],"47-2042.00":["Floor Layers, Except Carpet, Wood, and Hard Tiles","No formal educational credential",56460,1],"47-2043.00":["Floor Sanders and Finishers","No formal educational credential",50440,1],"47-2044.00":["Tile and Stone Setters","No formal educational credential",55690,1],"47-2051.00":["Cement Masons and Concrete Finishers","No formal educational credential",57020,1],"47-2053.00":["Terrazzo Workers and Finishers","High school diploma or equivalent",76170,1],"47-2061.00":["Construction Laborers","No formal educational credential",47120,1],"47-2071.00":["Paving, Surfacing, and Tamping Equipment Operators","High school diploma or equivalent",53340,0],"47-2072.00":["Pile Driver Operators","High school diploma or equivalent",73300,0],"47-2073.00":["Operating Engineers and Other Construction Equipment Operators","High school diploma or equivalent",59850,1],"47-2081.00":["Drywall and Ceiling Tile Installers","No formal educational credential",58930,1],"47-2082.00":["Tapers","No formal educational credential",68270,1],"47-2111.00":["Electricians","High school diploma or equivalent",63190,3],"47-2121.00":["Glaziers","High school diploma or equivalent",57080,1],"47-2131.00":["Insulation Workers, Floor, Ceiling, and Wall","No formal educational credential",49120,1],"47-2132.00":["Insulation Workers, Mechanical","High school diploma or equivalent",58340,1],"47-2141.00":["Painters, Construction and Maintenance","No formal educational credential",49400,1],"47-2142.00":["Paperhangers","No formal educational credential",52140,1],"47-2151.00":["Pipelayers","No formal educational credential",49000,1],"47-2152.00":["Plumbers, Pipefitters, and Steamfitters","High school diploma or equivalent",63800,3],"47-2152.04":["Solar Thermal Installers and Technicians","High school diploma or equivalent",63800,1],"47-2161.00":["Plasterers and Stucco Masons","No formal educational credential",57660,1],"47-2171.00":["Reinforcing Iron and Rebar Workers","High school diploma or equivalent",58970,1],"47-2181.00":["Roofers","No formal educational credential",55440,1],"47-2211.00":["Sheet Metal Workers","High school diploma or equivalent",61800,1],"47-2221.00":["Structural Iron and Steel Workers","High school diploma or equivalent",62780,1],"47-2231.00":["Solar Photovoltaic Installers","High school diploma or equivalent",53140,1],"47-3011.00":["Helpers--Brickmasons, Blockmasons, Stonemasons, and Tile and Marble Setters","No formal educational credential",47550,0],"47-3012.00":["Helpers--Carpenters","No formal educational credential",43780,0],"47-3013.00":["Helpers--Electricians","High school diploma or equivalent",42670,0],"47-3014.00":["Helpers--Painters, Paperhangers, Plasterers, and Stucco Masons","No formal educational credential",40470,0],"47-3015.00":["Helpers--Pipelayers, Plumbers, Pipefitters, and Steamfitters","High school diploma or equivalent",42360,0],"47-3016.00":["Helpers--Roofers","No formal educational credential",44160,0],"47-3019.00":["Helpers, Construction Trades, All Other","No formal educational credential",42670,0],"47-4011.00":["Construction and Building Inspectors","High school diploma or equivalent",74690,3],"47-4011.01":["Energy Auditors","High school diploma or equivalent",74690,2],"47-4021.00":["Elevator and Escalator Installers and Repairers","High school diploma or equivalent",109910,2],"47-4031.00":["Fence Erectors","No formal educational credential",47980,1],"47-4041.00":["Hazardous Materials Removal Workers","High school diploma or equivalent",49450,2],"47-4051.00":["Highway Maintenance Workers","High school diploma or equivalent",50260,0],"47-4061.00":["Rail-Track Laying and Maintenance Equipment Operators","High school diploma or equivalent",70070,0],"47-4071.00":["Septic Tank Servicers and Sewer Pipe Cleaners","High school diploma or equivalent",49880,2],"47-4091.00":["Segmental Pavers","High school diploma or equivalent",49910,0],"47-4099.00":["Construction and Related Workers, All Other","High school diploma or equivalent",49910,1],"47-4099.03":["Weatherization Installers and Technicians","High school diploma or equivalent",49910,1],"47-5011.00":["Derrick Operators, Oil and Gas","No formal educational credential",58620,0],"47-5012.00":["Rotary Drill Operators, Oil and Gas","No formal educational credential",67890,1],"47-5013.00":["Service Unit Operators, Oil and Gas","No formal educational credential",58160,1],"47-5022.00":["Excavating and Loading Machine and Dragline Operators, Surface Mining","High school diploma or equivalent",57430,1],"47-5023.00":["Earth Drillers, Except Oil and Gas","High school diploma or equivalent",60190,2],"47-5032.00":["Explosives Workers, Ordnance Handling Experts, and Blasters","High school diploma or equivalent",61390,2],"47-5041.00":["Continuous Mining Machine Operators","No formal educational credential",61810,2],"47-5043.00":["Roof Bolters, Mining","High school diploma or equivalent",78540,2],"47-5044.00":["Loading and Moving Machine Operators, Underground Mining","No formal educational credential",74500,1],"47-5049.00":["Underground Mining Machine Operators, All Other","No formal educational credential",70130,2],"47-5051.00":["Rock Splitters, Quarry","No formal educational credential",48740,0],"47-5071.00":["Roustabouts, Oil and Gas","No formal educational credential",46960,0],"47-5081.00":["Helpers--Extraction Workers","High school diploma or equivalent",47730,0],"47-5099.00":["Extraction Workers, All Other","High school diploma or equivalent",57010,0],"49-1011.00":["First-Line Supervisors of Mechanics, Installers, and Repairers","High school diploma or equivalent",79860,0],"49-2011.00":["Computer, Automated Teller, and Office Machine Repairers","Some college, no degree",47810,0],"49-2021.00":["Radio, Cellular, and Tower Equipment Installers and Repairers","Associate's degree",63520,0],"49-2022.00":["Telecommunications Equipment Installers and Repairers, Except Line Installers","Postsecondary nondegree award",63890,1],"49-2091.00":["Avionics Technicians","Postsecondary nondegree award",82280,0],"49-2092.00":["Electric Motor, Power Tool, and Related Repairers","High school diploma or equivalent",56210,0],"49-2093.00":["Electrical and Electronics Installers and Repairers, Transportation Equipment","Postsecondary nondegree award",84890,1],"49-2094.00":["Electrical and Electronics Repairers, Commercial and Industrial Equipment","Postsecondary nondegree award",74090,1],"49-2095.00":["Electrical and Electronics Repairers, Powerhouse, Substation, and Relay","Postsecondary nondegree award",103020,1],"49-2096.00":["Electronic Equipment Installers and Repairers, Motor Vehicles","High school diploma or equivalent",48420,0],"49-2097.00":["Audiovisual Equipment Installers and Repairers","Postsecondary nondegree award",52600,0],"49-2098.00":["Security and Fire Alarm Systems Installers","High school diploma or equivalent",60070,2],"49-3011.00":["Aircraft Mechanics and Service Technicians","Postsecondary nondegree award",79870,1],"49-3021.00":["Automotive Body and Related Repairers","High school diploma or equivalent",54890,1],"49-3022.00":["Automotive Glass Installers and Repairers","High school diploma or equivalent",47630,1],"49-3023.00":["Automotive Service Technicians and Mechanics","Postsecondary nondegree award",50620,1],"49-3031.00":["Bus and Truck Mechanics and Diesel Engine Specialists","High school diploma or equivalent",61770,1],"49-3041.00":["Farm Equipment Mechanics and Service Technicians","High school diploma or equivalent",56550,1],"49-3042.00":["Mobile Heavy Equipment Mechanics, Except Engines","High school diploma or equivalent",65510,1],"49-3043.00":["Rail Car Repairers","High school diploma or equivalent",67530,0],"49-3051.00":["Motorboat Mechanics and Service Technicians","High school diploma or equivalent",57550,0],"49-3052.00":["Motorcycle Mechanics","Postsecondary nondegree award",48580,0],"49-3053.00":["Outdoor Power Equipment and Other Small Engine Mechanics","High school diploma or equivalent",47880,0],"49-3091.00":["Bicycle Repairers","High school diploma or equivalent",42780,0],"49-3092.00":["Recreational Vehicle Service Technicians","High school diploma or equivalent",52000,0],"49-3093.00":["Tire Repairers and Changers","High school diploma or equivalent",37710,0],"49-9011.00":["Mechanical Door Repairers","High school diploma or equivalent",55720,0],"49-9012.00":["Control and Valve Installers and Repairers, Except Mechanical Door","High school diploma or equivalent",74340,0],"49-9021.00":["Heating, Air Conditioning, and Refrigeration Mechanics and Installers","Postsecondary nondegree award",61010,2],"49-9031.00":["Home Appliance Repairers","High school diploma or equivalent",50990,1],"49-9041.00":["Industrial Machinery Mechanics","High school diploma or equivalent",64520,1],"49-9043.00":["Maintenance Workers, Machinery","High school diploma or equivalent",60850,0],"49-9044.00":["Millwrights","High school diploma or equivalent",65700,1],"49-9045.00":["Refractory Materials Repairers, Except Brickmasons","High school diploma or equivalent",61290,0],"49-9051.00":["Electrical Power-Line Installers and Repairers","High school diploma or equivalent",95320,1],"49-9052.00":["Telecommunications Line Installers and Repairers","High school diploma or equivalent",74330,1],"49-9061.00":["Camera and Photographic Equipment Repairers","High school diploma or equivalent",52720,0],"49-9062.00":["Medical Equipment Repairers","Associate's degree",61660,1],"49-9063.00":["Musical Instrument Repairers and Tuners","High school diploma or equivalent",46420,0],"49-9064.00":["Watch and Clock Repairers","High school diploma or equivalent",67230,0],"49-9069.00":["Precision Instrument and Equipment Repairers, All Other","High school diploma or equivalent",68990,1],"49-9071.00":["Maintenance and Repair Workers, General","High school diploma or equivalent",49590,1],"49-9081.00":["Wind Turbine Service Technicians","Postsecondary nondegree award",64120,0],"49-9091.00":["Coin, Vending, and Amusement Machine Servicers and Repairers","High school diploma or equivalent",47450,1],"49-9092.00":["Commercial Divers","Postsecondary nondegree award",72990,0],"49-9094.00":["Locksmiths and Safe Repairers","High school diploma or equivalent",51320,2],"49-9095.00":["Manufactured Building and Mobile Home Installers","High school diploma or equivalent",45990,2],"49-9096.00":["Riggers","High school diploma or equivalent",62640,0],"49-9097.00":["Signal and Track Switch Repairers","High school diploma or equivalent",92460,1],"49-9098.00":["Helpers--Installation, Maintenance, and Repair Workers","High school diploma or equivalent",39630,0],"49-9099.00":["Installation, Maintenance, and Repair Workers, All Other","High school diploma or equivalent",49230,1],"49-9099.01":["Geothermal Technicians","High school diploma or equivalent",49230,1],"51-1011.00":["First-Line Supervisors of Production and Operating Workers","High school diploma or equivalent",74450,0],"51-2011.00":["Aircraft Structure, Surfaces, Rigging, and Systems Assemblers","High school diploma or equivalent",65380,0],"51-2021.00":["Coil Winders, Tapers, and Finishers","High school diploma or equivalent",48220,0],"51-2022.00":["Electrical and Electronic Equipment Assemblers","Some preparation (O*NET Job Zone 2)",45930,0],"51-2023.00":["Electromechanical Equipment Assemblers","Some preparation (O*NET Job Zone 2)",45930,0],"51-2031.00":["Engine and Other Machine Assemblers","High school diploma or equivalent",53710,0],"51-2041.00":["Structural Metal Fabricators and Fitters","High school diploma or equivalent",51330,0],"51-2051.00":["Fiberglass Laminators and Fabricators","High school diploma or equivalent",46880,0],"51-2061.00":["Timing Device Assemblers and Adjusters","High school diploma or equivalent",62620,0],"51-2092.00":["Team Assemblers","High school diploma or equivalent",44650,0],"51-2099.00":["Assemblers and Fabricators, All Other","High school diploma or equivalent",44650,1],"51-3011.00":["Bakers","No formal educational credential",37160,0],"51-3021.00":["Butchers and Meat Cutters","No formal educational credential",40140,0],"51-3022.00":["Meat, Poultry, and Fish Cutters and Trimmers","No formal educational credential",38300,0],"51-3023.00":["Slaughterers and Meat Packers","No formal educational credential",40130,0],"51-3091.00":["Food and Tobacco Roasting, Baking, and Drying Machine Operators and Tenders","No formal educational credential",44810,1],"51-3092.00":["Food Batchmakers","High school diploma or equivalent",42290,0],"51-3093.00":["Food Cooking Machine Operators and Tenders","High school diploma or equivalent",41590,0],"51-3099.00":["Food Processing Workers, All Other","No formal educational credential",39680,0],"51-4021.00":["Extruding and Drawing Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",47720,0],"51-4022.00":["Forging Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",49030,0],"51-4023.00":["Rolling Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",50140,0],"51-4031.00":["Cutting, Punching, and Press Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",46330,0],"51-4032.00":["Drilling and Boring Machine Tool Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",49080,0],"51-4033.00":["Grinding, Lapping, Polishing, and Buffing Machine Tool Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",46550,0],"51-4034.00":["Lathe and Turning Machine Tool Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",50620,0],"51-4035.00":["Milling and Planing Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",52800,0],"51-4041.00":["Machinists","High school diploma or equivalent",58750,1],"51-4051.00":["Metal-Refining Furnace Operators and Tenders","High school diploma or equivalent",54430,0],"51-4052.00":["Pourers and Casters, Metal","High school diploma or equivalent",51810,0],"51-4061.00":["Model Makers, Metal and Plastic","High school diploma or equivalent",63340,0],"51-4062.00":["Patternmakers, Metal and Plastic","High school diploma or equivalent",58000,0],"51-4071.00":["Foundry Mold and Coremakers","High school diploma or equivalent",48110,0],"51-4072.00":["Molding, Coremaking, and Casting Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",44350,0],"51-4081.00":["Multiple Machine Tool Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",47180,0],"51-4111.00":["Tool and Die Makers","Postsecondary nondegree award",64050,1],"51-4121.00":["Welders, Cutters, Solderers, and Brazers","High school diploma or equivalent",53750,1],"51-4122.00":["Welding, Soldering, and Brazing Machine Setters, Operators, and Tenders","High school diploma or equivalent",47920,1],"51-4191.00":["Heat Treating Equipment Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",48750,0],"51-4192.00":["Layout Workers, Metal and Plastic","High school diploma or equivalent",63870,0],"51-4193.00":["Plating Machine Setters, Operators, and Tenders, Metal and Plastic","High school diploma or equivalent",43960,0],"51-4194.00":["Tool Grinders, Filers, and Sharpeners","High school diploma or equivalent",50060,0],"51-4199.00":["Metal Workers and Plastic Workers, All Other","High school diploma or equivalent",45950,0],"51-5111.00":["Prepress Technicians and Workers","Postsecondary nondegree award",48690,0],"51-5112.00":["Printing Press Operators","High school diploma or equivalent",45780,0],"51-5113.00":["Print Binding and Finishing Workers","High school diploma or equivalent",42290,0],"51-6011.00":["Laundry and Dry-Cleaning Workers","No formal educational credential",34890,0],"51-6021.00":["Pressers, Textile, Garment, and Related Materials","No formal educational credential",35060,0],"51-6031.00":["Sewing Machine Operators","No formal educational credential",36670,0],"51-6041.00":["Shoe and Leather Workers and Repairers","High school diploma or equivalent",37800,0],"51-6042.00":["Shoe Machine Operators and Tenders","High school diploma or equivalent",35650,0],"51-6051.00":["Sewers, Hand","No formal educational credential",36480,0],"51-6052.00":["Tailors, Dressmakers, and Custom Sewers","No formal educational credential",41640,0],"51-6061.00":["Textile Bleaching and Dyeing Machine Operators and Tenders","High school diploma or equivalent",38180,0],"51-6062.00":["Textile Cutting Machine Setters, Operators, and Tenders","High school diploma or equivalent",38760,0],"51-6063.00":["Textile Knitting and Weaving Machine Setters, Operators, and Tenders","High school diploma or equivalent",39530,0],"51-6064.00":["Textile Winding, Twisting, and Drawing Out Machine Setters, Operators, and Tenders","High school diploma or equivalent",38670,0],"51-6091.00":["Extruding and Forming Machine Setters, Operators, and Tenders, Synthetic and Glass Fibers","High school diploma or equivalent",46350,0],"51-6092.00":["Fabric and Apparel Patternmakers","High school diploma or equivalent",62750,0],"51-6093.00":["Upholsterers","High school diploma or equivalent",46340,1],"51-6099.00":["Textile, Apparel, and Furnishings Workers, All Other","High school diploma or equivalent",37280,0],"51-7011.00":["Cabinetmakers and Bench Carpenters","High school diploma or equivalent",46680,0],"51-7021.00":["Furniture Finishers","High school diploma or equivalent",44540,0],"51-7031.00":["Model Makers, Wood","High school diploma or equivalent",56550,0],"51-7032.00":["Patternmakers, Wood","High school diploma or equivalent",49630,0],"51-7041.00":["Sawing Machine Setters, Operators, and Tenders, Wood","High school diploma or equivalent",42770,0],"51-7042.00":["Woodworking Machine Setters, Operators, and Tenders, Except Sawing","High school diploma or equivalent",43380,0],"51-7099.00":["Woodworkers, All Other","High school diploma or equivalent",44530,0],"51-8011.00":["Nuclear Power Reactor Operators","High school diploma or equivalent",122890,1],"51-8012.00":["Power Distributors and Dispatchers","High school diploma or equivalent",106730,0],"51-8013.00":["Power Plant Operators","High school diploma or equivalent",102040,0],"51-8013.03":["Biomass Plant Technicians","High school diploma or equivalent",102040,0],"51-8013.04":["Hydroelectric Plant Technicians","High school diploma or equivalent",102040,0],"51-8021.00":["Stationary Engineers and Boiler Operators","High school diploma or equivalent",78620,2],"51-8031.00":["Water and Wastewater Treatment Plant and System Operators","High school diploma or equivalent",60020,3],"51-8091.00":["Chemical Plant and System Operators","High school diploma or equivalent",78120,0],"51-8092.00":["Gas Plant Operators","High school diploma or equivalent",87820,0],"51-8093.00":["Petroleum Pump System Operators, Refinery Operators, and Gaugers","High school diploma or equivalent",96710,0],"51-8099.00":["Plant and System Operators, All Other","High school diploma or equivalent",62470,0],"51-8099.01":["Biofuels Processing Technicians","High school diploma or equivalent",62470,0],"51-9011.00":["Chemical Equipment Operators and Tenders","High school diploma or equivalent",58040,0],"51-9012.00":["Separating, Filtering, Clarifying, Precipitating, and Still Machine Setters, Operators, and Tenders","High school diploma or equivalent",51610,1],"51-9021.00":["Crushing, Grinding, and Polishing Machine Setters, Operators, and Tenders","High school diploma or equivalent",48540,0],"51-9022.00":["Grinding and Polishing Workers, Hand","No formal educational credential",42660,0],"51-9023.00":["Mixing and Blending Machine Setters, Operators, and Tenders","High school diploma or equivalent",48990,0],"51-9031.00":["Cutters and Trimmers, Hand","No formal educational credential",38020,0],"51-9032.00":["Cutting and Slicing Machine Setters, Operators, and Tenders","High school diploma or equivalent",46570,0],"51-9041.00":["Extruding, Forming, Pressing, and Compacting Machine Setters, Operators, and Tenders","High school diploma or equivalent",45760,0],"51-9051.00":["Furnace, Kiln, Oven, Drier, and Kettle Operators and Tenders","High school diploma or equivalent",48040,0],"51-9061.00":["Inspectors, Testers, Sorters, Samplers, and Weighers","High school diploma or equivalent",48570,2],"51-9071.00":["Jewelers and Precious Stone and Metal Workers","High school diploma or equivalent",52540,0],"51-9071.06":["Gem and Diamond Workers","High school diploma or equivalent",52540,0],"51-9081.00":["Dental Laboratory Technicians","High school diploma or equivalent",49610,1],"51-9082.00":["Medical Appliance Technicians","High school diploma or equivalent",48030,1],"51-9083.00":["Ophthalmic Laboratory Technicians","High school diploma or equivalent",39460,0],"51-9111.00":["Packaging and Filling Machine Operators and Tenders","High school diploma or equivalent",43220,0],"51-9123.00":["Painting, Coating, and Decorating Workers","No formal educational credential",41600,0],"51-9124.00":["Coating, Painting, and Spraying Machine Setters, Operators, and Tenders","High school diploma or equivalent",48250,0],"51-9141.00":["Semiconductor Processing Technicians","High school diploma or equivalent",51430,0],"51-9151.00":["Photographic Process Workers and Processing Machine Operators","High school diploma or equivalent",40610,0],"51-9161.00":["Computer Numerically Controlled Tool Operators","High school diploma or equivalent",50690,0],"51-9162.00":["Computer Numerically Controlled Tool Programmers","Postsecondary nondegree award",68120,0],"51-9191.00":["Adhesive Bonding Machine Operators and Tenders","High school diploma or equivalent",46460,0],"51-9192.00":["Cleaning, Washing, and Metal Pickling Equipment Operators and Tenders","High school diploma or equivalent",43530,1],"51-9193.00":["Cooling and Freezing Equipment Operators and Tenders","High school diploma or equivalent",41330,0],"51-9194.00":["Etchers and Engravers","High school diploma or equivalent",43310,0],"51-9195.00":["Molders, Shapers, and Casters, Except Metal and Plastic","High school diploma or equivalent",46170,0],"51-9195.03":["Stone Cutters and Carvers, Manufacturing","High school diploma or equivalent",46170,0],"51-9195.04":["Glass Blowers, Molders, Benders, and Finishers","High school diploma or equivalent",46170,0],"51-9195.05":["Potters, Manufacturing","High school diploma or equivalent",46170,0],"51-9196.00":["Paper Goods Machine Setters, Operators, and Tenders","High school diploma or equivalent",50270,0],"51-9197.00":["Tire Builders","High school diploma or equivalent",57390,0],"51-9198.00":["Helpers--Production Workers","High school diploma or equivalent",39070,0],"51-9199.00":["Production Workers, All Other","High school diploma or equivalent",40110,0],"53-1041.00":["Aircraft Cargo Handling Supervisors","High school diploma or equivalent",58170,0],"53-1042.00":["First-Line Supervisors of Helpers, Laborers, and Material Movers, Hand","Some preparation (O*NET Job Zone 2)",null,0],"53-1042.01":["Recycling Coordinators","Some preparation (O*NET Job Zone 2)",null,0],"53-1043.00":["First-Line Supervisors of Material-Moving Machine and Vehicle Operators","Medium preparation (O*NET Job Zone 3)",null,0],"53-1044.00":["First-Line Supervisors of Passenger Attendants","Medium preparation (O*NET Job Zone 3)",null,0],"53-1049.00":["First-Line Supervisors of Transportation Workers, All Other","Not listed",null,0],"53-2011.00":["Airline Pilots, Copilots, and Flight Engineers","Bachelor's degree",232140,1],"53-2012.00":["Commercial Pilots","Postsecondary nondegree award",123220,1],"53-2021.00":["Air Traffic Controllers","Associate's degree",148080,1],"53-2022.00":["Airfield Operations Specialists","High school diploma or equivalent",56850,1],"53-2031.00":["Flight Attendants","High school diploma or equivalent",63580,0],"53-3011.00":["Ambulance Drivers and Attendants, Except Emergency Medical Technicians","High school diploma or equivalent",35450,1],"53-3031.00":["Driver/Sales Workers","High school diploma or equivalent",38770,1],"53-3032.00":["Heavy and Tractor-Trailer Truck Drivers","Postsecondary nondegree award",58640,3],"53-3033.00":["Light Truck Drivers","High school diploma or equivalent",44860,1],"53-3051.00":["Bus Drivers, School","High school diploma or equivalent",47920,3],"53-3052.00":["Bus Drivers, Transit and Intercity","High school diploma or equivalent",59050,3],"53-3053.00":["Shuttle Drivers and Chauffeurs","No formal educational credential",37290,3],"53-3054.00":["Taxi Drivers","No formal educational credential",42100,1],"53-3099.00":["Motor Vehicle Operators, All Other","No formal educational credential",37180,1],"53-4011.00":["Locomotive Engineers","High school diploma or equivalent",81410,1],"53-4013.00":["Rail Yard Engineers, Dinkey Operators, and Hostlers","High school diploma or equivalent",60600,0],"53-4022.00":["Railroad Brake, Signal, and Switch Operators and Locomotive Firers","High school diploma or equivalent",68840,0],"53-4031.00":["Railroad Conductors and Yardmasters","High school diploma or equivalent",78000,1],"53-4041.00":["Subway and Streetcar Operators","High school diploma or equivalent",86380,0],"53-4099.00":["Rail Transportation Workers, All Other","High school diploma or equivalent",56360,0],"53-5011.00":["Sailors and Marine Oilers","No formal educational credential",51520,1],"53-5021.00":["Captains, Mates, and Pilots of Water Vessels","Postsecondary nondegree award",92460,2],"53-5022.00":["Motorboat Operators","Postsecondary nondegree award",47520,0],"53-5031.00":["Ship Engineers","Postsecondary nondegree award",109530,0],"53-6011.00":["Bridge and Lock Tenders","High school diploma or equivalent",57700,0],"53-6021.00":["Parking Attendants","No formal educational credential",35150,1],"53-6031.00":["Automotive and Watercraft Service Attendants","No formal educational credential",35670,0],"53-6032.00":["Aircraft Service Attendants","High school diploma or equivalent",40450,0],"53-6041.00":["Traffic Technicians","High school diploma or equivalent",59090,0],"53-6051.00":["Transportation Inspectors","High school diploma or equivalent",92100,1],"53-6051.01":["Aviation Inspectors","High school diploma or equivalent",92100,1],"53-6051.07":["Transportation Vehicle, Equipment and Systems Inspectors, Except Aviation","High school diploma or equivalent",92100,1],"53-6061.00":["Passenger Attendants","High school diploma or equivalent",37720,0],"53-6099.00":["Transportation Workers, All Other","High school diploma or equivalent",45650,0],"53-7011.00":["Conveyor Operators and Tenders","No formal educational credential",42420,0],"53-7021.00":["Crane and Tower Operators","High school diploma or equivalent",68080,1],"53-7031.00":["Dredge Operators","High school diploma or equivalent",49640,0],"53-7041.00":["Hoist and Winch Operators","No formal educational credential",56450,0],"53-7051.00":["Industrial Truck and Tractor Operators","No formal educational credential",46420,1],"53-7061.00":["Cleaners of Vehicles and Equipment","No formal educational credential",35830,1],"53-7062.00":["Laborers and Freight, Stock, and Material Movers, Hand","No formal educational credential",40240,0],"53-7062.04":["Recycling and Reclamation Workers","No formal educational credential",40240,0],"53-7063.00":["Machine Feeders and Offbearers","No formal educational credential",41220,0],"53-7064.00":["Packers and Packagers, Hand","No formal educational credential",36280,0],"53-7065.00":["Stockers and Order Fillers","No formal educational credential",37330,1],"53-7071.00":["Gas Compressor and Gas Pumping Station Operators","High school diploma or equivalent",77320,1],"53-7072.00":["Pump Operators, Except Wellhead Pumpers","High school diploma or equivalent",61770,0],"53-7073.00":["Wellhead Pumpers","High school diploma or equivalent",69960,0],"53-7081.00":["Refuse and Recyclable Material Collectors","No formal educational credential",49690,1],"53-7121.00":["Tank Car, Truck, and Ship Loaders","No formal educational credential",58870,0],"53-7199.00":["Material Moving Workers, All Other","No formal educational credential",41800,0],"55-1011.00":["Air Crew Officers","Not listed",null,0],"55-1012.00":["Aircraft Launch and Recovery Officers","Not listed",null,0],"55-1013.00":["Armored Assault Vehicle Officers","Not listed",null,0],"55-1014.00":["Artillery and Missile Officers","Not listed",null,0],"55-1015.00":["Command and Control Center Officers","Not listed",null,0],"55-1016.00":["Infantry Officers","Not listed",null,0],"55-1017.00":["Special Forces Officers","Not listed",null,0],"55-1019.00":["Military Officer Special and Tactical Operations Leaders, All Other","Not listed",null,0],"55-2011.00":["First-Line Supervisors of Air Crew Members","Not listed",null,0],"55-2012.00":["First-Line Supervisors of Weapons Specialists/Crew Members","Not listed",null,0],"55-2013.00":["First-Line Supervisors of All Other Tactical Operations Specialists","Not listed",null,0],"55-3011.00":["Air Crew Members","Not listed",null,4],"55-3012.00":["Aircraft Launch and Recovery Specialists","Not listed",null,0],"55-3013.00":["Armored Assault Vehicle Crew Members","Not listed",null,0],"55-3014.00":["Artillery and Missile Crew Members","Not listed",null,0],"55-3015.00":["Command and Control Center Specialists","Not listed",null,0],"55-3016.00":["Infantry","Not listed",null,0],"55-3018.00":["Special Forces","Not listed",null,0],"55-3019.00":["Military Enlisted Tactical Operations and Air/Weapons Specialists and Crew Members, All Other","Not listed",null,0]};
const JOB_VARIANTS = {"medical-courier":{"c":"43-5021.00","t":"Medical Courier"},"app-delivery":{"c":"43-5021.00","t":"Food delivery driver (app-based)"},"rideshare-driver":{"c":"53-3054.00","t":"Rideshare driver"},"drone-pilot":{"c":"17-3024.00","t":"Drone pilot (FAA Part 107)"},"video-creator":{"c":"27-4032.00","t":"Video creator / live streamer"},"content-creator":{"c":"27-3043.00","t":"Influencer / content creator"},"underwater-welder":{"c":"49-9092.00","t":"Underwater welder"},"notary-signing-agent":{"c":"43-9199.00","t":"Notary signing agent"}};

/* SkillReceipt v39 Pages _worker.js entry = v38 (unchanged) plus:
   - P0-3 jobseo-v39.js: 301 /job(.html)?c=<SOC>[&v=] -> /roadmaps/<slug> for SOCs with a static page; server-rendered
     title / description / canonical on every other /job?c=<SOC> page.
   - P0-4 sources-v39.js: /api/visit also records referrer host + utm_source/medium/campaign (first view of a session,
     daily totals in D1 uv_day_sources, migration 0004); GET /api/admin/sources?days=7 (Cloudflare Access).
   _routes.json unchanged ("/api/*", "/job", "/job.html"). */

const off39 = (env) => String(env.VISITS_COUNTER_OFF || env.VISITS_KV_OFF || "").toLowerCase() === "true";

const __v39 = {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/job" || path === "/job.html") {
      const r = jobRedirectV39(request, ROADMAP_SLUGS, JOB_VARIANTS);
      if (r) return r;
      return jobHeadV39(request, await __v38.fetch(request, env, ctx), ROADMAP_SLUGS, JOB_SEO, JOB_VARIANTS);
    }
    if (path === "/api/visit" && !off39(env)) return handleVisitV39(request, env, ctx, handleVisitD1);
    if (path === "/api/admin/sources") return sourcesAdmin(request, env);
    return __v38.fetch(request, env, ctx);
  }
};
const __srReferrals = (({ verifyAccess }) => {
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

const REFERRALS_VERSION = "v40";
const JOIN_GOAL = 3;
const PLUS_GOAL = 10;
const REFUND_WINDOW_MS = 7 * 86400000;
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
function addCalendarMonth(ms) {
  const d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 2, 0)).getUTCDate();
  return Date.UTC(y, m + 1, Math.min(day, last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}
function referralsEnabled(env) {
  return String(env.REFERRALS_ENABLED || "").toLowerCase() === "true" && String(env.ACCOUNTS_ENABLED || "").toLowerCase() === "true" && !!env.ACCOUNTS_DB;
}
const dailyCap = (env) => Math.max(1, Math.min(100, parseInt(env.REFERRAL_DAILY_CAP || "", 10) || DEFAULT_DAILY_CAP));

/* ---------- anti-abuse ---------- */
/* One person = one canonical address: lower-case, "+tag" removed, and for Gmail dots removed / googlemail = gmail. */
function canonicalEmail(e) {
  e = normEmail(e); const at = e.lastIndexOf("@"); if (at < 1) return e;
  let local = e.slice(0, at), dom = e.slice(at + 1);
  if (dom === "googlemail.com") dom = "gmail.com";
  local = local.split("+")[0];
  if (dom === "gmail.com") local = local.replace(/\./g, "");
  return local + "@" + dom;
}
const domainOf = (e) => normEmail(e).split("@").pop();
function isDisposable(email, env = {}) {
  const dom = domainOf(email);
  const extra = String(env.REFERRAL_EXTRA_BLOCKED_DOMAINS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return DISPOSABLE.concat(extra).some((d) => dom === d || dom.endsWith("." + d));
}
/* null = may count; otherwise the reason it never counts. */
function emailBlockReason(refereeEmail, referrerEmail, env = {}) {
  if (canonicalEmail(refereeEmail) === canonicalEmail(referrerEmail)) return "self";
  if (isDisposable(refereeEmail, env)) return "disposable_email";
  const a = domainOf(refereeEmail), b = domainOf(referrerEmail);
  if (a === b && !PUBLIC_MAIL.has(a)) return "same_domain";
  return null;
}
const emailHash = async (e) => sha256("ref:" + canonicalEmail(e));
/* Rewards are 18+ only. age_band comes from the birth month/year every account gives at sign-up (accounts-v38). */
const isAdult = (u) => !!u && u.age_band === "18+";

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
async function compFor(env, email, now) {
  try {
    const u = await env.ACCOUNTS_DB.prepare("SELECT email, comp_until, comp_lifetime FROM users WHERE email = ?1").bind(normEmail(email)).first();
    if (!u) return null;
    if (u.comp_lifetime) return { email: u.email, plan: "referral", status: "active", currentPeriodEnd: null, lifetime: true };
    if (u.comp_until && u.comp_until > now) return { email: u.email, plan: "referral", status: "active", currentPeriodEnd: u.comp_until, lifetime: false };
  } catch (e) { console.error("[referrals] comp read", e && e.message); }
  return null;
}

/* ---------- codes ---------- */
async function ensureCode(db, user) {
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
async function captureRefFromSignup(env, rawBody, now = Date.now()) {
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
async function attributeNewUser(env, user, now = Date.now()) {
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
async function clearPending(env, email) {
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
async function referralStripeHook(env, event, now = Date.now()) {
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
async function evaluateReferrer(env, referrerId, now = Date.now()) {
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
async function referralView(env, user, now = Date.now(), origin = "") {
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
async function referralsRoute(request, env, now = Date.now()) {
  if (request.method !== "GET") return json(405, { error: "Method not allowed" });
  const u = await sessionUser(request, env, now);
  if (!u) return json(401, { error: "Please sign in again." });
  try { await evaluateReferrer(env, u.id, now); return json(200, await referralView(env, u, now, new URL(request.url).origin)); }
  catch (e) { console.error("[referrals] view", e && e.message); return json(503, { error: "Referral progress isn't available right now." }); }
}
/* Adds referral progress and any referral comp to the /api/account/me and /verify JSON (body object, mutated). */
async function augmentAccount(env, body, now = Date.now(), origin = "") {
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
async function plusStatusWithComp(request, env, inner, now = Date.now()) {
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
async function referralsAdmin(request, env, now = Date.now()) {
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
return { REFERRALS_VERSION, JOIN_GOAL, PLUS_GOAL, REFUND_WINDOW_MS, addCalendarMonth, referralsEnabled, canonicalEmail, isDisposable, emailBlockReason, isAdult, compFor, ensureCode, captureRefFromSignup, attributeNewUser, clearPending, referralStripeHook, evaluateReferrer, referralView, referralsRoute, augmentAccount, plusStatusWithComp, referralsAdmin };
})(__srAdmin);
const { referralsEnabled, captureRefFromSignup, attributeNewUser, clearPending, augmentAccount, referralsRoute, referralStripeHook, plusStatusWithComp, referralsAdmin } = __srReferrals;
/* SkillReceipt v40 Pages _worker.js entry = v39 (unchanged) plus server-side referral rewards (referrals-v40.js).
   Everything below is skipped (pure v39) unless REFERRALS_ENABLED="true" and accounts are on (ACCOUNTS_ENABLED + ACCOUNTS_DB).
   Wraps, never replaces, the v39 handlers:
     POST /api/account/magic-link  -> v39, then stores {email hash -> ref code} for sign-ups (migration 0005)
     POST /api/account/verify      -> v39, then attributes a NEW account to its referrer; adds referral progress + comp Plus
     GET  /api/account/me          -> v39, then adds referral progress + comp Plus
     GET  /api/account/referrals   -> new: code, link, progress, rewards (signed-in member)
     POST /api/stripe/webhook      -> v39 verifies the signature and updates KV exactly as before; on a 200 the same
                                      verified event is read for referral paid / refund bookkeeping (no Stripe API calls)
     GET  /api/plus/status         -> v39; if inactive, falls back to referral comp for the token's email
     GET|POST /api/admin/referrals -> new owner review (Cloudflare Access)
   _routes.json unchanged ("/api/*" already routed). */

async function withJson(res, fn) {
  let body; try { body = await res.clone().json(); } catch { return res; }
  try { body = await fn(body); } catch (e) { console.error("[referrals] wrap", e && e.message); return res; }
  const h = new Headers(res.headers); h.delete("Content-Length");
  return new Response(JSON.stringify(body), { status: res.status, headers: h });
}

const __srV40 = {
  async fetch(request, env, ctx) {
    if (!referralsEnabled(env)) return __v39.fetch(request, env, ctx);
    const url = new URL(request.url), path = url.pathname, m = request.method, now = Date.now();
    if (path === "/api/account/magic-link" && m === "POST") {
      const raw = await request.clone().text().catch(() => "");
      const res = await __v39.fetch(request, env, ctx);
      if (res.status === 200) { try { await captureRefFromSignup(env, raw, now); } catch (e) { console.error("[referrals] capture", e && e.message); } }
      return res;
    }
    if (path === "/api/account/verify" && m === "POST") {
      const res = await __v39.fetch(request, env, ctx);
      if (res.status !== 200) return res;
      return withJson(res, async (b) => {
        if (b.user) {
          try { if (b.created) { const r = await attributeNewUser(env, b.user, now); if (r) b.referral = r; } else await clearPending(env, b.user.email); }
          catch (e) { console.error("[referrals] attribute", e && e.message); }
        }
        return augmentAccount(env, b, now, url.origin);
      });
    }
    if (path === "/api/account/me" && m === "GET") {
      const res = await __v39.fetch(request, env, ctx);
      return res.status === 200 ? withJson(res, (b) => augmentAccount(env, b, now, url.origin)) : res;
    }
    if (path === "/api/account/referrals") return referralsRoute(request, env, now);
    if (path === "/api/stripe/webhook" && m === "POST") {
      const raw = await request.clone().text().catch(() => "");
      const res = await __v39.fetch(request, env, ctx);
      if (res.status === 200) { /* only after v39 accepted the Stripe signature */
        try { await referralStripeHook(env, JSON.parse(raw), now); } catch (e) { console.error("[referrals] webhook", e && e.message); }
      }
      return res;
    }
    if (path === "/api/plus/status" && m === "GET") {
      const res = await __v39.fetch(request, env, ctx);
      try { return await plusStatusWithComp(request, env, res, now); } catch (e) { console.error("[referrals] status", e && e.message); return res; }
    }
    if (path === "/api/admin/referrals") return referralsAdmin(request, env, now);
    return __v39.fetch(request, env, ctx);
  }
};
const __srAdmin52 = (({ verifyAccess, maskEmail, parseStart, resolveRange, testEmailMatch }) => {
/* SkillReceipt v52 admin drill-downs (read-only). Every route sits behind the same Cloudflare Access check as the rest of
   /api/admin. Emails are always masked (never returned in full); no secrets are read or returned.
     GET /api/admin/v2/overview                 headline numbers for the Members and email panels
     GET /api/admin/v2/signups|alerts|emails|referrals   paged lists (25 per page)
     GET /api/admin/v2/email-status?id=<id>     optional: asks Resend for one message's last event (needs RESEND_API_KEY)
   Query: from=YYYY-MM-DD (Eastern Time) | range=all, to=YYYY-MM-DD, test=include (default hides test/internal accounts),
          page=1.., f=<filter>. D1 binding ACCOUNTS_DB. Tables that are not created yet answer status "not_enabled". */
const V52 = "v52";
const MEMO = new Map();
const DAY = 86400000, PAGE = 25, FETCH_CAP = 1000;
const HARD_DAILY = 90, HARD_MONTHLY = 2700, RESEND_DAILY = 100, RESEND_MONTHLY = 3000; /* same ceilings as the alerts sender */
const HDR = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const out = (status, body) => new Response(JSON.stringify(body), { status, headers: HDR });
const etDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const num = (v) => Number(v) || 0;
const pj = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch { return d; } };
const activeEnt = (e, now) => {
  if (!e || ["expired", "unpaid", "incomplete_expired"].includes(e.status)) return false;
  return ["active", "trialing", "canceled"].includes(e.status) ? (!e.currentPeriodEnd || e.currentPeriodEnd > now) : false;
};
async function q(db, sql, ...args) {
  try { return { ok: true, rows: (await db.prepare(sql).bind(...args).all()).results || [] }; }
  catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 120) }; }
}
function windowOf(range, url, now) {
  const toQ = url.searchParams.get("to");
  let toMs = now;
  if (toQ) { const t = parseStart(`${toQ}T23:59`); if (t != null) toMs = Math.min(now, t + 59999); }
  const fromMs = range.mode === "all" ? 0 : Math.min(range.startMs, toMs);
  return { fromMs, toMs, excludeTest: range.excludeTest !== false, all: range.mode === "all" };
}
const dayKeys = (w, now) => { const keys = []; let t = Math.max(w.fromMs, w.toMs - 120 * DAY); for (let i = 0; i < 400; i++) { const d = etDay(t); if (!keys.length || keys[keys.length - 1] !== d) keys.push(d); if (d === etDay(w.toMs)) break; t += DAY / 2; } return keys; };

/* ---- sign-ups: a row in users exists only after the emailed one-time link was opened (accounts-v38) ---- */
async function loadUsers(db, w, now) {
  let r = await q(db, `SELECT u.id, u.email, u.created_at, u.last_login_at, u.age_band, u.email_opt_in, u.profile, u.comp_until, u.comp_lifetime,
      a.status AS alert_status, rf.code AS ref_code
    FROM users u LEFT JOIN alert_subscriptions a ON a.user_id = u.id LEFT JOIN referrals rf ON rf.referee_id = u.id
    WHERE u.created_at >= ?1 AND u.created_at <= ?2 ORDER BY u.created_at DESC LIMIT ?3`, w.fromMs, w.toMs, FETCH_CAP + 1);
  if (!r.ok) r = await q(db, `SELECT u.id, u.email, u.created_at, u.last_login_at, u.age_band, u.email_opt_in, u.profile, a.status AS alert_status
    FROM users u LEFT JOIN alert_subscriptions a ON a.user_id = u.id WHERE u.created_at >= ?1 AND u.created_at <= ?2 ORDER BY u.created_at DESC LIMIT ?3`, w.fromMs, w.toMs, FETCH_CAP + 1);
  return r;
}
function userView(u, ent, now) {
  const prof = pj(u.profile, {});
  const plus = ent ? (activeEnt(ent, now) ? ent.plan || "plus" : "expired") : null;
  const comp = u.comp_lifetime ? "free for life (referral)" : (u.comp_until && u.comp_until > now ? "free until " + etDay(u.comp_until) + " (referral)" : null);
  return { id: String(u.id).slice(0, 8), email: maskEmail(u.email), createdAt: u.created_at, lastLoginAt: u.last_login_at || null, ageBand: u.age_band || null,
    emailOptIn: !!u.email_opt_in, interest: String(prof.jobTitle || prof.job && (prof.job.t || prof.job.title) || prof.field || prof.path || "").slice(0, 60) || null,
    alerts: u.alert_status || null, referredBy: u.ref_code || null, plus, comp };
}
async function signups(env, w, now, url) {
  const db = env.ACCOUNTS_DB;
  const r = await loadUsers(db, w, now);
  if (!r.ok) return { status: "error", error: r.error };
  const all = r.rows.slice(0, FETCH_CAP);
  const real = all.filter((u) => !(w.excludeTest && testEmailMatch(env, u.email)));
  const hidden = all.length - real.length;
  const byDay = {}; for (const u of real) { const d = etDay(u.created_at); byDay[d] = (byDay[d] || 0) + 1; }
  const keys = dayKeys(w, now);
  return { status: "ok", total: real.length, testHidden: hidden, truncated: r.rows.length > FETCH_CAP, today: byDay[etDay(now)] || 0,
    withAlerts: real.filter((u) => u.alert_status === "confirmed").length, referred: real.filter((u) => u.ref_code).length,
    byDay: keys.map((d) => ({ date: d, n: byDay[d] || 0 })), _rows: real };
}
/* ---- alert subscribers ---- */
function alertState(a, supp) {
  if (supp) return ["blocked", "Blocked: email address is on the do-not-email list"];
  if (a.status === "confirmed") return ["active", "Active: confirmed, will get " + (a.freq === "daily" ? "daily" : "weekly") + " digests"];
  if (a.status === "pending") return ["pending", "Waiting: has not clicked the confirmation link"];
  if (a.unsub_at) return ["unsubscribed", "Unsubscribed"];
  return ["off", "Off: never turned on"];
}
async function alertRows(db) {
  let r = await q(db, `SELECT a.user_id, u.email, a.status, a.freq, a.roles, a.locations, a.interns, a.requested_at, a.confirmed_at, a.unsub_at, a.last_sent_at, a.last_checked_at, a.updated_at, s.reason AS supp
    FROM alert_subscriptions a JOIN users u ON u.id = a.user_id LEFT JOIN email_suppressions s ON s.email = u.email ORDER BY COALESCE(a.confirmed_at, a.requested_at, a.updated_at) DESC LIMIT ?1`, FETCH_CAP + 1);
  if (!r.ok) r = await q(db, `SELECT a.user_id, u.email, a.status, a.freq, a.roles, a.locations, a.interns, a.requested_at, a.confirmed_at, a.unsub_at, a.last_sent_at, a.updated_at, NULL AS last_checked_at, NULL AS supp
    FROM alert_subscriptions a JOIN users u ON u.id = a.user_id ORDER BY a.updated_at DESC LIMIT ?1`, FETCH_CAP + 1);
  return r;
}
async function alerts(env, w, now) {
  const r = await alertRows(env.ACCOUNTS_DB);
  if (!r.ok) return { status: "error", error: r.error };
  const rows = r.rows.slice(0, FETCH_CAP).filter((a) => !(w.excludeTest && testEmailMatch(env, a.email)));
  const hidden = Math.min(r.rows.length, FETCH_CAP) - rows.length;
  const c = { active: 0, pending: 0, blocked: 0, off: 0, unsubscribed: 0, daily: 0, weekly: 0 };
  let lastChecked = 0, lastSent = 0;
  for (const a of rows) {
    const [st] = alertState(a, a.supp); c[st]++;
    if (st === "active") { c[a.freq === "daily" ? "daily" : "weekly"]++; lastChecked = Math.max(lastChecked, num(a.last_checked_at)); }
    lastSent = Math.max(lastSent, num(a.last_sent_at));
  }
  return { status: "ok", counts: c, total: rows.length, testHidden: hidden, lastCheckedAt: lastChecked || null, lastSentAt: lastSent || null, _rows: rows };
}
/* ---- email log (what the site and the alerts sender recorded; "sent" = Resend accepted it, not "delivered") ---- */
async function emailRows(db, w) {
  return q(db, `SELECT e.id, e.user_id, e.kind, e.ref, e.day, e.status, e.provider_id, e.created_at, u.email
    FROM email_log e LEFT JOIN users u ON u.id = e.user_id WHERE e.created_at >= ?1 AND e.created_at <= ?2 ORDER BY e.created_at DESC LIMIT ?3`, w.fromMs, w.toMs, FETCH_CAP + 1);
}
async function emailBudget(db, now) {
  const day = utcDay(now), month = day.slice(0, 7) + "-01";
  const r = await q(db, `SELECT COALESCE(SUM(CASE WHEN day = ?1 THEN 1 ELSE 0 END), 0) AS today, COUNT(*) AS month,
      COALESCE(SUM(CASE WHEN day = ?1 AND kind = 'sender_error' THEN 1 ELSE 0 END), 0) AS x FROM email_log WHERE day >= ?2 AND day <= ?1 AND status = 'sent'`, day, month);
  const e = await q(db, "SELECT COUNT(*) AS n FROM email_log WHERE day = ?1 AND status = 'error'", day);
  if (!r.ok) return { status: "error", error: r.error };
  const row = r.rows[0] || {};
  return { status: "ok", utcDay: day, sentToday: num(row.today), errorsToday: e.ok ? num((e.rows[0] || {}).n) : null, sentThisMonth: num(row.month),
    dailyCeiling: HARD_DAILY, monthlyCeiling: HARD_MONTHLY, resendDaily: RESEND_DAILY, resendMonthly: RESEND_MONTHLY,
    resetsAt: Date.parse(day + "T00:00:00Z") + DAY };
}
async function emails(env, w, now) {
  const db = env.ACCOUNTS_DB;
  const [b, r] = await Promise.all([emailBudget(db, now), emailRows(db, w)]);
  if (!r.ok) return { status: "error", error: r.error, budget: b };
  const all = r.rows.slice(0, FETCH_CAP);
  const rows = all.filter((e) => !(w.excludeTest && e.email && testEmailMatch(env, e.email)));
  const byKind = {}; let sent = 0, errors = 0;
  for (const e of rows) { const k = e.kind; byKind[k] = byKind[k] || { sent: 0, error: 0 }; if (e.status === "sent") { byKind[k].sent++; sent++; } else { byKind[k].error++; errors++; } }
  return { status: "ok", budget: b, sent, errors, testHidden: all.length - rows.length, truncated: r.rows.length > FETCH_CAP,
    byKind: Object.entries(byKind).map(([kind, v]) => ({ kind, ...v })).sort((a, z) => (z.sent + z.error) - (a.sent + a.error)), _rows: rows };
}
/* ---- referrals (tables exist only after migration 0005) ---- */
async function referrals(env, w) {
  const db = env.ACCOUNTS_DB;
  const t = await q(db, `SELECT (SELECT COUNT(*) FROM referrals WHERE status='verified') AS verified, (SELECT COUNT(*) FROM referrals WHERE status='blocked') AS blocked,
    (SELECT COUNT(*) FROM referrals WHERE paid_counted_at IS NOT NULL AND paid_disqualified IS NULL) AS paid_counted,
    (SELECT COUNT(*) FROM referral_rewards WHERE status='pending_review') AS pending_review,
    (SELECT COUNT(*) FROM referral_rewards WHERE tier='month' AND status='granted') AS months, (SELECT COUNT(*) FROM referral_rewards WHERE tier='lifetime' AND status='granted') AS lifetimes`);
  if (!t.ok) return { status: "not_enabled", note: "Referral tables are not in the database yet (migration 0005 not applied) or referrals are off." };
  const rows = await q(db, `SELECT r.id, r.referrer_id, u.email AS referrer_email, r.code, r.status, r.block_reason, r.verified_at, r.paid_at, r.paid_plan, r.refunded_at, r.paid_counted_at, r.paid_disqualified, r.review_flag
    FROM referrals r LEFT JOIN users u ON u.id = r.referrer_id WHERE r.verified_at >= ?1 AND r.verified_at <= ?2 ORDER BY r.verified_at DESC LIMIT ?3`, w.fromMs, w.toMs, FETCH_CAP + 1);
  const list = (rows.rows || []).slice(0, FETCH_CAP).filter((x) => !(w.excludeTest && x.referrer_email && testEmailMatch(env, x.referrer_email)));
  const per = {};
  for (const x of list) { const k = x.referrer_id; per[k] = per[k] || { email: maskEmail(x.referrer_email), code: x.code, verified: 0, blocked: 0, paid: 0 };
    if (x.status === "verified") per[k].verified++; else per[k].blocked++; if (x.paid_counted_at && !x.paid_disqualified) per[k].paid++; }
  const ranked = Object.values(per).sort((a, z) => z.verified - a.verified).slice(0, 25);
  const tt = t.rows[0] || {};
  return { status: "ok", allTime: { verified: num(tt.verified), blocked: num(tt.blocked), paidCounted: num(tt.paid_counted), pendingReview: num(tt.pending_review), monthRewards: num(tt.months), lifetimeRewards: num(tt.lifetimes) },
    inRange: { verified: list.filter((x) => x.status === "verified").length, blocked: list.filter((x) => x.status !== "verified").length }, referrers: ranked, _rows: list };
}
const page = (rows, url) => { const p = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1); return { p, slice: rows.slice((p - 1) * PAGE, p * PAGE), pages: Math.max(1, Math.ceil(rows.length / PAGE)), total: rows.length }; };
const withMeta = (env, w, now, body) => ({ ok: true, version: V52, sample: env.ADMIN_SAMPLE_LABEL === "1" || env.ADMIN_SAMPLE_LABEL === "true", asOf: new Date(now).toISOString(),
  window: { fromMs: w.fromMs, toMs: w.toMs, all: w.all, excludeTest: w.excludeTest, tz: "America/New_York" }, ...body });
const strip = (o) => { const c = { ...o }; delete c._rows; return c; };

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const m = /^\/api\/admin\/v2\/(overview|signups|alerts|emails|referrals|email-status)\/?$/.exec(url.pathname);
  if (!m) return null;
  if (request.method !== "GET") return out(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return out(auth.status, { error: auth.error });
  const db = env.ACCOUNTS_DB;
  const now = Date.now();
  const range = await resolveRange(env, url, now);
  const w = windowOf(range, url, now);
  if (!db) return out(200, withMeta(env, w, now, { status: "needs_setup", missing: ["ACCOUNTS_DB (D1 binding skillreceipt-accounts)"] }));
  const kind = m[1];
  try {
    if (kind === "overview") {
      /* cached 60 s in this isolate so a tab on 30-second auto-refresh does not re-read the member tables every time */
      const ck = `${w.fromMs}|${Math.floor(w.toMs / 60000)}|${w.excludeTest ? 1 : 0}|${w.all ? 1 : 0}`;
      const hit = MEMO.get(ck);
      if (hit && now - hit.at < 60000) return out(200, hit.body);
      const [su, al, em, rf] = await Promise.all([signups(env, w, now, url), alerts(env, w, now), emails(env, w, now), referrals(env, w)]);
      const recent = (su._rows || []).slice(0, 5).map((u) => userView(u, null, now));
      const body = withMeta(env, w, now, { signups: { ...strip(su), recent }, alerts: strip(al), emails: strip(em), referrals: strip(rf) });
      if (MEMO.size > 20) MEMO.clear();
      MEMO.set(ck, { at: now, body });
      return out(200, body);
    }
    if (kind === "signups") {
      const su = await signups(env, w, now, url);
      if (su.status !== "ok") return out(200, withMeta(env, w, now, su));
      const f = url.searchParams.get("f") || "";
      let rows = su._rows;
      if (f === "referred") rows = rows.filter((u) => u.ref_code); else if (f === "alerts") rows = rows.filter((u) => u.alert_status === "confirmed"); else if (f === "optin") rows = rows.filter((u) => u.email_opt_in);
      const pg = page(rows, url);
      const views = [];
      for (const u of pg.slice) { /* one KV read per row on this page only (25 max) */
        let ent = null;
        if (env.ENTITLEMENTS_KV) { try { const raw = await env.ENTITLEMENTS_KV.get("ent:" + String(u.email || "").trim().toLowerCase()); ent = raw ? JSON.parse(raw) : null; } catch { ent = null; } }
        views.push(userView(u, ent, now));
      }
      return out(200, withMeta(env, w, now, { status: "ok", page: pg.p, pages: pg.pages, total: pg.total, testHidden: su.testHidden, truncated: su.truncated, rows: views,
        sourceNote: "Where they came from is only known for member referrals. The website does not store a sign-up's ad, search or social source." }));
    }
    if (kind === "alerts") {
      const al = await alerts(env, w, now);
      if (al.status !== "ok") return out(200, withMeta(env, w, now, al));
      const f = url.searchParams.get("f") || "";
      let rows = al._rows.map((a) => { const [state, label] = alertState(a, a.supp);
        return { id: String(a.user_id).slice(0, 8), email: maskEmail(a.email), state, label, freq: a.freq, roles: pj(a.roles, []).length, locations: pj(a.locations, []).length, interns: !!a.interns,
          requestedAt: a.requested_at || null, confirmedAt: a.confirmed_at || null, lastCheckedAt: a.last_checked_at || null, lastSentAt: a.last_sent_at || null, blockedReason: a.supp || null }; });
      if (f) rows = rows.filter((r) => r.state === f);
      const pg = page(rows, url);
      return out(200, withMeta(env, w, now, { status: "ok", page: pg.p, pages: pg.pages, total: pg.total, counts: al.counts, lastCheckedAt: al.lastCheckedAt, rows: pg.slice }));
    }
    if (kind === "emails") {
      const em = await emails(env, w, now);
      if (em.status !== "ok") return out(200, withMeta(env, w, now, em));
      const kf = url.searchParams.get("kind") || "", sf = url.searchParams.get("f") || "";
      let rows = em._rows; if (kf) rows = rows.filter((e) => e.kind === kf); if (sf) rows = rows.filter((e) => e.status === sf);
      const pg = page(rows, url);
      const view = pg.slice.map((e) => ({ id: e.id, kind: e.kind, status: e.status, createdAt: e.created_at, utcDay: e.day, to: e.email ? maskEmail(e.email) : null, providerId: e.provider_id || null,
        ref: e.ref ? String(e.ref).replace(/[0-9a-f]{32}/g, (s) => s.slice(0, 6) + "…") : null }));
      return out(200, withMeta(env, w, now, { status: "ok", page: pg.p, pages: pg.pages, total: pg.total, budget: em.budget, byKind: em.byKind, rows: view,
        note: "\"sent\" means Resend accepted the message. Use Check delivery on a row to ask Resend whether it was delivered or bounced." }));
    }
    if (kind === "referrals") {
      const rf = await referrals(env, w);
      if (rf.status !== "ok") return out(200, withMeta(env, w, now, rf));
      const pg = page(rf._rows, url);
      const view = pg.slice.map((x) => ({ id: x.id, referrer: maskEmail(x.referrer_email), code: x.code, status: x.status, blockReason: x.block_reason || null, verifiedAt: x.verified_at, paidAt: x.paid_at || null,
        paidPlan: x.paid_plan || null, counted: !!(x.paid_counted_at && !x.paid_disqualified), disqualified: x.paid_disqualified || null, flag: x.review_flag || null }));
      return out(200, withMeta(env, w, now, { status: "ok", page: pg.p, pages: pg.pages, total: pg.total, allTime: rf.allTime, inRange: rf.inRange, referrers: rf.referrers, rows: view }));
    }
    if (kind === "email-status") {
      const id = String(url.searchParams.get("id") || "");
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return out(400, { error: "Bad message id" });
      const known = await q(db, "SELECT 1 AS x FROM email_log WHERE provider_id = ?1 LIMIT 1", id);
      if (!known.ok || !known.rows.length) return out(404, { error: "That message is not in the email log" });
      if (!env.RESEND_API_KEY) return out(200, withMeta(env, w, now, { status: "needs_setup", missing: ["RESEND_API_KEY on the Pages project (optional; read-only lookups)"] }));
      let res;
      try { res = await fetch("https://api.resend.com/emails/" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "User-Agent": "skillreceipt-admin/52" } }); }
      catch { return out(200, withMeta(env, w, now, { status: "error", error: "Could not reach Resend" })); }
      if (res.status === 401 || res.status === 403) return out(200, withMeta(env, w, now, { status: "needs_permission", error: "Resend refused the lookup. A sending-only key cannot read message status." }));
      if (!res.ok) return out(200, withMeta(env, w, now, { status: "error", error: "Resend answered " + res.status }));
      const j = await res.json().catch(() => ({}));
      return out(200, withMeta(env, w, now, { status: "ok", lastEvent: String(j.last_event || "unknown").slice(0, 30), createdAt: j.created_at ? String(j.created_at).slice(0, 40) : null }));
    }
  } catch (e) {
    return out(500, { error: "Admin lookup failed", detail: String(e && e.message || e).slice(0, 120) });
  }
  return out(404, { error: "Not found" });
}
return { V52, route, alertState, testEmailMatch };
})(__srAdmin);

const __srJourney53 = (({ isLikelyBot, verifyAccess, resolveRange, parseStart, testEmailMatch }, { etDate }, { countersDb }) => {
/* SkillReceipt v53 visitor journeys.
   POST /api/journey                    public beacon from js/sr-track.js (one message per page view, text/plain JSON). Always answers 204.
   GET  /api/admin/v2/journey/<kind>    admin reads, behind the same Cloudflare Access check as every /api/admin route:
        overview | pages[?path=] | flows[?steps=2|3|4] | entryexit | funnels | friction[?kind=rage|err|dead|nf]
   Storage (migration 0006): daily aggregates in jv_page_day / jv_flow_day / jv_event_day / jv_funnel_day, plus jv_session rows ONLY when the browser said
   Analytics is on (c:"a") - deleted after 30 days. No IP, user agent, email, query string or visitor id is stored.
   Write budget (D1 Free allows 100,000 rows written per day, shared with sign-ins and the visit counters): about 2 to 6 rows per page view.
   Journey writes stop at 4,000 journey page views or 25,000 estimated rows per Eastern day, and also stop when the existing visit counter has passed
   12,000 counted page views that day, so the old counters (ceiling 20,000) keep their room. Reads: 2 per beacon. */
const V53 = "v53";
const DAY = 86400000;
const JV_VIEW_CEILING = 4000, JV_ROW_CEILING = 25000, SHARED_PV_GUARD = 12000;
const RATE_PER_MIN = 45, MAX_BODY = 4096, MAX_EV = 10, MAX_T = 1800;
const RETAIN_AGG_DAYS = 90, RETAIN_SESSION_DAYS = 30, READ_CAP = 90;
const STEPS = ["a1", "a2", "a3", "a4", "b1", "b2", "b3", "b4"];
const CTA = /^(signup|signin|alerts_subscribe|plus_checkout|roadmap_search|affiliate:[a-z0-9_-]{2,24})$/;
const HDR = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const out = (status, body) => new Response(JSON.stringify(body), { status, headers: HDR });
const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
const num = (v) => Number(v) || 0;
const etDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const MEMO = new Map();
const RATE = new Map();

/* ---------- cleaning (never trust the browser) ---------- */
function cleanPath(p) {
  if (typeof p !== "string" || p[0] !== "/") return null;
  let s = p.split("?")[0].split("#")[0].toLowerCase().slice(0, 200).replace(/\/index\.html$/, "/").replace(/\.html$/, "");
  const parts = s.split("/").filter(Boolean).slice(0, 6).map((seg) => (/@/.test(seg) || /^[0-9a-f]{12,}$/.test(seg) || (/^[a-z0-9_-]{24,}$/.test(seg) && /\d/.test(seg) && (seg.match(/[-_]/g) || []).length <= 2)) ? ":id" : seg.replace(/[^a-z0-9_.-]+/g, "-").slice(0, 40));
  s = ("/" + parts.join("/")).slice(0, 120);
  if (/^\/(admin|api)(\/|$)/.test(s)) return null;
  return s;
}
function group(p) {
  if (p === "/job" || p.startsWith("/job/")) return p === "/job" ? "/job" : "/job/*";
  for (const g of ["/articles/", "/certifications/", "/builder/"]) if (p.startsWith(g)) return g + "*";
  return p;
}
function cleanText(s, n) {
  return String(s == null ? "" : s).replace(/https?:\/\/[^\s)'"]+/gi, (u) => u.split("?")[0].split("#")[0])
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]").replace(/[0-9a-f]{20,}/gi, "[id]").replace(/[A-Za-z0-9_-]{28,}/g, "[id]").replace(/\d{6,}/g, "#")
    .replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
}
function cleanSel(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9#._-]+/g, "").slice(0, 70); }
function ipKey(request) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "";
  let h = 2166136261; for (let i = 0; i < ip.length; i++) { h ^= ip.charCodeAt(i); h = Math.imul(h, 16777619); }
  return String(h >>> 0); /* in memory only, never stored or logged */
}
function limited(request, now) {
  const k = ipKey(request);
  let r = RATE.get(k);
  if (!r || now - r.at > 60000) { if (RATE.size > 5000) RATE.clear(); r = { at: now, n: 0 }; RATE.set(k, r); }
  return ++r.n > RATE_PER_MIN;
}
function parseBody(text, now) {
  let b; try { b = JSON.parse(text); } catch { return null; }
  if (!b || typeof b !== "object" || b.v !== 1) return null;
  const cur = cleanPath(b.p); if (!cur) return null;
  const first = b.h === 1;
  const tr = (Array.isArray(b.tr) ? b.tr : []).slice(-3).map(cleanPath).filter(Boolean);
  const t = Math.max(0, Math.min(MAX_T, Math.round(num(b.t))));
  const sc = b.sc == null ? null : Math.max(0, Math.min(100, Math.round(num(b.sc) / 10) * 10));
  const ev = [];
  for (const e of (Array.isArray(b.ev) ? b.ev : []).slice(0, MAX_EV)) {
    if (!Array.isArray(e) || typeof e[1] !== "string") continue;
    if (e[0] === "c" && CTA.test(e[1])) ev.push({ kind: "cta", detail: e[1] });
    else if (e[0] === "e") { const d = cleanText(e[1], 90); if (d) ev.push({ kind: "err", detail: d }); }
    else if (e[0] === "r") { const d = cleanSel(e[1]); if (d) ev.push({ kind: "rage", detail: d }); }
    else if (e[0] === "d") { const d = cleanSel(e[1]); if (d) ev.push({ kind: "dead", detail: d }); }
    else if (e[0] === "n") { const d = cleanPath(e[1]); if (d) ev.push({ kind: "nf", detail: d }); }
  }
  const fs = [];
  for (const f of (Array.isArray(b.fs) ? b.fs : []).slice(0, 8)) if (Array.isArray(f) && STEPS.includes(f[0]) && !fs.some((x) => x[0] === f[0])) fs.push([f[0], f[1] ? 1 : 0]);
  const consent = b.c === "a" && typeof b.sid === "string" && /^[a-z0-9]{10,24}$/.test(b.sid);
  return { cur, first, tr, t, sc, ev, fs, entry: first && b.e === 1, sid: consent ? b.sid : null, now };
}

/* ---------- write ---------- */
async function collect(request, env, ctx) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const now = Date.now();
  try {
    if (env.JOURNEY_OFF === "1") return noContent();
    if (isLikelyBot(request.headers.get("User-Agent") || "")) return noContent();
    if (/(?:^|;\s*)sr_internal=1(?:;|$)/.test(request.headers.get("Cookie") || "")) return noContent();
    const sfs = request.headers.get("Sec-Fetch-Site"); if (sfs && sfs !== "same-origin" && sfs !== "same-site" && sfs !== "none") return noContent();
    const origin = request.headers.get("Origin");
    if (origin) { try { if (new URL(origin).host !== new URL(request.url).host) return noContent(); } catch { return noContent(); } }
    const len = Number(request.headers.get("Content-Length") || 0); if (len > MAX_BODY) return noContent();
    if (limited(request, now)) return noContent();
    const text = (await request.text()).slice(0, MAX_BODY + 1); if (text.length > MAX_BODY) return noContent();
    const b = parseBody(text, now); if (!b) return noContent();
    const db = countersDb(env); if (!db) return noContent();
    const task = record(db, b).catch((e) => console.error("jv_error", e && e.message));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
  } catch (e) { console.error("jv_error", e && e.message); }
  return noContent();
}
async function record(db, b, opts = {}) {
  const day = etDay(b.now);
  const [jr, ur] = await db.batch([
    db.prepare("SELECT views, wr FROM jv_page_day WHERE day = ?1 AND path = ''").bind(day),
    db.prepare("SELECT pv FROM uv_day_paths WHERE day = ?1 AND path = ''").bind(day)
  ]);
  const tot = (jr.results || [])[0] || {};
  if (num(tot.views) >= JV_VIEW_CEILING || num(tot.wr) >= JV_ROW_CEILING) return { ok: false, capped: true };
  if (num(((ur.results || [])[0] || {}).pv) >= SHARED_PV_GUARD) return { ok: false, shared: true };
  const s = [];
  const cur = b.cur, prev = b.tr.length ? b.tr[b.tr.length - 1] : "";
  if (b.first) {
    s.push(db.prepare(`INSERT INTO jv_page_day (day, path, views, entries, tsum, tn, ssum, sn) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT(day, path) DO UPDATE SET views = views + 1, entries = entries + excluded.entries, tsum = tsum + excluded.tsum, tn = tn + excluded.tn, ssum = ssum + excluded.ssum, sn = sn + excluded.sn`)
      .bind(day, cur, b.entry ? 1 : 0, b.t, b.t >= 1 ? 1 : 0, b.sc == null ? 0 : b.sc, b.sc == null ? 0 : 1));
    if (prev) s.push(db.prepare(`INSERT INTO jv_page_day (day, path, outs) VALUES (?1, ?2, 1) ON CONFLICT(day, path) DO UPDATE SET outs = outs + 1`).bind(day, prev));
    const seq = [...b.tr, cur].map(group);
    const reload = prev && prev === cur;
    if (!reload) for (const n of [2, 3, 4]) {
      if (seq.length >= n) s.push(db.prepare(`INSERT INTO jv_flow_day (day, steps, flow, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(day, steps, flow) DO UPDATE SET n = n + 1`).bind(day, n, seq.slice(-n).join(">")));
    }
  } else if (b.t > 0) {
    s.push(db.prepare(`INSERT INTO jv_page_day (day, path, tsum) VALUES (?1, ?2, ?3) ON CONFLICT(day, path) DO UPDATE SET tsum = tsum + excluded.tsum`).bind(day, cur, b.t));
  }
  let errs = 0, rage = 0, dead = 0;
  for (const e of b.ev) {
    const where = e.kind === "nf" ? (prev ? group(prev) : "(direct)") : cur;
    if (e.kind === "err") errs++; else if (e.kind === "rage") rage++; else if (e.kind === "dead") dead++;
    s.push(db.prepare(`INSERT INTO jv_event_day (day, kind, path, detail, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT(day, kind, path, detail) DO UPDATE SET n = n + 1`).bind(day, e.kind, where, e.detail));
  }
  let mask = 0;
  for (const [step, strict] of b.fs) {
    mask |= 1 << STEPS.indexOf(step);
    s.push(db.prepare(`INSERT INTO jv_funnel_day (day, step, n_any, n_strict) VALUES (?1, ?2, 1, ?3) ON CONFLICT(day, step) DO UPDATE SET n_any = n_any + 1, n_strict = n_strict + excluded.n_strict`).bind(day, step, strict));
  }
  if (b.sid) {
    s.push(db.prepare(`INSERT INTO jv_session (sid, day, started, last, pv, entry, exit, trail, steps, evn, errs, rage, dead, dur) VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
      ON CONFLICT(sid) DO UPDATE SET last = ?3, pv = pv + ?4, exit = CASE WHEN ?4 > 0 THEN ?6 ELSE exit END, trail = CASE WHEN ?4 > 0 THEN substr(trail || '>' || ?7, -500) ELSE trail END,
        steps = steps | ?8, evn = evn + ?9, errs = errs + ?10, rage = rage + ?11, dead = dead + ?12, dur = dur + ?13 WHERE jv_session.pv < 200`)
      .bind(b.sid, day, b.now, b.first ? 1 : 0, b.first && b.entry ? cur : "", cur, b.first ? cur : "", mask, b.ev.length, errs, rage, dead, b.t));
  }
  if (!s.length) return { ok: true, empty: true };
  if (b.first) s.push(db.prepare(`INSERT INTO jv_page_day (day, path, views, wr) VALUES (?1, '', 1, ?2) ON CONFLICT(day, path) DO UPDATE SET views = views + 1, wr = wr + excluded.wr`).bind(day, s.length + 1));
  else s.push(db.prepare(`INSERT INTO jv_page_day (day, path, wr) VALUES (?1, '', ?2) ON CONFLICT(day, path) DO UPDATE SET wr = wr + excluded.wr`).bind(day, s.length + 1));
  if ((opts.random || Math.random)() < 0.002) {
    const cutA = etDay(b.now - RETAIN_AGG_DAYS * DAY), cutS = etDay(b.now - RETAIN_SESSION_DAYS * DAY);
    s.push(db.prepare("DELETE FROM jv_page_day WHERE day < ?1").bind(cutA), db.prepare("DELETE FROM jv_flow_day WHERE day < ?1").bind(cutA),
      db.prepare("DELETE FROM jv_event_day WHERE day < ?1").bind(cutA), db.prepare("DELETE FROM jv_funnel_day WHERE day < ?1").bind(cutA),
      db.prepare("DELETE FROM jv_session WHERE day < ?1").bind(cutS));
  }
  await db.batch(s);
  return { ok: true, rows: s.length };
}

/* ---------- admin reads ---------- */
async function q(db, sql, ...args) {
  try { return { ok: true, rows: (await db.prepare(sql).bind(...args).all()).results || [] }; }
  catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 120) }; }
}
const FUNNELS = {
  a: { title: "Job alerts journey", steps: [["a1", "Landed on the site"], ["a2", "Looked at a roadmap"], ["a3", "Started sign-up"], ["a4", "Turned on job alerts"]] },
  b: { title: "Plus checkout journey", steps: [["b1", "Landed on the site"], ["b2", "Looked at pricing"], ["b3", "Started Plus checkout"], ["b4", "Reached the thank-you page"]] }
};
function windowFor(range, url, now) {
  const toQ = url.searchParams.get("to");
  let toMs = now;
  if (toQ) { const t = parseStart(`${toQ}T23:59`); if (t != null) toMs = Math.min(now, t + 59999); }
  let fromMs = range.mode === "all" ? 0 : Math.min(range.startMs, toMs);
  const clipped = fromMs < now - READ_CAP * DAY;
  if (clipped) fromMs = now - READ_CAP * DAY;
  return { fromMs, toMs, fromDay: etDay(fromMs), toDay: etDay(toMs), clipped, all: range.mode === "all" };
}
const pageRow = (r) => { const v = num(r.v), o = num(r.o), ex = Math.max(0, v - o);
  return { path: r.path, views: v, entries: num(r.e), exits: ex, exitRate: v ? ex / v : null, avgTime: num(r.tn) ? Math.round(num(r.ts) / num(r.tn)) : null, avgScroll: num(r.sn) ? Math.round(num(r.ss) / num(r.sn)) : null }; };
async function topPages(db, w, limit) {
  return q(db, `SELECT path, SUM(views) v, SUM(entries) e, SUM(outs) o, SUM(tsum) ts, SUM(tn) tn, SUM(ssum) ss, SUM(sn) sn FROM jv_page_day WHERE day >= ?1 AND day <= ?2 AND path <> ''
    GROUP BY path ORDER BY v DESC, path LIMIT ?3`, w.fromDay, w.toDay, limit);
}
async function topFlows(db, w, steps, limit) {
  const r = await q(db, `SELECT flow, SUM(n) n FROM jv_flow_day WHERE day >= ?1 AND day <= ?2 AND steps = ?3 GROUP BY flow ORDER BY n DESC, flow LIMIT ?4`, w.fromDay, w.toDay, steps, limit);
  return r.ok ? { ok: true, rows: r.rows.map((x) => ({ steps: x.flow.split(">"), n: num(x.n) })) } : r;
}
async function funnelData(env, db, w) {
  const r = await q(db, `SELECT step, SUM(n_any) a, SUM(n_strict) s FROM jv_funnel_day WHERE day >= ?1 AND day <= ?2 GROUP BY step`, w.fromDay, w.toDay);
  if (!r.ok) return { ok: false, error: r.error };
  const by = {}; for (const x of r.rows) by[x.step] = { any: num(x.a), strict: num(x.s) };
  const res = {};
  for (const k of Object.keys(FUNNELS)) {
    const steps = FUNNELS[k].steps.map(([key, label]) => ({ key, label, any: (by[key] || {}).any || 0, strict: (by[key] || {}).strict || 0 }));
    res[k] = { title: FUNNELS[k].title, steps };
  }
  /* what the accounts database confirms for the same dates (real sign-ups and confirmed alert subscriptions; test and internal accounts hidden) */
  const ex = (rows) => rows.filter((u) => !testEmailMatch(env, u.email)).length;
  const u = await q(db, "SELECT email FROM users WHERE created_at >= ?1 AND created_at <= ?2 LIMIT 2000", w.fromMs, w.toMs);
  const a = await q(db, "SELECT u.email AS email FROM alert_subscriptions a JOIN users u ON u.id = a.user_id WHERE a.confirmed_at >= ?1 AND a.confirmed_at <= ?2 LIMIT 2000", w.fromMs, w.toMs);
  res.a.confirmed = { accounts: u.ok ? ex(u.rows) : null, alerts: a.ok ? ex(a.rows) : null };
  return { ok: true, funnels: res };
}
async function frictionData(db, w, kind, limit) {
  const base = await q(db, `SELECT kind, SUM(n) n FROM jv_event_day WHERE day >= ?1 AND day <= ?2 AND kind IN ('rage','err','dead','nf') GROUP BY kind`, w.fromDay, w.toDay);
  if (!base.ok) return { ok: false, error: base.error };
  const totals = { rage: 0, err: 0, dead: 0, nf: 0 }; for (const x of base.rows) totals[x.kind] = num(x.n);
  const views = await q(db, `SELECT path, SUM(views) v FROM jv_page_day WHERE day >= ?1 AND day <= ?2 AND path <> '' GROUP BY path`, w.fromDay, w.toDay);
  const vmap = {}; for (const x of (views.rows || [])) vmap[x.path] = num(x.v);
  const per = await q(db, `SELECT path, kind, SUM(n) n FROM jv_event_day WHERE day >= ?1 AND day <= ?2 AND kind IN ('rage','err','dead','nf') GROUP BY path, kind`, w.fromDay, w.toDay);
  const pages = {};
  for (const x of (per.rows || [])) { const p = pages[x.path] = pages[x.path] || { path: x.path, rage: 0, err: 0, dead: 0, nf: 0 }; p[x.kind] = num(x.n); }
  const list = Object.values(pages).map((p) => { const total = p.rage + p.err + p.dead + p.nf; const v = p.path === "(direct)" ? 0 : (vmap[p.path] || 0); return { ...p, total, views: v, per100: v ? Math.round(total / v * 1000) / 10 : null }; })
    .sort((a, z) => z.total - a.total || a.path.localeCompare(z.path));
  let rows = null;
  if (kind) {
    const r = await q(db, `SELECT path, detail, SUM(n) n FROM jv_event_day WHERE day >= ?1 AND day <= ?2 AND kind = ?3 GROUP BY path, detail ORDER BY n DESC, path LIMIT ?4`, w.fromDay, w.toDay, kind, limit);
    rows = (r.rows || []).map((x) => ({ path: x.path, detail: x.detail, n: num(x.n), views: vmap[x.path] || 0 }));
  }
  return { ok: true, totals, pages: list.slice(0, limit), rows };
}
const withMeta = (env, w, now, body) => ({ ok: true, version: V53, sample: env.ADMIN_SAMPLE_LABEL === "1" || env.ADMIN_SAMPLE_LABEL === "true", asOf: new Date(now).toISOString(),
  window: { fromMs: w.fromMs, toMs: w.toMs, fromDay: w.fromDay, toDay: w.toDay, all: w.all, clipped: w.clipped, retentionDays: RETAIN_AGG_DAYS, tz: "America/New_York" }, ...body });
const missing = (e) => /no such table/i.test(String(e || ""));

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const m = /^\/api\/admin\/v2\/journey\/(overview|pages|flows|entryexit|funnels|friction|sessions)\/?$/.exec(url.pathname);
  if (!m) return null;
  if (request.method !== "GET") return out(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return out(auth.status, { error: auth.error });
  const now = Date.now();
  const range = await resolveRange(env, url, now);
  const w = windowFor(range, url, now);
  const db = countersDb(env);
  if (!db) return out(200, withMeta(env, w, now, { status: "needs_setup", missing: ["ACCOUNTS_DB (D1 binding skillreceipt-accounts)"] }));
  const kind = m[1];
  try {
    const probe = await q(db, "SELECT COALESCE(SUM(views),0) v, MIN(day) d0, MAX(day) d1, COUNT(DISTINCT day) nd FROM jv_page_day WHERE path = ''");
    if (!probe.ok) return out(200, withMeta(env, w, now, missing(probe.error) ? { status: "not_enabled", note: "Visitor journeys are not switched on yet: the database tables from migration 0006 have not been created." } : { status: "error", error: probe.error }));
    const cov = probe.rows[0] || {};
    const coverage = { firstDay: cov.d0 || null, lastDay: cov.d1 || null, days: num(cov.nd) };
    const lq = parseInt(url.searchParams.get("limit") || "0", 10) || 0, lim = lq > 0 ? Math.min(200, lq) : 0;
    if (kind === "overview") {
      const ck = `${w.fromDay}|${w.toDay}|${Math.floor(now / 60000)}`;
      const hit = MEMO.get(ck); if (hit && now - hit.at < 60000) return out(200, hit.body);
      const [pg, f2, f3, f4, fu, fr, today, ent, sess] = await Promise.all([topPages(db, w, 200), topFlows(db, w, 2, 5), topFlows(db, w, 3, 5), topFlows(db, w, 4, 5), funnelData(env, db, w), frictionData(db, w, null, 6),
        q(db, "SELECT views, wr FROM jv_page_day WHERE day = ?1 AND path = ''", etDay(now)),
        q(db, `SELECT SUM(views) v, SUM(entries) e FROM jv_page_day WHERE day >= ?1 AND day <= ?2 AND path <> ''`, w.fromDay, w.toDay),
        q(db, "SELECT COUNT(*) n FROM jv_session WHERE day >= ?1 AND day <= ?2", w.fromDay, w.toDay)]);
      const all = (pg.rows || []).map(pageRow);
      const totalViews = num(((ent.rows || [])[0] || {}).v), totalEntries = num(((ent.rows || [])[0] || {}).e);
      const entryTop = all.filter((p) => p.entries > 0).sort((a, z) => z.entries - a.entries || a.path.localeCompare(z.path)).slice(0, 6).map((p) => ({ path: p.path, entries: p.entries, share: totalEntries ? p.entries / totalEntries : null }));
      const exitTop = all.filter((p) => p.views >= 3 && p.exits > 0).sort((a, z) => z.exits - a.exits || a.path.localeCompare(z.path)).slice(0, 6).map((p) => ({ path: p.path, exits: p.exits, views: p.views, exitRate: p.exitRate }));
      const t0 = (today.rows || [])[0] || {};
      const body = withMeta(env, w, now, { status: totalViews || (fu.ok && Object.values(fu.funnels).some((f) => f.steps.some((s) => s.any))) ? "ok" : "empty", coverage,
        totals: { views: totalViews, entries: totalEntries, pages: all.length, consentedSessions: num(((sess.rows || [])[0] || {}).n) },
        pages: all.slice(0, 8), flows: { 2: f2.rows || [], 3: f3.rows || [], 4: f4.rows || [] }, entry: entryTop, exit: exitTop,
        funnels: fu.ok ? fu.funnels : null, friction: fr.ok ? { totals: fr.totals, pages: fr.pages } : null,
        budget: { viewsToday: num(t0.views), rowsToday: num(t0.wr), viewCeiling: JV_VIEW_CEILING, rowCeiling: JV_ROW_CEILING } });
      if (MEMO.size > 20) MEMO.clear(); MEMO.set(ck, { at: now, body });
      return out(200, body);
    }
    if (kind === "pages") {
      const path = url.searchParams.get("path");
      if (path) {
        const p = cleanPath(path); if (!p) return out(400, { error: "Bad path" });
        const [one, days, flows2] = await Promise.all([
          q(db, `SELECT path, SUM(views) v, SUM(entries) e, SUM(outs) o, SUM(tsum) ts, SUM(tn) tn, SUM(ssum) ss, SUM(sn) sn FROM jv_page_day WHERE day >= ?1 AND day <= ?2 AND path = ?3`, w.fromDay, w.toDay, p),
          q(db, `SELECT day, views v, outs o FROM jv_page_day WHERE day >= ?1 AND day <= ?2 AND path = ?3 ORDER BY day`, w.fromDay, w.toDay, p),
          q(db, `SELECT flow, SUM(n) n FROM jv_flow_day WHERE day >= ?1 AND day <= ?2 AND steps = 2 GROUP BY flow ORDER BY n DESC LIMIT 600`, w.fromDay, w.toDay)]);
        const g = group(p), cameFrom = [], wentTo = [];
        for (const x of (flows2.rows || [])) { const [a, b] = x.flow.split(">"); if (b === g && a !== g) cameFrom.push({ path: a, n: num(x.n) }); if (a === g && b !== g) wentTo.push({ path: b, n: num(x.n) }); }
        const row = pageRow((one.rows || [])[0] || { path: p });
        return out(200, withMeta(env, w, now, { status: "ok", coverage, detail: { ...row, path: p, group: g, byDay: (days.rows || []).map((d) => ({ day: d.day, views: num(d.v), exits: Math.max(0, num(d.v) - num(d.o)) })),
          cameFrom: cameFrom.slice(0, 8), wentTo: wentTo.slice(0, 8) } }));
      }
      const r = await topPages(db, w, lim || 200);
      return out(200, withMeta(env, w, now, { status: "ok", coverage, rows: (r.rows || []).map(pageRow) }));
    }
    if (kind === "flows") {
      const steps = Math.max(2, Math.min(4, parseInt(url.searchParams.get("steps") || "3", 10) || 3));
      const r = await topFlows(db, w, steps, lim || 100);
      const sess = await q(db, `SELECT day, started, pv, entry, exit, trail, steps, errs, rage, dead, dur FROM jv_session WHERE day >= ?1 AND day <= ?2 ORDER BY last DESC LIMIT 40`, w.fromDay, w.toDay);
      return out(200, withMeta(env, w, now, { status: "ok", coverage, steps, rows: r.rows || [],
        recent: (sess.rows || []).map((x) => ({ at: x.started, pv: num(x.pv), entry: x.entry, exit: x.exit, trail: String(x.trail || "").split(">").filter(Boolean).slice(-10), steps: num(x.steps), errs: num(x.errs), rage: num(x.rage), dead: num(x.dead), dur: num(x.dur) })) }));
    }
    if (kind === "entryexit") {
      const r = await topPages(db, w, 200);
      const all = (r.rows || []).map(pageRow);
      const te = all.reduce((a, p) => a + p.entries, 0);
      return out(200, withMeta(env, w, now, { status: "ok", coverage, entry: all.filter((p) => p.entries > 0).sort((a, z) => z.entries - a.entries).slice(0, 100).map((p) => ({ path: p.path, entries: p.entries, share: te ? p.entries / te : null, views: p.views })),
        exit: all.filter((p) => p.views >= 1 && p.exits > 0).sort((a, z) => z.exits - a.exits).slice(0, 100).map((p) => ({ path: p.path, exits: p.exits, views: p.views, exitRate: p.exitRate })) }));
    }
    if (kind === "funnels") {
      const fu = await funnelData(env, db, w);
      if (!fu.ok) return out(200, withMeta(env, w, now, { status: "error", error: fu.error }));
      const days = await q(db, `SELECT day, step, n_any a, n_strict s FROM jv_funnel_day WHERE day >= ?1 AND day <= ?2 ORDER BY day`, w.fromDay, w.toDay);
      const byDay = {}; for (const x of (days.rows || [])) (byDay[x.day] = byDay[x.day] || {})[x.step] = { any: num(x.a), strict: num(x.s) };
      return out(200, withMeta(env, w, now, { status: "ok", coverage, funnels: fu.funnels, byDay: Object.keys(byDay).sort().map((d) => ({ day: d, steps: byDay[d] })) }));
    }
    if (kind === "friction") {
      const k = url.searchParams.get("kind"); const kk = ["rage", "err", "dead", "nf"].includes(k) ? k : "rage";
      const fr = await frictionData(db, w, kk, lim || 100);
      if (!fr.ok) return out(200, withMeta(env, w, now, { status: "error", error: fr.error }));
      return out(200, withMeta(env, w, now, { status: "ok", coverage, kind: kk, totals: fr.totals, pages: fr.pages, rows: fr.rows }));
    }
  } catch (e) {
    return out(500, { error: "Journey lookup failed", detail: String(e && e.message || e).slice(0, 120) });
  }
  return out(404, { error: "Not found" });
}
return { V53, collect, route, record, cleanPath, group, parseBody };
})(__srAdmin, __srV34, __srV38v);

const __srBilling92 = (() => {
/* SkillReceipt v92: Plus billing notices promised by /subscription-terms (sections 4, 5, 6, 7).
   Runs AFTER the existing Stripe webhook handler answered 200 (that handler verifies Stripe-Signature first),
   so nothing here runs for an unsigned or forged request. It never changes Stripe, prices or entitlements.
   - invoice.payment_failed (renewal invoices)          -> failed-payment notice, once per invoice
   - customer.subscription.updated (cancel scheduled)   -> cancellation confirmation, once per subscription
   - customer.subscription.deleted (cancelled at once)  -> cancellation confirmation, once per subscription
   - customer.subscription.* / invoice.paid             -> keeps D1 table plus_billing current (migration 0009)
   - POST /api/admin/billing/price-notice               -> 30-day price-change notice (Cloudflare Access; dry run unless send:true)
   The annual reminder (section 6) is sent by the alerts-sender cron (billing-annual-v92.js), which reads plus_billing.
   Email: same channels as the site (Resend, or Cloudflare Email Sending API). Plain text. Logged in email_log with a
   unique ref so a Stripe retry never sends twice. Kill switch: Pages variable BILLING_EMAILS_OFF="true". */
const BILLING_VERSION = "v92";
const PORTAL_URL = "https://billing.stripe.com/p/login/28E8wReAQcyJ6LW7im8g000"; /* live customer-portal login (js/config.js portalLoginUrls.live) */
const BILLING_HOSTS = ["skillreceipt.com", "www.skillreceipt.com", "billing.stripe.com"];
const BANNED = /\b(?:free|discount|coupon|promo(?:tion|code)?|deals?|sale|upgrade|limited[- ]time|special offer|% off|guarantee[sd]?|income|earn(?:ings)?|job offer)\b/i;
const DAY = 86400000;
const HARD_DAILY_CEILING = 90; /* same shared Resend ceiling the alerts sender enforces */

const normEmail = (e) => String(e || "").trim().toLowerCase();
const validEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
function off(env) { return String(env.BILLING_EMAILS_OFF || "").toLowerCase() === "true"; }
function money(cents) { const n = Number(cents); return Number.isFinite(n) ? "$" + (n / 100).toFixed(2) : ""; }
function fmtDay(ms) { return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }); }
function utcDay(ms) { return new Date(ms).toISOString().slice(0, 10); }

/* plan facts from a Stripe subscription object (falls back to the two Plus prices only if Stripe sent no amount) */
function subFacts(sub) {
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  const price = (item && item.price) || (sub && sub.plan) || {};
  const interval = (price.recurring && price.recurring.interval) || price.interval || null;
  const plan = interval === "year" ? "yearly" : interval === "month" ? "monthly" : null;
  const qty = Number((item && item.quantity) || 1) || 1;
  let amount = Number.isFinite(Number(price.unit_amount)) ? Number(price.unit_amount) * qty : Number.isFinite(Number(price.amount)) ? Number(price.amount) * qty : null;
  if (amount == null && plan) amount = plan === "yearly" ? 2999 : 299;
  const pe = (item && item.current_period_end) || sub.current_period_end || null;
  return { plan, amount, currency: String(price.currency || "usd").toLowerCase(), periodEnd: pe ? pe * 1000 : null, startedAt: sub.start_date ? sub.start_date * 1000 : (sub.created ? sub.created * 1000 : null) };
}
const unit = (plan) => (plan === "yearly" ? "year" : "month");
const planLabel = (plan) => (plan === "yearly" ? "yearly" : "monthly");

function footer(env) {
  return ["", "", "--", "You're getting this because you have a SkillReceipt Plus subscription. This is an account and billing notice.",
    "Questions: hello@skillreceipt.com", "SkillReceipt · skillreceipt.com" + (env && env.POSTAL_ADDRESS ? ` · ${String(env.POSTAL_ADDRESS).trim()}` : "")].join("\n");
}
const CANCEL_HOW = `How to cancel: open the Stripe customer portal at ${PORTAL_URL} and sign in with the email you used at checkout (or go to Account → Plan → Manage billing in Stripe on skillreceipt.com). You can also send "Cancel Plus" from your account email to hello@skillreceipt.com. Cancelling stops future charges, and you keep Plus until the end of the period you already paid for.`;

/* ---------- templates (wording follows /subscription-terms; no promotional wording) ---------- */
function failedEmail(env, d) {
  return { kind: "billing_failed", subject: "Your SkillReceipt Plus payment didn't go through",
    text: `We couldn't charge your payment method for SkillReceipt Plus (${planLabel(d.plan)}, ${money(d.amount)} per ${unit(d.plan)}, plus any applicable tax).\n\n` +
      `We will retry for up to 14 days. If it still fails, Plus ends. Your account and your data stay. We don't charge late fees.\n\n` +
      `To update your payment method, open the Stripe customer portal and sign in with the email you used at checkout:\n${PORTAL_URL}` + footer(env) };
}
function cancelEmail(env, d) {
  const until = d.until ? fmtDay(d.until) : "";
  return { kind: "billing_cancel", subject: "Your SkillReceipt Plus cancellation is confirmed",
    text: `This confirms that your SkillReceipt Plus subscription (${planLabel(d.plan)}) is cancelled. Future charges stop.\n\n` +
      (d.immediate ? `Plus ended${until ? ` on ${until}` : ""}.` : until ? `You keep Plus until ${until}, the end of the period you already paid for.` : "You keep Plus until the end of the period you already paid for.") +
      ` Your account and your data stay unless you also delete your account.\n\n` +
      `If you didn't cancel, contact hello@skillreceipt.com or open the Stripe customer portal:\n${PORTAL_URL}` + footer(env) };
}
function annualEmail(env, d) {
  return { kind: "billing_annual", subject: "Your yearly SkillReceipt Plus reminder",
    text: `This is the once-a-year reminder about your SkillReceipt Plus subscription.\n\n` +
      `Plan: SkillReceipt Plus (${planLabel(d.plan)})\nPrice: ${money(d.amount)} per ${unit(d.plan)}, plus any applicable tax\n` +
      `Billing frequency: renews automatically every ${unit(d.plan)} until you cancel\n` + (d.periodEnd ? `Next charge: ${fmtDay(d.periodEnd)}\n` : "") +
      `\n${CANCEL_HOW}` + footer(env) };
}
function priceEmail(env, d) {
  return { kind: "billing_price", subject: "Notice: your SkillReceipt Plus price is changing",
    text: `The price of your SkillReceipt Plus subscription (${planLabel(d.plan)}) is changing from ${money(d.oldAmount)} to ${money(d.newAmount)} per ${unit(d.plan)}, plus any applicable tax.\n\n` +
      `The new amount starts on ${fmtDay(d.startsMs)}. It applies only from your first billing date on or after that day. Nothing changes before then.\n\n` +
      `If you don't want to pay the new amount, you can cancel before then: ${PORTAL_URL}\n\n${CANCEL_HOW}` + footer(env) };
}

/* ---------- policy: billing notices are transactional; links only to our site and the Stripe portal ---------- */
class BillingPolicyError extends Error {}
function assertBilling(msg) {
  if (!msg || !msg.kind || !/^billing_/.test(msg.kind) || !msg.subject || !msg.text) throw new BillingPolicyError("bad billing message");
  const all = msg.subject + "\n" + msg.text;
  for (const l of all.match(/https?:\/\/[^\s<>"')]+/g) || []) {
    let u; try { u = new URL(l); } catch { throw new BillingPolicyError("bad link"); }
    if (u.protocol !== "https:" || !BILLING_HOSTS.includes(u.hostname.toLowerCase()) || /[?&](utm_[a-z]+|ref|aff\w*)=/i.test(u.search)) throw new BillingPolicyError("link not allowed: " + u.hostname);
  }
  const fixed = all.replace(/hello@skillreceipt\.com/g, "");
  if (BANNED.test(fixed)) throw new BillingPolicyError(`${msg.kind}: wording not allowed (${BANNED.exec(fixed)[0]})`);
  return true;
}

/* ---------- send (one email, logged, idempotent by ref) ---------- */
function channel(env) {
  if (env.RESEND_API_KEY) return "resend";
  if (env.CF_EMAIL_API_TOKEN && env.CF_ACCOUNT_ID) return "cloudflare_api";
  return null;
}
async function sentToday(db, now) {
  try { const r = await db.prepare("SELECT COUNT(*) AS n FROM email_log WHERE day = ?1 AND status = 'sent'").bind(utcDay(now)).first(); return Number(r && r.n) || 0; } catch { return 0; }
}
async function sendBilling(env, to, msg, ref, now, fetchImpl = fetch) {
  assertBilling(msg);
  const db = env.ACCOUNTS_DB;
  to = normEmail(to);
  if (!db || !validEmail(to)) return { sent: false, reason: "no_db_or_email" };
  const ch = channel(env);
  if (!ch) return { sent: false, reason: "no_email_channel" };
  const supp = await db.prepare("SELECT reason FROM email_suppressions WHERE email = ?1 AND reason <> 'unsubscribe'").bind(to).first().catch(() => null);
  if (supp) return { sent: false, reason: "suppressed" };
  if ((await sentToday(db, now)) >= HARD_DAILY_CEILING) { console.error("[billing] daily email ceiling reached", msg.kind); return { sent: false, reason: "cap" }; }
  /* claim the ref first: a parallel or retried delivery of the same event cannot send twice */
  const claim = await db.prepare("INSERT OR IGNORE INTO email_log (user_id, kind, ref, day, status, created_at) VALUES (NULL, ?1, ?2, ?3, 'sending', ?4)").bind(msg.kind, ref, utcDay(now), now).run();
  if (!claim || !claim.meta || !claim.meta.changes) return { sent: false, reason: "duplicate" };
  const from = env.ACCOUNTS_FROM_EMAIL || env.FROM_EMAIL || "SkillReceipt <hello@skillreceipt.com>";
  let ok = false, pid = null;
  try {
    const r = ch === "resend"
      ? await fetchImpl("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": ("sr-bill-" + ref).slice(0, 250) }, body: JSON.stringify({ from, to: [to], subject: msg.subject, text: msg.text }) })
      : await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/email/sending/send`, { method: "POST", headers: { Authorization: `Bearer ${env.CF_EMAIL_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ to, from, subject: msg.subject, text: msg.text }) });
    ok = !!(r && r.ok);
    if (ok) { const j = await r.json().catch(() => ({})); pid = j && (j.id || (j.result && j.result.id)) ? String(j.id || j.result.id).slice(0, 80) : null; }
  } catch (e) { ok = false; }
  if (ok) await db.prepare("UPDATE email_log SET status = 'sent', provider_id = ?2 WHERE ref = ?1").bind(ref, pid).run();
  else await db.prepare("DELETE FROM email_log WHERE ref = ?1 AND status = 'sending'").bind(ref).run(); /* free the ref so a later retry can send */
  return { sent: ok, reason: ok ? "sent" : "provider_error" };
}

/* ---------- who to email ---------- */
async function emailFor(env, customerId, direct, fetchImpl = fetch) {
  const d = normEmail(direct);
  if (d) return d;
  if (!customerId) return "";
  try { if (env.ENTITLEMENTS_KV) { const e = normEmail(await env.ENTITLEMENTS_KV.get(`cust:${customerId}`)); if (e) return e; } } catch { /* ignore */ }
  try {
    const row = env.ACCOUNTS_DB && await env.ACCOUNTS_DB.prepare("SELECT email FROM plus_billing WHERE customer_id = ?1 ORDER BY updated_at DESC LIMIT 1").bind(customerId).first();
    if (row && row.email) return normEmail(row.email);
  } catch { /* table may be missing */ }
  if (env.STRIPE_SECRET_KEY) { /* read-only lookup */
    try {
      const r = await fetchImpl(`https://api.stripe.com/v1/customers/${encodeURIComponent(customerId)}`, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
      if (r.ok) { const c = await r.json(); return normEmail(c && c.email); }
    } catch { /* ignore */ }
  }
  return "";
}

async function upsertBilling(env, sub, email, now) {
  const db = env.ACCOUNTS_DB; if (!db || !sub || !sub.id) return;
  const f = subFacts(sub); if (!f.plan) return;
  try {
    await db.prepare(`INSERT INTO plus_billing (sub_id, email, customer_id, plan, amount_cents, currency, started_at, period_end, status, cancel_at_period_end, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
      ON CONFLICT(sub_id) DO UPDATE SET email = COALESCE(NULLIF(excluded.email, ''), plus_billing.email), customer_id = COALESCE(excluded.customer_id, plus_billing.customer_id),
        plan = excluded.plan, amount_cents = excluded.amount_cents, currency = excluded.currency, started_at = COALESCE(plus_billing.started_at, excluded.started_at),
        period_end = COALESCE(excluded.period_end, plus_billing.period_end), status = excluded.status, cancel_at_period_end = excluded.cancel_at_period_end, updated_at = excluded.updated_at`)
      .bind(sub.id, email || "", typeof sub.customer === "string" ? sub.customer : (sub.customer && sub.customer.id) || null, f.plan, f.amount, f.currency, f.startedAt, f.periodEnd,
        String(sub.status || "active"), sub.cancel_at_period_end ? 1 : 0, now).run();
  } catch (e) { console.error("[billing] plus_billing write (apply migrations/0009_plus_billing_v92.sql)", e && e.message); }
}

/* ---------- webhook hook (called only after the inner handler returned 200) ---------- */
async function onStripeEvent(env, event, now = Date.now(), fetchImpl = fetch) {
  if (off(env) || !event || !event.type) return { skipped: "off_or_empty" };
  const obj = (event.data && event.data.object) || {};
  const prev = (event.data && event.data.previous_attributes) || {};
  const custId = typeof obj.customer === "string" ? obj.customer : (obj.customer && obj.customer.id) || null;
  const out = { type: event.type };

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const email = await emailFor(env, custId, obj.metadata && obj.metadata.email, fetchImpl);
    await upsertBilling(env, obj, email, now);
    const f = subFacts(obj);
    if (!f.plan || !email) return { ...out, note: "no_plan_or_email" };
    const scheduled = event.type === "customer.subscription.updated" && obj.cancel_at_period_end === true && prev.cancel_at_period_end === false;
    const reason = (obj.cancellation_details && obj.cancellation_details.reason) || "";
    const immediate = event.type === "customer.subscription.deleted" && !obj.cancel_at_period_end && reason !== "payment_failed" && reason !== "payment_disputed";
    if (scheduled || immediate) {
      const until = scheduled ? ((obj.cancel_at ? obj.cancel_at * 1000 : null) || f.periodEnd) : (obj.ended_at ? obj.ended_at * 1000 : now);
      out.cancel = await sendBilling(env, email, cancelEmail(env, { plan: f.plan, until, immediate }), `bill:cancel:${obj.id}`, now, fetchImpl);
    }
    return out;
  }
  if (event.type === "invoice.payment_failed") {
    if (!obj.subscription || obj.billing_reason !== "subscription_cycle") return { ...out, note: "not_a_renewal" }; /* checkout failures are shown on Stripe's page */
    const email = await emailFor(env, custId, obj.customer_email, fetchImpl);
    const line = obj.lines && obj.lines.data && obj.lines.data[0];
    const interval = line && ((line.price && line.price.recurring && line.price.recurring.interval) || (line.plan && line.plan.interval));
    const plan = interval === "year" ? "yearly" : interval === "month" ? "monthly" : null;
    if (!email || !plan) return { ...out, note: "no_plan_or_email" };
    out.failed = await sendBilling(env, email, failedEmail(env, { plan, amount: Number(obj.amount_due) }), `bill:fail:${obj.id}`, now, fetchImpl);
    return out;
  }
  if (event.type === "invoice.paid" && obj.subscription) {
    const line = obj.lines && obj.lines.data && obj.lines.data[0];
    const end = line && line.period && line.period.end ? line.period.end * 1000 : null;
    if (env.ACCOUNTS_DB && end) { try { await env.ACCOUNTS_DB.prepare("UPDATE plus_billing SET period_end = ?2, status = 'active', updated_at = ?3 WHERE sub_id = ?1").bind(String(obj.subscription), end, now).run(); } catch { /* table may be missing */ } }
    return out;
  }
  return { ...out, note: "ignored" };
}

/* ---------- POST /api/admin/billing/price-notice (Cloudflare Access) ---------- */
async function priceNoticeRoute(request, env, verifyAccess, now = Date.now(), fetchImpl = fetch) {
  const json = (s, b) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });
  const auth = await verifyAccess(request, env);
  if (!auth.ok) return json(auth.status || 403, { error: auth.error || "Forbidden" });
  let b = {}; try { b = await request.json(); } catch { return json(400, { error: "Send JSON" }); }
  const plan = b.plan === "yearly" ? "yearly" : b.plan === "monthly" ? "monthly" : null;
  const newAmount = Math.round(Number(b.newAmountCents));
  const startsMs = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startsOn || "")) ? Date.parse(b.startsOn + "T12:00:00Z") : NaN;
  if (!plan || !Number.isFinite(newAmount) || newAmount <= 0) return json(400, { error: "plan (monthly|yearly) and newAmountCents are required" });
  if (!Number.isFinite(startsMs) || startsMs - now < 30 * DAY) return json(400, { error: "startsOn must be at least 30 days from today (Terms section 4)" });
  const db = env.ACCOUNTS_DB; if (!db) return json(503, { error: "No ACCOUNTS_DB" });
  let rows = [];
  try { rows = (await db.prepare("SELECT sub_id, email, amount_cents FROM plus_billing WHERE plan = ?1 AND status IN ('active','trialing','past_due') AND cancel_at_period_end = 0").bind(plan).all()).results || []; }
  catch { return json(503, { error: "plus_billing table missing: apply migrations/0009_plus_billing_v92.sql" }); }
  rows = rows.filter((r) => Number(r.amount_cents) < newAmount); /* only increases need this notice; price-locked subscribers are not touched by this route */
  const sample = rows[0] ? priceEmail(env, { plan, oldAmount: rows[0].amount_cents, newAmount, startsMs }) : null;
  if (sample) assertBilling(sample);
  if (b.send !== true) return json(200, { ok: true, dryRun: true, version: BILLING_VERSION, recipients: rows.length, sample: sample ? { subject: sample.subject, text: sample.text } : null });
  const res = { sent: 0, skipped: 0 };
  for (const r of rows) {
    const x = await sendBilling(env, r.email, priceEmail(env, { plan, oldAmount: r.amount_cents, newAmount, startsMs }), `bill:price:${r.sub_id}:${b.startsOn}:${newAmount}`, now, fetchImpl);
    if (x.sent) res.sent++; else { res.skipped++; if (x.reason === "cap") { res.stoppedAtCap = true; break; } }
  }
  return json(200, { ok: true, dryRun: false, version: BILLING_VERSION, recipients: rows.length, ...res, note: res.stoppedAtCap ? "Daily email ceiling reached; run again tomorrow (already-sent refs are skipped)." : undefined });
}

return { BILLING_VERSION, PORTAL_URL, subFacts, failedEmail, cancelEmail, annualEmail, priceEmail, assertBilling, sendBilling, onStripeEvent, priceNoticeRoute };
})();

export default {
  async fetch(request, env, ctx) {
    const p = new URL(request.url).pathname;
    /* v92: Plus billing notices (src/billing-v92.js). Runs only after the existing handler accepted the Stripe signature (200). */
    if (p === "/api/admin/billing/price-notice") return __srBilling92.priceNoticeRoute(request, env, __srAdmin.verifyAccess);
    if (p === "/api/stripe/webhook" && request.method === "POST") {
      const raw = await request.clone().text().catch(() => "");
      const res = await __srV40.fetch(request, env, ctx);
      if (res.status === 200) {
        let ev = null, dup = false;
        try { ev = JSON.parse(raw); } catch { ev = null; }
        try { dup = !!(await res.clone().json()).duplicate; } catch { dup = false; }
        if (ev && !dup) {
          const task = __srBilling92.onStripeEvent(env, ev).catch((e) => console.error("[billing] hook", e && e.message));
          if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
        }
      }
      return res;
    }
    /* v57: the 3-step demo moved from /roadmap to /how-it-works (301, query string kept). _routes.json sends these two paths here. */
    if ((p === "/roadmap" || p === "/roadmap.html") && (request.method === "GET" || request.method === "HEAD")) {
      const u = new URL(request.url);
      return new Response(null, { status: 301, headers: { Location: `${u.origin}/how-it-works${u.search}`, "Cache-Control": "public, max-age=3600" } });
    }
    if (p === "/api/journey") return __srJourney53.collect(request, env, ctx);
    if (p.startsWith("/api/admin/v2/")) {
      const r = await __srAdmin52.route(request, env, ctx); if (r) return r;
      const j = await __srJourney53.route(request, env, ctx); if (j) return j;
    }
    return __srV40.fetch(request, env, ctx);
  }
};
