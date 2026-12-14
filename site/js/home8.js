/* SkillReceipt v8 home: popular-roadmap filters and the members-only "Make money" guide shelf. */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var SINGLE = !!window.SR_SINGLE;

  /* ---- Popular roadmaps: category chips + show all ---- */
  var grid = document.getElementById("pop-grid"), more = document.getElementById("pop-more");
  var tabs = document.querySelectorAll("[data-pop-tab]"), expanded = false;
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      var k = t.getAttribute("data-pop-tab");
      tabs.forEach(function (x) { x.classList.toggle("is-on", x === t); x.setAttribute("aria-pressed", x === t ? "true" : "false"); });
      if (grid) {
        /* v64: "All" goes back to the short list of popular roadmaps unless the visitor already expanded it */
        if (k !== "all") { grid.classList.add("show-all"); if (more) more.hidden = true; }
        else if (!expanded) { grid.classList.remove("show-all"); if (more) more.hidden = false; }
        grid.querySelectorAll("[data-pcat]").forEach(function (c) { c.hidden = !(k === "all" || c.getAttribute("data-pcat").split(" ").indexOf(k) >= 0); });
      }
    });
  });
  if (more && grid) more.addEventListener("click", function () { expanded = true; grid.classList.add("show-all"); more.hidden = true; });

  /* ---- Make money (members): 48 step-by-step guides + 270-way catalog (counts from data/money-guides.js) ---- */
  var M = window.SR_MONEY || { guides: [], catalog: [] };
  var LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
  var ICONS = {
    invest: '<path d="M6 34 18 22l8 8 16-16"/><path d="M34 14h8v8"/>',
    crypto: '<path d="M14 10h12a7 7 0 0 1 0 14H14zM14 24h14a7 7 0 0 1 0 14H14zM18 6v4M24 6v4M18 38v4M24 38v4"/>',
    creator: '<rect x="6" y="12" width="26" height="22" rx="4"/><path d="m32 20 10-6v18l-10-6"/>',
    online: '<rect x="6" y="8" width="36" height="28" rx="3"/><path d="M6 16h36M16 42h16M24 36v6"/>',
    shop: '<path d="M8 18h32l-3 22H11z"/><path d="M17 18v-4a7 7 0 0 1 14 0v4"/>',
    freelance: '<rect x="6" y="14" width="36" height="24" rx="4"/><path d="M17 14v-4h14v4M6 24h36"/>',
    gig: '<circle cx="14" cy="34" r="5"/><circle cx="36" cy="34" r="5"/><path d="M14 34h8l6-14h6l2 14M20 16h8"/>',
    home: '<path d="M6 22 24 8l18 14v18H6z"/><path d="M19 40V29h10v11"/>',
    teach: '<path d="M4 18 24 9l20 9-20 9z"/><path d="M12 22v9c0 3 6 6 12 6s12-3 12-6v-9"/>',
    local: '<path d="M30 8l10 10-18 18H12V26z"/><path d="M26 12l10 10"/>',
    food: '<path d="M10 22h28a14 14 0 0 1-28 0zM24 8v8M18 10v6M30 10v6"/>',
    media: '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="5"/>',
    pro: '<path d="M12 40V12h18l6 6v22z"/><path d="M18 22h12M18 28h12M18 34h8"/>',
    tasks: '<rect x="10" y="8" width="28" height="34" rx="3"/><path d="m16 18 3 3 5-5M16 30l3 3 5-5M28 19h4M28 31h4"/>',
    share: '<circle cx="14" cy="24" r="5"/><circle cx="34" cy="14" r="5"/><circle cx="34" cy="34" r="5"/><path d="m18 22 12-6M18 26l12 6"/>',
    other: '<circle cx="24" cy="24" r="16"/><path d="M24 16v16M16 24h16"/>'
  };
  function kind(cat) {
    var c = String(cat || "").toLowerCase();
    if (/crypto|web3/.test(c)) return "crypto"; if (/invest|trad/.test(c)) return "invest";
    if (/creator|content/.test(c)) return "creator"; if (/e-commerce|selling/.test(c)) return "shop";
    if (/digital product|software/.test(c)) return "online"; if (/freelance|online service/.test(c)) return "freelance";
    if (/gig|driv|deliver/.test(c)) return "gig"; if (/real estate|rental/.test(c)) return "home";
    if (/teach|coach|care/.test(c)) return "teach"; if (/local|home service/.test(c)) return "local";
    if (/food|farm|handmade/.test(c)) return "food"; if (/creative|media/.test(c)) return "media";
    if (/licensed|professional/.test(c)) return "pro"; if (/research|testing|micro/.test(c)) return "tasks";
    if (/asset|shar/.test(c)) return "share"; if (/independent|subcontract/.test(c)) return "freelance"; return "other";
  }
  function ico(k, extra) { return '<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + ">" + (ICONS[k] || ICONS.other) + "</svg>"; }
  /* palette-matched placeholder art for steps that have no illustration yet */
  function placeholder(k, n) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320"><rect width="480" height="320" rx="20" fill="#E8F0FC"/>' +
      '<circle cx="420" cy="-10" r="110" fill="#fff" opacity=".6"/><circle cx="40" cy="330" r="90" fill="#fff" opacity=".55"/>' +
      '<rect x="150" y="70" width="180" height="180" rx="36" fill="#fff" stroke="#8C9196" stroke-width="3"/>' +
      '<g transform="translate(192 112) scale(2)" fill="none" stroke="#004FCB" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[k] || ICONS.other) + "</g>" +
      (n ? '<circle cx="330" cy="76" r="26" fill="#004FCB"/><text x="330" y="86" text-anchor="middle" font-family="Noto Sans,Arial,sans-serif" font-size="28" font-weight="800" fill="#fff">' + n + "</text>" : "") +
      '<rect x="60" y="272" width="140" height="10" rx="5" fill="#8C9196" opacity=".45"/><rect x="214" y="272" width="80" height="10" rx="5" fill="#8C9196" opacity=".3"/></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function pricing() { return SINGLE ? "#pricing" : ((document.body && document.body.getAttribute("data-root")) || "") + "pricing.html"; }
  var BYSLUG = {}; (M.guides || []).forEach(function (g) { BYSLUG[g.slug] = g; });

  /* one dialog for both guides and catalog items, attached to <body> so it also works on roadmap pages */
  var dlg = document.getElementById("m-money");
  if (!dlg) {
    dlg = document.createElement("dialog"); dlg.className = "sr-modal m-money"; dlg.id = "m-money"; dlg.setAttribute("aria-labelledby", "m-money-t");
    dlg.innerHTML = '<div class="sr-modal-head"><h2 id="m-money-t">Guide</h2><button type="button" class="sr-x" data-close aria-label="Close">×</button></div><div class="sr-modal-body" id="m-money-body"></div>';
    document.body.appendChild(dlg);
  } else if (dlg.parentNode !== document.body) document.body.appendChild(dlg);
  function facts(o) {
    return '<dl class="mm-facts">' + [["Startup cost", o.startup_cost], ["Skill", o.skill_level], ["Risk", o.risk_level]].filter(function (x) { return x[1]; })
      .map(function (x) { return "<div><dt>" + x[0] + "</dt><dd>" + esc(x[1]) + "</dd></div>"; }).join("") + "</dl>";
  }
  var CTA = function () { var pubPlus = !window.SR_CONFIG || !window.SR_CONFIG.launch || window.SR_CONFIG.launch.publicPlus !== false, fn = freeN(); return pubPlus ? '<div class="mm-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>Free preview: the first ' + fn + ' steps. Unlock every step with Plus · ' + plusLabel() + ' launch price</strong><small>Plus members get the full guide: every step, first-week plan, costs, rules, mistakes, scams to avoid and sources.</small></div><a class="btn" href="' + pricing() + '">Get Plus</a></div>' : '<div class="mm-cta"><span class="mm-lock">' + LOCK + '</span><div><strong>The first ' + fn + ' steps are free today</strong><small>Full multi-step guides launch with SkillReceipt Plus — coming soon.</small></div></div>'; };
  var DISC = '<p class="cite mm-disc">Educational only. No income is promised or implied; results vary and many people earn little or nothing. Not financial, investment, legal or tax advice. Platform names are used only to describe them; no affiliation or endorsement.</p>';
  function openModal() { if (window.SR_OPEN_MODAL) window.SR_OPEN_MODAL("m-money", document.activeElement); else if (dlg.showModal) dlg.showModal(); }
  function isPlus() { return !!(window.SRAcct && window.SRAcct.isPlus()); }
  /* v89: free preview = the first N steps (default 3) of every guide, category playbook and independent path. This is a client-side
     display setting, not server-side protection (the data files are public). SR_CONFIG.launch.freeSteps (or the older indieFreeSteps) changes it. */
  function freeN() { var c = (window.SR_CONFIG || {}).launch || {}, n = parseInt(c.freeSteps != null ? c.freeSteps : c.indieFreeSteps, 10); return n >= 1 && n <= 11 ? n : 3; }
  window.SR_FREE_STEPS = freeN;
  function plusLabel() { return ((window.SR_CONFIG || {}).payments || {}).plusPriceLabel || "$2.99/mo"; }
  function topNote(cat) {
    var fin = /crypto|web3|invest|trad/i.test(cat || "");
    return '<p class="ctx9 ctx9-top" role="note"><strong>Education, not an earnings promise.</strong> Results vary; many people earn little or nothing.' + (fin ? " <strong>Not financial advice; you can lose money.</strong> We don’t promote any coin, token, broker or exchange." : "") + "</p>";
  }
  function extras(m) {
    var L = [["first_week", "Your first week"], ["costs", "Costs to plan for"], ["compliance", "Rules, permits and taxes"], ["common_mistakes", "Common mistakes"], ["scams_to_avoid", "Scams to avoid"]];
    return L.filter(function (x) { return m[x[0]] && m[x[0]].length; }).map(function (x) { return '<details class="det9 mm-x"><summary>' + x[1] + "</summary><ul>" + m[x[0]].map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></details>"; }).join("") +
      (m.sources && m.sources.length ? '<details class="det9 mm-x"><summary>Sources</summary><ul class="cite-list">' + m.sources.map(function (u) { return /^https?:/.test(u) ? '<li><a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)) + "</a></li>" : "<li>" + esc(u) + "</li>"; }).join("") + "</ul></details>" : "");
  }
  function openGuide(slug) {
    var g = BYSLUG[slug]; if (!g) return;
    var k = kind(g.category), body = document.getElementById("m-money-body");
    var MEMALL = window.SR_MONEY_MEMBERS ? window.SR_MONEY_MEMBERS[slug] : null, MEM = isPlus() ? MEMALL : null, FN = freeN();
    document.getElementById("m-money-t").textContent = g.title;
    body.innerHTML = topNote(g.category) + '<p class="mm-cat"><span class="mc-badge' + (MEM ? " mc-badge-on" : "") + '">' + (MEM ? "Plus · unlocked" : "Free preview · first " + FN + " steps") + "</span> " + esc(g.category) + "</p>" +
      '<p class="mm-teaser">' + esc(g.teaser) + "</p>" + facts(g) +
      '<ol class="mm-steps8">' + (function () { var ART = window.SR_ILL ? SR_ILL.guide(g.steps.map(function (st, x) { return { title: st.title, alt: st.alt, body: x === 0 ? st.body : (MEM || x < FN) && MEMALL ? MEMALL.steps[x] : "" }; }), g.slug, g.category) : []; return g.steps.map(function (st, x) {
        var img = st.img || ART[x] || placeholder(k, x + 1), open = x < FN || !!MEM, txt = x === 0 ? st.body : open && MEMALL ? MEMALL.steps[x] : "";
        return '<li class="' + (open ? "is-open" : "is-locked") + '"><figure class="mm-art"><img src="' + img + '" alt="' + esc(open ? st.alt : "") + '" loading="lazy" width="480" height="320">' + (open ? "" : '<span class="mm-art-lock">' + LOCK + "</span>") + "</figure>" +
          '<div class="mm-txt"><span class="mm-n">' + (x + 1) + "</span><strong>" + esc(st.title) + "</strong>" + (open ? "<p>" + esc(txt || "") + "</p>" : '<p class="mm-locked-line">' + LOCK + " Plus members</p>") + "</div></li>";
      }).join(""); })() + "</ol>" + (MEM ? extras(MEM) : CTA()) + (g.disclaimer ? '<p class="cite">' + esc(g.disclaimer) + "</p>" : "") + DISC +
      (g.reviewed ? '<p class="cite">Last reviewed ' + esc(g.reviewed) + ".</p>" : "");
    openModal();
  }
  /* v10: category playbook (every catalog category has one) */
  function playbook(cat, plus, seed) {
    var C = window.SR_MONEY_CATS && SR_MONEY_CATS[cat]; if (!C) return "";
    var ART = window.SR_ILL ? C.steps.map(function (st, x) { return SR_ILL.img({ m: st.m, n: x + 1, seed: seed || cat, bg: x }); }) : [];
    function L(t, a) { return a && a.length ? '<div class="pb9-box"><h4>' + t + "</h4><ul>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" : ""; }
    return '<section class="pb9"><h3>' + esc(cat) + ': how this category works</h3><p>' + esc(C.intro) + '</p><ol class="mm-steps8 pb9-steps">' + C.steps.map(function (st, x) {
        var open = plus || x < freeN();
        return '<li class="' + (open ? "is-open" : "is-locked") + '"><figure class="mm-art">' + (ART[x] ? '<img src="' + ART[x] + '" alt="" loading="lazy" width="480" height="320">' : "") + (open ? "" : '<span class="mm-art-lock">' + LOCK + "</span>") + '</figure><div class="mm-txt"><span class="mm-n">' + (x + 1) + "</span><strong>" + esc(st.title) + "</strong>" + (open ? "<p>" + esc(st.body) + "</p>" : '<p class="mm-locked-line">' + LOCK + " Plus members</p>") + "</div></li>";
      }).join("") + "</ol>" + (plus ? '<div class="pb9-grid">' + L("Rules, permits and taxes", C.rules) + L("Scams to avoid", C.scams) + "</div>" +
        '<details class="det9 mm-x"><summary>Official sources</summary><ul class="cite-list">' + C.sources.map(function (x) { return '<li><a href="' + esc(x.u) + '" target="_blank" rel="noopener noreferrer">' + esc(x.t) + "</a></li>"; }).join("") + "</ul></details>" : "") + "</section>";
  }
  window.SR_PLAYBOOK = playbook;
  function openItem(o) {
    if (o.indie && window.SR_INDIE_OPEN) { window.SR_INDIE_OPEN(o.indie); return; }
    if (o.guide && BYSLUG[o.guide]) { openGuide(o.guide); return; }
    document.getElementById("m-money-t").textContent = o.title;
    document.getElementById("m-money-body").innerHTML = '<p class="mm-cat"><span class="mc-badge">Members</span> ' + esc(o.category) + "</p>" +
      '<figure class="mm-art mm-art-one"><img src="' + (window.SR_ILL ? SR_ILL.cover(o.title, o.category, o.title + " " + o.summary + " " + (o.licenses || []).join(" ")) : placeholder(kind(o.category))) + '" alt="" width="480" height="320"></figure>' +
      '<p class="mm-teaser">' + esc(o.summary) + "</p>" + facts(o) +
      (o.licenses && o.licenses.length ? '<p class="mm-lic"><strong>Licenses or permits to check:</strong> ' + o.licenses.map(esc).join("; ") + "</p>" : "") +
      playbook(o.category, isPlus(), o.title) + (isPlus() ? '<p class="cite">Want a dedicated step-by-step guide for “' + esc(o.title) + '”? Request it from Account → Roadmaps; Plus requests go first.</p>' : CTA()) + DISC;
    document.getElementById("m-money-body").insertAdjacentHTML("afterbegin", topNote(o.category));
    openModal();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-open-guide]") : null;
    if (t) { e.preventDefault(); openGuide(t.getAttribute("data-open-guide")); }
  });

  function tabsHtml(list, cur, attr) {
    var cats = [];
    list.forEach(function (g) { if (g.category && cats.indexOf(g.category) < 0) cats.push(g.category); });
    return ['<button type="button" class="ftab' + (cur === "all" ? " is-on" : "") + '" ' + attr + '="all" aria-pressed="' + (cur === "all") + '">All <small>' + list.length + "</small></button>"].concat(cats.map(function (c) {
      var n = list.filter(function (g) { return g.category === c; }).length;
      return '<button type="button" class="ftab' + (cur === c ? " is-on" : "") + '" ' + attr + '="' + esc(c) + '" aria-pressed="' + (cur === c) + '">' + esc(c) + " <small>" + n + "</small></button>";
    })).join("");
  }
  /* v11: ONE Make Money library. v8–v10 showed two sections here: the illustrated Plus guides (#money-grid) and,
     below them, the opportunity catalog (270 ways today) in which those same guides appeared again.
     They are now one list with one search box, one type filter and one category filter. Full guides sort first. */
  var cg = document.getElementById("catalog-grid");
  if (cg) {
    var CC = "all", TY = "all", Q = "", CAT = M.catalog || [], SHOWN = 24, cmore = document.getElementById("catalog-more");
    var qi = document.getElementById("mm-q");
    /* ?q= and ?cat= (multi-file) or #make-money/q=...&cat=... (single file); search intents route here (remote, seasonal, side hustle) */
    var rawq = (location.search || "") + "&" + (location.hash.indexOf("#make-money/") === 0 ? location.hash.slice(12) : "");
    var mq = /(?:^|[?&])q=([^&]*)/.exec(rawq), mc = /(?:^|[?&])cat=([^&]*)/.exec(rawq);
    if (mq && qi) { Q = decodeURIComponent(mq[1].replace(/\+/g, " ")); qi.value = Q; }
    if (mc) { var cn = decodeURIComponent(mc[1].replace(/\+/g, " ")); if (CAT.some(function (o) { return o.category === cn; })) CC = cn; }
    /* v89: ?type=guide|overview|indie (the old /independent page lands here with type=indie) and ?i=<independent path id> */
    var mt = /(?:^|[?&])type=(guide|overview|indie)(?:&|$)/.exec(rawq); if (mt) TY = mt[1];
    function typeOf(o) { return o.guide && BYSLUG[o.guide] ? "guide" : o.indie ? "indie" : "overview"; }
    function textOf(o, titleOnly) { if (titleOnly) return o.title; var g = o.guide && BYSLUG[o.guide]; return [o.title, o.category, o.summary, (o.licenses || []).join(" "), g ? g.teaser : "", g ? g.steps.map(function (x) { return x.title; }).join(" ") : ""].join(" "); }
    function ordered() { var r = { guide: 0, overview: 1, indie: 2 }; return CAT.map(function (o, i) { return { o: o, i: i }; }).sort(function (a, b) { return r[typeOf(a.o)] - r[typeOf(b.o)] || a.i - b.i; }).map(function (x) { return x.o; }); }
    function typeTabs(base) {
      var T = [["all", "Everything"], ["guide", "Full step-by-step guides"], ["overview", "Quick overviews"], ["indie", "Work for yourself"]];
      return T.map(function (t) { var n = t[0] === "all" ? base.length : base.filter(function (o) { return typeOf(o) === t[0]; }).length; return '<button type="button" class="ftab mm11-ty' + (TY === t[0] ? " is-on" : "") + '" data-mm-type="' + t[0] + '" aria-pressed="' + (TY === t[0]) + '">' + t[1] + " <small>" + n + "</small></button>"; }).join("");
    }
    var renderC = function () {
      var all = ordered();
      var searched = Q && window.SR_FIND ? window.SR_FIND(all, Q, textOf) : all;
      var byType = searched.filter(function (o) { return TY === "all" || typeOf(o) === TY; });
      var tt = document.getElementById("mm-types"); if (tt) tt.innerHTML = typeTabs(searched);
      document.getElementById("catalog-tabs").innerHTML = tabsHtml(byType, CC, "data-cat-tab");
      if (CC !== "all" && !byType.some(function (o) { return o.category === CC; })) CC = "all";
      var list = byType.filter(function (o) { return CC === "all" || o.category === CC; });
      var ci = document.getElementById("catalog-intro"); if (!ci) { ci = document.createElement("div"); ci.id = "catalog-intro"; cg.parentNode.insertBefore(ci, cg); }
      var CI = CC !== "all" && window.SR_MONEY_CATS && SR_MONEY_CATS[CC];
      ci.className = CI ? "cat-intro9" : ""; ci.innerHTML = CI ? '<div class="cat-intro9-art" aria-hidden="true">' + (window.SR_ILL ? '<img src="' + SR_ILL.img({ m: CI.steps[0].m, s: CI.steps[1] && CI.steps[1].m, seed: CC }) + '" alt="" width="480" height="320">' : "") + '</div><div><h3>' + esc(CC) + "</h3><p>" + esc(CI.intro) + '</p><button type="button" class="btn btn-sm" data-cat-pb>How this category works' + (isPlus() ? "" : " (step 1 free)") + "</button></div>" : "";
      var pbb = ci.querySelector("[data-cat-pb]"); if (pbb) pbb.onclick = function () { document.getElementById("m-money-t").textContent = CC; document.getElementById("m-money-body").innerHTML = topNote(CC) + playbook(CC, isPlus()) + (isPlus() ? "" : CTA()) + DISC; openModal(); };
      var pl = isPlus();
      cg.innerHTML = list.slice(0, SHOWN).map(function (o) {
        var i = CAT.indexOf(o), k = kind(o.category), ty = typeOf(o), g = ty === "guide" ? BYSLUG[o.guide] : null;
        var n = g ? g.steps.length : ty === "indie" && window.SR_INDIE ? ((SR_INDIE.paths.filter(function (p) { return p.slug === o.indie; })[0] || {}).steps || []).length : 0;
        var art = window.SR_ILL ? SR_ILL.cover(o.guide || o.indie || o.title, o.category, o.title + " " + o.summary + " " + (o.licenses || []).join(" ")) : placeholder(k);
        return '<button type="button" class="cat-card mm11-card mm11-' + ty + (pl ? " is-unlocked" : " is-locked") + '" data-item="' + i + '" aria-haspopup="dialog"><span class="mm11-thumb"><img src="' + art + '" alt="" loading="lazy" width="480" height="320">' +
          (pl ? "" : '<span class="mc-lock" title="Plus members">' + LOCK + "</span>") + '</span><span class="cc-body"><span class="cc-top"><span class="cc-cat">' + esc(o.category) + "</span>" +
          (ty === "guide" ? '<span class="cc-guide">Full guide</span>' : ty === "indie" ? '<span class="cc-guide cc-indie">Full path</span>' : '<span class="cc-ov">Overview</span>') + "</span><strong>" + esc(o.title) + '</strong><span class="cc-sum">' + esc(g ? g.teaser : o.summary) + '</span><span class="cc-meta">' +
          [o.startup_cost && "Start: " + o.startup_cost, o.risk_level && "Risk: " + o.risk_level].filter(Boolean).map(esc).join(" · ") + '</span><span class="mm11-foot">' +
          (n ? n + " illustrated steps · " : "5-step category playbook · ") + (pl ? "Open" : "First " + freeN() + " steps free") + ' <span aria-hidden="true">→</span></span></span>' + (pl ? '<span class="cc-open" title="Unlocked with Plus">Open</span>' : '<span class="cc-lock" title="Plus members">' + LOCK + "</span>") + "</button>";
      }).join("");
      var em = document.getElementById("mm-empty");
      if (em) em.innerHTML = list.length ? "" : '<p class="aj-empty">Nothing matches “' + esc(Q) + '”' + (CC !== "all" || TY !== "all" ? " with these filters" : "") + '. Try another word' + (CC !== "all" || TY !== "all" ? ' or <button type="button" class="link-btn" data-mm-clear>clear filters</button>' : "") + ".</p>" + (window.SR_SUGGEST_BOX ? SR_SUGGEST_BOX(Q, "make-money-search") : "");
      SHOWN = Math.min(SHOWN, Math.max(24, list.length));
      var left = Math.max(0, list.length - SHOWN), shown = Math.min(SHOWN, list.length);
      if (cmore) { cmore.hidden = left === 0; cmore.style.display = left === 0 ? "none" : ""; cmore.textContent = "Show " + Math.min(48, left) + " more (" + left + " left)"; }
      var cnt = document.getElementById("catalog-count"); if (cnt) cnt.textContent = "Showing " + shown + " of " + list.length + (Q ? " matches" : CC === "all" ? " ways" : " in " + CC) + " · " + CAT.length + " total";
    };
    renderC();
    window.SR_CATALOG_RENDER = renderC;
    if (!window.SR_ILL) window.addEventListener("load", renderC);
    if (!cg.__sr) { cg.__sr = 1; cg.addEventListener("click", function (e) { var c = e.target.closest("[data-item]"); if (c) openItem(CAT[+c.getAttribute("data-item")]); }); }
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-cat-tab]"); if (t) { CC = t.getAttribute("data-cat-tab"); SHOWN = 24; renderC(); return; }
      var y = e.target.closest("[data-mm-type]"); if (y) { TY = y.getAttribute("data-mm-type"); CC = "all"; SHOWN = 24; renderC(); return; }
      var go = e.target.closest("[data-mm-go]");
      if (go) {
        var gv = go.getAttribute("data-mm-go"), gp = gv.split(":"); TY = "all"; CC = "all"; Q = ""; if (qi) qi.value = ""; SHOWN = 24;
        if (gp[0] === "type") TY = gp[1]; else if (gp[0] === "cat") CC = gv.slice(4);
        renderC(); var tgt = document.getElementById("mm-types"); if (tgt && tgt.scrollIntoView) tgt.scrollIntoView({ behavior: window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); return;
      }
      if (e.target.closest("[data-mm-clear]")) { TY = "all"; CC = "all"; SHOWN = 24; renderC(); }
    });
    if (qi && !qi.__sr) {
      qi.__sr = 1; var tmo;
      qi.addEventListener("input", function () { clearTimeout(tmo); tmo = setTimeout(function () { Q = qi.value.trim(); SHOWN = 24; renderC(); }, 120); });
      var qf = qi.closest("form"); if (qf) qf.addEventListener("submit", function (e) { e.preventDefault(); Q = qi.value.trim(); renderC(); });
      document.querySelectorAll("[data-mm-fill]").forEach(function (b) { b.addEventListener("click", function () { qi.value = b.getAttribute("data-mm-fill"); Q = qi.value; SHOWN = 24; renderC(); }); });
    }
    if (cmore && !cmore.__sr) { cmore.__sr = 1; cmore.addEventListener("click", function () { SHOWN += 48; renderC(); }); }
    window.addEventListener("sr:auth", renderC);
    var gm = /[?&]g=([\w-]+)/.exec(location.search) || /^#make-money\/([\w-]+)/.exec(location.hash);
    if (gm && BYSLUG[gm[1]]) setTimeout(function () { openGuide(gm[1]); }, 300);
    var im = /(?:^|[?&])i=([\w-]+)/.exec(location.search);
    if (im) setTimeout(function () { if (window.SR_INDIE_OPEN) window.SR_INDIE_OPEN(im[1]); }, 350);
    /* v89: free-preview banner on the combined page (hidden for Plus members) */
    var bn = document.getElementById("mm-banner");
    if (bn) {
      var drawBn = function () {
        if (isPlus()) { bn.innerHTML = ""; return; }
        var pubPlus = !window.SR_CONFIG || !window.SR_CONFIG.launch || window.SR_CONFIG.launch.publicPlus !== false, fn = freeN();
        bn.innerHTML = '<div class="mm-cta in9-cta mm89-banner"><span class="mm-lock">' + LOCK + '</span><div><strong>Free preview: the first ' + fn + ' steps of every guide and path' + (pubPlus ? ' · unlock all steps with Plus · ' + plusLabel() : "") + '</strong><small>' + (pubPlus ? 'Plus unlocks every step of every guide and independent path: licenses, insurance, contracts, pricing, paperwork, taxes, first-week plans and sources. Launch price; cancel any time.' : 'Plus is coming soon. Until then the first ' + fn + ' steps are free to read.') + '</small></div>' + (pubPlus ? '<a class="btn" href="' + pricing() + '">Get Plus</a>' : "") + '</div>';
      };
      drawBn(); window.addEventListener("sr:auth", drawBn);
    }
  }
})();
