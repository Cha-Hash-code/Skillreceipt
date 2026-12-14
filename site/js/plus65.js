/* SkillReceipt v68 Plus perks carousel (homepage only): the live Plus perks, then one Coming soon slide.
   Titles and blurbs are the PLUS_FEATURES list in js/v9-pages.js (the pricing page).
   Ready vs "Coming soon" follows that page: launch.plusReady, launch.alertEmails,
   launch.reminderEmails, and launch.publicAccounts. Prices come from SR_CONFIG.payments.
   No new libraries. Animations start only when the section is in view. Auto-advance runs while the stage is on screen, unless prefers-reduced-motion or the site Pause switch is on; it stops for good after a click, tap, swipe, arrow or dot. Hover does not pause it. */
(function () {
  var host = document.querySelector("[data-plus65]");
  if (!host) return;
  var CFG = window.SR_CONFIG || {}, LCH = CFG.launch || {}, PAY = CFG.payments || {};
  if (LCH.publicPlus === false) { var sec = host.closest("section"); if (sec) sec.hidden = true; return; }

  var GUIDES = 48; /* data/money-guides.js: SR_MONEY.guides.length (checked in the render test) */
  /* Same list and ready rules as PLUS_FEATURES / launch flags in js/v9-pages.js (the pricing page). */
  var PLUS_FEATURES = [
    ["guides", "Every Make Money guide", "All " + GUIDES + " step-by-step guides unlocked, with costs, rules, scams to avoid and a first-week plan. Education, not an earnings promise."],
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
  var READY = {};
  (Array.isArray(LCH.plusReady) ? LCH.plusReady : ["guides", "noads"]).forEach(function (k) { READY[k] = 1; });
  var NEEDS_ACCT = { alerts: 1, interns: 1, resumes: 1, prep: 1, pay: 1, tracker: 1, reminders: 1, priority: 1 };
  var PUB_ACCT = LCH.publicAccounts !== false;
  if (LCH.alertEmails === true) READY.alerts = 1;
  if (LCH.reminderEmails === true) READY.reminders = 1; else delete READY.reminders;
  function soon(k) { return !READY[k] || (NEEDS_ACCT[k] && !PUB_ACCT); }

  var ILL = window.SR_PLUS66 || {};
  var LIVE = PLUS_FEATURES.filter(function (f) { return !soon(f[0]); });
  var SOONL = PLUS_FEATURES.filter(function (f) { return soon(f[0]); });

  var mo = PAY.plusPriceLabel || "$2.99/mo";
  var yr = PAY.yearlyPriceLabel || "$29.99/yr";
  /* Lock-in line for the Coming soon slide. Matches Subscription Terms section 4 (last updated Dec 3, 2026). */
  var soonPrice = 'Lock in <strong>' + mo + "</strong> or <strong>" + yr + '</strong> today. Keep that price as long as your subscription stays active and you don’t change plans, and get these features when they launch at no extra cost. If your subscription ends and you subscribe again, the price then on offer applies. See the <a href="/subscription-terms">Subscription Terms</a>.';

  var SLIDES = LIVE.map(function (f) {
    return { key: f[0], title: f[1], body: "<p>" + f[2] + "</p>", ill: ILL[f[0]] || "", soon: false };
  });
  if (SOONL.length) {
    var list = '<ul class="plus65-soonlist">' + SOONL.map(function (f) { return "<li><strong>" + f[1] + "</strong></li>"; }).join("") + "</ul>";
    SLIDES.push({ key: "soonpack", title: "Coming soon with Plus", body: list + '<p class="plus65-pricenote">' + soonPrice + "</p>", ill: ILL.soonpack || "", soon: true });
  }
  var n = SLIDES.length, i = 0, timer = null, userStopped = false, inView = false;
  var REDUCE = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var track = host.querySelector("[data-plus65-track]");
  var dots = host.querySelector("[data-plus65-dots]");
  var live = host.querySelector("[data-plus65-live]");
  var prev = host.querySelector("[data-plus65-prev]");
  var next = host.querySelector("[data-plus65-next]");
  if (!track || !dots) return;

  track.innerHTML = SLIDES.map(function (s, idx) {
    var badge = s.soon ? '<span class="plus65-soon">Coming soon</span>' : "";
    return '<div class="plus65-slide' + (s.soon ? " plus65-slide-soon" : "") + '" role="group" aria-roledescription="slide" aria-label="' + (idx + 1) + " of " + n + ": " + s.title.replace(/"/g, "") + '" data-i="' + idx + '"' + (s.soon ? ' data-soon="1"' : "") + ">" +
      '<div class="plus65-ill">' + s.ill + "</div>" +
      '<div class="plus65-copy">' + badge + "<h3>" + s.title + "</h3>" + s.body + "</div></div>";
  }).join("");
  dots.innerHTML = SLIDES.map(function (s, idx) {
    return '<button type="button" class="plus65-dot" data-plus65-go="' + idx + '" aria-label="Show perk ' + (idx + 1) + " of " + n + ": " + s.title.replace(/"/g, "") + '"></button>';
  }).join("");

  function esc65(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var priceEl = document.querySelector("[data-plus65-price]");
  /* v69: no paragraph under the heading. Just the price, big, with the yearly price small. Prices come from SR_CONFIG.payments.
     The lock-in terms are on the Coming soon slide and in the Subscription Terms (section 4); auto-renew is stated beside the button. */
  function priceParts(label, unit) { var m = /^(.*?)\/(mo|yr)$/.exec(String(label)); return m ? { amt: m[1], unit: "/" + m[2] } : { amt: String(label), unit: "" }; }
  if (priceEl) {
    var pm = priceParts(mo), py = priceParts(yr);
    priceEl.className = "sub plus65-price";
    priceEl.innerHTML = '<span class="plus65-pp-mo"><strong>' + esc65(pm.amt) + '</strong><small>' + esc65(pm.unit) + '</small></span><span class="plus65-pp-yr">or ' + esc65(py.amt + py.unit) + '</span><span class="plus65-pp-lock">Lock in this price today</span>';
  }

  function paused() { return REDUCE || userStopped || document.documentElement.classList.contains("sr-paused") || !inView || document.hidden; }
  function show(to, user) {
    i = (to + n) % n;
    [].forEach.call(track.children, function (el, k) { el.classList.toggle("is-on", k === i); el.setAttribute("aria-hidden", k === i ? "false" : "true"); });
    [].forEach.call(dots.children, function (el, k) { el.classList.toggle("is-on", k === i); el.setAttribute("aria-current", k === i ? "true" : "false"); });
    if (live) {
      live.textContent = user ? SLIDES[i].title + " (" + (i + 1) + " of " + n + ")" : "";
    }
  }
  function play() {
    clearInterval(timer); timer = null;
    if (paused()) return;
    timer = setInterval(function () { if (!paused()) show(i + 1, false); }, 7000);
  }
  function stop() { clearInterval(timer); timer = null; }

  show(0, false);
  /* Auto-advance until the first real interaction (tap, click, swipe, arrows or dots).
     Hover and focus do not pause it. Reduced-motion and the site Pause switch still stop it.
     Off-screen and hidden tabs still pause it, and it resumes when visible if the user has not interacted. */
  function hold() { userStopped = true; stop(); }
  if (prev) prev.addEventListener("click", function () { show(i - 1, true); hold(); });
  if (next) next.addEventListener("click", function () { show(i + 1, true); hold(); });
  dots.addEventListener("click", function (e) {
    var b = e.target.closest("[data-plus65-go]"); if (!b) return;
    show(+b.getAttribute("data-plus65-go"), true); hold();
  });
  host.addEventListener("click", function () { hold(); });
  host.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") { e.preventDefault(); show(i - 1, true); hold(); }
    if (e.key === "ArrowRight") { e.preventDefault(); show(i + 1, true); hold(); }
  });

  /* Swipe / pointer drag. A completed horizontal swipe is an interaction and stops auto-advance. */
  var x0 = null, pid = null;
  track.addEventListener("pointerdown", function (e) { x0 = e.clientX; pid = e.pointerId; try { track.setPointerCapture(pid); } catch (err) {} });
  track.addEventListener("pointerup", function (e) {
    if (x0 == null) return;
    var dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1), true); hold(); }
  });
  track.addEventListener("pointercancel", function () { x0 = null; });

  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else play(); });
  var pauseBtnObs = new MutationObserver(function () { play(); });
  pauseBtnObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (ents) {
      inView = !!(ents[0] && ents[0].isIntersecting);
      host.classList.toggle("is-in", inView);
      if (inView) play(); else stop();
    }, { threshold: 0.35 }).observe(host);
  } else { inView = true; host.classList.add("is-in"); play(); }
})();
