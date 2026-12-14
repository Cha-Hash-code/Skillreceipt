(function () {
  /* v51: hardened. Re-applies the target H1, the Quick answer box and the steps heading after the client renderer
     rebuilds #job-app. It does not depend on one element, one moment or one mutation type:
     - looks #job-app up fresh every time (survives the element being replaced)
     - observes the whole document (childList + subtree + characterData)
     - also re-checks on lifecycle events and on a timer, so a late or silent re-render is still corrected */
  var el = document.getElementById("seo50-cfg");
  if (!el) return;
  var cfg; try { cfg = JSON.parse(el.textContent); } catch (e) { return; }
  var busy = false, runs = 0;
  function fix() {
    if (busy) return; busy = true; runs++;
    try {
      var app = document.getElementById("job-app");
      if (!app) return;
      var h1 = app.querySelector("h1");
      if (h1) {
        if (cfg.h1 && h1.textContent !== cfg.h1) h1.textContent = cfg.h1;
        if (cfg.box && !app.querySelector("[data-sr-answer]")) h1.insertAdjacentHTML("afterend", cfg.box);
      }
      if (cfg.steps) { var s = app.querySelector("h2#steps"); if (s && s.textContent !== cfg.steps) s.textContent = cfg.steps; }
    } catch (e) {
    } finally { busy = false; }
  }
  window.__seo50 = { fix: fix, runs: function () { return runs; } };
  fix();
  try { new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  ["DOMContentLoaded", "load", "pageshow", "hashchange", "sr:auth", "sr:route", "visibilitychange"].forEach(function (n) {
    (n === "DOMContentLoaded" || n === "load" || n === "pageshow" ? window : document).addEventListener(n, fix);
    if (n === "sr:auth" || n === "sr:route" || n === "hashchange") window.addEventListener(n, fix);
  });
  var t = 0, iv = setInterval(function () { fix(); if (++t > 80) { clearInterval(iv); setInterval(fix, 2000); } }, 250);
})();
