# SkillReceipt: developer spec for return visits and traffic attribution

Written Thu Dec 10, 2026 (ET) by Andrew (Content). Status: DRAFT for Charly's developer. Approved for dev work by Charly on Dec 10, 2026 ("Developers yes").
Nothing was changed, committed, pushed, deployed or sent to write this. The code was read read-only.
All effort numbers are **estimates** (one developer who knows Cloudflare Workers, D1 and the site's plain-JS front end). All traffic effects are **hypotheses to test, not forecasts of results**.

## 0. Read this first (4 facts that change the plan)

1. **Most of this is already built.** Sign-in by email link, saved roadmaps (`saved_roadmaps` table, Save button, "My roadmaps" tab), job alerts with double opt-in, an unsubscribe route, cert/license reminders, referrals and a visit-source table all exist in the code. The gap is mostly **surfacing, a broken hand-off after sign-up, an email-capture path that does not need an account, and attribution reporting**. Do not rebuild what is below in section 1.
2. **The GitHub repo `Cha-Hash-code/skillreceipt` is empty** (the API returns "Git Repository is empty", Dec 10). The developer has no code today. The only copy is on Charly's box (see section 1.1). Getting the code to the developer needs Charly's OK to push or to hand over a zip. I did not push anything.
3. **Email is limited by design.** `email-policy-v37.js` blocks any email that is promotional, mentions Plus, links with `utm_` parameters, or contains newsletter wording. The live consent page (`email-consent.html`, updated Dec 1) says newsletters and promotional email are "held until SkillReceipt has a USPS PO Box". Items 2 and 3 therefore need a **postal address decision by Charly** and a policy change. Use a PO Box or business mailing address; do not use or write down Charly's home address anywhere.
4. **Sender is in test mode (per docs, last confirmed Dec 1 in `skillreceipt-alerts-v45/DEPLOY-V49.md`; not re-checked in Cloudflare).** The alerts-sender Worker runs with `DRY_RUN=false` but `TEST_ONLY_EMAIL` set, so only the test inbox can receive job-alert and reminder mail. If that is still true, confirmed subscribers get nothing today. Clearing it needs Charly's explicit OK (DEPLOY-V46.md: "Do not clear it ... unless Charly separately asks").

## 1. Code map (what the developer needs to find things)

### 1.1 Where the code is
- Latest built site: `/workspace/skillreceipt-site-v91/v91/` (preview, not deployed; zip `/workspace/skillreceipt-site-v91/zips-v91/skillreceipt-upload-v91-consent-reprompt.zip`, sha256 `97b56a59…23223`). Live is v90 (Pages deployment `bf022390` per the plan). v91 differs from v90 only in the cookie-consent re-prompt (`js/v9-shell.js`, `js/sr-track.js`, cache tokens).
- `_worker.js` (about 5,000 lines) is a **generated bundle**. Sources are in `/workspace/skillreceipt-v20-plus-tools/unlock-worker/src/` (`accounts-v38.js`, `email-templates-v37.js`, `email-policy-v37.js`, `sources-v39.js`, `referrals-v40.js`, `admin.js`, `worker-v40.js`, `visitors-v38.js`) plus later patch scripts (`skillreceipt-admin-v52/`, `skillreceipt-journey-v53/`, `skillreceipt-signin-v56/`, `make_zip_v3x.py`). Decide first: edit the bundle directly, or restore the source tree and rebuild. Tests are in `.../unlock-worker/test/*.test.mjs` (accounts, email, v39-p0 sources, referrals).
- Alerts sender (separate Cloudflare Worker, cron `17 * * * *`): `/workspace/skillreceipt-alerts-v45/src/sender.js`, `email-templates-v45.js` (its own copy of the templates; keep it in sync with `email-templates-v37.js`), live script `deploy/skillreceipt-alerts-sender.js`.
- D1 database `skillreceipt-accounts`, binding `ACCOUNTS_DB`. Migrations `0001` to `0008` are in `/workspace/skillreceipt-v20-plus-tools/unlock-worker/migrations/` and `/workspace/skillreceipt-{journey-v53,jobs-v55,signin-v56}/migrations/`. Next free number: **0009**.
- Site is static HTML plus `/api/*` through `_routes.json` (`/api/*`, `/job`, `/job.html`, `/roadmap`, `/roadmap.html`). 148 static roadmap pages are in `roadmaps/*.html`; other roadmaps render at `/job?c=<SOC>`. Both load `js/jobs-directory.js` then `js/v9-job.js`. A new `/api/...` route needs no `_routes.json` change.

### 1.2 What exists (verified in code)
| Capability | Where | State |
|---|---|---|
| Passwordless sign-up and sign-in | `POST /api/account/magic-link`, `POST /api/account/verify` (`_worker.js` ~3412-3460); `js/auth.js`, `js/v9-auth-ui.js` | Live when `ACCOUNTS_ENABLED="true"` + `ACCOUNTS_DB` (config `auth.provider: "cloudflare"`) |
| Save a roadmap | `js/v9-job.js` `actions()` (button `[data-jsave]`, label "Save this roadmap to your account", sticky bar `#save12-sticky`); stored via `PUT /api/account/data` (`putData`, section `saved`, limit 200) into `saved_roadmaps` | Live (`launch.publicAccounts: true` in `js/config.js`) |
| My roadmaps | `js/v9-account.js` tab `roadmaps` (route `/account/roadmaps`), overview card "Saved roadmaps" | Live |
| Job alerts (USAJOBS only), double opt-in | `putData` -> `alerts_confirm` token + email; `POST /api/account/alerts/confirm`; sender `sender.js`; `alert_subscriptions` | UI on; **sender test-only** (fact 4) |
| Unsubscribe | `GET/POST /api/email/unsubscribe?u=<uid>&s=<sig>[&k=reminders]` (GET shows a button, POST is RFC 8058 one-click) | Live |
| Cert/license reminders + tracker follow-ups, Plus only | `reminders` table, `alert_subscriptions.reminder_emails`, sender section 1 and 2 | **Off**: `launch.reminderEmails: false` in `js/config.js` (UI hidden); sender code ready |
| Visit sources | `js/sr-track.js` (first page view per session sends `f:1`, `r` referrer host, `us/um/uc` utm); `handleVisitV39`, `recordSourceD1`; table `uv_day_sources(day, src, med, camp, ref, n)`; `GET /api/admin/sources?days=N`; admin card `#w-sources` and drill "sources" in `admin.html` | Live; admin shows **period totals only** |
| Unique/returning visitors per day | `uv_day_ids(day, id, n, ret, k, p)`, `uv_profile`, `uv_day_paths` | Live |
| Email send | `sendEmail()` in `_worker.js` (~3150): Resend (`RESEND_API_KEY`) or Cloudflare Email Sending; plain text only; every message must pass `assertInformational()` | Live. Resend free caps: sender enforces 90/day and 2,700/month, reserve 30/day and 300/month for site mail, sender budget 50/day |

Plus pricing in config: `payments.plusPrice 2.99`, label `$2.99/mo`; yearly $29.99 (see `pricing.html`, `subscription-terms.html`).

## 2. Priority order (impact vs effort)

| # | Item | Why it ranks here | Effort (estimate) | Depends on |
|---|---|---|---|---|
| 1 | **Admin: per-day visits by source/UTM** (item 6) | Data is already collected; only the read side is missing. Without it we cannot tie a day's traffic to a post or ad (Dec 1 and Dec 9 are unexplained). Smallest effort, unlocks measurement of everything below. | 1 to 1.5 dev-days (+0.5 to 1 optional landing-page table) | None |
| 2 | **Surface accounts and job alerts** (item 5) | Almost all code exists; hidden behind a person icon. Cheap, helps every later step. | 1 dev-day | None |
| 3 | **Save a roadmap + My roadmaps polish** (item 1) | Save button and page exist. Real fix is the sign-up hand-off that loses the save, and the prompt. Raises returning use. | 1.5 to 2 dev-days (+1.5 optional progress sync) | #2 helpful |
| 4 | **Email capture on roadmap pages** (item 2) | Only new list source for visitors who will not make an account; the first email is the roadmap itself. | 3 to 4 dev-days | Legal address (fact 3) for the "updates" option; sender out of test mode |
| 5 | **Weekly digest** (item 3) | Strongest repeat-use lever but needs a list (#4 and accounts), a sending budget and legal sign-off. | 4 to 6 dev-days | #4, PO Box, email volume plan, Charly OKs |
| 6 | **Renewal reminder emails for Plus** (item 4) | Config flip for cert/license reminders is tiny, but zero Plus subscribers (Dec 9) means little traffic effect. The billing notices our own Terms promise are a compliance task, not a growth task. | 0.5 to 1 dev-day (cert reminders) + 2 to 3 dev-days (billing notices) | Charly OK to clear `TEST_ONLY_EMAIL`; Stripe email check |

Total estimate: about 13 to 19 dev-days if built in this order. Items 1 and 2 can ship in the first 2 to 3 days.

**Things that are already built and only need to be switched on (all need Charly's explicit OK before turning on):**
- Sender out of test mode: clear `TEST_ONLY_EMAIL` on the alerts-sender Worker. Makes job alerts and reminders deliver to real confirmed subscribers.
- Cert/license reminder emails: `launch.reminderEmails: true` in `js/config.js`, built with `make_zip_v38.py --reminder-emails on`.
- Everything in item 1 (Save, My roadmaps) is already live. Verify with one real test account, no switch needed.

---

## 3. Item 6 (build first): admin per-day visits by source and UTM

**Goal.** Show, for each ET day, how many sessions came from each source, medium, campaign and referrer, so we can attribute spikes to a post, platform or ad.
**User story.** As the owner, I open Admin, pick Dec 9, and see which source/campaign sent the sessions that day.

**Today.** `sourcesReport(db, days)` in `_worker.js` (~3927) runs `SELECT src, med, camp, ref, SUM(n) ... GROUP BY src, med, camp, ref`, so the day column is dropped. `admin.html` (drill at ~line 459, card `#w-sources` ~line 591) calls `/api/admin/sources?days=N` and shows one table.

**Interim answer today (no code, read-only, for whoever has the Cloudflare login):**
```
npx wrangler d1 execute skillreceipt-accounts --remote --command "SELECT day, src, med, camp, ref, n FROM uv_day_sources WHERE day IN ('2026-12-01','2026-12-09') AND src <> '*' ORDER BY day, n DESC"
```
The `src='*'` row is the day's counted-session total. Rows are kept 120 days (`KEEP_DAYS`).

**Changes**
1. `sources-v39.js` section of `_worker.js` (`sourcesAdmin`, `sourcesReport`):
   - Add query params to `GET /api/admin/sources`: `by=day` (default stays the current response, so the existing card does not break), `from=YYYY-MM-DD&to=YYYY-MM-DD` (optional, instead of `days`), `format=csv`.
   - New query: `SELECT day, src, med, camp, ref, n FROM uv_day_sources WHERE day BETWEEN ?1 AND ?2 ORDER BY day DESC, n DESC` (cap 2,000 rows).
   - Response adds `daily: [{ day, total, rows: [{utm_source, utm_medium, utm_campaign, referrer, visits}] }]` where `total` is the `src='*'` row, and `untagged` = total minus sum of tagged rows.
2. `admin.html`: in the "sources" drill, add a **By day** view: table of days (rows) by top 8 sources (columns), a filter by `utm_campaign`, a "Direct or hidden" column, and a Download CSV link. Reuse existing `table()`, `num()`, `esc()` helpers; keep the date-range control (`rangeDays()`); allow picking a single day.
3. No schema change is needed for phase 1.

**Optional phase 2: landing page per source.** `uv_day_sources` has no path, so "which roadmap did Facebook visitors land on" is unanswerable. Add migration `0009_source_landing_v92.sql`:
```
CREATE TABLE IF NOT EXISTS uv_day_landing (
  day TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', camp TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, src, camp, path)
) WITHOUT ROWID;
```
Write one more upsert in `recordSourceD1` (path is already in the beacon body `p`, run through `sanitizePath`); count against `SOURCE_DAILY_CEILING`. Privacy: still only daily totals, no visitor id.

**Tagging convention (content team side, no dev work).** Posts already carry `utm_source=<platform>&utm_medium=social`. Add `utm_campaign=<post-id>` (for example `d1210-13-fb`, max 64 characters, `[a-z0-9_-]`) so every post is one row. `utm_content` is **not** stored; do not rely on it.

**Known limits to show in the UI copy:** counts are **sessions** (first page view per browser session), not unique people; facebook/instagram/tiktok in-app browsers often strip the referrer, so untagged traffic from them lands in "Direct or hidden"; bots and `sr_internal` visitors are excluded; cap 3,000 counted sessions per ET day. Admin Traffic (Cloudflare) uses UTC days; this view uses ET days.

**UI copy**
- Card title: "Visits by source, by day"
- Help text: "Sessions per day, grouped by where they came from. A session is counted once, on its first page. Tag every post link with utm_campaign so each post shows as its own row."
- Empty: "No tagged visits in this range."
- Column "Direct or hidden": "No referrer was sent. This includes in-app browsers."

**Acceptance criteria**
- `GET /api/admin/sources?by=day&from=2026-12-09&to=2026-12-09` returns that day's rows with `total` matching the `src='*'` row.
- Without `by=day` the response is byte-compatible with today's (existing admin card unchanged).
- Requires the same Cloudflare Access check as today (`verifyAccess`); unauthenticated returns 401/403.
- Days with no rows return `total: 0`, not an error. Missing table still returns `tableMissing: true`.
- CSV has a header row and one row per day/source combination.
- Test added next to `test/v39-p0.test.mjs`.

**Effort (estimate):** 1 to 1.5 dev-days; phase 2 adds 0.5 to 1.

---

## 4. Item 5: make accounts and job alerts visible

**Goal.** A visitor can see, from any page, that they can sign in, find saved roadmaps and turn on alerts.
**User story.** As a visitor who read one roadmap, I notice "Save" and "My roadmaps" without opening a menu.

**Today.** `js/v9-shell.js` `accountBtn()` (~line 157) renders only a person icon (`hdr9-signin` signed out; initials `hdr9-acct` signed in). `TOP` nav (~line 154) has Find jobs, Roadmaps, First job, Career paths, Make money yourself, Plus. "Your account" and "Email preferences" sit in the full-screen menu and footer (lines 188, 257). "Get job alerts for this" exists on roadmap pages only inside the hero bar in `js/v9-job.js`.

**Changes**
1. `js/v9-shell.js` `accountBtn()`: signed out, show a text button "Sign in" next to the icon (hidden under 480 px; icon stays). Signed in, show "My roadmaps" with a count badge from `A.user().saved.length`, linking to `href("account/roadmaps")`. Keep `aria-label`s.
2. `js/v9-shell.js` menu `GROUPS` (~line 188): under "Members" add "My roadmaps" ("Your saved steps and progress") and "Job alerts" ("Get an email when new federal openings match a role") above "Your account".
3. `js/v9-job.js` `actions()`: show a one-line card under the hero bar for signed-out visitors: "Save this roadmap and come back to it." with the Save button (reuse `[data-jsave]` handler). For signed-in visitors with 0 alerts, show "Get job alerts for this" **only when the roadmap has USAJOBS-matchable federal openings**; otherwise hide it (alerts are USAJOBS-only and an empty digest sends nothing).
4. Footer: `js/v9-shell.js` ~line 257 already lists Account and Email preferences; add "My roadmaps".
5. Account landing: `js/v9-account.js` overview, when `saved.length === 0`, point to "Find a roadmap" (`all-jobs`) as today; when alerts are off, show a "Turn on job alerts" card linking to `account/alerts`.
6. Cache-bust tokens on changed JS across HTML (see how v91 did it: `?v=20261210v91` in 208 files).

**UI copy** (plain tone; only roadmaps are called free; no job or income promises)
- Header, signed out: "Sign in"
- Header, signed in: "My roadmaps (3)"
- Menu: "My roadmaps / Your saved steps and progress"; "Job alerts / An email when new federal openings match a role you pick"
- Roadmap card, signed out: "Save this roadmap. Keep your steps and progress in one place. No password: we email you a sign-in link."
- Alert note: "Job alerts cover federal openings listed on USAJOBS. They don't cover every employer."

**Acceptance criteria**
- Signed out on `/roadmaps/<any>` and `/job?c=<SOC>`: "Sign in" is visible at 1280 px and 390 px.
- Signed in with N saved roadmaps: header shows N and links to `/account/roadmaps`.
- "Get job alerts for this" hidden when no federal match; shown otherwise.
- No new request on page load for signed-out visitors; no layout shift above the fold on mobile.
- Existing Playwright-style checks (`tests/`) still pass; add one test for each state.

**Effort (estimate):** 1 dev-day.

---

## 5. Item 1: save/bookmark a roadmap and "My roadmaps"

**Goal.** Visitors keep a roadmap and return to it; a save survives sign-up on any tab or device.
**User story.** "I tap Save on a roadmap while signed out, enter my email, open the link on my phone, and the roadmap is saved when I land."

**Already built.** Save button, sticky save bar, celebrate modal "Roadmap saved!", `saved_roadmaps` table (PK `user_id, item_key`; `code`, `variant`, `title`, `data`, `created_at`), `GET /api/account/me` returns `data.saved`, `PUT /api/account/data` replaces the `saved` section (limit 200), "My roadmaps" tab with progress rings and an Unsave button.

**Defects found in the code (fix these)**
1. **Pending save is lost after the email link.** `js/v9-job.js` `onSave()` stores the roadmap in `sessionStorage["sr_pending_save"]` and sends the visitor to `/start`. The sign-in link in the email opens `account.html#sr_login=...` in a **new tab or another device**, where sessionStorage is empty. `js/v12.js` `pending()` (~line 287) never finds it. The only path that survives is the onboarding job pick (`profile.job` -> inserted into `saved_roadmaps` in `verify`, `_worker.js` ~3445).
2. **Step progress is not synced.** Checkmarks are in `localStorage` (`sr-steps-<code>[-variant]`, `sr_steps_total`), and the account `saved` list holds no progress. On a second device the rings show 0%.
3. **`PUT saved` is a full replace.** Two devices saving at once can drop an item.
4. The signed-out prompt is a 900 ms toast then a redirect; it gives no reason or reassurance.

**Changes**
1. Carry the pending save in the sign-up request. `js/auth.js` `_body()` adds `pendingSave: {c, v, t, combo, skey}` (read from `localStorage["sr_pending_save"]`, written by `onSave()` in addition to sessionStorage; expire after 24 h). `_worker.js` `/account/magic-link` stores it in `meta` (it already runs `itemJson(meta)`; size limit 4,096). `/account/verify` inserts it into `saved_roadmaps` exactly like `profile.job` (reuse `idOk`, `clip`). For **existing** users signing in (`else` branch of `verify`), also apply a `pendingSave` stored in the `login_tokens.meta` (today meta is `{}` for existing users, so write it for both).
2. Return the visitor to the roadmap: add `next` (relative path only, validated against `^/(roadmaps|job)`) to the magic-link body and email link: `account.html#sr_login=<token>&next=/roadmaps/<slug>`. After `verify`, `js/auth.js` `init` redirects once to `next` and shows the "Roadmap saved" message.
3. Replace the toast+redirect in `onSave()` with a small modal (copy below). Keep the existing `/start` page as the full sign-up form; the modal posts to the same `A.magicLink` with `mode: "signup"` only if the visitor already agreed to terms there. If terms and age band are needed, send them to `/start?next=...` with the roadmap name shown at the top.
4. Add per-item (not whole-list) endpoints to avoid the replace race: `PUT /api/account/saved` `{c, v, t, combo, skey}` (upsert) and `DELETE /api/account/saved?key=<item_key>`; `js/auth.js` `sync()` uses them for saved changes. Keep `PUT /data` working.
5. Optional (+1.5 dev-days): sync checklist progress. New table:
```
CREATE TABLE IF NOT EXISTS roadmap_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  steps TEXT NOT NULL DEFAULT '{}',   -- {"1":true,"2":true}
  total INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_key)
);
```
Add it to the account export and to the delete list (`["saved_roadmaps","tracker_items","reminders","alert_subscriptions","sessions"]` in `/account/delete`, `_worker.js` ~3491). Migration `0009` (or `0010` if phase 2 of item 6 uses `0009`).
6. "My roadmaps" page (`js/v9-account.js` tab `roadmaps`, ~line 82): add "Last visited" and a "Continue" button to the first unfinished step. Sort by last updated.

**UI copy**
- Signed-out modal title: "Save this roadmap"
- Body: "Make an account with your email and we'll keep **{Job}** and your progress in one place. No password. We email you a sign-in link."
- Primary button: "Email me a sign-in link"; secondary: "Not now"
- Fine print: "By continuing you agree to the Terms and Privacy Policy. Plus is optional: $2.99/mo or $29.99/yr."
- After sign-up: "Saved. **{Job}** is in My roadmaps."
- Empty My roadmaps: "No saved roadmaps yet. Open any roadmap and tap Save."

**Acceptance criteria**
- Signed out, tap Save on `/roadmaps/<slug>`, request link, open the link in a **different browser profile**: the account exists, the roadmap is in My roadmaps, and the visitor lands back on the roadmap.
- Existing user repeating the above gets the save without duplicates (`INSERT OR IGNORE`).
- Saving or removing on device A does not remove an item saved on device B.
- Account export (`GET /api/account/export`) and delete cover any new table.
- `next` rejects absolute URLs and anything outside `/roadmaps` and `/job`.
- Existing tests `accounts-v37/v38` still pass; new tests for the cross-tab case.

**Effort (estimate):** 1.5 to 2 dev-days; +1.5 for progress sync.

---

## 6. Item 2: email capture on roadmap pages (consent, double opt-in, unsubscribe)

**Goal.** Let a visitor with no account get a roadmap by email, and optionally hear when that roadmap changes.
**User story.** "I'm on the electrician roadmap. I enter my email, confirm, and get the steps in my inbox."

**Email stack check.** Double opt-in is supported: `login_tokens` (token hash, `purpose`, `expires_at`; no CHECK constraint on `purpose`) plus `sendEmail()`; the alerts flow already works this way (`alerts_confirm`, 7-day expiry, confirm page at `account.html#sr_alerts_confirm=`). One-click unsubscribe headers exist (`unsubHeaders`). Suppression table `email_suppressions` exists. There is **no non-account subscriber table**; add one.

**Compliance split (important).**
- **A. "Email me this roadmap"**: a one-time email the person asked for, sent after confirmation. Transactional/relationship content. Allowed under today's policy with a new template kind.
- **B. "Tell me when this roadmap changes"**: recurring. Treat as a newsletter-class message: needs the commercial-email footer (postal address), consent text, and `email-consent.html` + `privacy.html` updated (both currently say newsletters are not offered). **Ship A first; ship B only after Charly provides the PO Box and OKs the policy text.**

**Data model (migration `0009_email_leads_v92.sql`, additive)**
```
CREATE TABLE IF NOT EXISTS email_leads (
  id            TEXT PRIMARY KEY,                 -- random 16-byte hex
  email         TEXT NOT NULL UNIQUE,             -- lower-cased
  status        TEXT NOT NULL CHECK (status IN ('pending','confirmed','unsubscribed')),
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,   -- set if they later create an account
  source_path   TEXT NOT NULL DEFAULT '',          -- page where they signed up, e.g. /roadmaps/electricians
  consent_ver   TEXT NOT NULL,                     -- version of the consent text shown
  consent_at    INTEGER NOT NULL,
  confirmed_at  INTEGER,
  unsub_at      INTEGER,
  last_sent_at  INTEGER,
  created_at    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS email_lead_topics (
  lead_id  TEXT NOT NULL REFERENCES email_leads(id) ON DELETE CASCADE,
  code     TEXT NOT NULL,                          -- O*NET code or combo key (same as saved_roadmaps.code)
  variant  TEXT,
  title    TEXT,
  kind     TEXT NOT NULL CHECK (kind IN ('send_once','updates')),
  sent_at  INTEGER,
  PRIMARY KEY (lead_id, code, kind)
);
CREATE INDEX IF NOT EXISTS email_leads_status ON email_leads (status, last_sent_at);
```
No IP or user agent stored (matches the privacy page). Confirmation tokens reuse `login_tokens` with `purpose='lead_confirm'`, `user_id` NULL, `meta` = `{"lead":"<id>"}`.

**Routes** (all under `/api/email`, so no `_routes.json` change; add to the `handleAccounts` router, `_worker.js` ~3760, or a sibling handler):
- `POST /api/email/lead` `{email, code, variant, title, updates:boolean, hp}` : `checkOrigin`, honeypot field `hp`, `validEmail`, per-email and per-IP `rateLimit` (reuse `rate_limits`, 1/min per email), skip if on `email_suppressions` with a reason other than `unsubscribe`. Always return the same generic message (do not reveal whether the address is already subscribed). Creates/refreshes the `pending` lead and sends the confirmation email.
- `POST /api/email/lead/confirm` `{token}` : like `/account/alerts/confirm`; sets `confirmed`, then queues the roadmap email. Front-end handler for `#sr_lead_confirm=<64 hex>` next to `sr_alerts_confirm` in `js/auth.js` `init()` (~line 213).
- Unsubscribe: extend `/api/email/unsubscribe` with `k=lead` and `l=<lead id>`; reuse `unsubscribeSig` (HMAC of `"unsub:" + id`). GET shows a button; POST unsubscribes. Add the same `List-Unsubscribe` + `List-Unsubscribe-Post` headers.
- Roadmap email send: do it **in the confirm request** (one email, no cron needed) through `sendEmail()`; no queue. If budget is exhausted (see `email_log` day count) show "We'll send it shortly" and let the sender cron retry (ref `lead:<id>:<code>`).

**Templates** (`email-templates-v37.js`, mirrored in `email-templates-v45.js`)
- `leadConfirmEmail({link, title})` kind `lead_confirm`.
- `roadmapEmail({title, steps[], url, unsubUrl})` kind `roadmap_email`: plain text, the roadmap's required steps in order (education, exams, licenses, experience, from the same data the page uses: `data/jobs.json` / `SR_JOBS`, `data/certs.js`), the BLS pay line with source, link back to the page. Links only to `skillreceipt.com` and the official source domains already allowed.
- Policy file `email-policy-v37.js`: add kinds `lead_confirm`, `roadmap_email` to the one-click-unsubscribe rule (`/^(alert_digest|reminder|followup)$/` regex), and allow `utm_source/utm_medium/utm_campaign` **only on skillreceipt.com links** for these kinds (today `AFFILIATE_RE` rejects any `utm_` parameter). Do not weaken the affiliate/shopping block. Keep the `UPSELL_RE` check; the template must not mention Plus.

**Front end** (`js/v9-job.js`, new function `capture(d)` called from `actions()` and again after the steps section; include on `roadmaps/*.html` and `/job` automatically because both load `v9-job.js`). Styles in `css/v9.css` (add `?v=` token).

**UI copy**
- Heading: "Take this roadmap with you"
- Field label: "Email address"; button: "Email me this roadmap"
- Checkbox (unchecked by default, shown only when B is enabled): "Also email me when the requirements for {Job} change. Only when they change. Unsubscribe any time."
- Under button: "We send one email to confirm it's you. Nothing else is sent until you click the link. See our Email policy and Privacy Policy."
- After submit: "Check your email and click the link. We'll send the roadmap right after."
- After confirm: "Confirmed. The {Job} roadmap is on its way."
- Confirmation email subject: "Confirm your email for the {Job} roadmap"
- Confirmation body: "Open this link within 7 days to confirm: {link}\n\nAfter you confirm we'll send the {Job} roadmap. If you didn't ask for this, ignore this email and nothing will be sent."
- Roadmap email subject: "Your {Job} roadmap from SkillReceipt"
- Roadmap email body footer: "SkillReceipt shows the official requirements. It does not issue certifications, and a roadmap does not guarantee a job or pay. Check each requirement with the issuing agency or board."
- Unsubscribe page: "Unsubscribe from SkillReceipt roadmap emails?" button "Unsubscribe"

**Acceptance criteria**
- Submit with a valid address: row `pending`, one confirmation email, generic response. Submit again within a minute: 429.
- Clicking the link sets `confirmed`, `confirmed_at`, sends exactly one roadmap email; repeat clicks send nothing (token single-use; `email_lead_topics.sent_at`).
- Unsubscribe via the email link and via one-click POST both set `unsubscribed`; no later send.
- Address on `email_suppressions` is never emailed.
- Honeypot, bad address, and cross-origin request are rejected with no email.
- A lead who later signs up (same email) gets `user_id` linked; their account page shows the same status.
- Account export/delete flows include leads for that email.
- Counted against the daily/monthly caps in `email_log`; no send when caps are hit.
- `email-consent.html` and `privacy.html` text updated before B ships (legal to review; "pending attorney review" banner stays).

**Effort (estimate):** 3 to 4 dev-days for A; +1 day for B once policy text is approved.

---

## 7. Item 3: weekly digest (saved roadmaps, new or updated roadmaps, one featured path), opt-in only

**Goal.** One weekly email that gives a reason to return.
**User story.** "Every Tuesday I get one short email about the roadmaps I saved, anything new or changed, and one path to look at."

**Hard blockers before build can ship (Charly decisions):**
1. **Postal address** for the footer (PO Box or business mailing address). `footer()` in `email-templates-v37.js` already prints `POSTAL_ADDRESS` if set; for a commercial digest make it **required** (fail closed if missing). Do not use the home address.
2. **Policy**: `email-consent.html` and `privacy.html` must stop saying "Field newsletters / updates: not offered" and describe the digest; legal review pending (their banner says pending attorney review).
3. **Volume and cost.** Resend free caps are enforced at 90/day and 2,700/month with 30/day reserved. A weekly digest to N subscribers needs about N/7 sends a day: **at about 150 subscribers the daily cap is reached**. Options: a paid email plan or Cloudflare Email Sending on Workers Paid (verify current prices and limits before choosing). **Any spend needs Charly's explicit OK.** Until then, cap the digest list or stagger sends by weekday.
4. **Sender out of test mode** (fact 4).

**Data model (migration `0010_digest_v92.sql`)**
```
ALTER TABLE users ADD COLUMN digest_opt_in INTEGER NOT NULL DEFAULT 0;      -- set only by an explicit toggle, never at sign-up default
ALTER TABLE users ADD COLUMN digest_confirmed_at INTEGER;
ALTER TABLE email_leads ADD COLUMN digest_opt_in INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS roadmap_changelog (       -- editorial log; there is no per-roadmap change history in the data today
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  code      TEXT NOT NULL,                           -- O*NET code
  variant   TEXT,
  kind      TEXT NOT NULL CHECK (kind IN ('new','updated')),
  summary   TEXT NOT NULL,                           -- one plain sentence, written by a person
  source_url TEXT,                                   -- official source for the change
  changed_on TEXT NOT NULL                           -- YYYY-MM-DD
);
CREATE TABLE IF NOT EXISTS digest_featured (         -- one featured path per ISO week
  week TEXT PRIMARY KEY,                             -- e.g. 2026-W51
  path_slug TEXT NOT NULL, headline TEXT NOT NULL, blurb TEXT NOT NULL
);
```
`roadmap_changelog` and `digest_featured` are filled by the content team through a small admin form or a checked-in JSON file `data/roadmap-changelog.json` that the sender reads; **do not auto-generate "updated" claims**. If a week has no changelog rows and no saved-roadmap news, send the featured path only, or skip the send.

**Sender** (`/workspace/skillreceipt-alerts-v45/src/sender.js`): add section 4 "weekly digest" after the existing sections, reusing its budget logic (`budget()`, `email_log` refs `digest:<uid>:<isoweek>` for idempotency, 25 per run). Selection: `users.digest_opt_in = 1 AND digest_confirmed_at IS NOT NULL` plus `email_leads` confirmed with `digest_opt_in = 1`, not in `email_suppressions`, not already sent this ISO week. Content per recipient: (a) up to 3 of their saved roadmaps that have a changelog row in the last 7 days, with the summary and source link; (b) up to 3 new roadmaps (`kind='new'`, last 14 days); (c) the week's featured path. Link every item to its roadmap page with `utm_source=email&utm_medium=email&utm_campaign=digest-<isoweek>` (`utm_content` is not stored) so item 6 shows per-week results.
Template `weeklyDigestEmail(env, {saved, news, featured, manageUrl, unsubUrl})` in both template files, kind `weekly_digest`, with `unsubHeaders`. Policy: new kind allowed utm on own-domain links; still no affiliate links, coupons or Plus upsell in the body; a plain footer line may say "SkillReceipt Plus is optional" only if legal approves (default: omit).

**Opt-in UI**
- Account > Email preferences (`js/v9-account.js` alerts tab): new switch "Weekly roadmap email". Turning it on sends a **confirmation email** (reuse the `alerts_confirm` pattern, purpose `digest_confirm`); no digest goes out until confirmed.
- Email capture form (item 2): second checkbox for non-account visitors (unchecked).
- Unsubscribe: `k=digest` on `/api/email/unsubscribe`; link in every email plus `List-Unsubscribe` one-click headers.

**UI copy**
- Switch label: "Weekly roadmap email" Help: "One email a week with your saved roadmaps, any roadmaps we added or changed, and one path to look at. Unsubscribe any time."
- Confirmation email subject: "Confirm your weekly SkillReceipt email"
- Digest subject (rotates): "{n} roadmap updates and one path to look at" or "This week on SkillReceipt: {featured headline}"
- Body structure: "Your saved roadmaps" / "New and updated" / "One path to look at" / footer "You're getting this because you turned on the weekly roadmap email. Unsubscribe (one click): {url}. SkillReceipt, {postal address}."
- Never write "free" next to anything except roadmaps; never write pay or job promises; pay figures only with the BLS source.

**Acceptance criteria**
- No digest is sent to an unconfirmed address, an unsubscribed address, or a suppressed address.
- One digest per recipient per ISO week even if the cron runs hourly (`email_log` ref unique index).
- Daily and monthly caps are respected; leftover recipients roll to the next run.
- Digest with no content for a recipient is skipped, not sent empty.
- Every link is on `skillreceipt.com` or an official source domain; utm only on own-domain links.
- Missing `POSTAL_ADDRESS` blocks the send (fail closed).
- `DRY_RUN=true` renders and logs counts without sending (existing sender behavior).
- Unit tests for template, policy, idempotency and caps (extend `test/email-v37.test.mjs` and the v45 sender tests).

**Effort (estimate):** 4 to 6 dev-days after item 2 (template + policy 1, data and admin input 1, sender 1.5, opt-in UI and confirm 1, tests 1 to 1.5).

---

## 8. Item 4: renewal reminder emails (cert/license) and Plus billing notices

Two different things share the word "renewal". Both are covered.

### 8a. Cert/license renewal reminders (Plus feature): exists, switched off
**What exists.** `reminders` table (id, title, `due_date`, JSON data with lead days), Plus-only Renewal Radar page (`reminders.html`, `js/reminders.js`), `.ics` export (`/api/account/reminders.ics`), per-user switch `alert_subscriptions.reminder_emails`, sender section 1 (`reminder`, Plus only, within the lead window, idempotent ref `rem:<uid>:<id>:<due>:<lead>` kept 400 days) and section 2 (tracker follow-ups), template `reminderEmail` with one-click unsubscribe (`k=reminders`).
**What is off.** `launch.reminderEmails: false` in `js/config.js` (hides the opt-in checkbox in `js/v9-account.js` lines ~182, 224, and the "Coming soon" badge logic in `js/plus65.js`). The sender is in test mode (fact 4).
**To switch on:** (1) Charly OK; (2) set `reminderEmails: true` (build flag `make_zip_v38.py --reminder-emails on`) and bump cache tokens; (3) clear `TEST_ONLY_EMAIL` (same OK) after one real-address test; (4) confirm `POSTAL_ADDRESS`-free reminder wording still passes policy (it does today).
**Copy check:** existing subject "Reminder: {title} is due {date}" and body "Check the official renewal requirements before the date." are fine (no promise). The checkbox copy is "Also email me when each renewal is coming up" (`v9-account.js`); keep.
**Acceptance:** a Plus test user with a reminder due in the lead window and the switch on gets exactly one email; a free user gets none (`reminder_not_plus` skip); unsubscribe turns off only reminders; `.ics` still works.
**Effort (estimate):** 0.5 to 1 dev-day including a real send test.

### 8b. Billing notices for Plus ($2.99/mo or $29.99/yr, auto-renews until cancelled)
**What the site's own Terms promise (`subscription-terms.html`, last updated Dec 3, 2026, "pending attorney review").** These are commitments we must be able to meet:
- Once a year an **annual reminder** to every active subscriber with plan, price, billing frequency and how to cancel (section 6).
- A **reminder 3 to 21 days before** any trial or promo longer than 31 days ends (section 3; we currently offer no trial).
- **30-day advance email** for any price or tax increase, with the new amount, date and a cancel link (section 4).
- **Email when a payment fails** (retry up to 14 days) and an **email confirming cancellation** (sections 5 and 7).
- Keep auto-renewal **consent records** at least 3 years (or 1 year after the subscription ends, whichever is longer) (section 9).
**Legal basis (from `/workspace/skillreceipt-legal/compliance-memo.md`, Nov 22, 2026; not legal advice, lawyer review pending):** ROSCA (clear disclosure, express consent, simple cancel); California ARL as amended by AB 2863 (annual reminders, retainable acknowledgment with how to cancel, consent records, notices before trial/promo end); Florida §501.165 (30 to 60 day pre-renewal notice applies to terms of 12 months or more, so plausibly the yearly plan; monthly uncertain); New York GBL §527-a; Minnesota §325G.56 to .60. The memo's action list tells the developer to build the annual reminder, trial-ending and price-change emails and consent logging. The FTC click-to-cancel rule was vacated in July 2025; the 1973 prenotification rule was restored Feb 2026 (see memo).
**What exists in code.** Nothing sends these. The Stripe webhook (`_worker.js` ~399-480) only writes entitlements into `ENTITLEMENTS_KV` key `ent:<email>` (`customer.subscription.created/updated/deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`); no emails. `email_log` kinds list has `account_notice` only. No subscription-start date or consent log table exists in D1.
**Two ways to meet it (pick with Charly; both need a human to confirm in the Stripe Dashboard, which I did not do):**
1. **Use Stripe's built-in customer emails** where they cover the promise (receipts, failed-payment, upcoming-renewal reminders, cancellation), and build only what Stripe does not cover. Changing Stripe settings needs Charly's OK. Not verified.
2. **Build our own notices** in the sender: new table
```
CREATE TABLE IF NOT EXISTS plus_billing (            -- migration 0010 or 0011
  stripe_sub_id   TEXT PRIMARY KEY,
  email           TEXT NOT NULL,
  plan            TEXT NOT NULL CHECK (plan IN ('monthly','yearly')),
  amount_cents    INTEGER NOT NULL,
  started_at      INTEGER NOT NULL,
  period_end      INTEGER,
  status          TEXT NOT NULL,
  consent_at      INTEGER,                           -- auto-renew consent timestamp (from checkout)
  consent_terms   TEXT,                              -- terms version
  last_annual_notice_at INTEGER,
  last_billing_notice TEXT
);
```
filled from the existing webhook events (`invoice.paid` for `started_at`/`period_end`), with sender section 5 "billing notices": annual reminder (sent within 30 days of each yearly anniversary of `started_at`, once per year, ref `ann:<sub>:<year>`), renewal notice for **yearly** plans 30 to 45 days before `period_end`, plus on-demand templates for price-change and trial-ending. New template kind `billing_notice` that is **exempt from `UPSELL_RE`** (it must say "Plus" and the price) but keeps the link allow-list and one-click-unsubscribe-not-required (transactional; still include "how to cancel" and the Stripe portal link).
**Copy (annual reminder):** Subject "Your SkillReceipt Plus plan: renewal details". Body: "Plan: Plus ({monthly|yearly}). Price: ${2.99|29.99} per {month|year}, plus any tax. It renews automatically until you cancel. Next charge: {date}. To cancel, open Account > Plan > Manage billing, or reply \"Cancel Plus\" to hello@skillreceipt.com. You keep Plus until the end of the period you've paid for."
**Acceptance:** Stripe test-mode subscription (monthly and yearly) produces the right notice on the right date in a time-travelled test; no notice for cancelled or expired subs; each notice sent once (ref unique); consent timestamp stored at checkout; a failed-payment event produces the promised email (ours or Stripe's, documented which).
**Effort (estimate):** 2 to 3 dev-days for option 2; about 0.5 day (documentation and tests) for option 1.
**Timing:** Plus subscribers were 0 on Dec 9, so nothing is overdue, but the failed-payment and cancellation emails and consent record must exist **before the first subscriber**, and the annual reminder before any subscriber reaches 12 months.

---

## 9. Cross-cutting requirements

- **Privacy and consent.** Cookie/consent banner is v91 (`cookies-v91`). Source counting and visit counting run without Analytics consent today (same class as `/api/visit`); keep that. New tables store no IP or user agent. Update `privacy.html` ("Information we collect", retention table) for `email_leads`, digest and `plus_billing`; keep the "pending attorney review" banners.
- **Deletion and export.** Every new per-user table goes into `/account/export` and the `/account/delete` list (`_worker.js` ~3491) and the leads table is keyed by email for a request without an account.
- **Anti-abuse.** Honeypot + per-email and per-IP rate limits on every public form; never reveal whether an email is already subscribed.
- **Brand and copy rules for any new UI or email text:** plain, confident tone; name is "SkillReceipt"; only roadmaps are called free; Plus is $2.99/mo or $29.99/yr and auto-renews; no promise of jobs, pay or results; no mention of any outside organization; do not state an occupation count or "every job"; SkillReceipt does not issue certifications. Colors: SkillReceipt Blue #004FCB, navy #002970, ink #2D2D2D, off-white #F7F6F5, font Noto Sans.
- **Existing copy to review with Charly:** the site calls the account itself "free" in several places ("Create a free account", "Free account" in the menu). That is accurate (no charge), but it conflicts with the rule that only roadmaps are called free, so decide wording before the new modal ships. This spec avoids "free" except for roadmaps.
- **Deploy.** Preview first (the project's pattern is a preview zip, screenshots, Charly's OK in his own words, then Pages upload). Migrations are additive and run once with `wrangler d1 execute skillreceipt-accounts --remote --file=...`. Nothing here should be deployed without Charly's approval.

## 10. Measurement (so we know whether this worked)

Targets are proposals, not forecasts:
- Returning-visitor share from `uv_day_ids.ret`: about 4% now (17 returning visitor-days across Nov 27 to Dec 9 per the admin screenshot in the 100-a-day plan) -> propose 10% within 6 weeks of items 1, 2 and 5 shipping.
- Saves per 100 roadmap visitors (new CTA event `roadmap_save`; `sr-track.js` already has a `cta()` helper; add events `save_click`, `lead_submit`, `lead_confirm`, `digest_open_toggle`).
- Lead confirmation rate (confirmed / submitted), digest unsubscribe rate, and sessions per `utm_campaign=digest-<week>` from item 6.

## 11. Open decisions for Charly
1. OK to hand the code to the developer (push to the empty GitHub repo, or send the zip + `unlock-worker` and `alerts-v45` source folders)? Not done.
2. Postal address for commercial email (PO Box or business address, not the home address).
3. OK to clear `TEST_ONLY_EMAIL` so real subscribers get alerts and reminders, after a real-address test.
4. OK to switch on cert/license reminder emails (`launch.reminderEmails`).
5. Email volume plan if the list passes about 150 weekly recipients (paid plan = spend, needs his OK).
6. Billing notices: use Stripe's built-in emails, or build ours. Stripe Dashboard check needs him or his OK.
7. Wording of "free account" on the site.
