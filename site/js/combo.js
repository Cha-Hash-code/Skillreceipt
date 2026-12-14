/* SkillReceipt v15: combined roadmaps for titles that need two occupations.
   combo.html?c=49-9092.00+51-4121.00&t=Underwater%20Welder
   Data: data/combos.js (which titles, and why), SR_JOBS, SR_CERTS, data/tc (title-specific certifications).
   Reuses js/jobs-directory.js (window.SR_JD), js/v9-job.js, js/v10-indie.js, js/v12.js, and js/v13.js so combined
   pages have full feature parity with single-occupation roadmaps. */
(function () {
  var APP = document.getElementById("combo-app"), JD = window.SR_JD, TR = window.SR_TR;
  if (!APP || !JD || !TR) return;
  var esc = JD.esc, M = JD.M, P = new URLSearchParams(location.search);
  var codes = (P.get("c") || "").split(/[ ,+]+/).filter(Boolean).slice(0, 2), tq = P.get("t") || "";
  var A = JD.BY[codes[0]], B = JD.BY[codes[1]];
  function fail(msg) { APP.innerHTML = '<section class="section"><div class="wrap"><h1>Roadmap not found</h1><p>' + esc(msg) + ' <a href="' + JD.allHref() + '">Browse all jobs</a></p></div></section>'; }
  if (!A || !B || A === B) return fail("This combined roadmap needs two valid occupation codes.");
  TR.prepare(codes, render);

  /* short field name for step labels: "Welders, Cutters, Solderers, and Brazers" -> "Welders" */
  function short(t) { var f = t.split(/,| and /)[0].trim(); return /s$/.test(f) && f.length >= 5 ? f : t; }
  function fieldCard(j, label, href) {
    return '<article class="cb15-field"><p class="cb15-flabel">' + label + '</p><h3><a href="' + href + '">' + esc(j.t) + "</a></h3>" +
      '<div class="aj-tags">' + JD.growthTag(j.p) + JD.licTag(j) + "</div>" +
      '<dl class="cb15-figs"><div><dt>Median pay</dt><dd>' + JD.money(j.w) + "</dd></div><div><dt>Growth</dt><dd>" + JD.pct(j.p) + "</dd></div><div><dt>Openings / yr</dt><dd>" + JD.k(j.o) + '</dd></div><div class="cb15-edu"><dt>Typical entry</dt><dd>' + esc(JD.eduLabel(j)) + "</dd></div></dl>" +
      '<a class="cb15-go" href="' + href + '">Open this roadmap <b aria-hidden="true">→</b></a></article>';
  }
  function key(c) { return String(c.n || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function sameCert(a, b) {
    var ka = key(a), kb = key(b); if (ka === kb) return true;
    var oa = key({ n: a.o }), ob = key({ n: b.o });
    return oa && oa === ob && ka.length > 8 && kb.length > 8 && (ka.indexOf(kb) >= 0 || kb.indexOf(ka) >= 0);
  }
  function mergeCourses(a, b) {
    var out = [], seen = {};
    (a.s || []).concat(b.s || []).forEach(function (c) {
      if (!c) return;
      var k = String(c.u || "").trim().toLowerCase() || (String(c.n || "").toLowerCase() + "|" + String(c.p || "").toLowerCase());
      if (seen[k]) return;
      seen[k] = 1;
      out.push(c);
    });
    return out;
  }
  function rangeStat(label, vals, fmt, bothSub, oneSub, noneSub) {
    var ok = vals.filter(function (v) { return v != null; });
    if (!ok.length) return JD.stat(label, "—", noneSub || "not published by BLS");
    if (ok.length === 1) return JD.stat(label, fmt(ok[0]), oneSub);
    ok.sort(function (x, y) { return x - y; });
    var txt = ok[0] === ok[1] ? fmt(ok[0]) : (label === "Growth" ? fmt(ok[0]) + " to " + fmt(ok[1]) : fmt(ok[0]) + "–" + fmt(ok[1]));
    return JD.stat(label, txt, bothSub);
  }

  function render() {
    var e = TR.combo(tq);
    if (!e || e.c.indexOf(A.c) < 0 || e.c.indexOf(B.c) < 0) e = { t: tq && TR.norm(tq) ? tq : A.t + " + " + B.t, c: [A.c, B.c], k: "both", s: "manual" };
    var title = e.t, pair = e.k === "pair", both = e.k === "both";
    document.title = title + " — " + (both ? "two roadmaps" : "combined roadmap") + " — SkillReceipt";
    var specA = TR.spec(A.c, title), specB = TR.spec(B.c, title);
    var vA = e.v && e.v[A.c], vB = e.v && e.v[B.c];
    var csA = JD.certsFor(A, vA || null, specA), csB = JD.certsFor(B, vB || null, specB);
    /* Commercial-diving OSHA rules (accredited dive school, dive-team CPR) are only claimed when we have a cited
       commercial-dive variant (Underwater Welder). Recreational, harvest, public-safety, and other "title names diving"
       pairings show those credentials as helpful and tell people to ask employers. */
    var diveAsk = !both && (A.c === "49-9092.00" || B.c === "49-9092.00") && !(e.v && e.v["49-9092.00"]);
    if (diveAsk) {
      var csD = A.c === "49-9092.00" ? csA : csB;
      csD.h = csD.r.concat(csD.c, csD.h); csD.r = []; csD.c = []; csD.s = [];
    }
    /* dedupe: a credential in both fields is shown once, under "Both fields" */
    var shared = [];
    ["r", "s", "c", "h"].forEach(function (g) {
      csB[g] = csB[g].filter(function (cb) {
        for (var gg in csA) for (var x = 0; x < csA[gg].length; x++) if (sameCert(csA[gg][x], cb)) { if (shared.indexOf(csA[gg][x]) < 0) shared.push(csA[gg][x]); return false; }
        return true;
      });
    });
    ["r", "s", "c", "h"].forEach(function (g) { csA[g] = csA[g].filter(function (c) { return shared.indexOf(c) < 0; }); });
    var tm = [];
    [csA, csB].forEach(function (cs) { ["s", "c", "h"].forEach(function (g) { cs[g] = cs[g].filter(function (c) { if (c.tm) { if (!tm.some(function (t) { return sameCert(t, c); })) tm.push(c); return false; } return true; }); }); });

    var mergedCourses = mergeCourses(A, B);
    var certCount = tm.length + shared.length + csA.r.length + csA.s.length + csA.c.length + csA.h.length + csB.r.length + csB.s.length + csB.c.length + csB.h.length;
    var hi = (A.ed != null ? A.ed : 1) >= (B.ed != null ? B.ed : 1) ? A : B;
    var licTagJ = (A.L || 0) >= (B.L || 0) ? A : B;
    var pVals = [A.p, B.p].filter(function (x) { return x != null; });
    var hiP = pVals.length ? Math.max.apply(null, pVals) : null;
    var eduSub = JD.eduLabel(A) === JD.eduLabel(B) ? (hi.ed != null ? "BLS typical entry" : "O*NET Job Zone") : "higher of both fields";

    var why = e.s === "title" ? "The title names both roles, so it needs steps from both occupations."
      : pair ? "O*NET files “" + title + "” under " + A.t + " only. The title names diving, so the diving steps come from " + B.t + ", the only diving occupation in O*NET. Commercial and recreational dive cards differ; ask employers which one they want."
      : e.s === "manual" ? "These two roadmaps were opened together from a link."
      : "O*NET lists “" + title + "” under both occupations.";

    var hero = '<section class="job-hero cb15-hero"><div class="wrap">' +
      '<nav class="crumbs" aria-label="Breadcrumb"><a href="' + JD.allHref() + '">All jobs</a><span aria-hidden="true">/</span><span>' + (both ? "Two roadmaps" : "Combined roadmap") + "</span></nav>" +
      '<p class="eyebrow">' + (both ? "Two roadmaps · one title" : "Combined roadmap") + " · SOC " + esc(A.c) + " + " + esc(B.c) + "</p><h1>" + esc(title) + "</h1>" +
      '<p class="cb15-combines"><span class="cb15-k">Part of</span><a class="cb15-chip" href="' + JD.jobHref(A.c) + '">' + esc(A.t) + '</a><span class="cb15-plus" aria-hidden="true">+</span><span class="sr-only"> and </span><a class="cb15-chip" href="' + JD.jobHref(B.c) + '">' + esc(B.t) + "</a></p>" +
      '<div class="aj-tags">' + (hiP != null ? JD.growthTag(hiP) : "") + JD.licTag(licTagJ) +
      (mergedCourses.length ? '<span class="tag tag-pay">' + mergedCourses.length + (mergedCourses.length === 1 ? " course match" : " course matches") + "</span>" : "") +
      (certCount ? '<a class="tag tag-cert" href="#certs" data-local>' + certCount + (certCount === 1 ? " certification" : " certifications") + "</a>" : "") +
      ((A.g === "55" || B.g === "55") ? '<span class="tag tag-mil">Military-ready</span>' : "") + "</div>" +
      '<div class="stat-row">' +
      rangeStat("Median pay", [A.w, B.w], JD.money, "range across both fields, May 2025 · BLS", "one field only · BLS lacks the other", "not published by BLS") +
      rangeStat("Growth", [A.p, B.p], JD.pct, "2025–35 range across both fields", "one field only · 2025–35 projection", "not published") +
      rangeStat("Openings", [A.o, B.o], JD.k, "per year, each field · BLS", "one field only · per year average", "not published") +
      JD.stat("Entry education", esc(JD.eduLabel(hi)), eduSub, true) + "</div>" +
      '<p class="cb15-honest" role="note"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg><span>' + (both ? "Built from official O*NET/CareerOneStop data; confirm with employers." : "Combined from official O*NET/CareerOneStop data; confirm with employers.") + " " + esc(why) + ' <a href="#job-sources" data-local>Sources &amp; data notes</a></span></p>' +
      "</div></section>";

    var fields = '<section class="cb15-fields" aria-label="Pay and outlook for each field"><h2 class="h-sec">' + (both ? "Follow the roadmap that fits the job, or both" : "Pay and outlook, each field") + "</h2>" +
      (both ? '<p class="cb15-sub">Employers use this title for either kind of work, and some roles need both. Check the job posting to see which one it means.</p>' : "") +
      '<div class="cb15-grid">' + fieldCard(A, both ? "Roadmap A" : "Field 1", specA ? TR.titleHref(A.c, specA.t) : JD.jobHref(A.c)) + fieldCard(B, both ? "Roadmap B" : pair ? "Field 2 · closest diving occupation" : "Field 2", specB ? TR.titleHref(B.c, specB.t) : JD.jobHref(B.c)) + "</div>" +
      '<p class="cite">Pay is the BLS May 2025 median for each occupation, not a promise. Openings and growth are BLS 2025–35 projections.' +
      ([A, B].filter(function (j) { return j.w == null; }).map(function (j) { return " BLS does not publish an annual median wage for " + esc(j.t) + " (often paid hourly, by catch, or per event)."; }).join("")) +
      "</p></section>";

    var licJ = (A.L || 0) >= (B.L || 0) ? A : B, oth = licJ === A ? B : A;
    var tl = (specA && specA.lic) || (specB && specB.lic);
    var topCred = (tl && tl.n) || (licJ.lt && licJ.lt[0]) || (tm[0] && tm[0].n) || (shared[0] && shared[0].n) || (csA.r[0] && csA.r[0].n) || (csB.r[0] && csB.r[0].n) || (csA.c[0] && csA.c[0].n) || (csB.c[0] && csB.c[0].n) || "";
    var skey = "sr-steps-combo-" + A.c + "+" + B.c + "-" + TR.norm(title).replace(/ /g, "-");
    var steps = [];

    if (!both) {
      steps.push({ k: "edu", h: "Meet the entry education", b: "<strong>" + esc(short(A.t)) + ":</strong> " + esc(JD.eduLabel(A)) + " · <strong>" + esc(short(B.t)) + ":</strong> " + esc(JD.eduLabel(B)) + ". Plan for the higher one, " + esc(JD.eduLabel(hi).toLowerCase()) + ". Easiest ways to get there:", x: JD.eduPanel(hi, title) });
      var lic = function (j) { return j.L ? (j.ls ? "licensed in " + j.ls + (j.ls === 1 ? " state or territory" : " states or territories") : "federal license") + (j.lt ? " (e.g. " + j.lt.slice(0, 2).map(esc).join("; ") + ")" : "") : "no state license listed"; };
      steps.push({ k: "gate", gate: !!(A.L || B.L || tl), tag: "Check your state", h: "Check licenses for both fields", b: (tl ? "CareerOneStop lists a license named <strong>" + esc(tl.n) + "</strong>. " : "") + "<strong>" + esc(short(A.t)) + ":</strong> " + lic(A) + ". <strong>" + esc(short(B.t)) + ":</strong> " + lic(B) + ". Confirm with your state board before you pay for training.",
        x: JD.licPanel(licJ.t, licJ.L, "", (licJ.lt && licJ.lt[0]) || "") +
          '<p class="cb15-also"><a href="' + JD.lfUrl(oth.t, "") + '" target="_blank" rel="noopener noreferrer">Also check ' + esc(short(oth.t)) + " licenses ↗</a></p>" });

      function firstOf(cs) { return cs.r[0] || cs.c[0] || cs.h[0] || null; }
      function certStep(j, cs, anchor, label, diving) {
        var f = firstOf(cs), req = cs.r.length, all = cs.r.concat(cs.c, cs.h);
        var b = !f ? "CareerOneStop lists no certification for this field. Check postings in your area."
          : diving ? "CareerOneStop lists these diving credentials for " + esc(j.t) + ": " + all.slice(0, 3).map(function (c) { return "<strong>" + esc(c.n) + "</strong>"; }).join(", ") + (all.length > 3 ? " and " + (all.length - 3) + " more" : "") + ". Ask employers which dive card the job needs."
          : (req ? "Must-haves first: " : "Start with ") + "<strong>" + esc(f.n) + "</strong>" + (f.src ? " (" + esc(f.src) + ")" : "") + "." + (all.length > 1 ? " More options are listed below." : "");
        return { k: "cert", gate: !!req, tag: "Required", h: label, b: b,
          x: '<div class="st12-big"><a class="st12-btn" href="#' + anchor + '" data-local><span>See ' + esc(short(j.t)) + ' credentials</span><b aria-hidden="true">→</b></a>' +
            (f && f.u ? '<a class="st12-btn st12-btn-2" href="' + esc(f.u) + '" target="_blank" rel="noopener noreferrer"><span>Official page</span><span class="sr-only"> (opens a new tab)</span><b aria-hidden="true">↗</b></a>' : "") +
            '</div>' +
            (f && f.u ? JD.sgHtml(f.u, { job: title, cred: f.n, issuer: f.o }, { fallbackIssuer: true, label: "How to use this site, step by step" }) : "") };
      }
      if (tm.length) steps.push({ k: "cert", h: "Get the credentials that name this job", b: "<strong>" + esc(tm[0].n) + "</strong>" + (tm.length > 1 ? " and " + (tm.length - 1) + " more" : "") + " name this title in the CareerOneStop data.", x: '<div class="st12-big"><a class="st12-btn" href="#certs-title" data-local><span>See them</span><b aria-hidden="true">→</b></a><a class="st12-btn st12-btn-radar" href="' + JD.remHref(A.c, tm[0].n, B.c, title) + '"><span>Set renewal alert</span><b aria-hidden="true">→</b></a></div>' });
      steps.push(certStep(A, csA, "certs-a", (diveAsk && A.c === "49-9092.00") ? "Add diving credentials" : "Get the " + esc(short(A.t)) + " credentials", diveAsk && A.c === "49-9092.00"));
      steps.push(certStep(B, pair ? csB : { r: csB.r, c: shared.concat(csB.c), h: csB.h }, "certs-b", (pair || (diveAsk && B.c === "49-9092.00")) ? "Add diving credentials" : "Add the " + esc(short(B.t)) + " credentials", pair || (diveAsk && B.c === "49-9092.00")));
      var kw = encodeURIComponent(title);
      steps.push({ k: "train", h: "Train for both", b: mergedCourses.length ? "Matched courses and exam prep are below. Look for programs that teach both skills, or finish one field’s training first, then add the other." : "We don’t list a matched course yet. Look for programs that teach both skills, or finish one field’s training first, then add the other.",
        x: '<div class="st12-big"><a class="st12-btn" href="#courses" data-local><span>' + (mergedCourses.length ? "See matched courses" : "See courses &amp; exam prep") + '</span><b aria-hidden="true">→</b></a><a class="st12-btn st12-btn-2" href="https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=' + kw + '" target="_blank" rel="noopener noreferrer"><span>Find local training (CareerOneStop)</span><b aria-hidden="true">↗</b></a><a class="st12-btn st12-btn-2" href="https://www.apprenticeship.gov/apprenticeship-job-finder?keyword=' + kw + '" target="_blank" rel="noopener noreferrer"><span>Find apprenticeships</span><b aria-hidden="true">↗</b></a></div>' +
          '<div class="sg14-group">' + JD.sgHtml("https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx", { job: title }, { label: "How to use CareerOneStop Local Training Finder, step by step" }) + JD.sgHtml("https://www.apprenticeship.gov/apprenticeship-job-finder", { job: title }, { label: "How to use Apprenticeship.gov, step by step" }) + "</div>" });
      var exp = [A, B].map(function (j) { var x = [j.x ? "related experience: " + esc(j.x) : "", j.j ? esc(j.j.charAt(0).toLowerCase() + j.j.slice(1)) : ""].filter(Boolean).join("; "); return x ? "<strong>" + esc(short(j.t)) + ":</strong> " + x + "." : ""; }).filter(Boolean).join(" ");
      steps.push({ k: "exp", h: "Build experience in both", b: exp || "BLS lists no required related work experience for entry in either field.", yn: true });
      steps.push({ k: "apply", h: "Apply and stand out", b: 'Put both skill sets on your resume with the <a href="' + JD.pageHref("resume-builder") + '">resume builder</a>, and check postings with <a href="' + JD.pageHref("scam-check") + '">Scam Check</a> before you apply.' });
      if (window.SR_AFF_LIVE) {
        var trainSt = steps.filter(function (s) { return s.k === "train"; })[0];
        var applySt = steps.filter(function (s) { return s.k === "apply"; })[0];
        if (trainSt && SR_AFF_LIVE.treehouseFitsAny([A.c, B.c])) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.treehouseTip();
        if (trainSt && SR_AFF_LIVE.nclexFitsAny([A.c, B.c])) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.nclexTip();
        if (trainSt && SR_AFF_LIVE.scrumAllianceFitsAny && SR_AFF_LIVE.scrumAllianceFitsAny([A.c, B.c])) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.scrumAllianceTip();
        if (trainSt && SR_AFF_LIVE.tcmFitsAny && SR_AFF_LIVE.tcmFitsAny([A.c, B.c])) trainSt.x = (trainSt.x || "") + SR_AFF_LIVE.tcmTip([A.c, B.c]);
        if (applySt) applySt.x = (applySt.x || "") + SR_AFF_LIVE.applyToolsTip();
      }
    }

    var mergedJob = { t: title, s: mergedCourses };
    function group(arr, lvl, j) {
      if (!arr.length) return "";
      if (lvl !== "s" && lvl !== "r") arr = arr.slice().sort(JD.certRank);
      if (lvl === "h" && window.SR_DD88_SUM) return '<details class="cert-group cg-h dd88" id="certs-h-' + esc(j.c) + '" data-dd88="certs-h-' + esc(j.c) + '">' + SR_DD88_SUM({ lvl: 3, num: JD.PRI[lvl][0], k: (JD.priLbl ? JD.priLbl(lvl, j) : JD.PRI[lvl][1]) + " · ", t: JD.LBL[lvl][0] + " (" + arr.length + ")", m: "Related credentials. Optional: can strengthen your application." }) +
        '<div class="cert-grid dd88-body">' + arr.map(function (c) { return JD.certCard(c, lvl, j); }).join("") + "</div></details>";
      return '<div class="cert-group cg-' + lvl + '"><h3 class="cert-gh"><span class="cert-gn">' + JD.PRI[lvl][0] + "</span><span><strong>" + (JD.priLbl ? JD.priLbl(lvl, j) : JD.PRI[lvl][1]) + "</strong> · " + JD.LBL[lvl][0] + " (" + arr.length + ")</span></h3>" +
        '<div class="cert-grid">' + arr.map(function (c) { return JD.certCard(c, lvl, j); }).join("") + "</div></div>";
    }
    function fieldCerts(j, cs, id, label) {
      var n = cs.r.length + cs.s.length + cs.c.length + cs.h.length;
      return '<section class="cb15-cf" aria-labelledby="' + id + '"><h3 class="cb15-cfh" id="' + id + '"><span class="cb15-src">' + label + "</span>" + esc(j.t) + "</h3>" +
        (n ? group(cs.r, "r", j) + group(cs.s, "s", j) + group(cs.c, "c", j) + group(cs.h, "h", j) : '<p class="cert-none9">No certification is listed for this field in the CareerOneStop data. <a href="' + JD.certFinder(j.t) + '" target="_blank" rel="noopener noreferrer">Search the Certification Finder ↗</a></p>') + "</section>";
    }
    var certs = '<h2 class="h-sec" id="certs">Certifications and licenses, both fields</h2>' +
      '<p class="cert-legend"><span class="cert-lvl lvl-req">Required</span> a rule applies (source cited) · <span class="cert-lvl lvl-req lvl-state">State license</span> where licensed · <span class="cert-lvl lvl-rec">Recommended</span> often in job postings · <span class="cert-lvl lvl-help">Helpful</span> related</p>' +
      '<p class="ctx9" role="note">License lists come from CareerOneStop and change often. Confirm with your state board before you pay for training or exams.</p>' +
      (diveAsk ? '<p class="ctx9" role="note">The diving list comes from Commercial Divers and is shown as helpful only. Commercial-diving rules may not apply to ' + esc(title.toLowerCase()) + " work; ask employers which dive card they want.</p>" : "") +
      (tm.length ? '<section class="cb15-cf cb15-cf-title" aria-labelledby="certs-title"><h3 class="cb15-cfh" id="certs-title"><span class="cb15-src">Names this title · CareerOneStop</span>' + esc(title) + '</h3><div class="cert-grid">' + tm.map(function (c) { return JD.certCard(c, c.tm === 2 ? "s" : "c", mergedJob); }).join("") + "</div></section>" : "") +
      (shared.length ? '<section class="cb15-cf" aria-labelledby="certs-both"><h3 class="cb15-cfh" id="certs-both"><span class="cb15-src">Listed for both fields</span>Both fields</h3><div class="cert-grid">' + shared.map(function (c) { return JD.certCard(c, "c", mergedJob); }).join("") + "</div></section>" : "") +
      fieldCerts(A, csA, "certs-a", "Field 1 · " + (vA ? "SkillReceipt + CareerOneStop" : "CareerOneStop")) +
      fieldCerts(B, csB, "certs-b", "Field 2 · " + (pair ? "closest diving occupation · CareerOneStop" : vB ? "SkillReceipt + CareerOneStop" : "CareerOneStop")) +
      JD.srcNotes("#job-sources");

    var liveCard = window.SR_AFF_LIVE ? SR_AFF_LIVE.liveCards([A.c, B.c]) : "";
    var coursesHtml = mergedCourses.length || liveCard
      ? JD.DISCLOSURE + '<div class="course-grid">' + (mergedCourses.length ? mergedCourses.map(JD.courseCard).join("") : "") + liveCard + "</div>"
      : '<div class="notice"><p><strong>No course match yet.</strong> We leave this empty rather than push a course that does not fit. Many of these roles are learned on the job, through a degree, or through an employer or union program. The O*NET and BLS links describe the usual training path.</p></div>';

    var stepsBlock = both
      ? '<section class="rs13 rs13-steps cb15-both" data-sec13="steps" aria-labelledby="steps">' + bothCards(A, B, specA, specB, title) + "</section>"
      : '<section class="rs13 rs13-steps cb15-steps" data-sec13="steps" aria-labelledby="steps">' + JD.stepsHtml(steps, skey) + '<p class="ctx9" role="note">Your checklist is for your own planning. It isn’t a hiring decision or a guarantee, and it must not be used to make employment decisions about anyone.</p></section>';

    /* sidebar: official sources + guides + related jobs from both fields */
    var relSeen = {}; relSeen[A.c] = 1; relSeen[B.c] = 1;
    var related = [];
    (A.r || []).concat(B.r || []).forEach(function (c) { if (!relSeen[c] && JD.BY[c]) { relSeen[c] = 1; related.push(JD.BY[c]); } });
    if (related.length < 4 && JD.JOBS) JD.JOBS.forEach(function (x) { if (related.length < 6 && !relSeen[x.c] && (x.g === A.g || x.g === B.g)) { relSeen[x.c] = 1; related.push(x); } });
    related = related.slice(0, 6);

    var guideSlugs = [];
    [vA, vB].forEach(function (vk) { var V = vk && window.SR_CERTS && SR_CERTS.variants[vk]; if (V && V.guides) V.guides.forEach(function (g) { if (guideSlugs.indexOf(g) < 0) guideSlugs.push(g); }); });
    var guidesCard = "";
    if (guideSlugs.length && window.SR_MONEY) {
      var byG = {}; (window.SR_MONEY.guides || []).forEach(function (g) { byG[g.slug] = g; });
      var gl = guideSlugs.filter(function (x) { return byG[x]; });
      if (gl.length) guidesCard = '<div class="side-card side-guide"><h3>Members how-to guides</h3><ul class="side-links">' + gl.map(function (x) { return '<li><button type="button" class="link-btn" data-open-guide="' + esc(x) + '">' + esc(byG[x].title) + "</button></li>"; }).join("") + '</ul><p class="cite">The first 3 steps are free to preview. Educational only; no income promised.</p></div>';
    }

    var oohLinks = [A, B].map(function (j) {
      return j.oh ? '<li><a href="' + esc(j.oh) + '" target="_blank" rel="noopener noreferrer">BLS OOH: ' + esc(short(j.t)) + "</a></li>" : "";
    }).filter(Boolean).join("");
    if (!oohLinks && M.oohFallback) oohLinks = '<li><a href="' + esc(M.oohFallback) + '" target="_blank" rel="noopener noreferrer">BLS: data for occupations not covered in detail</a></li>';

    var sideHtml = '<aside class="job-side">' +
      '<div class="side-card"><h3>Official sources</h3><ul class="side-links">' +
      '<li><a href="https://www.onetonline.org/link/summary/' + esc(A.c) + '" target="_blank" rel="noopener noreferrer">O*NET OnLine: ' + esc(A.c) + "</a></li>" +
      '<li><a href="https://www.onetonline.org/link/summary/' + esc(B.c) + '" target="_blank" rel="noopener noreferrer">O*NET OnLine: ' + esc(B.c) + "</a></li>" +
      oohLinks +
      '<li><a href="https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx" target="_blank" rel="noopener noreferrer">CareerOneStop License Finder</a>' + JD.sgHtml("https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx", { job: title }, { label: "How to use this site, step by step" }) + "</li>" +
      '<li><a href="' + JD.certFinder(A.t) + '" target="_blank" rel="noopener noreferrer">Cert Finder: ' + esc(short(A.t)) + "</a>" + JD.sgHtml(JD.certFinder(A.t), { job: A.t }, { label: "How to use this site, step by step" }) + "</li>" +
      '<li><a href="' + JD.certFinder(B.t) + '" target="_blank" rel="noopener noreferrer">Cert Finder: ' + esc(short(B.t)) + "</a>" + JD.sgHtml(JD.certFinder(B.t), { job: B.t }, { label: "How to use this site, step by step" }) + "</li></ul></div>" +
      guidesCard +
      (related.length ? '<div class="side-card"><h3>Related jobs</h3><ul class="side-links">' + related.map(function (r) { return '<li><a href="' + JD.jobHref(r.c) + '">' + esc(r.t) + "</a></li>"; }).join("") + "</ul></div>" : "") +
      JD.srcNotes("#job-sources") +
      '<div class="side-card side-cta"><h3>New here?</h3><p>See how a roadmap works in the <a href="' + JD.pageHref("how-it-works") + '">how it works</a>, or ' + (!(window.SR_CONFIG && window.SR_CONFIG.launch && window.SR_CONFIG.launch.publicAccounts === true) ? '<a href="' + JD.pageHref("all-jobs") + '">browse all roadmaps</a>.' : '<a href="' + JD.pageHref("start") + '">create an account</a> to save your progress.') + '</p></div>' +
      "</aside>";

    APP.innerHTML = hero + JD.jnav13() +
      '<section class="section job-sec13" style="padding-top:2rem"><div class="wrap job-layout"><div class="job-main13">' +
      fields +
      stepsBlock +
      '<section class="rs13 rs13-certs" data-sec13="certs" aria-labelledby="certs">' + certs + "</section>" +
      '<section class="rs13 rs13-courses" data-sec13="courses" aria-labelledby="courses"><h2 class="h-sec" id="courses">Courses and exam prep</h2>' + '<div class="rr69"><span>Already licensed or certified?</span><a class="btn btn-sm rr14-armbtn" href="' + JD.remHref(A.c, topCred, B.c, title) + '">Set renewal reminder →</a></div>' + coursesHtml + (window.SR_AFF_LIVE && SR_AFF_LIVE.amazonSection ? SR_AFF_LIVE.amazonSection({ title: title, codes: [A.c, B.c], certs: csA.r.concat(csB.r, csA.s, csB.s, csA.c, csB.c, csA.h, csB.h, tm), group: A.g }) : "") + "</section>" +
      '<details id="open12" class="op12 rs13 rs13-open dd88" data-sec13="open12" data-dd88="open12" aria-label="Live openings"></details>' +
      '<details id="first9" class="first9-slot rs13 rs13-first dd88" data-sec13="first9" data-dd88="first9"></details>' +
      '<div id="indie9-job" class="rs13 rs13-indie" data-sec13="indie9-job"></div>' +
      "</div>" + sideHtml + '</div><div class="wrap">' + sources(e) + "</div></section>";

    if (!both) {
      JD.bindSteps(APP); JD.bindStep12(APP);
      try {
        var stObj = JSON.parse(localStorage.getItem("sr_steps_total") || "{}");
        stObj[skey] = { n: steps.length, t: title, c: A.c + "+" + B.c, combo: 1 };
        localStorage.setItem("sr_steps_total", JSON.stringify(stObj));
      } catch (ex) {}
    }
    if (window.SR9_LABEL_PAID) window.SR9_LABEL_PAID(APP);

    window.SR_CURJOB = { c: A.c, c2: B.c, comboKey: A.c + "+" + B.c, combo: 1, both: both ? 1 : 0, skey: skey, v: null, t: title, steps: both ? 0 : steps.length };
    window.dispatchEvent(new CustomEvent("sr:job", { detail: window.SR_CURJOB }));
    finish();
  }

  function bothCards(A, B, sa, sb, title) {
    function card(j, s, lab) {
      var cs = JD.certsFor(j, null, s), top = cs.r.concat(cs.s, cs.c, cs.h).slice(0, 4);
      var fullHref = s ? TR.titleHref(j.c, s.t) : JD.jobHref(j.c);
      return '<article class="cb15-road"><p class="cb15-flabel">' + lab + '</p><h3>' + esc(j.t) + "</h3>" +
        '<ol class="cb15-mini"><li><strong>Education:</strong> ' + esc(JD.eduLabel(j)) + "</li><li><strong>License:</strong> " + (j.L ? esc(j.ls ? "Licensed in " + j.ls + " states or territories" : "Federal license") : "None listed by CareerOneStop") + "</li>" +
        "<li><strong>Certifications:</strong> " + (top.length ? top.map(function (c) { return esc(c.n) + (c.tm ? ' <span class="cert-tm">' + (c.tm === 2 ? "This license" : "Matches this title") + "</span>" : ""); }).join(" · ") : "None listed") + "</li></ol>" +
        '<div class="cb15-bothlinks"><a class="btn" href="' + fullHref + '">Open ' + lab + ' →</a>' +
        '<div class="cb15-sublinks"><a href="' + fullHref + '#steps">Full steps</a> · <a href="' + fullHref + '#certs">Certs</a> · <a href="' + fullHref + '#courses">Courses</a> · <a href="' + fullHref + '#open12">Openings</a> · <a href="' + fullHref + '#first9">No experience</a> · <a href="' + fullHref + '#indie9-job">Go independent</a></div></div></article>';
    }
    return '<h2 class="h-sec" id="steps">Follow both roadmaps</h2><p class="cb15-sub">Open either occupation’s full step-by-step checklist, or scroll below for combined certifications, courses, live openings, entry paths, and self-employment options for <strong>' + esc(title) + '</strong>.</p><div class="cb15-grid">' + card(A, sa, "Roadmap A") + card(B, sb, "Roadmap B") + "</div>";
  }

  function sources(e) {
    return '<details class="job-src-det" id="job-sources"><summary>Sources &amp; data notes</summary><ul class="cite-list">' +
      "<li>How this page is built: " + (e.s === "title" ? "the title contains the role words of both occupations." : e.k === "pair" ? "O*NET files the title under one occupation; the title names diving, so it is paired with Commercial Divers (SkillReceipt pairing, not an O*NET link)." : e.s === "manual" ? "two occupations opened together from a link." : "the same title is filed under both occupations in O*NET 31.0 or the other sources below.") + " Steps and credentials come from each occupation’s own data. Nothing here is a hiring requirement; confirm with employers and your state board.</li>" +
      "<li>" + esc(M.sources.onet) + ".</li><li>" + esc(M.sources.bls) + ".</li><li>" + esc(M.sources.lic) + ".</li>" +
      (window.SR_CERTS && SR_CERTS.meta ? "<li>Certification data: " + esc(SR_CERTS.meta.src) + ". “Matches this title” means CareerOneStop assigns the certification to the occupation and its name contains this title’s specialty word.</li>" : "") +
      (window.SR_TX ? "<li>Extra titles: " + SR_TX.src.map(esc).join("; ") + ".</li>" : "") +
      "<li>First-foot sources: O*NET Job Zones; BLS Employment Projections (education, training); " + esc((window.SR_FIRST && window.SR_FIRST.src && window.SR_FIRST.src.rapids) || "U.S. DOL RAPIDS to O*NET-SOC crosswalk via O*NET") + "; OPM (5 CFR part 362).</li>" +
      "<li>College search references use the U.S. Department of Education College Scorecard (school data from IPEDS).</li>" +
      '</ul><p><a href="' + JD.pageHref("sources") + '#combined">Full sources &amp; data notes</a></p></details>';
  }

  function finish() {
    APP.querySelectorAll("a[data-local]").forEach(function (a) { a.addEventListener("click", function (ev) { var t = document.getElementById(a.getAttribute("href").slice(1)); if (!t) return; ev.preventDefault(); if (t.tagName === "DETAILS") t.open = true; if (t.hasAttribute("data-center") && JD.centerEl) JD.centerEl(t); else t.scrollIntoView({ behavior: "smooth" }); }); });
    if (location.hash === "#job-sources") { var d0 = document.getElementById("job-sources"); if (d0) { d0.open = true; d0.scrollIntoView(); } }
    if (window.SR_REVEAL) window.SR_REVEAL(APP); else APP.querySelectorAll("[data-reveal]").forEach(function (el) { el.classList.add("is-in"); });
  }
})();
