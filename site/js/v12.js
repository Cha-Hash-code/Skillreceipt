/* SkillReceipt v12: "Where to apply" job-openings directory (per roadmap + its own page), outbound click log,
   platforms & partners owner view, subtle ad placeholders, Jobs of the Future head-start roadmaps, and finishing a
   roadmap save after sign-up.
   Clicks are logged only in this browser. v37: live openings come from USAJOBS only, via the same-origin worker route
   /api/jobs (key stays server-side); when it is unavailable only the prefilled search links show. See handoff/JOB_PLATFORMS.md. */
(function () {
  var H = window.SR9, A = window.SRAcct; if (!H || !A) return;
  var esc = H.esc, href = H.href, CFG = window.SR_CONFIG || {}, SINGLE = !!window.SR_SINGLE;
  var D = window.SR_JOBS, BY = {}; if (D) D.jobs.forEach(function (j) { BY[j.c] = j; });
  var CE = window.SR_CERTS;
  function E(s) { return encodeURIComponent(s || ""); }

  /* ======================================================================== platforms
     status: "none" = no affiliate/partner program found (drop candidate under the owner's rule),
             "network" = a referral offer exists on an affiliate network (not for job-seeker clicks),
             "publisher" = a publisher / partner program for job listings exists (not applied),
             "gov" = government service, no commercial program (kept as a public-interest link).
     paid: true only after an agreement is signed; then links carry data-aff and the "Paid link" label. */
  var P = [
    { id: "indeed", n: "Indeed", k: "general", u: function (q, l) { return "https://www.indeed.com/jobs?q=" + E(q) + "&l=" + E(l); }, st: "none", note: "Publisher program closed to new publishers (2020–2022); no public affiliate program.", src: "https://www.jobboardly.com/blog/indeed-affiliate-program" },
    { id: "linkedin", n: "LinkedIn", k: "general", u: function (q, l) { return "https://www.linkedin.com/jobs/search/?keywords=" + E(q) + (l ? "&location=" + E(l) : ""); }, st: "none", note: "LinkedIn closed its affiliate programs on June 25, 2023; none for jobs or Premium.", src: "https://bestaffiliateprograms.cc/no-affiliate-program/linkedin" },
    { id: "ziprecruiter", n: "ZipRecruiter", k: "general", u: function (q, l) { return "https://www.ziprecruiter.com/jobs-search?search=" + E(q) + "&location=" + E(l); }, st: "network", note: "Job-listing publisher program (ZipSearch) ended March 31, 2025. An employer-referral offer is listed on FlexOffers ($166 per new paying employer) — not paid for job-seeker clicks.", src: "https://www.flexoffers.com/affiliate-programs/ziprecruiter-affiliate-program/" },
    { id: "glassdoor", n: "Glassdoor", k: "general", u: function (q) { return "https://www.glassdoor.com/Job/jobs.htm?sc.keyword=" + E(q); }, st: "none", note: "No public affiliate program found; terms restrict affiliate links unless approved. API partner access is by request.", src: "https://www.glassdoor.com/about/terms/" },
    { id: "usajobs", n: "USAJOBS", k: "federal", u: function (q, l) { return "https://www.usajobs.gov/Search/Results?k=" + E(q) + (l ? "&l=" + E(l) : ""); }, st: "gov", note: "U.S. government (OPM). Free Search API with a key; no commercial program.", src: "https://developer.usajobs.gov/api-reference/get-api-search" },
    { id: "careeronestop", n: "CareerOneStop Job Finder", k: "state", u: function (q, l) { return "https://www.careeronestop.org/Toolkit/Jobs/find-jobs.aspx?keyword=" + E(q) + "&location=" + E(l || "US"); }, st: "gov", note: "U.S. Department of Labor. Searches state job banks and other sources; no commercial program.", src: "https://www.careeronestop.org/Toolkit/Jobs/find-jobs.aspx" },
    { id: "statebanks", n: "Your state job bank", k: "state", u: function () { return "https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx"; }, st: "gov", note: "Directory of every state's official job bank (U.S. DOL).", src: "https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx" },
    { id: "jooble", n: "Jooble", k: "general", u: function (q, l) { return "https://jooble.org/SearchResult?ukw=" + E(q) + (l ? "&rgns=" + E(l) : ""); }, st: "publisher", note: "Affiliate/publisher program with CPC and CPA terms negotiated per partner.", src: "https://jooble.org/affiliate/" },
    { id: "talent", n: "Talent.com", k: "general", u: function (q, l) { return "https://www.talent.com/jobs?k=" + E(q) + (l ? "&l=" + E(l) : ""); }, st: "publisher", note: "Publisher program (XML feeds, job API, affiliate URLs); rates on request.", src: "https://employers.talent.com/publishers" },
    { id: "dice", n: "Dice", k: "niche", g: ["15", "17"], u: function (q, l) { return "https://www.dice.com/jobs?q=" + E(q) + (l ? "&location=" + E(l) : ""); }, st: "unknown", note: "Tech jobs. Affiliate status not yet checked.", src: "" },
    { id: "healthecareers", n: "Health eCareers", k: "niche", g: ["29", "31"], u: function (q) { return "https://www.healthecareers.com/search-jobs?keyword=" + E(q); }, st: "unknown", note: "Healthcare jobs. Affiliate status not yet checked.", src: "" },
    { id: "idealist", n: "Idealist", k: "niche", g: ["21", "25", "27", "19"], u: function (q) { return "https://www.idealist.org/en/jobs?q=" + E(q); }, st: "unknown", note: "Nonprofit jobs. Affiliate status not yet checked.", src: "" },
    { id: "governmentjobs", n: "GovernmentJobs.com", k: "niche", g: ["33", "43", "13", "11"], u: function (q) { return "https://www.governmentjobs.com/jobs?keyword=" + E(q); }, st: "unknown", note: "State and local government jobs. Affiliate status not yet checked.", src: "" },
    { id: "schoolspring", n: "SchoolSpring", k: "niche", g: ["25"], u: function () { return "https://www.schoolspring.com/"; }, st: "unknown", note: "K-12 school jobs. Affiliate status not yet checked.", src: "" },
    { id: "apprenticeship", n: "Apprenticeship.gov", k: "niche", g: ["47", "49", "51", "53"], u: function (q) { return "https://www.apprenticeship.gov/apprenticeship-job-finder?keyword=" + E(q); }, st: "gov", note: "U.S. Department of Labor apprenticeship finder.", src: "https://www.apprenticeship.gov/apprenticeship-job-finder" }
  ];
  (CFG.platforms || []).forEach(function (o) { P.forEach(function (p) { if (p.id === o.id) Object.assign(p, o); }); });
  var STL = { none: "No affiliate program", network: "Referral offer on a network", publisher: "Publisher program exists", gov: "Government (public service)", unknown: "Not yet checked" };
  var LOG = "sr_outbound_v1";
  function logClick(pid, c, t, src) { var l = A.get(LOG, []) || []; l.push({ p: pid, c: c || null, t: t || "", s: src, ts: Date.now() }); if (l.length > 1000) l = l.slice(-1000); A.set(LOG, l); }
  function counts() { var m = {}; (A.get(LOG, []) || []).forEach(function (x) { m[x.p] = (m[x.p] || 0) + 1; }); return m; }
  function platsFor(g) { var gs = Array.isArray(g) ? g : (g ? [g] : []); return P.filter(function (p) { return p.k !== "niche" || !gs.length || gs.some(function (x) { return p.g.indexOf(x) >= 0; }); }); }
  function locGet() { try { return localStorage.getItem("sr_loc") || localStorage.getItem("sr_zip") || ""; } catch (e) { return ""; } }

  /* ---- v36 live openings: same-origin worker route /api/jobs (keys stay server-side; responses cached 12 h).
     If the route is not configured, errors or hits its quota, nothing is shown here and visitors keep the
     prefilled "Search live openings" links. No sample or placeholder listings are ever rendered. ---- */
  var JOBS_API = (CFG.jobs && typeof CFG.jobs.api === "string") ? CFG.jobs.api : "/api/jobs";
  var JMEM = {};
  /* v37: USAJOBS is the only live source. Resolves {ok:true, results:[...]} when the route answered (results may be
     empty), or {ok:false} when it is unavailable (not configured, error, daily cap); then nothing is shown. */
  function fetchUsa(q, l) {
    var k = q.toLowerCase() + "|" + (l || "").toLowerCase();
    if (JMEM[k]) return JMEM[k];
    var url = JOBS_API + "?source=usajobs&q=" + E(q) + (l ? "&l=" + E(l) : "");
    JMEM[k] = (window.fetch ? fetch(url, { headers: { Accept: "application/json" }, credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null))
      .then(function (j) { return j && j.ok && Array.isArray(j.results) ? { ok: true, results: j.results.slice(0, 6) } : { ok: false, results: [] }; });
    return JMEM[k];
  }
  function safeUrl(u) { return /^https:\/\/[^\s"<>]+$/i.test(u || "") ? u : ""; }
  function fmtDate(s) { var d = new Date(s); if (isNaN(d)) return ""; return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function liveCard(x) {
    var u = safeUrl(x.url); if (!u || !x.title) return "";
    var meta = [x.org, x.loc].filter(Boolean).map(esc).join(" · ");
    var posted = fmtDate(x.posted), closes = fmtDate(x.closes);
    return '<li class="op36-card"><span class="op36-src op36-src-usajobs">USAJOBS · Federal</span>' +
      '<a class="op36-t" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow" data-plat="usajobs" data-src="live">' + esc(x.title) + '<span class="sr-only"> (opens the original posting on USAJOBS in a new tab)</span></a>' +
      (meta ? '<span class="op36-m">' + meta + '</span>' : "") +
      (x.pay ? '<span class="op36-p">' + esc(x.pay) + '</span>' : "") +
      ((posted || closes) ? '<small class="op36-d">' + (posted ? "Posted " + esc(posted) : "") + (posted && closes ? " · " : "") + (closes ? "Closes " + esc(closes) : "") + '</small>' : "") +
      '<span class="op36-go">View original posting on USAJOBS ↗</span></li>';
  }
  function fillLive(el, q, l) {
    if (!el || !JOBS_API || SINGLE || !q) return;
    var tok = String(Math.random()); el.setAttribute("data-tok", tok);
    /* With a location and no hits, retry nationwide once before falling back to the note. */
    fetchUsa(q, l).then(function (r) { return r.ok && !r.results.length && l ? fetchUsa(q, "").then(function (r2) { return r2.ok ? { ok: true, results: r2.results, wide: true } : r; }) : r; }).then(function (r) {
      if (el.getAttribute("data-tok") !== tok) return;
      if (!r.ok) { el.hidden = true; el.innerHTML = ""; return; } /* route unavailable: only the prefilled searches show */
      var cards = r.results.map(liveCard).filter(Boolean);
      var usa = '<a href="https://www.usajobs.gov/" target="_blank" rel="noopener noreferrer">USAJOBS</a> (U.S. Office of Personnel Management)';
      if (!cards.length) {
        el.innerHTML = '<div class="op37-none"><h3 class="op36-h">No federal openings for “' + esc(q) + '” right now</h3>' +
          '<p>We check ' + usa + ' for government jobs. Most ' + esc(q) + ' jobs are with private employers, so start with the job-board searches below. Each one is already filled in for you' + (l ? " near " + esc(l) : "") + '.</p></div>';
        el.hidden = false; return;
      }
      el.innerHTML = '<h3 class="op36-h">Current federal openings' + (r.wide ? " (nationwide)" : l ? " near " + esc(l) : "") + '</h3>' +
        (r.wide ? '<p class="op36-shp">No federal openings near ' + esc(l) + ' right now, so these are from anywhere in the U.S.</p>' : "") +
        '<ul class="op36-grid">' + cards.join("") + '</ul>' +
        '<p class="cite op36-attr">Federal government listings from ' + usa + '. Each one opens the original posting; apply on USAJOBS. For private employers, use the searches below. We don’t post or screen these jobs.</p>';
      el.hidden = false;
      if (window.SR9_LABEL_PAID) SR9_LABEL_PAID(el);
    });
  }
  function liveSlot() { return '<div class="op36-live" data-oplive hidden aria-live="polite"></div>'; }
  function searchHead() { return '<h3 class="op36-sh">Search live openings</h3><p class="op36-shp">Each button opens that site’s own job search, already filled in for you.</p>'; }
  function platHtml(q, l, g, c, src) {
    var cn = counts();
    return '<div class="op12-grid">' + platsFor(g).map(function (p) {
      return '<a class="op12-card op12-' + p.k + '" href="' + esc(p.u(q, l)) + '" target="_blank" rel="noopener noreferrer' + (p.paid ? " sponsored" : "") + '"' + (p.paid ? " data-aff" : "") + ' data-plat="' + p.id + '" data-c="' + esc(c || "") + '" data-src="' + src + '"><span class="op12-n">' + esc(p.n) + '</span><span class="op12-k">' + ({ general: "Job board", federal: "Federal jobs", state: "State & official", niche: "Specialty board" })[p.k] + '</span><span class="op12-go">Search “' + esc(q.length > 30 ? q.slice(0, 28) + "…" : q) + "”" + (l ? " near " + esc(l) : "") + ' <b aria-hidden="true">↗</b></span><span class="sr-only"> (opens ' + esc(p.n) + " in a new tab)</span></a>";
    }).join("") + "</div>";
  }
  function disclosure() { return '<p class="cite op12-disc">Links open each site’s own search, prefilled for you. We don’t post these jobs. Use <a href="' + href("scam-check") + '">Scam Check</a> before you share personal details. Some links may be paid links. <a href="' + href("affiliate-disclosure") + '">Details</a>.</p>'; }
  function bindPlat(root) {
    if (root.__op12) return; root.__op12 = 1;
    root.addEventListener("click", function (e) { var a = e.target.closest("a[data-plat]"); if (a) logClick(a.getAttribute("data-plat"), a.getAttribute("data-c"), a.closest("[data-q]") ? a.closest("[data-q]").getAttribute("data-q") : "", a.getAttribute("data-src")); });
  }

  /* ---- per-roadmap section ---- */
  function jobOpenings(d) {
    var f = document.getElementById("first9"); if (!f || !d) return;
    var j = BY[d.c], j2 = d.combo && d.c2 ? BY[d.c2] : null;
    var g = j2 ? [j ? j.g : "", j2.g].filter(Boolean) : (j ? j.g : "");
    var codeStr = d.combo && d.comboKey ? d.comboKey : d.c;
    var box = document.getElementById("open12"); if (!box) { box = document.createElement("section"); box.id = "open12"; box.className = "op12"; var after = document.getElementById("indie9-job") || f; after.parentNode.insertBefore(box, after.nextSibling); }
    var activeQ = d.t, l = locGet();
    var qOpts = j2 ? [[d.t, "Combined title"], [j.t, d.both ? "Roadmap A" : "Field 1"], [j2.t, d.both ? "Roadmap B" : "Field 2"]].filter(function (x, i, a) {
      return x[0] && a.findIndex(function (y) { return y[0].toLowerCase() === x[0].toLowerCase(); }) === i;
    }) : [];
    var swHtml = qOpts.length > 1 ? '<div class="op12-qswitch" role="group" aria-label="Search query">' + qOpts.map(function (o, i) {
      return '<button type="button" class="op12-qbtn' + (i === 0 ? " is-on" : "") + '" data-opq="' + esc(o[0]) + '" aria-pressed="' + (i === 0) + '"><small>' + esc(o[1]) + "</small><span>" + esc(o[0]) + "</span></button>";
    }).join("") + "</div>" : "";
    box.setAttribute("data-q", activeQ);
    /* v88: when the slot is a <details> (roadmap dropdown) the title moves into the summary and the rest into .dd88-body */
    var dd88 = box.tagName === "DETAILS" && window.SR_DD88_SUM, nPlat = platsFor(g).length;
    box.innerHTML = (dd88 ? SR_DD88_SUM({ k: "Live openings", t: "Where to apply for " + esc(d.t), m: nPlat + " job sites, searches filled in for you", ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>' }) + '<div class="dd88-body">' : '<p class="eyebrow">Live openings</p><h2 class="h-sec">Where to apply for ' + esc(d.t) + '</h2>') + swHtml + '<form class="op12-loc" data-oploc><label for="op12-l">City, state or ZIP</label><input id="op12-l" value="' + esc(l) + '" placeholder="e.g. Houston, TX" autocomplete="address-level2"><button type="submit" class="btn btn-sm">Update links</button></form>' + liveSlot() + searchHead() + '<div data-oplist>' + platHtml(activeQ, l, g, codeStr, "roadmap") + '</div>' + disclosure() +
      '<p class="op12-all"><a href="' + href("jobs-openings") + '">Open the full job openings directory →</a></p>' + (dd88 ? "</div>" : "");
    bindPlat(box);
    var liveStart = function () { if (box.__seen) return; box.__seen = 1; fillLive(box.querySelector("[data-oplive]"), activeQ, box.querySelector("#op12-l").value.trim()); };
    if (dd88) { /* nothing is requested until the dropdown is opened */
      var onT = function () { if (box.open) setTimeout(liveStart, 30); }; box.addEventListener("toggle", onT); onT();
    } else if ("IntersectionObserver" in window) { var io36 = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { io36.disconnect(); liveStart(); } }, { rootMargin: "200px" }); io36.observe(box); } else liveStart();
    function refresh() {
      var loc = box.querySelector("#op12-l").value.trim();
      box.setAttribute("data-q", activeQ);
      box.querySelector("[data-oplist]").innerHTML = platHtml(activeQ, loc, g, codeStr, "roadmap");
      if (box.__seen) fillLive(box.querySelector("[data-oplive]"), activeQ, loc);
      if (window.SR9_LABEL_PAID) SR9_LABEL_PAID(box);
    }
    box.querySelectorAll("[data-opq]").forEach(function (b) {
      b.onclick = function () {
        activeQ = b.getAttribute("data-opq");
        box.querySelectorAll("[data-opq]").forEach(function (x) { var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", on); });
        refresh();
      };
    });
    box.querySelector("[data-oploc]").onsubmit = function (e) { e.preventDefault(); var v = box.querySelector("#op12-l").value.trim(); try { localStorage.setItem("sr_loc", v); } catch (x) {} refresh(); H.toast("Links updated" + (v ? " for " + v : "") + "."); };
  }

  /* ---- directory page ---- */
  function openingsPage() {
    var host = document.getElementById("openings12"); if (!host || host.__sr) return; host.__sr = 1;
    var titles = D ? D.jobs.map(function (j) { return j.t; }) : [];
    host.innerHTML = '<form class="op12-search" data-opsearch><label><span>Job title</span><input id="op12-q" list="op12-dl" placeholder="e.g. Electrician, Registered Nurse" required></label><label><span>City, state or ZIP</span><input id="op12-l2" value="' + esc(locGet()) + '" placeholder="optional"></label><button class="btn" type="submit">Show where to apply</button><datalist id="op12-dl">' + titles.slice(0, 1200).map(function (t) { return "<option value=\"" + esc(t) + "\">"; }).join("") + "</datalist></form>" +
      (window.SR_AFF_LIVE ? SR_AFF_LIVE.applyToolsTip() : "") +
      '<div id="op12-res" data-q=""></div>' + disclosure() +
      '<h2 class="h-sec">Platforms we send job seekers to</h2><p>These are the sites our roadmaps link to. We show this list as a record of where we send people.</p><div class="op12-plist">' + P.map(function (p) { return '<div class="op12-pi"><strong>' + esc(p.n) + "</strong><span>" + ({ general: "Job board", federal: "Federal jobs", state: "State & official", niche: "Specialty board" })[p.k] + "</span></div>"; }).join("") + "</div>";
    if (window.SR9_LABEL_PAID) SR9_LABEL_PAID(host);
    var res = host.querySelector("#op12-res"); bindPlat(res);
    function run(q, l) { var j = null; D && D.jobs.some(function (x) { if (x.t.toLowerCase() === q.toLowerCase()) { j = x; return true; } }); res.setAttribute("data-q", q); res.innerHTML = (j ? '<p>Roadmap: <a href="' + href("job/" + j.c) + '">' + esc(j.t) + " — every step, license and certification →</a></p>" : "") + liveSlot() + searchHead() + platHtml(q, l, j ? j.g : "", j ? j.c : "", "directory"); fillLive(res.querySelector("[data-oplive]"), q, l); }
    host.querySelector("[data-opsearch]").onsubmit = function (e) { e.preventDefault(); var q = host.querySelector("#op12-q").value.trim(), l = host.querySelector("#op12-l2").value.trim(); if (!q) return; try { localStorage.setItem("sr_loc", l); } catch (x) {} run(q, l); };
    var qs = SINGLE ? "" : new URLSearchParams(location.search).get("q"); if (qs) { host.querySelector("#op12-q").value = qs; run(qs, locGet()); }
  }

  /* ---- owner view ---- */
  function partnersPage() {
    var host = document.getElementById("partners12"); if (!host) return;
    var cn = counts(), tot = 0; Object.keys(cn).forEach(function (k) { tot += cn[k]; });
    host.innerHTML = '<p class="ctx9" role="note"><strong>Owner rule:</strong> platforms with no affiliate or partner program are dropped later. Status was researched on 2026-11-23 (sources linked); nothing has been applied for. Click counts are from this browser only in the preview; production reads the <code>outbound_clicks</code> table (handoff/JOB_PLATFORMS.md).</p>' +
      '<div class="tbl12-wrap"><table class="tbl12"><caption>Platforms and partners · ' + tot + ' outbound clicks logged here</caption><thead><tr><th scope="col">Platform</th><th scope="col">Type</th><th scope="col">Affiliate / partner status</th><th scope="col">Paid link?</th><th scope="col">Clicks</th><th scope="col">Decision</th></tr></thead><tbody>' +
      P.map(function (p) { var dec = p.paid ? "Keep (paid)" : p.st === "gov" ? "Keep (public service)" : p.st === "none" ? "Drop candidate" : p.st === "unknown" ? "Research" : "Apply? (owner decides)"; return "<tr><th scope=\"row\">" + esc(p.n) + "</th><td>" + p.k + '</td><td><span class="st12-tag st12-' + p.st + '">' + STL[p.st] + "</span><small>" + esc(p.note) + (p.src ? ' <a href="' + esc(p.src) + '" target="_blank" rel="noopener noreferrer">Source ↗</a>' : "") + "</small></td><td>" + (p.paid ? "Yes" : "No") + "</td><td>" + (cn[p.id] || 0) + "</td><td>" + dec + "</td></tr>"; }).join("") +
      '</tbody></table></div><p class="row9"><button type="button" class="btn btn-ghost btn-sm" data-csv>Download click log (CSV)</button></p>';
    host.querySelector("[data-csv]").onclick = function () { var l = A.get(LOG, []) || []; var csv = "platform,occupation,search,source,time\n" + l.map(function (x) { return [x.p, x.c || "", '"' + String(x.t || "").replace(/"/g, '""') + '"', x.s, new Date(x.ts).toISOString()].join(","); }).join("\n"); var a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "outbound-clicks.csv"; a.click(); };
  }

  /* ======================================================================== ads (Google AdSense manual display units, v21) */
  /* Same placements as before: footer (end of page), side (job pages, desktop), feed (inside long job lists), plus articleMid
     (articles, before the 2nd section). A unit renders only when CFG.ads.slots holds a numeric AdSense ad-unit ID; otherwise it is a hidden
     placeholder (data-ad-status="needs-slot-id") so no empty box shows and no invalid ad request is sent. Add ?adpreview=1 to a URL to outline them. */
  var NOADS = /^(start|pricing|account|checkout|suggest|referrals|thanks|resume|404|admin-suggestions|admin-partners|legal|terms|privacy|cookies|affiliate-disclosure|subscription-terms|refunds|referral-terms|accessibility|dmca|do-not-sell|community-guidelines|disclaimers|email-consent)$/;
  var ADCFG = CFG.ads || {};
  var SLOTKEY = { footer: "footer", side: "side", feed: "feed", article: "articleMid" };
  function adsOK() { return !(CFG.ads && CFG.ads.enabled === false) && !A.isPlus() && !NOADS.test(H.pageId()); }
  function slotId(kind) { return String(((ADCFG.slots || {})[SLOTKEY[kind]]) || ""); }
  function slotLive(kind) { return /^\d{6,}$/.test(slotId(kind)); }
  function adEl(kind) {
    var c = H.consent() || {}, live = slotLive(kind);
    var d = document.createElement("aside"); d.className = "ad12 ad12-" + kind + (live ? "" : " ad12-pending");
    d.setAttribute("aria-label", "Advertisements"); d.setAttribute("data-ad", kind);
    d.setAttribute("data-ad-status", live ? "live" : "needs-slot-id");
    d.setAttribute("data-npa", c.ads === "personalized" && !H.GPC ? "0" : "1");
    var ins = document.createElement("ins"); ins.className = "adsbygoogle"; ins.style.display = "block";
    ins.setAttribute("data-ad-client", ADCFG.client || "ca-pub-7073349333014815");
    ins.setAttribute("data-ad-slot", live ? slotId(kind) : "REPLACE_WITH_" + kind.toUpperCase() + "_SLOT_ID");
    ins.setAttribute("data-ad-format", "auto"); ins.setAttribute("data-full-width-responsive", "true");
    if (live) ins.setAttribute("data-sr-ready", "1");
    d.innerHTML = '<span class="ad12-lbl">Advertisements</span><div class="ad12-frame"></div>';
    d.querySelector(".ad12-frame").appendChild(ins);
    return d;
  }
  function fireAds() {
    document.querySelectorAll("ins.adsbygoogle[data-sr-ready]:not([data-sr-pushed])").forEach(function (ins) {
      if (!ins.closest(".ad12") || !ins.offsetParent && ins.closest(".ad12-side")) return;
      ins.setAttribute("data-sr-pushed", "1");
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    });
  }
  function articleMid() {
    if (!/^articles\//.test(document.body.getAttribute("data-page") || "") || document.querySelector(".ad12-article")) return;
    var h2 = document.querySelectorAll("main .prose h2"); if (h2.length < 3) return;
    h2[1].parentNode.insertBefore(adEl("article"), h2[1]);
  }
  function placeAds() {
    document.querySelectorAll(".ad12").forEach(function (x) { if (!adsOK()) x.remove(); });
    if (!adsOK()) return;
    var scope = SINGLE ? document.querySelector(".page-section.is-active") : document.getElementById("main");
    if (scope && !(SINGLE ? scope : document).querySelector(".ad12-footer")) { var f = adEl("footer"); if (SINGLE) scope.appendChild(f); else scope.parentNode.insertBefore(f, document.getElementById("site-footer")); }
    var side = document.querySelector("#job-app .job-side, #combo-app .job-side"); if (side && !side.querySelector(".ad12-side")) side.appendChild(adEl("side"));
    articleMid();
    ["aj-list", "fj-grid"].forEach(function (id) { var g = document.getElementById(id); if (!g) return; if (!g.__adObs) { g.__adObs = 1; new MutationObserver(function () { setTimeout(function () { feed(g); }, 0); }).observe(g, { childList: true }); } feed(g); });
    fireAds();
  }
  function feed(g) { if (!adsOK()) return; var kids = [].filter.call(g.children, function (x) { return !x.classList.contains("ad12"); }); if (kids.length < 7 || g.querySelector(".ad12-feed")) return; kids[5].insertAdjacentElement("afterend", adEl("feed")); fireAds(); }

  /* ======================================================================== Jobs of the Future head-start roadmaps */
  var FMAP = window.SR_FUTURE_MAP || {}, FJ = null;
  function fjData(cb) { if (FJ) return cb(FJ); if (window.FUTURE_JOBS_DATA) { FJ = window.FUTURE_JOBS_DATA.jobs; return cb(FJ); } fetch((document.body.getAttribute("data-root") || "") + "data/future-jobs.json").then(function (r) { return r.json(); }).then(function (d) { FJ = d.jobs; cb(FJ); }).catch(function () {}); }
  function money(w) { return w ? "$" + Math.round(w).toLocaleString("en-US") : "not published"; }
  /* v13: head-start roadmaps follow the job-page order: Your steps → Certifications & license → Courses & exam prep → Live openings → No experience → Go independent */
  function fut13Sections(f, today, certs, courses, codes) {
    var j0 = today[0], q = j0 ? j0.t : f.title, l = locGet(), g = j0 ? j0.g : "";
    var nav = '<nav class="jnav13 jnav13-modal" aria-label="Head-start sections"><ol>' + [["fj13-steps", "Your steps"], ["fj13-certs", "Certifications & license"], ["fj13-courses", "Courses & exam prep"], ["fj13-open", "Live openings"], ["fj13-first", "No experience"]].concat(j0 && window.SR_INDIE_CARD && SR_INDIE_CARD(j0.c, j0.t) ? [["fj13-indie", "Go independent"]] : []).map(function (x, i) { return '<li><button type="button" data-goto13="' + x[0] + '"><span class="jnav13-n" aria-hidden="true">' + (i + 1) + "</span>" + x[1] + "</button></li>"; }).join("") + "</ol></nav>";
    var certsH = '<section class="rs13 fj13-sec" id="fj13-certs"><h3 class="h-sec">Certifications &amp; license</h3>' + (certs.length ? '<ul class="fj12-today">' + certs.map(function (c) { return '<li><a href="' + esc(c.u) + '" target="_blank" rel="noopener noreferrer">' + esc(c.n) + " ↗</a><span>" + esc(c.o || "") + "</span></li>"; }).join("") + '</ul><p class="cite">Asked for in postings for the closest jobs today (CareerOneStop in-demand).</p>' : "<p>No in-demand certification is listed for the closest jobs. Open their roadmaps for optional credentials.</p>") +
      (today.length ? '<p class="cite">Licenses depend on the job and state. Each closest job’s roadmap has a state license check: ' + today.slice(0, 3).map(function (j) { return '<a href="' + href("job/" + j.c) + '">' + esc(j.t) + "</a>"; }).join(" · ") + ".</p>" : "") + "</section>";
    var coursesH = '<section class="rs13 fj13-sec" id="fj13-courses"><h3 class="h-sec">Courses &amp; exam prep</h3>' + (courses.length ? '<ul class="fj12-today">' + courses.map(function (s) { var t = typeof s === "string" ? s : (s.t || s.n || ""); return "<li>" + esc(t) + "</li>"; }).join("") + '</ul><p class="cite">Matched from the closest occupations’ roadmaps, where paid links are labelled.</p>' : "<p>Open the closest job’s roadmap for matched courses and free options.</p>") +
      '<p><a class="btn btn-ghost btn-sm" href="https://www.careeronestop.org/Toolkit/Training/find-local-training.aspx?keyword=' + encodeURIComponent(q) + '" target="_blank" rel="noopener noreferrer">Find local training (CareerOneStop) ↗</a></p>' + (window.SR_AFF_LIVE && SR_AFF_LIVE.amazonSection ? SR_AFF_LIVE.amazonSection({ title: f.title, codes: codes, certs: certs, group: g }) : "") + "</section>";
    var openH = '<section class="op12 rs13 fj13-sec" id="fj13-open" data-q="' + esc(q) + '"><p class="eyebrow">Live openings</p><h3 class="h-sec">Where to apply for ' + esc(q) + "</h3><p>The new title is still rare in postings, so these search the closest job that exists today.</p>" + platHtml(q, l, g, j0 ? j0.c : "", "future") + disclosure() + '<p class="op12-all"><a href="' + href("jobs-openings") + '">Open the full job openings directory →</a></p></section>';
    var firstH = '<section class="rs13 fj13-sec fj13-first" id="fj13-first"><h3 class="h-sec">No experience? Start here</h3><p>' + esc(f.entry) + "</p>" + (j0 ? '<p><a class="btn btn-sm" href="' + href("job/" + j0.c) + (SINGLE ? "" : "#first9") + '">First-job plan for ' + esc(j0.t) + " →</a></p><p class=\"cite\">Resume tips, credential ideas and a first route for the closest job today.</p>" : "") + "</section>";
    var ind = j0 && window.SR_INDIE_CARD ? SR_INDIE_CARD(j0.c, j0.t) : "";
    var indieH = ind ? '<div class="rs13 fj13-sec" id="fj13-indie">' + ind + "</div>" : "";
    return nav.replace("<ol>", '<ol data-first="fj13-steps">') + certsH + coursesH + openH + firstH + indieH;
  }
  function futureRoadmap(id) {
    fjData(function (list) {
      var f = list.filter(function (x) { return String(x.id) === String(id); })[0]; if (!f) return;
      var codes = (FMAP[id] || []).filter(function (c) { return BY[c]; }), today = codes.map(function (c) { return BY[c]; });
      var certs = []; codes.forEach(function (c) { var b = CE && CE.by[c]; if (b) b.l.forEach(function (p) { var x = CE.cert[p[0]]; if (x && p[1] === "r" && certs.length < 4 && certs.indexOf(x) < 0) certs.push(x); }); });
      var courses = []; today.forEach(function (j) { (j.s || []).forEach(function (s) { if (courses.length < 3) courses.push(s); }); });
      var key = "sr-steps-fut-" + id, done = {}; try { done = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) {}
      var steps = [
        ["Know what you’re aiming at", "<strong>Emerging role · forecast, not a guarantee.</strong> " + esc(f.why)],
        ["Start in a job that exists today", today.length ? "The closest official occupations right now. Each has a full roadmap with pay, education and licenses:" + '<ul class="fj12-today">' + today.map(function (j) { return '<li><a href="' + href("job/" + j.c) + '">' + esc(j.t) + "</a><span>" + esc(j.ed != null ? D.meta.edu[j.ed] : "") + " · median " + money(j.w) + "</span></li>"; }).join("") + "</ul>" : "No single official occupation matches yet."],
        ["Learn the entry path", esc(f.entry)],
        ["Earn a credential employers ask for", (certs.length ? certs.length + " in-demand certification" + (certs.length === 1 ? "" : "s") + " for the closest jobs today." : "No in-demand certification is listed for the closest jobs yet.") + ' <button type="button" class="link-btn" data-goto13="fj13-certs">See certifications &amp; license ↓</button>'],
        ["Take a course", (courses.length ? courses.length + " matched course" + (courses.length === 1 ? "" : "s") + " from the closest jobs’ roadmaps." : "Free and local options for the closest jobs.") + ' <button type="button" class="link-btn" data-goto13="fj13-courses">See courses &amp; exam prep ↓</button>'],
        ["Watch for openings", 'Search today’s titles now; the new title often appears in postings first. <button type="button" class="link-btn" data-goto13="fj13-open">See live openings ↓</button>']
      ];
      var nd = steps.filter(function (s, i) { return done[i]; }).length;
      var html = '<div class="fj12"><p class="fj12-flag"><span class="tag tag-uncertain">Emerging role</span> <span class="tag">Forecast · ' + esc(f.badge) + "</span></p><p class=\"cite\">" + esc(f.soc) + '</p><div class="steps8-prog" role="status"><span class="steps8-count"><strong>' + nd + "</strong> of " + steps.length + ' done</span><span class="steps8-bar"><i style="width:' + Math.round(nd / steps.length * 100) + '%"></i></span></div><h3 class="h-sec fj13-h" id="fj13-steps">Your steps</h3><ol class="fj12-steps" data-key="' + key + '">' +
        steps.map(function (s, i) { return '<li class="' + (done[i] ? "is-done" : "") + '"><div><h3>' + (i + 1) + ". " + s[0] + "</h3><div>" + s[1] + '</div></div><button type="button" class="st8-done" aria-pressed="' + !!done[i] + '" data-step="' + i + '"><span class="st8-box" aria-hidden="true"></span><span class="st8-lbl">' + (done[i] ? "Done" : "Mark done") + "</span></button></li>"; }).join("") + "</ol>" + fut13Sections(f, today, certs, courses, codes) +
        '<p class="fj12-save"><button type="button" class="save12" data-fsave>' + '<span>Save this head-start roadmap</span><small>Keeps your checklist</small></button></p><p class="cite">Sources: the cited reports above (forecasts can change); O*NET and BLS for today’s jobs; CareerOneStop for certifications. Emerging-role forecasts are not guarantees of jobs or pay.</p></div>';
      var m = H.modal("m-fj12", "Head start: " + esc(f.title), html, true); H.openModal("m-fj12");
      m.addEventListener("click", function (e) { var b = e.target.closest("[data-goto13]"); if (!b) return; var t = m.querySelector("#" + b.getAttribute("data-goto13")); if (t) { t.scrollIntoView({ behavior: "smooth", block: "start" }); } });
      var ob = m.querySelector("#fj13-open"); if (ob) bindPlat(ob);
      var nv = m.querySelector(".jnav13-modal"), st0 = m.querySelector("#fj13-steps"); if (nv && st0) st0.parentNode.insertBefore(nv, st0);
      m.querySelector(".fj12-steps").addEventListener("click", function (e) { var b = e.target.closest(".st8-done"); if (!b) return; var li = b.closest("li"), on = !li.classList.contains("is-done"), i = b.getAttribute("data-step"), d = {}; try { d = JSON.parse(localStorage.getItem(key) || "{}"); } catch (x) {} if (on) d[i] = 1; else delete d[i]; try { localStorage.setItem(key, JSON.stringify(d)); } catch (x) {} li.classList.toggle("is-done", on); b.setAttribute("aria-pressed", on); b.querySelector(".st8-lbl").textContent = on ? "Done" : "Mark done"; var n = m.querySelectorAll(".fj12-steps li.is-done").length; m.querySelector(".steps8-count").innerHTML = "<strong>" + n + "</strong> of " + steps.length + " done"; m.querySelector(".steps8-bar i").style.width = Math.round(n / steps.length * 100) + "%"; });
      var sb = m.querySelector("[data-fsave]"), c0 = codes[0] || "";
      if (sb && !(CFG.launch && CFG.launch.publicAccounts === true)) { sb.remove(); } /* v36: no member accounts yet; checkmarks already persist in this browser */
      function isSaved() { var u = A.user(); return !!(u && u.saved.some(function (s) { return s.fut === id; })); }
      function lab() { var on = isSaved(); sb.classList.toggle("is-saved", on); sb.innerHTML = on ? "<span>Saved to your account ✓</span>" : "<span>Save this head-start roadmap</span><small>Keeps your checklist</small>"; }
      lab();
      sb.onclick = function () {
        if (!A.user()) { var pubAcct = !(CFG.launch && CFG.launch.publicAccounts === false); if (pubAcct) { try { sessionStorage.setItem("sr_pending_save", JSON.stringify({ c: c0, v: null, t: "Head start: " + f.title, fut: id })); } catch (e) {} H.toast("Create an account to save roadmaps."); setTimeout(function () { location.href = href("start"); }, 900); return; } H.toast("Bookmark this page or use the roadmap link below to return anytime."); return; }
        var was = isSaved(); A.update(function (x) { var i = x.saved.findIndex(function (s) { return s.fut === id; }); if (i >= 0) x.saved.splice(i, 1); else x.saved.unshift({ c: c0, v: null, t: "Head start: " + f.title, fut: id, ts: Date.now() }); });
        lab(); if (!was && window.SR12_CELEBRATE) { m.close && m.close(); SR12_CELEBRATE("Head start: " + f.title); } else if (was) H.toast("Removed from your account.");
      };
    });
  }
  function futureButtons() {
    var g = document.getElementById("fj-grid"); if (!g) return;
    function add() { g.querySelectorAll(".fj-card").forEach(function (c) { if (c.querySelector("[data-fj12]")) return; var id = c.getAttribute("data-id"); var b = document.createElement("button"); b.type = "button"; b.className = "btn btn-sm fj12-btn"; b.setAttribute("data-fj12", id); b.innerHTML = "Get my head-start roadmap →"; (c.querySelector(".body") || c).appendChild(b); }); }
    if (!g.__fj12) { g.__fj12 = 1; new MutationObserver(add).observe(g, { childList: true }); g.addEventListener("click", function (e) { var b = e.target.closest("[data-fj12]"); if (b) futureRoadmap(parseInt(b.getAttribute("data-fj12"), 10)); }); }
    add();
  }

  /* ======================================================================== pending save after sign-up */
  function pending() {
    var u = A.user(); if (!u) return; var p = null; try { p = JSON.parse(sessionStorage.getItem("sr_pending_save") || "null"); } catch (e) {} if (!p) return;
    sessionStorage.removeItem("sr_pending_save");
    if (!u.saved.some(function (s) { return p.fut ? s.fut === p.fut : p.combo ? (s.c === p.c && s.t === p.t) : (s.c === p.c && (s.v || null) === (p.v || null)); })) { A.update(function (x) { x.saved.unshift(Object.assign({ ts: Date.now() }, p)); }); if (window.SR12_CELEBRATE) SR12_CELEBRATE(p.t); }
  }

  function boot() { openingsPage(); partnersPage(); futureButtons(); placeAds(); pending(); }
  window.addEventListener("sr:job", function (e) { setTimeout(function () { jobOpenings(e.detail); placeAds(); }, 0); });
  if (window.SR_CURJOB) setTimeout(function () { jobOpenings(window.SR_CURJOB); placeAds(); }, 0);
  window.addEventListener("sr:route", function () { setTimeout(boot, 40); });
  window.addEventListener("sr:auth", function () { setTimeout(function () { placeAds(); pending(); }, 0); });
  boot();
  window.SR12 = { platforms: P, counts: counts, logClick: logClick, placeAds: placeAds, futureRoadmap: futureRoadmap };
})();

/* v21: ?adpreview=1 outlines unconfigured ad units (review only; nothing is requested from Google for them). */
(function () { try { if (/[?&]adpreview=1\b/.test(location.search)) document.documentElement.classList.add("ad12-preview"); } catch (e) {} })();
