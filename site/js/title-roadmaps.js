/* SkillReceipt v15: every job title gets its own roadmap.
   - job.html?c=CODE&t=TITLE      a specialty / alternate title, built on its official O*NET occupation, with the
                                  CareerOneStop certifications (and license) that name the title listed first.
   - combo.html?c=A+B&t=TITLE     a title that needs two occupations (data/combos.js): one combined roadmap, or two.
   Data loads lazily: data/titles-extra.js (BLS SOC direct-match, RAPIDS, CareerOneStop license titles),
   data/combos.js, and data/tc/tc-XX.js (per SOC major group). Built by tools/combo/build_title_roadmaps.py. */
(function () {
  if (window.SR_TR) return;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  var SINGLE = !!window.SR_SINGLE;
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
  var loading = {}, done = {}, waiters = {};
  function load(src, cb) {
    if (done[src]) { if (cb) cb(); return; }
    (waiters[src] = waiters[src] || []).push(cb || function () {});
    if (loading[src]) return; loading[src] = 1;
    var s = document.createElement("script"); s.src = root + src; s.async = true;
    s.onload = s.onerror = function () { done[src] = 1; var w = waiters[src]; waiters[src] = []; w.forEach(function (f) { try { f(); } catch (e) { setTimeout(function () { throw e; }); } }); };
    document.head.appendChild(s);
  }
  function loadAll(list, cb) { var n = list.length; if (!n) return cb(); list.forEach(function (s) { load(s, function () { if (--n === 0) cb(); }); }); }
  /* css for title / combined roadmaps (search tags, "Matches this title" badge, combo page) */
  if (!document.querySelector('link[data-combo-css]')) {
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = root + "css/combo.css?v=20261208v87"; l.setAttribute("data-combo-css", "");
    document.head.appendChild(l);
  }
  var COMBO = null, TXBY = null;
  function index() {
    if (!COMBO && window.SR_COMBOS) { COMBO = {}; SR_COMBOS.list.forEach(function (e) { var n = norm(e.t); if (!COMBO[n]) COMBO[n] = e; }); }
    if (!TXBY && window.SR_TX && window.SR_JOBS) { TXBY = {}; SR_TX.l.forEach(function (x) { var c = SR_JOBS.jobs[x[1]].c; (TXBY[c] = TXBY[c] || {})[norm(x[0])] = x; }); }
  }
  var BASE = ["data/titles-extra.js", "data/combos.js"];
  function ready(cb) { loadAll(BASE, function () { index(); try { window.dispatchEvent(new CustomEvent("sr:titles-extra")); } catch (e) {} if (cb) cb(); }); }
  function shards(codes) { var g = {}; codes.forEach(function (c) { g["data/tc/tc-" + c.slice(0, 2) + ".js"] = 1; }); return Object.keys(g); }
  function prepare(codes, cb) { loadAll(BASE.concat(shards(codes)), function () { index(); cb(); }); }
  function isReady(codes) { return BASE.concat(shards(codes)).every(function (s) { return done[s]; }); }
  function combo(t) { index(); return COMBO ? COMBO[norm(t)] || null : null; }
  /* is TITLE a real title of occupation CODE (O*NET titles, site aliases, or the extra sources)? returns the display form */
  function titleOf(code, t) {
    var D = window.SR_JOBS, n = norm(t); if (!D || !n) return null;
    var i = -1; for (var x = 0; x < D.jobs.length; x++) if (D.jobs[x].c === code) { i = x; break; }
    if (i < 0) return null;
    if (norm(D.jobs[i].t) === n) return null;
    var T = window.SR_TITLES; if (T && T[i]) { var a = T[i].split("|"); for (var k = 0; k < a.length; k++) if (norm(a[k]) === n) return { t: a[k], src: "O*NET" }; }
    var AL = window.SR_ALIASES || []; for (var y = 0; y < AL.length; y++) if (AL[y].c === code && (norm(AL[y].t) === n || AL[y].k.split("|").some(function (kk) { return norm(kk) === n; }))) return { t: AL[y].t, src: "alias" };
    index(); var e = TXBY && TXBY[code] && TXBY[code][n];
    if (e) return { t: e[0], src: (e[2] & 4 ? "CareerOneStop license title" : e[2] & 2 ? "DOL RAPIDS apprenticeship occupation" : "BLS SOC direct-match title") };
    return null;
  }
  /* title-specific certifications + license for (code, title) from data/tc */
  function extras(code, t) {
    var P = window.SR_TC && SR_TC[code.slice(0, 2)], CE = window.SR_CERTS, key = code + "|" + norm(t), out = { certs: [], lic: null };
    if (!P) return out;
    (P.m[key] || []).forEach(function (p) { var c = (CE && CE.cert[p[0]]) || P.cert[p[0]]; if (c) out.certs.push({ c: c, lvl: p[1] }); });
    var L = P.lic[key]; if (L) out.lic = { n: L[0], ns: L[1], fed: !!L[2], st: L[3] ? L[3].match(/../g) : [] };
    return out;
  }
  function spec(code, t) { var o = titleOf(code, t); if (!o) return null; var x = extras(code, o.t); o.certs = x.certs; o.lic = x.lic; o.code = code; return o; }
  function titleHref(code, t) { return SINGLE ? "#job/" + code : root + "job?c=" + encodeURIComponent(code) + "&t=" + encodeURIComponent(t); }
  function comboHref(e) { return root + "combo?c=" + e.c.join("+") + "&t=" + encodeURIComponent(e.t); }
  window.SR_TR = { norm: norm, ready: ready, prepare: prepare, isReady: isReady, combo: combo, titleOf: titleOf, extras: extras, spec: spec, titleHref: titleHref, comboHref: comboHref, load: load };
  if (!SINGLE) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { ready(); }); else ready(); }
})();
