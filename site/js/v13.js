/* SkillReceipt v13: roadmap section nav (order: Your steps → Certifications & license → Courses & exam prep →
   Live openings → No experience → Go independent), active-section highlight, empty-section hiding, hash scroll. */
(function () {
  var H = window.SR9; if (!H) return;
  function hdrH() { var h = document.querySelector(".hdr9, #site-header, header"); return h ? Math.round(h.getBoundingClientRect().height) : 64; }
  function setVars() { var r = document.documentElement; r.style.setProperty("--hdr13", hdrH() + "px"); var sp = parseFloat(getComputedStyle(r).scrollPaddingTop) || 0; r.style.setProperty("--sp13", sp + "px"); }
  function navInit() {
    var host = document.querySelector("#job-app .jnav13") ? document.getElementById("job-app") : (document.querySelector("#combo-app .jnav13") ? document.getElementById("combo-app") : null);
    var nav = host ? host.querySelector(".jnav13") : null; if (!nav) return;
    setVars();
    var ids = (window.SR13_SECTIONS || []).map(function (x) { return x[0]; });
    /* hide chips for sections that rendered empty (e.g. no Go independent guide for this job) */
    ids.forEach(function (id) {
      var el = document.getElementById(id), li = nav.querySelector('[data-nav13="' + id + '"]'); if (!li) return;
      var sec = el && (el.closest(".rs13") || el), empty = !sec || !sec.textContent.trim();
      li.hidden = empty; if (sec && sec.classList.contains("rs13")) sec.classList.toggle("rs13-empty", empty);
    });
    var n = 0; nav.querySelectorAll("li:not([hidden]) .jnav13-n").forEach(function (s) { s.textContent = ++n; });
    if (!nav.__sc13) { nav.__sc13 = 1; var tk = 0; window.addEventListener("scroll", function () { if (tk) return; tk = requestAnimationFrame(function () { tk = 0; active(nav); }); }, { passive: true }); }
    active(nav);
  }
  /* active = the last visible section whose top has reached the bottom of the sticky nav */
  function active(nav) {
    if (!document.body.contains(nav)) return;
    var line = nav.getBoundingClientRect().bottom + 48, best = null;
    document.querySelectorAll("#job-app .rs13[data-sec13], #combo-app .rs13[data-sec13]").forEach(function (s) { if (s.offsetHeight && !s.classList.contains("rs13-empty") && s.getBoundingClientRect().top <= line) best = s.getAttribute("data-sec13"); });
    if (!best) best = "steps";
    nav.querySelectorAll("li").forEach(function (li) { var on = li.getAttribute("data-nav13") === best, a = li.querySelector("a"); if (on === li.classList.contains("is-on")) return; li.classList.toggle("is-on", on); if (on) { a.setAttribute("aria-current", "location"); var ol = nav.querySelector("ol"); if (ol.scrollWidth > ol.clientWidth) ol.scrollTo({ left: li.offsetLeft - 16, behavior: "smooth" }); } else a.removeAttribute("aria-current"); });
  }
  function hashScroll() {
    if (window.SR_SINGLE) return;
    var h = (location.hash || "").slice(1); if (!h) return;
    var t = document.getElementById(decodeURIComponent(h).replace(/[^\w\-:.]/g, "")); if (!t) return;
    /* v88: a deep link into a dropdown opens it first, then scrolls */
    var inDD = !!(t.closest && t.closest("details.dd88"));
    if (!inDD && !/^(steps|certs|courses|open12|first9|indie9-job)$/.test(h)) return;
    DD.reveal(t); t.scrollIntoView({ block: "start" });
  }
  /* ======================================================================== v88: roadmap dropdowns (details.dd88)
     Native <details>/<summary>: keyboard, screen readers and the 44px tap target come from the markup. This adds:
     deep links / in-page anchors / nav chips open the dropdown they point into; what you opened stays open when the
     roadmap re-renders; every dropdown opens for printing. Nothing is requested from the network until one is opened. */
  var OPEN = {};
  function ancestors(el) { var out = [], d = el && el.closest ? el.closest("details.dd88") : null; while (d) { out.push(d); d = d.parentElement ? d.parentElement.closest("details.dd88") : null; } return out; }
  var DD = {
    reveal: function (el) { var n = 0; ancestors(el).forEach(function (d) { if (!d.open) { d.open = true; n++; } }); return n; },
    all: function () { return [].slice.call(document.querySelectorAll("details.dd88")); },
    openAll: function () { DD.all().forEach(function (d) { d.open = true; }); },
    closeAll: function () { DD.all().forEach(function (d) { d.open = false; }); }
  };
  function ddId(d) { return d.getAttribute("data-dd88") || d.id || ""; }
  function ddInit() {
    var h = (location.hash || "").slice(1), tgt = null;
    if (h) { try { tgt = document.getElementById(decodeURIComponent(h)); } catch (e) { tgt = null; } }
    document.querySelectorAll("details.dd88:not([data-i88])").forEach(function (d) {
      d.setAttribute("data-i88", "1");
      if (OPEN[ddId(d)]) d.open = true;
      if (tgt && (d === tgt || d.contains(tgt))) d.open = true;
    });
  }
  document.addEventListener("toggle", function (e) { var d = e.target; if (d && d.matches && d.matches("details.dd88") && !printing) OPEN[ddId(d)] = d.open; }, true);
  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[href*='#']") : null; if (!a) return;
    var u; try { u = new URL(a.getAttribute("href"), location.href); } catch (x) { return; }
    if (!u.hash || u.pathname !== location.pathname) return;
    var t = null; try { t = document.getElementById(decodeURIComponent(u.hash.slice(1))); } catch (x2) {}
    if (t) DD.reveal(t);
  }, true);
  window.addEventListener("hashchange", function () { var h = (location.hash || "").slice(1), t = null; try { t = h && document.getElementById(decodeURIComponent(h)); } catch (e) {} if (t && DD.reveal(t)) t.scrollIntoView({ block: "start" }); });
  var printing = false, wasOpen = [];
  function beforePrint() { if (printing) return; printing = true; wasOpen = DD.all().filter(function (d) { return d.open; }); DD.openAll(); }
  function afterPrint() { if (!printing) return; DD.all().forEach(function (d) { d.open = wasOpen.indexOf(d) >= 0; }); printing = false; }
  window.addEventListener("beforeprint", beforePrint); window.addEventListener("afterprint", afterPrint);
  if (window.matchMedia) { try { window.matchMedia("print").addListener(function (m) { if (m.matches) beforePrint(); else afterPrint(); }); } catch (e) {} }
  window.SR_DD88 = DD;
  if ("MutationObserver" in window) {
    var ddT = 0;
    new MutationObserver(function (ms) { if (ddT) return; for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { ddT = setTimeout(function () { ddT = 0; ddInit(); }, 0); return; } }).observe(document.documentElement, { childList: true, subtree: true });
  }
  ddInit();
  window.addEventListener("sr:job", function () { setTimeout(function () { navInit(); hashScroll(); }, 60); });
  window.addEventListener("sr:auth", function () { setTimeout(navInit, 60); });
  window.addEventListener("resize", setVars);
  if (window.SR_CURJOB) setTimeout(function () { navInit(); hashScroll(); }, 80);
  window.SR13 = { navInit: navInit };
})();
