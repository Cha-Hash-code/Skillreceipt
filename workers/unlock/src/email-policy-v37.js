/* SkillReceipt v37 email policy: every email the worker sends is transactional or relationship content under
   CAN-SPAM (15 U.S.C. 7702(17)): sign-in links, account notices, alert confirmations, the job-alert digests and
   reminders a member asked for. No affiliate links, course promos, Plus upsells, newsletter content or marketing CTAs.
   sendEmail() calls assertInformational() before ANY channel (including dev), so a template that breaks the rules
   cannot be sent. The same lists are used by test/email-v37.test.mjs and make_zip_v37.py. */

/* Hosts an email may link to. Job postings link only to USAJOBS. */
export const ALLOWED_LINK_HOSTS = ["skillreceipt.com", "www.skillreceipt.com", "usajobs.gov", "www.usajobs.gov"];

/* Affiliate / course / shopping / checkout domains and tracking parameters. */
export const AFFILIATE_RE = /amazon\.|amzn\.|coursera|udemy|edx\.org|linkedin\.com\/learning|skillshare|pluralsight|datacamp|udacity|comptia\.org\/(?:store|shop)|impact\.com|sjv\.io|pxf\.io|ojrq\.net|anrdoezrs|jdoqocy|tkqlhce|dpbolvw|kqzyfj|commission-junction|cj\.com|awin1?\.|shareasale|partnerize|flexoffers|rakuten|linksynergy|clickbank|buy\.stripe\.com|checkout\.stripe\.com|paypal\.com\/(?:webapps|checkoutnow)|[?&](?:tag|aff(?:id|_id)?|affiliate|ref|refid|irclickid|clickid|subid|utm_[a-z]+)=/i;

/* Upsell / promotional wording. Checked against each template's fixed wording (user and job data excluded). */
export const UPSELL_RE = /\b(?:upgrade|go plus|get plus|try plus|join plus|with plus|plus members|skillreceipt plus|unlock (?:more|premium|everything|all)|premium|subscribe now|sign up now|\d+\s?% off|discount|coupon|promo(?:tion|code)?|deals?|on sale|limited[- ]time|special offer|free trial|enrol(?:l|ment)|courses?|bootcamp|sponsored|advertis\w*|newsletter|recommended for you|shop now|buy now|order now|act now|don['’]t miss|last chance|earn money|refer a friend|referral|affiliate)\b/i;

export class EmailPolicyError extends Error {}

export function emailLinks(text) { return String(text || "").match(/https?:\/\/[^\s<>"')]+/g) || []; }

export function linkAllowed(url, extraHosts = []) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" && !(u.hostname === "localhost" || u.hostname === "127.0.0.1")) return false;
  const host = u.hostname.toLowerCase();
  return [...ALLOWED_LINK_HOSTS, ...extraHosts].includes(host) && !AFFILIATE_RE.test(url);
}

/* msg = { kind, subject, text, skeleton, skeletonSubject, headers }. skeleton/skeletonSubject = the template rendered with placeholder data. */
export function assertInformational(msg, env = {}) {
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
