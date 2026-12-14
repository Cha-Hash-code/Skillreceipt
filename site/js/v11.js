/* SkillReceipt v11: "Didn't find your job?" suggestions (form, banners, owner queue, report + thank-you templates),
   synonym search shared by Work for yourself and Make money, and the referral rewards engine (3 sign-ups = 1 month
   of Plus, 10 paid Plus members = Plus for life).
   Demo mode stores everything in this browser. Nothing here sends real email: every report is reviewed by staff and
   sent by a person from the owner queue (see handoff/SUGGESTIONS_SETUP.md). */
(function () {
  var H = window.SR9, A = window.SRAcct, AU = window.SRAuth; if (!H || !A) return;
  var esc = H.esc, href = H.href, CFG = window.SR_CONFIG || {}, SINGLE = !!window.SR_SINGLE;
  var SC = CFG.suggestions || {}, RC = CFG.referrals || {}, LCH = CFG.launch || {};
  var PUB_SUG = LCH.publicSuggestions !== false;
  var KEY = "sr_suggestions_v1", CONSENT_V = "suggest-2026-11-23";
  function now() { return Date.now(); }
  function fmt(t) { return t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function list() { return A.get(KEY, []) || []; }
  function save(l) { A.set(KEY, l); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || "").trim()); }

  /* ======================================================================== search with synonyms */
  var SYN = [
    ["truck", "trucking", "trucker", "driver", "driving", "cdl", "owner-operator", "owner operator", "freight", "hauling", "haul", "semi", "18-wheeler", "dispatch"],
    ["courier", "delivery", "deliver", "deliveries", "medical courier", "lab courier", "specimen", "errand"],
    ["nurse", "nursing", "rn", "lpn", "cna", "prn", "per diem", "healthcare", "medical", "health", "clinical"],
    ["electrician", "electrical", "wiring", "electric"],
    ["plumber", "plumbing", "pipes", "pipefitter"],
    ["hvac", "heating", "air conditioning", "cooling", "refrigeration", "furnace"],
    ["contractor", "subcontractor", "subcontract", "1099", "independent", "freelance", "freelancer", "self-employed", "self employed", "own business", "sole proprietor", "gig"],
    ["handyman", "repair", "repairs", "fix", "maintenance"],
    ["clean", "cleaning", "cleaner", "janitorial", "maid", "housekeeping", "pressure washing"],
    ["pet", "pets", "dog", "dogs", "animal", "walker", "pet sitting", "grooming"],
    ["write", "writing", "writer", "copywriting", "copywriter", "content", "blog", "blogging"],
    ["video", "youtube", "film", "filming", "editing", "editor", "creator", "streaming", "tiktok"],
    ["photo", "photos", "photography", "photographer", "camera"],
    ["teach", "teaching", "tutor", "tutoring", "coach", "coaching", "lessons", "instructor"],
    ["sell", "selling", "seller", "resell", "reselling", "reseller", "ecommerce", "e-commerce", "online store", "shop", "store", "flipping", "flip"],
    ["rent", "rental", "rentals", "real estate", "property", "landlord", "short-term rental", "airbnb"],
    ["crypto", "bitcoin", "blockchain", "web3", "token", "nft"],
    ["invest", "investing", "investment", "stocks", "stock", "trading", "trader", "dividends"],
    ["drone", "drones", "uav", "uas", "part 107", "aerial"],
    ["tax", "taxes", "tax prep", "bookkeeping", "bookkeeper", "accounting", "accountant", "payroll"],
    ["design", "designer", "graphic", "graphics", "logo", "branding", "illustration"],
    ["code", "coding", "coder", "developer", "programming", "programmer", "software", "web", "website", "app", "apps"],
    ["food", "baking", "bake", "baker", "cottage", "catering", "cook", "cooking", "chef", "meal prep", "food truck"],
    ["lawn", "landscaping", "landscaper", "yard", "mowing", "gardening", "snow removal"],
    ["ride", "rideshare", "ride-share", "taxi", "chauffeur"],
    ["insurance", "adjuster", "claims", "agent"],
    ["notary", "signing agent", "loan signing", "notarize"],
    ["care", "caregiver", "caregiving", "babysitting", "babysitter", "childcare", "child care", "nanny", "elder care", "home care"],
    ["beauty", "hair", "barber", "stylist", "nails", "cosmetology", "makeup", "esthetician", "lashes"],
    ["fitness", "personal trainer", "trainer", "gym", "yoga", "workout"],
    ["move", "moving", "mover", "movers", "junk removal", "junk"],
    ["construction", "builder", "carpenter", "carpentry", "framing", "remodel", "remodeling", "drywall", "roofing", "roofer"],
    ["paint", "painter", "painting"],
    ["music", "musician", "dj", "singer", "audio", "podcast", "podcasting", "voiceover", "voice over"],
    ["virtual assistant", "va", "admin", "assistant", "data entry", "transcription"],
    ["translate", "translation", "translator", "interpreter", "interpreting", "language"],
    ["survey", "surveys", "testing", "user testing", "micro tasks", "microtasks", "research study"],
    ["weld", "welder", "welding", "fabrication"],
    ["mechanic", "auto", "car", "cars", "automotive", "detailing", "detail"],
    ["security", "guard", "bodyguard"],
    ["event", "events", "wedding", "planner", "party"],
    ["sew", "sewing", "tailor", "alterations", "crafts", "handmade", "crochet", "knit", "etsy"],
    ["farm", "farming", "garden", "produce", "eggs", "beekeeping"],
    ["money", "side hustle", "side gig", "extra income", "earn", "income"]
  ];
  var SYNMAP = {};
  SYN.forEach(function (g) { g.forEach(function (w) { SYNMAP[w] = (SYNMAP[w] || []).concat(g); }); });
  function norm(s) { return " " + String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9+\-]+/g, " ").replace(/\s+/g, " ").trim() + " "; }
  function stem(w) { return w.length > 4 ? w.replace(/(ings|ing|ers|er|es|s)$/, "") : w.replace(/s$/, ""); }
  function has(hay, w) {
    if (!w) return true;
    if (w.indexOf(" ") >= 0 || w.indexOf("-") >= 0) return hay.indexOf(" " + w) >= 0;
    if (w.length <= 3) return new RegExp(" " + w.replace(/[^a-z0-9]/g, "") + "(s|es)? ").test(hay);
    return hay.indexOf(" " + w) >= 0 || hay.indexOf(" " + stem(w)) >= 0;
  }
  /* Every word of the query (or one of its synonyms) must appear. Phrases in the synonym list count as one word. */
  function terms(q) {
    var t = norm(q).trim(); if (!t) return [];
    var out = [], words = t.split(" ");
    for (var i = 0; i < words.length; i++) {
      var two = words[i] + " " + (words[i + 1] || ""), three = two + " " + (words[i + 2] || "");
      if (SYNMAP[three.trim()] && words[i + 2]) { out.push(three.trim()); i += 2; continue; }
      if (SYNMAP[two.trim()] && words[i + 1]) { out.push(two.trim()); i += 1; continue; }
      if (/^(and|or|the|a|an|to|of|for|in|on|how|be|become|my|i|want)$/.test(words[i])) continue;
      out.push(words[i]);
    }
    return out;
  }
  function expand(w) { var s = SYNMAP[w] || SYNMAP[stem(w)] || []; return [w].concat(s.filter(function (x) { return x !== w; })); }
  function find(items, q, textOf) {
    var T = terms(q); if (!T.length) return items.slice();
    var scored = [];
    items.forEach(function (it, i) {
      var hay = norm(textOf(it)), title = norm(textOf(it, true)), score = 0, ok = true;
      T.forEach(function (w) {
        var ex = expand(w), hit = false;
        for (var k = 0; k < ex.length; k++) if (has(hay, ex[k])) { hit = true; score += (k === 0 ? 3 : 1) + (has(title, ex[k]) ? 3 : 0); break; }
        if (!hit) ok = false;
      });
      if (ok) scored.push({ it: it, s: score, i: i });
    });
    return scored.sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.it; });
  }
  window.SR_FIND = find;
  window.SR_FIND_TERMS = terms;

  /* ======================================================================== suggestion form */
  var ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>'
  };
  window.SR11_ICON = ICON;
  function formHtml(o) {
    var u = A.user() || {};
    var id = o.idp || "sg";
    return '<form class="sg11-form" data-sg-form novalidate>' +
      '<div class="sg11-grid"><label class="fl9"><span>Your name</span><input name="name" id="' + id + '-name" autocomplete="name" required maxlength="80" value="' + esc(o.name || u.name || "") + '"></label>' +
      '<label class="fl9"><span>Email for your free report</span><input name="email" id="' + id + '-email" type="email" autocomplete="email" required maxlength="120" value="' + esc(o.email || u.email || "") + '"></label></div>' +
      '<label class="fl9"><span>Job title you couldn’t find</span><input name="title" id="' + id + '-title" required maxlength="120" placeholder="e.g. Mobile phlebotomist, drone roof inspector" value="' + esc(o.title || "") + '"></label>' +
      '<label class="fl9"><span>Describe the job <small>(what they do, where, anything you already know)</small></span><textarea name="desc" id="' + id + '-desc" rows="4" required maxlength="2000" placeholder="What does this job involve? Is it in a certain state or industry? Is it something you’d do on your own or for a company?"></textarea></label>' +
      '<label class="sg11-hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>' +
      '<label class="ck9 sg11-consent"><input type="checkbox" name="consent" required> <span>Yes, email me the free report and a thank-you letter about this job at the address above. I can unsubscribe anytime. See the <a href="' + href("privacy") + '" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>' +
      '<p class="sg11-err" role="alert" hidden></p>' +
      '<p class="sg11-actions"><button class="btn sg11-send" type="submit">' + ICON.mail + ' Send my request</button><small>Free. No account needed.' + (AU && AU.isDemo ? " Preview: saved in this browser only; no email is sent." : "") + "</small></p></form>";
  }
  function doneHtml(s) {
    return '<div class="sg11-done" tabindex="-1"><div class="sg11-burst" aria-hidden="true">' + ICON.heart + '</div><h3>Thank you, ' + esc(s.name.split(" ")[0]) + '!</h3><p>We got your request for <strong>' + esc(s.title) + '</strong>. A person on our team researches it, checks the official sources and reviews the report before it goes out. Then we email it to <strong>' + esc(s.email) + '</strong>, free, with a thank-you letter.</p>' +
      '<ol class="sg11-next"><li><strong>Today</strong> Your request is in the queue (reference ' + esc(s.id) + ').</li><li><strong>Research</strong> Pay, licenses, training, steps and scams to avoid, from official sources.</li><li><strong>Review</strong> A person checks every line before anything is sent.</li><li><strong>Your inbox</strong> The full roadmap report, free.</li></ol>' +
      (AU && AU.isDemo ? '<p class="cite">Preview: saved in this browser only. No email is sent from the preview.</p>' : "") +
      '<p class="row9"><button type="button" class="btn btn-ghost btn-sm" data-sg-again>Suggest another job</button></p></div>';
  }
  function bindForm(root, o) {
    var f = root.querySelector("[data-sg-form]"); if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = f.querySelector(".sg11-err"), v = function (n) { return (f[n].value || "").trim(); };
      var miss = [];
      if (!v("name")) miss.push("your name"); if (!validEmail(v("email"))) miss.push("a valid email"); if (!v("title")) miss.push("the job title"); if (v("desc").length < 10) miss.push("a short description (10+ characters)");
      if (!f.consent.checked) miss.push("your OK to email you the report (checkbox)");
      if (miss.length) { err.hidden = false; err.textContent = "Please add " + miss.join(", ") + "."; var first = f.querySelector(":invalid") || (!f.consent.checked ? f.consent : null); if (first && first.focus) first.focus(); return; }
      if (v("website")) { root.innerHTML = doneHtml({ id: "SG-0", name: v("name"), title: v("title"), email: v("email") }); return; } /* bot honeypot: look successful, store nothing */
      var s = { id: "SG-" + A.rid(6).toUpperCase(), ts: now(), name: v("name"), email: v("email").toLowerCase(), title: v("title"), desc: v("desc"), from: (o && o.from) || H.pageId(), uid: (A.user() || {}).id || null,
        consent: { ts: new Date().toISOString(), version: CONSENT_V, text: "Email me the free report and a thank-you letter about this job. I can unsubscribe anytime." }, status: "new", notes: "", report: null, history: [{ ts: now(), a: "submitted" }] };
      var l = list(); l.unshift(s); save(l);
      if (!AU.isDemo && SC.endpoint) {
        fetch(SC.endpoint, { method: "POST", headers: { "Content-Type": "application/json", apikey: (CFG.auth || {}).supabaseAnonKey || "" }, body: JSON.stringify({ name: s.name, email: s.email, job_title: s.title, job_description: s.desc, consent_version: CONSENT_V, consent_text: s.consent.text, source: s.from }) }).catch(function () {});
      }
      root.innerHTML = doneHtml(s);
      var d = root.querySelector(".sg11-done"); if (d) d.focus();
      var again = root.querySelector("[data-sg-again]"); if (again) again.onclick = function () { root.innerHTML = formHtml({ idp: (o && o.idp) || "sg" }); bindForm(root, o); };
      window.dispatchEvent(new CustomEvent("sr:suggested", { detail: s }));
    });
  }
  function open(o) {
    o = o || {};
    var d = H.modal("m-suggest", "Didn’t find your job? Let us know", '<div class="sg11-modal"><div class="sg11-mhead"><div class="sg11-mart" aria-hidden="true">' + (window.SR_ILL ? '<img src="' + SR_ILL.img({ m: "envelope", s: "magnifier", seed: "suggest" }) + '" alt="" width="480" height="320">' : "") + '</div><div><p class="sg11-promise"><strong>Free full roadmap report</strong> for the job you’re missing, emailed to you with a thank-you letter. Every report is checked by a person before it’s sent.</p></div></div><div class="sg11-body" data-sg-body>' + formHtml({ title: o.title, idp: "sgm" }) + "</div></div>", true);
    d.classList.add("sr-modal-suggest");
    bindForm(d.querySelector("[data-sg-body]"), { from: o.from || H.pageId(), idp: "sgm" });
    H.openModal("m-suggest");
    setTimeout(function () { var i = d.querySelector(o.title ? "#sgm-desc" : "#sgm-title"); if (i && !(A.user() || {}).name && !o.title) i = d.querySelector("#sgm-name"); if (i) i.focus(); }, 80);
  }
  window.SR_SUGGEST = open;
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-suggest]"); if (!t) return;
    e.preventDefault(); if (window.SR9 && SR9.closeMenu) try { SR9.closeMenu(); } catch (x) {}
    open({ title: t.getAttribute("data-suggest-title") || "", from: t.getAttribute("data-suggest-from") || H.pageId() });
  });

  /* Big animated banner used on the homepage, at the bottom of job / independent / money pages and in no-result states */
  function box(q, from, variant) {
    return '<section class="sg11-banner' + (variant ? " sg11-v-" + variant : "") + '" aria-label="Suggest a missing job"><div class="sg11-orbs" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="sg11-b-art" aria-hidden="true"><span class="sg11-b-env">' + ICON.mail + '</span><span class="sg11-b-q">?</span></div>' +
      '<div class="sg11-b-copy"><p class="sg11-kick">' + ICON.search + " Can’t find it?</p><h2>Didn’t find your job? <span>Let us know.</span></h2><p>Tell us the job and we’ll research it and email you a <strong>full roadmap report, free</strong>: pay, licenses, training, step-by-step plan and scams to avoid, with a thank-you letter from our team.</p></div>" +
      '<div class="sg11-b-cta"><button type="button" class="btn btn-white sg11-b-btn" data-suggest data-suggest-from="' + esc(from || "") + '"' + (q ? ' data-suggest-title="' + esc(q) + '"' : "") + ">" + ICON.plus + " Suggest a job" + (q ? ": “" + esc(q.slice(0, 40)) + "”" : "") + '</button><small>Reviewed by a person · no spam</small></div></section>';
  }
  window.SR_SUGGEST_BOX = box;

  var BANNER_PAGES = { home: 1, job: 1, independent: 1, "make-money": 1, "all-jobs": 1, paths: 1, "future-jobs": 1, roadmap: 1, start: 0 };
  function placeBanner() {
    if (!PUB_SUG) return;
    var pid = H.pageId(); if (!BANNER_PAGES[pid]) return;
    var scope = SINGLE ? document.querySelector(".page-section.is-active") : document.getElementById("main"); if (!scope || scope.querySelector(".sg11-banner.sg11-v-page")) return;
    var wrap = document.createElement("div"); wrap.className = "section sg11-sec"; wrap.innerHTML = '<div class="wrap">' + box("", pid + "-banner", "page") + "</div>";
    if (pid === "home") {
      var hero = scope.querySelector(".hero6, section.hero, .hero"); if (hero && hero.nextSibling) { hero.parentNode.insertBefore(wrap, hero.nextSibling); return; }
    }
    scope.appendChild(wrap);
  }
  /* desktop edge tab: always one click away */
  function edgeTab() {
    if (!PUB_SUG) return;
    if (document.getElementById("sg11-tab")) return;
    var b = document.createElement("button"); b.type = "button"; b.id = "sg11-tab"; b.className = "sg11-tab"; b.setAttribute("data-suggest", ""); b.setAttribute("data-suggest-from", "edge-tab");
    b.innerHTML = ICON.plus + "<span>Missing a job? Tell us</span>"; document.body.appendChild(b);
  }

  /* ======================================================================== suggest page */
  var SECTIONS = [
    ["The job at a glance", "What the work is, where it happens, who hires and how it differs from look-alike jobs."],
    ["Pay and outlook", "Official wage and growth figures when a government source tracks the job, and plain notes when it doesn’t."],
    ["Certifications and licenses", "Sorted from what you must have to what is nice to have: Required, State license, Recommended, Helpful."],
    ["Your steps", "A numbered roadmap from today to the job, with time and cost for each step."],
    ["Courses and exam prep", "Official or well-known training, with any paid links labeled."],
    ["Get your first foot in the door", "Entry routes: apprenticeships, internships, entry-level titles and who to call."],
    ["Go independent", "If the work can be done on your own: business setup, insurance, contracts and taxes."],
    ["Related jobs", "Nearby jobs that use the same skills."],
    ["Scams to avoid", "Red flags for this field."],
    ["Official sources", "Every fact links to where it came from."]
  ];
  window.SR_REPORT_SECTIONS = SECTIONS;
  function suggestPage() {
    var host = document.getElementById("suggest11"); if (!host || host.__sr) return; host.__sr = 1;
    if (!PUB_SUG) { host.innerHTML = '<div class="box9"><h2>Suggest a missing job</h2><p class="sub">Tell us which job you want and, if you like, your state. We’ll add a roadmap for it. Our address is <strong>hello@skillreceipt.com</strong>.</p><p class="row9"><a class="btn" href="mailto:hello@skillreceipt.com?subject=' + encodeURIComponent("Missing job request") + '&amp;body=' + encodeURIComponent("Job title I was looking for:\n\nState (optional):\n") + '">Email a job request</a><a class="btn btn-ghost" href="' + href("all-jobs") + '">Browse all roadmaps</a><a class="btn btn-ghost" href="' + href("home") + '">Back to home</a></p></div>'; return; }
    var q = (new URLSearchParams(location.search)).get("t") || "";
    host.innerHTML = '<div class="sg11-page">' +
      '<div class="sg11-card glow9"><h2>Tell us the job</h2><div data-sg-body>' + formHtml({ title: q, idp: "sgp" }) + "</div></div>" +
      '<aside class="sg11-what"><h2>What you get, free</h2><ul class="sg11-sec-list">' + SECTIONS.map(function (s, i) { return "<li><span>" + (i + 1) + "</span><div><strong>" + s[0] + "</strong><small>" + s[1] + "</small></div></li>"; }).join("") + "</ul>" +
      '<div class="sg11-letter"><span aria-hidden="true">' + ICON.heart + '</span><div><strong>Plus a thank-you letter</strong><small>Every job you add helps the next person who searches for it. We say thanks properly.</small></div></div>' +
      '<p class="cite">How it works: a person on our team researches each request and reviews the report before it’s sent. We don’t send automated reports. We use your email only for this report and any follow-up about it, unless you separately sign up for job alerts. <a href="' + href("privacy") + '">Privacy Policy</a>.</p></aside></div>';
    bindForm(host.querySelector("[data-sg-body]"), { from: "suggest-page", idp: "sgp" });
  }

  /* ======================================================================== report + thank-you templates */
  function blankReport(s) {
    return { title: s.title, glance: "", pay: "", certs: { required: "", state: "", recommended: "", helpful: "" }, steps: "", courses: "", firstfoot: "", independent: "", related: "", scams: "", sources: "", reviewer: "", reviewed: false };
  }
  function lines(t) { return String(t || "").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function ul(t, ordered) { var L = lines(t); if (!L.length) return '<p style="color:#8C9196;margin:0">[To research]</p>'; var tag = ordered ? "ol" : "ul"; return "<" + tag + ' style="margin:0;padding-left:20px">' + L.map(function (x) { return '<li style="margin:4px 0">' + linkify(x) + "</li>"; }).join("") + "</" + tag + ">"; }
  function linkify(x) { return esc(x).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#004FCB">$1</a>'); }
  function para(t) { var L = lines(t); return L.length ? L.map(function (x) { return '<p style="margin:0 0 8px">' + linkify(x) + "</p>"; }).join("") : '<p style="color:#8C9196;margin:0">[To research]</p>'; }
  function reportHtml(s, r) {
    r = r || blankReport(s);
    var H2 = function (n, t) { return '<h2 style="font:800 17px/1.3 \'Noto Sans\',Arial,sans-serif;color:#004FCB;margin:26px 0 8px;padding-bottom:6px;border-bottom:2px solid #ECF2FF">' + n + ". " + t + "</h2>"; };
    var certRow = function (lab, txt, tone) { return '<tr><td style="vertical-align:top;padding:8px 10px;border-bottom:1px solid #E4E2E0;white-space:nowrap"><span style="display:inline-block;padding:2px 10px;border-radius:999px;font-weight:800;font-size:12px;background:' + tone + '">' + lab + '</span></td><td style="padding:8px 10px;border-bottom:1px solid #E4E2E0">' + ul(txt) + "</td></tr>"; };
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your SkillReceipt roadmap report: ' + esc(r.title || s.title) + '</title></head>' +
      '<body style="margin:0;background:#F3F2F1;font-family:\'Noto Sans\',Arial,sans-serif;color:#2D2D2D;line-height:1.55">' +
      '<div style="max-width:680px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E4E2E0">' +
      '<div style="background:#004FCB;color:#fff;padding:26px 28px"><p style="margin:0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.85">SkillReceipt · Free roadmap report</p><h1 style="margin:6px 0 4px;font-size:26px;line-height:1.2">' + esc(r.title || s.title) + '</h1><p style="margin:0;opacity:.9">Prepared for ' + esc(s.name) + " · " + fmt(now()) + "</p></div>" +
      '<div style="padding:8px 28px 28px">' +
      H2(1, "The job at a glance") + para(r.glance) +
      H2(2, "Pay and outlook") + para(r.pay) +
      H2(3, "Certifications and licenses") + '<p style="margin:0 0 8px;color:#606468;font-size:14px">Sorted from what you must have first to what is nice to have.</p><table style="width:100%;border-collapse:collapse;font-size:14px">' +
        certRow("Required", r.certs.required, "#004FCB;color:#fff") + certRow("State license", r.certs.state, "#BFD3FF;color:#002970") + certRow("Recommended", r.certs.recommended, "#ECF2FF;color:#004FCB") + certRow("Helpful", r.certs.helpful, "#EEF0F1;color:#606468") + "</table>" +
      H2(4, "Your steps") + ul(r.steps, true) +
      H2(5, "Courses and exam prep") + ul(r.courses) +
      H2(6, "Get your first foot in the door") + ul(r.firstfoot) +
      H2(7, "Go independent") + para(r.independent || "Not applicable, or covered in the steps above.") +
      H2(8, "Related jobs") + ul(r.related) +
      H2(9, "Scams to avoid") + ul(r.scams) +
      H2(10, "Official sources") + ul(r.sources) +
      '<p style="margin:26px 0 0;padding:14px 16px;background:#F3F2F1;border-radius:10px;font-size:12.5px;color:#606468">Education, not a promise of a job or earnings. Requirements differ by state and change; confirm with the official sources above. Wages are government estimates, not promises. Reviewed by ' + esc(r.reviewer || "[REVIEWER NAME]") + " before sending.</p>" +
      "</div></div>" + footer(s) + "</div></body></html>";
  }
  function letterHtml(s, r) {
    var first = esc((s.name || "there").split(" ")[0]);
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thank you from SkillReceipt</title></head>' +
      '<body style="margin:0;background:#F3F2F1;font-family:\'Noto Sans\',Arial,sans-serif;color:#2D2D2D;line-height:1.6"><div style="max-width:620px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:16px;border:1px solid #E4E2E0;padding:30px 30px 26px">' +
      '<p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#004FCB;font-weight:800">A thank-you from SkillReceipt</p>' +
      '<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">Thank you, ' + first + '.</h1>' +
      "<p>You asked us about <strong>" + esc((r && r.title) || s.title) + "</strong>, a job we didn’t have yet. We researched it, checked the official sources and wrote you a full roadmap report. It’s below (or attached), free.</p>" +
      "<p>Requests like yours are how SkillReceipt grows. The next person who searches for this job will find a real, step-by-step answer because you took two minutes to tell us. That matters to us.</p>" +
      "<p>If anything in the report doesn’t match what you see where you live, just reply to this email. A person reads every reply.</p>" +
      '<p style="margin:22px 0 0">With thanks,<br><strong>' + esc((r && r.reviewer) || "[YOUR NAME]") + "</strong><br>SkillReceipt</p></div>" + footer(s) + "</div></body></html>";
  }
  function footer(s) {
    return '<p style="font-size:11.5px;color:#8C9196;margin:14px 6px 0;text-align:center">You’re getting this because you asked SkillReceipt for a free report about a job on ' + fmt(s.ts) + " and agreed to receive it by email. Reference " + esc(s.id) + ". [MAILING ADDRESS] · <a href=\"[UNSUBSCRIBE URL]\" style=\"color:#8C9196\">Unsubscribe</a> · <a href=\"[PRIVACY URL]\" style=\"color:#8C9196\">Privacy</a></p>";
  }
  window.SR_REPORT_HTML = reportHtml;
  window.SR_LETTER_HTML = letterHtml;

  /* ======================================================================== owner / admin queue (demo) */
  var STATUS = [["new", "New"], ["researching", "Researching"], ["review", "Needs review"], ["approved", "Approved to send"], ["sent", "Sent (manually)"], ["declined", "Declined"]];
  function adminPage() {
    var host = document.getElementById("admin11"); if (!host) return;
    var filt = "open", cur = null;
    function counts() { var c = {}; list().forEach(function (s) { c[s.status] = (c[s.status] || 0) + 1; }); return c; }
    function render() {
      var L = list(), c = counts();
      var shown = L.filter(function (s) { return filt === "all" || (filt === "open" ? !/sent|declined/.test(s.status) : s.status === filt); });
      host.innerHTML = '<div class="adm11"><div class="adm11-bar"><div class="adm11-stats">' + [["open", "Open", L.filter(function (s) { return !/sent|declined/.test(s.status); }).length]].concat(STATUS.map(function (x) { return [x[0], x[1], c[x[0]] || 0]; })).concat([["all", "All", L.length]]).map(function (x) { return '<button type="button" class="ftab' + (filt === x[0] ? " is-on" : "") + '" data-af="' + x[0] + '" aria-pressed="' + (filt === x[0]) + '">' + x[1] + " <small>" + x[2] + "</small></button>"; }).join("") + "</div>" +
        '<p class="row9"><button type="button" class="btn btn-ghost btn-sm" data-aexp>Export CSV</button>' + (AU.isDemo ? '<button type="button" class="btn btn-ghost btn-sm" data-asample>Add a sample request</button>' : "") + "</p></div>" +
        (shown.length ? '<div class="adm11-list">' + shown.map(function (s) {
          return '<article class="adm11-row glow9" data-aid="' + esc(s.id) + '"><div><p class="adm11-id">' + esc(s.id) + " · " + fmt(s.ts) + ' · from ' + esc(s.from || "") + '</p><h3>' + esc(s.title) + '</h3><p class="adm11-who">' + esc(s.name) + " · " + esc(s.email) + (s.consent ? ' · <span class="ok11">consent ✓</span>' : ' · <span class="bad11">no consent</span>') + '</p><p class="adm11-desc">' + esc(s.desc).slice(0, 220) + "</p></div>" +
            '<div class="adm11-side"><span class="st11 st11-' + s.status + '">' + esc((STATUS.filter(function (x) { return x[0] === s.status; })[0] || [0, s.status])[1]) + '</span><button type="button" class="btn btn-sm" data-aopen="' + esc(s.id) + '">Open</button></div></article>';
        }).join("") + "</div>" : '<div class="empty9-card"><p><strong>No requests here.</strong></p><p>New “Didn’t find your job?” requests land in this queue.</p></div>') + "</div>";
      host.querySelectorAll("[data-af]").forEach(function (b) { b.onclick = function () { filt = b.getAttribute("data-af"); render(); }; });
      host.querySelectorAll("[data-aopen]").forEach(function (b) { b.onclick = function () { detail(b.getAttribute("data-aopen")); }; });
      var ex = host.querySelector("[data-aexp]"); if (ex) ex.onclick = exportCsv;
      var sm = host.querySelector("[data-asample]"); if (sm) sm.onclick = function () { var l = list(); l.unshift({ id: "SG-" + A.rid(6).toUpperCase(), ts: now(), name: "Jordan Sample", email: "jordan@example.com", title: "Mobile phlebotomist", desc: "Drives to patients’ homes to draw blood for labs. I’d like to do it on my own as a contractor.", from: "sample", consent: { ts: new Date().toISOString(), version: CONSENT_V, text: "sample" }, status: "new", notes: "", report: null, history: [{ ts: now(), a: "sample added" }] }); save(l); render(); };
    }
    function exportCsv() {
      var rows = [["id", "submitted", "status", "name", "email", "job_title", "description", "consent_ts", "consent_version", "source"]].concat(list().map(function (s) { return [s.id, new Date(s.ts).toISOString(), s.status, s.name, s.email, s.title, s.desc, s.consent && s.consent.ts, s.consent && s.consent.version, s.from]; }));
      var csv = rows.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "suggestions.csv"; a.click();
    }
    function upd(id, fn) { var l = list(); l.forEach(function (s) { if (s.id === id) fn(s); }); save(l); }
    function detail(id) {
      var s = list().filter(function (x) { return x.id === id; })[0]; if (!s) return;
      var r = s.report || blankReport(s);
      var F = function (k, lab, rows, hint) { var v = k.indexOf(".") > 0 ? r.certs[k.split(".")[1]] : r[k]; return '<label class="fl9"><span>' + lab + (hint ? " <small>" + hint + "</small>" : "") + '</span><textarea data-rk="' + k + '" rows="' + (rows || 3) + '">' + esc(v || "") + "</textarea></label>"; };
      var d = H.modal("m-adm", "Request " + esc(s.id) + ": " + esc(s.title),
        '<div class="adm11-d"><div class="adm11-req"><p><strong>' + esc(s.name) + "</strong> · " + esc(s.email) + " · " + fmt(s.ts) + '</p><p class="tmpl9">' + esc(s.desc) + '</p><p class="cite">Consent: ' + (s.consent ? esc(s.consent.ts) + " (" + esc(s.consent.version) + ")" : "none") + "</p>" +
        '<label class="fl9"><span>Status</span><select data-ast>' + STATUS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === s.status ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
        '<label class="fl9"><span>Internal notes</span><textarea data-anotes rows="2">' + esc(s.notes || "") + "</textarea></label></div>" +
        '<h3>Report (same sections as a roadmap)</h3><p class="cite">One item per line. Cite an official source for every fact. No income claims.</p>' +
        '<label class="fl9"><span>Job title in the report</span><input data-rk="title" value="' + esc(r.title || s.title) + '"></label>' +
        F("glance", "1. The job at a glance", 3) + F("pay", "2. Pay and outlook", 2, "BLS/O*NET if tracked") +
        '<fieldset class="adm11-certs"><legend>3. Certifications and licenses</legend>' + F("certs.required", "Required", 2) + F("certs.state", "State license", 2) + F("certs.recommended", "Recommended", 2) + F("certs.helpful", "Helpful", 2) + "</fieldset>" +
        F("steps", "4. Your steps", 5, "numbered in order") + F("courses", "5. Courses and exam prep", 2, "label paid links") + F("firstfoot", "6. First foot in the door", 2) + F("independent", "7. Go independent", 2) + F("related", "8. Related jobs", 2) + F("scams", "9. Scams to avoid", 2) + F("sources", "10. Official sources", 3, "URLs") +
        '<label class="fl9"><span>Reviewed by (your name, signs the letter)</span><input data-rk="reviewer" value="' + esc(r.reviewer || "") + '"></label>' +
        '<label class="ck9"><input type="checkbox" data-rk="reviewed"' + (r.reviewed ? " checked" : "") + "> I reviewed every section against the sources. No income claims, no invented facts.</label>" +
        '<p class="row9 adm11-acts"><button type="button" class="btn btn-sm" data-asave>Save</button><button type="button" class="btn btn-ghost btn-sm" data-aprev="report">Preview report</button><button type="button" class="btn btn-ghost btn-sm" data-aprev="letter">Preview thank-you letter</button><button type="button" class="btn btn-ghost btn-sm" data-adl>Download email HTML</button><button type="button" class="btn btn-ghost btn-sm" data-asent>Mark sent (I sent it myself)</button></p>' +
        '<p class="cite"><strong>Nothing is emailed from here.</strong> In production, “Approve and send” calls the send-suggestion-report function, which refuses to send unless a staff member approved the report (see handoff/SUGGESTIONS_SETUP.md). In this preview, download the HTML and send it from your own email.</p>' +
        '<div class="adm11-prev" hidden><iframe title="Email preview" class="adm11-frame"></iframe></div></div>', true);
      function collect() {
        var rr = JSON.parse(JSON.stringify(r)); rr.certs = rr.certs || {};
        d.querySelectorAll("[data-rk]").forEach(function (el) { var k = el.getAttribute("data-rk"), v = el.type === "checkbox" ? el.checked : el.value; if (k.indexOf("certs.") === 0) rr.certs[k.slice(6)] = v; else rr[k] = v; });
        return rr;
      }
      function persist(msg) { r = collect(); var st = d.querySelector("[data-ast]").value, notes = d.querySelector("[data-anotes]").value; upd(id, function (x) { x.report = r; x.notes = notes; if (x.status !== st) x.history.push({ ts: now(), a: "status → " + st }); x.status = st; }); s = list().filter(function (x) { return x.id === id; })[0]; if (msg) H.toast(msg); render(); }
      d.querySelector("[data-asave]").onclick = function () { persist("Saved."); };
      d.querySelectorAll("[data-aprev]").forEach(function (b) { b.onclick = function () { r = collect(); var w = d.querySelector(".adm11-prev"); w.hidden = false; d.querySelector(".adm11-frame").srcdoc = b.getAttribute("data-aprev") === "report" ? reportHtml(s, r) : letterHtml(s, r); w.scrollIntoView({ behavior: "smooth", block: "start" }); }; });
      d.querySelector("[data-adl]").onclick = function () { r = collect(); var html = letterHtml(s, r).replace("</body>", '<hr style="border:0;height:24px">' + reportHtml(s, r).replace(/^[\s\S]*?<body[^>]*>/, "").replace(/<\/body>[\s\S]*$/, "") + "</body>"); var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = s.id + "-report.html"; a.click(); };
      d.querySelector("[data-asent]").onclick = function () { r = collect(); if (!r.reviewed || !r.reviewer) { H.toast("Review the report and add your name first."); return; } d.querySelector("[data-ast]").value = "sent"; persist("Marked as sent. Remember: you send it yourself."); };
      H.openModal("m-adm");
    }
    render();
    window.addEventListener("storage", render);
  }

  /* ======================================================================== referral rewards */
  var JOIN_GOAL = RC.joinGoal || 3, PLUS_GOAL = RC.plusGoal || 10, WINDOW = (RC.refundWindowDays || 7) * 864e5;
  function accounts() { return A.get("sr_accounts", {}) || {}; }
  /* v40: with real accounts the server is the only source of truth (GET /api/account/me -> referrals). */
  function serverProgress(sr) {
    /* Counts only: the server never sends names or emails of the people a member referred. */
    var rw = sr.rewards || {}, m = rw.month || null, l = rw.lifetime || null;
    return { server: true, eligible: sr.eligible !== false, rows: [], joins: sr.joins || 0, unverified: sr.awaitingEmail || 0, notCounted: sr.notCounted || 0,
      plus: sr.plus || 0, pending: sr.plusPending || 0, plusNotCounted: sr.plusNotCounted || 0,
      joinGoal: (sr.goals || {}).join || JOIN_GOAL, plusGoal: (sr.goals || {}).plus || PLUS_GOAL,
      sixMonths: !!(m && m.status === "granted"), monthUntil: m && m.until || null, monthFrom: m && m.from || null, afterPaidPeriod: !!(m && m.afterPaidPeriod),
      lifetime: !!(l && l.status === "granted"), lifetimeReview: !!(l && l.status === "pending_review") };
  }
  function progress(uid) {
    uid = uid || (A.user() || {}).id; if (!uid) return null;
    if (AU.mode === "cloudflare") { var su = A.user(); return su && su.id === uid && su.serverReferrals ? serverProgress(su.serverReferrals) : null; }
    var acc = accounts(), ledger = (A.get("sr_refs", []) || []).filter(function (r) { return r.referrer === uid && r.referee && r.referee !== uid; });
    var seen = {}, rows = [];
    ledger.forEach(function (r) {
      var em = String(r.refereeEmail || "").toLowerCase(); if (!em || seen[em]) return; seen[em] = 1;
      var a = acc[em] || {}, ru = A.get("sr_u_" + r.referee, null);
      var verified = !!(a.verified || (ru && ru.emailVerified));
      var plusSince = r.subscribed || (ru && ru.plan && ru.plan.tier === "plus" && ru.plan.since) || 0;
      var refunded = !!(r.refunded || (ru && ru.plan && ru.plan.refunded));
      var plusState = !plusSince ? "none" : refunded ? "refunded" : (now() - plusSince >= WINDOW ? "counted" : "pending");
      rows.push({ name: r.name || "", email: em, verified: verified, joined: r.joined, plus: plusState, plusSince: plusSince });
    });
    var joins = rows.filter(function (r) { return r.verified; }).length, plusN = rows.filter(function (r) { return r.plus === "counted"; }).length, pend = rows.filter(function (r) { return r.plus === "pending"; }).length;
    return { rows: rows, joins: joins, unverified: rows.length - joins, plus: plusN, pending: pend, joinGoal: JOIN_GOAL, plusGoal: PLUS_GOAL, sixMonths: joins >= JOIN_GOAL, lifetime: plusN >= PLUS_GOAL };
  }
  window.SR_REF_PROGRESS = progress;
  /* record earned rewards once (demo: on the account; production: the server grants them, see handoff/PAYMENTS_SETUP.md) */
  function syncRewards() {
    var u = A.user(); if (!u) return; var p = progress(u.id); if (!p) return;
    var rw = u.rewards || {}, ch = false;
    if (p.server) { /* v40: the server already granted it; just remember we told the member once */
      if (p.sixMonths && !rw.sixMonths) { rw.sixMonths = { earned: now(), months: 1, status: "granted", until: p.monthUntil }; ch = true; }
      if (p.lifetime && !(rw.lifetime && rw.lifetime.status === "granted")) { rw.lifetime = { earned: now(), status: "granted" }; ch = true; }
      else if (p.lifetimeReview && !rw.lifetime) { rw.lifetime = { earned: now(), status: "pending review" }; ch = true; }
      if (ch) { A.update(function (x) { x.rewards = rw; }); H.toast(p.lifetime ? "You earned Plus free for life!" : p.lifetimeReview && rw.lifetime.status === "pending review" && !p.sixMonths ? "You reached 10 Plus referrals. We’re checking them now." : "You earned 1 month of Plus free!"); }
      return;
    }
    if (p.sixMonths && !rw.sixMonths) { rw.sixMonths = { earned: now(), months: 1, status: AU.isDemo ? "earned (demo)" : "pending server grant" }; ch = true; }
    if (p.lifetime && !rw.lifetime) { rw.lifetime = { earned: now(), status: AU.isDemo ? "earned (demo)" : "pending server grant" }; ch = true; }
    if (ch) { A.update(function (x) { x.rewards = rw; }); H.toast(p.lifetime ? "You earned Plus free for life!" : "You earned 1 month of Plus free!"); }
  }
  window.SR_REF_SYNC = syncRewards;
  function meter(n, goal, label, reward, done, extra) {
    var pct = Math.min(100, Math.round(n / goal * 100)), dots = "";
    for (var i = 0; i < goal; i++) dots += '<i class="' + (i < n ? "on" : "") + '"></i>';
    return '<div class="rf11-meter' + (done ? " is-done" : "") + '" role="group" aria-label="' + esc(label) + '"><div class="rf11-mtop"><strong class="rf11-n">' + Math.min(n, goal) + '<small>/' + goal + "</small></strong><div><p class=\"rf11-lab\">" + label + '</p><p class="rf11-rew">' + reward + "</p></div>" + (done ? '<span class="rf11-badge">Unlocked!</span>' : "") + '</div><div class="rf11-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + Math.min(n, goal) + '" aria-label="' + esc(label) + '"><i style="width:' + pct + '%"></i></div><div class="rf11-dots" aria-hidden="true">' + dots + "</div>" + (extra ? '<p class="rf11-extra">' + extra + "</p>" : "") + "</div>";
  }
  window.SR_REF_METERS = function (p) {
    p = p || progress(); if (!p) return "";
    if (p.server && !p.eligible) return '<p class="cite">Referral rewards are for members 18 and older. <a href="' + href("referral-terms") + '">Referral Terms</a></p>';
    var mx = p.unverified ? p.unverified + " more joined but haven’t verified their email yet." : "";
    if (p.server && p.sixMonths && p.monthUntil) mx = "Free Plus " + (p.monthFrom && p.monthFrom > now() + 864e5 ? "from " + fmt(p.monthFrom) + " " : "") + "through " + fmt(p.monthUntil) + "." + (mx ? " " + mx : "");
    var lx = p.pending ? p.pending + " more on Plus, counting once their refund window ends." : "";
    if (p.server && p.lifetimeReview) lx = "You reached " + p.plusGoal + ". SkillReceipt reviews free-for-life rewards before applying them; per the Referral Terms that can take up to 30 days." + (lx ? " " + lx : "");
    return '<div class="rf11-meters">' + meter(p.joins, p.joinGoal, "Friends who signed up and verified their email", "<strong>1 month of Plus, free</strong>", p.sixMonths, mx) +
      meter(p.plus, p.plusGoal, "Friends who joined Plus and stayed past the " + (RC.refundWindowDays || 7) + "-day refund window", "<strong>Plus free for life</strong>", p.lifetime, lx).replace("<strong>Plus free for life</strong></p>", '<strong>Plus free for life</strong> <a class="rf11-terms" href="' + href("referral-terms") + '">(see the Referral Terms)</a></p>') + "</div>";
  };
  /* demo-only: let a referred person confirm their email so the referral can count */
  window.SR_DEMO_VERIFY = function () {
    var u = A.user(); if (!u || !AU.isDemo) return;
    var a = accounts(); if (a[u.email]) { a[u.email].verified = true; A.set("sr_accounts", a); }
    A.update(function (x) { x.emailVerified = now(); });
  };

  /* ======================================================================== boot */
  function refreshRef() { if (!window.SR9_REFDASH) return; ["referrals9", "ref9-dash"].forEach(function (id) { var el = document.getElementById(id); if (el && el.offsetParent !== null || el && !SINGLE) SR9_REFDASH(el); }); }
  /* v11: illustrated roadmap cards (no photo licensing needed) */
  function fillIll() { if (!window.SR_ILL) return; document.querySelectorAll("img[data-ill]").forEach(function (im, i) { if (im.__ill) return; im.__ill = 1; im.src = SR_ILL.img({ m: im.getAttribute("data-ill"), n: (i % 5) + 1, seed: im.getAttribute("data-ill-seed") || "", bg: i % 4 }); }); }
  function boot() { fillIll(); placeBanner(); suggestPage(); syncRewards(); refreshRef(); }
  edgeTab(); boot(); adminPage();
  window.addEventListener("sr:route", function () { setTimeout(boot, 30); });
  window.addEventListener("sr:auth", function () { setTimeout(syncRewards, 0); });
})();
