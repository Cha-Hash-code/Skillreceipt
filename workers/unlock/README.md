# SkillReceipt Plus Unlock Worker (Preview Only — Not Deployed)

Minimal Cloudflare Worker + KV backend to verify Stripe Payment Link purchases and unlock SkillReceipt Plus in the browser without building a full database or account server.

## How it works

1. **Stripe Webhook (`POST /stripe/webhook`)**: Verifies the `Stripe-Signature` header (`HMAC-SHA256` with `STRIPE_WEBHOOK_SECRET`), deduplicates events (`evt:<id>`), and writes the buyer's entitlement (`ent:<email>`) plus customer mapping (`cust:<customerId>`) to `ENTITLEMENTS_KV`.
   - Subscriptions (`monthly` / `yearly`): active until `current_period_end`, updated on `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_failed`.
   - 1-Year Pass (`pass`): active for 365 days on `checkout.session.completed` / `checkout.session.async_payment_succeeded`; revoked on full `charge.refunded`.
2. **Immediate Post-Checkout Claim (`POST /plus/claim-session`)** *(optional, requires `STRIPE_SECRET_KEY`)*: When Stripe redirects to `thanks.html?session_id={CHECKOUT_SESSION_ID}`, `thanks.html` sends the session ID here. The Worker verifies `payment_status === "paid"` directly with Stripe, writes KV, marks the session single-claimed (`claimed:<sessionId>`), and returns a signed Plus entitlement token.
3. **Email Magic Link (`POST /plus/magic-link` + `POST /plus/verify-magic`)**: On any device or browser, the buyer enters the email they used at Stripe checkout. If an active entitlement exists in KV (or via optional Stripe API lookup if `STRIPE_SECRET_KEY` is set), the Worker stores a 15-minute single-use token hash in KV and emails a link to `thanks.html#plus_magic=<token>`. Exchanging it returns a signed Plus entitlement token (`HMAC-SHA256` via `ENTITLEMENT_SIGNING_SECRET`).
4. **Live Status Check (`GET /plus/status`)**: The browser sends `Authorization: Bearer <token>`. The Worker verifies the HMAC signature and checks `ENTITLEMENTS_KV` so cancellations or refunds take effect right away.
5. **Direct Portal Session (`POST /plus/portal`)** *(optional, requires `STRIPE_SECRET_KEY`)*: Creates a one-click Stripe Customer Portal session for an authenticated Plus member.

## Required Cloudflare & Stripe Setup (When Ready to Go Live)

### 1. Cloudflare Worker & KV
- Create a KV namespace (`wrangler kv namespace create ENTITLEMENTS_KV`) and put its `id` and `preview_id` into `wrangler.jsonc`.
- Set non-secret vars in `wrangler.jsonc`:
  - `ALLOWED_ORIGIN`: `https://skillreceipt.com`
  - `SITE_URL`: `https://skillreceipt.com`
  - `FROM_EMAIL`: `SkillReceipt <hello@skillreceipt.com>`
  - `ALLOW_DEV_MAGIC_LINK`: `"false"` (must stay `"false"` in production)
- Set Worker secrets via `wrangler secret put <NAME>` (never commit secrets to `js/config.js` or `wrangler.jsonc`):
  - `STRIPE_WEBHOOK_SECRET` — signing secret (`whsec_...`) from Stripe Dashboard → Developers → Webhooks
  - `ENTITLEMENT_SIGNING_SECRET` — random 32+ byte secret (`openssl rand -hex 32`)
  - `RESEND_API_KEY` — API key for sending magic-link emails (or swap `sendMagicLinkEmail` for your mail provider)
  - `STRIPE_SECRET_KEY` *(optional, recommended)* — Stripe **restricted key** (`rk_live_...` or `rk_test_...`) with read access to Checkout Sessions, Customers, Subscriptions, and write access to Billing Portal Sessions

### 2. Stripe Webhook Events
Point a Stripe webhook endpoint at `https://<your-worker-url>/stripe/webhook` and subscribe to:
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`
- `charge.refunded`

### 3. Site Config (`js/config.js`)
Set `payments.stripe.unlockApiUrl` to your deployed Worker URL (for example `"https://api.skillreceipt.com"`). Leave it `""` while the site is purely static.

## Local Testing

Run the automated test suite (no Wrangler or network required; simulates KV + signed Stripe test events):

```sh
npm test
```

Run a local HTTP server (simulates KV in memory on `http://127.0.0.1:8787`, or use `npx wrangler dev` when Wrangler is installed):

```sh
node dev-server.mjs
```

If using Stripe CLI locally:

```sh
stripe listen --forward-to http://127.0.0.1:8787/stripe/webhook
```

## Remaining Limitations

- **Client-side JS assets are still public:** Until Plus content (`data/money-guides.js` `SR_MONEY_MEMBERS`, newsletters, and alerts) is moved behind authenticated Worker endpoints, a technical user with DevTools could read static bundles or tamper with `localStorage` locally. The Worker guarantees real payment verification, magic-link ownership checks, and server-side revocation for anything verified against `/plus/status` or future gated endpoints.
- **Account sync:** Magic-link Plus unlock works independently of the demo localStorage accounts; saved resumes/roadmaps still stay local until Supabase Auth/DB is turned on.
