/* SkillReceipt v9: account page (members session). Tabs use progressive disclosure; Plus features show a
   locked preview for free accounts. Everything is stored locally in demo mode (see js/auth.js). */
(function () {
  var H = window.SR9, A = window.SRAcct, AU = window.SRAuth; if (!H || !A) return;
  var host = document.getElementById("account9"); if (!host) return;
  var esc = H.esc, href = H.href, CFG = window.SR_CONFIG || {}, PAY = CFG.payments || {}, PP = (PAY.paypal || {}), LCH = CFG.launch || {};
  var STRIPE = PAY.stripe || {};
  var STRIPE_MODE = PAY.mode === "test" || PAY.mode === "live";
  function stripePortal() { var urls = STRIPE.portalLoginUrls || {}; return urls[typeof stripeEnv === "function" ? stripeEnv() : (PAY.mode === "live" ? "live" : "test")] || STRIPE.portalLoginUrl || ""; }
  if (LCH.publicAccounts === false) {
    var PLUSNOW = A.isPlus(), PPLAN = PLUSNOW ? A.plan() : null;
    if (PLUSNOW && PPLAN) {
      var pend = PPLAN.renews ? new Date(PPLAN.renews).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
      var pname = PPLAN.billing === "referral" ? "Plus (referral reward)" : PPLAN.billing === "pass" ? "Plus 1-Year Pass" : PPLAN.billing === "yearly" ? "Plus yearly" : "Plus monthly";
      var pstat = PPLAN.status === "canceled" ? "Canceled: you keep Plus until the end of the period you paid for" : PPLAN.status === "past_due" ? "Payment problem: update your card in Stripe" : "Active";
      var por = stripePortal();
      host.innerHTML = '<div class="box9"><h2>Your plan: ' + esc(pname) + '</h2>' +
        '<ul class="recap9"><li><span>Status</span><strong>' + esc(pstat) + '</strong></li>' + (PPLAN.email ? '<li><span>Checkout email</span><strong>' + esc(PPLAN.email) + '</strong></li>' : "") + (pend ? '<li><span>' + (PPLAN.billing === "pass" || PPLAN.status === "canceled" ? "Plus until" : "Renews / current period ends") + '</span><strong>' + esc(pend) + '</strong></li>' : "") + '</ul>' +
        '<p class="row9">' + (por ? '<a class="btn" href="' + esc(por) + '" target="_blank" rel="noopener noreferrer">Manage billing in Stripe</a>' : "") + '<a class="btn btn-ghost" href="' + href("make-money") + '">Open Make money yourself / Go independent</a></p>' +
        '<p class="cite">Stripe emails a login link to your checkout email so you can update your card, download invoices or cancel. Plus is unlocked in this browser only. To use it on another device, open the restore link from your checkout (the thank-you page address). Member accounts, alerts and tools are coming soon.</p></div>';
      return;
    }
    host.innerHTML = '<div class="box9"><h2>Member accounts are coming soon</h2><p class="sub">You don’t need an account to use SkillReceipt today. Job roadmaps, state license lookups, the resume builder, LinkedIn® profile kit, Scam Check, and calendar (.ics) renewal reminders work free right in your browser.</p><p class="row9"><a class="btn" href="' + href("all-jobs") + '">Browse all roadmaps</a><a class="btn btn-ghost" href="' + href("resume-builder") + '">Open resume builder</a></p></div>';
    return;
  }
  var D = window.SR_JOBS, J = D ? D.jobs : [], BY = {}; J.forEach(function (j) { BY[j.c] = j; });
  function fmtDate(t) { return t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function jobHref(s) { return s && s.combo ? (window.SR_SINGLE ? "#job/" + s.c.split("+")[0] : (document.body.getAttribute("data-root") || "") + "combo.html?c=" + encodeURIComponent(s.c) + "&t=" + encodeURIComponent(s.t || "")) : href("job/" + s.c + (s.v ? "/" + s.v : "")); }
  function stepsKey(s) { return (s && s.skey) || ("sr-steps-" + s.c + (s.v ? "-" + s.v : "")); }
  function progress(s) {
    var sk = stepsKey(s), d = A.get(sk, {}) || {};
    var tt = s.total || (A.get("sr_steps_total", {}) || {})[sk] || 0; var t = +(typeof tt === "object" ? tt.n : tt) || 0;
    /* v69: the single-job roadmap went from 6 to 5 steps (no 'Build experience'). Progress that has not been reopened since is counted
       as the roadmap will migrate it: old step 4 (experience) is dropped; a stored total of 6 is shown as 5. */
    var legacy = !s.combo && !/^sr-steps-combo-/.test(sk) && !A.get(sk + ":v69", ""); if (legacy) { d = Object.assign({}, d); delete d[4]; if (t === 6) t = 5; }
    var n = Object.keys(d).filter(function (k) { return d[k]; }).length;
    n = Math.min(n, t || n); var pct = t ? Math.round(n / t * 100) : 0; if (!isFinite(pct)) pct = 0;
    return { n: n, t: t, pct: pct };
  }
  function ring(p) { var r = 22, c = 2 * Math.PI * r, off = c * (1 - p / 100); return '<svg class="ring9" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="' + r + '" fill="none" stroke="#E4E9F2" stroke-width="6"/><circle cx="28" cy="28" r="' + r + '" fill="none" stroke="#004FCB" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 28 28)"/><text x="28" y="32" text-anchor="middle" font-size="13" font-weight="800" fill="#2D2D2D">' + p + "%</text></svg>"; }
  var TABS = [
    ["overview", "Overview", 0], ["roadmaps", "Roadmaps", 0], ["alerts", "Job alerts", 0], ["resumes", "Resumes", 0], ["tracker", "Tracker", 1], ["prep", "Interview & pay", 1], ["reminders", "Reminders", 1],
    ["refer", "Refer friends", 0], ["plan", "Plan", 0], ["privacy", "Privacy", 0], ["profile", "Profile", 0]
  ];
  var TICO = { overview: "M3 11 12 4l9 7v9H3z M9 20v-6h6v6", roadmaps: "M5 20V5 M5 5h11l-2 3.5L16 12H5", alerts: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4", resumes: "M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h6", tracker: "M4 4h5v16H4z M10 4h5v10h-5z M16 4h4v6h-4z", prep: "M4 5h16v11H8l-4 4z M8 9h8 M8 12h5", reminders: "M12 7v5l3 2 M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z", refer: "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2 20a6 6 0 0 1 12 0 M17 8v6 M14 11h6", plan: "M12 2l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.3 8.2l6.1-.6z", privacy: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0" };
  function tico(k) { return '<svg class="t11-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (TICO[k] || TICO.overview) + '"/></svg>'; }
  var tab = H.sub() || "overview";
  function lock(name, why) {
    return '<div class="lock9"><div class="lock9-art" aria-hidden="true">' + (window.SR_ART ? SR_ART.grow : "") + '</div><h3>' + name + ' is a Plus feature</h3><p>' + why + '</p><p><a class="btn" href="' + href("pricing") + '">Get Plus · ' + esc(PAY.plusPriceLabel || "$2.99/mo") + '</a></p><p class="cite">Launch price. Cancel online any time.</p></div>';
  }
  function render() {
    var nt = AU.notice ? AU.notice() : null; if (nt) H.toast(nt);
    var u = A.user();
    if (!u) {
      host.innerHTML = '<div class="acct9-signin"><div><h2>Sign in to your account</h2><p class="sub">Your saved roadmaps, alerts, resumes and plan live here.</p><p>New here? <a href="' + href("start") + '">Create an account</a> in under a minute.</p></div><div id="acct9-auth"></div></div>';
      window.SR9_AUTHPANEL(host.querySelector("#acct9-auth"), { mode: "signin", onDone: function () { H.toast("Signed in."); render(); } });
      return;
    }
    var plus = A.isPlus(), first = esc((u.name || "there").split(" ")[0]), hr = new Date().getHours();
    var acc = (A.get("sr_accounts", {}) || {})[u.email] || {}, needVerify = AU.isDemo && !!u.referredBy && u.provider === "email" && !acc.verified && !u.emailVerified;
    document.body.classList.add("acct11-in");
    host.innerHTML = '<div class="acct9 acct11">' +
      '<section class="acct11-welcome"><div class="acct11-wbg" aria-hidden="true"><i></i><i></i><i></i></div><div class="acct9-me"><span class="av9 av9-lg av11">' + esc((u.name || u.email)[0].toUpperCase()) + '</span><div class="acct11-who"><p class="acct11-hello">' + (hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening") + ",</p><strong>" + esc(u.name || u.email) + '</strong><small>' + esc(u.email) + '</small><p class="acct11-badges">' + (plus ? '<span class="plus-pill">Plus member' + (A.plan().status === "canceled" ? " · ends " + fmtDate(A.plan().endsAt) : "") + "</span>" : '<span class="free-pill">Core plan</span><a class="acct11-up" href="' + href("pricing") + '">Get Plus · ' + esc(PAY.plusPriceLabel || "$2.99/mo") + "</a>") + (AU.isDemo ? '<span class="demo-pill" title="Saved in this browser only">Demo account</span>' : "") + '</p></div><button type="button" class="acct9-out" data-signout>Sign out</button></div>' +
      '<div class="acct11-wart" aria-hidden="true">' + (window.SR_ART ? (SR_ART.dash || SR_ART.receipt || "") : "") + "</div></section>" +
      (needVerify ? '<p class="notice acct11-verify">Confirm your email so referral rewards can count. <button type="button" class="btn btn-sm" data-demoverify>Confirm my email (demo)</button></p>' : "") +
      '<aside class="acct9-side"><p class="acct11-navh">Your account</p><div class="acct9-tabwrap"><nav class="acct9-tabs" role="tablist" aria-label="Account sections">' + TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + tico(t[0]) + "<span>" + t[1] + "</span>" + (t[2] && !plus ? ' <span class="lk" aria-label="Plus feature">Plus</span>' : "") + "</button>"; }).join("") + "</nav></div></aside>" +
      '<section class="acct9-main" role="tabpanel" aria-live="polite">' + panel(tab, u, plus) + "</section></div>";
    var dv = host.querySelector("[data-demoverify]"); if (dv) dv.onclick = function () { if (window.SR_DEMO_VERIFY) SR_DEMO_VERIFY(); H.toast("Email confirmed (demo)."); render(); };
    host.querySelectorAll("[data-tab]").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-tab"); render(); var m = host.querySelector(".acct9-main"); if (m && innerWidth < 900) m.scrollIntoView({ behavior: "smooth", block: "start" }); }; });
    var at = host.querySelector('.acct9-tabs [aria-selected="true"]'); if (at && at.parentNode.scrollWidth > at.parentNode.clientWidth) { var nv = at.parentNode; nv.scrollLeft = at.offsetLeft - (nv.clientWidth - at.offsetWidth) / 2; }
    var tw = host.querySelector(".acct9-tabwrap"), tn = host.querySelector(".acct9-tabs");
    function fades() { if (!tw || !tn) return; tw.classList.toggle("fade-l", tn.scrollLeft > 4); tw.classList.toggle("fade-r", tn.scrollLeft + tn.clientWidth < tn.scrollWidth - 4); }
    if (tn) { tn.addEventListener("scroll", fades, { passive: true }); fades(); }
    host.querySelector("[data-signout]").onclick = function () { AU.signOut().then(function () { H.toast("Signed out."); tab = "overview"; render(); }); };
    bindPanel(tab, u, plus);
  }

  /* ---------- panels ---------- */
  function panel(t, u, plus) {
    var p = u.profile || {};
    if (t === "overview") return overview(u, plus, p);
    if (t === "roadmaps") {
      return '<div class="pan9-head"><h2>Saved roadmaps</h2><a class="btn btn-ghost btn-sm" href="' + href("all-jobs") + '">Browse all jobs</a></div>' +
        (u.saved.length ? '<div class="rmc9-grid">' + u.saved.map(function (s, i) {
          var pr = progress(s), cs = String(s.c || "").split("+"), j = BY[cs[0]], j2 = cs[1] && BY[cs[1]], occ = s.combo && j && j2 ? j.t + " + " + j2.t : (j && j.t && j.t !== s.t ? j.t : "");
          return '<article class="rmc9 glow9">' + ring(pr.pct) + '<div class="rmc9-body"><h3><a href="' + jobHref(s) + '">' + esc(s.t) + "</a></h3>" + (occ ? '<p class="rmc9-occ">part of ' + esc(occ) + "</p>" : "") +
            '<p class="rmc9-meta">' + (pr.t ? pr.n + " of " + pr.t + " steps done" : "Not started yet") + " · Saved " + fmtDate(s.ts) + '</p></div><div class="rmc9-act"><a class="btn btn-sm" href="' + jobHref(s) + '">' + (pr.n ? "Continue" : "Start") + '</a><button type="button" class="btn btn-ghost btn-sm" data-unsave="' + i + '" aria-label="Remove ' + esc(s.t) + '">Remove</button></div></article>';
        }).join("") + "</div>" : '<div class="empty9-card"><p><strong>No saved roadmaps yet.</strong></p><p>Open any job and tap <strong>Save this roadmap</strong>. Your progress shows up here.</p><a class="btn btn-sm" href="' + href("all-jobs") + '">Find a job</a></div>') +
        '<div class="req11"><div><strong>Missing a job?</strong><span>Tell us and we’ll email you a full roadmap report, free.' + (plus ? " Plus requests go first." : "") + '</span></div><button type="button" class="btn btn-sm" data-suggest data-suggest-from="account-roadmaps">Suggest a job</button></div>';
    }
    if (t === "alerts") return alertsPanel(u, plus);
    if (t === "resumes") {
      var doc = A.get("sr_builder_doc_v1", null), lim = plus ? Infinity : 1, list = u.resumes || [], full = list.length >= lim;
      var dname = doc ? (doc.name || "").trim() : "", fromSample = doc && (doc.fromSample || /\{\{/.test(JSON.stringify(doc)));
      return '<div class="pan9-head"><h2>Your resumes</h2><a class="btn btn-sm" href="' + href("resume-builder/p=mine") + '" data-newres>Build a new resume</a></div>' +
        '<p class="sub">Build a resume in the builder, then save a <strong>version</strong> here for each job you apply to. ' + (plus ? "Plus: unlimited versions." : "Core keeps <strong>1</strong> saved version; Plus keeps unlimited.") + "</p>" +
        (doc ? '<div class="draft9 glow9"><p class="p9-tag">Draft in the builder</p><h3>' + (fromSample && (!dname || dname === doc.fromSample || /\{\{/.test(dname)) ? "Sample-based draft (not personalized yet)" : dname ? esc(dname) : "Untitled resume") + (doc.title ? ' <small>· ' + esc(doc.title) + "</small>" : "") + "</h3>" +
          (fromSample ? '<p class="warn9">This draft started from a <strong>fictional sample' + (doc.fromSample ? " (" + esc(doc.fromSample) + ")" : "") + "</strong>. Replace the sample name, employers and highlighted numbers with your own before you use it.</p>" : "") +
          (full ? '<p class="limit9">You’ve used your free saved version. Delete it below or <a href="' + href("pricing") + '">get Plus</a> for unlimited versions.</p>' :
            '<form class="row9" data-saveres><label class="visually-hidden" for="rv9">Version name</label><input id="rv9" name="n" maxlength="60" placeholder="Name this version, e.g. Hospital RN" required><button class="btn btn-sm">Save as version</button></form>') +
          '<p class="row9"><a class="link-btn" href="' + href("resume-builder/p=mine") + '">Keep editing in the builder</a></p></div>' :
          '<div class="empty9-card"><p><strong>No resume yet.</strong></p><p>Start blank, or open the builder to look at a fictional sample first. Samples are clearly marked and never saved as yours.</p><a class="btn btn-sm" href="' + href("resume-builder/p=mine") + '" data-newres>Build a new resume</a> <a class="btn btn-ghost btn-sm" href="' + href("resume-builder") + '">See samples</a></div>') +
        (list.length ? '<h3 class="h3-9">Saved versions (' + list.length + (plus ? "" : " of 1") + ')</h3><div class="resc9-grid">' + list.map(function (r, i) {
          var d = r.doc || {}; return '<article class="resc9"><div class="resc9-ico" aria-hidden="true">' + (window.SR_ART && SR_ART.doc ? "" : "") + '<svg viewBox="0 0 40 48"><rect x="2" y="2" width="36" height="44" rx="5" fill="#fff" stroke="#2D2D2D" stroke-width="2"/><rect x="8" y="9" width="16" height="4" rx="2" fill="#004FCB"/><rect x="8" y="18" width="24" height="3" rx="1.5" fill="#C9CED6"/><rect x="8" y="24" width="20" height="3" rx="1.5" fill="#C9CED6"/><rect x="8" y="30" width="24" height="3" rx="1.5" fill="#C9CED6"/></svg></div><div class="resc9-body"><h4>' + esc(r.n) + "</h4><p>" + (d.title ? "Target: " + esc(d.title) : "No target title") + "</p><small>Saved " + fmtDate(r.ts) + (d.fromSample ? " · from sample" : "") + '</small></div><div class="resc9-act"><button type="button" class="btn btn-sm" data-resopen="' + i + '">Open</button><button type="button" class="btn btn-ghost btn-sm" data-respdf="' + i + '">Download PDF</button><button type="button" class="link-btn danger9" data-resdel="' + i + '">Delete</button></div></article>';
        }).join("") + "</div>" : "");
    }
    if (t === "tracker") return plus ? trackerPanel(u) : lock("The application tracker", "Track every application on a board: Saved, Applied, Interviewing, Offer. Drag cards as things move.");
    if (t === "prep") return plus ? prepPanel(u) : lock("Interview prep and pay scripts", "Field-specific interview question packs, a STAR answer builder, and salary negotiation scripts that use the official BLS median for your job.");
    if (t === "reminders") return plus ? remindersPanel(u) : lock("Certification reminders", "Add your certificates and licenses with their renewal or exam dates. We remind you before they lapse.");
    if (t === "refer") return '<div id="ref9-dash"></div>';
    if (t === "plan") return planPanel(u, plus);
    if (t === "privacy") return '<h2>Privacy</h2><div class="acct9-grid">' +
      '<div class="box9"><h3>Download my data</h3><p class="cite">A JSON file with your account, preferences, saved items and referral list.</p><button type="button" class="btn btn-ghost btn-sm" data-export>Download</button></div>' +
      '<div class="box9"><h3>Email preferences</h3><p class="cite">Job alerts, frequency and roles.</p><button type="button" class="btn btn-ghost btn-sm" data-goto="alerts">Manage</button></div>' +
      '<div class="box9"><h3>Your Privacy Choices</h3><p class="cite" data-gpc-status></p><label class="sw9"><input type="checkbox" data-optout' + (u.privacy && u.privacy.optOut ? " checked" : "") + (H.GPC ? " disabled" : "") + '> <span>Opt me out of sale / sharing / targeted advertising</span></label><p class="cite"><a href="' + href("do-not-sell") + '">Learn more</a></p></div>' +
      '<div class="box9"><h3>Cookies</h3><p class="cite">Essential storage only, unless you allow preferences.</p><button type="button" class="btn btn-ghost btn-sm" data-cookie-settings>Cookie settings</button></div>' +
      '<div class="box9 box9-danger"><h3>Delete my account</h3><p class="cite">Removes your account and everything saved with it from ' + (AU.isDemo ? "this browser" : "our systems (within 30 days from backups)") + ". Cancel Plus first if it’s active.</p><button type=\"button\" class=\"btn btn-ghost btn-sm\" data-delete>Delete account</button></div></div>" +
      (u.consents && u.consents.length ? '<details class="det9"><summary>Consent log (' + u.consents.length + ")</summary><ul class=\"cite-list\">" + u.consents.map(function (c) { return "<li>" + esc(c.type) + " · " + esc(c.ts) + " · terms " + esc(c.termsVersion) + " · price " + esc(c.price) + " · IP " + esc(c.ip) + "</li>"; }).join("") + "</ul></details>" : "");
    if (t === "profile") return '<h2>Profile</h2><form class="prof9" data-profile><label class="fl9"><span>First name</span><input name="name" value="' + esc(u.name || "") + '" maxlength="40"></label>' +
      '<label class="fl9"><span>Your path</span><select name="path">' + Object.keys(window.SR9_PATHS).map(function (k) { return '<option value="' + k + '"' + ((u.profile || {}).path === k ? " selected" : "") + ">" + window.SR9_PATHS[k].t + "</option>"; }).join("") + "</select></label>" +
      '<label class="fl9"><span>City or state (for alerts)</span><input name="loc" value="' + esc((u.profile || {}).loc || "") + '" maxlength="60" placeholder="e.g. Tampa, FL"></label>' +
      '<div class="fl9"><span>Target job</span><div id="prof9-jp"></div><small class="cite">Now: ' + esc(((u.profile || {}).job || {}).t || "not set") + "</small></div>" +
      '<p class="cite">Age group on file: ' + esc(u.ageBand || "not asked (signed up before the age check)") + ". Sign-in method: " + esc(u.provider) + ".</p><button class=\"btn\">Save profile</button></form>";
    return "";
  }
  /* ---------- v11 overview: one clear next step, visual progress, friendly cards ---------- */
  function nextStep(u, plus, p) {
    var s0 = null, pr0 = null;
    (u.saved || []).some(function (s) { var pr = progress(s); if (!pr.t || pr.n < pr.t) { s0 = s; pr0 = pr; return true; } return false; });
    var doc = A.get("sr_builder_doc_v1", null);
    if (!(u.saved || []).length && !(p.job)) return { k: "Pick your target job", t: "Choose the job you want", d: "Search job roadmaps and save one. We’ll track every step with you.", a: href("all-jobs"), b: "Find my job", m: "magnifier" };
    if (!(u.saved || []).length && p.job) return { k: "Your next step", t: "Save your " + p.job.t + " roadmap", d: "Open the roadmap, tap Save, and your steps show up here with a progress ring.", a: href("job/" + p.job.c + (p.job.v ? "/" + p.job.v : "")), b: "Open my roadmap", m: "signpost" };
    if (s0) return { k: "Your next step", t: pr0.n ? "Continue: " + s0.t : "Start: " + s0.t, d: pr0.t ? "Step " + Math.min(pr0.n + 1, pr0.t) + " of " + pr0.t + " is next. Small steps add up." : "Open your roadmap and check off the first step.", a: jobHref(s0), b: pr0.n ? "Continue my roadmap" : "Start step 1", m: "map", pct: pr0.pct };
    if (!doc) return { k: "Your next step", t: "Turn your finished steps into a resume", d: "The resume builder walks you through it one screen at a time.", a: href("resume-builder"), b: "Build my resume", m: "pen" };
    if (u.alerts.status !== "confirmed") return { k: "Your next step", t: "Turn on job alerts", d: "Get new openings for " + (p.job ? p.job.t : "your role") + " by email, weekly.", go: "alerts", b: "Set up alerts", m: "envelope" };
    return { k: "You’re on track", t: "Share SkillReceipt, earn free Plus", d: "3 friends who sign up = 1 month of Plus free.", go: "refer", b: "Invite friends", m: "people" };
  }
  function overview(u, plus, p) {
    var N = nextStep(u, plus, p), saved = u.saved || [];
    var tot = 0, done = 0; saved.forEach(function (s) { var pr = progress(s); tot += pr.t; done += pr.n; });
    var top = saved[0] ? progress(saved[0]) : null, doc = A.get("sr_builder_doc_v1", null), RP = window.SR_REF_PROGRESS ? SR_REF_PROGRESS(u.id) : null;
    var art = function (m, s) { return window.SR_ILL ? '<img src="' + SR_ILL.img({ m: m, s: s, seed: "acct-" + m }) + '" alt="" width="480" height="320">' : ""; };
    return '<div class="ov11">' + (u.referralNote ? '<p class="notice">' + esc(u.referralNote) + "</p>" : "") +
      '<section class="ov11-next glow9"><div class="ov11-next-art" aria-hidden="true">' + art(N.m, "star") + '</div><div class="ov11-next-body"><p class="ov11-kick">' + esc(N.k) + "</p><h2>" + esc(N.t) + "</h2><p>" + esc(N.d) + "</p>" +
        (N.go ? '<button type="button" class="btn btn-lg" data-goto="' + N.go + '">' + esc(N.b) + " →</button>" : '<a class="btn btn-lg" href="' + N.a + '">' + esc(N.b) + " →</a>") + "</div>" + (N.pct != null ? '<div class="ov11-next-ring">' + ring(N.pct) + "</div>" : "") + "</section>" +
      '<div class="ov11-stats">' +
        '<div class="ov11-stat">' + ring(top ? top.pct : 0) + '<div><strong>' + (top ? top.pct + "%" : "—") + "</strong><span>" + (saved[0] ? esc(saved[0].t) : "No roadmap yet") + "</span></div></div>" +
        '<div class="ov11-stat"><b class="ov11-big">' + done + '</b><div><strong>steps done</strong><span>' + (tot ? "of " + tot + " across " + saved.length + " roadmap" + (saved.length > 1 ? "s" : "") : "Save a roadmap to start") + "</span></div></div>" +
        '<div class="ov11-stat"><b class="ov11-big">' + (u.resumes || []).length + '</b><div><strong>saved resume' + ((u.resumes || []).length === 1 ? "" : "s") + "</strong><span>" + (doc ? "Draft in the builder" : "No draft yet") + "</span></div></div>" +
        '<div class="ov11-stat"><b class="ov11-big">' + (RP ? RP.joins : 0) + '<small>/3</small></b><div><strong>friends joined</strong><span>3 = 1 month of Plus free</span></div></div></div>' +
      '<div class="ov11-cards">' +
        '<section class="ov11-card glow9"><header><span class="ov11-ci">' + tico("roadmaps") + '</span><h3>Saved roadmaps</h3><button type="button" class="link-btn" data-goto="roadmaps">See all</button></header>' +
          (saved.length ? '<ul class="ov11-rm">' + saved.slice(0, 3).map(function (s) { var pr = progress(s); return '<li><a href="' + jobHref(s) + '">' + ring(pr.pct) + "<span><strong>" + esc(s.t) + "</strong><small>" + (pr.t ? pr.n + " of " + pr.t + " steps" : "Not started") + "</small></span></a></li>"; }).join("") + "</ul>" : '<p class="ov11-empty">Nothing saved yet. Open any job and tap <strong>Save</strong>.</p><a class="btn btn-sm btn-ghost" href="' + href("all-jobs") + '">Find a job</a>') + "</section>" +
        '<section class="ov11-card glow9"><header><span class="ov11-ci">' + tico("resumes") + '</span><h3>Resumes</h3><button type="button" class="link-btn" data-goto="resumes">Manage</button></header><p>' + (doc ? (doc.fromSample ? "You have a <strong>sample-based draft</strong>. Make it yours, one step at a time." : "Your draft <strong>" + esc(doc.name || "Untitled") + "</strong> is saved in the builder.") : "Build a resume one screen at a time: contact, summary, skills, experience, then preview.") + '</p><a class="btn btn-sm" href="' + href("resume-builder") + '">' + (doc ? "Continue resume" : "Start my resume") + '</a> <a class="btn btn-sm btn-ghost" href="' + href("linkedin-builder") + '">LinkedIn® kit</a></section>' +
        '<section class="ov11-card ov11-ref glow9"><header><span class="ov11-ci">' + tico("refer") + '</span><h3>Earn free Plus</h3><button type="button" class="link-btn" data-goto="refer">Invite</button></header>' + (window.SR_REF_METERS && RP ? SR_REF_METERS(RP) : "") + "</section>" +
        '<section class="ov11-card glow9"><header><span class="ov11-ci">' + tico("plan") + '</span><h3>Your plan</h3><button type="button" class="link-btn" data-goto="plan">Details</button></header>' + (plus ? "<p><strong>Plus member.</strong> Every guide, alerts, tracker, prep packs and unlimited resumes are on.</p>" : '<p><strong>Core plan.</strong> Plus unlocks every step-by-step guide and work-for-yourself path, alerts, tracker and unlimited resumes.</p><a class="btn btn-sm" href="' + href("pricing") + '">Get Plus · ' + esc(PAY.plusPriceLabel || "$2.99/mo") + '</a><p class="cite">Launch price. Cancel online any time.</p>') + "</section>" +
      "</div>" +
      '<div class="acct9-path ov11-more"><h3>More ideas for you</h3><ul class="ov11-chips">' +
        (p.path === "first" || !p.path ? '<li><a href="' + href("paths/first") + '">First job &amp; internships plan</a></li>' : p.path === "switch" ? '<li><a href="' + href("paths/switch") + '">Compare your current and target job</a></li>' : '<li><a href="' + href("paths/level") + '">Next roles up</a></li>') +
        '<li><a href="' + href("make-money") + '">Make money yourself / Go independent</a></li><li><button type="button" class="link-btn" data-goto="alerts">Job alerts</button></li><li><button type="button" class="link-btn" data-suggest>Didn’t find your job? Tell us</button></li></ul></div></div>';
  }
  function tile(t, a, b) { return '<button type="button" class="acct9-tile glow9" data-goto="' + t + '"><small>' + a + "</small><strong>" + esc(b) + "</strong></button>"; }

  /* ---------- job alerts (double opt-in) ---------- */
  function alertsPanel(u, plus) {
    var a = u.alerts;
    var st = a.status === "confirmed" ? '<span class="ok-pill">Confirmed ' + fmtDate(a.confirmed) + "</span>" : a.status === "pending" ? '<span class="pend-pill">Waiting for email confirmation</span>' : '<span class="free-pill">Off</span>';
    return '<h2>Job alerts</h2><p class="sub">Pick the roles you want; we’ll ask you to confirm by email before anything is sent (double opt-in).' + (AU.isDemo ? ' <strong>No email is sent from this preview.</strong>' : '') + '</p>' +
      '<form class="al9" data-alerts><div class="box9"><h3>Job alerts ' + st + (LCH.alertEmails === true ? "" : ' <span class="pend-pill">Emails coming soon</span>') + '</h3>' +
      (LCH.alertEmails === true
        ? '<p class="cite al9-live">After you confirm your email, SkillReceipt sends informational emails when new federal openings from USAJOBS match your saved roles. You can change roles or unsubscribe anytime. Nothing is emailed until you confirm.</p>'
        : '<p class="cite al9-soon">Save your roles and confirm your email now. Alert emails with new federal openings from USAJOBS start once sending launches; until then nothing is emailed except the confirmation.</p>') +
      '<div class="fl9"><span>Roles</span><div class="chips9 chips9-x">' + a.roles.map(function (r, i) { return '<span class="chip9 is-on">' + esc(r.t) + ' <button type="button" aria-label="Remove ' + esc(r.t) + '" data-rmrole="' + i + '">×</button></span>'; }).join("") + "</div>" + (plus || a.roles.length < 1 ? '<div id="al9-jp"></div>' : '<p class="cite">Free: 1 role. <a href="' + href("pricing") + '">Plus</a>: unlimited roles and locations.</p>') + "</div>" +
      '<label class="fl9"><span>Locations (comma separated)</span><input name="locs" value="' + esc(a.locations.join(", ")) + '" placeholder="e.g. Tampa FL, Remote"' + (plus ? "" : ' maxlength="40"') + "></label>" +
      '<fieldset class="seg9"><legend>How often</legend>' + [["daily", "Daily"], ["weekly", "Weekly"]].map(function (f) { return '<label><input type="radio" name="freq" value="' + f[0] + '"' + (a.freq === f[0] ? " checked" : "") + (!plus && f[0] === "daily" ? " disabled" : "") + "> " + f[1] + (!plus && f[0] === "daily" ? " (Plus)" : "") + "</label>"; }).join("") + "</fieldset>" +
      '<label class="sw9"><input type="checkbox" name="interns"' + (a.interns ? " checked" : "") + (plus ? "" : " disabled") + '> <span><strong>Intern &amp; apprentice opportunity alerts</strong> — federal internships and Pathways roles from USAJOBS for your fields. Private-sector internships and apprenticeships are not included.' + (plus ? "" : " (Plus)") + "</span></label></div>" +
            '<label class="ck9"><input type="checkbox" name="consent"' + (a.status !== "off" ? " checked" : "") + '> <span>Email me these job alerts. <span data-consent-freq>' + (plus && a.freq === "daily" ? "Up to one email a day." : "About one email a week.") + '</span> Unsubscribe anytime. See the <a href="' + href("privacy") + '">Privacy Policy</a> and <a href="' + href("email-consent") + '">email consent</a>.</span></label>' +
      '<p class="row9"><button class="btn">Save preferences</button><button type="button" class="btn btn-ghost" data-sample>Preview a sample digest</button>' + (a.status === "pending" && AU.isDemo ? '<button type="button" class="btn btn-ghost" data-confirm>Confirm email (demo)</button>' : a.status === "pending" ? '<span class="cite">Waiting for you to confirm by email.</span>' : "") + (a.status !== "off" ? '<button type="button" class="link-btn" data-unsub>Unsubscribe from everything</button>' : "") + "</p></form>";
  }
  function trackerPanel(u) {
    var COLS = [["saved", "Saved"], ["applied", "Applied"], ["interview", "Interviewing"], ["offer", "Offer"]];
    var FU = LCH.reminderEmails === true; /* v38: follow-up dates + optional reminder email, only once the alerts-sender Worker is live */
    return '<h2>Application tracker</h2><p class="sub">Drag cards between columns, or use the arrows. ' + (AU.passwordless ? "Saved to your account, on every device you sign in on." : "Stored on this device in the preview.") + '</p>' +
      (FU ? '<label class="sw9 rem38-mail"><input type="checkbox" data-remail' + (u.reminderEmails ? " checked" : "") + '> <span><strong>Email me on follow-up dates</strong> I set below (same switch as renewal reminder emails). Informational only; unsubscribe in one click.</span></label>' : "") +
      '<form class="row9 trk9-add" data-trkadd><label class="visually-hidden" for="trk-t">Job title</label><input id="trk-t" name="t" placeholder="Job title" required maxlength="80"><label class="visually-hidden" for="trk-c">Employer</label><input id="trk-c" name="c" placeholder="Employer" maxlength="60"><label class="visually-hidden" for="trk-u">Posting link</label><input id="trk-u" name="u" type="url" placeholder="Posting link (optional)"><button class="btn btn-sm">Add</button></form>' +
      '<div class="kan9">' + COLS.map(function (c, ci) {
        var cards = (u.tracker || []).filter(function (x) { return x.s === c[0]; });
        return '<section class="kan9-col" data-col="' + c[0] + '"><h3>' + c[1] + " <small>" + cards.length + '</small></h3><ul class="kan9-list">' + cards.map(function (x) {
          return '<li class="kan9-card" draggable="true" data-id="' + x.id + '"><strong>' + esc(x.t) + "</strong>" + (x.c ? "<small>" + esc(x.c) + "</small>" : "") + (x.u ? '<a href="' + esc(x.u) + '" target="_blank" rel="noopener noreferrer">Posting</a>' : "") + (FU && c[0] !== "offer" ? '<label class="kan9-fu">Follow up <input type="date" data-fu value="' + esc(/^\d{4}-\d{2}-\d{2}$/.test(x.f || "") ? x.f : "") + '" aria-label="Follow-up date for ' + esc(x.t) + '"></label>' : "") + '<span class="kan9-mv">' + (ci ? '<button type="button" data-mv="-1" aria-label="Move left">←</button>' : "") + (ci < 3 ? '<button type="button" data-mv="1" aria-label="Move right">→</button>' : "") + '<button type="button" data-del aria-label="Delete">×</button></span></li>';
        }).join("") + "</ul></section>";
      }).join("") + "</div>";
  }
  var PACKS = {
    health: ["Tell me about a time you handled a patient or family member who was upset.", "How do you prioritize when several people need you at once?", "Walk me through how you prevent errors (medication, specimen labeling, charting).", "How do you protect patient privacy in a busy setting?", "Describe a time you spoke up about a safety concern."],
    trades: ["Walk me through how you set up a job site safely.", "Tell me about a mistake on a job and how you fixed it.", "Which tools and equipment are you comfortable with, and which are you still learning?", "How do you read a drawing or spec when something doesn’t match?", "Why this trade, and where do you want to be after your apprenticeship?"],
    tech: ["Walk me through a project you built: the problem, your choices, and what you’d change.", "How do you debug something you’ve never seen before?", "Tell me about a time you explained something technical to a non-technical person.", "How do you keep code or systems secure?", "What did you learn most recently, and how?"],
    business: ["Tell me about a time you improved a process.", "How do you handle competing deadlines from different people?", "Describe a time you caught an error in numbers or a document.", "How would you handle a difficult customer or client?", "Which tools (spreadsheets, CRM, scheduling) do you use, and for what?"],
    creative: ["Walk me through one portfolio piece from brief to final.", "How do you take critical feedback?", "Tell me about working to a tight deadline.", "How do you keep a brand’s voice consistent?", "How do you handle usage rights for music, fonts and images?"],
    service: ["Tell me about a time you turned around an unhappy customer.", "How do you stay calm and fast during a rush?", "Describe how you handle cash or inventory accurately.", "What does great service mean to you?", "Tell me about working as part of a team on a busy shift."],
    public: ["Why public service?", "Tell me about a time you followed a rule you disagreed with.", "How do you stay calm in a tense situation?", "Describe a time you helped someone who didn’t speak your language well.", "How do you handle confidential information?"],
    transport: ["How do you plan a route and handle delays?", "Walk me through your pre-trip safety check.", "Tell me about handling a delivery problem with a customer.", "How do you keep accurate logs and paperwork?", "What does safe driving mean to you on a long shift?"],
    education: ["How do you handle a student who’s falling behind?", "Tell me about a lesson that didn’t go well and what you changed.", "How do you work with parents or guardians?", "How do you keep a classroom or group on track?", "How do you adapt for different learning needs?"]
  };
  var GRP = { "29": "health", "31": "health", "47": "trades", "49": "trades", "51": "trades", "15": "tech", "17": "tech", "19": "tech", "11": "business", "13": "business", "43": "business", "27": "creative", "35": "service", "37": "service", "39": "service", "41": "service", "33": "public", "21": "public", "23": "public", "53": "transport", "25": "education", "45": "trades", "55": "public" };
  function prepPanel(u) {
    var job = (u.profile || {}).job || u.saved[0] || null, j = job ? BY[String(job.c || "").split("+")[0]] : null, key = j ? GRP[j.g] || "business" : "business";
    var w = j && j.w ? "$" + Math.round(j.w).toLocaleString("en-US") : null;
    return '<h2>Interview prep &amp; pay scripts</h2><p class="sub">For <strong>' + esc(job ? job.t : "your target job") + '</strong>. <a href="' + href("account/profile") + '">Change job</a></p>' +
      '<details class="det9" open><summary>Interview question pack (' + key + ')</summary><ol>' + PACKS[key].map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("") + "</ol>" +
      '<p class="cite">Common questions for every job: “Tell me about yourself” (60 seconds: now, before, next), “Why this job?”, “What’s a weakness you’re working on?”, and always bring two questions of your own (for example: “What does a great first 90 days look like?”).</p></details>' +
      '<details class="det9"><summary>STAR answer builder</summary><form class="star9" data-star><p class="cite">STAR = Situation, Task, Action, Result. Keep it to about 90 seconds and make the Action the longest part.</p>' +
      ["Situation", "Task", "Action", "Result"].map(function (k) { return '<label class="fl9"><span>' + k + '</span><textarea name="' + k[0] + '" rows="2" maxlength="400"></textarea></label>'; }).join("") + '<p class="row9"><button type="button" class="btn btn-ghost btn-sm" data-starcopy>Copy my answer</button></p></form></details>' +
      '<details class="det9"><summary>Salary negotiation scripts</summary>' +
      (w ? '<p class="cite">Reference point: the national median annual wage for ' + esc(j.t) + " is <strong>" + w + "</strong> (BLS, May 2025). It’s a national estimate, not a promise; pay varies by state, employer and experience.</p>" : '<p class="cite">BLS doesn’t publish an annual median for this job; use local postings and the employer’s pay range.</p>') +
      '<div class="script9"><h4>When they ask your salary expectation</h4><p>“I’m focused on finding the right fit. Based on the role and what I’m seeing for similar positions' + (w ? ", including a national median around " + w : "") + ', I’m looking for a range of [your range]. Is that within your budget for this role?”</p><button type="button" class="btn btn-ghost btn-sm" data-copyscript>Copy</button></div>' +
      '<div class="script9"><h4>Asking for more after an offer</h4><p>“Thank you, I’m excited about this offer. Given [specific skill, certification or experience], I was hoping for [number]. Is there flexibility on the base pay?”</p><button type="button" class="btn btn-ghost btn-sm" data-copyscript>Copy</button></div>' +
      '<div class="script9"><h4>Asking for time to decide</h4><p>“I appreciate the offer. Could I have until [day] to review the details and get back to you?”</p><button type="button" class="btn btn-ghost btn-sm" data-copyscript>Copy</button></div>' +
      '<div class="script9"><h4>If pay is fixed: ask about the rest</h4><p>“I understand the base is set. Could we talk about [sign-on, schedule, training budget, certification costs, start date or a review in 6 months]?”</p><button type="button" class="btn btn-ghost btn-sm" data-copyscript>Copy</button></div>' +
      '<p class="cite">Templates for your own use, not legal advice. In many states employers may not ask about your salary history; check your state labor department.</p></details>';
  }
  function remindersPanel(u) {
    if (window.SR_REMINDERS) {
      return '<div class="pan9-head"><h2>Renewal Radar — Licenses &amp; Certifications</h2><a class="btn btn-sm btn-ghost" href="' + href("reminders") + '">Open full-screen Renewal Radar ↗</a></div>' +
        (LCH.reminderEmails === true ? '<label class="sw9 rem38-mail"><input type="checkbox" data-remail' + (u.reminderEmails ? " checked" : "") + '> <span><strong>Also email me</strong> when each renewal is coming up (at your earliest alert and the day before). Informational only; unsubscribe in one click.</span></label>' : "") +
        '<p class="cite">Use <strong>Add to calendar</strong> to put every renewal date in Google, Apple or Outlook Calendar. <a href="/api/account/reminders.ics">Download all reminders (.ics)</a></p>' +
        '<div id="acct-reminders-mount"></div>';
    }
    var today = Date.now();
    var list = (u.reminders || []).slice().sort(function (a, b) { return a.d.localeCompare(b.d); });
    return '<h2>Certification &amp; license reminders</h2><p class="sub">Add a renewal or exam date and how early you want the reminder. Save each one to your calendar so your phone reminds you.</p>' +
      '<form class="row9" data-remadd><label class="visually-hidden" for="rem-n">Certification</label><input id="rem-n" name="n" required maxlength="80" placeholder="e.g. Driver\'s license, fishing tag, BLS CPR" list="rem-sugg"><datalist id="rem-sugg">' + suggestCerts(u) + '</datalist><label class="visually-hidden" for="rem-d">Date</label><input id="rem-d" name="d" type="date" required><label class="visually-hidden" for="rem-l">Remind me</label><select id="rem-l" name="l"><option value="7">7 days before</option><option value="30" selected>30 days before</option><option value="60">60 days before</option><option value="90">90 days before</option></select><button class="btn btn-sm">Add</button></form>' +
      (list.length ? '<ul class="rm9">' + list.map(function (r) { var days = Math.ceil((new Date(r.d + "T12:00:00") - today) / 864e5); return '<li class="glow9' + (days <= r.l ? " is-due" : "") + '"><div><strong>' + esc(r.n) + "</strong><small>" + fmtDate(new Date(r.d + "T12:00:00")) + " · reminder " + r.l + ' days before</small></div><em>' + (days < 0 ? "Past due" : days + " days left") + '</em><button type="button" class="link-btn" data-remdel="' + r.id + '">Remove</button></li>'; }).join("") + "</ul>" : '<p class="empty9">No reminders yet.</p>') +
      '<p class="cite">Always check the issuer’s official renewal page; rules and grace periods differ.</p>';
  }
  function suggestCerts(u) {
    var C = window.SR_CERTS; if (!C) return ""; var out = {};
    (u.saved || []).forEach(function (s) { String(s.c || "").split("+").forEach(function (cc) { var b = C.by && C.by[cc]; if (b && b.l) b.l.slice(0, 6).forEach(function (p) { var c = C.cert[p[0]]; if (c) out[c.n] = 1; }); }); });
    return Object.keys(out).slice(0, 20).map(function (n) { return '<option value="' + esc(n) + '">'; }).join("");
  }
  function planPanel(u, plus) {
    var p = A.plan();
    if (!plus) return '<h2>Your plan: Core</h2><p class="sub">Core includes roadmaps, the readiness checklist, 1 job alert, 1 saved resume and the referral program.</p><div class="box9"><h3>SkillReceipt Plus · ' + esc(PAY.plusPriceLabel || "$2.99/mo") + ' <small class="cite">' + esc(PAY.plusPriceNote || "") + '</small></h3><p>Every Make Money guide, unlimited job alerts, interview and pay prep, the application tracker, reminders and unlimited resumes.</p><a class="btn" href="' + href("pricing") + '">See Plus</a></div>' + (p.endedAt ? '<p class="cite">Your Plus access ended ' + fmtDate(p.endedAt) + ".</p>" : "");
    if (p.billing === "referral") { /* v40: free Plus earned through referrals, nothing billed */
      return '<h2>Your plan: Plus (referral reward)</h2><p class="cite">Free Plus you earned by referring friends. Nothing is charged for this time.</p>' +
        '<ul class="recap9"><li><span>Price</span><strong>Free (referral reward)</strong></li><li><span>' + (p.renews ? "Free Plus through" : "Length") + "</span><strong>" + (p.renews ? fmtDate(p.renews) : "For life, as described in the Referral Terms") + "</strong></li></ul>" +
        '<p class="row9"><a class="btn btn-ghost" href="' + href("referral-terms") + '">Referral Terms</a> <a class="btn btn-ghost" href="' + href("pricing") + '">See plans</a></p>' +
        (p.renews ? '<p class="cite">When it ends you go back to Free automatically. No card is on file for this reward.</p>' : "");
    }
    var canceled = p.status === "canceled", oneTime = p.billing === "annual" || p.billing === "pass" || p.status === "one_time";
    var yearly = p.billing === "yearly";
    var PMN = { card: "Debit or credit card", applepay: "Apple Pay", googlepay: "Google Pay", paypal: "PayPal", venmo: "Venmo", cashapp: "Cash App Pay", link: "Link", paylater: "Pay Later (Klarna / Affirm / Afterpay)", stripe: "Stripe checkout" }, pm = p.method || (STRIPE_MODE ? "stripe" : "card");
    var via = (pm === "paypal" || pm === "venmo") ? " (via PayPal)" : (STRIPE_MODE || pm === "stripe" ? " (via Stripe)" : "");
    var portal = stripePortal();
    var priceLabel = oneTime ? "$29.99 / year (one-time pass)" : (yearly ? (PAY.yearlyPriceLabel || "$29.99/yr") : (PAY.plusPriceLabel || "$2.99/mo"));
    var statusLabel = canceled ? "Canceled — no more charges" : oneTime ? "Active 1-Year Pass (no auto-renewal)" : yearly ? "Active, renews yearly until you cancel" : "Active, renews monthly until you cancel";
    var manage = portal ? '<a class="btn" href="' + esc(portal) + '" target="_blank" rel="noopener noreferrer">Manage billing in Stripe</a>' : "";
    return '<h2>Your plan: Plus</h2>' + (p.serverVerified ? '<p class="cite">Verified via Stripe for <strong>' + esc(p.email || "") + '</strong>.</p>' : p.demo ? '<p class="demo9">This browser still has a local Plus flag (demo, no charge). A real Stripe payment is managed separately in the customer portal — this site cannot turn Plus on or off from a payment by itself.</p>' : p.subscriptionId ? '<p class="cite">Plan ID · ' + esc(p.subscriptionId) + "</p>" : "") +
      (STRIPE_MODE ? '<p class="cite">Paid subscriptions and the 1-Year Pass are billed by Stripe. Use the customer portal to update your card, download invoices, or cancel. Enter the email you used at checkout; Stripe emails you a login link.</p>' : "") +
      '<ul class="recap9"><li><span>Price</span><strong>' + esc(priceLabel) + '</strong></li><li><span>Paid with</span><strong data-pmname>' + esc(PMN[pm] || "Card") + (p.cardHint ? " · " + esc(p.cardHint) : "") + (via ? " <small>" + via + "</small>" : "") + "</strong></li><li><span>Started</span><strong>" + fmtDate(p.since) + "</strong></li><li><span>" + (canceled || oneTime ? "Plus ends" : "Renews") + "</span><strong>" + fmtDate(canceled ? p.endsAt : p.renews) + "</strong></li><li><span>Status</span><strong>" + statusLabel + "</strong></li></ul>" +
      (canceled ? '<div class="box9 ok9"><h3>Plus is canceled</h3><p>Confirmation <strong>' + esc((u.cancellations || []).slice(-1)[0] ? u.cancellations.slice(-1)[0].confirmation : "") + "</strong>. You keep Plus until " + fmtDate(p.endsAt) + ". " + (AU.isDemo ? "In production we also email this confirmation." : "We emailed you a confirmation.") + '</p><button type="button" class="btn btn-ghost btn-sm" data-resume>Keep Plus after all</button> <button type="button" class="link-btn" data-endnow>End Plus now (demo)</button></div>' :
        '<p class="row9">' + manage + (p.demo && !STRIPE_MODE ? '<button type="button" class="btn btn-ghost" data-cancel1>' + (oneTime ? "End 1-Year Pass" : "Cancel Plus") + '</button><button type="button" class="link-btn" data-pmchange>Change payment method (demo)</button>' : STRIPE_MODE ? '<a class="btn btn-ghost" href="' + href("pricing") + '">See plans</a>' : '<button type="button" class="btn btn-ghost" data-cancel1>' + (oneTime ? "End 1-Year Pass" : "Cancel Plus") + '</button>' + (pm === "paypal" && PP.manageUrl ? '<a class="link-btn" href="' + esc(PP.manageUrl) + '" target="_blank" rel="noopener noreferrer">Manage in PayPal ↗</a>' : "")) + '</p><p class="cite">' + (STRIPE_MODE ? "Cancel online in the Stripe customer portal. Future charges stop and you keep Plus until the end of the period you paid for." : "Cancel online any time in two clicks. Future charges stop and you keep Plus until the end of the period you paid for.") + ' <a href="' + href("subscription-terms") + '">Subscription terms</a> · <a href="' + href("refunds") + '">Refunds</a></p>');
  }

  /* ---------- panel behaviour ---------- */
  function bindPanel(t, u, plus) {
    var m = host.querySelector(".acct9-main");
    m.querySelectorAll("[data-goto]").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-goto"); render(); }; });
    H.renderPrivacyBadges();
    if (t === "roadmaps") {
      m.querySelectorAll("[data-unsave]").forEach(function (b) { b.onclick = function () { var i = +b.getAttribute("data-unsave"); A.update(function (x) { x.saved.splice(i, 1); }); render(); }; });
      var rf = m.querySelector("[data-req]"); if (rf) rf.onsubmit = function (e) { e.preventDefault(); A.update(function (x) { x.requests = (x.requests || []).concat([{ t: rf.t.value.trim(), ts: Date.now(), priority: plus }]); }); H.toast("Request saved" + (plus ? " with Plus priority." : ".")); render(); };
    }
    if (t === "alerts") {
      var f = m.querySelector("[data-alerts]");
      var jp = m.querySelector("#al9-jp"); if (jp) window.SR9_JOBPICKER(jp, function (it) { A.update(function (x) { if (!x.alerts.roles.some(function (r) { return r.c === it.c && r.v === it.v; })) x.alerts.roles.push({ c: it.c, v: it.v, t: it.t }); }); render(); }, "Add a role to watch");
      m.querySelectorAll("[data-rmrole]").forEach(function (b) { b.onclick = function () { var i = +b.getAttribute("data-rmrole"); A.update(function (x) { x.alerts.roles.splice(i, 1); }); render(); }; });
      function syncConsentFreq() {
        var fr = f.querySelector("[name=freq]:checked");
        var daily = fr && fr.value === "daily";
        var el = f.querySelector("[data-consent-freq]");
        if (el) el.textContent = daily ? "Up to one email a day." : "About one email a week.";
      }
      f.querySelectorAll("[name=freq]").forEach(function (r) { r.onchange = syncConsentFreq; });
      f.onsubmit = function (e) {
        e.preventDefault();
        var want = f.consent.checked;
        A.update(function (x) {
          var a = x.alerts; a.locations = f.locs.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, plus ? 20 : 1);
          var fr = f.querySelector("[name=freq]:checked"); a.freq = fr ? fr.value : "weekly"; a.interns = plus && f.interns.checked;
          if (!want) { a.status = "off"; a.unsubscribed = Date.now(); }
          else if (a.status === "off") { a.status = "pending"; a.requested = Date.now(); x.emailConsent = { ts: new Date().toISOString(), text: "Email me these job alerts. " + (a.freq === "daily" ? "Up to one email a day." : "About one email a week.") + " Unsubscribe anytime.", method: "account alerts form" }; }
        });
        H.toast(want ? (A.user().alerts.status === "pending" ? (AU.isDemo ? "Saved. Check your email to confirm (demo: use the Confirm button)." : "Saved. Check your email and open the link to turn alerts on.") : "Preferences saved.") : "Saved. You’re unsubscribed from job alerts.");
        render();
      };
      var c = m.querySelector("[data-confirm]"); if (c) c.onclick = function () { A.update(function (x) { x.alerts.status = "confirmed"; x.alerts.confirmed = Date.now(); }); H.toast("Email confirmed (demo). Alerts are on."); render(); };
      var un = m.querySelector("[data-unsub]"); if (un) un.onclick = function () { A.update(function (x) { x.alerts.status = "off"; x.alerts.unsubscribed = Date.now(); x.news = {}; }); H.toast("Unsubscribed from job alerts."); render(); };
      m.querySelector("[data-sample]").onclick = function () {
        var fr = f.querySelector("[name=freq]:checked");
        var daily = fr && fr.value === "daily";
        var title = daily ? "Sample daily digest (example data)" : "Sample weekly digest (example data)";
        var html = window.SR_EMAIL_SAMPLE || "<p>Sample not loaded.</p>";
        if (daily) html = html.replace(/weekly digest/g, "daily digest").replace(/Weekly digest/g, "Daily digest").replace("your week for", "new openings for");
        var d = H.modal("m-digest", title, '<p class="cite">This is the email template with <strong>example data only</strong>. Daily alerts use the same layout (up to one email a day); weekly alerts are about one email a week. Merge fields like {{first_name}} are filled in by the sending service. Nothing is sent from this preview.</p><iframe class="digest9" title="Sample digest email" sandbox=""></iframe>', true);
        d.querySelector("iframe").srcdoc = html; H.openModal("m-digest");
      };
    }
    if (t === "resumes") {
      var sf = m.querySelector("[data-saveres]"); if (sf) sf.onsubmit = function (e) { e.preventDefault(); var doc = A.get("sr_builder_doc_v1", null); if (!doc) return; A.update(function (x) { x.resumes = (x.resumes || []).concat([{ n: sf.n.value.trim(), ts: Date.now(), doc: doc }]); }); H.toast("Resume version saved."); render(); };
      m.querySelectorAll("[data-resdel]").forEach(function (b) { b.onclick = function () { var i = +b.getAttribute("data-resdel"); if (!confirm("Delete this saved version? This can’t be undone.")) return; A.update(function (x) { x.resumes.splice(i, 1); }); H.toast("Version deleted."); render(); }; });
      function toBuilder(i, extra) { var r = u.resumes[i]; if (!r || !r.doc) return; var d = JSON.parse(JSON.stringify(r.doc)); d.isSample = false; d.id = "mine"; try { localStorage.setItem("sr_builder_doc_v1", JSON.stringify(d)); localStorage.setItem("sr_builder_current_v1", "mine"); } catch (e) {} location.href = href("resume-builder/p=mine" + (extra || "")); }
      m.querySelectorAll("[data-resopen]").forEach(function (b) { b.onclick = function () { toBuilder(+b.getAttribute("data-resopen")); }; });
      m.querySelectorAll("[data-respdf]").forEach(function (b) { b.onclick = function () { H.toast("Generating PDF download…"); toBuilder(+b.getAttribute("data-respdf"), "&pdf=1"); }; });
      m.querySelectorAll("[data-newres]").forEach(function (a) { a.onclick = function (e) { var doc = A.get("sr_builder_doc_v1", null); var saved = (u.resumes || []).some(function (r) { return JSON.stringify(r.doc) === JSON.stringify(doc); }); if (doc && !saved && !doc.fromSample && !confirm("Start a blank resume? Your current draft in the builder hasn’t been saved as a version and will be replaced.")) { e.preventDefault(); return; } try { localStorage.removeItem("sr_builder_doc_v1"); localStorage.setItem("sr_builder_current_v1", "mine"); } catch (x) {} }; });
    }
    if (t === "tracker") { var trm = m.querySelector("[data-remail]"); if (trm) trm.onchange = function () { var on = trm.checked; A.update(function (x) { x.reminderEmails = on; }); H.toast(on ? "Follow-up and reminder emails on." : "Follow-up and reminder emails off."); }; }
    if (t === "tracker" && m.querySelector("[data-trkadd]")) {
      var af = m.querySelector("[data-trkadd]"); af.onsubmit = function (e) { e.preventDefault(); var url = af.u.value.trim(); if (url && !/^https?:\/\//i.test(url)) url = ""; A.update(function (x) { x.tracker = (x.tracker || []).concat([{ id: A.rid(4), t: af.t.value.trim(), c: af.c.value.trim(), u: url, s: "saved", ts: Date.now() }]); }); render(); };
      var ORDER = ["saved", "applied", "interview", "offer"];
      function move(id, to) { A.update(function (x) { x.tracker.forEach(function (c) { if (c.id === id) c.s = to; }); }); render(); }
      m.querySelectorAll(".kan9-card").forEach(function (card) {
        var id = card.getAttribute("data-id");
        card.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", id); card.classList.add("drag"); });
        card.addEventListener("dragend", function () { card.classList.remove("drag"); });
        card.querySelectorAll("[data-mv]").forEach(function (b) { b.onclick = function () { var c = u.tracker.filter(function (x) { return x.id === id; })[0]; var i = ORDER.indexOf(c.s) + +b.getAttribute("data-mv"); move(id, ORDER[Math.max(0, Math.min(3, i))]); }; });
        card.querySelector("[data-del]").onclick = function () { A.update(function (x) { x.tracker = x.tracker.filter(function (c) { return c.id !== id; }); }); render(); };
        var fu = card.querySelector("[data-fu]"); /* v38: follow-up date (YYYY-MM-DD) */
        if (fu) { fu.onchange = function () { var v = /^\d{4}-\d{2}-\d{2}$/.test(fu.value) ? fu.value : ""; A.update(function (x) { x.tracker.forEach(function (c) { if (c.id === id) { if (v) c.f = v; else delete c.f; } }); }); H.toast(v ? "Follow-up date saved." : "Follow-up date cleared."); };
          ["mousedown", "dragstart"].forEach(function (ev) { fu.addEventListener(ev, function (e) { e.stopPropagation(); }); }); }
      });
      m.querySelectorAll(".kan9-col").forEach(function (col) {
        col.addEventListener("dragover", function (e) { e.preventDefault(); col.classList.add("over"); });
        col.addEventListener("dragleave", function () { col.classList.remove("over"); });
        col.addEventListener("drop", function (e) { e.preventDefault(); col.classList.remove("over"); move(e.dataTransfer.getData("text/plain"), col.getAttribute("data-col")); });
      });
    }
    if (t === "prep") {
      m.querySelectorAll("[data-copyscript]").forEach(function (b) { b.onclick = function () { H.copy(b.previousElementSibling.textContent); H.toast("Script copied."); }; });
      var sc = m.querySelector("[data-starcopy]"); if (sc) sc.onclick = function () { var f2 = m.querySelector("[data-star]"); H.copy(["S", "T", "A", "R"].map(function (k) { return f2[k].value.trim(); }).filter(Boolean).join(" ")); H.toast("Answer copied."); };
    }
    if (t === "reminders") {
      var rem38 = m.querySelector("[data-remail]"); /* v38: optional reminder emails (shown only when launch.reminderEmails is true) */
      if (rem38) rem38.onchange = function () { var on = rem38.checked; A.update(function (x) { x.reminderEmails = on; }); H.toast(on ? "Reminder emails on." : "Reminder emails off."); };
      var rmHost = m.querySelector("#acct-reminders-mount");
      if (rmHost && window.SR_REMINDERS) {
        window.SR_REMINDERS.mount(rmHost, { compact: true });
      } else if (m.querySelector("[data-remadd]")) {
        var rf2 = m.querySelector("[data-remadd]"); rf2.onsubmit = function (e) { e.preventDefault(); A.update(function (x) { x.reminders = (x.reminders || []).concat([{ id: A.rid(4), n: rf2.n.value.trim(), d: rf2.d.value, l: +rf2.l.value }]); }); H.toast("Reminder added."); render(); };
        m.querySelectorAll("[data-remdel]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-remdel"); A.update(function (x) { x.reminders = x.reminders.filter(function (r) { return r.id !== id; }); }); render(); }; });
      }
    }
    if (t === "refer" && window.SR9_REFDASH) window.SR9_REFDASH(m.querySelector("#ref9-dash"));
    if (t === "plan") {
      var c1 = m.querySelector("[data-cancel1]");
      if (c1) c1.onclick = function () { /* click 1 of 2 */
        var portal = stripePortal();
        if (STRIPE_MODE && portal && !(A.plan() || {}).demo) {
          var d0 = H.modal("m-cancel", "Manage or cancel in Stripe", '<p>Paid SkillReceipt Plus plans are billed by Stripe. To cancel, update your card, or download invoices, open the Stripe customer portal. Enter the email you used at checkout; Stripe emails a login link. Cancelling stops future charges; you keep Plus until the end of the period you already paid for.</p><p class="mod-actions"><a class="btn" href="' + esc(portal) + '" target="_blank" rel="noopener noreferrer">Open billing portal</a><button type="button" class="btn btn-ghost" data-close>Close</button></p>');
          H.openModal("m-cancel");
          return;
        }
        var pMethod = (A.plan() || {}).method || "card"; var pName = ({ card: "card", applepay: "Apple Pay", googlepay: "Google Pay", paypal: "PayPal", venmo: "Venmo", cashapp: "Cash App Pay", link: "Link", paylater: "Pay Later" })[pMethod] || "saved payment method"; var d = H.modal("m-cancel", "Cancel Plus?", '<p>We stop future charges to your ' + esc(pName) + '. You keep Plus until <strong>' + fmtDate(A.plan().renews) + "</strong>. Your account and saved data stay.</p><p class=\"mod-actions\"><button type=\"button\" class=\"btn btn-danger\" data-cancel2>Confirm cancel</button><button type=\"button\" class=\"btn btn-ghost\" data-close>Keep Plus</button></p>");
        d.querySelector("[data-cancel2]").onclick = function () { /* click 2 of 2 */
          var b2 = this, sub = (A.plan() || {}).subscriptionId;
          var live = PAY.mode === "paypal" && PP.cancelEndpoint && !(A.plan() || {}).demo;
          if (!live) { A.cancelPlus(); d.close(); H.toast("Plus canceled. No more charges."); render(); return; }
          b2.disabled = true; b2.textContent = "Canceling…";
          AU.accessToken().then(function (tok) {
            return fetch(PP.cancelEndpoint, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}), body: JSON.stringify({ subscriptionID: sub, reason: "Canceled by member in SkillReceipt account" }) });
          }).then(function (r) { if (!r.ok) throw new Error("cancel failed"); return r.json().catch(function () { return {}; }); })
            .then(function (j) { if (j && j.plan) A.setPlanFromServer(j); A.cancelPlus(); d.close(); H.toast("Plus canceled in PayPal. No more charges."); render(); })
            .catch(function () {
              b2.disabled = false; b2.textContent = "Confirm cancel";
              var e2 = d.querySelector(".cancel9-err"); if (!e2) { e2 = document.createElement("p"); e2.className = "auth9-err cancel9-err"; e2.setAttribute("role", "alert"); b2.parentNode.parentNode.insertBefore(e2, b2.parentNode); }
              e2.innerHTML = "We couldn’t reach PayPal just now. Try again, or cancel directly in PayPal: <a href=\"" + esc(PP.manageUrl || "https://www.paypal.com/myaccount/autopay/") + "\" target=\"_blank\" rel=\"noopener noreferrer\">PayPal → Settings → Payments → Manage automatic payments</a> → SkillReceipt → Cancel. Either way, you keep Plus until the end of the month you paid for.";
            });
        };
        H.openModal("m-cancel");
      };
      var pmc = m.querySelector("[data-pmchange]"); if (pmc) pmc.onclick = function () {
        var portalPm = stripePortal();
        if (STRIPE_MODE && portalPm) { location.href = portalPm; return; }
        var M = (PAY.methods || {}), oneTime = A.plan().billing === "annual" || A.plan().billing === "pass" || A.plan().status === "one_time";
        var L = [["card", "Debit or credit card"], ["applepay", "Apple Pay"], ["googlepay", "Google Pay"], ["paypal", "PayPal"], ["venmo", "Venmo"], ["cashapp", "Cash App Pay"], ["link", "Link"]].concat(oneTime ? [["paylater", "Pay Later (Klarna / Affirm / Afterpay)"]] : []).filter(function (x) { return !M[x[0]] || M[x[0]].on; }), cur = A.plan().method || "card";
        var d = H.modal("m-pm13", "Change payment method", '<p>Pick how your Plus plan is billed.</p><div class="pm13-opts">' + L.map(function (x) { return '<label class="pm13-opt' + (x[0] === cur ? " is-on" : "") + '"><input type="radio" name="pmc" value="' + x[0] + '"' + (x[0] === cur ? " checked" : "") + '><span class="pm13-txt"><strong>' + x[1] + "</strong></span></label>"; }).join("") + '</div><p class="mod-actions"><button type="button" class="btn" data-pmsave>Save (demo)</button><button type="button" class="btn btn-ghost" data-close>Cancel</button></p>'); H.openModal("m-pm13");
        d.querySelector("[data-pmsave]").onclick = function () { var v = (d.querySelector("input[name=pmc]:checked") || {}).value || cur; A.update(function (x) { x.plan.method = v; x.plan.rail = (M[v] && M[v].rail) || "stripe"; x.plan.cardHint = v === "card" ? "Visa ending 4242 (demo)" : ""; }); if (d.close) d.close(); H.toast("Payment method updated (demo)."); render(); };
      };
      var r = m.querySelector("[data-resume]"); if (r) r.onclick = function () { A.resumePlus(); H.toast("Plus will keep renewing."); render(); };
      var en = m.querySelector("[data-endnow]"); if (en) en.onclick = function () { A.endPlusNow(); render(); };
    }
    if (t === "privacy") {
      m.querySelector("[data-export]").onclick = function () { if (AU.passwordless) { location.href = ((CFG.auth || {}).accountsApi || "/api/account").replace(/\/+$/, "") + "/export"; return; } dl("skillreceipt-my-data.json", A.exportData()); };
      var oo = m.querySelector("[data-optout]"); if (oo) oo.onchange = function () { A.update(function (x) { x.privacy = x.privacy || {}; x.privacy.optOut = oo.checked; }); var c = H.consent() || { essential: true }; c.saleShare = oo.checked ? "opted_out" : "default"; A.set("sr_consent", c); H.renderPrivacyBadges(); H.toast("Saved."); };
      m.querySelector("[data-delete]").onclick = function () {
        if (A.isPlus() && A.plan().status !== "canceled") { H.toast("Cancel Plus first (Plan tab)."); return; }
        var d = H.modal("m-del", "Delete your account?", "<p>This removes your account, saved roadmaps, resumes, alerts and referral link" + (AU.isDemo ? " from this browser" : "") + ". It can’t be undone.</p><p class=\"mod-actions\"><button type=\"button\" class=\"btn btn-danger\" data-delyes>Delete my account</button><button type=\"button\" class=\"btn btn-ghost\" data-close>Keep it</button></p>");
        d.querySelector("[data-delyes]").onclick = function () { AU.deleteAccount().then(function () { d.close(); H.toast("Account deleted."); tab = "overview"; render(); }).catch(function (x) { H.toast(x.message || "Couldn’t delete the account. Try again."); }); };
        H.openModal("m-del");
      };
    }
    if (t === "profile") {
      var pf = m.querySelector("[data-profile]"), picked = null;
      window.SR9_JOBPICKER(m.querySelector("#prof9-jp"), function (it) { picked = { c: it.c, v: it.v, t: it.t }; });
      pf.onsubmit = function (e) { e.preventDefault(); A.update(function (x) { x.name = pf.name.value.trim() || x.name; x.profile = x.profile || {}; x.profile.path = pf.path.value; x.profile.loc = pf.loc.value.trim(); if (picked) x.profile.job = picked; }); H.toast("Profile saved."); render(); };
    }
  }
  function dl(name, text) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400); }
  window.addEventListener("sr:auth", function () { render(); });
  window.addEventListener("sr:route", function (e) { if (String(e.detail).indexOf("account") === 0) { var s = H.sub(); if (s) tab = s; render(); } });
  render();
})();
