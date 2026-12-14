(function () {
  /* v51: keeps the "All remote federal openings" heading as the first thing in #rj-all, whatever repaints the box. */
  var T = "All remote federal openings", busy = false;
  function has(b) { var h = b.getElementsByTagName("h2"); for (var i = 0; i < h.length; i++) if (h[i].textContent.trim() === T) return true; return false; }
  function fix() {
    if (busy) return; busy = true;
    try {
      var b = document.getElementById("rj-all");
      if (b && !has(b)) { var h = document.createElement("h2"); h.textContent = T; b.insertBefore(h, b.firstChild); }
    } catch (e) {
    } finally { busy = false; }
  }
  window.__seo51remote = { fix: fix };
  fix();
  try { new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  ["DOMContentLoaded", "load", "pageshow"].forEach(function (n) { window.addEventListener(n, fix); });
  var t = 0, iv = setInterval(function () { fix(); if (++t > 80) { clearInterval(iv); setInterval(fix, 2000); } }, 250);
})();
