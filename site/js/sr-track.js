/* SkillReceipt v34 lightweight tracking (added to pages at build time by make_zip_v34.py; not on admin).
   Skips everything in the admin's own browser (first-party cookie sr_internal=1, set when /admin is opened)
   and in automated browsers (navigator.webdriver).
   1. Page views: POST {p:<pathname>, c:"a"?} to /api/visit (v39: plus f/r/us/um/uc on the first view of a session). Unique counts use a daily-salted hash
      (no raw IP stored). The anonymous sr_aid cookie is set only when cookie settings has Analytics on.
   2. Affiliate click counts: when a visitor clicks a link to an approved partner, sends {l:<partner>} to
      /api/click with navigator.sendBeacon. Counts only: no cookies, no IDs, no personal data.
   3. Cloudflare Web Analytics beacon (cookieless, operated by Cloudflare; aggregate page views, no personal profiles).
      Loaded ONLY if CF_BEACON_TOKEN below is filled in, the visitor has turned on Analytics in Cookie settings, and this
      is not the admin's browser (sr_internal) or a bot. Leave the token empty until a site token is issued in the
      Cloudflare dashboard (Analytics & Logs > Web Analytics > add skillreceipt.com, with automatic / Pages injection OFF).
      Do not also enable Pages project > Metrics > Web Analytics, or visits are counted twice. The token is public, not a secret.
   3b. v53: visitor-journey tracker (bottom of this file; POST /api/journey; first-party, anonymous; see its header comment and the Privacy Policy).
   4. Meta / TikTok pixels (v90): base code only (Meta PageView, TikTok page). The two public pixel IDs are constants below.
      Nothing loads (no script, no request to Meta or TikTok) until the visitor accepts Marketing in the cookie banner or Cookie settings,
      and never when Global Privacy Control is on. Not loaded on /thanks, /account, /admin or any URL carrying a checkout/sign-in token.
      No Conversions API, no advanced matching, no custom events, no email or other personal data is passed to either pixel. */
(function () {
  "use strict";
  var INTERNAL = /(?:^|;\s*)sr_internal=1(?:;|$)/.test(document.cookie || "") || !!navigator.webdriver;
  if (INTERNAL) return; /* no visit/click counts and no self-loaded analytics beacon or pixels for the admin's browser or bots */
  var CF_BEACON_TOKEN = "REPLACE_WITH_WEB_ANALYTICS_SITE_TOKEN"; /* e.g. paste the Web Analytics site token here (public, not a secret) */
  var PARTNERS = { "amazon.com": "amazon", "teamtreehouse.com": "treehouse", "loopcv.pro": "loopcv", "jobcopilot.com": "jobcopilot", "nclexdeck.com": "nclexdeck", "ambassador.scrumalliance.org": "scrumalliance",
    "sovrn.co": "coursera", "coursera.org": "coursera", "edx.org": "edx", "udemy.com": "udemy", "simplilearn.com": "simplilearn", "kaptest.com": "kaplan",
    "aceable.com": "aceable", "springboard.com": "springboard", "pluralsight.com": "pluralsight", "udacity.com": "udacity", "uworld.com": "uworld" };
  function partnerFor(host) {
    host = String(host || "").toLowerCase().replace(/^www\./, "");
    for (var h in PARTNERS) { if (host === h || host.slice(-(h.length + 1)) === "." + h) return PARTNERS[h]; }
    return null;
  }
  function consent() {
    try { if (window.SR9 && typeof SR9.consent === "function") return SR9.consent() || null; } catch (x) { /* ignore */ }
    return null;
  }
  function analyticsOn() { var c = consent(); return !!(c && c.analytics); }
  function marketingOn() {
    if (navigator.globalPrivacyControl === true) return false;
    var c = consent();
    /* v91: pixels need a choice saved under the current consent version (cookies-v91); an older "accepted" choice does not load them. */
    if (!c || c.version !== "cookies-v91") return false;
    if (!c || !c.decided || c.saleShare === "opted_out") return false;
    return !!c.marketing;
  }
  function beacon(url, obj) {
    var body = JSON.stringify(obj);
    try {
      if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }));
      else fetch(url, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } });
    } catch (x) { /* ignore */ }
  }
  /* v39 (P0-4 Fix A): on the FIRST page view of a browser session only, also send where the visit came from:
     r  = referring host (hostname only, never the full URL; empty when the referrer is this site or missing)
     us/um/uc = utm_source / utm_medium / utm_campaign from this page's link.
     Each value: lowercased, characters outside [a-z0-9_-] become "-" (host: [a-z0-9.-]), max 64 chars.
     The server stores these only as daily totals per source (not tied to the visitor hash). */
  function tag(v) { return String(v || "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64); }
  function refHost() {
    try {
      if (!document.referrer) return "";
      var h = new URL(document.referrer).hostname.toLowerCase();
      if (!h || h === location.hostname.toLowerCase()) return "";
      h = h.replace(/^www\./, "").replace(/[^a-z0-9.-]+/g, "");
      return h.length <= 64 ? h : h.slice(-64).replace(/^[.-]+/, "");
    } catch (x) { return ""; }
  }
  var visit = { p: (location.pathname || "/"), c: analyticsOn() ? "a" : "" };
  var first = true;
  try { first = !sessionStorage.getItem("sr_src39"); sessionStorage.setItem("sr_src39", "1"); } catch (x) { first = false; /* no storage: skip source rather than over-count */ }
  if (first) {
    var q; try { q = new URLSearchParams(location.search); } catch (x) { q = null; }
    visit.f = 1;
    var r = refHost(), us = q ? tag(q.get("utm_source")) : "", um = q ? tag(q.get("utm_medium")) : "", uc = q ? tag(q.get("utm_campaign")) : "";
    if (r) visit.r = r;
    if (us) visit.us = us;
    if (um) visit.um = um;
    if (uc) visit.uc = uc;
  }
  beacon("/api/visit", visit);
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.host === location.host) return;
    var l = partnerFor(u.hostname);
    if (!l) return;
    beacon("/api/click", { l: l });
  }, true);
  function loadCfBeacon() {
    if (!CF_BEACON_TOKEN || window.__srCfBeacon || !analyticsOn()) return;
    window.__srCfBeacon = true;
    var s = document.createElement("script");
    s.defer = true; s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    s.setAttribute("data-cf-beacon", JSON.stringify({ token: CF_BEACON_TOKEN }));
    document.head.appendChild(s);
  }
  loadCfBeacon();

  var META_PIXEL_ID = "1791519845252762";      /* public Meta Pixel ID (SkillReceipt) */
  var TIKTOK_PIXEL_ID = "DCCVSFBC77UE19KLTNL0"; /* public TikTok Pixel ID (SkillReceipt) */
  /* Pages (or URLs) where pixels never load: checkout return and sign-in links carry tokens in the URL, and account/admin are signed-in areas. */
  function pixelsBlockedHere() {
    var p = (location.pathname || "").toLowerCase().replace(/\.html$/, "").replace(/\/+$/, "");
    if (/^\/(thanks|account|admin)(\/|$)/.test(p)) return true;
    return /(?:session_id|plus_magic|[?&#]token=)/i.test((location.search || "") + (location.hash || ""));
  }
  function loadMeta(id) {
    if (!/^\d{5,20}$/.test(id) || window.__srMetaPixel) return;
    window.__srMetaPixel = id;
    var n = window.fbq = window.fbq || function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    if (!n.loaded) {
      n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
      var scr = document.createElement("script");
      scr.async = true;
      scr.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(scr);
    }
    n("set", "autoConfig", false, id); /* no automatic button-click / microdata events */
    n("init", id);                      /* no advanced matching: no user data object is passed */
    n("track", "PageView");             /* the only event */
  }
  function loadTikTok(id) {
    if (!/^[A-Z0-9]{10,30}$/i.test(id) || window.__srTikTokPixel) return;
    id = String(id).toUpperCase();
    window.__srTikTokPixel = id;
    var w = window, t = "ttq";
    w.TiktokAnalyticsObject = t;
    var ttq = w[t] = w[t] || [];
    ttq.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie"];
    ttq.setAndDefer = function (obj, method) { obj[method] = function () { obj.push([method].concat([].slice.call(arguments, 0))); }; };
    for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
    ttq.load = function (pid) {
      var scr = document.createElement("script");
      scr.async = true;
      scr.src = "https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=" + encodeURIComponent(pid) + "&lib=ttq";
      document.head.appendChild(scr);
    };
    ttq.load(id);
    ttq.page(); /* the only call: no identify(), no track() */
  }
  function clearPixelCookies() {
    var host = location.hostname, parts = host.split("."), doms = ["", "; domain=" + host, "; domain=." + host];
    if (parts.length > 2) doms.push("; domain=." + parts.slice(-2).join("."));
    document.cookie.split(";").forEach(function (c) {
      var k = c.split("=")[0].trim();
      if (k === "_fbp" || k === "_fbc" || k === "_ttp" || k === "ttcsid" || k.indexOf("ttcsid_") === 0 || k === "_tt_enable_cookie") {
        doms.forEach(function (d) { document.cookie = k + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + d; });
      }
    });
  }
  function refreshPixels() {
    if (!marketingOn()) {
      /* No consent (or withdrawn): if the pixels already ran on this page, tell Meta; always clear their first-party cookies. The scripts stay off from the next page load. */
      try { if (window.__srMetaPixel && window.fbq) window.fbq("consent", "revoke"); } catch (x) { /* ignore */ }
      clearPixelCookies();
      return;
    }
    if (pixelsBlockedHere()) return;
    loadMeta(META_PIXEL_ID);
    loadTikTok(TIKTOK_PIXEL_ID);
  }
  document.addEventListener("sr-consent-change", function () { loadCfBeacon(); refreshPixels(); });
  refreshPixels();
  window.SR_TRACK = { refreshPixels: refreshPixels, partnerFor: partnerFor };
})();

/* ===== v53 visitor journeys (appended to sr-track.js at build time) =====
   Purpose: show the site owner where visitors go and where they get stuck. First-party only: no third-party script, no cookie, no raw IP, no query string,
   no text the visitor typed, no email. Same skip rules as the rest of this file: not in the admin's browser (sr_internal) and not in automated browsers.
   WHAT RUNS WITHOUT A CHOICE (same class as the existing /api/visit unique count, which also runs without Analytics consent):
     page path, the previous pages of this browser tab (kept in sessionStorage, gone when the tab closes), visible time on page, scroll depth (10% steps),
     key button clicks (sign-up, sign-in, alerts, Plus checkout, partner links, roadmap search), JavaScript errors from our own scripts (text cleaned),
     rage clicks (3+ in about a second on one spot), possible dead clicks, 404 hits, and funnel step flags. All of it is sent as ONE message per page view when
     the visitor leaves the page, and the server stores it only as daily totals. No session id is sent.
   WHAT NEEDS ANALYTICS TURNED ON in Cookie settings (and no Global Privacy Control): the random per-tab session id, so the server keeps one short-lived
     row per session (deleted after 30 days) for the "recent journeys" view. The id is not linked to sr_aid, an account, an IP or the visitor hash.
   JOURNEY_NEEDS_CONSENT = true would make the whole feature wait for Analytics consent (decision for the site owner; default false = same as /api/visit). */
(function () {
  "use strict";
  var JOURNEY_NEEDS_CONSENT = false;
  var INTERNAL = /(?:^|;\s*)sr_internal=1(?:;|$)/.test(document.cookie || "") || !!navigator.webdriver;
  if (INTERNAL) return;
  try { if (window.top !== window.self) return; } catch (x) { return; } /* not inside frames */
  if (/^\/(admin|api)(\/|$|\.html$)/i.test(location.pathname || "")) return;
  var KEY = "sr_jv53", IDLE_MS = 30 * 60 * 1000, MAX_T = 1800, MAX_EV = 10, ENDPOINT = "/api/journey";

  function consentOn() {
    if (navigator.globalPrivacyControl === true) return false;
    try { if (window.SR9 && typeof SR9.consent === "function") { var c = SR9.consent(); return !!(c && c.analytics); } } catch (x) { /* ignore */ }
    return false;
  }
  /* ---- clean strings: never keep emails, long numbers, tokens or query strings ---- */
  function scrub(s, n) {
    s = String(s == null ? "" : s);
    s = s.replace(/https?:\/\/[^\s)'"]+/gi, function (u) { return u.split("?")[0].split("#")[0]; })
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]").replace(/[0-9a-f]{20,}/gi, "[id]").replace(/[A-Za-z0-9_-]{28,}/g, "[id]").replace(/\d{6,}/g, "#")
      .replace(/\s+/g, " ").trim();
    return s.slice(0, n || 90);
  }
  function cleanPath(p) {
    p = String(p || "/").split("?")[0].split("#")[0].toLowerCase().slice(0, 200).replace(/\/index\.html$/, "/").replace(/\.html$/, "");
    var parts = p.split("/").filter(Boolean).slice(0, 6).map(function (seg) {
      if (/@/.test(seg) || /^[0-9a-f]{12,}$/.test(seg) || (/^[a-z0-9_-]{24,}$/.test(seg) && /\d/.test(seg) && (seg.match(/[-_]/g) || []).length <= 2)) return ":id"; /* token-like, not a long slug */
      return seg.replace(/[^a-z0-9_.-]+/g, "-").slice(0, 40);
    });
    return ("/" + parts.join("/")).slice(0, 120);
  }
  function rid() {
    var a = new Uint8Array(9), s = "";
    try { crypto.getRandomValues(a); } catch (x) { for (var i = 0; i < 9; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < a.length; j++) s += (a[j] % 36).toString(36);
    return s + Date.now().toString(36).slice(-3);
  }
  function describe(el) { /* tag#id.class.class: never the visible text */
    var t = el, k;
    for (k = 0; k < 4 && t && t.closest; k++) { var hit = t.closest("a,button,[role=button],input,summary,label,select,textarea"); if (hit) { t = hit; break; } t = t.parentElement; }
    if (!t || !t.tagName) return "unknown";
    var s = t.tagName.toLowerCase();
    var id = String(t.id || "").toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 30); if (id && !/^[0-9a-f]{12,}$/.test(id)) s += "#" + id;
    var cl = String(typeof t.className === "string" ? t.className : "").toLowerCase().split(/\s+/).filter(function (c) { return /^[a-z][a-z0-9_-]{1,29}$/.test(c); }).slice(0, 2);
    if (cl.length) s += "." + cl.join(".");
    return s.slice(0, 70);
  }

  /* ---- tab session (sessionStorage; vanishes when the tab closes; restarts after 30 idle minutes) ---- */
  var now = Date.now(), S = null;
  try { var o = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (o && o.s && o.t && now - o.la < IDLE_MS) S = o; } catch (x) { S = null; }
  var isNew = !S;
  if (!S) S = { s: rid(), t: [], m: 0, la: now, n: 0 };
  var pending = []; /* funnel steps reached on this page view: ["a2", strictFlag] */
  var STEP = ["a1", "a2", "a3", "a4", "b1", "b2", "b3", "b4"];
  function reach(bit) {
    if ((S.m >> bit) & 1) return;
    var base = bit < 4 ? 0 : 4, low = ((1 << (bit - base)) - 1) << base;
    var strict = (S.m & low) === low;
    S.m |= 1 << bit; pending.push([STEP[bit], strict ? 1 : 0]);
  }
  if (isNew) { reach(0); reach(4); }

  /* ---- this page view ---- */
  var is404 = !!(document.body && document.body.getAttribute("data-page") === "404.html");
  var rawPath = cleanPath(location.pathname);
  var cur = is404 ? "/404" : rawPath;
  var prior = S.t.slice(-3);               /* up to 3 earlier pages of this tab session (full cleaned paths), oldest first */
  var prev = prior.length ? prior[prior.length - 1] : "";
  var events = [], seen = {};
  function addEv(kind, detail, cap) {
    var k = kind + "|" + detail;
    if (seen[k] || events.length >= MAX_EV) return;
    if (cap) { var c = 0; for (var i = 0; i < events.length; i++) if (events[i][0] === kind) c++; if (c >= cap) return; }
    seen[k] = 1; events.push([kind, String(detail).slice(0, 90)]);
  }
  function cta(name) {
    addEv("c", name);
    if (name === "signup") reach(2);
    else if (name === "alerts_subscribe") reach(3);
    else if (name === "plus_checkout") reach(6);
  }
  if (is404) addEv("n", rawPath);
  var isRoadmap = cur === "/job" || cur.indexOf("/job/") === 0 || cur === "/roadmap" || (cur.indexOf("/roadmaps/") === 0 && cur !== "/roadmaps");
  if (isRoadmap) reach(1);
  if (cur === "/pricing") reach(5);
  if (cur === "/thanks") reach(7);
  S.t.push(is404 ? "/404" : cur); S.t = S.t.slice(-4); S.la = now; S.n = (S.n || 0) + 1;
  try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (x) { /* storage blocked: still send this page view */ }

  /* ---- time on page (visible time only) and scroll depth ---- */
  var vis = !document.hidden, lastTick = Date.now(), acc = 0, sentSecs = 0, maxScroll = 0, counted = false;
  function onScroll() {
    try {
      var de = document.documentElement, h = Math.max(de.scrollHeight, document.body ? document.body.scrollHeight : 0, 1);
      var p = Math.min(100, Math.round(((window.pageYOffset || de.scrollTop || 0) + (window.innerHeight || de.clientHeight || 0)) / h * 10) * 10);
      if (p > maxScroll) maxScroll = p;
    } catch (x) { /* ignore */ }
  }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ---- clicks: key buttons, rage clicks, dead clicks ---- */
  var recent = [], deadWatching = false;
  function interactive(t) { return t && t.closest ? t.closest("a[href],button,[role=button],input[type=submit],input[type=button],summary") : null; }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var a = t.closest("a[href]");
    if (a) {
      var u; try { u = new URL(a.href, location.href); } catch (x) { u = null; }
      if (u && u.host !== location.host) {
        var pf = window.SR_TRACK && SR_TRACK.partnerFor ? SR_TRACK.partnerFor(u.hostname) : null;
        if (pf) cta("affiliate:" + pf);
        else if (u.hostname === "buy.stripe.com") cta("plus_checkout");
      }
    }
    if (t.closest("[data-typeahead] [role=option], [data-typeahead] .ta-list a")) cta("roadmap_search");
    if (!e.isTrusted) return;
    /* rage click: 3+ clicks within ~1 s and 40 px of each other; ignore triple-click text selection */
    var n = Date.now();
    recent.push({ t: n, x: e.clientX, y: e.clientY });
    recent = recent.filter(function (c) { return n - c.t <= 1000; });
    if (recent.length >= 3) {
      var f = recent[0], tight = recent.every(function (c) { return Math.abs(c.x - f.x) <= 40 && Math.abs(c.y - f.y) <= 40; });
      var sel = ""; try { sel = String(window.getSelection && window.getSelection()); } catch (x) { sel = ""; }
      if (tight && !(sel && !interactive(t))) { addEv("r", describe(t), 3); recent = []; }
    }
    /* possible dead click: a link/button that was clicked and nothing at all happened for ~0.8 s (no page change, DOM change, focus move or scroll) */
    var el = interactive(t);
    if (!el || deadWatching || el.disabled || el.getAttribute("aria-disabled") === "true") return;
    var tag = el.tagName.toLowerCase(), href = tag === "a" ? (el.getAttribute("href") || "") : "";
    if (tag === "summary" || (tag === "a" && (/^(#|mailto:|tel:|javascript:)/i.test(href) || el.target === "_blank" || el.hasAttribute("download")))) return;
    if ((tag === "button" || tag === "input") && (el.type === "submit" || el.form)) return; /* form buttons: the browser's own validation bubble is not a page change */
    deadWatching = true;
    var changed = false, h0 = location.href, y0 = window.pageYOffset, f0 = document.activeElement, left = false, mo = null;
    try { mo = new MutationObserver(function () { changed = true; }); mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); } catch (x) { mo = null; }
    var onLeave = function () { left = true; }; window.addEventListener("pagehide", onLeave, { once: true });
    setTimeout(function () {
      if (mo) mo.disconnect(); window.removeEventListener("pagehide", onLeave); deadWatching = false;
      if (!changed && !left && !document.hidden && location.href === h0 && window.pageYOffset === y0 && document.activeElement === f0) addEv("d", describe(el), 2);
    }, 800);
  }, true);
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || !f.matches) return;
    try {
      if (f.matches(".auth9-form")) {
        var box = f.closest(".auth9"), tab = box && box.querySelector("[data-mode][aria-selected='true']"), mode = tab ? tab.getAttribute("data-mode") : "signup";
        cta(mode === "signin" ? "signin" : "signup");
        if (mode !== "signin" && f.elements.optin && f.elements.optin.checked) cta("alerts_subscribe");
      } else if (f.matches("[data-alerts]")) { if (f.elements.consent && f.elements.consent.checked) cta("alerts_subscribe"); }
      else if (f.matches("[data-checkout]")) { if (f.elements.agree && f.elements.agree.checked) cta("plus_checkout"); }
      else if (f.matches("[data-typeahead]")) { var inp = f.querySelector("input"); if (inp && String(inp.value || "").trim()) cta("roadmap_search"); }
    } catch (x) { /* ignore */ }
  }, true);

  /* v54: pressing Enter in the roadmap search box, or tapping a suggestion, goes straight to the roadmap with no "submit" or "click" event,
     so those searches were not counted (only the button was). Same cta name and the same once-per-page-view de-duplication; nothing typed is read or sent. */
  document.addEventListener("keydown", function (e) {
    try { if (e.key !== "Enter") return; var t = e.target; if (t && t.matches && t.matches("[data-typeahead] input") && String(t.value || "").trim()) cta("roadmap_search"); } catch (x) { /* ignore */ }
  }, true);
  document.addEventListener("mousedown", function (e) {
    try { var t = e.target; if (t && t.closest && t.closest("[data-typeahead] [role=option]")) cta("roadmap_search"); } catch (x) { /* ignore */ }
  }, true);

  /* ---- JavaScript errors from our own scripts only (third-party and extension errors are ignored) ---- */
  window.addEventListener("error", function (e) {
    try {
      var file = String(e.filename || ""); if (file.indexOf(location.origin) !== 0 && !(file === "" && e.lineno > 0)) return; /* ours, or an inline script; cross-origin "Script error." has no line number */
      var msg = scrub(e.message, 70); if (!msg || /^script error/i.test(msg) || /ResizeObserver loop/i.test(msg)) return;
      var base = file.split("?")[0].split("#")[0].split("/").pop() || "page";
      addEv("e", msg + " @" + scrub(base, 24) + ":" + (e.lineno || 0), 3);
    } catch (x) { /* ignore */ }
  });
  window.addEventListener("unhandledrejection", function (e) {
    try { var r = e && e.reason; var msg = scrub(r && r.message ? r.message : r, 70); if (msg) addEv("e", "promise: " + msg, 3); } catch (x) { /* ignore */ }
  });

  /* ---- send: one message when the page is left or hidden (sendBeacon). A later return to the tab only adds time and events. ---- */
  function flush() {
    var t = Date.now();
    if (vis) { acc += t - lastTick; vis = false; }
    var secs = Math.min(MAX_T, Math.round(acc / 1000)) - sentSecs; if (secs < 0) secs = 0;
    if (counted && !events.length && !pending.length && secs < 1) return;
    if (JOURNEY_NEEDS_CONSENT && !consentOn()) { events = []; pending = []; return; }
    var body = { v: 1, p: cur, t: secs };
    if (!counted) { body.h = 1; body.tr = prior; if (isNew && S.n === 1) body.e = 1; if (maxScroll > 0) body.sc = maxScroll; }
    if (events.length) body.ev = events;
    if (pending.length) body.fs = pending;
    if (consentOn()) { body.c = "a"; body.sid = S.s; }
    var json = JSON.stringify(body);
    if (json.length > 3600) { body.ev = (body.ev || []).slice(0, 3); json = JSON.stringify(body); }
    try {
      if (navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, new Blob([json], { type: "text/plain" }));
      else fetch(ENDPOINT, { method: "POST", body: json, keepalive: true, headers: { "Content-Type": "text/plain" } });
    } catch (x) { /* ignore */ }
    counted = true; sentSecs += secs; events = []; seen = {}; pending = [];
    try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (x) { /* ignore */ }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) flush(); else if (!vis) { vis = true; lastTick = Date.now(); }
  });
  window.addEventListener("pagehide", flush);
  window.addEventListener("pageshow", function (e) { if (e.persisted && !vis && !document.hidden) { vis = true; lastTick = Date.now(); } });
})();
