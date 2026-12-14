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
