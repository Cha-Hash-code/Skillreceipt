/* SkillReceipt v29: "Your gap" on a target roadmap after the /start career-switch flow (or ?from=<O*NET code>).
   Compares the current job with this one using the site's own data only:
   BLS typical entry education + on-the-job training + related work experience + May 2025 median pay (data/jobs-data.js),
   O*NET Job Zone, CareerOneStop licenses (state count) and in-demand certifications (data/certs.js),
   O*NET 31.0 skill importance/level ratings (data/skills29.js, loaded on demand).
   Feasibility is a simple, documented points rule (see RULE below), shown as an estimate. */
(function () {
  if (window.SR_GAP29) return;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  var D = window.SR_JOBS; if (!D) return;
  var BY = {}; D.jobs.forEach(function (j) { BY[j.c] = j; });
  var M = D.meta;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function money(w) { return w == null ? "not published" : "$" + Math.round(w).toLocaleString("en-US"); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  var KEY = "sr_switch29";
  function saved() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  /* which current job, if any, applies to this roadmap */
  function fromFor(code) {
    var q = new URLSearchParams(location.search), f = (q.get("from") || "").trim();
    if (f && BY[f] && f !== code) return { c: f, t: q.get("ft") || BY[f].t };
    var s = saved();
    if (s && s.cur && s.tgt && s.tgt.c === code && BY[s.cur.c] && s.cur.c !== code) return { c: s.cur.c, t: s.cur.t || BY[s.cur.c].t };
    return null;
  }
  /* ---- feasibility rule (documented on the page) ---- */
  var EDTIER = [0, 0, 1, 1, 2, 3, 4, 5];   // no credential, HS | some college, postsecondary nondegree award | associate | bachelor | master | doctoral
  function licTitles(j) { return (j.lt || []).map(norm); }
  function rule(a, b) {
    var pts = [], dz = Math.max(0, (b.z || 0) - (a.z || 0));
    if (dz) pts.push([dz, "Preparation goes up " + dz + " O*NET Job Zone" + (dz > 1 ? "s" : "") + " (" + a.z + " → " + b.z + ")"]);
    if (a.ed != null && b.ed != null) { var de = Math.min(3, Math.max(0, EDTIER[b.ed] - EDTIER[a.ed])); if (de) pts.push([de, "Typical entry education is higher (" + M.edu[a.ed] + " → " + M.edu[b.ed] + ")"]); }
    if (b.L) { var at = licTitles(a), share = licTitles(b).some(function (t) { return at.indexOf(t) >= 0; }); if (!share) pts.push([1, b.L === 4 ? "A federal license is listed for the new job" : "A new state license is listed (CareerOneStop: " + (b.ls || 0) + " states or territories)"]); }
    if (b.x) pts.push([/5 years or more/.test(b.x) ? 2 : 1, "BLS lists related work experience: " + b.x.toLowerCase()]);
    if (/Apprenticeship|Internship\/residency/.test(b.j || "")) pts.push([1, "BLS typical training is " + b.j.toLowerCase()]);
    var n = pts.reduce(function (s, p) { return s + p[0]; }, 0);
    return { n: n, pts: pts, k: n <= 1 ? "close" : n <= 3 ? "moderate" : "big", label: n <= 1 ? "Close move" : n <= 3 ? "Moderate move" : "Big jump" };
  }
  var RULE = "We add points for each formal step up: +1 per O*NET Job Zone higher; +1 per education tier higher (no credential/high school → some college or a postsecondary certificate → associate → bachelor’s → master’s → doctoral; at most +3); +1 if the new job lists a license your current job doesn’t; +1 (under 5 years) or +2 (5+ years) if BLS lists related work experience; +1 if BLS typical training is an apprenticeship or internship/residency. 0–1 points = Close move, 2–3 = Moderate move, 4 or more = Big jump.";
  /* ---- styles ---- */
  if (!document.getElementById("gap29-css")) {
    var css = document.createElement("style"); css.id = "gap29-css";
    css.textContent = [
      ".gap29{padding:1.4rem 0 .6rem;background:linear-gradient(180deg,#ECF2FF,#fff);border-bottom:1px solid #E4E2E0;font-family:'Noto Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
      ".gap29-card{border:3px solid #004FCB;border-radius:20px;background:#fff;padding:1.1rem 1rem 1rem;box-shadow:0 10px 28px rgba(0,41,112,.12)}",
      ".gap29-k{display:inline-block;margin:0 0 .35rem;padding:.2rem .7rem;border-radius:999px;background:#002970;color:#fff;font-size:.78rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase}",
      ".gap29 h2{margin:.15rem 0 .5rem;color:#002970;font-size:clamp(1.3rem,4.8vw,1.8rem);line-height:1.2}",
      ".gap29-v{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;margin:.2rem 0 .8rem}",
      ".gap29-badge{display:inline-flex;align-items:center;gap:.45rem;padding:.5rem 1rem;border-radius:14px;font-size:1.15rem;font-weight:800}",
      ".gap29-close .gap29-badge{background:#E7F6EC;color:#14532D;border:2px solid #1E7B3C}",
      ".gap29-moderate .gap29-badge{background:#FFF7E6;color:#7A4A00;border:2px solid #B26A00}",
      ".gap29-big .gap29-badge{background:#FDECEC;color:#7F1D1D;border:2px solid #B3261E}",
      ".gap29-v small{color:#595959;font-size:.85rem}",
      ".gap29-grid{display:grid;grid-template-columns:1fr;gap:.6rem;margin:.4rem 0 .6rem}",
      "@media(min-width:760px){.gap29-grid{grid-template-columns:1fr 1fr}.gap29-card{padding:1.4rem 1.5rem}}",
      ".gap29-row{border:1px solid #D4D2D0;border-radius:14px;padding:.75rem .85rem}",
      ".gap29-row h3{display:flex;justify-content:space-between;gap:.5rem;margin:0 0 .3rem;font-size:1rem;color:#2D2D2D}",
      ".gap29-row h3 em{font-style:normal;font-size:.75rem;font-weight:800;padding:.15rem .5rem;border-radius:999px;white-space:nowrap;align-self:flex-start}",
      ".gap29-up{background:#FFF1E0;color:#7A4A00}.gap29-ok{background:#E7F6EC;color:#14532D}.gap29-new{background:#FDECEC;color:#7F1D1D}.gap29-info{background:#EEF0F1;color:#424242}",
      ".gap29-row p{margin:.15rem 0;font-size:.93rem;line-height:1.45}.gap29-row .cite{color:#595959;font-size:.8rem}",
      ".gap29-ft{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-top:.4rem}",
      ".gap29-ft a,.gap29-ft button{min-height:44px}",
      ".gap29 details{margin:.4rem 0;font-size:.88rem}.gap29 summary{cursor:pointer;color:#004FCB;font-weight:700;min-height:32px}",
      ".gap29 ul.gap29-pts{margin:.3rem 0;padding-left:1.2rem}",
      ".gap29-sk{display:flex;flex-wrap:wrap;gap:.3rem;margin:.25rem 0 .35rem;padding:0;list-style:none}.gap29-sk li{padding:.15rem .55rem;border-radius:999px;background:#ECF2FF;font-size:.8rem}"
    ].join("\n");
    document.head.appendChild(css);
  }
  function row(title, tag, cls, body) { return '<div class="gap29-row"><h3><span>' + title + "</span>" + (tag ? '<em class="' + cls + '">' + tag + "</em>" : "") + "</h3>" + body + "</div>"; }
  function html(b) {
    if (!b) return "";
    var f = fromFor(b.c); if (!f) return "";
    var a = BY[f.c], R = rule(a, b), JD = window.SR_JD;
    var csB = JD && JD.certsFor ? JD.certsFor(b, null, null) : { r: [], s: [], c: [], h: [] }, csA = JD && JD.certsFor ? JD.certsFor(a, null, null) : { r: [], s: [], c: [], h: [] };
    var haveA = {}; csA.r.concat(csA.s, csA.c, csA.h).forEach(function (c) { haveA[norm(c.n)] = 1; });
    function uniq(l) { var seen = {}; return l.filter(function (c) { var k = norm(c.n); if (seen[k]) return false; seen[k] = 1; return true; }); }
    var newReq = uniq(csB.r.filter(function (c) { return !haveA[norm(c.n)]; })), newDem = uniq((JD && JD.certRank ? csB.c.slice().sort(JD.certRank) : csB.c).filter(function (c) { return !haveA[norm(c.n)]; })), shared = csB.r.concat(csB.c, csB.h).filter(function (c) { return haveA[norm(c.n)]; });
    var at = licTitles(a), licShared = licTitles(b).some(function (t) { return at.indexOf(t) >= 0; });
    var ea = a.ed != null ? M.edu[a.ed] : "Not listed", eb = b.ed != null ? M.edu[b.ed] : "Not listed", edUp = a.ed != null && b.ed != null && EDTIER[b.ed] > EDTIER[a.ed];
    var dz = (b.z || 0) - (a.z || 0), dw = a.w != null && b.w != null ? b.w - a.w : null;
    var rows = [
      row("Education", edUp ? "Step up" : a.ed != null && b.ed != null ? (b.ed > a.ed ? "Small step" : "No step up") : "Check", edUp || (a.ed != null && b.ed > a.ed) ? "gap29-up" : "gap29-ok", "<p>Now: " + esc(ea) + "<br>Target: <strong>" + esc(eb) + '</strong></p><p class="cite">BLS typical entry education</p>'),
      row("Preparation (Job Zone)", dz > 0 ? "+" + dz : "Same or less", dz > 0 ? "gap29-up" : "gap29-ok", "<p>Now: " + esc(M.jz[a.z] || "—") + "<br>Target: <strong>" + esc(M.jz[b.z] || "—") + '</strong></p><p class="cite">O*NET Job Zone (1 = little preparation, 5 = extensive)</p>'),
      row("Experience and training", b.x || /Apprenticeship|Internship/.test(b.j || "") ? "Plan for it" : "Learn on the job", b.x || /Apprenticeship|Internship/.test(b.j || "") ? "gap29-up" : "gap29-ok", "<p>Related work experience: <strong>" + esc(b.x || "none listed") + "</strong><br>Typical training: <strong>" + esc(b.j || "none listed") + '</strong></p><p class="cite">BLS Employment Projections. Experience from your current job may count; say how on your resume.</p>'),
      row("License", b.L ? (licShared ? "You may have it" : "New license") : "None listed", b.L ? (licShared ? "gap29-ok" : "gap29-new") : "gap29-ok",
        b.L ? "<p>" + (b.L === 4 && !b.ls ? "CareerOneStop lists a federal license" : "CareerOneStop lists a related license in <strong>" + b.ls + (b.ls === 1 ? " state or territory" : " states or territories") + "</strong>") + (b.lt && b.lt.length ? " (e.g. " + b.lt.slice(0, 2).map(esc).join("; ") + ")" : "") + '.</p><p><a href="#certs" data-local data-gap29-state>Check your state in step 2 ↓</a></p>' : "<p>No state or federal license is listed for " + esc(b.t) + ". Check your state board to be sure.</p>"),
      row("Certifications", newReq.length ? "Required" : newDem.length ? "Often asked for" : "None flagged", newReq.length ? "gap29-new" : newDem.length ? "gap29-up" : "gap29-ok",
        (newReq.length ? "<p><strong>Required:</strong> " + newReq.slice(0, 3).map(function (c) { return esc(c.n); }).join("; ") + "</p>" : "") +
        (newDem.length ? "<p><strong>Employers often ask for:</strong> " + newDem.slice(0, 3).map(function (c) { return esc(c.n); }).join("; ") + "</p>" : "") +
        (shared.length ? "<p>Also listed for your current job: " + shared.slice(0, 2).map(function (c) { return esc(c.n); }).join("; ") + "</p>" : "") +
        (!newReq.length && !newDem.length ? "<p>CareerOneStop flags no required or in-demand certification you’d need to add.</p>" : "") + '<p class="cite">CareerOneStop Certification Finder; federal rules where cited</p>'),
      row("Pay", dw == null ? "Not published" : dw >= 0 ? "+" + money(dw) : "−" + money(-dw), dw == null ? "gap29-info" : dw >= 0 ? "gap29-ok" : "gap29-up", "<p>Now: " + money(a.w) + " · Target: <strong>" + money(b.w) + '</strong> a year</p><p class="cite">BLS national median, May 2025 — an estimate, not a promise. Pay varies by place and employer.</p>'),
      '<div class="gap29-row" data-gap29-skills><h3><span>Skills</span><em class="gap29-info">Loading…</em></h3><p class="cite">O*NET skill ratings</p></div>'
    ].join("");
    return '<section class="gap29 gap29-' + R.k + '" id="gap29" aria-labelledby="gap29-h" data-a="' + esc(a.c) + '" data-b="' + esc(b.c) + '"><div class="wrap"><div class="gap29-card">' +
      '<p class="gap29-k">Your gap</p><h2 id="gap29-h">From ' + esc(f.t) + " to " + esc(b.t) + "</h2>" +
      '<div class="gap29-v"><span class="gap29-badge">' + R.label + '</span><small>Estimate from official data (' + R.n + (R.n === 1 ? " point" : " points") + "). It can’t see your own skills or experience.</small></div>" +
      '<div class="gap29-grid">' + rows + "</div>" +
      '<details><summary>How we rate the move</summary><p>' + RULE + "</p>" + (R.pts.length ? '<ul class="gap29-pts">' + R.pts.map(function (p) { return "<li>+" + p[0] + " · " + esc(p[1]) + "</li>"; }).join("") + "</ul>" : "<p>No points: the official data shows no formal step up.</p>") + "</details>" +
      '<p class="gap29-ft"><a class="btn btn-sm" href="#steps" data-local>See the steps</a><a class="btn btn-ghost btn-sm" href="' + root + 'start?path=switch">Change jobs</a><button type="button" class="link-btn" data-gap29-hide>Hide this comparison</button></p>' +
      '<p class="cite" data-gap29-rel></p></div></div></section>';
  }
  var SKL = null;
  function skills(cb) {
    if (window.SR_SK29) return cb(window.SR_SK29);
    if (SKL) return SKL.push(cb);
    SKL = [cb];
    var s = document.createElement("script"); s.src = root + "data/skills29.js?v=29"; s.async = true;
    s.onload = s.onerror = function () { var l = SKL; SKL = []; l.forEach(function (f) { f(window.SR_SK29 || null); }); };
    document.head.appendChild(s);
  }
  function dec(str) { var p = str.split("|"), out = []; for (var i = 0; i < p[0].length / 2; i++) { var im = p[0].substr(i * 2, 2), lv = p[1].substr(i * 2, 2); out.push([im === "--" ? null : +im / 10, lv === "--" ? null : +lv / 10]); } return out; }
  function bind(scope) {
    var sec = (scope || document).querySelector("#gap29"); if (!sec || sec.getAttribute("data-bound")) return;
    sec.setAttribute("data-bound", "1");
    var a = sec.getAttribute("data-a"), b = sec.getAttribute("data-b");
    var hide = sec.querySelector("[data-gap29-hide]");
    if (hide) hide.onclick = function () { try { localStorage.removeItem(KEY); } catch (e) {} var u = new URL(location.href); u.searchParams.delete("from"); u.searchParams.delete("ft"); history.replaceState(null, "", u.pathname + u.search + u.hash); sec.parentNode.removeChild(sec); };
    var rel = sec.querySelector("[data-gap29-rel]"), F = window.SR_FIRST;
    if (rel && F && F.related) rel.textContent = (F.related[a] || []).indexOf(b) >= 0 ? "O*NET lists " + BY[b].t + " as a job related to " + BY[a].t + "." : "";
    skills(function (S) {
      var box = sec.querySelector("[data-gap29-skills]"); if (!box) return;
      if (!S || !S.j[a] || !S.j[b]) { box.innerHTML = '<h3><span>Skills</span><em class="gap29-info">No data</em></h3><p>O*NET has no skill ratings for ' + esc(!S || !S.j[a] ? BY[a].t : BY[b].t) + ", so we can’t compare skills here.</p>"; return; }
      var A = dec(S.j[a]), B = dec(S.j[b]), have = [], build = [];
      B.forEach(function (x, i) {
        if (x[0] == null || x[0] < 3) return;
        var y = A[i];
        if (y[0] != null && y[0] >= 3 && (y[1] == null || x[1] == null || x[1] - y[1] < 1)) have.push([i, x[0]]);
        else if (x[1] != null && y[1] != null && x[1] - y[1] >= 1) build.push([i, x[1] - y[1]]);
      });
      have.sort(function (p, q) { return q[1] - p[1]; }); build.sort(function (p, q) { return q[1] - p[1]; });
      box.innerHTML = '<h3><span>Skills</span><em class="' + (build.length ? "gap29-up" : "gap29-ok") + '">' + have.length + " carry over · " + build.length + " to build</em></h3>" +
        "<p><strong>You already use:</strong></p>" + (have.length ? '<ul class="gap29-sk">' + have.slice(0, 6).map(function (p) { return "<li>" + esc(S.n[p[0]]) + "</li>"; }).join("") + "</ul>" : "<p>None of the target’s important skills is rated important in your current job.</p>") +
        "<p><strong>To build:</strong></p>" + (build.length ? '<ul class="gap29-sk">' + build.slice(0, 6).map(function (p) { return "<li>" + esc(S.n[p[0]]) + "</li>"; }).join("") + "</ul>" : "<p>No important skill needs a much higher level.</p>") +
        '<p class="cite">O*NET 31.0 ratings. “Already use” = important (3+ of 5) in both jobs at a similar level; “to build” = important in the target and rated at least 1 level higher (0–7 scale) than in your job.</p>';
    });
  }
  window.SR_GAP29 = { html: html, bind: bind, rule: rule, RULE: RULE, KEY: KEY };
})();
