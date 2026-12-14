/* /remote-jobs: curated remote-friendly official occupations + live USAJOBS remote openings.
   Live listings come from one RemoteIndicator=true browse (no keyword) plus one JobCategoryCode
   batch for the OPM series used on this page. Results are title-filtered with the same v42/v45
   alerts-sender rules so off-topic keyword hits (e.g. "Medical Records Technician Coder" for
   "IT Specialist") are not shown on the wrong card. */
(function () {
  "use strict";
  var CFG = window.SR_CONFIG || {};
  function later(fn, ms) { var f = (typeof setTimeout === "function" && setTimeout) || (window && window.setTimeout); return f(fn, ms); }
  function cancelLater(id) { var f = (typeof clearTimeout === "function" && clearTimeout) || (window && window.clearTimeout); if (f) f(id); }

  var JOBS_API = (CFG.jobs && typeof CFG.jobs.api === "string") ? CFG.jobs.api : "/api/jobs";

  /* Official O*NET/SOC occupations already on SkillReceipt that often include remote or
     work-from-home options. series = OPM occupational series sent as JobCategoryCode.
     match = federal / O*NET title phrases used by the v42/v45 title filter (parentheticals kept
     so "IT Specialist (Applications Software)" can match Software Developers). q is a short
     federal search label for copy only — cards no longer query USAJOBS by O*NET title. */
  var ROLES = [
    { c: "15-1252.00", q: "software developer", g: "it", series: "2210", match: ["Software Developer", "Software Engineer", "Applications Software"] },
    { c: "15-1253.00", q: "software tester", g: "it", series: "2210", match: ["Software Tester", "Software Quality", "Quality Assurance"] },
    { c: "15-1254.00", q: "web developer", g: "it", series: "2210", match: ["Web Developer", "Web Designer"] },
    { c: "15-1255.00", q: "digital interface designer", g: "it", series: "2210", match: ["Interface Designer", "User Experience", "User Interface"] },
    { c: "15-1212.00", q: "information security", g: "it", series: "2210", match: ["Information Security", "INFOSEC", "Cybersecurity", "IT Security", "Information System Security"] },
    { c: "15-1299.04", q: "penetration tester", g: "it", series: "2210", match: ["Penetration Tester", "Penetration Test"] },
    { c: "15-1211.00", q: "computer systems analyst", g: "it", series: "2210", match: ["Systems Analyst", "SYSANALYSIS", "Computer Systems Analyst"] },
    { c: "15-1232.00", q: "computer user support", g: "it", series: "2210", match: ["Customer Support", "Help Desk", "User Support", "IT Support"] },
    { c: "15-2051.00", q: "data scientist", g: "it", series: "1560", match: ["Data Scientist", "Data Science"] },
    { c: "15-1242.00", q: "database administrator", g: "it", series: "2210", match: ["Database Administrator", "DATAMGMT", "Database"] },
    { c: "15-1244.00", q: "systems administrator", g: "it", series: "2210", match: ["Systems Administrator", "SYSADMIN", "System Administrator"] },
    { c: "15-1299.09", q: "IT project manager", g: "it", series: "2210", match: ["IT Project Manager", "Project Manager"] },
    { c: "13-2011.00", q: "accountant", g: "biz", series: "0510", match: ["Accountant", "Accounting"] },
    { c: "13-1082.00", q: "project manager", g: "biz", series: "0340", match: ["Project Manager", "Project Management"] },
    { c: "13-1071.00", q: "human resources specialist", g: "biz", series: "0201", match: ["Human Resources"] },
    { c: "13-1111.00", q: "management analyst", g: "biz", series: "0343", match: ["Management Analyst", "Program Analyst"] },
    { c: "13-1161.00", q: "market research analyst", g: "biz", series: "1101", match: ["Market Research", "Marketing Analyst"] },
    { c: "13-2052.00", q: "financial advisor", g: "biz", series: "1160", match: ["Financial Advisor", "Financial Analyst", "Financial Consultant"] },
    { c: "13-2031.00", q: "budget analyst", g: "biz", series: "0560", match: ["Budget Analyst", "Budget"] },
    { c: "13-2082.00", q: "tax preparer", g: "biz", series: "0526", match: ["Tax Specialist", "Tax Examiner", "Tax Preparer", "Revenue Agent"] },
    { c: "43-3031.00", q: "bookkeeper", g: "biz", series: "0503", match: ["Bookkeeper", "Accounting Technician", "Accounting Clerk"] },
    { c: "27-3042.00", q: "technical writer", g: "create", series: "1083", match: ["Technical Writer", "Technical Writing"] },
    { c: "27-3043.00", q: "writer", g: "create", series: "1082", match: ["Writer Editor", "Writing and Editing"] },
    { c: "27-1024.00", q: "graphic designer", g: "create", series: "1084", match: ["Graphic Designer", "Visual Information"] },
    { c: "27-3091.00", q: "interpreter translator", g: "create", series: "1040", match: ["Interpreter", "Translator", "Language Specialist"] },
    { c: "23-2011.00", q: "paralegal", g: "create", series: "0950", match: ["Paralegal"] },
    { c: "43-4051.00", q: "customer service representative", g: "support", series: "0962", match: ["Contact Representative", "Customer Service"] },
    { c: "29-2072.00", q: "medical records specialist", g: "support", series: "0675", match: ["Medical Records", "Health Information"] },
    { c: "25-9031.00", q: "instructional coordinator", g: "support", series: "1712", match: ["Instructional", "Training Instructor", "Training Specialist"] },
    { c: "43-6014.00", q: "administrative assistant", g: "support", series: "0318", match: ["Secretary", "Administrative Assistant"] }
  ];

  /* ---------- v42/v45 title filter (same stopwords, weak nouns, stem, and match rule as the alerts sender) ---------- */
  var TITLE_STOPWORDS = {
    a: 1, an: 1, the: 1, and: 1, or: 1, of: 1, for: 1, to: 1, in: 1, on: 1, at: 1, by: 1, from: 1, with: 1, as: 1, is: 1, are: 1,
    be: 1, this: 1, that: 1, its: 1, via: 1, per: 1, vs: 1, job: 1, jobs: 1, position: 1, positions: 1, opening: 1, openings: 1,
    vacancy: 1, vacancies: 1, role: 1, roles: 1, series: 1, grade: 1, gs: 1, wg: 1, temp: 1, temporary: 1, perm: 1, permanent: 1,
    ft: 1, pt: 1, full: 1, part: 1, time: 1, shift: 1, multiple: 1, various: 1, us: 1, usa: 1, federal: 1, term: 1
  };
  var TITLE_WEAK = {
    specialist: 1, specialists: 1, technician: 1, technicians: 1, analyst: 1, analysts: 1, officer: 1, officers: 1,
    assistant: 1, assistants: 1, associate: 1, associates: 1, manager: 1, managers: 1, supervisor: 1, supervisors: 1,
    coordinator: 1, coordinators: 1, director: 1, directors: 1, clerk: 1, clerks: 1, intern: 1, interns: 1, apprentice: 1,
    apprentices: 1, trainee: 1, trainees: 1, aide: 1, aides: 1, worker: 1, workers: 1, representative: 1, representatives: 1,
    consultant: 1, consultants: 1, advisor: 1, advisors: 1, adviser: 1, advisers: 1, lead: 1, leads: 1, senior: 1, junior: 1,
    principal: 1, staff: 1, i: 1, ii: 1, iii: 1, iv: 1, v: 1, vi: 1, level: 1, entry: 1
  };
  function stemToken(w) {
    if (w.length >= 4 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
    return w;
  }
  function roleTitleTokens(text, opts) {
    opts = opts || {};
    var keepWeak = opts.keepWeak !== false;
    var keepParens = !!opts.keepParens;
    var stripped = keepParens ? String(text || "") : String(text || "").replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");
    var out = [];
    var seen = {};
    var parts = stripped.toLowerCase().split(/[^a-z0-9]+/);
    for (var i = 0; i < parts.length; i++) {
      var raw = parts[i];
      if (raw.length < 2 || TITLE_STOPWORDS[raw]) continue;
      var w = stemToken(raw);
      if (w.length < 2 || TITLE_STOPWORDS[w]) continue;
      if (!keepWeak && TITLE_WEAK[w]) continue;
      if (seen[w]) continue;
      seen[w] = 1;
      out.push(w);
    }
    return out;
  }
  function titleMatchesRole(jobTitle, role, opts) {
    opts = opts || {};
    var parens = opts.keepParens != null ? !!opts.keepParens : !!opts.internPath;
    var allOpts = { keepWeak: true, keepParens: parens };
    var roleAll = roleTitleTokens(role, allOpts);
    var jobAllList = roleTitleTokens(jobTitle, allOpts);
    var jobAll = {};
    for (var i = 0; i < jobAllList.length; i++) jobAll[jobAllList[i]] = 1;
    if (!roleAll.length || !jobAllList.length) return false;
    var roleStrong = roleTitleTokens(role, { keepWeak: false, keepParens: parens });
    var check = roleStrong.length ? roleStrong : roleAll;
    for (var j = 0; j < check.length; j++) if (jobAll[check[j]]) return true;
    return false;
  }
  function rolePhrases(role, officialTitle) {
    var out = [];
    var seen = {};
    var add = function (t) {
      t = String(t || "").trim();
      if (!t || seen[t.toLowerCase()]) return;
      seen[t.toLowerCase()] = 1;
      out.push(t);
    };
    add(officialTitle);
    var m = role.match || [];
    for (var i = 0; i < m.length; i++) add(m[i]);
    return out;
  }
  /* Same tokens as the sender filter, but a phrase with several strong words must
     keep all of them (so "IT Security" does not match every "IT Specialist (...)" title).
     A one-word strong phrase such as INFOSEC still matches like the sender. */
  function titleMatchesPhrase(jobTitle, phrase, opts) {
    opts = opts || {};
    var parens = opts.keepParens != null ? !!opts.keepParens : true;
    var roleAll = roleTitleTokens(phrase, { keepWeak: true, keepParens: parens });
    var jobAllList = roleTitleTokens(jobTitle, { keepWeak: true, keepParens: parens });
    if (!roleAll.length || !jobAllList.length) return false;
    var jobAll = {};
    for (var i = 0; i < jobAllList.length; i++) jobAll[jobAllList[i]] = 1;
    var roleStrong = roleTitleTokens(phrase, { keepWeak: false, keepParens: parens });
    var check = roleStrong.length ? roleStrong : roleAll;
    for (var j = 0; j < check.length; j++) if (!jobAll[check[j]]) return false;
    return true;
  }
  function jobMatchesRole(job, role, officialTitle) {
    if (!job || !job.title) return false;
    var phrases = rolePhrases(role, officialTitle);
    for (var i = 0; i < phrases.length; i++) {
      if (titleMatchesPhrase(job.title, phrases[i], { keepParens: true })) return true;
    }
    return false;
  }
  function filterJobsForRole(jobs, role, officialTitle) {
    return (jobs || []).filter(function (j) { return jobMatchesRole(j, role, officialTitle); });
  }
  function firstMatchingRole(job, roles) {
    for (var i = 0; i < roles.length; i++) {
      var official = (jobOf(roles[i].c) || {}).t;
      if (jobMatchesRole(job, roles[i], official)) return roles[i];
    }
    return null;
  }
  function uniqueSeries(roles) {
    var out = [];
    var seen = {};
    (roles || ROLES).forEach(function (r) {
      String(r.series || "").split(/[;,]/).forEach(function (c) {
        c = c.replace(/\s+/g, "");
        if (/^\d{4}$/.test(c) && !seen[c]) { seen[c] = 1; out.push(c); }
      });
    });
    return out;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function safeUrl(u) { return /^https:\/\/[^\s"<>]+$/i.test(u || "") ? u : ""; }
  function fmtDate(s) {
    var d = new Date(s);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function money(w) { return w == null ? "" : "$" + Math.round(w).toLocaleString("en-US"); }
  function jobOf(c) {
    var J = (window.SR_JOBS || {}).jobs || [];
    for (var i = 0; i < J.length; i++) if (J[i].c === c) return J[i];
    return null;
  }
  function jobHref(c) {
    var DIR = window.SR_DIRECTORY || window.SR_JD;
    if (DIR && DIR.jobHref) return DIR.jobHref(c);
    return "/job?c=" + encodeURIComponent(c);
  }

  function unavailableHtml(q, j) {
    var reason = (j && j.reason) ? String(j.reason) : "";
    var note;
    if (reason === "not_configured") {
      note = "The live USAJOBS feed is not connected on this preview address, so no federal counts can be shown here. This is not a count of zero. After this version is live on skillreceipt.com, the same search will use the real federal feed.";
    } else if (reason === "daily_cap" || reason === "quota") {
      note = "The daily federal search limit was reached, so no live counts can be shown right now. This is not a count of zero. Please try again later.";
    } else {
      note = "We could not reach the live USAJOBS feed just now, so no federal counts are shown. This is not a count of zero.";
    }
    return '<p class="note">' + note + "</p>" +
      '<p class="src">Private-sector remote jobs are not in this feed.</p>';
  }

  function jobItemsHtml(items) {
    return (items || []).map(function (x) {
      var u = safeUrl(x.url);
      if (!u || !x.title) return "";
      var meta = [x.org, x.loc].filter(Boolean).map(esc).join(" · ");
      var title = '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(x.title) + '<span class="sr-only"> (opens the original posting on USAJOBS in a new tab)</span></a>';
      return "<li>" + title + (meta ? '<span class="job-meta">' + meta + "</span>" : "") + (x.pay ? '<span class="job-meta">' + esc(x.pay) + "</span>" : "") + "</li>";
    }).filter(Boolean).join("");
  }

  function liveHtml(q, data) {
    var itemsAll = data.results || [];
    var total = itemsAll.length;
    var when = data.fetchedAt ? fmtDate(data.fetchedAt) : "";
    var items = jobItemsHtml(itemsAll.slice(0, 3));
    var head = '<p class="live-count">' + esc(String(total)) + " remote federal opening" + (total === 1 ? "" : "s") + " matching this role in the current feed" + (when ? " · checked " + esc(when) : "") + "</p>";
    if (!items) {
      return head + '<p class="note">No remote federal openings in this feed matched this role right now. That is a real zero for this search, not an estimate of all remote work. Private-sector remote jobs are not included.</p>';
    }
    return head + '<ul class="job-list">' + items + "</ul>" +
      (total > 3 ? '<p class="src">Showing 3 of ' + esc(String(total)) + " in this feed. Each title opens the original posting on USAJOBS.</p>" : '<p class="src">Each title opens the original posting on USAJOBS.</p>');
  }

  function allRemoteHtml(data) {
    var itemsAll = data.results || [];
    var total = itemsAll.length;
    var when = data.fetchedAt ? fmtDate(data.fetchedAt) : "";
    var shown = itemsAll.slice(0, 12);
    var items = shown.map(function (x) {
      var u = safeUrl(x.url);
      if (!u || !x.title) return "";
      var meta = [x.org, x.loc].filter(Boolean).map(esc).join(" · ");
      var title = '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(x.title) + '<span class="sr-only"> (opens the original posting on USAJOBS in a new tab)</span></a>';
      var roleBit = "";
      if (x._role && x._role.c) {
        var official = (jobOf(x._role.c) || {}).t || x._role.q;
        roleBit = ' <a class="role-link" href="' + esc(jobHref(x._role.c)) + '">' + esc(official) + " roadmap</a>";
      }
      return "<li>" + title + (meta ? '<span class="job-meta">' + meta + "</span>" : "") + (x.pay ? '<span class="job-meta">' + esc(x.pay) + "</span>" : "") + roleBit + "</li>";
    }).filter(Boolean).join("");
    var head = '<p class="live-count">' + esc(String(total)) + " remote federal opening" + (total === 1 ? "" : "s") + " matching the roles on this page" + (when ? " · checked " + esc(when) : "") + "</p>";
    if (!items) {
      return head + '<p class="note">No remote federal openings in this feed matched these roles right now. That is a real zero for this search, not an estimate of all remote work. Private-sector remote jobs are not included.</p>';
    }
    return head + '<ul class="job-list">' + items + "</ul>" +
      (total > 12 ? '<p class="src">Showing 12 of ' + esc(String(total)) + " in this feed. Each title opens the original posting on USAJOBS.</p>" : '<p class="src">Each title opens the original posting on USAJOBS. A linked roadmap is the SkillReceipt occupation that matched the title.</p>');
  }

  function cardHtml(role) {
    var j = jobOf(role.c);
    var title = j ? j.t : role.q;
    var wage = j && j.w ? '<div class="meta-row">BLS median, May 2025: <strong>' + esc(money(j.w)) + '</strong> <span>— not a promise of pay</span></div>' : "";
    return '<article class="role-card" data-tags="' + esc(role.g) + '" data-code="' + esc(role.c) + '" data-q="' + esc(role.q) + '" data-series="' + esc(role.series || "") + '">' +
      "<header><div>" +
      "<h3>" + esc(title) + "</h3>" +
      '<p class="soc">' + esc(role.c) + (role.series ? " · OPM " + esc(role.series) : "") + (j && j.g && window.SR_JOBS && SR_JOBS.meta && SR_JOBS.meta.groups ? " · " + esc(SR_JOBS.meta.groups[j.g] || "") : "") + "</p>" +
      "</div><span class=\"fed-pill\">Federal remote when listed</span></header>" +
      '<p class="note">This is the official occupation roadmap. A role in this field often includes remote or work-from-home options, but that is not a guarantee for any opening.</p>' +
      wage +
      '<div class="live" data-live hidden><h4>Live federal openings (USAJOBS, remote)</h4><p class="note">Checking USAJOBS for remote federal openings…</p></div>' +
      '<div class="card-actions"><a class="btn btn-sm" href="' + esc(jobHref(role.c)) + '">View the roadmap</a></div>' +
      "</article>";
  }

  function visibleRoles(filter) {
    var list = ROLES.filter(function (r) { return filter === "all" || r.g === filter; });
    return list.filter(function (r) { return !window.SR_JOBS || jobOf(r.c); });
  }

  function renderGrid(filter) {
    var grid = document.getElementById("rj-grid");
    if (!grid) return;
    var list = visibleRoles(filter);
    grid.innerHTML = list.map(cardHtml).join("");
    var count = document.getElementById("rj-count");
    if (count) count.textContent = list.length + " official occupation" + (list.length === 1 ? "" : "s") + " with a SkillReceipt roadmap.";
    paintLive();
  }

  var FEED = null;
  var FEED_MS = (window.SR_REMOTE_FEED_MS > 0) ? Number(window.SR_REMOTE_FEED_MS) : 10000;
  function setFeedMs(ms) { FEED_MS = Number(ms) > 0 ? Number(ms) : 10000; }
  var MAX_INFLIGHT = 2;
  var feedTimer = null;

  function mergeFeeds(parts) {
    var byUrl = {};
    var ok = false;
    var reason = "";
    var fetchedAt = "";
    (parts || []).forEach(function (j) {
      if (j && j.ok && Array.isArray(j.results)) {
        ok = true;
        if (j.fetchedAt && (!fetchedAt || j.fetchedAt > fetchedAt)) fetchedAt = j.fetchedAt;
        j.results.forEach(function (row) {
          var u = safeUrl(row && row.url);
          if (!u || !row.title || byUrl[u]) return;
          byUrl[u] = row;
        });
      } else if (!reason && j && j.reason) reason = j.reason;
    });
    if (!ok) return { ok: false, reason: reason || "upstream", results: [] };
    return { ok: true, results: Object.keys(byUrl).map(function (k) { return byUrl[k]; }), fetchedAt: fetchedAt };
  }

  function filterFeedToRoles(feed, roles) {
    if (!feed || !feed.ok) return feed;
    var out = [];
    (feed.results || []).forEach(function (job) {
      var role = firstMatchingRole(job, roles || ROLES);
      if (!role) return;
      var copy = {};
      for (var k in job) if (Object.prototype.hasOwnProperty.call(job, k)) copy[k] = job[k];
      copy._role = role;
      out.push(copy);
    });
    return { ok: true, results: out, fetchedAt: feed.fetchedAt };
  }

  function paintLive() {
    if (!FEED) return;
    var allBox = document.getElementById("rj-all");
    if (allBox) {
      if (!FEED.ok) allBox.innerHTML = "<h2>All remote federal openings</h2>" + unavailableHtml("", FEED);
      else allBox.innerHTML = "<h2>All remote federal openings</h2>" + allRemoteHtml(filterFeedToRoles(FEED, ROLES));
    }
    var nodes = [].slice.call(document.querySelectorAll("#rj-grid .role-card"));
    nodes.forEach(function (card) {
      var el = card.querySelector(".live");
      if (!el) return;
      el.hidden = false;
      el.setAttribute("data-loaded", "1");
      var code = card.getAttribute("data-code");
      var role = null;
      for (var i = 0; i < ROLES.length; i++) if (ROLES[i].c === code) { role = ROLES[i]; break; }
      if (!role) return;
      var official = (jobOf(role.c) || {}).t;
      var inner;
      if (!FEED.ok) inner = unavailableHtml(role.q, FEED);
      else inner = liveHtml(role.q, { ok: true, results: filterJobsForRole(FEED.results, role, official), fetchedAt: FEED.fetchedAt });
      el.innerHTML = "<h4>Live federal openings (USAJOBS, remote)</h4>" + inner;
    });
  }

  function resetFeed() { FEED = null; if (feedTimer) { cancelLater(feedTimer); feedTimer = null; } }
  function finishFeed(feed) {
    if (FEED && FEED._final) return;
    FEED = (feed && typeof feed === "object") ? feed : { ok: false, reason: "upstream" };
    if (!FEED.ok && !FEED.reason) FEED.reason = "upstream";
    FEED._final = true;
    if (feedTimer) { cancelLater(feedTimer); feedTimer = null; }
    paintLive();
  }

  function fetchJson(url, ms) {
    if (!window.fetch) return Promise.resolve({ ok: false, reason: "upstream" });
    var acc = fetch(url, { headers: { Accept: "application/json" }, credentials: "omit" })
      .then(function (r) { return r.json().catch(function () { return { ok: false, reason: "upstream" }; }); })
      .catch(function () { return { ok: false, reason: "upstream" }; });
    if (!ms) return acc;
    return new Promise(function (resolve) {
      var done = false;
      var t = later(function () {
        if (done) return;
        done = true;
        resolve({ ok: false, reason: "timeout" });
      }, ms);
      acc.then(function (v) {
        if (done) return;
        done = true;
        cancelLater(t);
        resolve(v);
      }, function () {
        if (done) return;
        done = true;
        cancelLater(t);
        resolve({ ok: false, reason: "upstream" });
      });
    });
  }

  /* Bounded queue: a hung task is forced to settle at eachMs so inflight always drops and the rest run. */
  function runQueue(tasks, max, eachMs) {
    max = max || MAX_INFLIGHT;
    eachMs = eachMs || FEED_MS;
    var i = 0, inflight = 0, settled = 0, results = new Array(tasks.length);
    return new Promise(function (resolve) {
      function pump() {
        while (inflight < max && i < tasks.length) {
          (function (idx) {
            inflight++;
            var finished = false;
            function end(v) {
              if (finished) return;
              finished = true;
              results[idx] = v;
              inflight--;
              settled++;
              if (settled >= tasks.length) resolve(results);
              else pump();
            }
            var t = later(function () { end({ ok: false, reason: "timeout" }); }, eachMs);
            Promise.resolve().then(function () { return tasks[idx](); }).then(function (v) {
              cancelLater(t); end(v);
            }, function () {
              cancelLater(t); end({ ok: false, reason: "upstream" });
            });
          })(i++);
        }
        if (tasks.length === 0) resolve(results);
      }
      pump();
    });
  }

  function loadFeed() {
    if (feedTimer) cancelLater(feedTimer);
    feedTimer = later(function () { finishFeed({ ok: false, reason: "timeout" }); }, FEED_MS);
    var series = uniqueSeries(ROLES).join(";");
    var browse = JOBS_API + "?source=usajobs&remote=true&n=50";
    var cats = JOBS_API + "?source=usajobs&remote=true&series=" + encodeURIComponent(series) + "&n=50";
    var tasks = [
      function () { return fetchJson(browse, FEED_MS); },
      function () { return fetchJson(cats, FEED_MS); }
    ];
    return runQueue(tasks, MAX_INFLIGHT, FEED_MS).then(function (parts) {
      finishFeed(mergeFeeds(parts));
      return FEED;
    }, function () {
      finishFeed({ ok: false, reason: "upstream" });
      return FEED;
    });
  }

  function bindFilters() {
    var chips = document.querySelectorAll(".remote-page .chip[data-filter]");
    chips.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var f = btn.getAttribute("data-filter");
        chips.forEach(function (c) {
          var on = c === btn;
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        renderGrid(f);
      });
    });
  }

  window.SR_REMOTE = {
    ROLES: ROLES,
    unavailableHtml: unavailableHtml,
    liveHtml: liveHtml,
    allRemoteHtml: allRemoteHtml,
    jobOf: jobOf,
    roleTitleTokens: roleTitleTokens,
    titleMatchesRole: titleMatchesRole,
    titleMatchesPhrase: titleMatchesPhrase,
    jobMatchesRole: jobMatchesRole,
    filterJobsForRole: filterJobsForRole,
    filterFeedToRoles: filterFeedToRoles,
    mergeFeeds: mergeFeeds,
    uniqueSeries: uniqueSeries,
    fetchJson: fetchJson,
    runQueue: runQueue,
    finishFeed: finishFeed,
    resetFeed: resetFeed,
    setFeedMs: setFeedMs,
    loadFeed: loadFeed,
    getFeed: function () { return FEED; },
    FEED_MS: FEED_MS
  };

  if (!document.getElementById("rj-grid") && !document.getElementById("rj-all")) return;
  bindFilters();
  renderGrid("all");
  loadFeed();
})();
