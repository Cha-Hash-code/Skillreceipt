# SkillReceipt

Source handoff for skillreceipt.com, Dec 10, 2026. The site is a Cloudflare Pages project with a Pages `_worker.js`, plus a separate alerts sender Worker.

## Layout

| Path | What it is |
|---|---|
| `site/` | The Pages build (v93 = v91 plus the Dec 10 changes). Upload this folder. `site/_worker.js` is the bundled server code. |
| `workers/unlock/` | Source modules and tests that the Pages `_worker.js` was bundled from, plus D1 migrations (`migrations/0002`–`0005`, `0009`). |
| `workers/alerts/` | The `skillreceipt-alerts-sender` Worker (cron `17 * * * *`). `python3 build_sender.py` runs the tests and writes `deploy/skillreceipt-alerts-sender.js`. |
| `workers/pages-billing/` | The Plus billing-notice module that is inlined into `site/_worker.js`, its tests, and `apply_v93.py` (the script that turned v91 into v93). |
| `docs/` | Developer spec for return visits, Dec 10 change notes, and the list of binary assets. |

## Not in this repo

- **Secrets.** Set them in Cloudflare as secrets, never in files: `STRIPE_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `ENTITLEMENT_SIGNING_SECRET`, `RESEND_API_KEY` (or the Cloudflare email binding), Access settings (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`) and `ADMIN_EMAILS`. See `workers/unlock/.dev.vars.example` for local dev.
- **Binary assets** (images, video, font, icon). See `docs/binary-assets.md` and copy them in before you deploy from this repo.
- **Placeholders to fill before deploying from this repo:** `REPLACE_WITH_WEB_ANALYTICS_SITE_TOKEN` in `site/js/sr-track.js`, and the `admin@example.invalid` default in `site/_worker.js` (or set `ADMIN_EMAILS`). The Cloudflare dashboard links in `site/admin.html` no longer include the account ID.

## Deploy (Cloudflare dashboard, no paid plan changes)

1. **D1 migration.** Open the D1 database `skillreceipt-accounts` and run `workers/unlock/migrations/0009_plus_billing_v92.sql` in the Console. It only creates the `plus_billing` table and its indexes. Run this before step 2.
2. **Pages.** Open Pages project `skillreceipt`, choose Create deployment, then Production, and upload the `site/` folder (or the matching zip). Check the live `/js/config.js` shows `version: "v93"` and `reminderEmails: true`.
3. **Alerts sender.** Open Worker `skillreceipt-alerts-sender`, then Edit code. Paste `workers/alerts/deploy/skillreceipt-alerts-sender.js` and deploy it. Keep the cron trigger.
4. **Real emails.** On the same Worker, open Settings, then Variables, and delete `TEST_ONLY_EMAIL`. Also make sure `DRY_RUN` is not `true`.
5. **Kill switch.** Set `BILLING_EMAILS_OFF=true` on the Pages project or the sender to stop billing notices without a redeploy.

The Stripe webhook does not change. The existing endpoint already sends `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed` and `invoice.paid` to `/api/stripe/webhook`.

## Tests

```
node --test workers/pages-billing/billing92.test.mjs
cd workers/unlock && npm test
cd workers/alerts && python3 build_sender.py
```

Some alerts tests read fixtures by absolute box path (`/workspace/...`). Update those paths if a test cannot find a file.

## Email limits

All mail shares the sender's hard ceilings: 90 per day and 2,700 per month. Billing notices count against the same daily ceiling.
