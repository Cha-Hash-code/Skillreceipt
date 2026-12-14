/* SkillReceipt runtime config (v9). Edit this one file to go live; see handoff/AUTH_SETUP.md,
   handoff/PAYMENTS_SETUP.md and handoff/EMAIL_SETUP.md. Nothing secret belongs here: the Supabase
   anon key, the PayPal client ID and the PayPal plan ID are public by design. Never put the PayPal
   client SECRET, a webhook ID used for verification, or a Supabase service-role key in this file.

   Stripe Payment Links: payments.mode is "live" (real charges). In v23 launch.publicPlus is true, so
   Plus pricing and checkout are public. The preview zip (make_zip_v23.py --variant preview) only sets
   SR_BUILD.plusPreview = true, which adds a small "preview deployment" banner. Do not put Stripe secret keys in this file. */
window.SR_BUILD = { version: "v93", plusPreview: false };
window.SR_CONFIG = {
  /* Public URL used in referral links. Leave empty to use the address the page was opened from. */
  publicUrl: "",

  /* Launch visibility gates. publicPlus false hides Plus everywhere (v19 behavior); true shows it (v23). */
  launch: {
    publicAccounts: true,
    publicPlus: true,   /* v23: Plus pricing and Stripe checkout are public (approved by Charly) */
    publicSuggestions: false,
    publicReferrals: true,
    /* v38: a Plus feature loses its "Coming soon" badge only when it truly works end to end (Charly's rule).
       Ready now with member accounts: guides, no ads, and the application tracker (synced to your account).
       Certification & license reminders lose the badge only together with reminderEmails = true, i.e. in the same
       release that turns on the alerts-sender Worker (make_zip_v38.py --reminder-emails on). alertEmails stays false
       (job-alert badge kept) until Charly approves after a real digest run. */
    plusReady: ["guides", "noads", "tracker", "interns"],
    alertEmails: true,
    reminderEmails: true
  },

  auth: {
    /* "demo" = accounts live only in this browser (localStorage, passwords hashed with WebCrypto PBKDF2).
       "cloudflare" = v37 real accounts: passwordless email link + Cloudflare D1 through /api/account (handoff/ACCOUNTS_V37.md).
                      Also needs launch.publicAccounts true and, on the server, ACCOUNTS_ENABLED="true" + the ACCOUNTS_DB binding.
       "supabase" = older plan (Supabase Auth), kept for reference; not used. */
    provider: "cloudflare",
    accountsApi: "/api/account",
    supabaseUrl: "",          /* e.g. "https://YOUR-PROJECT.supabase.co" */
    supabaseAnonKey: "",      /* the project's public anon key */
    /* Supabase provider ids: google, apple, azure (Microsoft), linkedin_oidc */
    oauth: ["google", "apple", "azure", "linkedin_oidc"],
    redirectPath: "account.html"
  },

  payments: {
    /* Plus billing uses Stripe-hosted Payment Links (no card form on this site).
       "test" = sandbox Payment Links (test cards only, no real charge).
       "live" = live Payment Links (real charges) — live URLs are filled in; flip mode only after approval.
       "demo" = old in-browser preview, no processor call. */
    provider: "stripe",
    mode: "live",
    plusPrice: 2.99,
    plusPriceLabel: "$2.99/mo",
    yearlyPrice: 29.99,
    yearlyPriceLabel: "$29.99/yr",
    passPrice: 29.99,
    passPriceLabel: "$29.99 one-time",
    plusPriceNote: "Launch price",
    stripe: {
      /* Same-origin unlock API served by the Pages advanced-mode _worker.js (/api/*). Set to "" to hide all unlock UI. */
      unlockApiUrl: "/api",
      /* Email sign-in links need an email sender (Cloudflare Email Sending on Workers Paid, or Resend). Off until one is set up. */
      magicLink: false,
      successUrl: "https://skillreceipt.com/thanks.html",
      cancelUrl: "https://skillreceipt.com/pricing.html",
      /* Payment Links have no cancel_url setting. cancelUrl is where we send people who leave checkout. */
      /* Top-level IDs/URLs below are the TEST catalog (used while payments.mode is "test"). */
      portalLoginUrl: "https://billing.stripe.com/p/login/test_28EfZj78eePE7co2fV7N600",
      portalConfigId: "bpc_1UfrJlRtzJByADQxxyLitqkb",
      productId: "prod_VhFoB0bMizabut",
      priceIds: {
        monthly: "price_1UfrJORtzJByADQx9kuS1uis",
        yearly: "price_1UfrJPRtzJByADQxn1D1mwAA",
        pass: "price_1UfrJQRtzJByADQxzYqkQCCD"
      },
      linkIds: {
        monthly: "plink_1UfrKARtzJByADQxuPLnom0A",
        yearly: "plink_1UfrKDRtzJByADQxjBoMucdz",
        pass: "plink_1UfrJzRtzJByADQxevXxj5Px"
      },
      portalLoginUrls: {
        test: "https://billing.stripe.com/p/login/test_28EfZj78eePE7co2fV7N600",
        live: "https://billing.stripe.com/p/login/28E8wReAQcyJ6LW7im8g000"
      },
      live: {
        accountId: "acct_1UfrCPRun1ze3YL2",
        portalLoginUrl: "https://billing.stripe.com/p/login/28E8wReAQcyJ6LW7im8g000",
        portalConfigId: "bpc_1UfsqpRun1ze3YL2RoIk69GJ",
        productId: "prod_VhHPwqjp0JnmSI",
        priceIds: {
          monthly: "price_1UfsqeRun1ze3YL2TsqkcdW2",
          yearly: "price_1UfsqfRun1ze3YL2zgFTS2WK",
          pass: "price_1UfsqfRun1ze3YL2Sm7hJx0d"
        },
        linkIds: {
          monthly: "plink_1UfsqlRun1ze3YL24xXLIpcP",
          yearly: "plink_1UfsqmRun1ze3YL2DFds0co0",
          pass: "plink_1UfsqnRun1ze3YL2hBrzl1Q5"
        }
      },
      links: {
        test: {
          monthly: "https://buy.stripe.com/test_9B628t9gmdLA9kwaMr7N601",
          yearly: "https://buy.stripe.com/test_7sY8wRcsy4b0dAM7Af7N602",
          pass: "https://buy.stripe.com/test_28EfZj78eePE7co2fV7N600"
        },
        live: {
          monthly: "https://buy.stripe.com/28E8wReAQcyJ6LW7im8g000",
          yearly: "https://buy.stripe.com/6oU14pdwMaqB1rCbyC8g001",
          pass: "https://buy.stripe.com/8x2aEZ64kfKV0nybyC8g002"
        }
      }
    },
    paypal: {
      env: "sandbox",
      clientId: "",
      planId: "",
      currency: "USD",
      activateEndpoint: "",
      cancelEndpoint: "",
      manageUrl: "https://www.paypal.com/myaccount/autopay/"
    },
    methods: {
      card:      { on: true, rail: "stripe",      recurring: true },
      applepay:  { on: true, rail: "stripe",      recurring: true },
      googlepay: { on: true, rail: "stripe",      recurring: true },
      paypal:    { on: false, rail: "paypal",     recurring: true },
      venmo:     { on: false, rail: "paypal",     recurring: true },
      cashapp:   { on: true, rail: "stripe",      recurring: true },
      link:      { on: true, rail: "stripe",      recurring: true },
      paylater:  { on: true, rail: "stripe-bnpl", recurring: true, why: "Klarna (pay later) is offered by Stripe Checkout on monthly and yearly plans where Klarna makes it available. Affirm and Afterpay are not offered." }
    },
    vault: {
      createOrderEndpoint: "",
      captureEndpoint: "",
      updateMethodEndpoint: ""
    }
  },


  /* "Didn't find your job?" requests (handoff/SUGGESTIONS_SETUP.md). Demo: stored in this browser.
     Live: POST to the suggest-job Edge Function. Reports are sent only after staff approval, never automatically. */
  suggestions: {
    endpoint: ""                              /* e.g. https://YOUR-PROJECT.supabase.co/functions/v1/suggest-job */
  },

  /* Referral rewards (Referral Terms). The server grants rewards; the browser only shows progress. */
  referrals: {
    joinGoal: 3,                              /* verified sign-ups -> 1 month of Plus free */
    plusGoal: 10,                             /* referred people on paid Plus past the refund window -> Plus free for life */
    refundWindowDays: 7
  },

  /* v36 live job openings: same-origin worker route (keys are Cloudflare secrets, never here). "" hides live listings. */
  jobs: { api: "/api/jobs" },

  email: {
    /* No email is sent from this preview. In production a server job sends confirmations and digests. */
    mode: "off",
    prefsEndpoint: ""                         /* e.g. .../functions/v1/save-alert-prefs */
  },

  /* Google AdSense manual display units (v21). The head loader script on each page is what AdSense uses to verify the site.
     Each slot below renders ONLY when it holds a real numeric ad-unit ID from AdSense > Ads > By ad unit.
     Until then it stays a hidden placeholder (no ad request, no empty box). Auto ads are NOT enabled.
     Pages that never get ads: start, pricing, account, checkout, suggest, referrals, thanks, resume, 404 and all legal pages. */
  ads: {
    enabled: true,
    client: "ca-pub-7073349333014815",
    slots: {
      footer:     "1073215885",       /* ad unit name to create: SR Footer (Display, responsive)        */
      articleMid: "6018867913",  /* ad unit name to create: SR Article Mid (Display, responsive)   */
      side:       "REPLACE_WITH_SR_JOB_SIDE_SLOT_ID",     /* optional: SR Job Side (Display, responsive, 300x250 area)      */
      feed:       "REPLACE_WITH_SR_LIST_FEED_SLOT_ID"     /* optional: SR List Feed (Display, responsive)                   */
    }
  },

  /* Legal pages (draft package in /legal source -> converted by tools/build_legal.py). [slug, footer label] */
  legal: [
    ["terms", "Terms of Service"],
    ["privacy", "Privacy Policy"],
    ["cookies", "Cookie Policy"],
    ["affiliate-disclosure", "Affiliate Disclosure"],
    ["subscription-terms", "Subscription Terms"],
    ["refunds", "Refunds"],
    ["referral-terms", "Referral Terms"],
    ["accessibility", "Accessibility"],
    ["dmca", "DMCA / Copyright"],
    ["community-guidelines", "Community Guidelines"],
    ["disclaimers", "Disclaimers"],
    ["email-consent", "Email & Alerts Consent"]
  ]
};

/* Preview deployment banner: only the preview zip sets SR_BUILD.plusPreview = true. */
(function () {
  if (!window.SR_BUILD || !window.SR_BUILD.plusPreview) return;
  var show = function () {
    if (document.getElementById("sr-plus-preview-banner")) return;
    var b = document.createElement("div");
    b.id = "sr-plus-preview-banner";
    b.setAttribute("role", "note");
    b.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99999;background:#7c2d12;color:#fff;font:600 12px/1.3 system-ui,sans-serif;padding:6px 10px;border-radius:6px;opacity:.92";
    b.textContent = "Preview deployment. Plus checkout uses LIVE Stripe links (real charges).";
    document.body.appendChild(b);
  };
  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
})();
