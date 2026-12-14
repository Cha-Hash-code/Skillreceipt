/* SkillReceipt v4 — "All jobs" directory and per-job roadmap pages.
   Works in the multi-file preview (all-jobs.html, job.html?c=CODE) and in the single-file
   preview (#all-jobs, #all-jobs/q=..., #job/CODE). Data: window.SR_JOBS (data/jobs-data.js). */
(function () {
  var D = window.SR_JOBS;
  if (!D) return;
  var SINGLE = !!window.SR_SINGLE;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  /* v28: pre-rendered roadmap pages keep generic, site-wide sections out of the first render (they open on request) */
  var CUR28 = false, EXP28 = { sg: false, extras: false, alt: false, more: false };
  /* v88: roadmap dropdowns. One summary builder shared by every collapsible roadmap section (details/summary:
     native keyboard + screen-reader support, 44px+ tap target, chevron). Behaviour (deep links, saved open state)
     lives in v13.js; markup is built here and by fees72.js / v12.js / v9-job.js / combo.js. */
  var CHEV88 = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  function dd88sum(o) {
    var L = o.lvl || 2;
    return '<summary class="dd88-sum"><span class="dd88-ico' + (o.num ? " dd88-num" : "") + '" aria-hidden="true">' + (o.num || o.ico || "") + '</span>' +
      '<h' + L + ' class="dd88-h"' + (o.hid ? ' id="' + o.hid + '"' : "") + '>' + (o.k ? '<span class="dd88-k">' + o.k + '</span>' : "") + '<span class="dd88-tt">' + o.t + '</span></h' + L + '>' +
      '<span class="dd88-m" data-dd88-m>' + (o.m || "") + '</span><span class="dd88-chev" aria-hidden="true">' + CHEV88 + '</span></summary>';
  }
  window.SR_DD88_SUM = dd88sum;
  function static28() { return !SINGLE && (window.SR_STATIC_SEO === 1 || !!(document.body && document.body.getAttribute("data-static-seo") === "1")); }
  var M = D.meta, JOBS = D.jobs, SLOTS = D.slots, P = D.partners;
  var BY = {};
  var TT = window.SR_TITLES || [], AL = window.SR_ALIASES || [], CE = window.SR_CERTS || null;
  JOBS.forEach(function (j, i) { BY[j.c] = j; j._s = (j.t + " " + j.c + " " + (j.bt || "") + " " + (M.groups[j.g] || "") + " " + (TT[i] || "").replace(/\|/g, " ; ")).toLowerCase(); });
  AL.forEach(function (a) { var j = BY[a.c]; if (j) j._s += " ; " + (a.t + " " + a.k.replace(/\|/g, " ; ")).toLowerCase(); });
  /* v15: extra titles (BLS SOC direct-match, RAPIDS, CareerOneStop license titles) once js/title-roadmaps.js loads them */
  var TXDONE = false;
  function addTX() { if (TXDONE || !window.SR_TX) return false; TXDONE = true; SR_TX.l.forEach(function (x) { var j = JOBS[x[1]]; if (j) { j._s += " ; " + x[0].toLowerCase(); (j._tx = j._tx || []).push(x[0]); } }); return true; }
  addTX();

  var STATIC_SLUGS = { "15-1251.00": "computer-programmers", "15-1252.00": "software-developers", "15-1253.00": "software-qa-analysts-testers", "15-1254.00": "web-developers", "15-1255.00": "web-digital-interface-designers", "15-1299.01": "web-administrators", "15-2051.00": "data-scientists", "15-2051.01": "business-intelligence-analysts", "29-1141.00": "registered-nurses", "29-1141.01": "acute-care-nurses", "29-1141.02": "advanced-practice-psychiatric-nurses", "29-1141.03": "critical-care-nurses", "29-1141.04": "clinical-nurse-specialists", "29-2061.00": "licensed-practical-nurses", "29-1171.00": "nurse-practitioners", "29-1071.00": "physician-assistants", "29-1051.00": "pharmacists", "29-2052.00": "pharmacy-technicians", "29-1123.00": "physical-therapists", "29-1122.00": "occupational-therapists", "29-1127.00": "speech-language-pathologists", "29-1126.00": "respiratory-therapists", "29-1292.00": "dental-hygienists", "29-1021.00": "dentists-general", "29-2034.00": "radiologic-technologists-and-technicians", "29-2035.00": "magnetic-resonance-imaging-technologists", "29-2032.00": "diagnostic-medical-sonographers", "29-2031.00": "cardiovascular-technologists-and-technicians", "29-2042.00": "emergency-medical-technicians", "29-2043.00": "paramedics", "29-2072.00": "medical-records-specialists", "29-2055.00": "surgical-technologists", "29-2011.00": "medical-and-clinical-laboratory-technologists", "29-2012.00": "medical-and-clinical-laboratory-technicians", "29-2056.00": "veterinary-technologists-and-technicians", "29-1131.00": "veterinarians", "29-2081.00": "opticians-dispensing", "29-1031.00": "dietitians-and-nutritionists", "29-1151.00": "nurse-anesthetists", "29-1161.00": "nurse-midwives", "29-1215.00": "family-medicine-physicians", "29-2053.00": "psychiatric-technicians", "29-1124.00": "radiation-therapists", "29-9091.00": "athletic-trainers", "29-1011.00": "chiropractors", "31-1131.00": "nursing-assistants", "31-9092.00": "medical-assistants", "31-9091.00": "dental-assistants", "31-9097.00": "phlebotomists", "31-1121.00": "home-health-aides", "31-1122.00": "personal-care-aides", "31-2021.00": "physical-therapist-assistants", "31-2011.00": "occupational-therapy-assistants", "31-9011.00": "massage-therapists", "31-9096.00": "veterinary-assistants-and-laboratory-animal-caretakers", "31-9093.00": "medical-equipment-preparers", "31-1133.00": "psychiatric-aides", "15-1212.00": "information-security-analysts", "15-1299.04": "penetration-testers", "15-1299.05": "information-security-engineers", "15-1299.06": "digital-forensics-analysts", "15-1232.00": "computer-user-support-specialists", "15-1231.00": "computer-network-support-specialists", "15-1244.00": "network-and-computer-systems-administrators", "15-1241.00": "computer-network-architects", "15-1211.00": "computer-systems-analysts", "15-1211.01": "health-informatics-specialists", "15-1242.00": "database-administrators", "15-1243.00": "database-architects", "15-1299.08": "computer-systems-engineers-architects", "15-1299.09": "information-technology-project-managers", "15-1255.01": "video-game-designers", "15-1299.07": "blockchain-engineers", "15-2041.00": "statisticians", "15-2031.00": "operations-research-analysts", "15-2011.00": "actuaries", "15-1221.00": "computer-and-information-research-scientists", "15-1299.02": "geographic-information-systems-technologists-and-technicians", "11-3021.00": "computer-and-information-systems-managers", "47-2111.00": "electricians", "47-2152.00": "plumbers-pipefitters-and-steamfitters", "47-2031.00": "carpenters", "47-2061.00": "construction-laborers", "47-4011.00": "construction-and-building-inspectors", "47-2073.00": "operating-engineers-and-other-construction-equipment-operators", "47-2141.00": "painters-construction-and-maintenance", "47-2181.00": "roofers", "47-2051.00": "cement-masons-and-concrete-finishers", "47-1011.00": "first-line-supervisors-of-construction-trades-and-extraction-workers", "47-2221.00": "structural-iron-and-steel-workers", "47-2211.00": "sheet-metal-workers", "47-2231.00": "solar-photovoltaic-installers", "47-4021.00": "elevator-and-escalator-installers-and-repairers", "47-2021.00": "brickmasons-and-blockmasons", "49-9021.00": "heating-air-conditioning-and-refrigeration-mechanics-and-installers", "49-3023.00": "automotive-service-technicians-and-mechanics", "49-3031.00": "bus-and-truck-mechanics-and-diesel-engine-specialists", "49-9071.00": "maintenance-and-repair-workers-general", "49-9041.00": "industrial-machinery-mechanics", "49-3011.00": "aircraft-mechanics-and-service-technicians", "49-9051.00": "electrical-power-line-installers-and-repairers", "49-9081.00": "wind-turbine-service-technicians", "49-2022.00": "telecommunications-equipment-installers-and-repairers-except-line-installers", "49-3042.00": "mobile-heavy-equipment-mechanics-except-engines", "49-9062.00": "medical-equipment-repairers", "49-3021.00": "automotive-body-and-related-repairers", "53-3032.00": "heavy-and-tractor-trailer-truck-drivers", "53-3033.00": "light-truck-drivers", "53-3051.00": "bus-drivers-school", "53-3052.00": "bus-drivers-transit-and-intercity", "53-7051.00": "industrial-truck-and-tractor-operators", "53-2011.00": "airline-pilots-copilots-and-flight-engineers", "53-2012.00": "commercial-pilots", "53-2021.00": "air-traffic-controllers", "53-3053.00": "shuttle-drivers-and-chauffeurs", "53-7021.00": "crane-and-tower-operators", "13-2011.00": "accountants-and-auditors", "13-1082.00": "project-management-specialists", "13-1111.00": "management-analysts", "13-1161.00": "market-research-analysts-and-marketing-specialists", "13-1071.00": "human-resources-specialists", "13-2051.00": "financial-and-investment-analysts", "13-2052.00": "personal-financial-advisors", "13-2072.00": "loan-officers", "13-2082.00": "tax-preparers", "13-1031.00": "claims-adjusters-examiners-and-investigators", "13-1151.00": "training-and-development-specialists", "13-1081.00": "logisticians", "13-2053.00": "insurance-underwriters", "51-4121.00": "welders-cutters-solderers-and-brazers", "51-4041.00": "machinists", "51-8031.00": "water-and-wastewater-treatment-plant-and-system-operators", "51-9161.00": "computer-numerically-controlled-tool-operators", "33-3051.00": "police-and-sheriffs-patrol-officers", "33-9032.00": "security-guards", "33-2011.00": "firefighters", "33-3012.00": "correctional-officers-and-jailers", "41-9022.00": "real-estate-sales-agents", "43-6013.00": "medical-secretaries-and-administrative-assistants", "43-3031.00": "bookkeeping-accounting-and-auditing-clerks", "23-2011.00": "paralegals-and-legal-assistants", "25-2021.00": "elementary-school-teachers-except-special-education", "39-5012.00": "hairdressers-hairstylists-and-cosmetologists", "39-9011.00": "childcare-workers", "11-9111.00": "medical-and-health-services-managers", "11-9021.00": "construction-managers", "43-4051.00": "customer-service-representatives" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function jobHref(c, v) {
    if (SINGLE) return "#job/" + c + (v ? "/" + v : "");
    if (!v && STATIC_SLUGS[c]) return root + "roadmaps/" + STATIC_SLUGS[c];
    return root + "job?c=" + encodeURIComponent(c) + (v ? "&v=" + encodeURIComponent(v) : "");
  }
  function allHref(q) { return SINGLE ? "#all-jobs" + (q ? "/q=" + encodeURIComponent(q) : "") : root + "all-jobs" + (q ? "?q=" + encodeURIComponent(q) : ""); }
  function money(w) { return w == null ? "—" : "$" + Math.round(w).toLocaleString("en-US"); }
  function pct(p) { return p == null ? "—" : (p > 0 ? "+" : "") + p.toFixed(1) + "%"; }
  function k(n) { return n == null ? "—" : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "M" : Math.round(n * 1000).toLocaleString("en-US"); }
  /* v67: BLS typical education is for the BLS series, not an O*NET detailed title.
     When pay already uses a broader BLS line (bm===1) and the O*NET Job Zone disagrees
     with that inherited education (e.g. Job Zone 3 vs a bachelor’s), show the Job Zone.
     When they agree, still label the education as belonging to the broader line. */
  function zoneEduConflict(j) {
    if (j.z == null || j.ed == null) return false;
    var lo = [null, 0, 1, 3, 5, 6][j.z], hi = [null, 1, 2, 4, 5, 7][j.z];
    return lo == null || j.ed < lo || j.ed > hi;
  }
  function eduFromBroader(j) { return j.bm === 1 && j.ed != null; }
  function eduUsesZone(j) { return (eduFromBroader(j) && j.z && zoneEduConflict(j)) || (j.ed == null && j.z); }
  function eduLabel(j) {
    if (eduFromBroader(j) && j.z && zoneEduConflict(j)) return M.jz[j.z];
    if (j.ed != null) return M.edu[j.ed];
    if (j.z) return M.jz[j.z];
    return "Not listed";
  }
  function eduCaption(j) {
    if (eduFromBroader(j) && j.z && zoneEduConflict(j)) return "O*NET Job Zone (BLS does not publish a typical entry education for this title)";
    if (eduFromBroader(j)) return "BLS typical entry for the broader line “" + j.bt + "”";
    if (j.ed != null) return "BLS typical entry";
    return j.z ? "O*NET Job Zone" : "";
  }
  function growthTag(p) {
    if (p == null) return "";
    if (p >= 7) return '<span class="tag tag-growth">Much faster than average</span>';
    if (p >= 4.5) return '<span class="tag tag-open">Faster than average</span>';
    if (p >= 2.5) return '<span class="tag tag-wide">About average</span>';
    if (p >= 0) return '<span class="tag tag-uncertain">Slower than average</span>';
    return '<span class="tag tag-narrow">Declining</span>';
  }
  function licTag(j) {
    var L = j.L || 0;
    if (!L) return "";
    var label = L === 3 ? "License in most states" : L === 2 ? "License in many states" : L === 1 ? "License in some states" : "Federal license";
    return '<span class="tag tag-gate">' + label + "</span>";
  }
  function resolve(u) {
    return u.replace(/\{\{AFF:([a-z_]+)\}\}/g, function (_, p) { return (P[p] && (P[p].affiliate_base || P[p].base)) || "#"; });
  }
  function slotLink(s) {
    if (s.kind === "program") {
      var p0 = s.partner && P[s.partner];
      return { href: resolve(s.url), token: s.url, partner: s.partner, paid: !!(p0 && p0.affiliate_base) };
    }
    for (var i = 0; i < (s.partners || []).length; i++) {
      var p = P[s.partners[i]];
      if (p && p.tpl && p.base) {
        var raw = p.tpl.replace("{q}", encodeURIComponent(s.query || s.name));
        return { href: resolve(raw), token: raw, partner: s.partners[i], paid: !!p.affiliate_base };
      }
    }
    return s.official ? { href: s.official, token: null, partner: null, paid: false } : null;
  }
  function pageHref(p) { return SINGLE ? "#" + p : (p === "index" ? (root || "./") : root + p); }
  function srcNotes(href) { return '<p class="src-notes"><a href="' + href + '">Sources &amp; data notes</a></p>'; }

  if (!window.__srJobSrcClick) {
    window.__srJobSrcClick = true;
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href="#job-sources"]');
      if (!a) return;
      var d = document.getElementById("job-sources");
      if (d) d.open = true;
    });
  }
  var DISCLOSURE = '<p class="aff-line" role="note">Some links are affiliate links; SkillReceipt may earn a commission at no extra cost to you. <a href="' + pageHref("affiliate-disclosure") + '">Details</a></p>';

  /* ---------------- All jobs ---------------- */
  var AJ = document.getElementById("aj-app");
  var state = { q: "", g: "", ed: "", lic: "", course: false, start: "", sort: "az", shown: 30 };
  function filtered() {
    var q = state.q.trim().toLowerCase(), words = q ? q.split(/\s+/) : [];
    var out = JOBS.filter(function (j) {
      if (state.g && j.g !== state.g) return false;
      if (state.ed !== "" && String(j.ed) !== state.ed) return false;
      if (state.lic === "any" && !j.L) return false;
      if (state.lic === "none" && j.L) return false;
      if (state.lic === "most" && j.L !== 3) return false;
      if (state.course && !(j.s && j.s.length)) return false;
      if (state.start === "entry" && !(j.en || (j.z && j.z <= 2))) return false;
      if (state.start === "appr" && !(window.SR_FIRST && window.SR_FIRST.rapids[j.c])) return false;
      for (var i = 0; i < words.length; i++) if (j._s.indexOf(words[i]) < 0) return false;
      return true;
    });
    var cmp = {
      az: function (a, b) { return a.t.localeCompare(b.t); },
      wage: function (a, b) { return (b.w || -1) - (a.w || -1); },
      growth: function (a, b) { return (b.p == null ? -99 : b.p) - (a.p == null ? -99 : a.p); },
      open: function (a, b) { return (b.o || -1) - (a.o || -1); },
    }[state.sort];
    return out.sort(cmp);
  }
  function altHit(j) {
    var q = state.q.trim().toLowerCase(); if (!q || j.t.toLowerCase().indexOf(q) >= 0) return "";
    var i = JOBS.indexOf(j), list = (TT[i] || "").split("|"), best = null;
    for (var x = 0; x < list.length; x++) if (list[x].toLowerCase().indexOf(q) >= 0 && (!best || list[x].length < best.length)) best = list[x];
    if (!best) AL.forEach(function (a) { if (!best && a.c === j.c && (a.t + "|" + a.k).toLowerCase().indexOf(q) >= 0) best = a.t; });
    if (!best) (j._tx || []).forEach(function (t) { if (t.toLowerCase().indexOf(q) >= 0 && (!best || t.length < best.length)) best = t; });
    return best ? '<p class="aj-alt">Matches “' + esc(best) + '” — part of this occupation</p>' : "";
  }
  function row(j) {
    var n = j.s ? j.s.length : 0;
    return '<a class="aj-row" href="' + jobHref(j.c) + '"><div><h3>' + esc(j.t) + "</h3>" + altHit(j) + '<p class="aj-meta">SOC ' + esc(j.c) + " · " + esc(M.groups[j.g]) + "</p>" +
      '<div class="aj-tags">' + growthTag(j.p) + licTag(j) + (n ? '<span class="tag tag-pay">' + n + (n === 1 ? " course match" : " course matches") + "</span>" : '<span class="tag tag-muted">No course match yet</span>') + (j.en || (j.z && j.z <= 2) ? '<span class="tag tag-entry">Entry-level</span>' : "") + (window.SR_FIRST && window.SR_FIRST.rapids[j.c] ? '<span class="tag tag-appr">Apprenticeship</span>' : "") + "</div></div>" +
      '<dl class="aj-figs"><div><dt>Median pay</dt><dd>' + money(j.w) + "</dd></div><div><dt>Growth</dt><dd>" + pct(j.p) + '</dd></div><div class="aj-edu"><dt>Typical entry</dt><dd>' + esc(eduLabel(j)) + "</dd></div></dl></a>";
  }
  function renderList() {
    var list = filtered();
    document.getElementById("aj-count").textContent = list.length === JOBS.length ? "" : list.length.toLocaleString("en-US") + (list.length === 1 ? " matching occupation" : " matching occupations"); /* v39: no catalog-size count */
    document.getElementById("aj-list").innerHTML = list.slice(0, state.shown).map(row).join("") || ('<p class="aj-empty">No occupations match. Try fewer words or clear a filter.</p>' + (window.SR_SUGGEST_BOX ? window.SR_SUGGEST_BOX((document.getElementById("aj-q") || {}).value || "", "directory-no-results") : ""));
    var more = document.getElementById("aj-more");
    more.hidden = list.length <= state.shown;
    more.textContent = "Show more (" + Math.min(30, list.length - state.shown) + " of " + (list.length - state.shown).toLocaleString("en-US") + " remaining)";
  }
  if (AJ) window.addEventListener("sr:titles-extra", function () { if (addTX() && state.q) renderList(); });
  if (AJ) {
    var gsel = document.getElementById("aj-group"), esel = document.getElementById("aj-edu");
    Object.keys(M.groups).forEach(function (g) {
      var n = JOBS.filter(function (j) { return j.g === g; }).length;
      gsel.insertAdjacentHTML("beforeend", '<option value="' + g + '">' + esc(M.groups[g]) + " (" + n + ")</option>");
    });
    M.edu.forEach(function (e, i) { esel.insertAdjacentHTML("beforeend", '<option value="' + i + '">' + esc(e) + "</option>"); });
    var qi = document.getElementById("aj-q");
    function bind(id, key, ev, fn) {
      document.getElementById(id).addEventListener(ev, function (e) { state[key] = fn ? fn(e.target) : e.target.value; state.shown = 30; renderList(); });
    }
    bind("aj-q", "q", "input"); bind("aj-group", "g", "change"); bind("aj-edu", "ed", "change");
    bind("aj-lic", "lic", "change"); bind("aj-sort", "sort", "change");
    bind("aj-course", "course", "change", function (t) { return t.checked; });
    if (document.getElementById("aj-start")) bind("aj-start", "start", "change");
    document.getElementById("aj-more").addEventListener("click", function () { state.shown += 30; renderList(); });
    document.getElementById("aj-reset").addEventListener("click", function () {
      state = { q: "", g: "", ed: "", lic: "", course: false, start: "", sort: "az", shown: 30 };
      if (document.getElementById("aj-start")) document.getElementById("aj-start").value = "";
      qi.value = ""; gsel.value = ""; esel.value = ""; document.getElementById("aj-lic").value = ""; document.getElementById("aj-sort").value = "az"; document.getElementById("aj-course").checked = false;
      renderList();
    });
    function readQuery(raw) {
      var m = /q=([^&]*)/.exec(raw || "");
      if (m) { state.q = decodeURIComponent(m[1].replace(/\+/g, " ")); qi.value = state.q; state.shown = 30; }
      var m2 = /start=(entry|appr)/.exec(raw || ""); if (m2 && document.getElementById("aj-start")) { state.start = m2[1]; document.getElementById("aj-start").value = m2[1]; }
    }
    readQuery(SINGLE ? location.hash : location.search);
    document.getElementById("aj-disclosure").innerHTML = DISCLOSURE;
    var withC = JOBS.filter(function (j) { return j.s && j.s.length; }).length, withL = JOBS.filter(function (j) { return j.L; }).length;
    document.getElementById("aj-stats").innerHTML =
      '<div><strong>' + withC + '</strong><span>with at least one matched course or exam prep</span></div>' +
      '<div><strong>' + withL + '</strong><span>with a state or federal license listed</span></div>';
    renderList();
    window.addEventListener("sr:route", function (e) { if (String(e.detail).indexOf("all-jobs") === 0) { readQuery(e.detail); renderList(); } });
  }

  /* ---------------- Job roadmap ---------------- */
  var JA = document.getElementById("job-app");
  function courseCard(id) {
    var s = SLOTS[id]; if (!s) return "";
    var l = slotLink(s);
    var pinfo = l && l.partner && P[l.partner];
    var unchosen = !!(pinfo && (pinfo.unchosen || pinfo.status === "partner not chosen"));
    /* v36: visitor wording only (no internal partner or course-selection notes). */
    var kind = s.kind === "program" ? "Program · page checked Nov 22, 2026" : s.kind === "exam_prep" ? "Exam prep · compare courses before you buy" : "Course type · varies by state or provider";
    var who = s.kind === "program" ? "Offered by " + s.provider : s.provider ? "Exam or credential from " + s.provider : (pinfo && !unchosen ? "Search courses on " + pinfo.label : unchosen ? "Use the official directory to find an approved provider" : "");
    var tf = "https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=" + encodeURIComponent(s.query || s.name);
    var label = s.kind === "program" ? "View program" : unchosen ? "Find a provider" : "Find a course";
    return '<div class="course-card"><p class="course-kind">' + esc(kind) + "</p><h3>" + esc(s.name) + "</h3>" + (who ? '<p class="course-by">' + esc(who) + "</p>" : "") +
      (s.note ? '<p class="course-by">' + esc(s.note) + "</p>" : "") +
      '<div class="course-actions">' +
      (l ? '<a class="btn btn-sm" href="' + esc(l.href) + '" target="_blank" rel="' + (l.paid ? "sponsored nofollow noopener noreferrer" : "noopener noreferrer") + '"' + (l.paid && l.token ? ' data-aff="' + esc(l.token) + '"' : "") + ">" + label + "</a>" : "") +
      (!l && !s.official ? '<a class="btn btn-sm" href="' + esc(tf) + '" target="_blank" rel="noopener noreferrer">Find training near you</a>' : "") + (s.official && (!l || host(l.href) !== host(s.official)) ? '<a class="btn btn-ghost btn-sm" href="' + esc(s.official) + '" target="_blank" rel="noopener noreferrer">Official info</a>' : "") +
      "</div></div>";
  }
  function host(u) { var m = /^https?:\/\/([^\/]+)/.exec(u || ""); return m ? m[1].replace(/^www\./, "") : u; }
  function stat(label, val, note, text) { return '<div class="stat"><span>' + label + "</span><strong" + (text ? ' class="stat-text"' : "") + ">" + val + "</strong>" + (note ? "<small>" + note + "</small>" : "") + "</div>"; }
  /* ---- Certifications (CareerOneStop + curated, cited) ---- */
  var LBL = { r: ["Required", "lvl-req"], s: ["State license", "lvl-req lvl-state"], c: ["Recommended", "lvl-rec"], h: ["Helpful", "lvl-help"] };
  /* priority order: do first → needed where licensed → often requested → optional extra (v58: neutral wording, no hiring claims) */
  var PRI = { r: ["1", "Do first", "Required by a federal rule for this work. Get these before you start."], s: ["2", "Needed in many states", "Required wherever your state licenses this job. Rules, fees and exams differ by state: check your state board."], c: ["3", "Often requested", "Often listed in job postings. Worth considering once the must-haves are done."], h: ["4", "Optional extra", "Related credentials. Optional: can strengthen your application."] };
  /* v58: no alphabetical fallback; ties keep the CareerOneStop order (Array.prototype.sort is stable) */
  function certRank(a, b) { return (b.tm || 0) - (a.tm || 0) || (b.x || 0) - (a.x || 0) || (b.e || 0) - (a.e || 0); }
  function sgHtml(url, ctx, opts) { if (CUR28 && !EXP28.sg) return ""; return window.SR_SITE_GUIDES ? window.SR_SITE_GUIDES.guideHtml(url, ctx, opts) : ""; }
  function remHref(code, cred, code2, title) { var q = []; if (code) q.push("job=" + encodeURIComponent(code)); if (code2) q.push("job2=" + encodeURIComponent(code2)); if (title) q.push("title=" + encodeURIComponent(title)); if (cred) q.push("cred=" + encodeURIComponent(cred)); var qs = q.length ? "?" + q.join("&") : ""; return SINGLE ? "#reminders" : root + "reminders" + qs; }
  function certFinder(t) { return "https://www.careeronestop.org/Toolkit/Training/find-certifications.aspx?keyword=" + encodeURIComponent(t); }
  function prepSlot(j, name) {
    var words = name.toLowerCase().replace(/[^a-z0-9+ ]/g, " ").split(/\s+/).filter(function (w) { return w.length > 3; });
    for (var x = 0; x < (j.s || []).length; x++) {
      var sl = SLOTS[j.s[x]]; if (!sl || sl.kind !== "exam_prep") continue;
      var sn = (sl.name + " " + (sl.query || "")).toLowerCase();
      if (words.some(function (w) { return sn.indexOf(w) >= 0; })) return sl;
    }
    return null;
  }
  /* v29: the step-2 label follows the real CareerOneStop state count instead of always saying "most states" */
  function priS(j) {
    var n = j && j.ls || 0;
    if (j && j.L === 4 && !n) return "Federal license";
    return n >= 10 ? "Needed in many states" : n >= 2 ? "Needed in some states" : n === 1 ? "Needed in 1 state" : "Check your state";
  }
  function priLbl(lvl, j) { return lvl === "s" ? priS(j) : PRI[lvl][1]; }
  function certCard(c, lvl, j) {
    var L = LBL[lvl], prep = j ? prepSlot(j, c.n + " " + (c.a || "")) : null, pl = prep ? slotLink(prep) : null;
    var lvlName = (lvl === "r" && c.iff) ? "Required if you…" : L[0];
    return '<article class="cert-card ' + L[1] + (c.tm ? " cert-tm-card" : "") + (c.iff ? " cert-iff" : "") + '"><div class="cert-top"><span class="cert-pri pri-' + lvl + '">' + PRI[lvl][0] + ". " + priLbl(lvl, j) + '</span><span class="cert-lvl">' + lvlName + "</span>" + (c.tm ? '<span class="cert-tm">' + esc(c.tm === 2 ? "This license" : "Matches this title") + "</span>" : "") + (c.x ? '<span class="cert-flag" title="Accredited by a third party (e.g., NCCA or ANAB), per CareerOneStop">Accredited</span>' : "") + "</div>" +
      "<h3>" + esc(c.n) + (c.a && c.n.indexOf(c.a) < 0 ? " <span class=\"cert-acr\">(" + esc(c.a) + ")</span>" : "") + "</h3>" +
      (c.iff ? '<p class="cert-if"><strong>Required if you ' + esc(c.iff) + ".</strong></p>" : "") +
      '<p class="cert-org"><span>Issued by</span> ' + esc(c.o) + "</p>" +
      (c.why ? '<p class="cert-why">' + esc(c.why) + "</p>" : "") +
      (CUR28 && !c.cost ? "" : '<p class="cert-cost"><span>Cost</span> ' + esc(c.cost || "Not published in the data — see the official page") + "</p>") +
      (c.src ? '<p class="cert-src">Source: <a href="' + esc(c.srcu) + '" target="_blank" rel="noopener noreferrer">' + esc(c.src) + "</a></p>" : "") +
      '<div class="cert-actions"><a class="btn btn-sm" href="' + esc(c.u) + '" target="_blank" rel="noopener noreferrer" data-sc29-off="' + (lvl === "s" ? "s" : "c") + '" data-sc29-name="' + esc(c.n) + '">Official page</a>' +
      (window.SR_AFF_LIVE && SR_AFF_LIVE.isScrumAllianceCert && SR_AFF_LIVE.isScrumAllianceCert(c) && SR_AFF_LIVE.scrumAllianceCertBtn ? SR_AFF_LIVE.scrumAllianceCertBtn() : "") +
      (pl ? '<a class="btn btn-ghost btn-sm" href="' + esc(pl.href) + '" target="_blank" rel="' + (pl.paid ? "sponsored nofollow noopener noreferrer" : "noopener noreferrer") + '"' + (pl.paid && pl.token ? ' data-aff="' + esc(pl.token) + '"' : "") + ">Prep course</a>" : "") +
      (c.opts ? c.opts.map(function (o) { return '<a class="btn btn-ghost btn-sm" href="' + esc(o[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(o[0]) + "</a>"; }).join("") : "") +
      "</div>" + sgHtml(c.u, { job: j ? j.t : "", cred: c.n, issuer: c.o }, { fallbackIssuer: true }) + "</article>";
  }
  /* v15: a title roadmap (TR from SR_TR.spec) puts the certifications whose names match the title, and the title's own
     license, first. Everything else is the occupation's list, deduplicated. */
  function certKey(c) { return String(c.n || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function addTitle(out, TR) {
    if (!TR) return out;
    var keys = {};
    TR.certs.forEach(function (x) { keys[certKey(x.c)] = 1; });
    ["c", "h"].forEach(function (g) { out[g] = out[g].filter(function (c) { return !keys[certKey(c)]; }); });
    TR.certs.slice().reverse().forEach(function (x) { out[x.lvl === "r" ? "c" : "h"].unshift(Object.assign({ tm: 1 }, x.c)); });
    if (TR.lic) {
      var L = TR.lic, where = L.ns ? "CareerOneStop lists this license in " + L.ns + (L.ns === 1 ? " state or territory" : " states or territories") + (L.st.length && L.st.length <= 8 ? " (" + L.st.join(", ") + ")" : "") : "";
      out.s = out.s.filter(function (c) { return certKey(c) !== certKey(L); });
      out.s.unshift({ tm: 2, n: L.n, o: L.fed ? "Federal licensing agency (see the License Finder)" : "State licensing board", u: "https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx?keyword=" + encodeURIComponent(L.n),
        why: (L.fed ? "CareerOneStop lists this as a federal license. " : "") + (where ? where + "." : ""), cost: "Varies by state" });
    }
    return out;
  }
  function certsFor(j, vkey, TR) {
    var out = { r: [], s: [], c: [], h: [] }, seen = {};
    if (!CE) return addTitle(out, TR);
    var V = vkey && CE.variants[vkey], O = CE.occ[j.c];
    function cur(k, lvl, iff) { if (seen[k] || !CE.cur[k]) return; seen[k] = 1; var item = Object.assign({}, CE.cur[k]); if (iff) item.iff = iff; out[item.lvl === "h" ? "h" : lvl].push(item); }
    if (V) { V.req.forEach(function (k) { cur(k, "r"); }); V.help.forEach(function (k) { cur(k, "h"); }); }
    if (O) O.req.forEach(function (k) { cur(k, "r", O.cond && O.cond[k]); });
    (j.lt || []).forEach(function (t) {
      out.s.push({ n: t, o: "State licensing board", u: "https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx?keyword=" + encodeURIComponent(j.t),
        why: (j.L === 4 ? "Listed as a federal license or certification for this job." : "Required only where a state licenses this job" + (j.ls && !CUR28 ? " (CareerOneStop lists a related license in " + j.ls + (j.ls === 1 ? " state or territory)" : " states or territories)") : "") + "."), cost: "Varies by state" });
    });
    var B = CE.by[j.c];
    if (B) B.l.forEach(function (p) { var c = CE.cert[p[0]]; if (c && !(V && seen["part107"] && /remote pilot/i.test(c.n))) out[p[1] === "r" ? "c" : "h"].push(c); });
    if (V && seen["part107"]) out.c = out.c.filter(function (c) { return !/remote pilot/i.test(c.n); });
    return addTitle(out, TR);
  }
  function BYC_(c) { for (var i = 0; i < JOBS.length; i++) if (JOBS[i].c === c) return JOBS[i]; return null; }
  function milPay(L) { var w = L.map(function (x) { return x.w; }).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); return w.length ? (w.length === 1 ? money(w[0]) : money(w[0]) + "–" + money(w[w.length - 1])) : "—"; }
  function milPanel(j, L) {
    var lk = window.SR_LOOKUP_HREF ? SR_LOOKUP_HREF("military", "") : (SINGLE ? "#lookups/military" : root + "lookups?p=military");
    return '<div class="mil11"><h3>From service to a civilian job</h3><p>This is a military occupation. ' + (j.mxn ? "The O*NET military crosswalk lists " + j.mxn + " service codes (MOS, AFSC, ratings, NECs) for this kind of work. " : "") +
      (L.length ? "These are the civilian jobs those codes match most often. Each has its own roadmap, pay and certifications:</p><ul>" + L.map(function (x) { var c = certsFor(x, null), n = c.r.length + c.s.length + c.c.length + c.h.length; return '<li><a href="' + jobHref(x.c) + '">' + esc(x.t) + "</a>" + (x.w ? " · " + money(x.w) + "/yr median" : "") + (n ? ' · <a href="' + jobHref(x.c) + '#certs">' + n + (n === 1 ? " certification" : " certifications") + "</a>" : "") + "</li>"; }).join("") + "</ul>" : "The crosswalk lists no common civilian match for this role.</p>") +
      '<p><a class="btn btn-ghost" href="' + lk + '">Look up your exact code</a> <a class="btn btn-ghost" href="https://www.cool.osd.mil/" target="_blank" rel="noopener noreferrer">DoD COOL credentials</a></p></div>';
  }
  function certSection(j, vkey, TR) {
    var cs = certsFor(j, vkey, TR), n = cs.r.length + cs.s.length + cs.c.length + cs.h.length, B = CE && CE.by[j.c];
    var more = B && B.n > B.l.length ? B.n - B.l.length : 0;
    var head = '<h2 class="h-sec" id="certs">Certifications and licenses</h2>' + (CUR28 ? "" :
      '<details class="cert-legend-det"><summary>What the labels mean</summary><p class="cert-legend"><span class="cert-lvl lvl-req">Required</span> a federal rule applies (source cited) · <span class="cert-lvl lvl-req">Required if you…</span> a federal rule applies only in the situation on the card · <span class="cert-lvl lvl-req lvl-state">State license</span> required in the states that license this job · <span class="cert-lvl lvl-rec">Recommended</span> often requested in job postings (CareerOneStop “in-demand”) · <span class="cert-lvl lvl-help">Helpful</span> related credential</p></details>') + '<p class="ctx9" role="note">License lists come from CareerOneStop and change often. Confirm with your state board before you pay for training or exams.</p>';
    if (!n && j.g === "55") return head + '<div class="notice"><p><strong>Certifications attach to the civilian job you move into.</strong> See the civilian matches above: each one lists its required licenses and recommended certifications. For credentials that build on your military training (often paid for by your service), use <a href="https://www.cool.osd.mil/" target="_blank" rel="noopener noreferrer">DoD COOL</a>.</p></div>';
    if (!n) return head + (window.SR_SC29 ? SR_SC29.html({ code: j.c, title: TR ? TR.t : j.t, lt: [], L: 0, certs: [] }) : "") + '<div class="notice"><p><strong>No certification is listed for this job</strong> in the CareerOneStop Certification Finder, and no state license is listed. Some employers still ask for one — check your state and local job postings. <a href="' + certFinder(j.t) + '" target="_blank" rel="noopener noreferrer">Search the Certification Finder</a></p></div>';
    /* v29: state license quick check. Sits right under the "Needed in many states · State license" header, above the first card;
       jobs without a state-license group get it at the top of this section, above the first card. */
    var sc29 = window.SR_SC29 && j.g !== "55" ? SR_SC29.html({ code: j.c, title: TR ? TR.t : j.t, lt: j.lt || [], L: j.L || 0, certs: cs.r.concat(cs.c).map(function (c) { return c.n; }).slice(0, 3) }) : "";
    function grp(arr, lvl) { if (!arr.length) return ""; if (lvl !== "s" && lvl !== "r") arr = arr.slice().sort(certRank); var allIf = lvl === "r" && arr.every(function (c) { return c.iff; }); var lbl = allIf ? "Required if you…" : LBL[lvl][0]; var blurb = allIf ? "A federal rule applies only if the situation on the card describes your work." : PRI[lvl][2]; if (lvl === "h") return '<details class="cert-group cg-h dd88" id="certs-h" data-dd88="certs-h">' + dd88sum({ lvl: 3, num: PRI[lvl][0], k: priLbl(lvl, j) + " · ", t: lbl + " (" + arr.length + ")", m: esc(blurb) }) + '<div class="cert-grid dd88-body">' + arr.map(function (c) { return certCard(c, lvl, j); }).join("") + "</div></details>";
      return '<div class="cert-group cg-' + lvl + '"><h3 class="cert-gh"><span class="cert-gn">' + PRI[lvl][0] + "</span><span><strong>" + priLbl(lvl, j) + "</strong> · " + lbl + " (" + arr.length + ")<small>" + blurb + '</small></span></h3>' + (lvl === "s" ? sc29 : "") + '<div class="cert-grid">' + arr.map(function (c) { return certCard(c, lvl, j); }).join("") + "</div></div>"; }
    var noneNeeded = !j.L && !cs.r.length && !cs.s.length ? '<p class="cert-none9"><strong>Good news:</strong> no federal rule or state license is listed for this job. Everything below is optional — pick one only if it fits the jobs you want.</p>' : "";
    return head + noneNeeded + (cs.s.length ? "" : sc29) + grp(cs.r, "r") + grp(cs.s, "s") + grp(cs.c, "c") + grp(cs.h, "h");
  }
  /* ---- Step icons (inline, no external assets) ---- */
  var ICO = {
    edu: '<path d="M4 18 24 9l20 9-20 9z"/><path d="M12 22v9c0 3 6 6 12 6s12-3 12-6v-9"/><path d="M44 18v12"/>',
    gate: '<rect x="10" y="20" width="28" height="22" rx="4"/><path d="M16 20v-6a8 8 0 0 1 16 0v6"/><circle cx="24" cy="31" r="3"/>',
    cert: '<circle cx="24" cy="19" r="10"/><path d="m18 27-4 15 10-5 10 5-4-15"/><path d="m20 19 3 3 6-6"/>',
    train: '<rect x="6" y="10" width="36" height="24" rx="3"/><path d="M16 42h16M24 34v8"/><path d="m21 17 8 5-8 5z"/>',
    exp: '<rect x="6" y="15" width="36" height="25" rx="4"/><path d="M17 15v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M6 26h36"/>',
    apply: '<path d="M8 24 40 8 32 40l-8-12z"/><path d="m24 28 16-20"/>'
  };
  function ico(k) { return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + ICO[k] + "</svg>"; }
  /* ---- v12: interactive step panels (education options, license state picker) ---- */
  var ST12 = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["AS","American Samoa"],["GU","Guam"],["MP","Northern Mariana Islands"],["PR","Puerto Rico"],["VI","U.S. Virgin Islands"]];
  window.SR_STATES = ST12;
  function lfUrl(kw, st) { return "https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx?keyword=" + encodeURIComponent(kw) + "&location=" + (st || "US"); }
  function licPanel(kw, L, code, firstLic) {
    var saved = ""; try { saved = localStorage.getItem("sr_state") || ""; } catch (e) {}
    return '<div class="st12-panel st12-lic" data-kw="' + esc(kw) + '"><div class="st12-row"><a class="st12-btn" data-licgo href="' + lfUrl(kw, saved) + '" target="_blank" rel="noopener noreferrer"><span>' + (saved ? "Check " + esc(stName(saved)) + " licenses" : "Check licenses (all states)") + '</span><span class="sr-only"> (opens a new tab)</span><b aria-hidden="true">↗</b></a></div>' +
      '<p class="cite">Opens CareerOneStop’s License Finder; your state board has the final word.' + (L === 4 ? " Federal licenses apply in every state." : "") + ' <a href="#sc29-box" data-local data-licpick' + (saved ? " hidden" : "") + ">Enter your ZIP to pick your state ↓</a></p>" + sgHtml(lfUrl(kw, saved), { job: kw, cred: firstLic || kw, state: saved ? stName(saved) : "your state" }, { label: "How to use CareerOneStop License Finder, step by step" }) + "</div>";
  }
  function stName(c) { for (var i = 0; i < ST12.length; i++) if (ST12[i][0] === c) return ST12[i][1]; return c; }
  function sc(zip, deg) { var q = []; if (zip) q.push("zip=" + zip, "distance=50"); if (deg) q.push("degree=" + deg); return "https://collegescorecard.ed.gov/search/" + (q.length ? "?" + q.join("&") : ""); }
  function eduPanel(j, title) {
    var ed = (eduFromBroader(j) && j.z && zoneEduConflict(j)) ? [0, 1, 1, 4, 5, 6][j.z] : (j.ed != null ? j.ed : (j.z ? [0, 1, 1, 4, 5, 6][j.z] : 1)), zip = ""; try { zip = localStorage.getItem("sr_zip") || ""; } catch (e) {}
    var deg = ed >= 5 ? "b" : ed >= 3 ? "a" : "", kw = encodeURIComponent(title);
    var opts = [];
    if (ed >= 1) opts.push(["No diploma yet?", 'Earn a high school equivalency: the <a href="https://ged.com/" target="_blank" rel="noopener noreferrer">GED ↗</a> or <a href="https://hiset.org/" target="_blank" rel="noopener noreferrer">HiSET ↗</a> (which test your state uses varies). Adult education classes are often free.']);
    if (ed >= 3) opts.push(["Community college", "Certificates and associate degrees, usually the lowest-cost route. Many offer evening and online classes."]);
    if (ed >= 5) opts.push(["Online or part-time degree", "Many public universities run online bachelor’s programs. Check that the school is accredited and compare costs on College Scorecard."]);
    opts.push(["Apprenticeship", 'Earn while you learn: paid work plus classes. <a href="https://www.apprenticeship.gov/apprenticeship-job-finder?keyword=' + kw + '" target="_blank" rel="noopener noreferrer">Apprenticeship.gov finder ↗</a>']);
    opts.push(["Short programs and bootcamps", 'Local certificate programs, trade schools and bootcamps. Compare them with the <a href="https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=' + kw + '" target="_blank" rel="noopener noreferrer">CareerOneStop Training Finder ↗</a> — check completion and job-placement rates before you pay.']);
    opts.push(["Employer-paid training", "Some employers train new hires or pay tuition. Search postings for “trainee”, “will train” or “tuition assistance”, and ask an <a href=\"https://www.careeronestop.org/LocalHelp/AmericanJobCenters/find-american-job-centers.aspx\" target=\"_blank\" rel=\"noopener noreferrer\">American Job Center ↗</a> about free training funds (WIOA)."]);
    var licensed = j.L && j.L !== 0, sub = ed === 0 ? "No formal education is required for entry." :
      licensed && ed >= 4 ? "Usually not — when a state licenses this job, the license rules set the education, and there’s rarely a way around them." :
      ed >= 4 ? "Sometimes. Some employers accept equivalent experience, a certification or an apprenticeship instead of a degree (skills-based hiring), and many federal postings on USAJOBS let experience count in place of education — read the posting’s Qualifications section." :
      "Often. Many employers hire on skills, a certification or related experience, and some accept a high school equivalency.";
    var skipIco = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9z"/></svg>';
    return '<div class="st12-panel st12-edu">' +
      '<a class="st12-skipjump" href="#st12-skip-edu" data-local><span class="st12-skipico" aria-hidden="true">' + skipIco + '</span><span class="st12-skiptxt"><small>Alternative paths</small><strong>Can the education be skipped or swapped?</strong></span><span class="st12-skipgo">See answer ↓</span></a>' +
      '<form class="st12-row st12-zip" data-zipform novalidate><label class="st12-lab" for="st12-zip">Your ZIP code</label><input id="st12-zip" data-zip inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" placeholder="e.g. 30303" value="' + esc(zip) + '"><button type="submit" class="st12-btn">Find schools near me</button></form>' +
      '<details class="st12-more69" data-more69' + (EXP28.more ? " open" : "") + '><summary><span>More options</span></summary><div class="st12-more69-in">' +
      '<div class="st12-links"><a class="st12-chip" data-sc="' + deg + '" href="' + sc(zip, deg) + '" target="_blank" rel="noopener noreferrer">Colleges near me' + (deg === "a" ? " (community colleges)" : "") + ' ↗</a><a class="st12-chip" data-sc="c" href="' + sc(zip, "c") + '" target="_blank" rel="noopener noreferrer">Certificate programs ↗</a><a class="st12-chip" href="https://collegescorecard.ed.gov/search/' + (deg ? "?degree=" + deg : "") + '" target="_blank" rel="noopener noreferrer">Online and nationwide ↗</a><a class="st12-chip" data-tf href="https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=' + kw + (zip ? "&location=" + zip : "") + '" target="_blank" rel="noopener noreferrer">Training for this job ↗</a></div>' +
      (CUR28 && !EXP28.alt ? '<p class="st12-more28"><button type="button" class="link-btn" data-more28="alt">Show other ways in: equivalency, apprenticeship, short programs, employer-paid training</button></p>' :
      '<ul class="st12-opts">' + opts.map(function (o) { return "<li><strong>" + o[0] + (/[?.]$/.test(o[0]) ? "" : ".") + "</strong> " + o[1] + "</li>"; }).join("") + "</ul>") +
      (function () { var g = sgHtml("https://collegescorecard.ed.gov/search/", { job: title }, { label: "How to use College Scorecard, step by step" }) +
      sgHtml("https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx", { job: title }, { label: "How to use CareerOneStop Local Training Finder, step by step" }) +
      sgHtml("https://www.apprenticeship.gov/apprenticeship-job-finder", { job: title }, { label: "How to use Apprenticeship.gov, step by step" }) +
      sgHtml("https://www.careeronestop.org/LocalHelp/AmericanJobCenters/find-american-job-centers.aspx", { job: title }, { label: "How to use American Job Center Finder, step by step" }); return g ? '<div class="sg14-group">' + g + "</div>" : ""; })() +
      "</div></details>" +
      '<div id="st12-skip-edu" class="st12-sub st12-sub-callout" tabindex="-1" data-center><div class="st12-sub-hd"><span class="st12-sub-ico" aria-hidden="true">' + skipIco + '</span><div><span class="st12-sub-badge">Alternative paths</span><h3>Can the education be skipped or swapped?</h3></div></div><p class="st12-sub-ans">' + sub + '</p><p class="cite">Varies by employer, state and job; not guaranteed. Check real postings and your state board.</p></div></div>';
  }
  /* v69: one ZIP for the whole page. Entering it in the schools form or the license check saves it once (sr_zip), works out the state
     (sr_state) and updates every ZIP box, school link and license link on the page. */
  function zipState(z) { return window.SR_SC29 ? SR_SC29.zipState(z) : ""; }
  function tfHref(h, z) { h = h.replace(/&location=[^&]*/, ""); return z ? h + "&location=" + z : h; }
  function applyZip(root, z, from) {
    var st = zipState(z);
    try { localStorage.setItem("sr_zip", z); if (st) localStorage.setItem("sr_state", st); } catch (x) {}
    root.querySelectorAll("input[data-zip]").forEach(function (i) { if (i !== from && i.value !== z) i.value = z; });
    root.querySelectorAll("[data-sc]").forEach(function (a) { a.href = sc(z, a.getAttribute("data-sc")); });
    root.querySelectorAll("[data-tf]").forEach(function (a) { a.href = tfHref(a.href, z); });
    syncLic(root, st);
    try { window.dispatchEvent(new CustomEvent("sr:zip", { detail: { zip: z, state: st, from: from ? "step1" : null } })); } catch (x) {}
  }
  function syncLic(root, st) {
    root.querySelectorAll(".st12-lic").forEach(function (p) {
      var a = p.querySelector("[data-licgo]"); if (!a) return;
      a.href = lfUrl(p.getAttribute("data-kw"), st); a.querySelector("span").textContent = st ? "Check " + stName(st) + " licenses" : "Check licenses (all states)";
      var pk = p.querySelector("[data-licpick]"); if (pk) pk.hidden = !!st;
    });
  }
  /* scroll so the whole box sits in the middle of what the visitor can actually see: below the sticky header and step tabs, above the sticky Save bar */
  function centerEl(t) {
    var hdr = document.getElementById("site-header"), nav = document.querySelector(".jnav13"), bar = document.getElementById("save12-sticky"), top = 0;
    if (hdr && /^(fixed|sticky)$/.test(getComputedStyle(hdr).position)) top += hdr.offsetHeight;
    if (nav && getComputedStyle(nav).position === "sticky") top += nav.offsetHeight;
    var bot = bar ? bar.offsetHeight : 0, vh = window.innerHeight, avail = vh - top - bot, r = t.getBoundingClientRect(), pad = r.height >= avail - 16 ? 8 : (avail - r.height) / 2;
    var y = Math.max(0, Math.min(window.pageYOffset + r.top - top - pad, document.documentElement.scrollHeight - vh));
    var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: y, behavior: calm ? "auto" : "smooth" });
    try { t.focus({ preventScroll: true }); } catch (e) {}
    t.classList.remove("flash12"); void t.offsetWidth; t.classList.add("flash12");
  }
  var ZROOT = null, ZBOUND = false;
  function bindStep12(root) {
    var f = root.querySelector("[data-zipform]");
    if (f) f.addEventListener("submit", function (e) {
      e.preventDefault(); var inp = f.querySelector("input"), z = inp.value.trim();
      if (!/^\d{5}$/.test(z)) { inp.setAttribute("aria-invalid", "true"); inp.focus(); return; }
      inp.removeAttribute("aria-invalid"); applyZip(root, z, inp);
      window.open(sc(z, root.querySelector("[data-sc]").getAttribute("data-sc")), "_blank", "noopener");
    });
    var zi = root.querySelector(".st12-zip input[data-zip]");
    if (zi) zi.addEventListener("input", function () { var z = zi.value.replace(/\D/g, "").slice(0, 5); if (z !== zi.value) zi.value = z; zi.removeAttribute("aria-invalid"); if (z.length === 5) applyZip(root, z, zi); });
    var mo = root.querySelector("[data-more69]");
    if (mo) mo.addEventListener("toggle", function () { EXP28.more = mo.open; });
    ZROOT = root;
    if (!ZBOUND) { ZBOUND = true; window.addEventListener("sr:zip", function (ev) {
      var d = ev.detail, r = ZROOT; if (!d || d.from !== "sc29" || !r) return;
      r.querySelectorAll("input[data-zip]").forEach(function (i) { if (i.value !== d.zip) i.value = d.zip; });
      r.querySelectorAll("[data-sc]").forEach(function (a) { a.href = sc(d.zip, a.getAttribute("data-sc")); });
      r.querySelectorAll("[data-tf]").forEach(function (a) { a.href = tfHref(a.href, d.zip); });
      syncLic(r, d.state); }); }
    if (!root.querySelector("#sc29-box")) root.querySelectorAll("[data-licpick]").forEach(function (a) { a.remove(); });
  }
  function stepsHtml(steps, key) {
    var done = {}; try { done = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) {}
    var nd = steps.filter(function (st, i) { return done[i]; }).length, pc = Math.round(nd / steps.length * 100);
    return '<div class="steps8-head"><h2 class="h-sec" id="steps">Your steps</h2><div class="steps8-prog" role="status"><span class="steps8-count"><strong>' + nd + "</strong> of " + steps.length + ' done</span><span class="steps8-bar"><i style="width:' + pc + '%"></i></span></div></div>' +
      '<ol class="steps8" data-key="' + esc(key) + '">' + steps.map(function (st, i) {
        var on = !!done[i];
        return '<li class="st8 st8-' + st.k + (st.gate ? " st8-gate" : "") + (on ? " is-done" : "") + '" style="--i:' + i + '" data-reveal>' +
          '<span class="st8-n" aria-hidden="true"><b>' + (i + 1) + '</b><svg class="st8-tick" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg></span>' +
          '<div class="st8-card"><span class="st8-ico">' + ico(st.k) + '</span><div class="st8-body"><p class="st8-kicker">Step ' + (i + 1) + (st.gate ? " · <em>" + (st.tag || "Required") + "</em>" : "") + "</p><h3>" + st.h + "</h3><p>" + st.b + "</p>" + (st.x || "") +
          (st.yn ? '<div class="st12-yn" role="group" aria-label="Do you have experience?"><p class="st12-q">Do you have experience?</p><button type="button" class="st12-yes" data-yn="yes" data-step="' + i + '">Yes, I do</button><button type="button" class="st12-no" data-yn="no">No, not yet</button></div>' : "") + "</div>" +
          '<button type="button" class="st8-done" aria-pressed="' + on + '" data-step="' + i + '"><span class="st8-box" aria-hidden="true"></span><span class="st8-lbl">' + (on ? "Done" : "Mark done") + "</span></button></div></li>";
      }).join("") + "</ol>";
  }
  function bindSteps(root) {
    var ol = root.querySelector(".steps8"); if (!ol) return;
    var key = ol.getAttribute("data-key");
    ol.addEventListener("click", function (e) {
      var yn = e.target.closest("[data-yn]");
      if (yn) {
        var li0 = yn.closest(".st8");
        if (yn.getAttribute("data-yn") === "no") {
          li0.classList.add("st12-noexp"); var t = document.getElementById("first9");
          if (!t && CUR28) { var m28 = JA.querySelector('[data-more28="first9"]'); if (m28) { m28.click(); return; } }
          if (t) { if (window.SR_DD88) SR_DD88.reveal(t); t.scrollIntoView({ behavior: "smooth", block: "start" }); t.classList.remove("flash12"); void t.offsetWidth; t.classList.add("flash12"); var h = t.querySelector("h2"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }
          return;
        }
        var db = li0.querySelector(".st8-done"); if (!li0.classList.contains("is-done")) db.click(); return;
      }
      var b = e.target.closest(".st8-done"); if (!b) return;
      var li = b.closest(".st8"), on = !li.classList.contains("is-done"), i = b.getAttribute("data-step"), d = {};
      try { d = JSON.parse(localStorage.getItem(key) || "{}"); } catch (x) {}
      if (on) d[i] = 1; else delete d[i];
      try { localStorage.setItem(key, JSON.stringify(d)); } catch (x) {}
      li.classList.toggle("is-done", on); b.setAttribute("aria-pressed", on); b.querySelector(".st8-lbl").textContent = on ? "Done" : "Mark done";
      if (on) { li.classList.remove("pop"); void li.offsetWidth; li.classList.add("pop"); }
      var all = ol.querySelectorAll(".st8").length, nd = ol.querySelectorAll(".st8.is-done").length;
      root.querySelector(".steps8-count").innerHTML = "<strong>" + nd + "</strong> of " + all + " done";
      root.querySelector(".steps8-bar i").style.width = Math.round(nd / all * 100) + "%";
      root.querySelector(".steps8-prog").classList.toggle("all-done", nd === all);
    });
  }
  /* v13: steps were normalised to 6 (one cert step). Remap progress saved under the old numbering once. */
  function migrate13(key, oldN, newN) {
    try {
      if (oldN === newN || localStorage.getItem(key + ":v13")) return;
      var d = JSON.parse(localStorage.getItem(key) || "null"); localStorage.setItem(key + ":v13", "1"); if (!d) return;
      var map = oldN === 5 ? { 0: 0, 1: 1, 2: 3, 3: 4, 4: 5 } : { 0: 0, 1: 1, 2: 2, 3: 2, 4: 3, 5: 4, 6: 5 }, o = {};
      Object.keys(d).forEach(function (i) { if (d[i] && map[i] != null) o[map[i]] = 1; });
      localStorage.setItem(key, JSON.stringify(o));
    } catch (e) {}
  }
  /* v69: the 'Build experience' step was removed (6 -> 5 steps). Progress saved under the 6-step numbering moves once:
     0,1,2,3 stay, old 5 (apply) becomes 4, old 4 (experience) is dropped. Stale ids >= the step count are ignored when counting. */
  function migrate69(key) {
    try {
      if (localStorage.getItem(key + ":v69")) return;
      localStorage.setItem(key + ":v69", "1");
      var d = JSON.parse(localStorage.getItem(key) || "null"); if (!d) return;
      var map = { 0: 0, 1: 1, 2: 2, 3: 3, 5: 4 }, o = {};
      Object.keys(d).forEach(function (i) { if (d[i] && map[i] != null) o[map[i]] = 1; });
      localStorage.setItem(key, JSON.stringify(o));
    } catch (e) {}
  }
  /* v13 in-page section nav (order matches the page) */
  var SEC13 = [["steps", "Your steps"], ["certs", "Certifications & license"], ["courses", "Courses & exam prep"], ["open12", "Live openings"], ["first9", "No experience"], ["indie9-job", "Go independent"]];
  var SEC28 = SEC13; /* v88: Live openings, No experience and Go independent are always on the page now (dropdowns + the Go independent card) */
  function jnav13() {
    var L13 = SEC13; window.SR13_SECTIONS = L13;
    return '<nav class="jnav13" aria-label="Roadmap sections"><div class="wrap"><ol>' + L13.map(function (x, i) { return '<li data-nav13="' + x[0] + '"><a href="#' + x[0] + '" data-local><span class="jnav13-n" aria-hidden="true">' + (i + 1) + "</span>" + x[1] + "</a></li>"; }).join("") + "</ol></div></nav>";
  }
  window.SR13_SECTIONS = SEC13; window.SR28 = { more: function (k) { var b = JA && JA.querySelector('[data-more28="' + k + '"]'); if (b) { b.click(); return true; } return false; } };
  function setMeta(attr, key, val) {
    if (SINGLE || !document.head) return;
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute("content", val);
  }
  function updateJobSeo(j, title, vkey, TR) {
    if (SINGLE || !document.head) return;
    /* v27: pre-rendered roadmap pages ship their own title, description, canonical and JSON-LD in the HTML; keep them. */
    if (!vkey && !TR && document.body && document.body.getAttribute("data-static-seo") === "1" && document.body.getAttribute("data-job-code") === j.c) return;
    var shortTitle = title + " Career Roadmap: Steps, Pay & Skills — SkillReceipt";
    if (shortTitle.length > 68) shortTitle = title + " Roadmap: Steps & Pay — SkillReceipt";
    if (shortTitle.length > 68) shortTitle = title + " roadmap — SkillReceipt";
    document.title = shortTitle;
    var payTxt = j.w ? "BLS May 2025 median pay " + money(j.w) + "/yr" : "BLS and O*NET official data";
    var licTxt = j.L === 4 ? "federal licensing, " : j.L ? "state licensing, " : "";
    var desc = "Step-by-step " + title + " roadmap: " + eduLabel(j) + " entry path, " + licTxt + "certifications, and " + payTxt + ".";
    /* v39: keep the description whole (same rule as the server-rendered head in jobseo-v39.js) */
    if (desc.length > 160) desc = title + " roadmap: " + eduLabel(j) + " entry, " + licTxt + "certifications" + (j.w ? ", BLS median pay " + money(j.w) + "/yr." : ", BLS and O*NET data.");
    if (desc.length > 160) desc = desc.slice(0, 157).replace(/[\s,;:]+\S*$/, "") + "…";
    setMeta("name", "description", desc.slice(0, 160));
    var canUrl = (!vkey && !TR && STATIC_SLUGS[j.c])
      ? "https://skillreceipt.com/roadmaps/" + STATIC_SLUGS[j.c]
      : "https://skillreceipt.com/job?c=" + encodeURIComponent(j.c) + (vkey ? "&v=" + encodeURIComponent(vkey) : "") + (TR ? "&t=" + encodeURIComponent(TR.t) : "");
    var can = document.head.querySelector('link[rel="canonical"]');
    if (!can) { can = document.createElement("link"); can.setAttribute("rel", "canonical"); document.head.appendChild(can); }
    can.setAttribute("href", canUrl);
    setMeta("property", "og:title", shortTitle);
    setMeta("property", "og:description", desc.slice(0, 160));
    setMeta("property", "og:url", canUrl);
    var ld = document.getElementById("sr-job-schema");
    if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "sr-job-schema"; document.head.appendChild(ld); }
    var occ = { "@type": "Occupation", "name": title, "description": j.d || desc, "educationRequirements": eduLabel(j), "occupationalCategory": j.c };
    if (j.w) occ.estimatedSalary = { "@type": "MonetaryAmountDistribution", "name": "National median annual wage (BLS May 2025)", "currency": "USD", "median": j.w, "duration": "P1Y" };
    ld.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", "name": shortTitle, "url": canUrl, "description": desc.slice(0, 160), "mainEntity": occ },
        { "@type": "BreadcrumbList", "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://skillreceipt.com/" },
          { "@type": "ListItem", "position": 2, "name": "All jobs", "item": "https://skillreceipt.com/all-jobs" },
          { "@type": "ListItem", "position": 3, "name": title, "item": canUrl }
        ] }
      ]
    });
  }
  function more28(title) {
    /* v88: the three small pills (Where to apply / No experience / Go independent) are gone: those sections are on the page
       as dropdowns and the Go independent card. This keeps only the shared guides. */
    return '<section id="more28" class="rs13 more28" data-sec13="more28" aria-labelledby="more28-h"><h2 class="h-sec" id="more28-h">More help</h2>' +
      '<p class="cite">Shared guides: <a href="' + pageHref("jobs-openings") + '">Job openings hub</a> · <a href="' + (root || "./") + 'paths?p=first">First-job paths</a> · <a href="' + pageHref("independent") + '">Going independent</a></p></section>';
  }
  function bind28(code) {
    if (!CUR28) return;
    JA.querySelectorAll("[data-more28]").forEach(function (b) { b.addEventListener("click", function (e) {
      e.preventDefault(); var k = b.getAttribute("data-more28"), y = window.scrollY;
      if (k === "sg") EXP28.sg = true; else if (k === "alt") { EXP28.alt = true; EXP28.more = true; } else EXP28.extras = true;
      renderJob(code);
      var t = k === "sg" ? null : document.getElementById(k);
      setTimeout(function () { if (t) t.scrollIntoView({ block: "start" }); else window.scrollTo(0, y); }, k === "sg" || k === "alt" ? 0 : 150);
    }); });
  }
  function renderJob(code) {
    var vkey = null, mm = /^(.+?)\/([a-z0-9-]+)$/.exec(code || "");
    if (mm) { code = mm[1]; vkey = mm[2]; }
    if (!vkey && !SINGLE) vkey = new URLSearchParams(location.search).get("v");
    var V = vkey && CE && CE.variants[vkey] ? CE.variants[vkey] : null; if (!V) vkey = null;
    var j = BY[code] || BY[code + ".00"];
    CUR28 = false;
    if (!j) { JA.innerHTML = '<section class="section"><div class="wrap"><h1>Occupation not found</h1><p><a href="' + allHref() + '">Browse all jobs</a></p></div></section>'; return; }
    /* v15: job.html?c=CODE&t=TITLE is that title's own roadmap (a specialty of the occupation) */
    var TQ = SINGLE ? "" : (new URLSearchParams(location.search).get("t") || ""), TR = null;
    if (TQ && !V && window.SR_TR) {
      if (!SR_TR.isReady([j.c])) { if (!renderJob._wait) { renderJob._wait = 1; SR_TR.prepare([j.c], function () { renderJob(code); }); } return; }
      else {
        var CB = SR_TR.combo(TQ);
        if (CB && CB.k !== "both" && CB.c.indexOf(j.c) >= 0) { location.replace(SR_TR.comboHref(CB)); return; }
        TR = SR_TR.spec(j.c, TQ);
      }
    }
    var title = V ? V.t : TR ? TR.t : j.t;
    CUR28 = static28() && !vkey && !TR && (window.SR_STATIC_SEO === 1 || document.body.getAttribute("data-job-code") === j.c);
    if (CUR28 && /^#(open12|first9|indie9-job)$/.test(location.hash || "")) EXP28.extras = true;
    updateJobSeo(j, title, vkey, TR);
    var cs = certsFor(j, vkey, TR), ncert = cs.r.length + cs.s.length + cs.c.length + cs.h.length;
    var steps = [];
    steps.push({ k: "edu", h: "Meet the entry education", b: (function () {
        var lab = esc(eduLabel(j));
        if (eduFromBroader(j) && j.z && zoneEduConflict(j)) {
          return lab + " is the O*NET Job Zone for this title. BLS does not publish a typical entry education for this occupation; the broader line “" + esc(j.bt) + "” lists " + esc(M.edu[j.ed]) + " as typical entry." + " Here are the easiest ways to get there:";
        }
        if (eduFromBroader(j)) {
          return lab + " is the typical entry education BLS reports for the broader line “" + esc(j.bt) + "”, not for this title alone. Here are the easiest ways to get there:";
        }
        if (j.ed != null) return lab + " is the typical entry level BLS reports for this job. Here are the easiest ways to get there:";
        return lab + ". BLS does not report this title, so the O*NET Job Zone is shown. Here are the easiest ways to get there:";
      })(), x: eduPanel(j, title) });
    var licKw = V ? V.t : j.t;
    /* v69: related experience / on-the-job training (BLS) is one short line in the training step; there is no separate experience step */
    var expLine = [j.x ? "Related work experience: " + esc(j.x) + "." : "", j.j ? "On-the-job training: " + esc(j.j) + "." : ""].filter(Boolean).join(" ");
    if (j.L) {
      steps.push({ k: "gate", gate: true, tag: j.L === 3 ? "Most states" : j.L === 4 ? "Federal" : "Check your state", h: j.L === 4 ? "Check the federal license or certification" : "Check the license in your state", b: (j.ls ? "CareerOneStop lists a related license in " + j.ls + (j.ls === 1 ? " state or territory" : " states or territories") : "CareerOneStop lists a federal license or certification") + (j.lt ? ", for example: " + j.lt.map(esc).join("; ") : "") + ". Confirm the rules with your state board before you pay for training.", x: licPanel(j.t, j.L, j.c, (j.lt && j.lt[0]) || "") });
    } else {
      steps.push({ k: "gate", h: "Double-check your state", b: "CareerOneStop lists no state license for this job. Rules can change and some cities license work locally, so check once before you start.", x: licPanel(j.t, 0, j.c, "") });
    }
    var reqOther = cs.r;
    function bigBtns(a) { return '<div class="st12-big">' + a.join("") + "</div>"; }
    function bb(href, label, ext, cls) { return '<a class="st12-btn' + (cls ? " " + cls : "") + '" href="' + href + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : " data-local") + "><span>" + label + "</span>" + (ext ? '<span class="sr-only"> (opens a new tab)</span><b aria-hidden="true">↗</b>' : '<b aria-hidden="true">→</b>') + "</a>"; }
    /* v13: always exactly one certification step (step 3), so step 3 → certs, step 4 → courses, step 5 → experience */
    var oldN = 2 + (reqOther.length ? 1 : 0) + (cs.c.length || cs.h.length ? 1 : 0) + 3;
    /* v58: step 3 names the requested certification that best matches the job title (word overlap), else the first in CareerOneStop order */
    var c0 = (function () { if (!cs.c.length) return null; var tw = {}; String(j.t || "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).forEach(function (w) { if (w.length > 3) tw[w.replace(/s$/, "")] = 1; });
      var best = cs.c[0], bs = 0; cs.c.forEach(function (c) { var sc = 0; String(c.n).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).forEach(function (w) { if (w.length > 3 && tw[w.replace(/s$/, "")]) sc++; }); if (sc > bs) { bs = sc; best = c; } }); return best; })();
    if (reqOther.length) { var allIf = reqOther.every(function (c) { return c.iff; }); steps.push({ k: "cert", gate: true, h: allIf ? "Check the training a federal rule may require" : "Complete the required training", b: reqOther.map(function (c) { return "<strong>" + esc(c.n) + "</strong>" + (c.src ? " (" + esc(c.src) + ")" : "") + (c.iff ? " — required if you " + esc(c.iff) : ""); }).join(" · ") + "." + (cs.c.length ? " Employers also often ask for <strong>" + esc(cs.c[0].n) + "</strong> (CareerOneStop)." : ""), x: bigBtns([bb("#certs", "See required training and sources"), reqOther[0].u ? bb(esc(reqOther[0].u), "Official page: " + esc(reqOther[0].o.split(" (")[0]), true, "st12-btn-2") : ""]) + (reqOther[0].u ? sgHtml(reqOther[0].u, { job: title, cred: reqOther[0].n, issuer: reqOther[0].o }, { fallbackIssuer: true, label: "How to use this site, step by step" }) : "") }); }
    else if (cs.c.length) steps.push({ k: "cert", h: "Pick a certification that employers ask for", b: "<strong>" + esc(c0.n) + "</strong> is frequently requested in job postings (CareerOneStop).", x: bigBtns([bb("#certs", "Compare certifications"), c0.u ? bb(esc(c0.u), "Official details: " + esc(c0.n.length > 34 ? c0.n.slice(0, 32) + "…" : c0.n), true, "st12-btn-2") : ""]) + (c0.u ? sgHtml(c0.u, { job: title, cred: c0.n, issuer: c0.o }, { fallbackIssuer: true, label: "How to use this site, step by step" }) : "") });
    /* v58: an optional credential is suggested in step 3 only with a relevance signal (it matches this job title, tm);
       otherwise step 3 points to the list without naming one, so an unranked CareerOneStop match is never promoted. */
    else if (cs.h.length && cs.h.filter(function (c) { return c.tm; }).length) { var h0 = cs.h.filter(function (c) { return c.tm; })[0]; steps.push({ k: "cert", h: "Consider an extra credential", b: "Optional: can strengthen your application: <strong>" + esc(h0.n) + "</strong>.", x: bigBtns([bb("#certs", "See certifications")]) }); }
    else if (cs.h.length) steps.push({ k: "cert", h: "Check for certifications", b: "No certification is required by a federal rule for this job. Related credentials are listed below; they are optional, so check postings in your area to see which ones employers there ask for.", x: bigBtns([bb("#certs", "See certifications")]) });
    else steps.push({ k: "cert", h: "Check for certifications", b: "CareerOneStop lists no certification for this job. Some employers still ask for one, so check postings in your area.", x: bigBtns([bb("#certs", "See certifications & license"), bb(certFinder(j.t), "Search the Certification Finder", true, "st12-btn-2")]) + sgHtml(certFinder(j.t), { job: j.t, cred: title }, { label: "How to use CareerOneStop Certification Finder, step by step" }) });
    steps.push({ k: "train", h: "Train or prepare for the exam", b: (j.s && j.s.length ? "Matched courses and exam prep are below. Free and local options are listed too." : "We don’t list a matched course for this job yet. Local programs and apprenticeships are the usual way in.") + (expLine ? " " + expLine : ""),
      x: bigBtns([bb("#courses", j.s && j.s.length ? "See matched courses" : "See courses & exam prep"), bb("https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=" + encodeURIComponent(licKw), "Find local training (CareerOneStop)", true, "st12-btn-2")]) + '<div class="sg14-group">' + sgHtml("https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx", { job: licKw }, { label: "How to use CareerOneStop Local Training Finder, step by step" }) + "</div>" });
    steps.push({ k: "apply", h: "Apply and stand out", b: 'Tailor your resume with the <a href="' + (SINGLE ? "#resume-builder" : root + "resume-builder") + '">resume builder</a> and check postings with <a href="' + (SINGLE ? "#scam-check" : root + "scam-check") + '">Scam Check</a> before you apply.' });
    if (window.SR_AFF_LIVE) {
      var trainSt = steps.filter(function (s) { return s.k === "train"; })[0];
      var applySt = steps.filter(function (s) { return s.k === "apply"; })[0];
      if (trainSt && SR_AFF_LIVE.treehouseFits(j.c)) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.treehouseTip();
      if (trainSt && SR_AFF_LIVE.nclexFits(j.c)) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.nclexTip();
      if (trainSt && SR_AFF_LIVE.scrumAllianceFits && SR_AFF_LIVE.scrumAllianceFits(j.c)) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.scrumAllianceTip();
      if (trainSt && SR_AFF_LIVE.tcmFits && SR_AFF_LIVE.tcmFits(j.c)) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.tcmTip([j.c]);
      if (applySt) applySt.x = (applySt.x || "") + SR_AFF_LIVE.applyToolsTip();
    }

    migrate13("sr-steps-" + j.c + (vkey ? "-" + vkey : ""), oldN, 6);
    migrate69("sr-steps-" + j.c + (vkey ? "-" + vkey : ""));
    if (TR) migrate69("sr-steps-" + j.c + (vkey ? "-" + vkey : "") + "-t-" + SR_TR.norm(TR.t).replace(/ /g, "-"));
    var num = function (c) { return parseFloat(c.replace("-", "")); };
    var related = JOBS.filter(function (x) { return x.c !== j.c && x.c.slice(0, 5) === j.c.slice(0, 5); })
      .sort(function (a, b) { return Math.abs(num(a.c) - num(j.c)) - Math.abs(num(b.c) - num(j.c)); }).slice(0, 6);
    var MXJ = (j.mx || []).map(function (c) { return BYC_(c); }).filter(Boolean);
    if (related.length < 3) related = related.concat(JOBS.filter(function (x) { return x.c !== j.c && x.g === j.g && related.indexOf(x) < 0; }).slice(0, 6 - related.length));
    var milNote = j.g === "55" ? milPanel(j, MXJ) : "";
    var blsNote = j.g === "55" ? "BLS does not publish civilian wages for military occupations. The pay shown is the range of BLS median wages for the civilian jobs the O*NET military crosswalk matches to this role." : j.bm === 2 ? "BLS Employment Projections do not cover this title (military and some elected roles), so pay and outlook are not shown." :
      j.bm === 1 ? "Pay, openings and outlook are for the broader BLS category “" + esc(j.bt) + "” (SOC " + esc(j.c.slice(0, 7)) + "), not for this title alone. BLS does not publish a distinct wage or projections series for this O*NET occupation." : j.w == null ? "BLS does not publish an annual median wage for this occupation (often paid hourly or per event)." : "";
    var liveCard = window.SR_AFF_LIVE ? SR_AFF_LIVE.liveCards([j.c]) : "";
    var courses = (j.s && j.s.length) || liveCard ? DISCLOSURE + '<div class="course-grid">' + (j.s && j.s.length ? j.s.map(courseCard).join("") : "") + liveCard + "</div>" :
      (window.SR_AFF_LIVE && SR_AFF_LIVE.amazonSection ? DISCLOSURE : "") + '<div class="notice"><p><strong>No course match yet.</strong> We leave this empty rather than push a course that does not fit. Many of these roles are learned on the job, through a degree, or through an employer or union program. The O*NET and BLS links describe the usual training path.</p></div>';
    JA.innerHTML =
      '<section class="job-hero"><div class="wrap">' +
      '<nav class="crumbs" aria-label="Breadcrumb"><a href="' + allHref() + '">All jobs</a><span aria-hidden="true">/</span><span>' + esc(M.groups[j.g]) + "</span></nav>" +
      '<p class="eyebrow">' + (TR ? "Specialty roadmap" : "Roadmap") + " · SOC " + esc(j.c) + "</p><h1>" + esc(title) + "</h1>" +
      (TR ? '<p class="variant-note tr15-note">A specialty of <a href="' + jobHref(j.c) + '">' + esc(j.t) + "</a> (" + esc(TR.src === "alias" ? "closest official occupation" : TR.src + " title") + ")." +
        " Steps, pay and outlook come from that occupation." + (TR.certs.length || TR.lic ? " Certifications" + (TR.lic ? " and the license" : "") + " that name this title are listed first." : " CareerOneStop lists no certification that names this title, so the occupation’s list is shown.") + "</p>" + '<p class="lede">' + esc(j.d) + "</p>" :
      V ? '<p class="variant-note">Closest official occupation: <a href="' + jobHref(j.c) + '">' + esc(j.t) + "</a>. Pay and outlook below are for that occupation.</p>" + '<p class="lede">' + esc(V.blurb) + "</p>" : '<p class="lede">' + esc(j.d) + "</p>") +
      '<div class="aj-tags">' + growthTag(j.p) + licTag(j) + (j.s ? '<span class="tag tag-pay">' + j.s.length + (j.s.length === 1 ? " course match" : " course matches") + "</span>" : "") + (ncert ? '<a class="tag tag-cert" href="#certs" data-local>' + ncert + (ncert === 1 ? " certification" : " certifications") + "</a>" : "") + "</div>" +
      '<div class="stat-row">' + (j.g === "55" && MXJ.length ? stat("Civilian matches' pay", milPay(MXJ), "BLS medians of matched civilian jobs") : stat("Median pay", money(j.w), "per year, May 2025 · BLS estimate, not a promise")) + stat("Growth", pct(j.p), "2025–35 projection") +
      stat("Openings", k(j.o), "per year, average") + stat("Entry education", esc(eduLabel(j)), eduCaption(j), true) + "</div>" +
      (blsNote ? '<p class="cite" style="margin-top:.9rem">' + blsNote + "</p>" : "") + "</div></section>" +
      (window.SR_GAP29 && !SINGLE ? SR_GAP29.html(j) : "") +
      jnav13() +
      '<section class="section job-sec13" style="padding-top:2rem"><div class="wrap job-layout"><div class="job-main13">' +
      /* v13: fixed section order — 1 Your steps, 2 Certifications & license, 3 Courses & exam prep, 4 Live openings, 5 No experience, 6 Go independent */
      '<section class="rs13 rs13-steps" data-sec13="steps" aria-labelledby="steps">' + milNote + stepsHtml(steps, "sr-steps-" + j.c + (vkey ? "-" + vkey : "") + (TR ? "-t-" + SR_TR.norm(TR.t).replace(/ /g, "-") : "")) + '<p class="ctx9" role="note">Your checklist is for your own planning. It isn’t a hiring decision or a guarantee, and it must not be used to make employment decisions about anyone.</p></section>' +
      '<section class="rs13 rs13-certs" data-sec13="certs" aria-labelledby="certs">' + certSection(j, vkey, TR) + "</section>" +
      '<section class="rs13 rs13-courses" data-sec13="courses" aria-labelledby="courses"><h2 class="h-sec" id="courses">Courses and exam prep</h2>' +
      '<div class="rr69"><span>Already licensed or certified?</span><a class="btn btn-sm rr14-armbtn" href="' + remHref(j.c, (j.lt && j.lt[0]) || (cs.r[0] && cs.r[0].n) || (cs.c[0] && cs.c[0].n) || "") + '">Set renewal reminder →</a></div>' + courses + (window.SR_AFF_LIVE && SR_AFF_LIVE.amazonSection ? SR_AFF_LIVE.amazonSection({ title: title, codes: [j.c], certs: cs, group: j.g }) : "") + "</section>" +
      '<details id="open12" class="op12 rs13 rs13-open dd88" data-sec13="open12" data-dd88="open12" aria-label="Live openings"></details>' +
      '<details id="first9" class="first9-slot rs13 rs13-first dd88" data-sec13="first9" data-dd88="first9"></details>' +
      '<div id="indie9-job" class="rs13 rs13-indie" data-sec13="indie9-job"></div>' +
      (CUR28 ? more28(title) : "") + "</div>" +
      '<aside class="job-side">' +
      '<div class="side-card"><h3>Official sources</h3><ul class="side-links">' +
      '<li><a href="https://www.onetonline.org/link/summary/' + j.c + '" target="_blank" rel="noopener noreferrer">O*NET OnLine: ' + esc(j.c) + "</a></li>" +
      (j.oh ? '<li><a href="' + esc(j.oh) + '" target="_blank" rel="noopener noreferrer">BLS Occupational Outlook Handbook</a></li>' : M.oohFallback && j.g !== "55" ? '<li><a href="' + esc(M.oohFallback) + '" target="_blank" rel="noopener noreferrer">BLS: data for occupations not covered in detail</a></li>' : "") +
      '<li><a href="https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx" target="_blank" rel="noopener noreferrer">CareerOneStop License Finder</a>' + sgHtml("https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx", { job: title }, { label: "How to use this site, step by step" }) + '</li>' +
      '<li><a href="' + certFinder(j.t) + '" target="_blank" rel="noopener noreferrer">CareerOneStop Certification Finder</a>' + sgHtml(certFinder(j.t), { job: title }, { label: "How to use this site, step by step" }) + '</li>' + (CUR28 && !EXP28.sg ? '<li><button type="button" class="link-btn" data-more28="sg">Show how to use these sites, step by step</button></li>' : "") + '</ul></div>' +
      (V && V.guides && window.SR_MONEY ? (function () {
        var by = {}; (window.SR_MONEY.guides || []).forEach(function (g) { by[g.slug] = g; });
        var gl = V.guides.filter(function (x) { return by[x]; });
        return gl.length ? '<div class="side-card side-guide"><h3>Members how-to guides</h3><ul class="side-links">' + gl.map(function (x) { return '<li><button type="button" class="link-btn" data-open-guide="' + esc(x) + '">' + esc(by[x].title) + "</button></li>"; }).join("") + '</ul><p class="cite">The first 3 steps are free to preview. Educational only; no income promised.</p></div>' : "";
      })() : "") +
      (MXJ.length ? '<div class="side-card"><h3>Civilian jobs that match</h3><ul class="side-links">' + MXJ.map(function (r) { return '<li><a href="' + jobHref(r.c) + '">' + esc(r.t) + "</a></li>"; }).join("") + "</ul></div>" : "") +
      (related.length ? '<div class="side-card"><h3>' + (j.g === "55" ? "Other military occupations" : "Related jobs") + '</h3><ul class="side-links">' + related.map(function (r) { return '<li><a href="' + jobHref(r.c) + '">' + esc(r.t) + "</a></li>"; }).join("") + "</ul></div>" : "") +
      (CUR28 ? "" : srcNotes("#job-sources")) +
      (CUR28 ? "" : '<div class="side-card side-cta"><h3>New here?</h3><p>See how a roadmap works in the <a href="' + (SINGLE ? "#roadmap" : root + "how-it-works") + '">how it works</a>, or ' + (!(window.SR_CONFIG && window.SR_CONFIG.launch && window.SR_CONFIG.launch.publicAccounts === true) ? '<a href="' + (SINGLE ? "#all-jobs" : root + "all-jobs") + '">browse all roadmaps</a>.' : '<a href="' + (SINGLE ? "#start" : root + "start") + '">create an account</a> to save your progress.') + '</p></div>') +
      "</aside></div>" +
      (CUR28 ? '<div class="wrap"><p class="cite job-src28" id="job-sources"><a href="' + pageHref("sources") + '">Full sources &amp; data notes</a></p></div></section>' : '<details class="job-src-det" id="job-sources"><summary>Sources &amp; data notes</summary>' +
      "<ul class=\"cite-list\">" +
      "<li>" + esc(M.sources.onet) + ".</li>" +
      "<li>" + esc(M.sources.bls) + ".</li>" +
      "<li>" + esc(M.sources.lic) + ".</li>" +
      (MXJ.length && M.sources.mil ? "<li>" + esc(M.sources.mil) + ".</li>" : "") +
      (CE && CE.meta && CE.meta.src ? "<li>Certification data: " + esc(CE.meta.src) + ". Required items cite the rule they come from.</li>" : "") +
      "<li>First-foot sources: O*NET Job Zones; BLS Employment Projections (education, training); " + esc((window.SR_FIRST && window.SR_FIRST.src && window.SR_FIRST.src.rapids) || "U.S. DOL RAPIDS to O*NET-SOC crosswalk via O*NET") + "; OPM (5 CFR part 362).</li>" +
      "<li>College search references use the U.S. Department of Education College Scorecard (school data from IPEDS).</li>" +
      "<li>National figures. They can change; recheck official pages before relying on them.</li></ul>" +
      '<p><a href="' + pageHref("sources") + '">Full sources &amp; data notes</a></p></details></section>');
    JA.querySelectorAll("a[data-local]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); var t = document.getElementById(a.getAttribute("href").slice(1)); if (!t) return; if (t.hasAttribute("data-center")) centerEl(t); else t.scrollIntoView({ behavior: "smooth" }); }); });
    if (location.hash === "#job-sources") { var d0 = document.getElementById("job-sources"); if (d0) { d0.open = true; d0.scrollIntoView(); } }
    bindSteps(JA); bindStep12(JA); bind28(code); if (window.SR_SC29) SR_SC29.bind(JA); if (window.SR_GAP29) SR_GAP29.bind(JA);
    try { localStorage.setItem("sr_steps_total", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("sr_steps_total") || "{}"), (function () { var o = {}; o["sr-steps-" + j.c + (vkey ? "-" + vkey : "") + (TR ? "-t-" + SR_TR.norm(TR.t).replace(/ /g, "-") : "")] = { n: steps.length, t: title, c: j.c, v: vkey }; return o; })()))); } catch (e) {}
    window.SR_CURJOB = { c: j.c, v: vkey, t: title, steps: steps.length, tr: TR ? 1 : 0 }; window.dispatchEvent(new CustomEvent("sr:job", { detail: window.SR_CURJOB }));
    if (window.SR_REVEAL) window.SR_REVEAL(JA); else JA.querySelectorAll("[data-reveal]").forEach(function (el) { el.classList.add("is-in"); });
  }
  /* combined roadmaps: job.html?c=49-9092.00+51-4121.00&t=Underwater%20Welder opens combo.html with the same codes */
  if (JA && !SINGLE) {
    var cq = new URLSearchParams(location.search).get("c") || "";
    if (/^\d{2}-\d{4}\.\d{2}[ ,+]\d{2}-\d{4}\.\d{2}$/.test(cq.trim())) { location.replace(root + "combo" + location.search + location.hash); JA = null; }
  }
  /* shared with js/combo.js so a combined roadmap renders steps and certification cards exactly like a single roadmap */
  window.SR_JD = { BY: BY, JOBS: JOBS, M: M, esc: esc, jobHref: jobHref, allHref: allHref, pageHref: pageHref, money: money, pct: pct, k: k, eduLabel: eduLabel, growthTag: growthTag, licTag: licTag,
    certsFor: certsFor, certCard: certCard, priLbl: priLbl, certRank: certRank, LBL: LBL, PRI: PRI, certFinder: certFinder, remHref: remHref, sgHtml: sgHtml, stat: stat, jnav13: jnav13,
    milPay: milPay, milPanel: milPanel, BYC_: BYC_, stepsHtml: stepsHtml, bindSteps: bindSteps, eduPanel: eduPanel, licPanel: licPanel, bindStep12: bindStep12, lfUrl: lfUrl, srcNotes: srcNotes, courseCard: courseCard, DISCLOSURE: DISCLOSURE, centerEl: centerEl, migrate69: migrate69 };
  if (JA) {
    var bodyCode = (document.body && document.body.getAttribute("data-job-code")) || "";
    var initial = SINGLE ? (location.hash.match(/^#job\/(.+)$/) || [])[1] : (new URLSearchParams(location.search).get("c") || new URLSearchParams(location.search).get("code") || bodyCode || location.hash.replace("#", ""));
    renderJob(decodeURIComponent(initial || "29-1141.00"));
    window.addEventListener("sr:route", function (e) { var m = /^job\/(.+)$/.exec(e.detail); if (m) renderJob(decodeURIComponent(m[1])); });
  }
  /* ---------------- Home search hits ---------------- */
  var HF = document.getElementById("job-search");
  if (HF) {
    HF.addEventListener("submit", function () {
      var out = document.getElementById("search-result");
      var q = ((HF.querySelector('[name="title"]') || {}).value || "").trim().toLowerCase();
      if (!out || !q) return;
      var words = q.split(/\s+/);
      var hits = JOBS.filter(function (j) { return words.every(function (w) { return j._s.indexOf(w) >= 0; }); });
      hits.sort(function (a, b) { return (a.t.toLowerCase().indexOf(q) === 0 ? 0 : 1) - (b.t.toLowerCase().indexOf(q) === 0 ? 0 : 1) || (b.e || 0) - (a.e || 0); });
      var html = '<div class="home-hits"><p class="search-note"><strong>' + hits.length + "</strong> official occupation" + (hits.length === 1 ? "" : "s") + " match. " + '<a href="' + allHref(q) + '">See all in the directory →</a></p>';
      if (hits.length) html += "<ul>" + hits.slice(0, 5).map(function (j) { return '<li><a href="' + jobHref(j.c) + '">' + esc(j.t) + "</a><span>" + money(j.w) + "</span></li>"; }).join("") + "</ul>";
      out.insertAdjacentHTML("beforeend", html + "</div>");
    });
  }
  window.SR_DIRECTORY = { allHref: allHref, jobHref: jobHref, count: JOBS.length };
})();
