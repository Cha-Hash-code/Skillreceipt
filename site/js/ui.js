/* SkillReceipt v6 UI: type-ahead job search, modals, counters, typing effect, tilt, field filters.
   Works in the multi-file preview and the single-file build (window.SR_SINGLE). */
(function () {
  var REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var D = window.SR_JOBS, DIR = window.SR_DIRECTORY || {};
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  function jobHref(c, v) { return DIR.jobHref ? DIR.jobHref(c, v) : root + "job?c=" + encodeURIComponent(c) + (v ? "&v=" + encodeURIComponent(v) : ""); }
  function allHref(q) { return DIR.allHref ? DIR.allHref(q) : root + "all-jobs" + (q ? "?q=" + encodeURIComponent(q) : ""); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function money(w) { return w == null ? "" : "$" + Math.round(w / 1000) + "k"; }

  /* ---- Links that carry a job code or search query (work in both builds) ---- */
  document.querySelectorAll("[data-job]").forEach(function (a) { a.setAttribute("href", jobHref(a.getAttribute("data-job"), a.getAttribute("data-v"))); });
  document.querySelectorAll("[data-q]").forEach(function (a) { if (a.tagName === "A") a.setAttribute("href", allHref(a.getAttribute("data-q"))); });

  /* ---- Modals (native <dialog>: Esc closes) ---- */
  function openModal(id, opener) {
    var d = document.getElementById(id); if (!d) return;
    if (typeof d.showModal === "function") { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
    d._opener = opener || null;
    document.documentElement.classList.add("modal-open");
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-modal]") : null;
    if (t) { e.preventDefault(); openModal(t.getAttribute("data-modal"), t); return; }
    var c = e.target.closest ? e.target.closest("[data-close]") : null;
    if (c) { var d = c.closest("dialog"); if (d) d.close(); return; }
    if (e.target.tagName === "DIALOG" && e.target.classList.contains("sr-modal")) {
      var r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });
  document.addEventListener("close", function (e) {
    var d = e.target; if (!d || d.tagName !== "DIALOG") return;
    if (!document.querySelector("dialog[open]")) document.documentElement.classList.remove("modal-open");
    if (d._opener && d._opener.focus) d._opener.focus();
  }, true);
  window.SR_OPEN_MODAL = openModal;

  /* ---- Shared modals (preview notice, legal, affiliate disclosure) injected on every page ---- */
  var SINGLE = !!window.SR_SINGLE;
  function link(page, label) { return '<a href="' + (SINGLE ? "#" + page : root + page) + '">' + label + "</a>"; }
  var SHARED = {
    "m-preview": ["About SkillReceipt", "<p>SkillReceipt is an affiliate career-roadmap site. Occupational figures are cited from official sources and can change. Some links are affiliate links; SkillReceipt may earn a commission at no extra cost to you. Paid links are labeled." + (SINGLE ? " This single file opens by double-click (file://) and does not need a server." : "") + "</p>"],
    "m-legal": ["Legal &amp; disclosures", "<p>SkillReceipt is not affiliated with LinkedIn, Indeed, Glassdoor, ZipRecruiter, Handshake, Coursera, Google, any course provider or exam body named on job pages, or any employer named in examples. Names of employers, exams, and agencies are used only to identify them (nominative fair use).</p>" +
      "<p>Where we mention official education or training benefits for veterans, we mean benefits described by the U.S. Department of Veterans Affairs and link to <a href=\"https://www.va.gov/education/\" rel=\"noopener noreferrer\">va.gov</a>. SkillReceipt is not an eligible school, State Approving Agency, or VSO, and does not use the GI Bill&reg; trademark.</p>" +
      "<p>Live affiliate links as of December 3, 2026 include Treehouse, LoopCV, JobCopilot, NCLEXDeck, Amazon Associates, Scrum Alliance, TCM Security, Jobscan, Resumeble, and one partner link to a Coursera machine-learning course, and are labeled “Paid link — we may earn a commission.” As an Amazon Associate I earn from qualifying purchases. Other course and tool links open the provider’s public page with no tracking. They are disclosed on every page that shows them, and steps are never ranked by commission. Occupational figures come from cited official sources (O*NET 31.0; BLS Employment Projections 2025–35 and May 2025 wages; CareerOneStop License Finder) and can change. A readiness score does not guarantee hiring, admission, licensure, or exam passage.</p>" +
      "<p>Photos are used under their licenses and do not imply endorsement by any photographer, agency, or person pictured. Illustrations and animations are original. " + link("credits", "Photo credits") + ".</p>" +
      "<p>&copy; 2026 SkillReceipt. " + link("affiliate-disclosure", "Affiliate disclosure") + " · " + link("privacy", "Privacy Policy") + " · " + link("terms", "Terms of Service") + "</p>"],
    "m-aff": ["Affiliate disclosure", "<p>Some links are affiliate links; SkillReceipt may earn a commission at no extra cost to you. Live affiliate links as of December 3, 2026 include Treehouse, LoopCV, JobCopilot, NCLEXDeck, Amazon Associates, Scrum Alliance, TCM Security, Jobscan, Resumeble, and one partner link to a Coursera machine-learning course, and they are labeled “Paid link — we may earn a commission.” As an Amazon Associate I earn from qualifying purchases. Other course links may still open a provider’s public page with no tracking until that program approves us.</p><p>Courses and tools are matched to the job by relevance, never by commission. Exam bodies and providers are named only to identify them; none endorse SkillReceipt.</p><p>" + link("affiliate-disclosure", "Read the full disclosure page") + "</p>"]
  };
  Object.keys(SHARED).forEach(function (id) {
    if (document.getElementById(id)) return;
    var d = document.createElement("dialog");
    d.className = "sr-modal"; d.id = id; d.setAttribute("aria-labelledby", id + "-t");
    d.innerHTML = '<div class="sr-modal-head"><h2 id="' + id + '-t">' + SHARED[id][0] + '</h2><button type="button" class="sr-x" data-close aria-label="Close">×</button></div><div class="sr-modal-body">' + SHARED[id][1] + "</div>";
    document.body.appendChild(d);
  });
  /* close the modal when a link inside it is followed (hash routes in the single file) */
  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("dialog a[href]") : null;
    if (a) { var d = a.closest("dialog"); if (d && d.open) d.close(); }
  });


  /* ---- Type-ahead job search ---- */
  var IDX = null;
  function norm(s) { return s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
  var STOP = { and: 1, of: 1, the: 1, except: 1, including: 1, all: 1, other: 1, in: 1, for: 1 };
  function initials(n) { return n.split(" ").filter(function (w) { return !STOP[w]; }).map(function (w) { return w[0]; }).join(""); }
  /* Popular skills and tools people type that are not job titles; each maps to the occupations that use them most. */
  var SKILLS = {
    "python": ["15-1252.00", "15-2051.00"], "javascript": ["15-1254.00", "15-1252.00"], "java": ["15-1252.00"], "react": ["15-1254.00"],
    "sql": ["15-1242.00", "15-2051.00"], "ai": ["15-1221.00", "15-2051.00"], "machine learning": ["15-1221.00", "15-2051.00"],
    "solidity": ["15-1299.07"], "web3": ["15-1299.07"], "crypto": ["15-1299.07", "15-1212.00"], "nft": ["27-1013.00", "15-1299.07"],
    "smart contracts": ["15-1299.07"], "figma": ["15-1255.00", "27-1024.00"], "photoshop": ["27-1024.00"], "ux": ["15-1255.00"], "ui": ["15-1255.00"],
    "cdl": ["53-3032.00"], "hvac": ["49-9021.00"], "aws": ["15-1241.00", "15-1299.08"], "cloud": ["15-1241.00", "15-1299.08"],
    "excel": ["43-3031.00"], "cybersecurity": ["15-1212.00"], "hacking": ["15-1299.04"], "quantum": ["19-2012.00", "15-1299.05"]
  };
  var BYCODE = null;
  function buildIdx() {
    if (IDX && (IDX.tx || !window.SR_TX)) return IDX;
    if (!D) return IDX;
    IDX = []; BYCODE = {};
    var T = window.SR_TITLES, AL = window.SR_ALIASES || [];
    D.jobs.forEach(function (j, i) {
      BYCODE[j.c] = i;
      var n = norm(j.t);
      IDX.push({ n: n, i: i, alt: null, ini: initials(n), w: n.split(" "), off: 1 });
      /* every O*NET alternate + reported title when titles.js is loaded (54k), else the short list in jobs-data */
      var alts = T && T[i] ? T[i].split("|") : (j.a || []);
      alts.forEach(function (a) {
        var an = norm(a); if (!an || an === n) return;
        var m = /\(([A-Z][A-Z0-9]{1,6})\)/.exec(a) || /^([A-Z][A-Z0-9]{1,6}) \(/.exec(a);
        IDX.push({ n: an, i: i, alt: a, w: an.split(" "), acr: m ? m[1].toLowerCase() : null });
      });
    });
    /* v15: extra titles (BLS SOC direct-match, RAPIDS apprenticeships, CareerOneStop license titles), loaded by js/title-roadmaps.js */
    if (window.SR_TX) SR_TX.l.forEach(function (x) { var an = norm(x[0]); if (an) IDX.push({ n: an, i: x[1], alt: x[0], w: an.split(" "), tx: x[2] }); });
    IDX.tx = !!window.SR_TX;
    AL.forEach(function (a) {
      if (BYCODE[a.c] == null) return;
      var tset = {}; (T && T[BYCODE[a.c]] ? T[BYCODE[a.c]].split("|") : []).forEach(function (x) { tset[norm(x)] = 1; });
      a.onet = !!tset[norm(a.t)] || a.k.split("|").some(function (k) { return tset[norm(k)]; });
      /* v13: the alias label itself is searchable too ("Grocery shopper (app-based)" found nothing when typed in full) */
      var seen = {}; a.k.split("|").concat([a.t]).forEach(function (k) { var kn = norm(k); if (!kn || seen[kn]) return; seen[kn] = 1; IDX.push({ n: kn, i: BYCODE[a.c], alt: a.t, al: a, w: kn.split(" "), off: 1 }); });
    });
    return IDX;
  }
  function subseq(q, s) { var k = 0; for (var x = 0; x < s.length && k < q.length; x++) if (s[x] === q[k]) k++; return k === q.length; }
  function fuzzyWords(words, ws) {
    return words.every(function (q) {
      if (q.length <= 3) return ws.some(function (w) { return w.indexOf(q) === 0; });
      return ws.some(function (w) { return w[0] === q[0] && w.length <= q.length * 2 + 2 && subseq(q, w); });
    });
  }
  function search(q, limit) {
    q = norm(q); if (!q || !buildIdx()) return [];
    var best = {}, words = q.split(" ");
    function put(i, sc, alt, skill, al) {
      var key = i + (al && al.v ? "/" + al.v : ""), cur = best[key];
      /* for the same job, an official-title match wins over an alternate unless the alternate is clearly closer */
      function adj(sc0, a0, s0, l0) { return sc0 - (!a0 && !s0 && !l0 ? 0.35 : 0); }
      if (!cur || adj(sc, alt, skill, al) < adj(cur.sc, cur.alt, cur.skill, cur.al) || (sc === cur.sc && alt && cur.alt && alt.length < cur.alt.length)) best[key] = { sc: sc, i: i, alt: alt, skill: skill, al: al || null, strong: false };
    }
    Object.keys(SKILLS).forEach(function (k) {
      if (k.indexOf(q) === 0 && q.length >= Math.min(2, k.length)) SKILLS[k].forEach(function (c, x) { if (BYCODE[c] != null) put(BYCODE[c], (k === q ? 0.4 : 1.4) + x * 0.05, null, k); });
    });
    var one = words.length === 1, q1 = " " + q;
    /* v11: when the whole query is an existing O*NET title, a search alias that only appears inside it must not jump ahead */
    var exAny = IDX.some(function (e) { return !e.al && e.n === q; });
    for (var x = 0; x < IDX.length; x++) {
      var e = IDX[x], sc = 99, n = e.n;
      if (e.acr && e.acr === q) sc = 0.25;
      else if (n.indexOf(q) === 0) sc = 0;
      else if (e.al && words.length > 1 && (" " + q + " ").indexOf(" " + n + " ") >= 0) sc = 0.5;
      else if (one && (n === q + "s" || n === q + "es")) sc = 0;
      else if (one && !e.off && n.indexOf(q) < 0) continue;
      if (sc === 99) {
        if (one && e.w.some(function (w) { return w === q || w === q + "s" || w === q + "es"; })) sc = 0.1;
        else if (!e.alt && q.length >= 2 && one && e.ini === q) sc = 0.2;
        else if ((" " + n).indexOf(q1) >= 0) sc = 1;
        else if (words.length > 1 && words.every(function (w) { return (" " + n).indexOf(" " + w) >= 0; })) sc = 2;
        else if (n.indexOf(q) > 0 && q.length >= 3) sc = 3;
        else if (q.length >= 4 && e.off && fuzzyWords(words, e.w)) sc = 6;
      }
      if (sc === 99) continue;
      var strong = false;
      if (e.al) { if (n === q || (sc === 0.5 && !exAny)) { sc = -0.3; strong = true; } else sc += 0.5; }
      else if (e.alt && !e.acr) sc += 0.5;
      else if (e.alt && e.acr !== q) sc += 0.5;
      put(e.i, sc, e.alt, null, e.al);
      /* v13: an exact alias hit keeps its row even when the official title also matched ("architect" was losing to Architectural and Engineering Managers) */
      if (strong) best[e.i + (e.al.v ? "/" + e.al.v : "")] = { sc: sc, i: e.i, alt: e.alt, skill: null, al: e.al, strong: true };
    }
    /* close text matches are re-ranked by how many people hold the job, so common jobs surface first */
    function rank(r) { var e = D.jobs[r.i].e || 0; return r.sc + (r.sc < 2 ? -0.25 * Math.log10(Math.max(e, 1)) : 0); }
    var aliasLbl = {};
    Object.keys(best).forEach(function (k) { var r = best[k]; if (r.al) aliasLbl[r.i + "|" + norm(r.al.t)] = 1; });
    return Object.keys(best).filter(function (k) { var r = best[k]; return !(r.alt && !r.al && aliasLbl[r.i + "|" + norm(r.alt)]); })
      .map(function (k) { var r = best[k]; r.rk = rank(r) - (r.al && r.strong ? 0.6 : 0); return r; }).sort(function (a, b) {
      return a.rk - b.rk || (D.jobs[b.i].e || 0) - (D.jobs[a.i].e || 0);
    }).filter(comboRows).slice(0, limit || 8);
  }
  window.SR_SEARCH = search;
  /* v15: a title filed under two occupations (data/combos.js) becomes ONE row linking to its combined roadmap */
  var comboSeen = null;
  function comboRows(r, x) {
    if (x === 0) comboSeen = {};
    var t = r.al ? r.al.t : r.alt, e = t && window.SR_TR && SR_TR.combo(t);
    /* Attach by title even if we overrode the occupation codes (e.g. E&I Technician no longer uses Robotics). */
    if (!e) return true;
    var n = SR_TR.norm(e.t); if (comboSeen[n]) return false;
    comboSeen[n] = 1; r.combo = e; return true;
  }
  function jobTitle(c) { var i = BYCODE && BYCODE[c]; return i == null ? c : D.jobs[i].t; }
  function comboPay(e) {
    /* two BLS medians, not a combined figure: "$54k–$73k across both fields" */
    var wa = D.jobs[BYCODE[e.c[0]]] && D.jobs[BYCODE[e.c[0]]].w, wb = D.jobs[BYCODE[e.c[1]]] && D.jobs[BYCODE[e.c[1]]].w;
    var v = [wa, wb].filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
    if (!v.length) return "";
    /* v13: when BLS publishes no median for one of the two fields, say the figure covers one field only */
    if (v.length === 1) return '<span class="ta-pay">' + money(v[0]) + "<small>/yr · one field only (no BLS median for the other)</small></span>";
    if (v[0] === v[1]) return '<span class="ta-pay">' + money(v[0]) + "<small>/yr</small></span>";
    return '<span class="ta-pay ta-pay-2">' + money(v[0]) + "–" + money(v[1]) + "<small> across both fields</small></span>";
  }
  function comboLine(e, j) {
    var a = jobTitle(e.c[0]), b = jobTitle(e.c[1]);
    var tag = e.k === "both" ? '<span class="ta-combo ta-combo-2">2 roadmaps</span>' : '<span class="ta-combo">Combined roadmap</span>';
    if (e.k === "pair") return '<span class="ta-part">part of</span> ' + esc(a) + " · plus diving (" + esc(b) + ") " + tag;
    return '<span class="ta-part">part of</span> ' + esc(a) + " <b>and</b> " + esc(b) + " " + tag;
  }
  window.SR_COMBO_LINE = comboLine;
  function mark(text, q) {
    var n = text.toLowerCase(), k = n.indexOf(q.toLowerCase().trim());
    if (k < 0 || !q.trim()) return esc(text);
    return esc(text.slice(0, k)) + "<mark>" + esc(text.slice(k, k + q.trim().length)) + "</mark>" + esc(text.slice(k + q.trim().length));
  }
  document.querySelectorAll("[data-typeahead]").forEach(function (form, fi) {
    var input = form.querySelector("input[type=search], input[type=text]");
    var list = form.querySelector(".ta-list");
    if (!input || !list) return;
    var lid = "ta-list-" + fi, active = -1, items = [], routes = [];
    list.id = lid; list.setAttribute("role", "listbox");
    input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", lid); input.setAttribute("aria-expanded", "false"); input.setAttribute("autocomplete", "off");
    function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; form.classList.remove("ta-open"); }
    function setActive(k) {
      var opts = list.querySelectorAll("[role=option]");
      opts.forEach(function (o, x) { o.classList.toggle("is-active", x === k); o.setAttribute("aria-selected", x === k ? "true" : "false"); });
      active = k;
      if (opts[k]) { input.setAttribute("aria-activedescendant", opts[k].id); opts[k].scrollIntoView({ block: "nearest" }); }
    }
    function render() {
      var q = input.value;
      items = search(q, 8);
      if (!q.trim()) { close(); return; }
      /* v11: intent routes (internships, remote, veterans, federal, side hustle ...) and military codes go first */
      routes = [];
      var ri = window.SR_INTENT && SR_INTENT(q), mc = window.SR_MILCODE && SR_MILCODE(q), oc = window.SR_OPMCODE && SR_OPMCODE(q);
      if (oc && window.SR_LOOKUP_HREF) routes.push({ href: SR_LOOKUP_HREF("federal", oc.n), t: "Federal series " + oc.n + ": " + oc.t, s: "Closest civilian job and a USAJOBS search" });
      if (mc && window.SR_LOOKUP_HREF) routes.push({ href: SR_LOOKUP_HREF("military", mc), t: "Military code " + mc, s: "Civilian jobs that match, from the O*NET military crosswalk" });
      if (ri && window.SR_ROUTE_HREF) routes.push({ href: ri.page === "lookups" && window.SR_LOOKUP_HREF ? SR_LOOKUP_HREF(ri.sub, "") : SR_ROUTE_HREF(ri), t: ri.label, s: ri.note || "A kind of work, not one job title" });
      var rhtml = routes.map(function (r, x) { return '<li role="option" id="' + lid + "-r" + x + '" class="ta-opt ta-route" data-i="r' + x + '"><span class="ta-main"><strong>' + esc(r.t) + "</strong><small>" + esc(r.s) + '</small></span><span class="ta-side">→</span></li>'; }).join("");
      var html = rhtml + items.map(function (r, x) {
        var j = D.jobs[r.i];
        var lic = j.L >= 2 ? '<span class="ta-lic">Licensed</span>' : "";
        var main = r.combo ? '<strong>' + mark(r.combo.t, q) + '</strong><small>' + comboLine(r.combo, j) + "</small>" :
          r.al ? '<strong>' + mark(r.al.t, q) + '</strong><small>' + (r.al.onet ? '<span class="ta-part">part of</span> ' : "Closest official job: ") + esc(j.t) + (r.al.v ? ' · <span class="ta-cert">certifications included</span>' : "") + "</small>" :
          r.alt ? '<strong>' + mark(r.alt, q) + '</strong><small><span class="ta-part">part of</span> ' + esc(j.t) + "</small>" :
          '<strong>' + mark(j.t, q) + "</strong>" + (r.skill ? '<small>Uses the skill “' + esc(r.skill) + "”</small>" : '<small>' + esc((D.meta.groups || {})[j.g] || "") + "</small>");
        var aria = r.combo ? r.combo.t + " — part of " + jobTitle(r.combo.c[0]) + " and " + jobTitle(r.combo.c[1]) + (r.combo.k === "both" ? ", 2 roadmaps" : ", combined roadmap") : r.alt && !r.al ? r.alt + " — part of " + j.t : "";
        var pay = r.combo ? comboPay(r.combo) : (j.w ? '<span class="ta-pay">' + money(j.w) + "<small>/yr</small></span>" : "");
        return '<li role="option" id="' + lid + "-" + x + '" class="ta-opt' + (r.alt || r.al ? " ta-alt" : "") + (r.combo ? " ta-comborow" : "") + '" data-i="' + x + '"' + (aria ? ' aria-label="' + esc(aria) + (r.combo && pay ? ". Pay " + pay.replace(/<[^>]+>/g, "") : "") + '"' : "") + '><span class="ta-main">' + main +
          '</span><span class="ta-side">' + lic + pay + "</span></li>";
      }).join("");
      html += '<li role="option" id="' + lid + '-all" class="ta-opt ta-all" data-i="all"><span class="ta-main"><strong>See all results for “' + esc(q.trim()) + '”</strong></span><span class="ta-side">→</span></li>';
      html += '<li role="option" id="' + lid + '-sug" class="ta-opt ta-sug" data-i="suggest"><span class="ta-main"><strong>' + (items.length ? "Not the job you meant?" : "No match for “" + esc(q.trim()) + "”.") + ' Tell us and get a free report</strong><small>We research it and email you a full roadmap, free.</small></span><span class="ta-side">＋</span></li>';
      var wasOpen = form.classList.contains("ta-open");
      list.innerHTML = html; list.hidden = false; input.setAttribute("aria-expanded", "true"); form.classList.add("ta-open");
      /* phones: lift the search box to just under the sticky header so the list has the whole screen below it */
      if (!wasOpen && window.innerWidth <= 640) {
        var hh = (document.querySelector(".site-header") || { offsetHeight: 0 }).offsetHeight, top = form.getBoundingClientRect().top;
        if (Math.abs(top - (hh + 10)) > 24) window.scrollBy({ top: top - hh - 10, behavior: REDUCE ? "auto" : "smooth" });
      }
      /* v70: tablets and desktops: if the list runs past the bottom of the screen, scroll only as far as needed to show all of it (never past the search box) */
      else if (!wasOpen) {
        var hh2 = (document.querySelector(".site-header") || { offsetHeight: 0 }).offsetHeight, over = list.getBoundingClientRect().bottom - (window.innerHeight - 12), room = form.getBoundingClientRect().top - hh2 - 10;
        if (over > 0 && room > 0) window.scrollBy({ top: Math.min(over, room), behavior: REDUCE ? "auto" : "smooth" });
      }
      var exact = mc || oc || (ri && ri.k.split("|").some(function (k) { return norm(k) === norm(q); }));
      setActive(routes.length && (exact || !items.length) ? 0 : items.length ? routes.length : -1);
    }
    function go(k) {
      var q = input.value.trim();
      if (k === "suggest") { close(); if (window.SR_SUGGEST) window.SR_SUGGEST({ title: q, from: "hero-search" }); return; }
      if (typeof k === "string" && k.charAt(0) === "r" && routes[+k.slice(1)]) { location.href = routes[+k.slice(1)].href; return; }
      if (k === "all" || k == null || k < 0 || !items[k]) { if (!items.length || k === "all") { location.href = allHref(q); return; } k = 0; }
      var it = items[k], c = D.jobs[it.i].c;
      if (it.combo && window.SR_TR) { location.href = SR_TR.comboHref(it.combo); return; }
      if (it.al && it.al.v) { location.href = jobHref(c, it.al.v); return; }
      var t = it.al ? it.al.t : it.alt;
      location.href = t && window.SR_TR && !SINGLE ? SR_TR.titleHref(c, t) : jobHref(c);
    }
    input.addEventListener("input", render);
    window.addEventListener("sr:titles-extra", function () { if (document.activeElement === input && input.value.trim()) render(); });
    input.addEventListener("focus", function () { if (input.value.trim()) render(); });
    input.addEventListener("keydown", function (e) {
      var n = list.querySelectorAll("[role=option]").length;
      if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) render(); else setActive((active + 1) % n); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((active - 1 + n) % n); }
      else if (e.key === "Escape") { if (!list.hidden) { e.preventDefault(); close(); } }
      else if (e.key === "Enter") {
        e.preventDefault();
        var opt = list.querySelectorAll("[role=option]")[active];
        var di = opt && opt.getAttribute("data-i"); go(opt ? (di === "all" || di === "suggest" || di.charAt(0) === "r" ? di : +di) : null);
      }
    });
    list.addEventListener("mousedown", function (e) {
      var o = e.target.closest("[role=option]"); if (!o) return;
      e.preventDefault(); var k = o.getAttribute("data-i"); go(k === "all" || k === "suggest" || k.charAt(0) === "r" ? k : +k);
    });
    list.addEventListener("mousemove", function (e) { var o = e.target.closest("[role=option]"); if (o) { var k = [].indexOf.call(list.children, o); if (k !== active) setActive(k); } });
    input.addEventListener("blur", function () { setTimeout(close, 120); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var opt = list.querySelectorAll("[role=option]")[active];
      var di = opt && opt.getAttribute("data-i");
      go(opt ? (di === "all" || di === "suggest" || di.charAt(0) === "r" ? di : +di) : (routes.length ? "r0" : null));
    });
    form.querySelectorAll("[data-fill]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); input.value = b.getAttribute("data-fill"); input.focus(); render(); });
    });
  });

  /* ---- Typing effect in the hero ---- */
  var ty = document.querySelector("[data-typing]");
  if (ty) {
    var words = ty.getAttribute("data-typing").split("|"), wi = 0, ci = 0, del = false;
    if (REDUCE) ty.textContent = words[0];
    else (function tick() {
      var w = words[wi];
      ci += del ? -1 : 1; ty.textContent = w.slice(0, ci);
      var wait = del ? 35 : 75;
      if (!del && ci === w.length) { del = true; wait = 1500; }
      else if (del && ci === 0) { del = false; wi = (wi + 1) % words.length; wait = 300; }
      setTimeout(tick, wait);
    })();
  }

  /* ---- Animated counters ---- */
  function runCounter(el) {
    var end = parseFloat(el.getAttribute("data-count")), dur = 1400, t0 = null;
    if (REDUCE) { el.textContent = end.toLocaleString("en-US"); return; }
    function step(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 3))); el.textContent = v.toLocaleString("en-US"); if (p < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  }
  var counters = document.querySelectorAll("[data-count]");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && !e.target._done) { e.target._done = 1; runCounter(e.target); } }); }, { threshold: 0.4 });
    counters.forEach(function (c) { io.observe(c); });
    /* replay CSS demos when they come into view */
    var io2 = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("in-view", e.isIntersecting); }); }, { threshold: 0.25 });
    document.querySelectorAll(".anim-on-view").forEach(function (n) { io2.observe(n); });
  } else { counters.forEach(runCounter); }

  /* ---- Hover tilt on cards ---- */
  if (!REDUCE && window.matchMedia("(hover: hover)").matches) {
    document.querySelectorAll("[data-tilt]").forEach(function (c) {
      c.addEventListener("mousemove", function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.transform = "perspective(800px) rotateX(" + (-y * 6).toFixed(2) + "deg) rotateY(" + (x * 8).toFixed(2) + "deg) translateY(-4px)";
      });
      c.addEventListener("mouseleave", function () { c.style.transform = ""; });
    });
  }

  /* ---- Field filter tabs ---- */
  var tabs = document.querySelectorAll("[data-field-tab]");
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      var k = t.getAttribute("data-field-tab");
      tabs.forEach(function (x) { x.classList.toggle("is-on", x === t); x.setAttribute("aria-pressed", x === t ? "true" : "false"); });
      document.querySelectorAll("[data-cat]").forEach(function (card) {
        card.hidden = !(k === "all" || card.getAttribute("data-cat").split(" ").indexOf(k) >= 0);
      });
    });
  });
  /* ---- "Show all fields" + CTA focus ---- */
  var more = document.getElementById("fields-more"), grid = document.getElementById("field-grid");
  if (more && grid) more.addEventListener("click", function () { grid.classList.add("show-all"); more.hidden = true; });
  tabs.forEach(function (t) { t.addEventListener("click", function () { if (grid && t.getAttribute("data-field-tab") !== "all") { grid.classList.add("show-all"); if (more) more.hidden = true; } }); });
  var cta = document.getElementById("cta-search");
  if (cta) cta.addEventListener("click", function (e) {
    e.preventDefault(); var f = document.getElementById("hero-search"); if (!f) return;
    f.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "center" });
    setTimeout(function () { var i = f.querySelector("input"); if (i) i.focus({ preventScroll: true }); }, REDUCE ? 0 : 450);
  });
})();
