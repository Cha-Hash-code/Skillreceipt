/* SkillReceipt v11 step-by-step builder wizard: one topic per screen, a progress bar, Back / Next, autosave and a
   final review + preview screen. It wraps the existing builder UI (nothing is removed): each step shows only the
   parts of the page listed for it. Works for the resume builder and the LinkedIn profile kit. */
(function () {
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  window.SRWizard = function (cfg) {
    var steps = cfg.steps, KEY = cfg.key, cur = 0;
    try { cur = Math.max(0, Math.min(steps.length - 1, +(localStorage.getItem(KEY) || 0))); } catch (e) {}
    if (window.SR && SR.param && SR.param("wz")) cur = Math.max(0, Math.min(steps.length - 1, +SR.param("wz")));
    document.body.classList.add("wz-on", "wz-" + cfg.name);
    var bar = document.createElement("nav"); bar.className = "wz"; bar.setAttribute("aria-label", cfg.label);
    bar.innerHTML = '<div class="wz-in"><div class="wz-top"><span class="wz-count"></span><h2 class="wz-title" tabindex="-1"></h2><span class="wz-saved" aria-live="polite"></span></div>' +
      '<div class="wz-bar" role="progressbar" aria-valuemin="1" aria-valuemax="' + steps.length + '"><i></i></div>' +
      '<ol class="wz-dots">' + steps.map(function (s, i) { return '<li><button type="button" data-wz="' + i + '" title="' + s.title + '"><span>' + (i + 1) + '</span><em>' + s.short + "</em></button></li>"; }).join("") + "</ol>" +
      '<p class="wz-sub"></p></div>';
    var anchor = $(cfg.before); anchor.parentNode.insertBefore(bar, anchor);
    var nav = document.createElement("div"); nav.className = "wz-nav";
    nav.innerHTML = '<div class="wz-nav-in"><button type="button" class="btn ghost wz-back" data-wz-back>← Back</button><span class="wz-pos"></span><button type="button" class="btn wz-next" data-wz-next>Next →</button></div>';
    document.body.appendChild(nav);
    if (cfg.start) { var st = document.createElement("section"); st.className = "wz-start"; st.innerHTML = cfg.start.html; anchor.parentNode.insertBefore(st, anchor); if (cfg.start.bind) cfg.start.bind(st, go); }
    var applying = false;
    function apply() {
      applying = true;
      var s = steps[cur], show = (s.show || []).join(",");
      cfg.managed.forEach(function (sel) { $$(sel).forEach(function (el) { el.classList.add("wz-hide"); }); });
      if (show) $$(show).forEach(function (el) { el.classList.remove("wz-hide"); if (el.tagName === "DETAILS") el.open = true; });
      document.body.classList.toggle("wz-review", !!s.review);
      document.body.setAttribute("data-wz-step", s.id);
      applying = false;
    }
    function go(i, focus) {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      try { localStorage.setItem(KEY, String(cur)); } catch (e) {}
      var s = steps[cur];
      if (s.enter) s.enter();
      apply();
      $(".wz-count", bar).textContent = "Step " + (cur + 1) + " of " + steps.length;
      $(".wz-title", bar).textContent = s.title;
      $(".wz-sub", bar).innerHTML = s.sub || "";
      var b = $(".wz-bar", bar); b.setAttribute("aria-valuenow", cur + 1); b.setAttribute("aria-valuetext", "Step " + (cur + 1) + " of " + steps.length + ": " + s.title);
      $(".wz-bar i", bar).style.width = Math.round((cur + 1) / steps.length * 100) + "%";
      $$("[data-wz]", bar).forEach(function (x, k) { x.classList.toggle("done", k < cur); if (k === cur) x.setAttribute("aria-current", "step"); else x.removeAttribute("aria-current"); });
      var dot = $('[data-wz="' + cur + '"]', bar); if (dot && dot.parentNode.parentNode.scrollWidth > dot.parentNode.parentNode.clientWidth) { var ol = dot.parentNode.parentNode; ol.scrollLeft = dot.parentNode.offsetLeft - ol.clientWidth / 2 + dot.parentNode.offsetWidth / 2; }
      $("[data-wz-back]", nav).disabled = cur === 0;
      $(".wz-pos", nav).textContent = (cur + 1) + " / " + steps.length;
      var nx = $("[data-wz-next]", nav);
      nx.textContent = cur === steps.length - 1 ? (cfg.finishLabel || "Finish") : cur === steps.length - 2 ? "Review →" : "Next →";
      if (focus !== false) { bar.scrollIntoView({ block: "start" }); var t = $(".wz-title", bar); try { t.focus({ preventScroll: true }); } catch (e) {} }
      if (cfg.onStep) cfg.onStep(s, cur);
    }
    bar.addEventListener("click", function (e) { var d = e.target.closest("[data-wz]"); if (d) go(+d.getAttribute("data-wz")); });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("[data-wz-back]")) go(cur - 1);
      if (e.target.closest("[data-wz-next]")) { if (cur === steps.length - 1) { if (cfg.finish) cfg.finish(); } else go(cur + 1); }
    });
    /* the builders re-render parts of the page; keep the current step's view */
    var mo = new MutationObserver(function () { if (!applying) apply(); });
    (cfg.watch || []).forEach(function (sel) { var el = $(sel); if (el) mo.observe(el, { childList: true }); });
    window.addEventListener("storage", function () {});
    var api = { go: go, cur: function () { return cur; }, saved: function (t) { var s = $(".wz-saved", bar); s.textContent = t || "Saved ✓"; s.classList.add("on"); clearTimeout(s._t); s._t = setTimeout(function () { s.classList.remove("on"); }, 1600); } };
    go(cur, false);
    return api;
  };
  /* Fit the 8.5in resume page to narrow screens (phones): scale it down instead of letting it overflow. */
  window.SRFitPaper = function () {
    var stage = $(".stage"), wrap = $("#paperWrap"); if (!stage || !wrap) return;
    function fit() {
      wrap.style.transform = ""; stage.style.height = ""; wrap.style.width = "";
      var avail = stage.clientWidth, w = wrap.scrollWidth || 816;
      if (avail && w > avail + 1) { var k = avail / w; wrap.style.transformOrigin = "top left"; wrap.style.transform = "scale(" + k.toFixed(4) + ")"; wrap.style.width = w + "px"; stage.style.height = Math.ceil(wrap.scrollHeight * k) + "px"; stage.classList.add("fit"); }
      else stage.classList.remove("fit");
    }
    var t; function soon() { clearTimeout(t); t = setTimeout(fit, 60); }
    window.addEventListener("resize", soon);
    var p = $("#paper"); if (p) new MutationObserver(soon).observe(p, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
    fit(); return fit;
  };
})();
