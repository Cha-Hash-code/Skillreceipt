/* SkillReceipt v29: "Search roadmaps" next to the breadcrumb on every roadmap (job, /roadmaps/<slug>, combo).
   A labeled magnifying-glass button opens a search bar that uses the site's own job search (window.SR_SEARCH from js/ui.js,
   same index as the home search). Results link to roadmap pages. No login, no network calls. The breadcrumb <nav> itself is untouched. */
(function () {
  if (window.SR_RS29) return;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
  if (!document.getElementById("rs29-css")) {
    var css = document.createElement("style"); css.id = "rs29-css";
    css.textContent = [
      ".rs29-row{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:nowrap;margin-bottom:1.25rem}",
      ".rs29-row.rs29-open{flex-wrap:wrap}",
      ".rs29-row>.crumbs{margin-bottom:0;flex:1 1 0;min-width:0;align-items:center;row-gap:0}",
      ".job-hero .wrap>.rs29-row,.rs29-row{position:relative;z-index:30 !important}",
      "@media(max-width:480px){.rs29-btn{font-size:.84rem;padding:.3rem .75rem .3rem .6rem;gap:.35rem}.rs29-btn svg{width:18px;height:18px}}",
      ".rs29{position:relative;flex:0 0 auto;font-family:'Noto Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
      ".rs29-btn{display:inline-flex;align-items:center;gap:.45rem;min-height:44px;padding:.35rem .95rem .35rem .75rem;border:2px solid #004FCB;border-radius:999px;background:#fff;color:#004FCB;font:inherit;font-size:.92rem;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(0,79,203,.14)}",
      ".rs29-btn svg{width:20px;height:20px}.rs29-btn:hover{background:#ECF2FF}.rs29-btn:focus-visible,.rs29-x:focus-visible{outline:3px solid #5592FD;outline-offset:2px}",
      ".rs29-panel{flex:1 0 100%;order:3;margin-top:.15rem;position:relative}",
      ".rs29-panel[hidden]{display:none}",
      ".rs29-bar{display:flex;align-items:center;gap:.4rem;padding:.3rem .35rem .3rem .8rem;border:2px solid #004FCB;border-radius:16px;background:#fff;box-shadow:0 8px 22px rgba(0,41,112,.14)}",
      ".rs29-bar svg{flex:none;width:22px;height:22px;color:#004FCB}",
      ".rs29-bar input{flex:1;min-width:0;min-height:46px;border:0;background:transparent;font:inherit;font-size:1.05rem;color:#2D2D2D;outline:none}",
      ".rs29-x{flex:none;width:44px;height:44px;border:0;border-radius:12px;background:#EEF0F1;color:#002970;font-size:1.4rem;line-height:1;cursor:pointer}",
      ".rs29-hint{margin:.35rem .2rem 0;color:#595959;font-size:.8rem}",
      ".rs29-list{list-style:none;margin:.35rem 0 0;padding:.3rem;position:absolute;left:0;right:0;z-index:60;max-height:min(60vh,420px);overflow:auto;background:#fff;border:1px solid #D4D2D0;border-radius:14px;box-shadow:0 14px 34px rgba(0,0,0,.16)}",
      ".rs29-list[hidden]{display:none}",
      ".rs29-list li a{display:flex;justify-content:space-between;gap:.6rem;align-items:center;min-height:48px;padding:.45rem .7rem;border-radius:10px;color:#2D2D2D;text-decoration:none}",
      ".rs29-list li a strong{display:block;color:#002970;font-size:.98rem}.rs29-list li a small{display:block;color:#595959;font-size:.8rem}",
      ".rs29-list li a span.rs29-go{color:#004FCB;font-weight:800}",
      ".rs29-list li[aria-selected=true] a,.rs29-list li a:hover{background:#ECF2FF}",
      ".rs29-none{padding:.6rem .7rem;color:#595959}",
      ".rs29-row.rs29-open .crumbs{flex-basis:auto}",
      ".job-hero .wrap,.cb15-hero .wrap{overflow:visible}"
    ].join("\n");
    document.head.appendChild(css);
  }
  var n = 0;
  function hrefFor(r) {
    var D = window.SR_JOBS, j = D.jobs[r.i], c = j.c, JD = window.SR_DIRECTORY || window.SR_JD;
    var jobHref = JD && JD.jobHref ? JD.jobHref : function (x) { return root + "job?c=" + encodeURIComponent(x); };
    if (r.combo && window.SR_TR) return SR_TR.comboHref(r.combo);
    if (r.al && r.al.v) return jobHref(c, r.al.v);
    var t = r.al ? r.al.t : r.alt;
    return t && window.SR_TR && !window.SR_SINGLE ? SR_TR.titleHref(c, t) : jobHref(c);
  }
  function mount(nav) {
    if (nav.parentNode.classList.contains("rs29-row")) return;
    var id = "rs29-" + (++n);
    var row = document.createElement("div"); row.className = "rs29-row";
    nav.parentNode.insertBefore(row, nav); row.appendChild(nav);
    var box = document.createElement("div"); box.className = "rs29";
    box.innerHTML = '<button type="button" class="rs29-btn" aria-expanded="false" aria-controls="' + id + '-p">' + ICO + "<span>Search roadmaps</span></button>";
    row.appendChild(box);
    var p = document.createElement("div"); p.className = "rs29-panel"; p.id = id + "-p"; p.hidden = true; p.setAttribute("role", "search");
    p.innerHTML = '<form class="rs29-bar" novalidate>' + ICO + '<label class="sr-only" for="' + id + '-q">Search another job roadmap</label><input id="' + id + '-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search another job roadmap…" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-l"><button type="button" class="rs29-x" aria-label="Close roadmap search">×</button></form>' +
      '<ul class="rs29-list" id="' + id + '-l" role="listbox" aria-label="Matching roadmaps" hidden></ul><p class="rs29-hint">Free for everyone. Type any job, e.g. nurse, welder, data analyst.</p>';
    row.appendChild(p);
    var btn = box.querySelector(".rs29-btn"), inp = p.querySelector("input"), ul = p.querySelector("ul"), items = [], act = -1;
    function openP() { p.hidden = false; box.hidden = true; btn.setAttribute("aria-expanded", "true"); row.classList.add("rs29-open"); setTimeout(function () { inp.focus(); }, 0); }
    function closeP() { p.hidden = true; box.hidden = false; btn.setAttribute("aria-expanded", "false"); row.classList.remove("rs29-open"); ul.hidden = true; inp.setAttribute("aria-expanded", "false"); btn.focus(); }
    function render() {
      var q = inp.value.trim(); act = -1;
      if (!q) { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); return; }
      var D = window.SR_JOBS, res = window.SR_SEARCH ? (window.SR_SEARCH(q, 7) || []) : [];
      items = [];
      var ri = window.SR_INTENT && SR_INTENT(q);
      if (ri && window.SR_ROUTE_HREF) items.push({ href: ri.page === "lookups" && window.SR_LOOKUP_HREF ? SR_LOOKUP_HREF(ri.sub, "") : SR_ROUTE_HREF(ri), t: ri.label, s: ri.note || "A kind of work, not one job title" });
      items = items.concat(res.map(function (r) { var j = D.jobs[r.i]; return { href: hrefFor(r), t: r.combo ? r.combo.t : r.al ? r.al.t : r.alt || j.t, s: r.combo ? "Combined roadmap" : (r.al || r.alt) ? "Part of " + j.t : (D.meta.groups || {})[j.g] || "" }; }));
      var JD = window.SR_DIRECTORY || window.SR_JD, all = JD && JD.allHref ? JD.allHref(q) : root + "all-jobs?q=" + encodeURIComponent(q);
      items.push({ href: all, t: "See all results for “" + q + "”", s: "Browse every job roadmap" });
      ul.innerHTML = items.map(function (it, i) { return '<li role="option" id="' + id + "-o" + i + '" aria-selected="false"><a href="' + esc(it.href) + '" tabindex="-1"><span><strong>' + esc(it.t) + "</strong>" + (it.s ? "<small>" + esc(it.s) + "</small>" : "") + '</span><span class="rs29-go" aria-hidden="true">→</span></a></li>'; }).join("");
      ul.hidden = false; inp.setAttribute("aria-expanded", "true");
    }
    function setAct(k) { var li = ul.querySelectorAll("li"); li.forEach(function (x, i) { x.setAttribute("aria-selected", i === k ? "true" : "false"); }); act = k; if (li[k]) { inp.setAttribute("aria-activedescendant", li[k].id); li[k].scrollIntoView({ block: "nearest" }); } }
    btn.addEventListener("click", openP);
    p.querySelector(".rs29-x").addEventListener("click", closeP);
    inp.addEventListener("input", render);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); if (!ul.hidden) setAct(Math.min(items.length - 1, act + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (!ul.hidden) setAct(Math.max(0, act - 1)); }
      else if (e.key === "Escape") { e.preventDefault(); if (!ul.hidden && inp.value) { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); } else closeP(); }
    });
    p.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); if (!inp.value.trim()) return; render(); var it = items[act < 0 ? 0 : act]; if (it) location.href = it.href; });
    document.addEventListener("click", function (e) { if (!p.hidden && !row.contains(e.target) && !inp.value.trim()) closeP(); else if (!ul.hidden && !p.contains(e.target)) { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); } });
  }
  function scan() { document.querySelectorAll(".job-hero .crumbs").forEach(mount); }
  scan();
  if (window.MutationObserver) new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true });
  window.SR_RS29 = { scan: scan };
})();
