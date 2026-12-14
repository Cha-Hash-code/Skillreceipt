/* SkillReceipt v45 email templates (v37 plus intern/Pathways digest section). Plain text only, no tracking. Every email is informational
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
export function signInEmail(env, { link, isNew }) {
  return make(isNew ? "signup" : "signin", (d, e) => ({
    subject: d.isNew ? "Finish creating your SkillReceipt account" : "Your SkillReceipt sign-in link",
    text: `${d.isNew ? "Finish creating your SkillReceipt account" : "Sign in to SkillReceipt"} by opening this one-time link within 15 minutes:\n\n${d.link}\n\nThe link works once. If you didn't ask for it, ignore this email and nothing will change.` +
      footer(e, "You're getting this because someone entered this email address on skillreceipt.com.")
  }), { link, isNew: !!isNew }, env);
}

/* Double opt-in confirmation for job alerts. */
export function alertsConfirmEmail(env, { link }) {
  return make("alerts_confirm", (d, e) => ({
    subject: "Confirm your SkillReceipt job alerts",
    text: `Please confirm you want SkillReceipt job alert emails by opening this link within 7 days:\n\n${d.link}\n\nIf you didn't ask for alerts, ignore this email and you won't get any.` +
      footer(e, "You're getting this because job alerts were turned on for this email address in a SkillReceipt account.")
  }), { link }, env);
}

/* Job-alert digest: federal openings from USAJOBS that match the roles the member saved.
   Optional internJobs appear under a clearly labeled "Internships & Pathways" section (federal only). */
export function alertDigestEmail(env, { roles, freq, jobs, internJobs, manageUrl, unsubUrl }) {
  return make("alert_digest", (d, e) => {
    const list = (d.jobs || []).slice(0, 10);
    const internList = (d.internJobs || []).slice(0, 10);
    const fmt = (j) => `• ${oneLine(j.title)}\n  ${[oneLine(j.org, 80), oneLine(j.loc, 80)].filter(Boolean).join(" · ")}${j.closes ? `\n  Closes ${oneLine(j.closes, 20)}` : ""}\n  ${j.url}`;
    let body;
    if (!list.length && !internList.length) body = "No new federal openings matched your roles this time.";
    else {
      const parts = [];
      if (list.length) parts.push(`New federal openings from USAJOBS that match your saved roles (${oneLine(d.roles, 200)}):\n\n${list.map(fmt).join("\n\n")}`);
      if (internList.length) parts.push(`Internships & Pathways\n\nFederal internships and Pathways roles from USAJOBS for your saved roles. Private-sector internships and apprenticeships are not included.\n\n${internList.map(fmt).join("\n\n")}`);
      body = parts.join("\n\n");
    }
    const n = list.length + internList.length;
    const subject = internList.length && !list.length
      ? `Job alert: ${n} new federal internship${n === 1 ? "" : "s"} & Pathways roles for ${oneLine(d.roles, 60)}`
      : `Job alert: ${n} new federal opening${n === 1 ? "" : "s"} for ${oneLine(d.roles, 60)}`;
    return {
      subject,
      text: `${body}\n\nEach link opens the original posting on USAJOBS. Check every posting at its source, and never pay to apply.` +
        footer(e, `You're getting this ${d.freq === "daily" ? "daily" : "weekly"} because you confirmed SkillReceipt job alerts.`, d.unsubUrl, d.manageUrl),
      headers: unsubHeaders(d.unsubUrl)
    };
  }, { roles, freq, jobs, internJobs: internJobs || [], manageUrl, unsubUrl }, env);
}

/* Renewal reminder for a certification or license the member added. */
export function reminderEmail(env, { title, due, manageUrl, unsubUrl }) {
  return make("reminder", (d, e) => ({
    subject: `Reminder: ${oneLine(d.title, 80)} is due ${oneLine(d.due, 20)}`,
    text: `This is the reminder you set in your SkillReceipt account:\n\n${oneLine(d.title)}\nDue: ${oneLine(d.due, 20)}\n\nCheck the official renewal requirements before the date.` +
      footer(e, "You're getting this because you added this reminder and turned on reminder emails.", d.unsubUrl, d.manageUrl),
    headers: unsubHeaders(d.unsubUrl)
  }), { title, due, manageUrl, unsubUrl }, env);
}

/* v38: application-tracker follow-up reminder (the member set a follow-up date on a tracked application). */
export function trackerFollowUpEmail(env, { title, employer, status, date, manageUrl, unsubUrl }) {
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
export function accountNoticeEmail(env, { notice }) {
  if (!NOTICES[notice]) throw new Error("unknown notice " + notice);
  return make("account_notice", (d, e) => ({ subject: NOTICES[notice][0], text: NOTICES[notice][1] + footer(e, "You're getting this because of a change to your SkillReceipt account.") }), { notice }, env);
}
