import test from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
import { runAnnualBilling, annualDue, annualBillingEmail, assertBillingMsg } from "../src/billing-annual-v92.js";
const M = new URL("../../unlock/migrations/", import.meta.url).pathname;
const DAY = 864e5, NOW = Date.parse("2027-12-01T15:00:00Z");
function db() { return makeD1(M + "0001_accounts_v37.sql", M + "0002_alerts_sender_v38.sql", "" + M + "0009_plus_billing_v92.sql"); }
async function add(d, o) { await d.prepare("INSERT INTO plus_billing (sub_id,email,plan,amount_cents,started_at,period_end,status,cancel_at_period_end,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)").bind(o.id, o.email, o.plan, o.amt, o.start, o.end, o.status || "active", o.cap || 0, NOW).run(); }
test("annualDue rules", () => {
  assert.equal(annualDue({ plan: "yearly", started_at: NOW - 330 * DAY, period_end: NOW + 35 * DAY, annual_sent_n: 0 }, NOW), 1);
  assert.equal(annualDue({ plan: "yearly", started_at: NOW - 300 * DAY, period_end: NOW + 65 * DAY, annual_sent_n: 0 }, NOW), 0);
  assert.equal(annualDue({ plan: "yearly", started_at: NOW - 330 * DAY, period_end: NOW + 35 * DAY, annual_sent_n: 1 }, NOW), 0);
  assert.equal(annualDue({ plan: "monthly", started_at: NOW - 366 * DAY, annual_sent_n: 0 }, NOW), 1);
  assert.equal(annualDue({ plan: "monthly", started_at: NOW - 200 * DAY, annual_sent_n: 0 }, NOW), 0);
});
test("sends once per subscription year; skips cancelled; respects test-only and dry run", async () => {
  const d = db(), sent = [];
  const f = async (u, i) => { sent.push(JSON.parse(i.body)); return new Response(JSON.stringify({ id: "x" }), { status: 200 }); };
  await add(d, { id: "s1", email: "a@example.com", plan: "yearly", amt: 2999, start: NOW - 330 * DAY, end: NOW + 35 * DAY });
  await add(d, { id: "s2", email: "b@example.com", plan: "monthly", amt: 299, start: NOW - 400 * DAY, end: NOW + 10 * DAY });
  await add(d, { id: "s3", email: "c@example.com", plan: "monthly", amt: 299, start: NOW - 400 * DAY, end: NOW + 10 * DAY, cap: 1 });
  const env = { ACCOUNTS_DB: d, RESEND_API_KEY: "re", ACCOUNTS_FROM_EMAIL: "SkillReceipt <hello@skillreceipt.com>" };
  let r = await runAnnualBilling(env, { now: NOW, dry: true, left: 10, fetchImpl: f }); assert.equal(sent.length, 0); assert.equal(r.due, 2);
  r = await runAnnualBilling(env, { now: NOW, dry: false, left: 10, testOnly: { mode: "on", email: "a@example.com" }, fetchImpl: f }); assert.equal(sent.length, 1);
  r = await runAnnualBilling(env, { now: NOW, dry: false, left: 10, fetchImpl: f }); assert.equal(sent.length, 2);
  r = await runAnnualBilling(env, { now: NOW + DAY, dry: false, left: 10, fetchImpl: f }); assert.equal(sent.length, 2);
  assert.match(sent[0].text, /\$29\.99 per year/); assert.match(sent[1].text, /\$2\.99 per month/);
  assert.match(sent[1].text, /renews automatically every month until you cancel/);
});
test("template passes billing policy and never says free", () => {
  const m = annualBillingEmail({}, { plan: "monthly", amount: 299, periodEnd: NOW });
  assert.ok(assertBillingMsg(m)); assert.doesNotMatch(m.text, /\bfree\b/i);
});
