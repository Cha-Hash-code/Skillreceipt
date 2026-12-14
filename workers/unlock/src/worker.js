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

export default {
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
        const body = await readJson(request);
        const email = normEmail(body.email);
        if (!validEmail(email)) throw new HttpError(400, "Enter a valid email address");
        if (!emailChannel(env)) {
          throw new HttpError(503, "Email unlock links are not available yet. Use the restore link from your checkout.");
        }
        const rlKey = `rl:magic:${await sha256Hex(email)}`;
        if (await env.ENTITLEMENTS_KV.get(rlKey)) {
          throw new HttpError(429, "Please wait a minute before requesting another link.");
        }
        await env.ENTITLEMENTS_KV.put(rlKey, "1", { expirationTtl: MAGIC_RATE_SECONDS });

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
