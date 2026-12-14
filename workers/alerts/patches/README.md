# v45 patches (not applied)

Do not apply these to `/workspace/skillreceipt-referrals/site` while the v44 Web Analytics work is in flight. Merge after that lands, then rebuild the Pages zip.

## 1. `accounts-v38-plus-save-check.patch`

Apply to `skillreceipt-v20-plus-tools/unlock-worker/src/accounts-v38.js` (original import paths). Then rebuild Pages `_worker.js` with the existing make_zip script so the save-time Plus check is in the site Worker.

A full patched copy with the same original import paths is `accounts-v38.patched.js`. `accounts-v38.js` in this folder is a test-only copy with import paths rewritten for the v45 test tree; do not copy that one into unlock-worker.

Free (non-Plus, non-comp) accounts that POST `freq=daily` or `interns=true` are silently coerced to `weekly` / `interns=0`. Paid Plus, `users.comp_until` in the future, and `users.comp_lifetime` can save both.

## 2. `site-intern-alerts.patch`

Against `/workspace/skillreceipt-referrals/site` as of 2026-12-01 11:13 AM ET. Three files:

- `js/v9-account.js` — intern checkbox copy now says federal internships and Pathways roles from USAJOBS, and that private-sector internships and apprenticeships are not included. The account checkbox itself has no “Coming soon” pill today.
- `js/v9-pages.js` — same coverage wording on the Plus feature card.
- `js/config.js` — adds `"interns"` to `launch.plusReady`, which is what removes the “Coming soon” badge from the Plus-page intern card.

**Zip-script warning:** `make_zip_v44.py` (and v42/v43) will refuse to build if source `config.js` has any plusReady other than `["guides", "noads", "tracker"]`. Do not apply the config.js hunk to the source tree until the zip script is updated. Recommended: keep source plusReady unchanged, and inject `"interns"` at zip time the same way `--alert-emails on` flips `alertEmails`, for example:

```python
# after the existing plusReady check, and only when Charly has approved the screenshots
if a.intern_alerts == "on":
    cfg = cfg.replace('plusReady: ["guides", "noads", "tracker"]',
                      'plusReady: ["guides", "noads", "tracker", "interns"]', 1)
```

The wording hunks for v9-account.js and v9-pages.js are safe to merge into source whenever convenient; they do not take the badge off by themselves.
