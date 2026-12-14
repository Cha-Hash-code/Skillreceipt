/* SkillReceipt v10: independent / self-employed / subcontractor paths (Plus).
   Page: #indie9 on independent.html (or #independent in the single file). Also: job-page "Go independent" card,
   a Career paths tab, a Make Money catalog category and window.SR_INDIE_OPEN(slug). */
(function () {
  var D = window.SR_INDIE; if (!D) return;
  var H = window.SR9 || {}, SINGLE = !!window.SR_SINGLE;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function href(p) { return H.href ? H.href(p) : p; }
  function isPlus() { return !!(window.SRAcct && SRAcct.isPlus && SRAcct.isPlus()); }
  function pubPlus() { return !window.SR_CONFIG || !window.SR_CONFIG.launch || window.SR_CONFIG.launch.publicPlus !== false; }
  var BY = {}; D.paths.forEach(function (p) { BY[p.slug] = p; });
  /* v88: how many steps of each independent path are free to read. This is a client-side display setting, not server-side
     protection: data/independent.js is public. Default 3; set SR_CONFIG.launch.indieFreeSteps (1..n) to change it (1 = the old behaviour).
     Plus still unlocks every step. No prices or payment settings are involved. */
  function freeN(p) {
    var c = (window.SR_CONFIG && window.SR_CONFIG.launch) || {}, n = parseInt(c.freeSteps != null ? c.freeSteps : c.indieFreeSteps, 10);
    if (!(n >= 1)) n = 3;
    return Math.max(1, Math.min(n, p && p.steps ? p.steps.length : n));
  }
  window.SR_INDIE_FREE = function () { return freeN(); };
  function firstFree(n) { return n === 1 ? "Step 1 preview is free" : "The first " + n + " steps are free to preview"; }
  var LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
  function art(o) { return window.SR_ILL ? SR_ILL.img(o) : ""; }
  function cover(p) { return art({ m: p.icon, s: p.steps[5] ? p.steps[5].m : null, seed: p.slug }); }
  var NOTE = '<p class="ctx9 ctx9-top" role="note"><strong>Education, not an earnings promise.</strong> Requirements differ by state and change; confirm with the official sources linked in each step. Not legal, tax or insurance advice.</p>';

  /* ---------- dialog ---------- */
  var dlg;
  function ensureDlg() {
    dlg = document.getElementById("m-indie");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.className = "sr-modal m-money m-indie"; dlg.id = "m-indie"; dlg.setAttribute("aria-labelledby", "m-indie-t");
      dlg.innerHTML = '<div class="sr-modal-head"><h2 id="m-indie-t">Independent path</h2><button type="button" class="sr-x" data-close aria-label="Close">×</button></div><div class="sr-modal-body" id="m-indie-body"></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener("click", function (e) { if (e.target.closest("[data-close]") || e.target === dlg) { dlg.close(); } });
    }
    return dlg;
  }
  function links(list) { return list && list.length ? '<ul class="in9-links">' + list.map(function (l) { return "<li>" + (l.u ? '<a href="' + esc(l.u) + '" target="_blank" rel="noopener noreferrer">' + esc(l.t) + "</a>" : esc(l.t)) + "</li>"; }).join("") + "</ul>" : ""; }
  function open(slug, from) {
    var p = BY[slug]; if (!p) return;
    ensureDlg();
    var plus = isPlus();
    document.getElementById("m-indie-t").textContent = "Go independent: " + p.title;
    document.getElementById("m-indie-body").innerHTML = NOTE +
      '<p class="mm-cat"><span class="mc-badge' + (plus ? " mc-badge-on" : "") + '">' + (plus ? "Plus · unlocked" : "Plus") + "</span> " + esc(p.group) + "</p>" +
      '<p class="mm-teaser">' + esc(p.teaser) + "</p>" +
      '<ol class="mm-steps8 in9-steps">' + p.steps.map(function (st, x) {
        var openS = x < freeN(p) || plus;
        return '<li class="' + (openS ? "is-open" : "is-locked") + '"><figure class="mm-art"><img src="' + art({ m: st.m, s: st.s, n: x + 1, seed: p.slug, bg: (x + p.slug.length) % 7 }) + '" alt="' + (openS ? esc("Illustration: " + st.title) : "") + '" loading="lazy" width="480" height="320">' + (openS ? "" : '<span class="mm-art-lock">' + LOCK + "</span>") + "</figure>" +
          '<div class="mm-txt"><span class="mm-n">' + (x + 1) + "</span><strong>" + esc(st.title) + "</strong>" + (openS ? "<p>" + esc(st.body) + "</p>" + links(st.list) : '<p class="mm-locked-line">' + LOCK + " Plus members</p>") + "</div></li>";
      }).join("") + "</ol>" +
      (plus ? '<details class="det9 mm-x"><summary>Sources</summary>' + links(p.sources) + "</details>" :
        (pubPlus() ? '<div class="mm-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>Unlock all ' + p.steps.length + ' steps with Plus · ' + (((window.SR_CONFIG||{}).payments||{}).plusPriceLabel||"$2.99/mo") + '</strong><small>Licenses, registrations, insurance, getting contracts, pricing, paperwork, quarterly taxes and misclassification checks, each with official links.</small></div><a class="btn" href="' + href("pricing") + '">See Plus</a></div>' : '<div class="mm-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>' + firstFree(freeN(p)) + ' today</strong><small>Full multi-step independent contractor guides launch with SkillReceipt Plus — coming soon.</small></div></div>')) +
      '<p class="cite">' + esc(D.disclaimer) + " Last reviewed " + esc(D.reviewed) + ". Company and agency names are used only to identify them; no affiliation or endorsement.</p>";
    if (window.SR_OPEN_MODAL) SR_OPEN_MODAL("m-indie", from || document.activeElement); else if (dlg.showModal) dlg.showModal();
  }
  window.SR_INDIE_OPEN = open;
  /* v88: path switcher on the roadmap's Go independent card */
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-in88-tab]") : null; if (!t) return;
    var box = t.closest("[data-in88]"), slug = t.getAttribute("data-in88-tab"); if (!box) return;
    box.querySelectorAll("[data-in88-tab]").forEach(function (b) { var on = b === t; b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", on); });
    box.querySelectorAll("[data-in88-pane]").forEach(function (q) { q.hidden = q.getAttribute("data-in88-pane") !== slug; });
  });
  document.addEventListener("click", function (e) { var t = e.target.closest ? e.target.closest("[data-indie]") : null; if (t) { e.preventDefault(); open(t.getAttribute("data-indie"), t); } });

  function card(p, plus) {
    return '<button type="button" class="money-card in9-card ' + (plus ? "is-unlocked" : "is-locked") + '" data-indie="' + esc(p.slug) + '" aria-haspopup="dialog">' +
      '<span class="mc-art mc-art-img"><img src="' + cover(p) + '" alt="" loading="lazy" width="480" height="320">' + (plus ? "" : '<span class="mc-lock" title="Plus">' + LOCK + "</span>") + "</span>" +
      '<span class="mc-top"><span class="mc-badge' + (plus ? " mc-badge-on" : "") + '">' + (plus ? "Unlocked" : "Plus") + '</span><span class="mc-cat">' + esc(p.group) + "</span></span>" +
      "<strong>" + esc(p.title) + '</strong><span class="mc-teaser">' + esc(p.teaser) + "</span>" +
      '<span class="mc-foot">' + p.steps.length + (plus ? " illustrated steps · open" : " illustrated steps · " + (freeN(p) === 1 ? "step 1 free" : "first " + freeN(p) + " free")) + ' <span aria-hidden="true">→</span></span></button>';
  }

  /* ---------- page ---------- */
  function page() {
    var host = document.getElementById("indie9"); if (!host) return;
    host.removeAttribute("aria-live");
    var cur = "all", q = (new URLSearchParams(location.search)).get("q") || "";
    function textOf(p, t) { return t ? p.title : [p.title, D.groups[p.gk], p.teaser, (p.kw || []).join(" "), p.steps.map(function (s) { return s.title + " " + (s.list || []).map(function (l) { return l.t; }).join(" "); }).join(" ")].join(" "); }
    host.innerHTML = '<form class="find11 in11-search" role="search" onsubmit="return false"><label for="in-q" class="find11-lab">Search ' + D.paths.length + ' work-for-yourself paths</label><div class="find11-box">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="in-q" type="search" autocomplete="off" placeholder="Try: trucking, nurse, electrician, courier, cleaning" value="' + esc(q) + '"></div>' +
      '<p class="find11-try"><span>Popular:</span> ' + ["owner-operator", "medical courier", "subcontractor", "PRN nurse", "drone"].map(function (w) { return '<button type="button" class="chip9" data-in-fill="' + w + '">' + w + "</button>"; }).join(" ") + "</p></form>" +
      '<div class="money-tabs field-tabs in9-tabs" role="group" aria-label="Filter independent paths" data-in-tabs></div><div data-in-cta></div><p class="cite in11-count" aria-live="polite" data-in-count></p><div class="money-grid in9-grid" data-in-grid></div><div data-in-empty></div>';
    var inp = host.querySelector("#in-q");
    function render() {
      var plus = isPlus(), keys = Object.keys(D.groups);
      var found = q && window.SR_FIND ? window.SR_FIND(D.paths, q, textOf) : D.paths;
      if (cur !== "all" && !found.some(function (p) { return p.gk === cur; })) cur = "all";
      host.querySelector("[data-in-tabs]").innerHTML = ['<button type="button" class="ftab' + (cur === "all" ? " is-on" : "") + '" data-ig="all" aria-pressed="' + (cur === "all") + '">All <small>' + found.length + "</small></button>"].concat(keys.map(function (k) {
          var n = found.filter(function (p) { return p.gk === k; }).length; if (!n && q) return "";
          return '<button type="button" class="ftab' + (cur === k ? " is-on" : "") + '" data-ig="' + k + '" aria-pressed="' + (cur === k) + '">' + esc(D.groups[k]) + " <small>" + n + "</small></button>";
        })).join("");
      host.querySelector("[data-in-cta]").innerHTML = plus ? "" : (pubPlus() ? '<div class="mm-cta in9-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>Free preview: the first ' + freeN() + ' steps of every path · unlock all ' + ((D.paths[0] || {}).steps || []).length + ' steps with Plus · ' + (((window.SR_CONFIG||{}).payments||{}).plusPriceLabel||"$2.99/mo") + ' (launch price)</strong><small>Plus unlocks every step: licenses, registrations, insurance, contracts, pricing, paperwork, taxes and misclassification checks.</small></div><a class="btn" href="' + href("pricing") + '">Get Plus</a></div>' : '<div class="mm-cta in9-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>The first ' + freeN() + ' steps of every path are free today</strong><small>Full multi-step guides (licenses, registrations, insurance, contracts, pricing, quarterly taxes) launch with Plus — coming soon.</small></div></div>');
      var shown = found.filter(function (p) { return cur === "all" || p.gk === cur; });
      host.querySelector("[data-in-grid]").innerHTML = shown.map(function (p) { return card(p, plus); }).join("");
      host.querySelector("[data-in-count]").textContent = q ? shown.length + " of " + D.paths.length + " paths match “" + q + "”" : "Showing " + shown.length + " of " + D.paths.length + " paths";
      host.querySelector("[data-in-empty]").innerHTML = shown.length ? "" : '<p class="aj-empty">No path matches “' + esc(q) + '” yet. Try another word, like the trade or the license.</p>' + (window.SR_SUGGEST_BOX ? SR_SUGGEST_BOX(q, "independent-search") : "");
    }
    host.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ig]"); if (b) { cur = b.getAttribute("data-ig"); render(); return; }
      var f = e.target.closest("[data-in-fill]"); if (f) { inp.value = f.getAttribute("data-in-fill"); q = inp.value; cur = "all"; render(); }
    });
    var tmo; inp.addEventListener("input", function () { clearTimeout(tmo); tmo = setTimeout(function () { q = inp.value.trim(); render(); }, 120); });
    render();
    window.addEventListener("sr:auth", render);
    if (!window.SR_ILL) window.addEventListener("load", render);
    var m = /[?&]g=([\w-]+)/.exec(location.search) || /^#independent\/([\w-]+)/.exec(location.hash);
    if (m && BY[m[1]]) setTimeout(function () { open(m[1]); }, 300);
    window.addEventListener("sr:route", function (e) { var r = /^independent\/([\w-]+)/.exec(e.detail || ""); if (r && BY[r[1]]) setTimeout(function () { open(r[1]); }, 120); });
  }

  /* ---------- job page: matching paths for O*NET-SOC codes + specific title matches ---------- */
  var TITLE_RULES = [
    [/\b(notary\s+signing\s+agent|loan\s+signing\s+agent|mobile\s+notary)\b/i, "notary-signing-agent"],
    [/\bfood\s+truck\b/i, "food-truck"],
    [/\b(grocery\s+shopper|instacart|shipt|doordash|dasher|uber\s*eats|grubhub)\b/i, "app-delivery-driver"],
    [/\b(welder|welding)\b/i, "mobile-welder"],
    [/\b(medical\s+courier|lab\s+courier|specimen\s+courier)\b/i, "independent-medical-courier"],
    [/\bpharmacy\s+(delivery|courier)\b/i, "pharmacy-delivery-courier"],
    [/\b(drone\s+pilot|part\s+107|uav\s+pilot)\b/i, "drone-services"],
    [/\b(freight\s+broker|broker\s+agent)\b/i, "independent-freight-broker"],
    [/\b(freight\s+dispatch|truck\s+dispatch)\b/i, "freight-dispatcher"],
    [/\btow\s+truck\b/i, "tow-truck-operator"],
    [/\b(locksmith)\b/i, "locksmith-business"],
    [/\b(pest\s+control|exterminator)\b/i, "pest-control-operator"],
    [/\b(handyman)\b/i, "handyman-business"],
    [/\b(solar\s+install|solar\s+pv)\b/i, "solar-install-sub"],
    [/\b(ev\s+charger|electric\s+vehicle\s+charging)\b/i, "ev-charger-installer"],
    [/\b(pool\s+service|pool\s+tech|pool\s+repair)\b/i, "pool-service-tech"],
    [/\b(pressure\s+wash)\b/i, "pressure-washing-business"],
    [/\b(chimney\s+sweep)\b/i, "chimney-sweep"],
    [/\b(arborist|tree\s+service|tree\s+trim)\b/i, "tree-service"],
    [/\b(home\s+inspect)\b/i, "home-inspector"],
    [/\b(energy\s+audit|hers\s+rater)\b/i, "home-energy-auditor"],
    [/\b(doula)\b/i, "doula"],
    [/\b(lactation\s+consultant|ibclc)\b/i, "lactation-consultant"],
    [/\b(private\s+investigator)\b/i, "private-investigator"],
    [/\b(process\s+server)\b/i, "process-server"],
    [/\b(public\s+adjuster)\b/i, "public-adjuster"],
    [/\b(enrolled\s+agent)\b/i, "enrolled-agent"],
    [/\b(tax\s+prepar)\b/i, "tax-preparer"],
    [/\b(bookkeep)\b/i, "freelance-bookkeeper"],
    [/\b(grant\s+writ)\b/i, "freelance-grant-writer"],
    [/\b(court\s+reporter|cart\s+captioner)\b/i, "freelance-court-reporter"],
    [/\b(tattoo\s+artist)\b/i, "tattoo-artist"],
    [/\b(esthetician|lash\s+artist)\b/i, "independent-esthetician"],
    [/\b(dog\s+walk|pet\s+sit)\b/i, "dog-walker-pet-sitter"],
    [/\b(pet\s+groom)\b/i, "mobile-pet-groomer"],
    [/\b(dog\s+train)\b/i, "dog-trainer"],
    [/\b(swim\s+instructor)\b/i, "swim-instructor"],
    [/\b(cpr\s+instructor|first\s+aid\s+instructor)\b/i, "cpr-instructor"],
    [/\b(driving\s+instructor)\b/i, "driving-instructor"],
    [/\b(music\s+teacher)\b/i, "music-teacher"],
    [/\b(auto\s+detail|mobile\s+detail)\b/i, "mobile-detailing"],
    [/\b(junk\s+removal)\b/i, "junk-removal-hauling"],
    [/\b(cottage\s+food)\b/i, "cottage-food-baker"],
    [/\b(event\s+planner|wedding\s+planner)\b/i, "event-planner"],
    [/\b(virtual\s+assistant)\b/i, "virtual-assistant-business"],
    [/\b(social\s+media\s+manager)\b/i, "freelance-social-media-manager"],
    [/\b(instructional\s+design)\b/i, "freelance-instructional-designer"]
  ];
  function forCode(code) {
    code = String(code || "");
    return D.paths.filter(function (p) { return p.soc.some(function (s) { return code.indexOf(s) === 0; }); });
  }
  function forTitle(title) {
    var t = String(title || ""), out = [];
    if (!t) return out;
    TITLE_RULES.forEach(function (r) { if (r[0].test(t) && BY[r[1]]) out.push(BY[r[1]]); });
    return out;
  }
  window.SR_INDIE_FOR = forCode;
  window.SR_INDIE_MATCH = function (code, title) {
    var codes = Array.isArray(code) ? code : [code], seen = {}, list = [];
    codes.forEach(function (c) { forCode(c).forEach(function (p) { if (!seen[p.slug]) { seen[p.slug] = 1; list.push(p); } }); });
    forTitle(title).forEach(function (p) { if (!seen[p.slug]) { seen[p.slug] = 1; list.push(p); } });
    return list;
  };
  window.SR_INDIE_CARD = function (code, title) {
    var codes = Array.isArray(code) ? code : [code], list = window.SR_INDIE_MATCH(codes, title);
    if (!list.length) {
      var isMil = codes.length && codes.every(function (c) { return String(c || "").indexOf("55-") === 0; });
      var msg = isMil
        ? "Military service occupations do not have a self-employed or 1099 track. See the civilian matches above — many related civilian trades, logistics, medical, and tech roles have step-by-step independent paths."
        : "No dedicated self-employment or 1099 path is listed for this role. Many positions here are salaried, agency- or facility-based, or governed by employer rules rather than independent contracting. If you work for yourself in a related trade or consulting skill, you can browse all " + D.paths.length + " independent paths.";
      return '<section class="in9-job in9-job-none glow9" aria-labelledby="in9-job-h"><div class="in9-job-body">' +
        '<p class="eyebrow">Self-employment note</p><h2 id="in9-job-h">Go independent</h2><p>' + msg + '</p>' +
        '<p class="row9"><a class="btn btn-ghost btn-sm" href="' + href("independent") + '">Browse all ' + D.paths.length + ' independent paths</a></p></div></section>';
    }
    var plus = isPlus(), paths = list.slice(0, 4);
    var price = (((window.SR_CONFIG || {}).payments || {}).plusPriceLabel || "$2.99/mo");
    function linkList(l) { return l && l.length ? '<ul class="in9-links in88-links">' + l.slice(0, 3).map(function (x) { return "<li>" + (x.u ? '<a href="' + esc(x.u) + '" target="_blank" rel="noopener noreferrer">' + esc(x.t) + '<span class="sr-only"> (opens in a new tab)</span></a>' : esc(x.t)) + "</li>"; }).join("") + "</ul>" : ""; }
    function pane(p, on) {
      var N = freeN(p), total = p.steps.length, rest = p.steps.slice(N);
      return '<div class="in88-pane" data-in88-pane="' + esc(p.slug) + '"' + (on ? "" : " hidden") + ">" +
        '<div class="in88-prev"><div class="in88-prev-h"><span class="in88-pill">Free preview</span><h3>The first ' + N + ' steps of ' + esc(p.title) + '</h3>' +
        '<p>Real steps from the ' + total + '-step guide, open to everyone. Official sources are linked in each one.</p></div>' +
        '<ol class="in88-steps">' + p.steps.slice(0, N).map(function (st, x) {
          return '<li><span class="in88-n" aria-hidden="true">' + (x + 1) + '</span><div class="in88-st"><strong><span class="sr-only">Step ' + (x + 1) + ": </span>" + esc(st.title) + "</strong><p>" + esc(st.body) + "</p>" + linkList(st.list) + "</div></li>";
        }).join("") + "</ol></div>" +
        (rest.length ? '<div class="in88-rest' + (plus ? " is-open" : "") + '"><p class="in88-rest-h"><span class="in88-lk" aria-hidden="true">' + LOCK + "</span>" + (plus ? "Steps " + (N + 1) + "–" + total + ": unlocked with Plus" : rest.length + " more steps are in Plus") + "</p>" +
          '<ol class="in88-locked" start="' + (N + 1) + '">' + rest.map(function (st, x) {
            return '<li><span class="in88-n" aria-hidden="true">' + (N + x + 1) + "</span>" + (plus ? '<button type="button" class="link-btn" data-indie="' + esc(p.slug) + '">' + esc(st.title) + "</button>" : '<span class="in88-lt">' + esc(st.title) + '<span class="sr-only"> (locked, Plus)</span></span><span class="in88-lk" aria-hidden="true">' + LOCK + "</span>") + "</li>";
          }).join("") + "</ol></div>" : "") +
        '<div class="in88-cta">' + (plus ? '<button type="button" class="btn in88-btn" data-indie="' + esc(p.slug) + '">Open the full guide</button>' :
          (pubPlus() ? '<a class="btn in88-btn in88-btn-main" href="' + href("pricing") + '">Unlock all ' + total + ' steps with Plus · ' + esc(price) + '</a>' : '<p class="in88-soon"><strong>Full guides launch with SkillReceipt Plus: coming soon.</strong> The first ' + N + ' steps above are free to read now.</p>') +
          '<button type="button" class="btn btn-ghost in88-btn" data-indie="' + esc(p.slug) + '">Open the illustrated guide</button>') + "</div></div>";
    }
    return '<section class="in9-job in88 glow9' + (plus ? " is-plus" : "") + '" aria-labelledby="in9-job-h" data-in88><div class="in88-top"><div class="in9-job-art in88-art" aria-hidden="true"><img src="' + cover(list[0]) + '" alt="" width="480" height="320"></div><div class="in9-job-body in88-intro">' +
      '<p class="eyebrow">' + (plus ? "Plus · unlocked" : '<span class="in9-lk">' + LOCK + "</span> Plus") + '</p><h2 id="in9-job-h">Go independent</h2><p>Want to do this work for yourself, as a contractor or your own business? Step-by-step: licenses, insurance, getting contracts, pricing and quarterly taxes.</p></div></div>' +
      (paths.length > 1 ? '<div class="in88-tabs" role="group" aria-label="Choose an independent path">' + paths.map(function (p, i) { return '<button type="button" class="in88-tab' + (i === 0 ? " is-on" : "") + '" data-in88-tab="' + esc(p.slug) + '" aria-pressed="' + (i === 0) + '">' + esc(p.title) + "</button>"; }).join("") + "</div>" : "") +
      paths.map(function (p, i) { return pane(p, i === 0); }).join("") +
      '<p class="in88-fine">Education, not an earnings promise. Requirements differ by state and change; confirm with the official sources linked in each step. Not legal, tax or insurance advice.</p>' +
      '<p class="in88-all"><a href="' + href("independent") + '">All ' + D.paths.length + ' independent paths <span aria-hidden="true">→</span></a></p></section>';
  };

  /* ---------- career paths tab ---------- */
  window.SR_INDIE_PANE = function () {
    var plus = isPlus(), keys = Object.keys(D.groups);
    return '<div class="pth9-intro"><h2>Go independent: independent and subcontractor paths</h2><p class="sub">' + D.paths.length + " paths, from owner-operator trucking to 1099 trade subcontracting. Each one walks through the license, business setup, insurance, getting contracts, pricing, paperwork and quarterly taxes, with official sources. " + (plus ? "Unlocked with Plus." : (freeN() === 1 ? "Step 1 of each is free; Plus unlocks the rest." : "The first " + freeN() + " steps of each are free; Plus unlocks the rest.")) + "</p></div>" +
      keys.map(function (k) { var ps = D.paths.filter(function (p) { return p.gk === k; }); return '<h3 class="in9-gh">' + esc(D.groups[k]) + ' <small>' + ps.length + '</small></h3><div class="in9-chips">' + ps.map(function (p) { return '<button type="button" class="chip9 in9-chip" data-indie="' + esc(p.slug) + '">' + (plus ? "" : '<span class="in9-lk">' + LOCK + "</span>") + esc(p.title) + "</button>"; }).join("") + "</div>"; }).join("") +
      '<p class="row9"><a class="btn" href="' + href("independent") + '">See all independent paths</a></p>';
  };

  /* ---------- Make Money catalog category ---------- */
  if (window.SR_MONEY && SR_MONEY.catalog && !SR_MONEY.__indie) {
    SR_MONEY.__indie = 1;
    D.paths.forEach(function (p) { SR_MONEY.catalog.push({ title: p.title, category: "Independent & Subcontractor", summary: p.teaser, indie: p.slug, licenses: (p.steps[1].list || []).slice(0, 2).map(function (l) { return l.t; }) }); });
    if (window.SR_CATALOG_RENDER) SR_CATALOG_RENDER();
  }

  page();
  /* the Career paths page may have rendered before this file loaded */
  var pt = document.querySelector('[data-ptab="indie"][aria-selected="true"], [data-ptab="indie"].is-on'); if (pt && document.getElementById("paths9") && !document.querySelector("#paths9 .in9-chip")) pt.click();
})();
