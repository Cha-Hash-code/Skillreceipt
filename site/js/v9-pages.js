/* SkillReceipt v9 page apps: pricing (Plus checkout: demo / PayPal Subscriptions Smart Buttons), referrals dashboard,
   career paths (first job / switch / level up), the 3-step demo, Privacy Choices button. */
(function () {
  var H = window.SR9, A = window.SRAcct, AU = window.SRAuth; if (!H || !A) return;
  var esc = H.esc, href = H.href, CFG = window.SR_CONFIG || {}, PAY = CFG.payments || {}, LCH = CFG.launch || {}, SINGLE = !!window.SR_SINGLE;
  var PUB_ACCT = LCH.publicAccounts !== false, PUB_PLUS = LCH.publicPlus !== false, PUB_REF = LCH.publicReferrals !== false;
  var D = window.SR_JOBS, J = D ? D.jobs : [], M = D ? D.meta : {}, BY = {}; J.forEach(function (j) { BY[j.c] = j; });
  var F = window.SR_FIRST || { rapids: {}, related: {} }, CE = window.SR_CERTS;
  var REDUCE = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function money(w) { return w == null ? "—" : "$" + Math.round(w).toLocaleString("en-US"); }
  function k(w) { return w == null ? "" : "$" + Math.round(w / 1000) + "k"; }
  function edu(j) { return j.ed != null ? M.edu[j.ed] : j.z ? M.jz[j.z] : "Not listed"; }
  function jz(j) { return j.z ? "Job Zone " + j.z : ""; }
  var PP = PAY.paypal || {}, LIVE_PP = PAY.mode === "paypal" && !!PP.clientId && !!PP.planId;
  var STRIPE = PAY.stripe || {};
  var STRIPE_MODE = PAY.mode === "test" || PAY.mode === "live";
  function stripeEnv() { return PAY.mode === "live" ? "live" : "test"; }
  function stripeLink(plan) {
    var links = (STRIPE.links || {})[stripeEnv()] || {};
    var url = links[plan] || "";
    /* v40: with real accounts, tell Stripe which member is paying so a referred friend's payment can be matched even if
       they use a different checkout email. Payment Link URL parameters only; nothing changes in the Stripe account. */
    var me = PUB_REF && AU && AU.mode === "cloudflare" && A.user(); /* only once the referral program is public */
    if (url && me && /^[0-9a-f]{32}$/.test(me.id || "")) url += (url.indexOf("?") < 0 ? "?" : "&") + "client_reference_id=" + me.id + (me.email ? "&prefilled_email=" + encodeURIComponent(me.email) : "");
    return url;
  }
  function stripePortal() { var urls = STRIPE.portalLoginUrls || {}; return urls[stripeEnv ? stripeEnv() : (PAY.mode === "live" ? "live" : "test")] || STRIPE.portalLoginUrl || ""; }
  var TERMS_VERSION = "subscription-terms-draft-2026-11-22";
  /* ---- v14 payment methods: Card, Apple Pay, Google Pay, PayPal, Venmo, Cash App Pay, Link, Pay later ---- */
  var PM_ALL = [
    { id: "card",      n: "Card",         sub: "Visa · Mastercard · American Express · Discover", cta: "Pay with card" },
    { id: "applepay",  n: "Apple Pay",    sub: "Express checkout on Safari & Apple devices", cta: "Pay with Apple Pay" },
    { id: "googlepay", n: "Google Pay",   sub: "Express checkout with your Google Wallet", cta: "Pay with Google Pay" },
    { id: "paypal",    n: "PayPal",       sub: "PayPal balance, bank account, or saved card", cta: "Pay with PayPal" },
    { id: "venmo",     n: "Venmo",        sub: "US only · approve in the Venmo app or on venmo.com", cta: "Pay with Venmo" },
    { id: "cashapp",   n: "Cash App Pay", sub: "US only · scan or approve right in Cash App", cta: "Pay with Cash App Pay" },
    { id: "link",      n: "Link",         sub: "1-click saved card & bank checkout", cta: "Pay with Link" },
    { id: "paylater",  n: "Klarna",    sub: "Pay later with Klarna, where Klarna offers it", cta: "Pay with Klarna" }
  ];
  var PMC = PAY.methods || { card: { on: true, rail: "stripe", recurring: true }, paypal: { on: true, rail: "paypal", recurring: true } }, PV = PAY.vault || {};
  var LIVE_VAULT = PAY.mode === "paypal" && !!PP.clientId && !!PV.createOrderEndpoint && !!PV.captureEndpoint;
  function pmOn(id) { var c = PMC[id]; if (!c || !c.on) return false; if (PAY.mode !== "paypal") return true; return c.rail === "paypal" ? LIVE_PP : c.rail === "vault" ? LIVE_VAULT : false; }
  function pmList() { return PM_ALL.filter(function (m) { return pmOn(m.id); }); }
  function pmName(id) { var m = PM_ALL.filter(function (x) { return x.id === id; })[0]; return m ? m.n : "Card"; }
  function applePayDevice() { try { return !!(window.ApplePaySession && ApplePaySession.canMakePayments()); } catch (e) { return false; } }

  var BILL = (function () {
    try {
      var v = localStorage.getItem("sr_bill");
      if (v === "annual" || v === "pass" || v === "yearly") return "yearly"; /* the 1-Year Pass is no longer sold */
      if (v === "monthly") return v;
    } catch (e) {}
    return "monthly";
  })();
  var PMSEL = (function () { try { var v = localStorage.getItem("sr_pm"); if (v && pmOn(v)) return v; } catch (e) {} var L = pmList(); return L.length ? L[0].id : "card"; })();
  function billInfo(bill) {
    if (bill === "yearly") return { id: "yearly", price: PAY.yearlyPriceLabel || "$29.99/yr", cta: "Continue to checkout — $29.99/year", tag: "Yearly subscription", priceHtml: '$29.99 <small>/ year</small>', renews: true, pass: false };
    return { id: "monthly", price: PAY.plusPriceLabel || "$2.99/mo", cta: "Continue to checkout — $2.99/month", tag: "Monthly subscription", priceHtml: esc((PAY.plusPriceLabel || "$2.99/mo").replace(/\/mo$/, "")) + ' <small>/ month</small>', renews: true, pass: false };
  }
  function billTerms(bill) {
    if (bill === "yearly") return 'SkillReceipt Plus costs <strong>$29.99 per year</strong> plus any tax and <strong>renews automatically every year until you cancel</strong>. You’re charged today and then on the same date each year. Cancel any time in the Stripe customer portal; you keep Plus until the end of the year you paid for.';
    return 'SkillReceipt Plus costs ' + esc(PAY.plusPriceLabel || "$2.99/mo") + ' plus any tax and <strong>renews automatically every month until you cancel</strong>. You’re charged today and then on the same day each month. Cancel any time in the Stripe customer portal; you keep Plus until the end of the month you paid for.';
  }

  /* Self-hosted payment badges (assets/img/payments/). Sources and licenses: IMAGE_CREDITS.md and assets/img/payments/SOURCES.txt. */
  var PM_CACHE = "20261203v57";
  var PM_LOGO = {
    "Visa": { file: "visa.svg", w: 38, h: 24 },
    "Mastercard": { file: "mastercard.svg", w: 38, h: 24 },
    "American Express": { file: "amex.svg", w: 38, h: 24 },
    "Discover": { file: "discover.svg", w: 38, h: 24 },
    "Apple Pay": { file: "apple-pay.svg", w: 38, h: 24 },
    "Google Pay": { file: "google-pay.svg", w: 38, h: 24 },
    "Cash App Pay": { file: "cash-app-pay.svg", w: 38, h: 24 },
    "Link": { file: "link.svg", w: 50, h: 24 },
    "Klarna": { file: "klarna.svg", w: 38, h: 24 }
  };
  function pmLogo(name, cls) {
    var m = PM_LOGO[name];
    if (!m) return esc(name);
    return '<img class="' + (cls || "pm13-logo") + '" src="/assets/img/payments/' + m.file + "?v=" + PM_CACHE + '" alt="' + esc(name) + '" width="' + m.w + '" height="' + m.h + '" loading="lazy" decoding="async">';
  }
  function pmAccepted() {
    var L = pmList(), labels = [];
    L.forEach(function (m) {
      if (m.id === "card") labels.push("Visa", "Mastercard", "American Express", "Discover");
      else if (m.id === "paylater") labels.push("Klarna");
      else labels.push(m.n);
    });
    var cite = STRIPE_MODE
      ? "Checkout is hosted by Stripe. Cards, Apple Pay, Google Pay, Link, Cash App Pay and Klarna (pay later, where Klarna offers it) may appear, depending on your device and location. SkillReceipt never sees your full card number."
      : "Pay how you want — cards, digital wallets, Link, and Klarna. Demo preview: no real charge.";
    return '<div class="pm13-acc"><span class="pm13-acc-h" id="pm13-acc-h">Accepted methods</span><ul aria-labelledby="pm13-acc-h">' + labels.map(function (x) { return '<li class="pm13-chip pm13-chip-logo">' + pmLogo(x) + "</li>"; }).join("") + '</ul><p class="cite">' + cite + "</p></div>";
  }
  function pmPicker(sel, bill) {
    var L = pmList(); if (!L.length) return "";
    return '<fieldset class="pm13" data-pm><legend>Choose a payment method</legend><div class="pm13-opts pm14-opts">' + L.map(function (m) {
      var blocked = false;
      return '<label class="pm13-opt' + (m.id === sel && !blocked ? " is-on" : "") + (blocked ? " is-otonly" : "") + '" data-pmopt="' + m.id + '">' +
        '<input type="radio" name="pm" value="' + m.id + '"' + (m.id === sel && !blocked ? " checked" : "") + (blocked ? " disabled" : "") + '>' +
        '<span class="pm13-mark pm14-mark-' + m.id + '" aria-hidden="true">' + pmMark(m.id) + '</span>' +
        '<span class="pm13-txt"><strong>' + esc(m.n) + "" + "</strong><small>" + esc(m.sub) + (m.id === "applepay" && PAY.mode !== "paypal" && !applePayDevice() ? " (demo shows all devices)" : "") + "</small>" +
        "</span></label>";
    }).join("") + "</div>" +
      '<div class="pm13-card" data-pmcard' + (sel === "card" ? "" : " hidden") + '><p class="pm13-card-h">Card details (Visa · Mastercard · Amex · Discover)</p>' + (LIVE_VAULT ? '<div id="pm13-cf-name" class="pm13-cf"></div><div id="pm13-cf-number" class="pm13-cf"></div><div class="pm13-cf-row"><div id="pm13-cf-expiry" class="pm13-cf"></div><div id="pm13-cf-cvv" class="pm13-cf"></div></div>' :
        '<div class="pm13-fake" aria-hidden="true"><span>Card number</span><span>MM / YY</span><span>CVC</span></div><p class="cite">Demo checkout: nothing to type. In production, encrypted Stripe Payment Element fields appear here; SkillReceipt never sees your card number.</p>') + "</div>" +
      '<p class="pm13-not cite">Demo checkout: these methods are shown for illustration only. In live checkout, Stripe shows the methods available for your device and location.</p></fieldset>';
  }
  function pmCta(id, bill) {
    var m = PM_ALL.filter(function (x) { return x.id === id; })[0];
    var info = billInfo(bill);
    var verb = info.cta;
    return m && !STRIPE_MODE ? m.cta + " · " + info.price : verb;
  }
  function pmMark(id) { return { card: "Card", applepay: "Apple Pay", googlepay: "Google Pay", paypal: "PayPal", venmo: "Venmo", cashapp: "Cash App", link: "Link", paylater: "Klarna" }[id] || id; }
  function pop(id, title, body) { var d = H.modal(id, title, body); H.openModal(id); return d; }

  /* ======================= PRICING ======================= */
  var PLUS_FEATURES = [
    ["guides", "Every Make Money guide", "All 48 step-by-step guides unlocked, with costs, rules, scams to avoid and a first-week plan. Education, not an earnings promise."],
    ["noads", "No ads", "No ad units are shown on pages while Plus is active in your browser."],
    ["alerts", "Job alerts by email", "Pick roles and locations; get matches daily or weekly. Core accounts get 1 role, weekly."],
    ["interns", "Internship & apprenticeship alerts", "Federal internships and Pathways roles from USAJOBS for your fields. Private-sector internships and apprenticeships are not included."],
    ["resumes", "Unlimited resume versions", "Save a version per job you apply to. Core keeps 1."],
    ["prep", "Interview prep packs", "Field-specific question packs and a STAR answer builder."],
    ["pay", "Salary negotiation scripts", "Word-for-word scripts that use the official BLS median for your job as a reference point."],
    ["tracker", "Application tracker", "A board for Saved, Applied, Interviewing and Offer. Drag cards or use the arrows; saved to your account on every device you sign in on." + (LCH.reminderEmails === true ? " Set a follow-up date on any application and get an optional reminder email that day." : "")],
    ["reminders", "Certification & license reminders", LCH.reminderEmails === true ? "Track any license or certification, add every renewal date to your calendar, and get an optional reminder email before each due date." : "Track any license or certification and add every renewal date to your calendar (one calendar file for Google, Apple or Outlook). Saved to your account."],
    ["priority", "Priority new roadmaps", "Request a job or specialty; Plus requests go to the front of the queue."]
  ];
  /* Features that need member accounts. While accounts are not public (launch.publicAccounts false) they are labelled "coming soon". */
  /* v38: every feature is "coming soon" unless it is listed in launch.plusReady (it truly works end to end) and,
     for account features, accounts are public. */
  var READY = {}; (Array.isArray(LCH.plusReady) ? LCH.plusReady : ["guides", "noads"]).forEach(function (k) { READY[k] = 1; });
  var NEEDS_ACCT = { alerts: 1, interns: 1, resumes: 1, prep: 1, pay: 1, tracker: 1, reminders: 1, priority: 1 };
  if (LCH.alertEmails === true) READY.alerts = 1;
  /* Reminders count as working only when reminder emails are live (the alerts-sender Worker), in the same release. */
  if (LCH.reminderEmails === true) READY.reminders = 1; else delete READY.reminders;
  var SOON = {}; PLUS_FEATURES.forEach(function (f) { if (!READY[f[0]] || (NEEDS_ACCT[f[0]] && !PUB_ACCT)) SOON[f[0]] = 1; });
  var FI = { noads: "M4 4h16v16H4z M4 4l16 16", guides: "M4 19V5l8-2 8 2v14l-8 2z M12 3v18", alerts: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4", interns: "M3 9l9-5 9 5-9 5z M7 11v5c3 2 7 2 10 0v-5", resumes: "M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h6", prep: "M4 5h16v11H8l-4 4z M8 9h8 M8 12h5", pay: "M12 3v18 M16 7c0-2-2-3-4-3s-4 1-4 3 2 3 4 3 4 1 4 3-2 3-4 3-4-1-4-3", tracker: "M4 4h5v16H4z M10 4h5v10h-5z M16 4h4v6h-4z", reminders: "M12 7v5l3 2 M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z", priority: "M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.3 9.2l6.1-.6z" };
  function ico(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + FI[k] + '"/></svg>'; }
  function pricing() {
    var host = document.getElementById("pricing9"); if (!host) return;
    var heroH = document.querySelector(".page-hero9 h1");
    var heroL = document.querySelector(".page-hero9 .lede");
    if (!PUB_PLUS) {
      host.innerHTML = '<div class="box9"><h2>SkillReceipt Plus is coming soon</h2><p class="sub">Every job roadmap, certification and state-license list, resume builder, LinkedIn® profile kit, Scam Check, and calendar (.ics) renewal reminders are completely free today with no account required.</p><p>Paid Plus memberships and online checkout are being finalized and are not open yet. Preview the first 3 steps of every Make money yourself / Go independent guide free while we finish billing setup.</p><p class="row9"><a class="btn" href="' + href("all-jobs") + '">Browse all roadmaps</a><a class="btn btn-ghost" href="' + href("make-money") + '">Preview guides</a></p></div>';
      return;
    }
    if (heroH) heroH.textContent = "Free roadmaps today. Plus when you want more.";
    if (heroL) heroL.textContent = PUB_ACCT ? "Every official job roadmap, state-license lookup, resume builder, LinkedIn® kit, Scam Check, and calendar reminder stays free. Plus adds guides, alerts, and tools. Checkout is hosted by Stripe." : "Every official job roadmap, state-license lookup, resume builder, LinkedIn® kit, Scam Check, and calendar reminder stays free. Plus unlocks every Make Money guide and removes ads today; alerts and tools arrive with member accounts. Checkout is hosted by Stripe.";
    function render() {
      var u = A.user(), plus = A.isPlus(), minor = u && u.ageBand === "13-17", info = billInfo(BILL);
      if ((BILL === "monthly" || BILL === "yearly") && PMSEL === "paylater") PMSEL = "card";
      var portal = stripePortal();
      var checkoutCta;
      if (plus) {
        checkoutCta = '<p class="ok9"><strong>You have Plus in this browser.</strong> ' + (PUB_ACCT ? '<a href="' + href("account/plan") + '">Manage plan</a>' : '<a href="' + href("account") + '">View your plan</a>') + (portal ? ' · <a href="' + esc(portal) + '" target="_blank" rel="noopener noreferrer">Manage billing in Stripe</a>' : "") + "</p>";
      } else if (STRIPE_MODE) {
        var agreeLabel = BILL === "yearly" ? "I agree to the Plus yearly auto-renewal terms ($29.99/year until I cancel)." : "I agree to the Plus auto-renewal terms ($2.99/month until I cancel).";
        checkoutCta = '<form class="checkout9" data-checkout novalidate><div class="keyterms9" role="note" aria-label="Key terms"><strong>Key terms:</strong> ' +
          billTerms(BILL) +
          ' <a href="' + href("subscription-terms") + '">Subscription terms</a> · <a href="' + href("refunds") + '">Refunds</a></div>' +
          '<label class="ck9"><input type="checkbox" name="agree"> <span>' + agreeLabel + '</span></label>' +
          (minor ? '<label class="ck9"><input type="checkbox" name="parent"> <span>I’m a parent or guardian completing this purchase.</span></label>' : "") +
          '<p class="auth9-err" role="alert" hidden></p>' +
          '<button class="btn btn-lg" type="submit" data-stripego>' + esc(info.cta) + "</button>" +
          '<p class="cite">You’ll go to a Stripe-hosted payment page. If you leave without paying, return here — nothing is charged. After a successful payment, Stripe sends you to our thank-you page. Manage or cancel a subscription in the <a href="' + esc(portal || href("account/plan")) + '" target="_blank" rel="noopener noreferrer">Stripe customer portal</a>.' + (STRIPE.unlockApiUrl ? ' Already paid? <a href="thanks.html#unlock">Unlock Plus in this browser</a>.' : "") + "</p>" +
          (PAY.mode === "test" ? '<p class="cite" role="note"><strong>Test mode.</strong> These buttons open Stripe’s test checkout. Use Stripe test cards only. No real charge is made until live Payment Links are added and mode is set to live.</p>' : "") +
          "</form>";
      } else {
        checkoutCta = '<form class="checkout9" data-checkout novalidate><div class="keyterms9" role="note" aria-label="Key terms"><strong>Key terms:</strong> ' +
          billTerms(BILL) +
          ' <a href="' + href("subscription-terms") + '">Subscription terms</a> · <a href="' + href("refunds") + '">Refunds</a></div>' +
          '<label class="ck9"><input type="checkbox" name="agree"> <span>' + "I agree to the Plus auto-renewal terms." + '</span></label>' +
          (minor ? '<label class="ck9"><input type="checkbox" name="parent"> <span>I’m a parent or guardian completing this purchase.</span></label>' : "") +
          (u ? pmPicker(PMSEL, BILL) : "") +
          '<p class="auth9-err" role="alert" hidden></p>' +
          (!u ? '<button class="btn btn-lg" type="submit">Sign up to start Plus</button>' :
            PAY.mode === "paypal" ? '<div class="pp9-wrap"><div id="pp9-buttons" class="pp9-buttons" aria-label="' + esc(pmCta(PMSEL, BILL)) + '"></div><button type="button" class="btn btn-lg pm13-go" data-pmgo hidden>' + esc(pmCta(PMSEL, BILL)) + '</button><p class="pp9-hint" data-pphint>Check the box above to turn on the payment button.</p></div>' :
            '<button class="btn btn-lg pp9-demo" type="submit" data-pmdemo>' + esc(pmCta(PMSEL, BILL)) + ' <em>(demo)</em></button>') +
          '<p class="demo9">Demo checkout: no real payment window opens and <strong>no charge is made</strong>. Plus turns on in this browser only.</p></form>';
      }
      host.innerHTML = '<div class="price9-grid">' +
        '<article class="price9-card glow9"><p class="p9-tag">Free</p><h2>Core</h2><p class="p9-price">$0</p><ul class="p9-list">' +
        (PUB_ACCT ? ["Every job roadmap and requirement list", "Readiness checklist (for your own planning)", "First-job, career-switch and level-up paths", "Resume builder and LinkedIn® kit (1 saved version)", "1 job alert, weekly", "The first 3 steps of every Make Money guide and independent path", "Referral link and rewards"] : ["Every job roadmap and requirement list", "Readiness checklist (for your own planning)", "First-job, career-switch and level-up paths", "Resume builder and LinkedIn® kit", "State license lookups, Scam Check and calendar reminders", "The first 3 steps of every Make Money guide and independent path"]).map(function (x) { return "<li>" + x + "</li>"; }).join("") +
        '</ul><a class="btn btn-ghost" href="' + (PUB_ACCT ? href(u ? "account" : "start") : href("all-jobs")) + '">' + (PUB_ACCT ? (u ? "Go to my account" : "Create an account") : "Browse all roadmaps") + "</a></article>" +
        '<article class="price9-card price9-plus glow9"><div class="bill14-sw" role="group" aria-label="Billing cycle">' +
        '<button type="button" class="bill14-opt' + (BILL === "monthly" ? " is-on" : "") + '" data-bill="monthly"><strong>Monthly</strong><small>$2.99 / mo · auto-renews</small></button>' +
        '<button type="button" class="bill14-opt' + (BILL === "yearly" ? " is-on" : "") + '" data-bill="yearly"><strong>Yearly</strong><small>$29.99 / yr · auto-renews</small><small class="bill14-kl">Pay later with ' + pmLogo('Klarna', 'kl-badge') + '</small></button>' +
        '</div>' +
        '<p class="p9-tag">' + info.tag + '</p><h2>Plus</h2><p class="p9-price">' + info.priceHtml + '</p><p class="launch11"><span class="launch11-pill">Launch price</span> Lock in ' + esc(PAY.plusPriceLabel || "$2.99/mo") + ' or ' + esc(PAY.yearlyPriceLabel || "$29.99/yr") + ' today. Keep that price as long as your subscription stays active and you don’t change plans. New subscribers may see a different price. If your subscription ends and you subscribe again, the price then on offer applies. <a href="' + href("subscription-terms") + '">Subscription terms</a>.</p><ul class="p9-list">' +
        /* v38: the price card lists only what works today; everything else is counted as coming soon (also with accounts public). */
        PLUS_FEATURES.filter(function (f) { return !SOON[f[0]]; }).map(function (f) { return "<li>" + f[1] + "</li>"; }).join("") + '<li><button type="button" class="link-btn" data-allfeat>+ ' + PLUS_FEATURES.filter(function (f) { return SOON[f[0]]; }).length + (PUB_ACCT ? ' more coming soon' : ' more coming with member accounts') + '</button></li></ul>' +
        pmAccepted() +
        checkoutCta +
        "</article></div>" +
        '<section class="feat9"><h2>What Plus adds</h2><div class="feat9-grid">' + PLUS_FEATURES.map(function (f, i) { return '<button type="button" class="feat9-card glow9" data-feat="' + i + '"><span class="feat9-ico">' + ico(f[0]) + "</span><strong>" + f[1] + "</strong><small>" + (SOON[f[0]] ? "Coming soon" : "Details") + "</small></button>"; }).join("") + "</div></section>" +
        '<section class="faq9"><h2>Questions</h2>' + [
          ["How do I cancel?", STRIPE_MODE ? "Open the Stripe customer portal (" + (PUB_ACCT ? "Account → Plan → Manage billing in Stripe, or " : "") + "the “Manage billing in Stripe” link on the thank-you page), enter the email you used at checkout, and cancel there. Future charges stop and you keep Plus until the end of the period you paid for." : "Account → Plan → Cancel Plus → Confirm. Two clicks, online, no phone call. Future charges stop and you keep Plus until the end of the period you paid for."],
          ["Is there a free trial?", "Not decided yet. If one is offered, we’ll show how long it lasts, the date it ends and the price after, and remind you before it converts."],
          ["Do you promise jobs or income?", "No. SkillReceipt is career education and planning. The readiness score is for your own planning and must not be used for employment decisions. Make Money guides are education, not an earnings promise."],
          ["Can teens subscribe?", "SkillReceipt is for ages 13+. If you’re under 18, a parent or guardian must complete any purchase."],
          ["How do I pay?", "Checkout is hosted by Stripe. You can pay with a debit or credit card (Visa, Mastercard, American Express, Discover), Apple Pay, Google Pay, Cash App Pay (US), or Link, depending on what Stripe shows you. Klarna (pay later) may also appear at checkout, where Klarna offers it. Klarna decides eligibility at checkout and may not offer it to everyone, and Klarna’s own terms apply if you use it."],
          ["Is my card stored by SkillReceipt?", "No. Payment details go directly to the payment processor (Stripe for cards, wallets, Link and Pay Later; PayPal for PayPal and Venmo) — SkillReceipt never sees your card or bank number."]
        ].map(function (q) { return '<details class="det9"><summary>' + q[0] + "</summary><p>" + q[1] + "</p></details>"; }).join("") + "</section>";
      host.querySelectorAll("[data-feat]").forEach(function (b) { b.onclick = function () { var f = PLUS_FEATURES[+b.getAttribute("data-feat")]; pop("m-feat", esc(f[1]), "<p>" + esc(f[2]) + "</p>" + (SOON[f[0]] ? '<p class="cite"><strong>Coming soon.</strong> ' + (PUB_ACCT ? "" : "This arrives with member accounts. ") + 'It is not available yet, and buying Plus today does not include it until it launches.</p>' : "") + (PUB_ACCT ? '<p><a class="btn btn-sm" href="' + href(u ? "account" : "start") + '">' + (u ? "Open in my account" : "Create an account") + "</a></p>" : "")); }; });
      var af = host.querySelector("[data-allfeat]"); if (af) af.onclick = function () { pop("m-feat", "Everything in Plus", "<ul>" + PLUS_FEATURES.map(function (f) { return "<li><strong>" + f[1] + ".</strong> " + (SOON[f[0]] ? '<span class="pend-pill">Coming soon</span> ' : "") + f[2] + "</li>"; }).join("") + "</ul>"); };
      host.querySelectorAll("[data-bill]").forEach(function (b) { b.onclick = function () { BILL = b.getAttribute("data-bill"); try { localStorage.setItem("sr_bill", BILL); } catch (e) {} render(); }; });
      host.querySelectorAll("[data-bill-switch]").forEach(function (b) { b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); BILL = b.getAttribute("data-bill-switch") || "yearly"; PMSEL = "paylater"; try { localStorage.setItem("sr_bill", BILL); localStorage.setItem("sr_pm", PMSEL); } catch (x) {} render(); }; });
      var co = host.querySelector("[data-checkout]");
      if (co && co.querySelector("[data-pm]")) co.addEventListener("change", function (e) {
        if (e.target.name !== "pm") return; PMSEL = e.target.value; try { localStorage.setItem("sr_pm", PMSEL); } catch (x) {}
        co.querySelectorAll(".pm13-opt").forEach(function (l) { l.classList.toggle("is-on", l.getAttribute("data-pmopt") === PMSEL); });
        var cp = co.querySelector("[data-pmcard]"); if (cp) cp.hidden = PMSEL !== "card";
        var db = co.querySelector("[data-pmdemo]"); if (db) db.innerHTML = esc(pmCta(PMSEL, BILL)) + " <em>(demo)</em>";
        if (PAY.mode === "paypal") mountPayPal();
      });
      if (co) co.onsubmit = function (e) {
        e.preventDefault(); var er = co.querySelector(".auth9-err");
        function fail(m) { er.textContent = m; er.hidden = false; }
        if (!co.agree.checked) return fail("Please check the box to agree to the auto-renewal terms.");
        if (co.parent && !co.parent.checked) return fail("A parent or guardian must complete this purchase.");
        if (STRIPE_MODE) {
          var url = stripeLink(BILL);
          if (!url) return fail("This checkout link is not configured yet. No charge was made.");
          location.href = url;
          return;
        }
        if (!A.user()) { location.href = href("start"); return; }
        var pm = PMSEL;
        var price = billInfo(BILL).price;
        var consent = { termsVersion: TERMS_VERSION, price: price, billing: BILL, method: pm };
        if (PAY.mode === "paypal") return;
        A.startPlusDemo(consent);
        A.update(function (x) {
          x.plan.method = pm;
          x.plan.billing = BILL;
          x.plan.rail = (PMC[pm] || {}).rail || "stripe";
          if (BILL === "yearly") { x.plan.renews = Date.now() + 365 * 864e5; x.plan.billing = "yearly"; }
          if (pm === "card") x.plan.cardHint = "Visa ending 4242 (demo)";
          x.plan.subscriptionId = "DEMO-" + pm.toUpperCase() + (BILL === "yearly" ? "-1YR" : "");
        });
        H.toast("Plus is on with " + pmName(pm) + " (demo, no charge)."); render();
        var desc = {
          card: "In production, encrypted card fields (Stripe Payment Element) save your card for billing; SkillReceipt never sees your card number.",
          applepay: "In production, the Apple Pay sheet opens cleanly via Express Checkout.",
          googlepay: "In production, the Google Pay sheet opens via Express Checkout.",
          paypal: "In production, PayPal opens to approve the payment.",
          venmo: "In production, the Venmo app (or venmo.com) opens to approve in USD.",
          cashapp: "In production, Cash App Pay opens or shows a QR code to approve.",
          link: "In production, Stripe Link signs you in for 1-click checkout.",
          paylater: "In production, Stripe offers Klarna (pay later) at checkout where Klarna makes it available."
        }[pm] || "";
        pop("m-plus-ok", "Welcome to Plus", '<p>Plus (' + esc(price) + ') is active in this browser with <strong>' + esc(pmName(pm)) + '</strong> (demo, <strong>no charge</strong>). ' + desc + '</p><p class="row9"><a class="btn" href="' + href("make-money") + '">Open the guides and paths</a><a class="btn btn-ghost" href="' + href("account") + '">Go to my account</a></p>');
      };
    }
    /* ---------- live PayPal Smart Buttons (v5 SDK, intent=subscription, vault=true) ---------- */
    var sdkP = null;
    function loadPayPal() {
      if (window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
      if (sdkP) return sdkP;
      sdkP = new Promise(function (res, rej) {
        var sc = document.createElement("script");
        sc.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(PP.clientId) + "&vault=true&intent=subscription&components=buttons&currency=" + encodeURIComponent(PP.currency || "USD");
        sc.setAttribute("data-namespace", "paypal"); sc.async = true;
        sc.onload = function () { res(window.paypal); }; sc.onerror = function () { sdkP = null; rej(new Error("PayPal could not load")); };
        document.head.appendChild(sc);
      });
      return sdkP;
    }
    function mountPPSub() {
      var box = host.querySelector("#pp9-buttons"), co = host.querySelector("[data-checkout]"); if (!box || !co) return; box.innerHTML = "";
      var er = co.querySelector(".auth9-err"), hint = co.querySelector("[data-pphint]");
      function ready() { return co.agree.checked && (!co.parent || co.parent.checked); }
      function fail(m) { er.textContent = m; er.hidden = false; }
      loadPayPal().then(function (pp) {
        pp.Buttons({
          style: { shape: "pill", color: "blue", layout: "vertical", label: "subscribe" },
          onInit: function (d, actions) {
            function sync() { if (ready()) { actions.enable(); er.hidden = true; if (hint) hint.hidden = true; } else { actions.disable(); if (hint) hint.hidden = false; } }
            sync(); co.addEventListener("change", sync);
          },
          onClick: function () {
            if (!co.agree.checked) { fail("Please check the box to agree to the auto-renewal terms."); return; }
            if (co.parent && !co.parent.checked) { fail("A parent or guardian must complete this purchase."); return; }
            A.logConsent({ termsVersion: TERMS_VERSION, price: PAY.plusPriceLabel || "$2.99/mo" }, { stage: "paypal_button_click" });
          },
          createSubscription: function (d, actions) {
            var u = A.user();
            return actions.subscription.create({ plan_id: PP.planId, custom_id: u.id }); /* custom_id ties the PayPal subscription to this account for the webhook */
          },
          onApprove: function (d) {
            A.paypalApproved(d.subscriptionID);
            var consent = { termsVersion: TERMS_VERSION, price: PAY.plusPriceLabel || "$2.99/mo" };
            var done = function () { H.toast("Thanks! PayPal approved your subscription."); render(); pop("m-plus-ok", "Almost there", "<p>PayPal approved your subscription (ID " + esc(d.subscriptionID) + "). Plus turns on as soon as PayPal confirms the first payment, usually within a minute. We’ll email your confirmation with the key terms and a cancel link.</p>"); };
            if (!PP.activateEndpoint) { done(); return; }
            AU.accessToken().then(function (tok) {
              return fetch(PP.activateEndpoint, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: JSON.stringify({ subscriptionID: d.subscriptionID, consent: consent }) });
            }).then(function (r) { return r.json(); }).then(function (p) { if (p && p.plan) A.setPlanFromServer(p); done(); }).catch(done);
          },
          onCancel: function () { H.toast("PayPal window closed. No subscription was created."); },
          onError: function () { fail("PayPal is not available right now. Nothing was charged. Please try again later."); }
        }).render(box);
      }).catch(function () { fail("PayPal could not load. Check your connection or ad blocker; nothing was charged."); });
    }
    /* ---------- v13 live vault methods: Venmo, card (no PayPal account), Apple Pay. PayPal saves the method
       (Orders v2 + store_in_vault) and the paypal-renew function charges $2.99 monthly. Test in sandbox first. ---------- */
    var vP = null;
    function loadVault() {
      if (window.paypalVault) return Promise.resolve(window.paypalVault);
      if (vP) return vP;
      vP = new Promise(function (res, rej) {
        var sc = document.createElement("script");
        sc.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(PP.clientId) + "&components=buttons,card-fields,applepay&enable-funding=venmo&currency=" + encodeURIComponent(PP.currency || "USD");
        sc.setAttribute("data-namespace", "paypalVault"); sc.async = true;
        sc.onload = function () { res(window.paypalVault); }; sc.onerror = function () { vP = null; rej(new Error("PayPal could not load")); };
        document.head.appendChild(sc);
      });
      return vP;
    }
    function post(url, body) { return AU.accessToken().then(function (tok) { return fetch(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: JSON.stringify(body) }); }).then(function (r) { if (!r.ok) throw new Error("server " + r.status); return r.json(); }); }
    function mountVault(pm) {
      var box = host.querySelector("#pp9-buttons"), co = host.querySelector("[data-checkout]"), go = co && co.querySelector("[data-pmgo]"); if (!box || !co) return;
      var er = co.querySelector(".auth9-err"), hint = co.querySelector("[data-pphint]");
      function ready() { return co.agree.checked && (!co.parent || co.parent.checked); }
      function fail(m) { er.textContent = m; er.hidden = false; }
      function consent() { var c = { termsVersion: TERMS_VERSION, price: PAY.plusPriceLabel || "$2.99/mo", method: pm }; A.logConsent(c, { stage: pm + "_button_click" }); return c; }
      function createOrder() { return post(PV.createOrderEndpoint, { method: pm, consent: { termsVersion: TERMS_VERSION, price: PAY.plusPriceLabel || "$2.99/mo" } }).then(function (o) { return o.id; }); }
      function approved(orderID) {
        return post(PV.captureEndpoint, { orderID: orderID, method: pm }).then(function (p) { if (p && p.plan) A.setPlanFromServer(p); H.toast("Thanks! Plus is on."); render(); pop("m-plus-ok", "Welcome to Plus", "<p>Paid with " + esc(pmName(pm)) + " through PayPal. We emailed your confirmation with the key terms, the next billing date and a cancel link.</p>"); })
          .catch(function () { fail("We couldn’t confirm the payment. If you were charged, Plus turns on within a few minutes; otherwise nothing was charged."); });
      }
      box.innerHTML = ""; if (go) go.hidden = true;
      loadVault().then(function (pp) {
        if (pm === "venmo") {
          var b = pp.Buttons({ fundingSource: pp.FUNDING.VENMO, style: { shape: "pill", label: "pay" },
            onInit: function (d, actions) { function sync() { if (ready()) { actions.enable(); er.hidden = true; if (hint) hint.hidden = true; } else { actions.disable(); if (hint) hint.hidden = false; } } sync(); co.addEventListener("change", sync); },
            onClick: function () { if (!ready()) { fail("Please check the box to agree to the auto-renewal terms."); return; } consent(); },
            createOrder: createOrder, onApprove: function (d) { return approved(d.orderID); },
            onCancel: function () { H.toast("Venmo closed. Nothing was charged."); }, onError: function () { fail("Venmo is not available right now. Nothing was charged."); } });
          if (b.isEligible()) b.render(box); else fail("Venmo isn’t available for this device or location. Pick another method.");
        } else if (pm === "card") {
          var cf = pp.CardFields({ createOrder: createOrder, onApprove: function (d) { return approved(d.orderID); }, onError: function () { fail("The card couldn’t be processed. Nothing was charged."); } });
          if (!cf.isEligible()) { fail("Card payments aren’t switched on yet. Pick another method."); return; }
          cf.NameField().render("#pm13-cf-name"); cf.NumberField().render("#pm13-cf-number"); cf.ExpiryField().render("#pm13-cf-expiry"); cf.CVVField().render("#pm13-cf-cvv");
          if (go) { go.hidden = false; go.onclick = function () { if (!ready()) return fail("Please check the box to agree to the auto-renewal terms."); consent(); go.disabled = true; cf.submit().catch(function () { fail("Please check the card details."); }).then(function () { go.disabled = false; }); }; }
        } else if (pm === "applepay") {
          if (!applePayDevice() || !pp.Applepay) { fail("Apple Pay isn’t available on this device or browser. Pick another method."); return; }
          if (go) { go.hidden = false; go.onclick = function () {
            if (!ready()) return fail("Please check the box to agree to the auto-renewal terms."); consent();
            var ap = pp.Applepay();
            ap.config().then(function (cfg) {
              var price = String(PAY.plusPrice || "2.99");
              var req = { countryCode: cfg.countryCode, merchantCapabilities: cfg.merchantCapabilities, supportedNetworks: cfg.supportedNetworks, currencyCode: "USD", requiredBillingContactFields: ["postalAddress"],
                lineItems: [{ label: "SkillReceipt Plus (monthly)", amount: price, paymentTiming: "recurring", recurringPaymentIntervalUnit: "month", recurringPaymentStartDate: new Date().toISOString() }],
                recurringPaymentRequest: { paymentDescription: "SkillReceipt Plus, renews monthly until you cancel", regularBilling: { label: "SkillReceipt Plus", amount: price, paymentTiming: "recurring", recurringPaymentIntervalUnit: "month" }, managementURL: new URL(href("account/plan"), location.href).href },
                total: { label: "SkillReceipt", type: "final", amount: price } };
              var ses = new ApplePaySession(ApplePaySession.supportsVersion && ApplePaySession.supportsVersion(14) ? 14 : 4, req);
              ses.onvalidatemerchant = function (ev) { ap.validateMerchant({ validationUrl: ev.validationURL }).then(function (v) { ses.completeMerchantValidation(v.merchantSession); }).catch(function () { ses.abort(); }); };
              ses.onpaymentauthorized = function (ev) { createOrder().then(function (id) { return ap.confirmOrder({ orderId: id, token: ev.payment.token, billingContact: ev.payment.billingContact }).then(function () { ses.completePayment(ApplePaySession.STATUS_SUCCESS); return approved(id); }); }).catch(function () { ses.completePayment(ApplePaySession.STATUS_FAILURE); fail("Apple Pay couldn’t be completed. Nothing was charged."); }); };
              ses.begin();
            });
          }; }
        }
      }).catch(function () { fail("PayPal could not load. Check your connection or ad blocker; nothing was charged."); });
    }
    function mountPayPal() { if (PMSEL === "paypal") { var g = host.querySelector("[data-pmgo]"); if (g) g.hidden = true; if (LIVE_PP) mountPPSub(); } else if (LIVE_VAULT) mountVault(PMSEL); }
    if (PAY.mode === "paypal") { var _r = render; render = function () { _r(); mountPayPal(); }; }
    render(); window.addEventListener("sr:auth", render);
  }

  /* ======================= REFERRALS ======================= */
  function shareText(link) { return "I’ve been using SkillReceipt to map out the steps to the job I want. Join with my link: " + link + " (I may get a reward if you join with it.)"; }
  function refDash(el) {
    if (!el) return;
    if (!PUB_REF) { el.innerHTML = '<div class="box9"><h2>Referral program coming soon</h2><p class="sub">Referral links and rewards will launch alongside SkillReceipt Plus.</p><p><a class="btn" href="' + href("all-jobs") + '">Browse all roadmaps</a></p></div>'; return; }
    var u = A.user();
    if (!u) { el.innerHTML = '<div class="box9"><p>Sign in to get your personal link.</p><a class="btn" href="' + href("start") + '">Create an account</a> <a class="btn btn-ghost" href="' + href("account") + '">Sign in</a></div>'; return; }
    var link = A.refLink(), rows = A.myReferrals();
    var c = { invited: 0, joined: 0, subscribed: 0 }; rows.forEach(function (r) { if (r.status === "invited") c.invited++; else if (r.status === "subscribed") { c.subscribed++; c.joined++; } else if (/joined/.test(r.status)) c.joined++; });
    var P = window.SR_REF_PROGRESS ? SR_REF_PROGRESS(u.id) : null;
    if (P && P.server && !P.eligible) { /* v40: rewards are 18+ only (age band from the birth month/year given at sign-up) */
      el.innerHTML = '<div class="box9"><h2>Referral rewards are for members 18 and older</h2><p class="sub">Your account was created with a birth date under 18, so you can’t earn referral rewards and we don’t give you a referral link. Everything else on SkillReceipt works the same.</p><p><a class="btn btn-ghost" href="' + href("referral-terms") + '">Referral Terms</a></p></div>';
      return;
    }
    if (P && P.server) { c.joined = P.joins; c.subscribed = P.plus + P.pending; } /* v40: real counts from the server */
    if (AU.mode === "cloudflare" && AU.refreshReferrals && !el.__refFetch && (!u.serverReferralsAt || Date.now() - u.serverReferralsAt > 30000)) {
      el.__refFetch = 1; AU.refreshReferrals().then(function (r) { if (r) { if (window.SR_REF_SYNC) SR_REF_SYNC(); refDash(el); } setTimeout(function () { el.__refFetch = 0; }, 30000); });
    }
    var me = A.user() || u, rw = me.rewards || {};
    el.innerHTML = '<div class="refd9 rf11">' +
      '<section class="rf11-hero" aria-labelledby="rf11-h"><div class="rf11-confetti" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="rf11-hero-in"><p class="rf11-kick">Refer friends · earn Plus</p><h2 id="rf11-h">Invite 3 friends, get <span>1 month of Plus free</span>. Bring 10 to Plus, get it <span>free for life</span>.</h2>' +
      '<div class="rf11-tiers"><div class="rf11-tier"><strong>3</strong><span>friends sign up and verify their email</span><b>1 month of Plus, free</b></div><div class="rf11-tier rf11-tier-big"><strong>10</strong><span>friends join Plus (paid) and stay past the refund window</span><b>Plus free for life</b><a class="rf11-terms" href="' + href("referral-terms") + '">See the Referral Terms</a></div></div>' +
      (P ? SR_REF_METERS(P) : "") +
      (P && P.server && P.lifetimeReview && !P.lifetime ? '<p class="rf11-won">You reached the free-for-life milestone. We’re checking your referrals now.</p>' : "") +
      (P && P.server && P.afterPaidPeriod && P.sixMonths ? '<p class="cite">You have a paid Plus plan, so your free month is added after your current paid period ends. Your subscription isn’t paused or changed; it keeps renewing until you cancel it in the Stripe billing portal.</p>' : "") +
      (P && P.server ? (P.lifetime ? '<p class="rf11-won">🎉 You unlocked <strong>Plus free for life</strong>.</p>' : P.sixMonths ? '<p class="rf11-won">🎉 You unlocked <strong>1 month of Plus free</strong>. Keep going for lifetime Plus.</p>' : "") :
      rw.lifetime ? '<p class="rf11-won">🎉 You unlocked <strong>Plus free for life</strong>' + (AU.isDemo ? " (demo)" : "") + ".</p>" : rw.sixMonths ? '<p class="rf11-won">🎉 You unlocked <strong>1 month of Plus free</strong>' + (AU.isDemo ? " (demo)" : "") + ". Keep going for lifetime Plus.</p>" : "") + "</div></section>" +
      '<div class="refd9-link glow9"><p class="p9-tag">Your link</p><div class="row9"><label class="visually-hidden" for="ref9-l">Your referral link</label><input id="ref9-l" readonly value="' + esc(link) + '"><button type="button" class="btn" data-copylink>Copy link</button></div><p class="cite">Code <strong>' + esc(u.referral.code) + "</strong>" + (AU.isDemo ? " · Demo: sign-ups are tracked in this browser only." : "") + "</p>" +
      '<div class="share9"><a class="btn btn-ghost btn-sm" data-email href="mailto:?subject=' + encodeURIComponent("Try SkillReceipt with me") + "&body=" + encodeURIComponent(shareText(link)) + '">Email</a><button type="button" class="btn btn-ghost btn-sm" data-copymsg>Copy message</button>' + (navigator.share ? '<button type="button" class="btn btn-ghost btn-sm" data-native>Share…</button>' : "") + "</div>" +
      '<details class="det9"><summary>Share with disclosure (template)</summary><p class="tmpl9">' + esc(shareText(link)) + '</p><p class="cite">The FTC requires you to say you may get a reward when you recommend us with your link. Share only with people you know, never in bulk. We don’t do texting invites.</p></details></div>' +
      '<div class="refd9-stats">' + [["invited", "Invited"], ["joined", "Joined"], ["subscribed", "On Plus"]].map(function (s) { return '<div class="stat9"><strong>' + c[s[0]] + "</strong><span>" + s[1] + "</span></div>"; }).join("") + "</div>" +
      '<div class="box9"><h3>Invite by email</h3><form class="row9" data-invite><label class="visually-hidden" for="inv9">Friend’s email</label><input id="inv9" type="email" name="e" required placeholder="friend@example.com"><button class="btn btn-sm">Write invite</button></form><p class="cite">Opens your own email app with the message filled in; SkillReceipt doesn’t send it. We list it here as “invited”.</p></div>' +
      (P && P.server ? '<div class="box9"><h3>Your referrals</h3>' + (P.joins + P.notCounted + P.unverified ? '<ul class="recap9">' +
        '<li><span>Friends who joined and verified</span><strong>' + P.joins + '</strong></li>' +
        (P.unverified ? '<li><span>Started signing up, email not verified yet</span><strong>' + P.unverified + '</strong></li>' : "") +
        (P.notCounted ? '<li><span>Sign-ups that don’t count (see Referral Terms)</span><strong>' + P.notCounted + '</strong></li>' : "") +
        '<li><span>On paid Plus, inside the 7-day refund window</span><strong>' + P.pending + '</strong></li>' +
        '<li><span>On paid Plus past the refund window (count)</span><strong>' + P.plus + '</strong></li>' +
        (P.plusNotCounted ? '<li><span>Refunded or ended early (don’t count)</span><strong>' + P.plusNotCounted + '</strong></li>' : "") + '</ul><p class="cite">For privacy we show counts only, never who joined.</p>'
        : '<p class="empty9">No one yet. Share your link to get started.</p>') + "</div>" :
      '<div class="box9"><h3>Your referrals</h3>' + (P && P.rows.length ? '<div class="tbl9-wrap"><table class="tbl9"><thead><tr><th>Who</th><th>Sign-up</th><th>Plus</th></tr></thead><tbody>' + P.rows.map(function (r) { return "<tr><td>" + esc(r.who ? r.who : r.name ? r.name + " (" + r.email.slice(0, 2) + "•••@" + r.email.split("@")[1] + ")" : r.email.slice(0, 2) + "•••@" + r.email.split("@")[1]) + '</td><td>' + (r.verified ? '<span class="st9-joined">✓ counts</span>' : r.blocked ? "doesn’t count (see Referral Terms)" : '<span class="st9-invited">waiting for email verification</span>') + "</td><td>" + ({ none: "—", pending: '<span class="st9-invited">in refund window' + (r.plusCountsOn ? ", counts " + new Date(r.plusCountsOn).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "") + "</span>", counted: '<span class="st9-subscribed">✓ counts</span>', refunded: "refunded or ended early (doesn’t count)" })[r.plus] + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="empty9">No one yet. Share your link to get started.</p>') +
      (rows.filter(function (r) { return r.status === "invited"; }).length ? '<p class="cite">' + rows.filter(function (r) { return r.status === "invited"; }).length + " invited by email, not joined yet.</p>" : "") + "</div>") +
      '<div class="box9 rf11-rules"><h3>The fine print, in plain words</h3><ul><li><strong>3 sign-ups → 1 month of Plus free.</strong> Each friend must be a new person, sign up with your link and verify their email. You can’t refer yourself, and each person counts once.</li><li><strong>10 Plus members → Plus free for life.</strong> Each must start paid Plus with your link and stay past the ' + ((window.SR_CONFIG || {}).referrals || {}).refundWindowDays + '-day refund window. Refunds and chargebacks don’t count.</li><li><strong>“For life”</strong> means for as long as SkillReceipt offers Plus and your account stays open and in good standing. SkillReceipt reviews each free-for-life reward before applying it.</li><li><strong>Already paying?</strong> Your free time is added after your current paid period ends. We don’t pause or change your subscription.</li><li><strong>18 and older.</strong> You must be 18+ to earn rewards, and only friends 18+ count.</li><li>Rewards have <strong>no cash value</strong>, can’t be sold or transferred, and end if the service ends.</li><li>No fake or duplicate accounts. We may change the program for the future, but we won’t take away rewards you already earned fairly.</li></ul><p class="cite">Full rules: <a href="' + href("referral-terms") + '">Referral program terms</a> (draft).</p></div></div>';
    el.querySelector("[data-copylink]").onclick = function () { H.copy(link); H.toast("Link copied."); };
    el.querySelector("[data-copymsg]").onclick = function () { H.copy(shareText(link)); H.toast("Message copied, with the reward disclosure."); };
    var nv = el.querySelector("[data-native]"); if (nv) nv.onclick = function () { navigator.share({ title: "SkillReceipt", text: shareText(link) }).catch(function () {}); };
    el.querySelector("[data-invite]").onsubmit = function (e) {
      e.preventDefault(); var em = e.target.e.value.trim();
      if (!A.invite(em)) { H.toast("Enter a valid email."); return; }
      location.href = "mailto:" + encodeURIComponent(em) + "?subject=" + encodeURIComponent("Try SkillReceipt with me") + "&body=" + encodeURIComponent(shareText(link));
      setTimeout(function () { refDash(el); }, 300);
    };
  }
  window.SR9_REFDASH = refDash;
  function referralsPage() { var el = document.getElementById("referrals9"); if (!el) return; function r() { refDash(el); } r(); window.addEventListener("sr:auth", r); }

  /* ======================= PATHS ======================= */
  var FIELDS = window.SR9_FIELDS || [];
  function rap(c) { return F.rapids[c] || []; }
  function jobCard(j, extra) {
    var r = rap(j.c);
    return '<a class="pj9 glow9" href="' + href("job/" + j.c) + '"><strong>' + esc(j.t) + '</strong><span class="pj9-tags">' + (j.z ? '<span class="tag">' + jz(j) + "</span>" : "") + (r.length ? '<span class="tag tag-appr">Apprenticeship</span>' : "") + (j.L >= 2 ? '<span class="tag tag-gate">License</span>' : "") + "</span><small>" + esc(j.j ? "Training: " + j.j : edu(j)) + (j.w ? " · " + k(j.w) + " median (BLS estimate)" : "") + "</small>" + (extra || "") + "</a>";
  }
  var OUTREACH = "Hi [Name],\n\nI’m [your name], a [student at X / career changer / recent graduate] interested in becoming a [JOB]. I’ve been [one specific thing you did: a class project, a certification, volunteering] and I’d love to learn how people start at [Company].\n\nWould you have 15 minutes in the next two weeks for a quick call? I’m also open to internships, apprenticeships or entry-level roles if any come up.\n\nThank you,\n[Your name]\n[Phone] · [Email]";
  function firstPane(st) {
    var f = st.field || "all", grp = f === "all" ? null : (FIELDS.filter(function (x) { return x[0] === f; })[0] || [0, 0, []])[2];
    var list = J.filter(function (j) { return (j.en || (j.z && j.z <= 2) || rap(j.c).length) && j.bm !== 2 && (!grp || grp.indexOf(j.g) >= 0); })
      .sort(function (a, b) { return (b.o || 0) - (a.o || 0); });
    var shown = list.slice(0, st.more ? 60 : 9);
    var nApp = J.filter(function (j) { return rap(j.c).length; }).length;
    return '<div class="pth9-intro"><h2>Your first job: three doors in</h2><p class="sub">Everyone starts somewhere. Pick the door that fits; the steps below work for all three.</p><div class="doors9">' +
      [["Internship", "Short, often paid work while you’re in school or just after. Great for office, tech, science and government careers.", "intern"], ["Apprenticeship", "A paid job with training and a recognized credential. " + nApp + " of the occupations here have registered apprenticeship programs listed by the U.S. Department of Labor.", "appr"], ["Entry-level job", "A role that takes little or no experience, learned on the job. Many lead to a promotion within a year or two.", "entry"]].map(function (d) { return '<button type="button" class="door9 glow9" data-door="' + d[2] + '"><strong>' + d[0] + "</strong><small>" + d[1] + "</small><span>" + (d[2] === "entry" ? "Pick a starter job" : "Where to find them") + " <b aria-hidden=\"true\">→</b></span></button>"; }).join("") + "</div></div>" +
      '<ol class="flow9">' +
      '<li class="flow9-step"><span class="fn9">1</span><div><h3>Pick a starter job</h3><p class="cite">Jobs that take little preparation (O*NET Job Zone 1–2) or have a registered apprenticeship, sorted by yearly openings (BLS).</p><div class="chips9" role="group" aria-label="Field">' +
      [["all", "All fields"]].concat(FIELDS.map(function (x) { return [x[0], x[1]]; })).map(function (x) { return '<button type="button" class="chip9' + (f === x[0] ? " is-on" : "") + '" aria-pressed="' + (f === x[0]) + '" data-ffield="' + x[0] + '">' + x[1] + "</button>"; }).join("") + '</div><div class="pj9-grid">' + shown.map(function (j) { return jobCard(j); }).join("") + "</div>" + (list.length > shown.length ? '<p><button type="button" class="btn btn-ghost btn-sm" data-more>Show ' + Math.min(60, list.length) + " of " + list.length + "</button></p>" : "") + "</div></li>" +
      '<li class="flow9-step" id="door-docs"><span class="fn9">2</span><div><h3>Get your papers ready</h3><ul class="ck9-list"><li>Your Social Security number (employers need it for payroll and taxes).</li><li>Identity and work-authorization documents for Form I-9. <a href="https://www.uscis.gov/i-9-central/form-i-9-acceptable-documents" target="_blank" rel="noopener noreferrer">See the official list (USCIS)</a>.</li><li>Under 18? Federal rules limit hours and some tasks, and many states require a work permit. <a href="https://www.dol.gov/agencies/whd/youth-employment" target="_blank" rel="noopener noreferrer">U.S. Department of Labor youth employment rules</a>.</li><li>A simple email address and a phone number you answer.</li></ul></div></li>' +
      '<li class="flow9-step" id="door-find"><span class="fn9">3</span><div><h3>Find openings</h3><div class="where9">' +
      [["Registered apprenticeships", "Search openings by job and ZIP code on the Department of Labor’s official site.", "https://www.apprenticeship.gov/apprenticeship-job-finder", "Apprenticeship.gov job finder"],
       ["Federal internships and early careers", "USAJOBS Pathways: the Internship Program (students, including career and technical programs) and the Recent Graduates Program (within 2 years of finishing; veterans up to 6).", "https://www.usajobs.gov/help/working-in-government/unique-hiring-paths/students/", "USAJOBS students & grads"],
       ["Free local help", "American Job Centers offer free job search help, workshops and training referrals.", "https://www.careeronestop.org/LocalHelp/AmericanJobCenters/find-american-job-centers.aspx", "Find a center (CareerOneStop)"],
       ["Job Corps (ages 16–24)", "A free, federally funded education and career training program.", "https://www.jobcorps.gov/", "jobcorps.gov"],
       ["School and college job boards", "Most high schools, community colleges and universities run a career center and an online job board for students and recent grads. Ask your career center for access."],
       ["Company career pages", "Search “[company] careers early talent” or “students”. Many employers post internships and apprenticeships only on their own site."],
       ["Unions and trade groups", "Many construction and industrial apprenticeships are run by joint labor-management committees. The Apprenticeship.gov finder lists sponsors near you."]].map(function (w) { return '<div class="where9-card glow9"><strong>' + w[0] + "</strong><p>" + w[1] + "</p>" + (w[2] ? '<a href="' + w[2] + '" target="_blank" rel="noopener noreferrer">' + w[3] + " ↗</a>" : "") + "</div>"; }).join("") + "</div></div></li>" +
      '<li class="flow9-step"><span class="fn9">4</span><div><h3>Write a no-experience resume</h3><div class="two9"><ul class="ck9-list"><li><strong>Projects:</strong> class projects, things you built, fixed or organized.</li><li><strong>Volunteering, clubs, sports:</strong> name the role and one result.</li><li><strong>Care and home work:</strong> babysitting, caregiving, family business count.</li><li><strong>Quick credentials:</strong> CPR/First Aid, OSHA 10, a food handler card, or a free online course that fits the job.</li><li><strong>Skills line:</strong> tools you use, languages you speak.</li></ul><div class="box9"><p class="cite">Try a summary line like:</p><p class="tmpl9">“Reliable, fast-learning [student/graduate] with [skill] and [skill], looking for an entry-level [JOB] role where I can grow into [next step].”</p><a class="btn btn-sm" href="' + href("resume-builder") + '">Open the resume builder</a></div></div></div></li>' +
      '<li class="flow9-step"><span class="fn9">5</span><div><h3>Reach out (cold outreach that works)</h3><p class="cite">Short, specific, and easy to say yes to. Send to a hiring manager, a recruiter, or someone doing the job (people you find on company sites or professional networks). Personalize every one; never mass-send.</p><pre class="tmpl9 pre9" id="outreach9">' + esc(OUTREACH) + '</pre><button type="button" class="btn btn-ghost btn-sm" data-copyout>Copy template</button></div></li>' +
      '<li class="flow9-step"><span class="fn9">6</span><div><h3>Show what you can do</h3><p class="cite">No experience? Build proof. Pick one that fits your job:</p><div class="chips9 chips9-static"><span class="chip9">Before/after photos of a repair or build</span><span class="chip9">A small website or app</span><span class="chip9">A spreadsheet that tracks something real</span><span class="chip9">A short video you edited</span><span class="chip9">A care or safety plan you wrote</span><span class="chip9">A logbook of practice hours</span></div>' + (PUB_PLUS ? '<p class="cite">Then practice interviews: <a href="' + href("account/prep") + '">Plus interview packs</a>.</p>' : "") + '</div></li></ol>' +
      '<div class="rights9 box9"><h3>Know your rights</h3><ul class="cite-list"><li>Unpaid internships at for-profit companies must meet the “primary beneficiary” test. <a href="https://www.dol.gov/agencies/whd/fact-sheets/71-flsa-internships" target="_blank" rel="noopener noreferrer">DOL Fact Sheet #71</a>.</li><li>Real employers don’t charge you to apply or train. Check postings with <a href="' + href("scam-check") + '">Scam Check</a>.</li><li>Pathways eligibility rules: <a href="https://www.opm.gov/policy-data-oversight/hiring-information/students-recent-graduates/" target="_blank" rel="noopener noreferrer">OPM Students &amp; Recent Graduates</a>.</li></ul><p class="cite">' + esc(F.src ? F.src.rapids : "") + "</p></div>";
  }
  function compare(a, b) {
    function row(lbl, x, y, note) { return "<tr><th>" + lbl + "</th><td>" + x + "</td><td>" + y + "</td>" + (note ? "<td class=\"cite\">" + note + "</td>" : "<td></td>") + "</tr>"; }
    return '<table class="tbl9 cmp9"><thead><tr><th></th><th>' + esc(a.t) + "</th><th>" + esc(b.t) + "</th><th></th></tr></thead><tbody>" +
      row("Preparation", jz(a) || "—", jz(b) || "—", "O*NET Job Zone") + row("Entry education", esc(edu(a)), esc(edu(b)), "BLS typical entry") + row("Training", esc(a.j || "—"), esc(b.j || "—"), "BLS on-the-job") +
      row("License", a.L >= 2 ? "Listed in many states" : a.L ? "Some states / federal" : "None listed", b.L >= 2 ? "Listed in many states" : b.L ? "Some states / federal" : "None listed", "Confirm with your state board") +
      row("Median pay", money(a.w), money(b.w), "BLS estimate, not a promise") + row("Apprenticeship", rap(a.c).length ? "Yes" : "—", rap(b.c).length ? "Yes" : "—", "DOL registered") + "</tbody></table>";
  }
  function gap(a, b) {
    var g = [];
    if (b.ed != null && a.ed != null && b.ed > a.ed) g.push("<strong>Education:</strong> the typical entry for " + esc(b.t) + " is " + esc(M.edu[b.ed]) + " (you’re coming from a job where it’s " + esc(M.edu[a.ed]) + ").");
    if (b.L && !a.L) g.push("<strong>License:</strong> CareerOneStop lists a related license for " + esc(b.t) + ". Check your state board before paying for training.");
    var bc = CE && CE.by && CE.by[b.c] ? CE.by[b.c].l.filter(function (p) { return p[1] === "r"; }).slice(0, 2).map(function (p) { return CE.cert[p[0]] && CE.cert[p[0]].n; }).filter(Boolean) : [];
    if (bc.length) g.push("<strong>Certifications employers ask for:</strong> " + bc.map(esc).join("; ") + " (CareerOneStop).");
    if (b.x && b.x !== "None") g.push("<strong>Experience:</strong> BLS lists " + esc(b.x.toLowerCase()) + " in a related job. Your current work may count; say how on your resume.");
    if (rap(b.c).length) g.push("<strong>Bridge:</strong> a registered apprenticeship (" + esc(rap(b.c).slice(0, 2).join(", ")) + ") lets you earn while you train.");
    if (!g.length) g.push("No big formal gap shows in the official data. Focus on skills and a resume that translates your experience.");
    return '<ul class="gap9">' + g.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
  }
  function switchPane(st) {
    var a = st.cur ? BY[st.cur.c] : null, b = st.tgt ? BY[st.tgt.c] : null;
    var near = a ? (F.related[a.c] || []).map(function (c) { return BY[c]; }).filter(Boolean) : [];
    return '<div class="pth9-intro"><h2>Switch careers without starting from zero</h2><p class="sub">Tell us where you are and where you want to go. We’ll compare them using official data and show the gap to close.</p></div>' +
      '<ol class="flow9"><li class="flow9-step"><span class="fn9">1</span><div><h3>Your current job</h3><div id="sw-cur"></div>' + (a ? '<p class="picked9">Now: <strong>' + esc(st.cur.t) + "</strong></p>" : "") + "</div></li>" +
      '<li class="flow9-step"><span class="fn9">2</span><div><h3>Where you want to go</h3>' + (near.length ? '<p class="cite">Jobs O*NET lists as closely related to yours:</p><div class="chips9">' + near.map(function (j) { return '<button type="button" class="chip9' + (b && b.c === j.c ? " is-on" : "") + '" data-tgt="' + j.c + '">' + esc(j.t) + "</button>"; }).join("") + '</div><p class="st9-or">Or any job</p>' : "") + '<div id="sw-tgt"></div></div></li>' +
      (a && b ? '<li class="flow9-step"><span class="fn9">3</span><div><h3>Side by side</h3>' + (window.SR_GAP29 ? (function (R) { return '<p class="gap29-mini"><strong>' + R.label + "</strong> · estimate from official data (" + R.n + (R.n === 1 ? " point" : " points") + "). Open the roadmap for the full gap.</p>"; })(SR_GAP29.rule(a, b)) : "") + compare(a, b) + "<h3>Gap to close</h3>" + gap(a, b) + '<p class="row9"><a class="btn" href="' + href("job/" + b.c + (st.tgt.v ? "/" + st.tgt.v : "")) + (SINGLE || st.tgt.v ? "" : "&from=" + encodeURIComponent(a.c)) + '">Open the ' + esc(st.tgt.t) + ' roadmap</a>' + (PUB_ACCT ? '<button type="button" class="btn btn-ghost" data-savetgt>Save to my account</button>' : "") + '</p></div></li>' : "") +
      '</ol><div class="box9 rights9"><h3>Bridges for career changers</h3><ul class="cite-list"><li><strong>Apprenticeships</strong> aren’t only for teens; many take adults changing careers.</li><li><strong>Returnships</strong> are paid internships some employers run for people returning to work or switching fields. Search “[company] returnship”.</li><li><strong>Short certificates</strong> from community colleges or exam bodies can prove a new skill quickly. Check each job’s Certifications list.</li><li><strong>Translate your experience:</strong> the <a href="' + href("resume-builder") + '">resume builder</a> helps you rewrite old duties as results that fit the new job.</li></ul></div>';
  }
  function levelPane(st) {
    var a = st.cur ? BY[st.cur.c] : null;
    var up = a ? (F.related[a.c] || []).map(function (c) { return BY[c]; }).filter(function (j) { return j && ((j.z || 0) > (a.z || 0) || (j.w || 0) > (a.w || 0) * 1.08); }).sort(function (x, y) { return (y.w || 0) - (x.w || 0); }) : [];
    var cs = a && CE && CE.by && CE.by[a.c] ? CE.by[a.c].l.slice(0, 6).map(function (p) { var c = CE.cert[p[0]]; return c ? { n: c.n, r: p[1] === "r", o: c.o } : null; }).filter(Boolean) : [];
    return '<div class="pth9-intro"><h2>Level up where you are</h2><p class="sub">Next roles up from your job, the certifications that count, and how to ask for more.</p></div>' +
      '<ol class="flow9"><li class="flow9-step"><span class="fn9">1</span><div><h3>Your job now</h3><div id="lv-cur"></div>' + (a ? '<p class="picked9">Now: <strong>' + esc(st.cur.t) + "</strong> · " + jz(a) + (a.w ? " · " + money(a.w) + " median (BLS estimate)" : "") + "</p>" : "") + "</div></li>" +
      (a ? '<li class="flow9-step"><span class="fn9">2</span><div><h3>Next rungs</h3>' + (up.length ? '<div class="pj9-grid">' + up.slice(0, 6).map(function (j) { var d = j.w && a.w ? j.w - a.w : null; return jobCard(j, d && d > 0 ? '<em class="up9">+' + money(d) + " median vs. now (BLS estimate)</em>" : ""); }).join("") + "</div>" : '<p class="cite">O*NET doesn’t list a related job with more preparation or higher median pay. Look at certifications and leadership roles in your field.</p>') + "</div></li>" +
        '<li class="flow9-step"><span class="fn9">3</span><div><h3>Certifications that count</h3>' + (cs.length ? '<ul class="ck9-list">' + cs.map(function (c) { return "<li><strong>" + esc(c.n) + "</strong>" + (c.o ? " · " + esc(c.o) : "") + (c.r ? ' <span class="tag">Often requested</span>' : "") + "</li>"; }).join("") + '</ul><p class="cite">Confirm requirements with the issuer and your state board. <a href="' + href("sources") + '">Sources &amp; data notes</a></p>' : '<p class="cite">No certification is linked to this job in CareerOneStop’s data.</p>') + '<p><a class="btn btn-ghost btn-sm" href="' + href("job/" + a.c) + '#certs">See them on your roadmap</a></p></div></li>' +
        '<li class="flow9-step"><span class="fn9">4</span><div><h3>Ask for more</h3><ul class="ck9-list"><li>Keep a “wins” list: numbers, praise, problems you solved.</li><li>Ask your manager what the next level needs, and agree on a date to check in.</li><li>Volunteer for one stretch project that the next role does.</li><li>Bring the BLS median and your wins to the pay conversation.' + (PUB_PLUS ? ' <a href="' + href("account/prep") + '">Plus negotiation scripts</a>' : "") + '</li></ul></div></li>' : "") + "</ol>";
  }
  function pathsPage() {
    var host = document.getElementById("paths9"); if (!host) return;
    var u = A.user(), pj = u && u.profile && u.profile.job;
    var st = { p: H.sub() || (u && u.profile && u.profile.path) || "first", field: null, more: false, cur: null, tgt: null };
    if (pj) { if (st.p === "switch") st.tgt = pj; else if (st.p === "level") st.cur = pj; }
    function render() {
      var tabs = document.querySelectorAll("[data-ptab]");
      tabs.forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-ptab") === st.p ? "true" : "false"); b.classList.toggle("is-on", b.getAttribute("data-ptab") === st.p); });
      host.innerHTML = st.p === "indie" && window.SR_INDIE_PANE ? SR_INDIE_PANE() : st.p === "switch" ? switchPane(st) : st.p === "level" ? levelPane(st) : firstPane(st);
      if (window.SR9_REVEAL_IN) SR9_REVEAL_IN(host);
      host.querySelectorAll("[data-ffield]").forEach(function (b) { b.onclick = function () { st.field = b.getAttribute("data-ffield"); st.more = false; render(); }; });
      var mo = host.querySelector("[data-more]"); if (mo) mo.onclick = function () { st.more = true; render(); };
      host.querySelectorAll("[data-door]").forEach(function (b) { b.onclick = function () { var d = b.getAttribute("data-door"); var t = host.querySelector(d === "entry" ? ".flow9-step" : "#door-find"); if (t) t.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "start" }); }; });
      var co = host.querySelector("[data-copyout]"); if (co) co.onclick = function () { H.copy(OUTREACH); H.toast("Template copied. Personalize it before you send."); };
      var c1 = host.querySelector("#sw-cur, #lv-cur"); if (c1) window.SR9_JOBPICKER(c1, function (it) { st.cur = it; render(); }, "Your current job, e.g. cashier, medical assistant");
      var c2 = host.querySelector("#sw-tgt"); if (c2) window.SR9_JOBPICKER(c2, function (it) { st.tgt = it; render(); }, "The job you want, e.g. electrician");
      host.querySelectorAll("[data-tgt]").forEach(function (b) { b.onclick = function () { var j = BY[b.getAttribute("data-tgt")]; st.tgt = { c: j.c, v: null, t: j.t }; render(); }; });
      var sv = host.querySelector("[data-savetgt]"); if (sv) sv.onclick = function () { if (!A.user()) { location.href = href("start/switch"); return; } A.update(function (x) { if (!x.saved.some(function (s) { return s.c === st.tgt.c; })) x.saved.unshift({ c: st.tgt.c, v: st.tgt.v, t: st.tgt.t, ts: Date.now() }); x.profile = x.profile || {}; x.profile.job = st.tgt; x.profile.path = "switch"; }); H.toast("Saved to your account."); };
    }
    document.querySelectorAll("[data-ptab]").forEach(function (b) { b.onclick = function () { st.p = b.getAttribute("data-ptab"); render(); if (!SINGLE) history.replaceState(null, "", "?p=" + st.p); else history.replaceState(null, "", "#paths/" + st.p); }; });
    render();
    window.addEventListener("sr:route", function (e) { var m = /^paths(?:\/(\w+))?/.exec(e.detail); if (m) { st.p = m[1] || st.p; render(); } });
  }

  /* ======================= 3-STEP DEMO ======================= */
  var DEMO_JOBS = [["29-1141.00", null, "Registered Nurse"], ["47-2111.00", null, "Electrician"], ["43-5021.00", "medical-courier", "Medical courier"], ["15-1252.00", null, "Software developer"], ["27-4032.00", "video-creator", "Video creator"], ["31-9091.00", null, "Dental assistant"]];
  function demoSteps(c, v) {
    var j = BY[c]; if (!j) return [];
    var V = v && CE && CE.variants[v], s = [];
    s.push({ h: "Meet the entry education", b: edu(j), gate: true });
    if (j.L) s.push({ h: "Get the license in your state", b: j.lt ? "For example: " + j.lt.slice(0, 2).join("; ") : "CareerOneStop lists a license for this job. Confirm with your state board.", gate: true });
    if (V && V.req && V.req.length) s.push({ h: "Complete the required training", b: V.req.map(function (k2) { return CE.cur[k2] ? CE.cur[k2].n : k2; }).slice(0, 2).join(" · "), gate: true });
    var rc = CE && CE.by && CE.by[c] ? CE.by[c].l.filter(function (p) { return p[1] === "r"; }).map(function (p) { return CE.cert[p[0]]; }).filter(Boolean)[0] : null;
    if (rc) s.push({ h: "Earn a certification employers ask for", b: rc.n });
    s.push({ h: "Build experience", b: j.j || j.x || "Projects, volunteering or an entry-level role" });
    if (rap(c).length) s.push({ h: "Or: join a registered apprenticeship", b: rap(c).slice(0, 2).join(" · ") });
    return s.slice(0, 5);
  }
  function demoPage() {
    var host = document.getElementById("demo9"); if (!host) return;
    var st = { step: 1, c: null, v: null, t: null, have: {} };
    function bar() { return '<ol class="stepper9" aria-label="Demo progress">' + ["Pick a job", "See your steps", "Your receipt"].map(function (t, i) { var n = i + 1; return '<li class="' + (n < st.step ? "done" : n === st.step ? "on" : "") + '"' + (n === st.step ? ' aria-current="step"' : "") + "><span>" + (n < st.step ? "✓" : n) + "</span>" + t + "</li>"; }).join("") + "</ol>"; }
    function render() {
      var html = '<div class="demo9-top">' + bar() + '<a class="link-btn demo9-skip" href="' + href(st.c ? "job/" + st.c + (st.v ? "/" + st.v : "") : "start") + '">Skip demo →</a></div>';
      if (st.step === 1) {
        html += '<div class="st9-pane"><h2>Pick a job</h2><p class="sub">Tap one, or search any job.</p><div class="demo9-jobs">' + DEMO_JOBS.map(function (d) { return '<button type="button" class="idea9 glow9" data-dj="' + d[0] + "|" + (d[1] || "") + '"><strong>' + d[2] + "</strong><small>" + (BY[d[0]] && BY[d[0]].w ? k(BY[d[0]].w) + " median (BLS)" : "") + "</small></button>"; }).join("") + '</div><div class="st9-search"><p class="st9-or">Or search</p><div id="demo9-jp"></div></div></div>';
      } else if (st.step === 2) {
        var steps = demoSteps(st.c, st.v);
        html += '<div class="st9-pane"><h2>Your steps to become a ' + esc(st.t) + '</h2><p class="sub">Tap each step you’ve already done. Hard requirements are marked.</p><ol class="dsteps9">' + steps.map(function (s, i) { var on = !!st.have[i]; return '<li class="' + (on ? "is-done" : "") + '"><button type="button" class="dstep9 glow9" data-have="' + i + '" aria-pressed="' + on + '"><span class="dck9" aria-hidden="true"></span><span><strong>' + esc(s.h) + (s.gate ? ' <em class="gate9">Required</em>' : "") + "</strong><small>" + esc(s.b) + "</small></span></button></li>"; }).join("") + '</ol><div class="st9-nav"><button type="button" class="btn btn-ghost" data-back>Back</button><button type="button" class="btn btn-lg" data-next>See my receipt</button></div></div>';
      } else {
        var steps2 = demoSteps(st.c, st.v), gates = steps2.filter(function (s) { return s.gate; }), extra = steps2.filter(function (s) { return !s.gate; });
        var gHave = steps2.filter(function (s, i) { return s.gate && st.have[i]; }).length, eHave = steps2.filter(function (s, i) { return !s.gate && st.have[i]; }).length;
        var elig = gates.length ? Math.round(gHave / gates.length * 100) : 100, stand = extra.length ? Math.round(eHave / extra.length * 100) : 0;
        html += '<div class="st9-pane demo9-rcpt"><div class="rcpt9 a-print-in"><p class="rcpt9-h">SKILLRECEIPT · DEMO</p><h2>' + esc(st.t) + '</h2><ul>' + steps2.map(function (s, i) { return '<li class="' + (st.have[i] ? "y" : "n") + '"><span>' + (st.have[i] ? "✓" : "○") + "</span>" + esc(s.h) + "</li>"; }).join("") + '</ul><div class="rcpt9-scores"><div><strong data-to="' + elig + '">0</strong><small>Eligible</small></div><div><strong data-to="' + stand + '">0</strong><small>Stand-out</small></div></div><p class="rcpt9-next">' + (elig < 100 ? "Next: " + esc(steps2.filter(function (s, i) { return s.gate && !st.have[i]; })[0].h) : stand < 100 ? "Next: " + esc(steps2.filter(function (s, i) { return !s.gate && !st.have[i]; })[0].h) : "You’ve checked every step. Time to apply.") + '</p><p class="rcpt9-fine">Demo score from your own answers. For your planning only; not for employment decisions. Doesn’t guarantee hiring.</p></div>' +
          '<div class="demo9-cta"><h2>That’s it. Your real roadmap has every step, certification and course.</h2><a class="btn btn-lg" href="' + href("job/" + st.c + (st.v ? "/" + st.v : "")) + '">Get my real roadmap</a><a class="btn btn-ghost btn-lg" href="' + href(PUB_ACCT ? "start" : "all-jobs") + '">' + (PUB_ACCT ? "Create an account" : "Browse all roadmaps") + '</a><button type="button" class="link-btn" data-restart>Try another job</button></div></div>';
      }
      host.innerHTML = html;
      host.querySelectorAll("[data-dj]").forEach(function (b) { b.onclick = function () { var p = b.getAttribute("data-dj").split("|"); st.c = p[0]; st.v = p[1] || null; st.t = b.querySelector("strong").textContent; st.have = {}; st.step = 2; render(); }; });
      var jp = host.querySelector("#demo9-jp"); if (jp) window.SR9_JOBPICKER(jp, function (it) { st.c = it.c; st.v = it.v; st.t = it.t; st.have = {}; st.step = 2; render(); });
      host.querySelectorAll("[data-have]").forEach(function (b) { b.onclick = function () { var i = b.getAttribute("data-have"); st.have[i] = !st.have[i]; b.setAttribute("aria-pressed", st.have[i]); b.parentNode.classList.toggle("is-done", st.have[i]); }; });
      var bk = host.querySelector("[data-back]"); if (bk) bk.onclick = function () { st.step = 1; render(); };
      var nx = host.querySelector("[data-next]"); if (nx) nx.onclick = function () { st.step = 3; render(); count(); };
      var rs = host.querySelector("[data-restart]"); if (rs) rs.onclick = function () { st = { step: 1, have: {} }; render(); };
    }
    function count() { host.querySelectorAll("[data-to]").forEach(function (el) { var to = +el.getAttribute("data-to"); if (REDUCE) { el.textContent = to; return; } var t0 = null; (function f(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(performance.now()); }); }
    render();
  }

  /* ======================= PRIVACY CHOICES ======================= */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-dns-optout]"); if (!b) return;
    var c = H.consent() || { essential: true }; c.saleShare = "opted_out"; c.dnsTs = new Date().toISOString(); A.set("sr_consent", c);
    if (A.user()) A.update(function (x) { x.privacy = x.privacy || {}; x.privacy.optOut = true; });
    H.renderPrivacyBadges(); H.toast("You’re opted out" + (A.user() ? " on your account." : " in this browser."));
  });

  /* static markup helpers: data-h9 (route-aware links) and data-art (inline SVG scenes) */
  function statics(scope) {
    (scope || document).querySelectorAll("[data-h9]").forEach(function (a) { a.setAttribute("href", href(a.getAttribute("data-h9"))); });
    (scope || document).querySelectorAll("[data-art]").forEach(function (el) { if (!el.firstChild && window.SR_ART && SR_ART[el.getAttribute("data-art")]) el.innerHTML = SR_ART[el.getAttribute("data-art")]; });
  }
  statics(); window.addEventListener("sr:route", function () { statics(); });
  pricing(); referralsPage(); pathsPage(); demoPage();
})();
