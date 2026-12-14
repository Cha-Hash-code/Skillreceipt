/* SkillReceipt v92: once-a-year Plus reminder (subscription-terms section 6), sent by the alerts-sender cron.
   Reads D1 plus_billing (written by the site's Stripe webhook, migration 0009). Yearly plans: sent 45 days or less
   before the renewal date (so it also works as the pre-renewal notice for 12-month terms). Monthly plans: sent once
   after each full subscription year. One email per subscription year (plus_billing.annual_sent_n + email_log ref).
   Respects DRY_RUN, TEST_ONLY_EMAIL, the shared email budget, and BILLING_EMAILS_OFF="true". Wording must stay the
   same as the site's annualEmail() in billing-v92.js. */
export const BILLING_ANNUAL_VERSION = "v92";
const B_DAY = 86400000, B_YEAR = 365 * B_DAY, B_MAX_PER_RUN = 10;
export const B_PORTAL_URL = "https://billing.stripe.com/p/login/28E8wReAQcyJ6LW7im8g000";
const B_HOSTS = ["skillreceipt.com", "www.skillreceipt.com", "billing.stripe.com"];
const B_BANNED = /\b(?:free|discount|coupon|promo(?:tion|code)?|deals?|sale|upgrade|limited[- ]time|special offer|% off|guarantee[sd]?|income|earn(?:ings)?|job offer)\b/i;
const bMoney = (c) => "$" + (Number(c) / 100).toFixed(2);
const bDay = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
const bUnit = (p) => (p === "yearly" ? "year" : "month");
export function annualBillingEmail(env, d) {
  const foot = ["", "", "--", "You're getting this because you have a SkillReceipt Plus subscription. This is an account and billing notice.",
    "Questions: hello@skillreceipt.com", "SkillReceipt · skillreceipt.com" + (env && env.POSTAL_ADDRESS ? ` · ${String(env.POSTAL_ADDRESS).trim()}` : "")].join("\n");
  const how = `How to cancel: open the Stripe customer portal at ${B_PORTAL_URL} and sign in with the email you used at checkout (or go to Account → Plan → Manage billing in Stripe on skillreceipt.com). You can also send "Cancel Plus" from your account email to hello@skillreceipt.com. Cancelling stops future charges, and you keep Plus until the end of the period you already paid for.`;
  return { kind: "billing_annual", subject: "Your yearly SkillReceipt Plus reminder",
    text: `This is the once-a-year reminder about your SkillReceipt Plus subscription.\n\n` +
      `Plan: SkillReceipt Plus (${d.plan === "yearly" ? "yearly" : "monthly"})\nPrice: ${bMoney(d.amount)} per ${bUnit(d.plan)}, plus any applicable tax\n` +
      `Billing frequency: renews automatically every ${bUnit(d.plan)} until you cancel\n` + (d.periodEnd ? `Next charge: ${bDay(d.periodEnd)}\n` : "") + `\n${how}` + foot };
}
export function assertBillingMsg(msg) {
  const all = msg.subject + "\n" + msg.text;
  for (const l of all.match(/https?:\/\/[^\s<>"')]+/g) || []) { const u = new URL(l); if (u.protocol !== "https:" || !B_HOSTS.includes(u.hostname) || /[?&](utm_[a-z]+|ref|aff\w*)=/i.test(u.search)) throw new Error("billing link not allowed"); }
  const fixed = all.replace(/hello@skillreceipt\.com/g, "");
  if (B_BANNED.test(fixed)) throw new Error("billing wording not allowed: " + B_BANNED.exec(fixed)[0]);
  return true;
}
/* which subscription-year reminder (n) is due now, or 0 */
export function annualDue(row, now) {
  const start = Number(row.started_at), end = Number(row.period_end);
  if (!Number.isFinite(start) || start <= 0) return 0;
  let n = 0;
  if (row.plan === "yearly") { if (!Number.isFinite(end) || end <= now || end - now > 45 * B_DAY) return 0; n = Math.max(1, Math.round((end - start) / B_YEAR)); }
  else if (row.plan === "monthly") n = Math.floor((now - start) / B_YEAR);
  return n > Number(row.annual_sent_n || 0) ? n : 0;
}
export async function runAnnualBilling(env, { now = Date.now(), dry = true, testOnly = { mode: "off" }, left = 0, fetchImpl = fetch } = {}) {
  const sum = { version: BILLING_ANNUAL_VERSION, due: 0, sent: 0, skipped: {}, errors: [] };
  const skip = (k) => { sum.skipped[k] = (sum.skipped[k] || 0) + 1; };
  if (String(env.BILLING_EMAILS_OFF || "").toLowerCase() === "true") { sum.off = true; return sum; }
  const db = env.ACCOUNTS_DB; if (!db) return sum;
  let rows = [];
  try { rows = (await db.prepare("SELECT * FROM plus_billing WHERE status IN ('active','trialing','past_due') AND cancel_at_period_end = 0 AND plan IN ('monthly','yearly') LIMIT 500").all()).results || []; }
  catch { sum.errors.push("plus_billing_missing"); return sum; }
  const day = new Date(now).toISOString().slice(0, 10);
  for (const r of rows) {
    const n = annualDue(r, now); if (!n) continue;
    sum.due++;
    const to = String(r.email || "").trim().toLowerCase();
    if (testOnly.mode === "invalid") { skip("test_only_invalid"); continue; }
    if (testOnly.mode === "on" && to !== testOnly.email) { skip("test_only"); continue; }
    if (sum.sent >= Math.min(left, B_MAX_PER_RUN)) { skip("budget"); continue; }
    const msg = annualBillingEmail(env, { plan: r.plan, amount: r.amount_cents, periodEnd: r.period_end });
    assertBillingMsg(msg);
    const ref = `bill:annual:${r.sub_id}:${n}`;
    if (await db.prepare("SELECT 1 AS x FROM email_log WHERE ref = ?1").bind(ref).first()) { await db.prepare("UPDATE plus_billing SET annual_sent_n = ?2 WHERE sub_id = ?1").bind(r.sub_id, n).run(); skip("already_sent"); continue; }
    if (dry) { skip("dry_run"); continue; }
    let ok = false, pid = null;
    try {
      const res = await fetchImpl("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": "sr-" + ref }, body: JSON.stringify({ from: env.ACCOUNTS_FROM_EMAIL, to: [to], subject: msg.subject, text: msg.text }) });
      ok = res.ok; if (ok) { const j = await res.json().catch(() => ({})); pid = j && j.id ? String(j.id).slice(0, 80) : null; }
    } catch { ok = false; }
    if (!ok) { sum.errors.push("resend_annual"); continue; }
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO email_log (user_id, kind, ref, day, status, provider_id, created_at) VALUES (NULL, 'billing_annual', ?1, ?2, 'sent', ?3, ?4)").bind(ref, day, pid, now),
      db.prepare("UPDATE plus_billing SET annual_sent_n = ?2, annual_sent_at = ?3 WHERE sub_id = ?1").bind(r.sub_id, n, now)
    ]);
    sum.sent++;
  }
  return sum;
}
