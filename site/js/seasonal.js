/* /seasonal: season filters + USAJOBS city counts via same-origin /api/jobs. */
(function () {
  var CFG = window.SR_CONFIG || {};
  var JOBS_API = (CFG.jobs && typeof CFG.jobs.api === "string") ? CFG.jobs.api : "/api/jobs";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmtDate(s) {
    var d = new Date(s);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function safeUrl(u) { return /^https:\/\/[^\s"<>]+$/i.test(u || "") ? u : ""; }

  var chips = document.querySelectorAll(".season-page .chip[data-filter]");
  var cards = document.querySelectorAll(".season-page .role-card");
  chips.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      chips.forEach(function (c) {
        var on = c === btn;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      cards.forEach(function (card) {
        var show = f === "all" || (card.getAttribute("data-tags") || "").split(/\s+/).indexOf(f) >= 0;
        card.style.display = show ? "" : "none";
      });
    });
  });

  var MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var strip = document.querySelector(".season-page .year-strip");
  if (strip) {
    var cur = new Date().getMonth() + 1; /* 1–12, the visitor’s local date */
    strip.setAttribute("aria-label", "Calendar year, " + MONTH_NAMES[cur - 1] + " highlighted as the current month");
    strip.querySelectorAll(".mo").forEach(function (el) {
      var m = Number(el.getAttribute("data-m"));
      var on = m === cur;
      var lab = el.querySelector(".mo-lab");
      el.classList.toggle("on", on);
      if (on) {
        el.setAttribute("aria-current", "date");
        if (lab) {
          if (!lab.getAttribute("data-season-lab")) lab.setAttribute("data-season-lab", lab.textContent);
          lab.textContent = "Now";
        }
      } else {
        el.removeAttribute("aria-current");
        if (lab && lab.getAttribute("data-season-lab")) lab.textContent = lab.getAttribute("data-season-lab");
      }
    });
  }

  var form = document.getElementById("season-city-form");
  var panel = document.getElementById("season-results");
  if (!form || !panel) return;

  function roleQuery(val) {
    var map = {
      warehouse: "warehouse",
      delivery: "truck driver",
      retail: "retail",
      tax: "tax",
      csr: "customer service",
      lifeguard: "lifeguard"
    };
    return map[val] || val;
  }

  function unavailableHtml(q, l, j) {
    var reason = (j && j.reason) ? String(j.reason) : "";
    var note;
    if (reason === "not_configured") {
      note = "The live USAJOBS feed is not connected on this preview address, so no federal counts can be shown here. This is not a count of zero. After this version is live on skillreceipt.com, the same search will use the real federal feed.";
    } else if (reason === "daily_cap" || reason === "quota") {
      note = "The daily federal search limit was reached, so no live counts can be shown right now. This is not a count of zero. Please try again later.";
    } else {
      note = "We could not reach the live USAJOBS feed just now, so no federal counts are shown. This is not a count of zero.";
    }
    return '<h3>Federal openings only (USAJOBS)</h3>' +
      '<p class="note">' + note + '</p>' +
      '<p class="count-line">No live federal results for “' + esc(q) + '”' + (l ? " near " + esc(l) : "") + '.</p>' +
      '<p class="src">Private-sector warehouse, retail, delivery and similar jobs are not in this feed. <span class="pend-pill">Coming soon</span> until a licensed broader source is connected.</p>';
  }

  function liveHtml(q, l, data) {
    var total = (data.total != null) ? data.total : data.results.length;
    var when = data.fetchedAt ? fmtDate(data.fetchedAt) : "";
    var items = (data.results || []).slice(0, 8).map(function (x) {
      var u = safeUrl(x.url);
      if (!u || !x.title) return "";
      var meta = [x.org, x.loc].filter(Boolean).map(esc).join(" · ");
      var posted = fmtDate(x.posted), closes = fmtDate(x.closes);
      var title = u
        ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(x.title) + '<span class="sr-only"> (opens the original posting on USAJOBS in a new tab)</span></a>'
        : "<strong>" + esc(x.title) + "</strong>";
      return "<li>" + title +
        (meta ? '<span class="job-meta">' + meta + "</span>" : "") +
        (x.pay ? '<span class="job-meta">' + esc(x.pay) + "</span>" : "") +
        ((posted || closes) ? '<span class="job-meta">' + (posted ? "Posted " + esc(posted) : "") + (posted && closes ? " · " : "") + (closes ? "Closes " + esc(closes) : "") + "</span>" : "") +
        "</li>";
    }).filter(Boolean).join("");

    var head = '<h3>Federal openings only (USAJOBS)</h3>' +
      '<p class="count-line">' + esc(String(total)) + " federal opening" + (total === 1 ? "" : "s") + " matching “" + esc(q) + "”" + (l ? " near " + esc(l) : "") + (when ? " · checked " + esc(when) : "") + "</p>";
    if (!items) {
      return head + '<p class="note">No federal openings matched this search right now. That is a real zero from USAJOBS, not an estimate. Most warehouse, retail, tax and similar jobs are with private employers, which this count does not include.</p>' +
        '<p class="src">Private-sector openings near a city are <span class="pend-pill">Coming soon</span> until a licensed broader feed is connected.</p>';
    }
    return head + '<ul class="job-list">' + items + "</ul>" +
      (total > 8 ? '<p class="src">Showing 8 of ' + esc(String(total)) + ". Each title opens the original posting on USAJOBS.</p>" : '<p class="src">Each title opens the original posting on USAJOBS.</p>') +
      '<p class="src">These are U.S. federal government jobs only. Private-sector openings near a city are <span class="pend-pill">Coming soon</span>.</p>';
  }

  function show(html, isExample) {
    panel.hidden = false;
    panel.classList.toggle("is-example", !!isExample);
    panel.innerHTML = html;
    panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var loc = (form.elements.namedItem("l") && form.elements.namedItem("l").value || "").trim();
    var roleVal = (form.elements.namedItem("q") && form.elements.namedItem("q").value) || "warehouse";
    var q = roleQuery(roleVal);
    panel.hidden = false;
    panel.classList.remove("is-example");
    panel.innerHTML = "<p class=\"note\">Checking USAJOBS for federal openings…</p>";

    var url = JOBS_API + "?source=usajobs&q=" + encodeURIComponent(q) + (loc ? "&l=" + encodeURIComponent(loc) : "");
    var req = window.fetch
      ? fetch(url, { headers: { Accept: "application/json" }, credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      : Promise.resolve(null);

    req.then(function (j) {
      if (j && j.ok && Array.isArray(j.results)) {
        show(liveHtml(q, loc, j), false);
      } else {
        show(unavailableHtml(q, loc, j), false);
      }
    });
  });
})();
