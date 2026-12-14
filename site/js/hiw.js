/* v63: How it works. Homepage: compact strip + accessible video modal.
   /how-it-works: tabbed walkthrough (desktop >= 900px) plus an inline player.
   The modal uses the site's native <dialog> (showModal focus trap, Esc, backdrop, focus return).
   After the user clicks to open the popup, we start playback with sound on. If the browser
   blocks unmuted autoplay, we fall back to muted playback and show an Unmute button.
   Controls stay available. Reduced-motion users get no autoplay (they can press play).
   preload="none" so the file is not fetched on page load. Without JS the homepage poster
   still links to /how-it-works and the walkthrough steps stay stacked. */
(function () {
  var TOKEN = "20261209v89";
  function initVideo() {
    var d = document.getElementById("m-hiw-video");
    if (!d) return;
    var v = d.querySelector("video");
    var un = d.querySelector(".hiw-unmute");
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function posterFor(el) {
      var mobile = window.matchMedia && window.matchMedia("(max-width: 640px)").matches;
      el.setAttribute("poster", mobile
        ? "/assets/hiw/how-it-works-poster-1x1.webp?v=" + TOKEN
        : "/assets/hiw/how-it-works-poster.webp?v=" + TOKEN);
    }
    document.querySelectorAll("video.hiw-player").forEach(posterFor);
    function hideUnmute() { if (un) un.hidden = true; }
    function showUnmute() { if (un) un.hidden = false; }
    function play() {
      if (!v) return;
      hideUnmute();
      if (reduce) return;
      v.muted = false;
      v.removeAttribute("muted");
      var p = v.play();
      if (p && p.catch) p.catch(function () {
        v.muted = true;
        v.setAttribute("muted", "");
        showUnmute();
        var p2 = v.play();
        if (p2 && p2.catch) p2.catch(function () {});
      });
    }
    function stop() {
      if (!v) return;
      v.pause();
      try { v.currentTime = 0; } catch (e) {}
      v.muted = false;
      v.removeAttribute("muted");
      hideUnmute();
    }
    d.addEventListener("close", stop);
    if (un) {
      un.addEventListener("click", function () {
        v.muted = false;
        v.removeAttribute("muted");
        hideUnmute();
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      });
    }
    if (v) v.addEventListener("volumechange", function () { if (!v.muted) hideUnmute(); });
    document.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-modal='m-hiw-video']") : null;
      if (!t) return;
      /* Stay in the same user-gesture turn so unmuted play is allowed.
         ui.js opens the dialog on this click (same bubble phase). */
      play();
    });
  }

  function initTabs() {
    var grid = document.querySelector("[data-hiw]");
    if (!grid) return;
    var steps = [].slice.call(grid.querySelectorAll(".hiw-step"));
    var mq = window.matchMedia ? window.matchMedia("(min-width: 900px)") : { matches: false };
    var active = 0, tabsOn = false, tabs = [], tabsBox = null, panelsBox = null;
    function copy(i) { return steps[i].__copy || steps[i].querySelector(".hiw-copy"); }
    function shot(i) { return steps[i].__shot || steps[i].querySelector(".hiw-shot"); }

    function select(i, focus) {
      active = i;
      steps.forEach(function (s, k) {
        var on = k === i;
        copy(k).classList.toggle("is-active", on);
        tabs[k].setAttribute("aria-selected", on ? "true" : "false"); tabs[k].tabIndex = on ? 0 : -1;
        shot(k).hidden = !on;
      });
      if (focus) tabs[i].focus();
    }
    function enable() {
      if (tabsOn) return; tabsOn = true;
      tabsBox = document.createElement("div"); tabsBox.className = "hiw-tabs"; tabsBox.setAttribute("role", "tablist");
      tabsBox.setAttribute("aria-label", "How it works: steps 1 to 4"); tabsBox.setAttribute("aria-orientation", "vertical");
      panelsBox = document.createElement("div"); panelsBox.className = "hiw-panels";
      steps.forEach(function (s, k) {
        var c = copy(k), p = shot(k); s.__copy = c; s.__shot = p;
        var h = c.querySelector("h3"), para = c.querySelector("p"), id = "hiw-tab-" + (k + 1), pid = "hiw-panel-" + (k + 1);
        var b = document.createElement("button");
        b.type = "button"; b.className = "hiw-tab"; b.id = id; b.setAttribute("role", "tab");
        b.setAttribute("aria-controls", pid); b.setAttribute("aria-selected", "false");
        if (para) { para.id = para.id || "hiw-d-" + (k + 1); b.setAttribute("aria-describedby", para.id); }
        while (h.firstChild) b.appendChild(h.firstChild);
        h.appendChild(b); h.setAttribute("role", "presentation"); tabs[k] = b;
        p.id = pid; p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", id); p.tabIndex = 0;
        tabsBox.appendChild(c); panelsBox.appendChild(p);
        b.addEventListener("click", function () { select(k, false); });
        b.addEventListener("keydown", function (e) {
          var n = null;
          if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (k + 1) % steps.length;
          else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = (k + steps.length - 1) % steps.length;
          else if (e.key === "Home") n = 0; else if (e.key === "End") n = steps.length - 1;
          if (n !== null) { e.preventDefault(); select(n, true); }
        });
      });
      grid.appendChild(tabsBox); grid.appendChild(panelsBox); grid.classList.add("is-tabs");
      select(active, false);
    }
    function disable() {
      if (!tabsOn) return; tabsOn = false;
      steps.forEach(function (s, k) {
        var c = s.__copy, p = s.__shot, h = c.querySelector("h3"), b = tabs[k];
        while (b.firstChild) h.appendChild(b.firstChild);
        h.removeChild(b); h.removeAttribute("role");
        p.hidden = false; ["id", "role", "aria-labelledby", "tabindex"].forEach(function (a) { p.removeAttribute(a); });
        c.classList.remove("is-active");
        s.appendChild(c); s.appendChild(p);
      });
      grid.removeChild(tabsBox); grid.removeChild(panelsBox); grid.classList.remove("is-tabs"); tabs = [];
    }
    function sync() { if (mq.matches) enable(); else disable(); }
    var m = /^#step-([1-4])$/.exec(location.hash || ""); if (m) active = +m[1] - 1;
    sync();
    if (mq.addEventListener) mq.addEventListener("change", sync); else if (mq.addListener) mq.addListener(sync);
    window.addEventListener("hashchange", function () { var h = /^#step-([1-4])$/.exec(location.hash || ""); if (h) { active = +h[1] - 1; if (tabsOn) select(active, false); } });
  }

  initVideo();
  initTabs();
})();
