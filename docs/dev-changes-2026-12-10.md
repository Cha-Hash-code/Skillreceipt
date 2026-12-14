# SkillReceipt dev changes, Dec 10, 2026 (ET)

Approved by Charly on Dec 10 at 4:37 PM ET ("You have my Ok for all of it"). The approval is logged in approvals-log.md.

Work folder: `/workspace/sr-dev-return-visits-1210/` (site = v91 plus these changes, called v93).

## 1. GitHub handoff
- Repo: https://github.com/Cha-Hash-code/Skillreceipt (public). Layout: `site/`, `workers/unlock/`, `workers/alerts/`, `workers/pages-billing/`, `docs/`.
- Secret scan covered Stripe, Resend, GitHub, AWS and Slack key patterns, whsec, private keys, bearer tokens, .env, .dev.vars, EIN-like numbers, addresses and passwords.
  - Found: no real keys or secrets. Only test fixtures and `.dev.vars.example` placeholders.
  - Redacted in the repo copy only: Charly's personal admin email default (now `admin@example.invalid`), the Cloudflare account ID in admin.html dashboard links, and the Web Analytics beacon token in sr-track.js (now a placeholder).
  - The site footers show only "Clermont, Florida, USA", which is already public.
- Added a `.gitignore`.
- 102 binary assets aren't pushed because the connector carries text only. They are listed with sha256 in `docs/binary-assets.md` and are in the deploy zip.

## 2. Real reminder emails
- `site/js/config.js`: `reminderEmails: true`, build `v93`.
- `TEST_ONLY_EMAIL` is a Cloudflare variable on the `skillreceipt-alerts-sender` Worker. It has to be deleted in the dashboard.

## 3. Plus billing emails
- Pages `_worker.js` adds the `__srBilling92` module.
  - After the existing Stripe webhook handler verifies an event, the module sends a cancellation confirmation and a failed-payment notice.
  - It keeps the new D1 table `plus_billing` up to date.
  - It adds an Access-protected price-change notice route `/api/admin/billing/price-notice`. That route is a dry run by default, only accepts increases, and only with at least 30 days' notice.
- Alerts sender: `billing-annual-v92.js` sends the yearly plan/price/billing/cancel reminder (Terms §6). Yearly plans get it 45 days before renewal. Monthly plans get it once per subscription year.
- Wording follows subscription-terms §4–§7: $2.99/mo or $29.99/yr, auto-renews, cancel anytime.
- Kill switch: `BILLING_EMAILS_OFF=true`. All billing mail counts toward the 90/day ceiling.
- No Stripe change was needed. The existing webhook endpoint already sends the needed events.
- Migration: `0009_plus_billing_v92.sql`.
- Tests: Pages billing 8/8. The sender build passes all tests; its sha256 is 75fc515f…a864ad.

## 4. "Free" wording
- 28 copy edits in 12 JS files:
  - "Create a free account" → "Create an account".
  - "Free account/plan" → "Core account/plan".
  - "Get started free" → "Sign in to save roadmaps".
  - Some "Free ·" labels removed.
- Cache tokens `?v=20261210v93` (1,691 occurrences in 206 HTML files).
- Left for review:
  - Legal pages: privacy "Inactive free accounts"; subscription-terms "Your free account…" and "returns to free".
  - The referral "Plus free" reward, "free preview", and the "Free" pricing card label.

## Deploy artifact
- `zips/skillreceipt-upload-v93-return-visits-on-v91.zip`: 978 files, 18,404,107 bytes, sha256 91dd9f0f8550c938ad59fa6e81b4344abce0a0b4067a0e04caac8ef7ffb9dc1f.
- This build doesn't include another agent's TradesmanCE v92 work in `/workspace/skillreceipt-site-v92`. Merge before deploying whichever goes second.

## Not done (needs a Cloudflare login or browser)
Nothing is live. wrangler isn't authenticated and the Cloudflare connector needs sign-in. These steps are in README "Deploy":
1. D1 migration 0009.
2. Pages upload.
3. Sender paste.
4. Delete `TEST_ONLY_EMAIL`.

