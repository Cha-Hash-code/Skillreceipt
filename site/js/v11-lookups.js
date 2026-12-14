/* v11 (Nov 23, 2026): search intent routes, military-to-civilian lookup and federal (OPM) series lookup.
   Data: data/titles.js (SR_INTENTS, SR_OPM), data/military.js (SR_MIL, lazy-loaded; O*NET Military Crosswalk milx0724, CC BY 4.0). */
(function () {
  "use strict";
  var SINGLE = !!window.SR_SINGLE;
  var H = window.SR9 || {};
  var esc = H.esc || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function root() { var s = document.querySelector('script[src*="js/v11-lookups.js"]'); return s ? s.getAttribute("src").replace(/js\/v11-lookups\.js.*$/, "") : ""; }
  var ROOT = root();
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function routeHref(r) {
    if (SINGLE) return "#" + r.page + (r.sub ? "/" + r.sub : r.qs ? "/" + r.qs : "");
    return ROOT + r.page + (r.sub ? "?p=" + r.sub : r.qs ? "?" + r.qs : "");
  }
  window.SR_ROUTE_HREF = routeHref;
  /* intent: the whole query, or a phrase inside it, equals one of the route keywords.
     Remote / WFH queries are matched as a whole query (so “remote pilot” is not treated as a
     remote-jobs search) and do not depend on data/titles.js being loaded. */
  var REMOTE_EXACT = "remote|remote job|remote jobs|remote work|work from home|work from home job|work from home jobs|wfh|wfh jobs|telework|telecommute|telecommuting";
  var REMOTE_ROUTE = { page: "remote-jobs", k: REMOTE_EXACT, label: "Remote jobs", note: "Official occupations that often include remote or work-from-home options, plus federal remote openings from USAJOBS when available." };
  function intent(q) {
    var n = " " + norm(q) + " "; if (n.length < 4) return null;
    var qn = norm(q);
    if (REMOTE_EXACT.split("|").some(function (k) { return norm(k) === qn; })) return REMOTE_ROUTE;
    var R = window.SR_INTENTS || [];
    for (var i = 0; i < R.length; i++) {
      var ks = R[i].k.split("|");
      for (var k = 0; k < ks.length; k++) { var kn = norm(ks[k]); if (kn && n.indexOf(" " + kn + " ") >= 0) return R[i]; }
    }
    return null;
  }
  window.SR_INTENT = intent;
  /* military occupation codes: 11B, 68W, 0311, 3D0X2, IT, NEC 1234 ... */
  var MILRE = /^(?:mos|afsc|nec|rating|moc|military code|code)\s*([0-9a-z]{2,6})$|^([0-9]{1,2}[a-z][0-9a-z]?[0-9]?|[0-9][a-z][0-9][x0-9][0-9][a-z]?|[0-9]{4}[a-z]?)$/i;
  function milCode(q) {
    var m = MILRE.exec(String(q || "").trim()); if (!m) return null; var c = (m[1] || m[2]).toUpperCase();
    if (/^\d{4}$/.test(c) && (c === "1099" || ((window.SR_OPM || {}).s || []).some(function (s) { return s[0] === c; }))) return null;   /* tax form / federal series, not a military code */
    return c;
  }
  window.SR_MILCODE = milCode;
  /* federal OPM series: 2210, GS-2210, WG 4742 (only series we list) */
  function opmCode(q) {
    var m = /^(?:gs|wg|series)?[\s-]*(\d{4})$/i.exec(String(q || "").trim()); if (!m) return null;
    var hit = ((window.SR_OPM || {}).s || []).filter(function (s) { return s[0] === m[1]; })[0];
    return hit ? { n: hit[0], t: hit[1] } : null;
  }
  window.SR_OPMCODE = opmCode;
  function lookupHref(sub, q) {
    return SINGLE ? "#lookups/" + sub + (q ? "&q=" + encodeURIComponent(q) : "") : ROOT + "lookups.html?p=" + sub + (q ? "&q=" + encodeURIComponent(q) : "");
  }
  window.SR_LOOKUP_HREF = lookupHref;
  /* route card used by search pages */
  window.SR_ROUTE_CARD = function (q) {
    var r = intent(q), code = milCode(q), oc = opmCode(q), out = "";
    if (oc) out += card(lookupHref("federal", oc.n), "Federal series " + oc.n + ": " + oc.t, "See the closest civilian job and search USAJOBS for series " + oc.n + ".");
    if (code) out += card(lookupHref("military", code), "Military code " + code, "See the civilian jobs the O*NET military crosswalk matches to " + code + ".");
    if (r) out += card(r.page === "lookups" ? lookupHref(r.sub, "") : routeHref(r), r.label, r.note || "Looks like you’re searching for a kind of work, not one job title.");
    return out;
  };
  function card(href, title, sub) {
    return '<a class="route11" href="' + href + '"><span class="route11-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><span><strong>' + esc(title) + "</strong><small>" + esc(sub) + "</small></span></a>";
  }

  /* all-jobs: route card above the list */
  function allJobsHook() {
    var qi = document.getElementById("aj-q"), list = document.getElementById("aj-list"); if (!qi || !list || qi.__r11) return; qi.__r11 = 1;
    var slot = document.createElement("div"); slot.id = "aj-route"; slot.className = "route11-slot"; list.parentNode.insertBefore(slot, list);
    function upd() { slot.innerHTML = window.SR_ROUTE_CARD(qi.value); }
    qi.addEventListener("input", upd); upd(); setTimeout(upd, 400);
  }

  /* ---------------------------------------------------------------- lookups page */
  var J = (window.SR_JOBS || {}).jobs || [], BY = {}; J.forEach(function (j) { BY[j.c] = j; });
  function jobLink(c) { return H.href ? H.href("job/" + c) : ROOT + "job.html?c=" + encodeURIComponent(c); }
  function money(w) { return w == null ? "" : "$" + Math.round(w).toLocaleString("en-US"); }
  function loadMil(cb) {
    if (window.SR_MIL) return cb();
    var W = loadMil.wait || (loadMil.wait = []); W.push(cb); if (W.length > 1) return;   /* one request, many waiters */
    var s = document.createElement("script"); s.src = ROOT + "data/military.js";
    function done(e) { var L = W.splice(0); loadMil.wait = null; L.forEach(function (f) { f(e); }); }
    s.onload = function () { done(window.SR_MIL ? null : new Error("empty")); }; s.onerror = function () { done(new Error("load")); }; document.head.appendChild(s);
  }
  function subq() {
    var raw = SINGLE ? location.hash : location.search, m = /[?&\/]p=?(military|federal)|#lookups\/(military|federal)/.exec(raw), q = /[?&]q=([^&]*)/.exec(raw);
    return { p: m ? (m[1] || m[2]) : "", q: q ? decodeURIComponent(q[1].replace(/\+/g, " ")) : "" };
  }
  function civRow(c) {
    var j = BY[c]; if (!j) return "";
    return '<li><a href="' + jobLink(c) + '">' + esc(j.t) + "</a>" + (j.w ? ' <span class="lk11-pay">' + money(j.w) + "/yr median</span>" : "") + "</li>";
  }
  function milSearch(q, svc) {
    var M = window.SR_MIL, qn = norm(q), code = String(q || "").trim().toUpperCase().replace(/^(MOS|AFSC|NEC|RATING|MOC)\s*/, "");
    if (!qn) return [];
    var exact = [], part = [];
    M.items.forEach(function (it) {
      if (svc && it[0] !== svc) return;
      if (it[2].toUpperCase() === code) exact.push(it);
      else if (qn.length >= 3 && (norm(it[3]).indexOf(qn) >= 0 || it[2].toUpperCase().indexOf(code) === 0)) part.push(it);
    });
    return exact.concat(part).slice(0, 40);
  }
  function milRender(host, q, svc) {
    var res = host.querySelector("[data-mil-res]");
    if (!window.SR_MIL) { res.innerHTML = '<p class="cite">Loading the crosswalk…</p>'; loadMil(function (e) { if (e) res.innerHTML = '<p class="notice">Couldn’t load the crosswalk file.</p>'; else milRender(host, q, svc); }); return; }
    if (!q.trim()) { res.innerHTML = '<p class="cite">' + window.SR_MIL.items.length.toLocaleString("en-US") + " military codes from the Army, Navy, Air Force, Marine Corps, Coast Guard and Space Force.</p>"; return; }
    var L = milSearch(q, svc);
    if (!L.length) { res.innerHTML = '<div class="notice"><p><strong>No military code or title matches “' + esc(q) + '”.</strong> Try the code without spaces (for example 11B, 68W, 0311, 3D0X2) or a word from the title.</p></div>' + (window.SR_SUGGEST_BOX ? SR_SUGGEST_BOX(q, "military-lookup", "compact") : ""); return; }
    var M = window.SR_MIL;
    res.innerHTML = '<p class="lk11-count">' + L.length + (L.length === 40 ? "+" : "") + " match" + (L.length === 1 ? "" : "es") + "</p><ol class=\"lk11-list\">" + L.map(function (it) {
      var civ = it[4].filter(function (c) { return c.slice(0, 2) !== "55" && BY[c]; }), mil = it[4].filter(function (c) { return c.slice(0, 2) === "55" && BY[c]; });
      return '<li class="lk11-item"><div class="lk11-top"><span class="lk11-code">' + esc(it[2]) + '</span><span class="lk11-svc">' + esc(M.svc[it[0]]) + " · " + esc(M.rank[it[1]]) + "</span></div><h3>" + esc(it[3]) + "</h3>" +
        (civ.length ? '<p class="lk11-lab">Civilian jobs that match</p><ul class="lk11-civ">' + civ.map(civRow).join("") + "</ul>" : '<p class="lk11-none">The crosswalk lists no direct civilian match for this code.' + (mil.length ? ' It maps to the military occupation <a href="' + jobLink(mil[0]) + '">' + esc(BY[mil[0]].t) + "</a>, which shows related civilian jobs." : "") + "</p>") + "</li>";
    }).join("") + "</ol>";
  }
  function opmRender(host, q) {
    var O = window.SR_OPM || { s: [] }, res = host.querySelector("[data-opm-res]"), qn = norm(q).replace(/^(gs|wg|series)\s*/, "");
    var L = O.s.filter(function (s) { return !qn || s[0].indexOf(qn.replace(/\D/g, "") || "~") === 0 || norm(s[1]).indexOf(qn) >= 0 || (BY[s[2]] && norm(BY[s[2]].t).indexOf(qn) >= 0); });
    res.innerHTML = L.length ? '<p class="lk11-count">' + L.length + " of " + O.s.length + ' federal series</p><ul class="lk11-opm">' + L.map(function (s) {
      var j = BY[s[2]];
      return '<li><span class="lk11-code">' + s[0] + '</span><div><strong>' + esc(s[1]) + "</strong>" + (j ? '<small>Closest civilian job: <a href="' + jobLink(s[2]) + '">' + esc(j.t) + "</a>" + (j.w ? " · " + money(j.w) + "/yr median (BLS, all employers)" : "") + "</small>" : "") +
        '<small><a href="https://www.usajobs.gov/search/results/?k=' + s[0] + '" target="_blank" rel="noopener noreferrer">Search USAJOBS for ' + s[0] + "</a></small></div></li>";
    }).join("") + "</ul>" : '<div class="notice"><p><strong>No series matches “' + esc(q) + '”.</strong> We list 114 common GS and WG series.</p></div>' + (window.SR_SUGGEST_BOX ? SR_SUGGEST_BOX(q, "opm-lookup", "compact") : "");
  }
  function lookupsPage() {
    var host = document.getElementById("lookups11"); if (!host || host.__sr) return; host.__sr = 1;
    var s = subq();
    host.innerHTML =
      '<section class="lk11-sec" id="military-lookup" aria-labelledby="mil-h"><div class="lk11-head"><span class="lk11-art" aria-hidden="true">' + (window.SR_ILL ? '<img src="' + SR_ILL.img({ m: "flag", n: 1, seed: "military", bg: 0 }) + '" alt="" width="120" height="80">' : "") + '</span><div><h2 id="mil-h">Military to civilian</h2><p>Type your MOS, AFSC, rating, NEC or a word from your job title. You’ll see the civilian jobs the official O*NET military crosswalk matches to it.</p></div></div>' +
      '<form class="find11 lk11-form" role="search" onsubmit="return false"><label class="find11-lab" for="mil-q">Military code or title</label><div class="find11-row"><input id="mil-q" type="search" autocomplete="off" placeholder="e.g. 11B, 68W, 0311, 3D0X2, corpsman" value="' + esc(s.p !== "federal" ? s.q : "") + '">' +
      '<select id="mil-svc" aria-label="Service"><option value="">All services</option><option value="A">Army</option><option value="N">Navy</option><option value="F">Air Force</option><option value="M">Marine Corps</option><option value="C">Coast Guard</option><option value="S">Space Force</option></select></div></form>' +
      '<div data-mil-res aria-live="polite"></div><p class="cite">Matches are the crosswalk’s, not a hiring decision. For credentials tied to your training, see <a href="https://www.cool.osd.mil/" target="_blank" rel="noopener noreferrer">DoD COOL (Credentialing Opportunities On-Line)</a> and <a href="https://www.mynextmove.org/vets/" target="_blank" rel="noopener noreferrer">My Next Move for Veterans</a>. <a href="' + (H.href ? H.href("sources") : ROOT + "sources.html") + '#job-roadmaps">Sources &amp; data notes</a></p></section>' +
      '<section class="lk11-sec" id="opm-series" aria-labelledby="opm-h"><div class="lk11-head"><span class="lk11-art" aria-hidden="true">' + (window.SR_ILL ? '<img src="' + SR_ILL.img({ m: "stamp", n: 2, seed: "federal", bg: 1 }) + '" alt="" width="120" height="80">' : "") + '</span><div><h2 id="opm-h">Federal job series</h2><p>Federal jobs are grouped by a 4-digit OPM series (for example 2210 for IT, 0083 for police). Find a series, see the closest civilian job, and search USAJOBS for it.</p></div></div>' +
      '<form class="find11 lk11-form" role="search" onsubmit="return false"><label class="find11-lab" for="opm-q">Series number or title</label><div class="find11-row"><input id="opm-q" type="search" autocomplete="off" placeholder="e.g. 2210, GS-0083, contract specialist" value="' + esc(s.p === "federal" ? s.q : "") + '"></div></form>' +
      '<div data-opm-res aria-live="polite"></div><p class="cite">Series titles: <a href="' + esc((window.SR_OPM || {}).src || "https://www.opm.gov") + '" target="_blank" rel="noopener noreferrer">OPM Handbook of Occupational Groups and Families</a>. The civilian job match is our editorial mapping to the closest O*NET occupation. Pay shown is the BLS median for all employers, not the federal GS pay table; see <a href="https://www.opm.gov/policy-data-oversight/pay-leave/salaries-wages/" target="_blank" rel="noopener noreferrer">OPM pay tables</a>.</p></section>';
    var mq = host.querySelector("#mil-q"), ms = host.querySelector("#mil-svc"), oq = host.querySelector("#opm-q");
    var t; function mupd() { clearTimeout(t); t = setTimeout(function () { milRender(host, mq.value, ms.value); }, 120); }
    mq.addEventListener("input", mupd); ms.addEventListener("change", mupd); oq.addEventListener("input", function () { opmRender(host, oq.value); });
    milRender(host, mq.value, ""); opmRender(host, oq.value);
    if (s.p) setTimeout(function () { var el = document.getElementById(s.p === "federal" ? "opm-series" : "military-lookup"); if (el) el.scrollIntoView(); }, 60);
  }
  function boot() { allJobsHook(); lookupsPage(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.addEventListener("sr:route", function () { boot(); var h = document.getElementById("lookups11"); if (h && SINGLE && /^#lookups/.test(location.hash)) { h.__sr = 0; lookupsPage(); } });
})();
