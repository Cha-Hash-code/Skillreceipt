import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as T from "../src/email-templates-v37.js";
import { assertInformational, AFFILIATE_RE, UPSELL_RE, linkAllowed, emailLinks } from "../src/email-policy-v37.js";
import { handleAccounts } from "../src/accounts-v37.js";
import { makeD1 } from "./d1-shim.mjs";

const U = "https://skillreceipt.com/api/email/unsubscribe?u=0123456789abcdef0123456789abcdef&s=abcdefabcdefabcdefabcdefabcdefab";
const M = "https://skillreceipt.com/account.html#alerts";
const job = (i) => ({ title: `Electrician (WG-${10 + i})`, org: "Department of Veterans Affairs", loc: "Denver, Colorado", url: `https://www.usajobs.gov/job/80000000${i}`, closes: "Dec 10, 2026" });
const all = (env) => [
  T.signInEmail(env, { link: "https://skillreceipt.com/account.html#sr_login=abc", isNew: false }),
  T.signInEmail(env, { link: "https://skillreceipt.com/account.html#sr_login=abc", isNew: true }),
  T.alertsConfirmEmail(env, { link: "https://skillreceipt.com/account.html#sr_alerts_confirm=abc" }),
  T.alertDigestEmail(env, { roles: "Electricians", freq: "weekly", jobs: [job(0), job(1), job(2)], manageUrl: M, unsubUrl: U }),
  T.alertDigestEmail(env, { roles: "Real Estate Sales Agents", freq: "daily", jobs: [], manageUrl: M, unsubUrl: U }),
  T.reminderEmail(env, { title: "Journeyman electrician license", due: "2027-03-01", manageUrl: M, unsubUrl: U }),
  T.accountNoticeEmail(env, { notice: "deleted" }), T.accountNoticeEmail(env, { notice: "alerts_off" }), T.accountNoticeEmail(env, { notice: "alerts_confirmed" })
];

test("every template is informational: no affiliate links, promos, upsells or newsletter content", () => {
  for (const env of [{}, { POSTAL_ADDRESS: "PO Box 1, Clermont, FL 34711" }]) for (const m of all(env)) {
    assert.ok(assertInformational(m, env), m.kind);
    const txt = m.subject + "\n" + m.text;
    assert.doesNotMatch(txt, AFFILIATE_RE, m.kind);
    assert.doesNotMatch(m.skeletonSubject + "\n" + m.skeleton, UPSELL_RE, m.kind);
    assert.doesNotMatch(txt, /\bPlus\b|newsletter|course|amazon|sponsor|\$\d|% off|upgrade/i, m.kind);
    for (const l of emailLinks(txt)) assert.ok(linkAllowed(l), `${m.kind} link ${l}`);
    assert.match(m.text, /SkillReceipt · skillreceipt\.com/);
    assert.ok(/SkillReceipt/.test(m.subject) || /^(Job alert|Reminder):/.test(m.subject), `accurate subject: ${m.subject}`);
  }
});

test("POSTAL_ADDRESS is optional: footer shows it only when set", () => {
  for (const m of all({})) { assert.doesNotMatch(m.text, /PO Box|postal|mailing address|\[|\{\{/i, m.kind); }
  for (const m of all({ POSTAL_ADDRESS: "PO Box 1, Clermont, FL 34711" })) assert.match(m.text, /skillreceipt\.com · PO Box 1, Clermont, FL 34711$/, m.kind);
});

test("alert digests and reminders carry RFC 8058 one-click unsubscribe (header + body); job links only go to USAJOBS", () => {
  for (const m of all({}).filter((m) => /alert_digest|reminder/.test(m.kind))) {
    assert.equal(m.headers["List-Unsubscribe"], `<${U}>`);
    assert.equal(m.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.match(m.text, /Unsubscribe \(one click\): https:\/\/skillreceipt\.com\/api\/email\/unsubscribe\?/);
  }
  const d = T.alertDigestEmail({}, { roles: "Electricians", freq: "weekly", jobs: [job(0)], manageUrl: M, unsubUrl: U });
  assert.equal(d.subject, "Job alert: 1 new federal opening for Electricians");
  const bad = T.alertDigestEmail({}, { roles: "Electricians", freq: "weekly", jobs: [{ ...job(0), url: "https://www.indeed.com/viewjob?jk=1" }], manageUrl: M, unsubUrl: U });
  assert.throws(() => assertInformational(bad), /link host not allowed/);
});

test("member data never trips the wording check, but the guard blocks promo text, affiliate links and missing unsubscribe", () => {
  const r = T.reminderEmail({}, { title: "OSHA 30 course certificate (Plus)", due: "2027-01-01", manageUrl: M, unsubUrl: U });
  assert.ok(assertInformational(r));
  const s = T.signInEmail({}, { link: "https://skillreceipt.com/a#x", isNew: false });
  assert.throws(() => assertInformational({ ...s, skeleton: s.skeleton + "\nUpgrade to Plus for 20% off!" }), /promotional wording/);
  assert.throws(() => assertInformational({ ...s, text: s.text + "\nhttps://www.amazon.com/dp/B0?tag=sr-20" }), /affiliate/);
  assert.throws(() => assertInformational({ ...s, text: s.text + "\nhttps://www.coursera.org/learn/x" }), /affiliate|not allowed/);
  assert.throws(() => assertInformational({ ...s, text: s.text + "\nhttps://skillreceipt.com/plus?utm_source=email" }), /affiliate/);
  assert.throws(() => assertInformational({ subject: "Hi", text: "raw" }), /email-templates/);
  const d = T.alertDigestEmail({}, { roles: "X", freq: "weekly", jobs: [], manageUrl: M, unsubUrl: U });
  assert.throws(() => assertInformational({ ...d, headers: {} }), /unsubscribe headers/);
  assert.throws(() => assertInformational({ ...d, text: d.text.replace(/Unsubscribe \(one click\)[^\n]*/, "") }), /unsubscribe link in body/);
});

test("template sources and worker emails contain no affiliate domains or upsell wording", () => {
  const src = fs.readFileSync(new URL("../src/email-templates-v37.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, AFFILIATE_RE); assert.doesNotMatch(src, UPSELL_RE);
  const acc = fs.readFileSync(new URL("../src/accounts-v37.js", import.meta.url), "utf8");
  assert.doesNotMatch(acc, /subject:\s*["'`]/, "accounts-v37.js must build emails only through email-templates-v37.js");
  const w = fs.readFileSync(new URL("../src/worker.js", import.meta.url), "utf8");
  const body = /function magicEmailBody[\s\S]*?\n\}/.exec(w)[0] + (w.match(/subject[:=]\s*"[^"]*"/g) || []).join("\n");
  assert.doesNotMatch(body, AFFILIATE_RE); assert.doesNotMatch(body.replace(/restore the Plus access you already have/, ""), UPSELL_RE);
});

test("emails actually sent through Resend are the policy-checked templates (no POSTAL_ADDRESS needed)", async () => {
  const sent = []; const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), body: JSON.parse(init.body) }); return new Response("{}", { status: 200 }); };
  try {
    const env = { ACCOUNTS_ENABLED: "true", ACCOUNTS_DB: makeD1(new URL("../migrations/0001_accounts_v37.sql", import.meta.url).pathname), ENTITLEMENTS_KV: { async get() { return null; }, async put() {}, async delete() {} }, ENTITLEMENT_SIGNING_SECRET: "s", RESEND_API_KEY: "test-key-not-real", SITE_URL: "https://skillreceipt.com" };
    const r = await handleAccounts(new Request("https://skillreceipt.com/api/account/magic-link", { method: "POST", headers: { Origin: "https://skillreceipt.com", "Content-Type": "application/json", "User-Agent": "t" }, body: JSON.stringify({ email: "pat@example.com", mode: "signup", name: "Pat", ageBand: "18+", terms: { version: "terms-2026-11-25", method: "magic link" } }) }), env, null);
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(sent.length, 1); assert.equal(sent[0].url, "https://api.resend.com/emails");
    assert.equal(sent[0].body.subject, "Finish creating your SkillReceipt account");
    assert.doesNotMatch(sent[0].body.text, UPSELL_RE); assert.doesNotMatch(sent[0].body.text, /postal|\{\{/i);
    assert.equal(sent[0].body.skeleton, undefined, "only from/to/subject/text/headers go to Resend");
  } finally { globalThis.fetch = realFetch; }
});
