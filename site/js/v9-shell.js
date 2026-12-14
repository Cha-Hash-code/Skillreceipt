/* SkillReceipt v9 shell: header + full-screen menu + footer, animated page backgrounds and hero scenes,
   cookie consent + GPC, pause-animations switch, referral banner, first-visit welcome, toasts, paid-link labels.
   Works in the multi-file site and the single-file build (window.SR_SINGLE, hash routes). */
(function () {
  var SINGLE = !!window.SR_SINGLE, CFG = window.SR_CONFIG || {}, LCH = CFG.launch || {};
  var PUB_ACCT = LCH.publicAccounts !== false, PUB_PLUS = LCH.publicPlus !== false, PUB_SUG = LCH.publicSuggestions !== false, PUB_REF = LCH.publicReferrals !== false;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  var REDUCE = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var HTML = document.documentElement;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var A = window.SRAcct, AU = window.SRAuth;

  /* ---------- links that work in both builds ---------- */
  var LEGAL_PAGES = { terms: "terms", privacy: "privacy", cookies: "cookies", affiliate: "affiliate-disclosure", "affiliate-disclosure": "affiliate-disclosure", subscription: "subscription-terms", "subscription-terms": "subscription-terms", refunds: "refunds", "referral-terms": "referral-terms", accessibility: "accessibility", dmca: "dmca", "do-not-sell": "do-not-sell", community: "community-guidelines", "community-guidelines": "community-guidelines", "not-advice": "disclaimers", disclaimers: "disclaimers", "email-consent": "email-consent" };
  function href(p) {
    p = String(p || "home");
    var m;
    if (SINGLE) return "#" + p;
    if (p === "home") return (root || "./");
    if (p === "roadmaps") return root + "roadmaps/";
    if ((m = /^paths\/(\w+)$/.exec(p))) return root + "paths?p=" + m[1];
    if ((m = /^start\/(\w+)$/.exec(p))) return root + "start?path=" + m[1];
    if ((m = /^account\/([\w-]+)$/.exec(p))) return root + "account?tab=" + m[1];
    if ((m = /^job\/([^\/]+)(?:\/(.+))?$/.exec(p))) return (window.SR_DIRECTORY && SR_DIRECTORY.jobHref) ? SR_DIRECTORY.jobHref(decodeURIComponent(m[1]), m[2] ? decodeURIComponent(m[2]) : "") : root + "job?c=" + encodeURIComponent(m[1]) + (m[2] ? "&v=" + encodeURIComponent(m[2]) : "");
    if ((m = /^all-jobs\/q=(.*)$/.exec(p))) return root + "all-jobs?q=" + m[1];
    if ((m = /^(resume-builder|linkedin-builder)\/(.+)$/.exec(p))) return root + m[1] + ".html?" + m[2];
    /* v89: Work for yourself / Go independent is merged into the Make money page: independent -> make-money?type=indie */
    if (p === "independent") return root + "make-money?type=indie";
    if ((m = /^independent\/([\w-]+)$/.exec(p))) return root + "make-money?type=indie&i=" + m[1];
    if ((m = /^make-money\/([\w-]+)$/.exec(p))) return root + "make-money.html?g=" + m[1];
    return (p === "index" ? (root || "./") : root + p);
  }
  function pageId() {
    if (SINGLE) { var s = document.querySelector(".page-section.is-active"); return s ? s.id : "home"; }
    return (document.body.getAttribute("data-page") || "index.html").replace(/^articles\//, "").replace(/\.html$/, "").replace(/^index$/, "home");
  }
  function sub() { /* hash sub-route in single file, query in multi */
    if (SINGLE) { var h = location.hash.replace(/^#/, ""); var i = h.indexOf("/"); return i > 0 ? h.slice(i + 1) : ""; }
    var q = new URLSearchParams(location.search); return q.get("p") || q.get("path") || q.get("tab") || "";
  }
  function toast(msg, kind) {
    var t = document.getElementById("sr-toast");
    if (!t) { t = document.createElement("div"); t.id = "sr-toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    t.className = "sr-toast9 on " + (kind || ""); t.textContent = msg;
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove("on"); }, 3200);
  }
  function copy(text) {
    return (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject()).catch(function () {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) {} ta.remove();
    });
  }

  /* ---------- consent (essential sr_consent) + GPC ---------- */
  var GPC = navigator.globalPrivacyControl === true;
  /* v91 one-time re-prompt: a cookie choice saved before "cookies-v91" (e.g. v90's "cookies-v90") no longer counts as a decision.
     consent() hides such an old choice's decided/marketing flags (other fields such as ads, analytics, sale/share opt-out are kept),
     so the banner shows once more and the Meta/TikTok pixels stay off until the visitor chooses again. Any choice made in the
     banner or in Cookie settings is saved with version "cookies-v91" (setConsent) and is then respected on later visits. */
  var CONSENT_VERSION = "cookies-v91";
  function storedConsent() { return (A && A.get("sr_consent", null)) || null; }
  function consentIsCurrent(c) { return !!(c && c.version === CONSENT_VERSION); }
  function consent() {
    var c = storedConsent();
    if (!c || consentIsCurrent(c)) return c;
    return Object.assign({}, c, { decided: false, marketing: false, staleChoice: true });
  }
  function setConsent(c) {
    c.ts = new Date().toISOString(); c.version = CONSENT_VERSION; c.gpc = GPC; if (GPC) c.marketing = false;
    if (GPC) c.saleShare = "opted_out";
    A.set("sr_consent", c);
    if (!c.preferences) { A.del("sr_prefs"); }
    if (A.user()) A.update(function (u) { u.privacy = u.privacy || {}; if (c.saleShare === "opted_out") u.privacy.optOut = true; u.privacy.gpc = GPC; });
    renderPrivacyBadges();
    try { document.dispatchEvent(new CustomEvent("sr-consent-change", { detail: c })); } catch (x) { /* ignore */ }
    if (window.SR_TRACK && typeof SR_TRACK.refreshPixels === "function") SR_TRACK.refreshPixels();
    if (welcomeWait) { welcomeWait = false; setTimeout(welcome, 450); }
  }
  function prefsAllowed() { var c = consent(); return !!(c && c.preferences); }
  function prefs() { return prefsAllowed() ? A.get("sr_prefs", {}) : JSON.parse(sessionStorage.getItem("sr_prefs") || "{}"); }
  function savePrefs(p) { if (prefsAllowed()) A.set("sr_prefs", p); else sessionStorage.setItem("sr_prefs", JSON.stringify(p)); }
  if (GPC) { var c0 = storedConsent() || {}; if (c0.saleShare !== "opted_out") { c0.saleShare = "opted_out"; c0.essential = true; A.set("sr_consent", Object.assign(c0, { gpc: true, ts: new Date().toISOString() })); } }

  function consentBanner() {
    if (consent() && consent().decided) return;
    if (document.getElementById("sr-cookie")) return;
    var d = document.createElement("section");
    d.id = "sr-cookie"; d.className = "cookie9"; d.setAttribute("aria-label", "Cookie choices");
    d.innerHTML = '<div class="cookie9-in"><p><strong>Cookies, your call.</strong> We always use essential storage to keep you signed in and remember this choice. <strong>If you accept,</strong> we also remember preferences (like the pause-animations switch) and load the Meta Pixel and TikTok Pixel, which count page views to help us measure and improve the reach of our posts and any future ads. They may set cookies such as <code>_fbp</code> and <code>_ttp</code>. <strong>If you decline,</strong> neither pixel loads. Analytics and personalized ads stay off unless you turn them on in Settings; free pages show labelled Google AdSense ads, which are non-personalized by default. ' + (GPC ? '<span class="gpc-badge">GPC signal honored</span> Your browser sends Global Privacy Control, so the pixels stay off either way. ' : "") + 'You can change this any time with <em>Cookie settings</em> in the footer. <a href="' + href("cookies") + '">Cookie policy</a> · <a href="' + href("privacy") + '#marketing-pixels">Privacy policy</a></p>' +
      '<div class="cookie9-btns"><button type="button" class="btn btn-ghost btn-sm" data-ck="decline">Decline</button><button type="button" class="btn btn-ghost btn-sm" data-ck="accept">Accept</button><button type="button" class="link-btn" data-ck="settings">Settings</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ck]"); if (!b) return;
      var k = b.getAttribute("data-ck");
      if (k === "settings") { openCookieSettings(); return; }
      var yes = k === "accept";
      setConsent({ decided: true, essential: true, preferences: yes, analytics: false, marketing: yes && !GPC, ads: "non-personalized" });
      d.remove(); toast(yes ? (GPC ? "Saved: preferences on. Pixels stay off (GPC)." : "Saved: preferences and Meta/TikTok pixels on.") : "Saved: essential only. Pixels off.");
    });
  }
  function openCookieSettings() {
    var c = consent() || {};
    var m = modal("m-cookies", "Cookie settings",
      '<form class="ck-form"><label class="sw9"><input type="checkbox" checked disabled> <span><strong>Essential</strong> — sign-in session, security, remembering this choice. Always on.</span></label>' +
      '<label class="sw9"><input type="checkbox" name="preferences"' + (c.preferences ? " checked" : "") + '> <span><strong>Preferences</strong> — remember filters and the pause-animations switch on this device.</span></label>' +
      '<label class="sw9"><input type="checkbox" name="ads"' + (c.ads === "personalized" && !GPC ? " checked" : "") + (GPC ? " disabled" : "") + '> <span><strong>Personalized ads</strong> — let ad partners use cookies to tailor the few labelled ads on free pages. Off by default; when off, ads are non-personalized (Google may still use cookies to serve and measure them). Plus members see no ads.' + (GPC ? " Turned off because your browser sends Global Privacy Control." : "") + " Ads are served by Google AdSense.</span></label>" +
      '<label class="sw9"><input type="checkbox" name="analytics"' + (c.analytics ? " checked" : "") + '> <span><strong>Analytics</strong> — Cloudflare Web Analytics (cookieless, operated by Cloudflare; aggregate page views, no personal profiles) and an optional anonymous first-party cookie (<code>sr_aid</code>) so we can count unique and returning visits. Off by default. A separate cookieless unique count on our servers (a daily hash; no cookie and no stored IP) still runs.</span></label>' +
      '<label class="sw9"><input type="checkbox" name="marketing"' + (c.marketing && !GPC ? " checked" : "") + (GPC ? " disabled" : "") + '> <span><strong>Marketing / pixel measurement</strong> — load the Meta Pixel and TikTok Pixel (page views only) so we can measure and improve the reach of our posts and any future ads. They may set cookies such as <code>_fbp</code> and <code>_ttp</code>. Off by default; nothing loads from Meta or TikTok until you turn this on. Turning it off stops them from the next page you open.' + (GPC ? " Turned off because your browser sends Global Privacy Control." : "") + '</span></label>' +
      '<p class="cite">' + (GPC ? '<span class="gpc-badge">GPC signal honored</span> Your browser’s Global Privacy Control is treated as an opt-out of sale/sharing. ' : "") + 'Google AdSense may set advertising cookies on free pages. <a href="' + href("cookies") + '">Cookie policy</a> · <a href="' + href("do-not-sell") + '">Your Privacy Choices</a></p>' +
      '<p class="mod-actions"><button type="submit" class="btn">Save choices</button></p></form>');
    var f = m.querySelector("form");
    f.onsubmit = function (e) { e.preventDefault(); setConsent({ decided: true, essential: true, preferences: f.preferences.checked, analytics: !!f.analytics.checked, marketing: !!(f.marketing && f.marketing.checked) && !GPC, ads: f.ads.checked && !GPC ? "personalized" : "non-personalized" }); if (window.SR12) SR12.placeAds(); var b = document.getElementById("sr-cookie"); if (b) b.remove(); m.close(); toast("Cookie choices saved."); };
    window.SR_OPEN_MODAL ? SR_OPEN_MODAL("m-cookies") : m.showModal();
  }
  function renderPrivacyBadges() {
    document.querySelectorAll("[data-gpc-status]").forEach(function (el) {
      var c = consent() || {}, u = A.user();
      el.innerHTML = GPC ? '<span class="gpc-badge">GPC signal honored</span> Your browser sent a Global Privacy Control signal, so sale/sharing is opted out automatically.' :
        (c.saleShare === "opted_out" || (u && u.privacy && u.privacy.optOut)) ? '<span class="gpc-badge">Opted out</span> You’re opted out of sale/sharing' + (u ? " on your account." : " in this browser.") : "Not opted out yet. SkillReceipt doesn’t sell or share personal information either way.";
    });
  }

  /* ---------- shared modal helper ---------- */
  function modal(id, title, body, wide) {
    var d = document.getElementById(id);
    if (!d) { d = document.createElement("dialog"); d.id = id; d.className = "sr-modal" + (wide ? " sr-modal-wide" : ""); d.setAttribute("aria-labelledby", id + "-t"); document.body.appendChild(d); }
    d.innerHTML = '<div class="sr-modal-head"><h2 id="' + id + '-t">' + title + '</h2><button type="button" class="sr-x" data-close aria-label="Close">×</button></div><div class="sr-modal-body">' + body + "</div>";
    return d;
  }
  function openModal(id) { var d = document.getElementById(id); if (!d) return; if (window.SR_OPEN_MODAL) SR_OPEN_MODAL(id); else if (!d.open) d.showModal(); }

  /* ---------- pause animations ---------- */
  function applyPause() { var p = prefs(); HTML.classList.toggle("sr-paused", !!p.paused); document.querySelectorAll("[data-pause-toggle]").forEach(function (b) { b.setAttribute("aria-pressed", p.paused ? "true" : "false"); b.querySelector(".pz-l") && (b.querySelector(".pz-l").textContent = p.paused ? "Play animations" : "Pause animations"); }); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-pause-toggle]"); if (!b) return;
    var p = prefs(); p.paused = !p.paused; savePrefs(p); applyPause();
    toast(p.paused ? "Animations paused." + (prefsAllowed() ? "" : " (Remembered for this visit; allow preferences to keep it.)") : "Animations on.");
  });
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-cookie-settings]"); if (b) { e.preventDefault(); openCookieSettings(); } });

  /* ---------- icons ---------- */
  var I = {
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h10M4 17h16"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    /* v14: filled head + shoulders for the header avatar button (stroke icon no longer used in the header) */
    user: '<svg class="hdr9-person" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="14.2" r="7.6" fill="#fff"/><ellipse cx="20" cy="41" rx="15.6" ry="13.4" fill="#fff"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2l2.2 6.4L20.5 11l-6.3 2.6L12 20l-2.2-6.4L3.5 11l6.3-2.6z"/></svg>'
  };
  var LOGO = (function () { var i = document.querySelector(".site-header .brand-logo, .brand-logo"); return i ? i.getAttribute("src") : root + "assets/brand/logo.svg"; })();

  /* ---------- header ---------- */
  var TOP = PUB_PLUS ? [["all-jobs", "Find jobs"], ["roadmaps", "Roadmaps"], ["paths/first", "First job"], ["paths", "Career paths"], ["make-money", "Make money yourself"], ["pricing", "Plus"]] : [["all-jobs", "Find jobs"], ["roadmaps", "Roadmaps"], ["paths/first", "First job"], ["paths", "Career paths"], ["articles", "Career guides"], ["make-money", "Make money yourself"]];
  function accountBtn() {
    /* Always show the header Sign up / Account button (v17). publicAccounts still gates
       full member-account features; the account page itself stays available (Plus plan
       panel, or a coming-soon note for everyone else). */
    var u = A.user(), plus = A.isPlus();
    if (!u && plus) return '<a class="hdr9-acct is-plus" href="' + href("account") + '" data-nav9="account" aria-label="Account" title="Account (Plus)"><span class="hdr9-ava">P</span></a>';
    if (!u) return '<a class="hdr9-signin" href="' + href("start") + '" data-nav9="start" aria-label="Sign up" title="Sign up">' + I.user + "</a>";
    var ini = (u.name || u.email || "?").trim().split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    return '<a class="hdr9-acct' + (plus ? " is-plus" : "") + '" href="' + href("account") + '" data-nav9="account" aria-label="Account" title="' + (plus ? "Account (Plus)" : "Account") + '"><span class="hdr9-ava">' + esc(ini) + "</span></a>";
  }
  function renderHeader() {
    var h = document.getElementById("site-header"); if (!h) return;
    h.className = "site-header hdr9";
    h.innerHTML = '<div class="scroll9" aria-hidden="true"><i></i></div><div class="header-inner"><a class="brand" href="' + href("home") + '"><img class="brand-logo" src="' + LOGO + '" width="190" height="46" alt="SkillReceipt home"></a>' +
      '<nav class="nav9" aria-label="Primary">' + TOP.map(function (t) { return '<a href="' + href(t[0]) + '" data-nav9="' + t[0] + '">' + t[1] + "</a>"; }).join("") + "</nav>" +
      '<div class="hdr9-actions"><a class="sug9-pill" href="' + href("suggest") + '" data-suggest aria-label="Didn’t find your job? Let us know"><span class="sug9-ping" aria-hidden="true"></span><span class="sug9-plus" aria-hidden="true">+</span><span class="sug9-l">Missing a job?</span></a>' + accountBtn() + '<button type="button" class="menu9-btn" aria-expanded="false" aria-controls="sr-menu">' + I.menu + "<span>Menu</span></button></div></div>";
    h.querySelector(".menu9-btn").addEventListener("click", openMenu);
    markNav();
  }
  function markNav() {
    var id = pageId(), s = sub();
    document.querySelectorAll("[data-nav9]").forEach(function (a) {
      var t = a.getAttribute("data-nav9"), on = t === id || (t === "paths/first" && id === "paths" && s === "first") ;
      if (t === "paths" && id === "paths" && s === "first") on = false;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }

  /* ---------- full-screen menu page ---------- */
  var GROUPS = [
    ["Start here", (PUB_SUG ? [["suggest", "Didn’t find your job? Let us know", "Tell us which job you want and we’ll add a roadmap for it"]] : []).concat(PUB_ACCT ? [["start", "Create an account", "Pick a path, pick a job, save your roadmap"]] : [["start", "Pick your career path", "Match your path to an official roadmap"]]).concat([["how-it-works", "How it works", "Four steps, shown on a real example"], ["roadmaps", "Career roadmaps by field", "How to get certified and qualified, grouped by field"], ["all-jobs", "Search all jobs", "Filter every occupation"]])],
    ["Your path", [["paths/first", "First job, internship or apprenticeship", "Never had a job? Start here"], ["paths/switch", "Switch careers", "See nearby jobs and the gap to close"], ["paths/level", "Level up where you are", "Next roles, certifications, pay talk"], ["articles", "Career guides", "Certificates, licenses and job-search tools"], ["make-money", "Make money yourself / Go independent", "Ways to earn on your own and independent trade paths. First 3 steps free"], ["future-jobs", "Jobs of the Future", "Fields that are growing"], ["remote-jobs", "Remote jobs", "Roles that often include remote work, plus federal remote openings"], ["jobs-openings", "Job openings", "Where to apply, one tap per site"], ["seasonal", "Hiring now by season", "Typical peak months for seasonal roles"], ["lookups", "Veterans and federal jobs", "Military code or GS series to civilian jobs"]]],
    ["Build", [["resume-builder", "Resume builder", "Bullets, templates, export"], ["linkedin-builder", "LinkedIn® profile kit", "Copy-paste sections"], ["scam-check", "Scam Check", "Spot fake postings"], ["reminders", "Renewal Radar", "Calendar (.ics) license & cert reminders"]]],
    (PUB_ACCT || PUB_PLUS || PUB_REF) ? ["Members", (PUB_PLUS ? [["pricing", "SkillReceipt Plus", "Job alerts, tracker and more"]] : []).concat(PUB_REF ? [["referrals", "Refer friends", "Your link and rewards"]] : []).concat(PUB_ACCT ? [["account", "Your account", "Saved roadmaps, alerts, plan"]] : [])] : null,
    ["About & legal", [["about", "About SkillReceipt", ""], ["legal", "Legal center", "Terms, privacy, cookies and more"], ["sources", "Sources & data notes", "O*NET, BLS, CareerOneStop credits"], ["do-not-sell", "Your Privacy Choices", ""], ["credits", "Photo & data credits", ""]]]
  ].filter(Boolean);
  function renderMenu() {
    var m = document.getElementById("sr-menu");
    if (!m) { m = document.createElement("div"); m.id = "sr-menu"; m.className = "menu9"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Site menu"); m.hidden = true; document.body.appendChild(m); }
    var u = A.user();
    m.innerHTML = '<div class="menu9-bg" aria-hidden="true"><i class="o1"></i><i class="o2"></i><i class="o3"></i><span class="sh s1"></span><span class="sh s2"></span><span class="sh s3"></span><span class="sh s4"></span></div>' +
      '<div class="menu9-in"><div class="menu9-top"><a class="brand" href="' + href("home") + '"><img class="brand-logo" src="' + LOGO + '" width="190" height="46" alt="SkillReceipt home"></a><button type="button" class="menu9-close" data-menu-close>' + I.x + "<span>Close</span></button></div>" +
      '<form class="menu9-search" role="search"><label for="menu9-q" class="visually-hidden">Search jobs</label>' + I.search + '<input id="menu9-q" type="search" placeholder="Search any job, e.g. electrician" autocomplete="off"><button class="btn btn-sm" type="submit">Search</button><ul class="menu9-hits" hidden></ul></form>' +
      '<div class="menu9-grid">' + GROUPS.map(function (g, gi) {
        return '<section class="menu9-group" style="--d:' + gi + '"><h2>' + g[0] + "</h2><ul>" + g[1].map(function (l) { return '<li><a href="' + href(l[0]) + '"><strong>' + l[1] + "</strong>" + (l[2] ? "<small>" + l[2] + "</small>" : "") + "</a></li>"; }).join("") + "</ul></section>";
      }).join("") + "</div>" +
      '<div class="menu9-foot">' + (PUB_ACCT ? (u ? '<a class="menu9-acct" href="' + href("account") + '"><span class="av9">' + esc((u.name || "?")[0].toUpperCase()) + "</span><span><strong>" + esc(u.name || u.email) + "</strong><small>" + (A.isPlus() ? "Plus member" : "Core account") + " · View account</small></span></a>" :
        '<a class="btn btn-ghost" href="' + href("start") + '">Sign in or sign up</a>') : "") +
      (PUB_PLUS && !A.isPlus() ? '<a class="btn plus-cta" href="' + href("pricing") + '">' + I.spark + " Get Plus · " + esc((CFG.payments || {}).plusPriceLabel || "$2.99/mo") + "</a>" : "") +
      '<button type="button" class="pz9" data-pause-toggle aria-pressed="false">' + I.pause + '<span class="pz-l">Pause animations</span></button></div></div>';
    m.addEventListener("click", function (e) { if (e.target.closest("[data-menu-close]") || e.target.closest("a[href]")) closeMenu(); });
    var f = m.querySelector(".menu9-search"), q = f.querySelector("input"), hits = f.querySelector(".menu9-hits");
    q.addEventListener("input", function () {
      var v = q.value.trim(); if (!v || !window.SR_SEARCH) { hits.hidden = true; return; }
      var r = window.SR_SEARCH(v, 6) || []; var J = window.SR_JOBS ? window.SR_JOBS.jobs : [];
      hits.innerHTML = r.map(function (x) { var j = J[x.i]; if (!j) return ""; var lab = x.al ? x.al.t : x.alt || j.t, v = x.al && x.al.v; return '<li><a href="' + href("job/" + j.c + (v ? "/" + v : "")) + '">' + esc(lab) + (lab !== j.t ? " <small>" + esc(j.t) + "</small>" : "") + "</a></li>"; }).join("");
      hits.innerHTML += '<li class="menu9-sug"><button type="button" data-suggest data-suggest-title="' + esc(v) + '">' + (r.length ? "Not here? " : "No match. ") + "Tell us the job, get a free report</button></li>"; hits.hidden = false;
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = q.value.trim();
      closeMenu();
      var ri = v && window.SR_INTENT && SR_INTENT(v);
      if (ri && window.SR_ROUTE_HREF) { location.href = ri.page === "lookups" && window.SR_LOOKUP_HREF ? SR_LOOKUP_HREF(ri.sub, "") : SR_ROUTE_HREF(ri); return; }
      location.href = SINGLE ? "#all-jobs" + (v ? "/q=" + encodeURIComponent(v) : "") : root + "all-jobs" + (v ? "?q=" + encodeURIComponent(v) : "");
    });
    applyPause();
  }
  var lastFocus = null;
  function openMenu() {
    renderMenu(); var m = document.getElementById("sr-menu"); lastFocus = document.activeElement;
    m.hidden = false; HTML.classList.add("menu-open"); requestAnimationFrame(function () { m.classList.add("is-open"); });
    var b = document.querySelector(".menu9-btn"); if (b) b.setAttribute("aria-expanded", "true");
    setTimeout(function () { var i = m.querySelector("#menu9-q"); if (i) i.focus(); }, 60);
  }
  function closeMenu() {
    var m = document.getElementById("sr-menu"); if (!m || m.hidden) return;
    m.classList.remove("is-open"); HTML.classList.remove("menu-open");
    var b = document.querySelector(".menu9-btn"); if (b) b.setAttribute("aria-expanded", "false");
    setTimeout(function () { m.hidden = true; }, REDUCE ? 0 : 260);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("keydown", function (e) {
    var m = document.getElementById("sr-menu"); if (!m || m.hidden) return;
    if (e.key === "Escape") { closeMenu(); return; }
    if (e.key === "Tab") { var f = m.querySelectorAll("a[href],button,input"); var first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  });

  /* ---------- footer ---------- */
  var ONET = 'This page includes information from the <a href="https://www.onetcenter.org/database.html" target="_blank" rel="noopener noreferrer">O*NET 31.0 Database</a> by the U.S. Department of Labor, Employment and Training Administration (<a href="https://www.dol.gov/agencies/eta" target="_blank" rel="noopener noreferrer">USDOL/ETA</a>). Used under the <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> license. O*NET® is a trademark of USDOL/ETA. SkillReceipt has modified all or some of this information. USDOL/ETA has not approved, endorsed, or tested these modifications.';
  window.SR_ONET_CREDIT = ONET;
  function renderFooter() {
    var f = document.getElementById("site-footer"); if (!f) return;
    f.className = "site-footer ftr9 ftr65";
    var legal = (CFG.legal || []).map(function (l) { return '<li><a href="' + href(LEGAL_PAGES[l[0]] || l[0]) + '">' + esc(l[1]) + "</a></li>"; }).join("");
    f.innerHTML = '<div class="ftr9-wave" aria-hidden="true"><svg viewBox="0 0 1440 60" preserveAspectRatio="none"><path d="M0 30 C 240 70, 480 -10, 720 30 S 1200 70, 1440 30 V60 H0Z" fill="currentColor"/></svg></div>' +
      '<div class="ftr65-fx" aria-hidden="true"><div class="ftr65-aurora"><i class="a1"></i><i class="a2"></i><i class="a3"></i></div><div class="ftr65-grid"></div><div class="ftr65-stars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="ftr65-line"></div><svg class="ftr65-mark" viewBox="0 0 1400 240" preserveAspectRatio="xMidYMid meet" focusable="false"><text x="700" y="200" text-anchor="middle" font-family="Noto Sans, system-ui, sans-serif" font-weight="800" font-size="210" fill="none" stroke="#8FB6FF" stroke-width="3.2">SkillReceipt</text></svg></div>' +
      '<div class="footer-inner"><div class="ftr9-top"><div class="ftr9-brand"><a class="brand" href="' + href("home") + '"><img class="brand-logo" src="' + LOGO + '" width="190" height="46" alt="SkillReceipt"></a><p>Required first. Optional second.</p>' +
      '<div class="ftr9-ctas"><a class="btn btn-white btn-sm" href="' + href(PUB_ACCT ? "start" : "all-jobs") + '">' + (PUB_ACCT ? "Sign in to save roadmaps" : "Browse all roadmaps") + '</a><button type="button" class="pz9 pz9-dark" data-pause-toggle aria-pressed="false">' + I.pause + '<span class="pz-l">Pause animations</span></button></div></div>' +
      '<div class="ftr9-cols">' +
      '<div><h2>Product</h2><ul>' + (PUB_SUG ? '<li><a class="ftr9-sug" href="' + href("suggest") + '" data-suggest>Didn’t find your job? Tell us</a></li>' : "") + '<li><a href="' + href("all-jobs") + '">All jobs</a></li><li><a href="' + href("roadmaps") + '">Career roadmaps</a></li><li><a href="' + href("lookups") + '">Veterans and federal jobs</a></li><li><a href="' + href("how-it-works") + '">How it works</a></li><li><a href="' + href("future-jobs") + '">Jobs of the Future</a></li><li><a href="' + href("seasonal") + '">Hiring now by season</a></li><li><a href="' + href("remote-jobs") + '">Remote jobs</a></li><li><a href="' + href("jobs-openings") + '">Job openings</a></li><li><a href="' + href("reminders") + '">Renewal Radar (reminders)</a></li><li><a href="' + href("scam-check") + '">Scam Check</a></li><li><a href="' + href("resume-builder") + '">Resume builder</a></li><li><a href="' + href("linkedin-builder") + '">LinkedIn® profile kit</a></li></ul></div>' +
      '<div><h2>Your path</h2><ul><li><a href="' + href("paths/first") + '">First job &amp; internships</a></li><li><a href="' + href("paths/switch") + '">Switch careers</a></li><li><a href="' + href("paths/level") + '">Level up</a></li><li><a href="' + href("articles") + '">Career guides</a></li><li><a href="' + href("make-money") + '">Make money yourself / Go independent</a></li></ul></div>' +
      (PUB_ACCT || PUB_PLUS ? '<div><h2>Members</h2><ul>' + (PUB_PLUS ? '<li><a href="' + href("pricing") + '">Plus</a></li>' : "") + (PUB_ACCT ? '<li><a href="' + href("account") + '">Account</a></li><li><a href="' + href("account/alerts") + '">Email preferences</a></li>' : "") + (PUB_REF ? '<li><a href="' + href("referrals") + '">Refer friends</a></li>' : "") + '<li><a href="' + href("about") + '">About</a></li><li><a href="' + href("sources") + '">Sources &amp; data notes</a></li><li><a href="' + href("credits") + '">Credits</a></li></ul></div>' : '<div><h2>About</h2><ul><li><a href="' + href("about") + '">About SkillReceipt</a></li><li><a href="' + href("sources") + '">Sources &amp; data notes</a></li><li><a href="' + href("credits") + '">Credits</a></li><li><a href="' + href("affiliate-disclosure") + '">Affiliate disclosure</a></li></ul></div>') +
      '<div class="ftr9-legal"><h2>Legal</h2><ul>' + legal + '<li><button type="button" class="link-btn" data-cookie-settings>Cookie settings</button></li><li><a href="' + href("do-not-sell") + '">Your Privacy Choices</a></li><li><a href="' + href("legal") + '">Legal center</a></li></ul></div>' +
      "</div></div>" +
      '<div class="footer-legal ftr9-fine"><p><strong>Legal notice:</strong> Legal policies are pending attorney review. Readiness scores are for your own planning and must not be used for employment decisions. Wages are BLS estimates, not promises. License lists: confirm with your state board. Make Money guides are education, not an earnings promise; trading and crypto content is not financial advice. ' + (GPC ? '<span class="gpc-badge">GPC signal honored</span>' : "") + "</p>" +
      '<p class="onet-credit"><a href="' + href("sources") + '">Sources &amp; data notes</a> — includes the O*NET 31.0 Database <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> attribution, plus BLS, CareerOneStop and My Next Move credits.</p>' +
      '<p>Some links are affiliate links; SkillReceipt may earn a commission at no extra cost to you. See our disclosure. <button type="button" class="link-btn" data-modal="m-legal">Legal &amp; disclosures</button> · © 2026 SkillReceipt.</p></div></div>';
    applyPause();
  }

  /* ---------- animated background + hero scenes ---------- */
  var PAGE_ART = { independent: "indie", suggest: "search", lookups: "flag", "all-jobs": "search", "future-jobs": "spark", seasonal: "search", "remote-jobs": "search", "jobs-openings": "search", "admin-partners": "dash", job: "road", "resume-builder": "doc", "linkedin-builder": "profile", pricing: "plus", "make-money": "grow", referrals: "network", account: "dash", legal: "legal", paths: "paths", roadmap: "receipt", "scam-check": "flag", about: "spark", credits: "spark", sources: "legal",
    terms: "legal", privacy: "legal", cookies: "legal", "affiliate-disclosure": "legal", "subscription-terms": "legal", refunds: "legal", "referral-terms": "legal", accessibility: "legal", dmca: "legal", "do-not-sell": "legal", "community-guidelines": "legal", disclaimers: "legal", "email-consent": "legal",
    "google-data-analytics-certificate-worth-it": "doc", "coursera-plus-vs-monthly": "plus", articles: "doc", "project-manager-pmp-capm": "doc", "cybersecurity-analyst-security-plus": "doc", "cpa-enrolled-agent": "legal", "real-estate-license-mortgage-loan-originator": "doc", "job-search-tools": "doc" };
  function bg() {
    if (document.querySelector(".bg9")) return;
    var b = document.createElement("div"); b.className = "bg9"; b.setAttribute("aria-hidden", "true");
    var shapes = "";
    var S = ["ring", "plus", "dots", "rcpt", "ck", "ring", "plus", "sq"];
    for (var i = 0; i < 12; i++) {
      var k = S[i % S.length], x = (i * 37 + 11) % 96, y = (i * 53 + 7) % 92, d = (0.15 + (i % 5) * 0.09).toFixed(2);
      shapes += '<span class="sh9 sh9-' + k + '" data-depth="' + d + '" style="left:' + x + "%;top:" + y + "%;--r:" + (i * 29 % 360) + "deg;--t:" + (16 + i % 7 * 3) + 's"></span>';
    }
    b.innerHTML = '<div class="mesh9"></div><i class="orb9 o1"></i><i class="orb9 o2"></i><i class="orb9 o3"></i>' + shapes + '<div class="grain9"></div>';
    document.body.insertBefore(b, document.body.firstChild);
  }
  function decorateHero(scope) {
    var pid = pageId(); document.body.setAttribute("data-p9", pid);
    var art = PAGE_ART[pid]; if (!art || !window.SR_ART) return;
    scope = scope || (SINGLE ? document.querySelector(".page-section.is-active") : document.getElementById("main"));
    if (!scope) return;
    var hero = scope.querySelector(".hero9-host, .job-hero, section.hero, .hero-directory, .page-hero9");
    if (!hero || hero.querySelector(".hero9-art")) return;
    hero.classList.add("hero9");
    var inner = hero.querySelector(".wrap") || hero;
    var a = document.createElement("div"); a.className = "hero9-art"; a.setAttribute("aria-hidden", "true"); a.setAttribute("data-depth", "-0.08");
    a.innerHTML = window.SR_ART[art]; inner.classList.add("hero9-wrap"); inner.appendChild(a);
  }
  window.SR9_DECORATE = decorateHero;
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false; var y = window.scrollY || 0, h = document.documentElement.scrollHeight - innerHeight;
      var bar = document.querySelector(".scroll9 i"); if (bar) bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, y / h) : 0) + ")";
      if (REDUCE || HTML.classList.contains("sr-paused")) return;
      document.querySelectorAll(".bg9 [data-depth]").forEach(function (el) { el.style.translate = "0 " + (-y * parseFloat(el.getAttribute("data-depth"))).toFixed(1) + "px"; });
      var art = document.querySelector(".page-section.is-active .hero9-art, #main .hero9-art"); if (art) art.style.translate = "0 " + (y * 0.08).toFixed(1) + "px";
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  /* pointer glow on cards */
  document.addEventListener("pointermove", function (e) {
    var c = e.target.closest && e.target.closest(".glow9, .pop-card, .field-card, .mc-card, .cat-card, .path9-card, .price9-card, .how-card, .menu9-group a, .acct9-tile, .fitd9-route");
    if (!c) return; var r = c.getBoundingClientRect();
    c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
  }, { passive: true });

  /* ---------- paid-link labels (every affiliate link) ---------- */
  var LIVE_AFF_RE = /^https:\/\/(www\.)?(teamtreehouse\.com\/?\?via=charly|loopcv\.pro\/?\?via=charly|jobcopilot\.com\/\?linkId=lp_494205|nclexdeck\.com\/?\?ref=charlybaker_58024a|sovrn\.co\/1d9ovwo|ambassador\.scrumalliance\.org\/7hBr6Q|amazon\.com\/.*[?&]tag=skillreceipt-20|certifications\.tcm-sec\.com(?:\/[^?]*)?\?ref=368)/i;
  function labelPaid(scope) {
    (scope || document).querySelectorAll('a[data-aff], a[rel~="sponsored"]').forEach(function (a) {
      if (!LIVE_AFF_RE.test(a.href || "") && !/^(jobscan|resumeble)$/.test(a.getAttribute("data-aff") || "")) return; /* v62: Jobscan (Impact) and Resumeble (Awin) are matched by data-aff id once their links exist */
      if (a.nextElementSibling && a.nextElementSibling.classList.contains("paid9")) return;
      var s = document.createElement("small"); s.className = "paid9"; s.title = "We may earn a commission if you buy or sign up through this link. It doesn’t change what we recommend."; s.innerHTML = 'Paid link<span class="visually-hidden"> (we may earn a commission)</span>';
      if (!/\bsponsored\b/.test(a.rel)) a.rel = (a.rel + " sponsored").trim(); if (!/\bnofollow\b/.test(a.rel)) a.rel = (a.rel + " nofollow").trim();
      a.insertAdjacentElement("afterend", s);
    });
  }
  window.SR9_LABEL_PAID = labelPaid;
  if ("MutationObserver" in window) { var mo = new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes && m.addedNodes.forEach(function (n) { if (n.nodeType === 1) labelPaid(n.parentNode || n); }); }); }); mo.observe(document.body, { childList: true, subtree: true }); }

  /* ---------- referral banner ---------- */
  function refBanner() {
    var r = A.pendingRef(); if (!r || A.user() || document.getElementById("ref9")) return;
    var who = A.referrerOf(r.code);
    var d = document.createElement("div"); d.id = "ref9"; d.className = "ref9";
    d.innerHTML = '<p><span class="ref9-gift" aria-hidden="true">🎁</span> ' + (who ? "<strong>" + esc((who.name || "A friend").split(" ")[0]) + "</strong> invited you to SkillReceipt." : "You were invited to SkillReceipt.") + ' Create an account to accept. <a class="btn btn-sm" href="' + href("start") + '">Accept invite</a></p><button type="button" class="sr-x" aria-label="Dismiss">×</button>';
    d.querySelector(".sr-x").onclick = function () { d.remove(); };
    document.body.appendChild(d);
  }
  /* v40: with email-link accounts the member is known only after the async sign-in; drop the invite banner then. */
  window.addEventListener("sr:auth", function () { if (A.user()) { var b = document.getElementById("ref9"); if (b) b.remove(); } });

  /* ---------- first-visit welcome (home) ---------- */
  var welcomeWait = false;
  function welcome() {
    if (pageId() !== "home" || A.user() || sessionStorage.getItem("sr_welcomed") || A.get("sr_welcomed", false) || /[?&]nowelcome/.test(location.search)) return;
    if (navigator.webdriver && !/[?&]welcome/.test(location.search)) return; /* keep automated checks deterministic unless asked */
    var c = consent(); if (!(c && c.decided) && document.getElementById("sr-cookie")) { welcomeWait = true; return; } /* one thing at a time: cookie choice first */
    showWelcome();
  }
  function showWelcome() {
    var d = modal("m-welcome", "Welcome to SkillReceipt",
      '<div class="wel9"><div class="wel9-art" aria-hidden="true">' + (window.SR_ART ? SR_ART.paths : "") + '</div><p class="wel9-lede"><strong>Required first. Optional second.</strong> See what’s required for the job — and what isn’t — starting from wherever you are.</p>' +
      '<p class="wel9-q">Where are you starting?</p><div class="wel9-paths">' +
      [["first", "I’ve never had a job", "Internships, apprenticeships, entry-level"], ["switch", "I want to switch careers", "See nearby jobs and the gap"], ["level", "I want to level up", "Next role, certs, pay talk"], ["indie", "I want to go independent", "Freelance, contract or your own business", "independent"]].map(function (p) {
        return '<a class="path9-card glow9" href="' + href(p[3] || "start/" + p[0]) + '"><strong>' + p[1] + "</strong><small>" + p[2] + "</small><span>Start <b aria-hidden=\"true\">→</b></span></a>";
      }).join("") + '</div><p class="wel9-skip"><button type="button" class="link-btn" data-close>I’ll look around first</button> · No card needed</p></div>', true);
    d.classList.add("sr-modal-welcome");
    d.addEventListener("close", function () { sessionStorage.setItem("sr_welcomed", "1"); });
    openModal("m-welcome");
  }
  window.SR9_WELCOME = showWelcome;

  /* ---------- route changes (single file) ---------- */
  function onRoute() {
    markNav(); decorateHero(); labelPaid();
    var s = SINGLE ? document.querySelector(".page-section.is-active") : null;
    if (s && !REDUCE) { s.classList.remove("pg9-in"); void s.offsetWidth; s.classList.add("pg9-in"); }
    onScroll();
  }
  window.addEventListener("sr:route", function () { setTimeout(onRoute, 0); });
  window.addEventListener("sr:auth", function () { renderHeader(); var m = document.getElementById("sr-menu"); if (m && !m.hidden) renderMenu(); renderPrivacyBadges(); });

  window.SR9 = { href: href, pageId: pageId, sub: sub, toast: toast, copy: copy, esc: esc, modal: modal, openModal: openModal, openMenu: openMenu, closeMenu: closeMenu, openCookieSettings: openCookieSettings, prefs: prefs, savePrefs: savePrefs, renderPrivacyBadges: renderPrivacyBadges, GPC: GPC, consent: consent, setConsent: setConsent, ONET: ONET };

  HTML.classList.add("v9");
  bg(); renderHeader(); renderFooter(); applyPause(); decorateHero(); labelPaid(); consentBanner(); refBanner(); renderPrivacyBadges(); onScroll();
  if (!SINGLE && !REDUCE) { document.body.classList.add("pg9-in"); }
  setTimeout(welcome, 600);
  /* single-file preview: close any open dialog when the route changes (e.g. a link inside a modal) */
  window.addEventListener("hashchange", function () { document.querySelectorAll("dialog[open]").forEach(function (d) { if (d.id !== "sr-menu") try { d.close(); } catch (e) {} }); });
})();
