/* SkillReceipt live affiliate placements for approved programs only.
   Treehouse: web/software/data/UX learning steps only.
   LoopCV + JobCopilot: apply step of every roadmap (and the job-search tools article).
   NCLEXDeck: RN and LPN/LVN exam-prep steps and courses only.
   Scrum Alliance: sourced Scrum/agile/project/related-software roadmaps only.
   Amazon Associates (tag skillreceipt-20): optional Study resources on Amazon section
   on occupation, combined, and future-job roadmaps. Search links only unless a
   specific product URL has been verified. No prices, ratings, or endorsements.
   TCM Security: cybersecurity certifications and live classes, only on sourced-fit roadmaps.
   Jobscan (Impact) and Resumeble (Awin): resume and job-application surfaces only (apply step, openings page,
   resume builder, job-search-tools article). Jobscan checks a resume against a job description; Resumeble is a
   professional resume-writing service. rel="sponsored noopener"; "Paid link" tag from labelPaid via data-aff.
   Copy must stay factual: no results, income, prices, pass rates, or endorsements. */
(function () {
  var TREEHOUSE = "https://www.teamtreehouse.com?via=charly";
  var LOOPCV = "https://loopcv.pro?via=charly";
  var JOBCOPILOT = "https://jobcopilot.com/?linkId=lp_494205&sourceId=skillreceipt&tenantId=jobcopilot";
  var NCLEXDECK = "https://nclexdeck.com/?ref=charlybaker_58024a";
  var SOVRN_ML = "https://sovrn.co/1d9ovwo";
  var SCRUMALLIANCE = "https://ambassador.scrumalliance.org/7hBr6Q";
  var TCMSEC = "https://certifications.tcm-sec.com/?ref=368";
  /* v62: Jobscan (Impact) and Resumeble (Awin), approved programs. Resume / job-application surfaces only.
     Emptying a constant switches that program off everywhere (every builder below then returns ""). */
  var JOBSCAN_URL = "https://jobscanco.pxf.io/c/8312814/1552669/17722";   /* Impact tracking link for Jobscan (lands on jobscan.co) */
  var RESUMEBLE_URL = "https://www.awin1.com/cread.php?awinmid=81719&awinaffid=3166182"; /* Awin tracking link for Resumeble (merchant 81719) */
  /* Show the resume-tools tip at the end of the "apply" step on roadmaps and the openings page (only once a URL is set). */
  var RESUME_TOOLS_ON_APPLY = true;
  function okUrl(u) { return typeof u === "string" && /^https:\/\/[^\s"<>]+$/.test(u); }

  /* Official O*NET-SOC codes where Treehouse's catalog is a genuine fit. Do not
     broaden this to every Computer & Mathematical title (e.g. actuaries). */
  var TREEHOUSE_CODES = {
    "15-1251.00": 1, /* Computer Programmers */
    "15-1252.00": 1, /* Software Developers */
    "15-1253.00": 1, /* Software Quality Assurance Analysts and Testers */
    "15-1254.00": 1, /* Web Developers */
    "15-1255.00": 1, /* Web and Digital Interface Designers (UX/UI) */
    "15-1299.01": 1, /* Web Administrators */
    "15-2051.00": 1, /* Data Scientists */
    "15-2051.01": 1  /* Business Intelligence Analysts */
  };

  /* NCLEX-RN / NCLEX-PN prep only — not CNA, nursing instructors, or APRN titles
     whose current exam is not the NCLEX (NP, midwife, anesthetist). */
  var NCLEX_CODES = {
    "29-1141.00": 1, /* Registered Nurses */
    "29-1141.01": 1, /* Acute Care Nurses */
    "29-1141.02": 1, /* Advanced Practice Psychiatric Nurses (RN license / NCLEX-RN first) */
    "29-1141.03": 1, /* Critical Care Nurses */
    "29-1141.04": 1, /* Clinical Nurse Specialists */
    "29-2061.00": 1  /* Licensed Practical and Licensed Vocational Nurses */
  };

  /* Official O*NET-SOC codes where Scrum Alliance on-demand courses / CSM, CSPO,
     Advanced Scrum, and related agile credentials are a sourced fit. Do not
     broaden this to every software or management title. */
  var SCRUMALLIANCE_CODES = {
    "15-1299.09": 1, /* Information Technology Project Managers — CareerOneStop lists CSD, CSM, CSPO, CSP; O*NET titles include Scrum Master */
    "13-1082.00": 1, /* Project Management Specialists — project-manager occupation; Scrum Alliance catalog includes Scrum for Project Managers */
    "15-1252.00": 1, /* Software Developers — CareerOneStop already lists a Scrum (Scrum.org PSM) credential; CSD is the SA developer track */
    "15-1253.00": 1, /* Software Quality Assurance Analysts and Testers — same sourced Scrum practice */
    "15-1254.00": 1  /* Web Developers — same sourced Scrum practice */
  };

  /* One Sovrn Commerce partner link, Data Scientists only. Destination is
     Coursera’s Supervised Machine Learning: Regression and Classification.
     Do not reuse as a general Coursera affiliate_base. */
  var SOVRN_ML_CODES = {
    "15-2051.00": 1  /* Data Scientists */
  };


  /* Official O*NET-SOC codes where TCM Security certifications are a sourced fit.
     Practitioner cybersecurity and network occupations only — not physical security,
     help desk, or general IT management. */
  var TCM_CODES = {
    "15-1212.00": 1, /* Information Security Analysts */
    "15-1299.05": 1, /* Information Security Engineers */
    "15-1299.04": 1, /* Penetration Testers */
    "15-1299.06": 1, /* Digital Forensics Analysts */
    "15-1231.00": 1, /* Computer Network Support Specialists */
    "15-1241.00": 1, /* Computer Network Architects */
    "15-1244.00": 1  /* Network and Computer Systems Administrators */
  };
  var TCM_FEATURES = {
    "15-1212.00": "the Practical SOC Analyst Associate (PSAA), Practical SOC Analyst Professional (PSAP), and Practical Malware Research Professional (PMRP)",
    "15-1299.05": "the Practical SOC Analyst Associate (PSAA), Practical SOC Analyst Professional (PSAP), Practical Junior Penetration Tester (PJPT), Practical Network Penetration Tester (PNPT), and Practical Malware Research Professional (PMRP)",
    "15-1299.04": "the Practical Junior Penetration Tester (PJPT), Practical Network Penetration Tester (PNPT), Practical Web Pentest Associate (PWPA), Practical Web Pentest Professional (PWPP), and Practical Mobile Pentest Associate (PMPA)",
    "15-1299.06": "the Practical Malware Research Professional (PMRP) and Practical SOC Analyst Associate (PSAA)",
    "15-1231.00": "the Practical Junior Penetration Tester (PJPT) and Practical Network Penetration Tester (PNPT)",
    "15-1241.00": "the Practical Junior Penetration Tester (PJPT) and Practical Network Penetration Tester (PNPT)",
    "15-1244.00": "the Practical Junior Penetration Tester (PJPT) and Practical Network Penetration Tester (PNPT)"
  };
  function tcmFeature(codes) {
    var list = codes || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (TCM_FEATURES[c]) return TCM_FEATURES[c];
      if (TCM_FEATURES[c + ".00"]) return TCM_FEATURES[c + ".00"];
    }
    return "practical penetration testing, SOC, and related exams";
  }
  function tcmByline(codes) {
    var extra = (codes || []).some(function (c) { return c === "15-1299.04" || c === "15-1299.04.00"; })
      ? " TCM also offers other practical certifications, including IoT, AI, and OSINT exams, plus live classes."
      : "";
    return "Practical cybersecurity certifications from TCM Security, including " + tcmFeature(codes) + "." + extra +
      " These are optional credentials, not a requirement for the job. We do not list prices or outcomes; check TCM Security for current offerings.";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function affA(href, label, id, rel) {
    return '<a href="' + esc(href) + '" target="_blank" rel="' + (rel || "sponsored nofollow noopener noreferrer") + '" data-aff="' + esc(id) + '">' + label + "</a>";
  }
  function btn(href, label, id, rel) {
    return '<span class="aff-live-action">' + affA(href, label, id, rel).replace("<a ", '<a class="btn btn-sm" ') + "</span>";
  }
  /* Impact and Awin links: keep the referrer path simple, rel as requested (sponsored + noopener; labelPaid adds nofollow). */
  var REL_NET = "sponsored noopener";
  function inSet(map, c) {
    if (!c) return false;
    return !!(map[c] || map[c + ".00"]);
  }
  function anyIn(map, codes) {
    return (codes || []).some(function (c) { return inSet(map, c); });
  }


  var AMAZON_TAG = "skillreceipt-20";
  var AMAZON_DISCLOSE = "As an Amazon Associate I earn from qualifying purchases.";

  function amazonSearchUrl(query) {
    return "https://www.amazon.com/s?k=" + encodeURIComponent(query).replace(/%20/g, "+") + "&tag=" + AMAZON_TAG;
  }
  function amazonNorm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function skipCert(c) {
    var name = (c && c.n) || "";
    var t = name + " " + ((c && c.a) || "");
    if (/workforce training|driver'?s license|learner'?s permit|background check|high school diploma|\bged\b|on-the-job|provided by your employer|birth certificate|food handler card|certificate of added qualifications/i.test(t)) return true;
    if (/[;:]/.test(name)) return true;
    if (name.length > 72 && !(c.a && /^[A-Za-z0-9+]{2,12}$/.test(c.a))) return true;
    return false;
  }
  function certIsStrong(c, query) {
    var blob = ((c.n || "") + " " + (c.a || "") + " " + (query || ""));
    return /NCLEX|CompTIA|\bCCNA\b|\bCCNP\b|\bCISSP\b|\bCISA\b|\bCEH\b|AWS Certified|Azure |\bPMP\b|CPA exam|\bCDL\b|CNA study|EMT study|Praxis|real estate exam|ServSafe|OSHA 10|OSHA 30|\bPHR\b|\bSHRM\b|FE exam|PE exam|CFA study|Series 7|\bPTCE\b|\bExCPT\b|phlebotomy|\bNASM\b|\bCSCS\b|cosmetology|electrician exam|plumbing exam|HVAC exam|welding certification|\bISTQB\b|\bASE\b/i.test(blob);
  }
  function certSearch(c) {
    if (!c) return "";
    var blob = ((c.n || "") + " " + (c.a || "")).replace(/\s+/g, " ").trim();
    var pairs = [
      [/NCLEX-?\s*RN|NCLEX®?\s*RN/i, "NCLEX-RN study guide"],
      [/NCLEX-?\s*PN|NCLEX®?\s*PN/i, "NCLEX-PN study guide"],
      [/CompTIA\s*A\+|ITF\+|Tech\+|Network\+|Security\+|CySA\+|PenTest\+|Cloud\+|Linux\+|Server\+|Project\+/i, null],
      [/\bCCNA\b|Cisco Certified Network Associate/i, "CCNA study guide"],
      [/\bCISSP\b/i, "CISSP study guide"],
      [/\bCISA\b|Certified Information Systems Auditor/i, "CISA study guide"],
      [/\bCEH\b|Certified Ethical Hacker/i, "CEH study guide"],
      [/AWS Certified/i, null],
      [/Microsoft Certified|Azure (Administrator|Fundamentals|Developer)/i, null],
      [/\bPMP\b|Project Management Professional/i, "PMP study guide"],
      [/Certified Public Accountant|\bCPA exam\b|\bCPA\b/i, "CPA exam study guide"],
      [/\bCDL\b|commercial driver/i, "CDL study guide"],
      [/\bCNA\b|Certified Nursing Assistant|Nurse Aide/i, "CNA study guide"],
      [/\bEMT\b|Emergency Medical Technician/i, "EMT study guide"],
      [/Praxis/i, "Praxis study guide"],
      [/real estate (sales?person|broker|exam|license)/i, "real estate exam study guide"],
      [/\bServSafe\b/i, "ServSafe study guide"],
      [/OSHA\s*10/i, "OSHA 10 study guide"],
      [/OSHA\s*30/i, "OSHA 30 study guide"],
      [/\bPHR\b|Professional in Human Resources/i, "PHR study guide"],
      [/\bSHRM\b/i, "SHRM study guide"],
      [/Fundamentals of Engineering|\bFE exam\b/i, "FE exam study guide"],
      [/Professional Engineer|\bPE exam\b/i, "PE exam study guide"],
      [/\bCFA\b|Chartered Financial Analyst/i, "CFA study guide"],
      [/Series 7/i, "Series 7 study guide"],
      [/pharmacy technician|\bPTCE\b|\bExCPT\b/i, "pharmacy technician study guide"],
      [/phlebotomy/i, "phlebotomy study guide"],
      [/Medical Assistant/i, "medical assistant study guide"],
      [/\bNASM\b/i, "NASM study guide"],
      [/\bCSCS\b/i, "CSCS study guide"],
      [/cosmetology/i, "cosmetology exam study guide"],
      [/electrician|electrical licensing|journeyman electrician/i, "electrician exam study guide"],
      [/plumb(er|ing)/i, "plumbing exam study guide"],
      [/\bHVAC\b/i, "HVAC exam study guide"],
      [/welding/i, "welding certification study guide"]
    ];
    var i, m, q;
    for (i = 0; i < pairs.length; i++) {
      m = pairs[i][0].exec(blob);
      if (!m) continue;
      if (pairs[i][1]) return pairs[i][1];
      if (/CompTIA/i.test(blob)) {
        if (/A\+/i.test(blob)) return "CompTIA A+ study guide";
        if (/Network\+/i.test(blob)) return "CompTIA Network+ study guide";
        if (/Security\+/i.test(blob)) return "CompTIA Security+ study guide";
        if (/CySA\+/i.test(blob)) return "CompTIA CySA+ study guide";
        if (/PenTest\+/i.test(blob)) return "CompTIA PenTest+ study guide";
        if (/Linux\+/i.test(blob)) return "CompTIA Linux+ study guide";
        if (/Cloud\+/i.test(blob)) return "CompTIA Cloud+ study guide";
        if (/Project\+/i.test(blob)) return "CompTIA Project+ study guide";
        if (/ITF\+|Tech\+/i.test(blob)) return "CompTIA ITF+ study guide";
      }
      if (/AWS Certified/i.test(blob)) {
        q = (c.n || blob).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
        return q + " study guide";
      }
      if (/Microsoft Certified|Azure /i.test(blob)) {
        q = (c.n || blob).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
        if (q.length > 52) q = q.slice(0, 49).replace(/\s+\S*$/, "");
        return q + " study guide";
      }
    }
    if (c.a && /^[A-Za-z0-9+]{2,12}$/.test(c.a)) return c.a + " study guide";
    q = (c.n || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
    if (q.length > 48) q = q.slice(0, 45).replace(/\s+\S*$/, "");
    return q ? q + " study guide" : "";
  }
  function flattenCerts(certs) {
    if (!certs) return [];
    if (Object.prototype.toString.call(certs) === "[object Array]") return certs.filter(Boolean);
    return [].concat(certs.r || [], certs.s || [], certs.c || [], certs.h || []).filter(Boolean);
  }
  function shortTitle(title) {
    var t = String(title || "");
    t = t.replace(/, Except [^,]+/g, "");
    t = t.replace(/, All Other$/g, "");
    t = t.replace(/, General$/g, "");
    t = t.replace(/, Postsecondary$/g, "");
    t = t.replace(/, Kindergarten through Secondary$/g, "");
    t = t.replace(/, Including [^,]+/g, "");
    t = t.replace(/\s*--\s*/g, " ");
    t = t.replace(/\s+/g, " ").trim();
    if (t.length > 56 && t.indexOf(",") > 15) t = t.slice(0, t.indexOf(",")).trim();
    return t;
  }
  function isHelperTitle(title) {
    return /helpers?(?:\s|\-|,)|aide[s]?\b/i.test(String(title || "")) && /electric|plumb|pipefit|carpenter|construction|roofer|mason/i.test(String(title || ""));
  }
  function onlyLpn(codes) {
    var list = codes || [];
    return list.indexOf("29-2061.00") >= 0 && !list.some(function (c) { return c !== "29-2061.00" && inSet(NCLEX_CODES, c); });
  }
  function fieldExtras(title, codes) {
    var t = title || "";
    if ((codes || []).some(function (c) { return inSet(NCLEX_CODES, c); })) {
      if (inSet(NCLEX_CODES, "29-2061.00") && (codes || []).indexOf("29-2061.00") >= 0 && !(codes || []).some(function (c) { return c !== "29-2061.00" && inSet(NCLEX_CODES, c); })) {
        return ["NCLEX-PN study guide", "LPN textbook"];
      }
      return ["NCLEX-RN study guide", "nursing fundamentals textbook"];
    }
    if (isHelperTitle(t)) return [];
    var rules = [
      [/software developers?|computer programmers?/i, ["software engineering books", "Python programming books"]],
      [/computer systems analysts?/i, ["systems analyst books", "SQL textbooks"]],
      [/computer user support|information technology specialists?|IT support/i, ["CompTIA A+ study guide", "IT support books"]],
      [/network and computer systems administrators?|computer network/i, ["CompTIA Network+ study guide", "network administration books"]],
      [/information security analysts?|cybersecurity/i, ["CompTIA Security+ study guide", "cybersecurity books"]],
      [/web developers?/i, ["HTML CSS JavaScript books", "web development books"]],
      [/web and digital interface|digital interface designers?/i, ["UX design books", "UI design books"]],
      [/web administrators?/i, ["web administration books", "Linux administration books"]],
      [/software quality|quality assurance analysts?/i, ["software testing books", "ISTQB study guide"]],
      [/data scientists?/i, ["data science books", "Python for data science books"]],
      [/business intelligence/i, ["business intelligence books", "SQL textbooks"]],
      [/heavy and tractor-trailer|tractor trailer|truck drivers?/i, ["CDL study guide", "CDL practice tests"]],
      [/electricians?\b/i, ["electrician exam study guide", "NEC handbook"]],
      [/elementary school teachers?|kindergarten teachers?|middle school teachers?|secondary school teachers?|high school teachers?/i, ["Praxis study guide", "classroom teaching books"]],
      [/real estate (brokers?|sales|agents?)/i, ["real estate exam study guide", "real estate principles books"]],
      [/nursing assistants?|orderlies/i, ["CNA study guide", "nursing assistant textbook"]],
      [/licensed practical|licensed vocational/i, ["NCLEX-PN study guide", "LPN textbook"]],
      [/pharmacy technicians?/i, ["pharmacy technician study guide", "pharmacy technician textbooks"]],
      [/lawyers?$/i, ["bar exam study guide", "law textbooks"]],
      [/accountants and auditors/i, ["CPA exam study guide", "accounting textbooks"]],
      [/automotive service technicians?|automotive mechanics?/i, ["ASE study guide", "automotive repair books"]],
      [/police and sheriff/i, ["police exam study guide", "criminal justice textbooks"]],
      [/bartenders?/i, ["bartending book", "mixology books"]],
      [/cosmetolog/i, ["cosmetology exam study guide", "cosmetology textbooks"]],
      [/plumb(er|ing)/i, ["plumbing exam study guide", "plumbing handbook"]]
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][0].test(t)) return rules[i][1];
    }
    return [];
  }
  function fallbackBook(title, group) {
    var t = shortTitle(title);
    if (!t) return "";
    var g = String(group || "").slice(0, 2);
    if (g === "15") return t + " books";
    if (g === "29" || g === "19") return t + " textbook";
    if (g === "31" || g === "33" || g === "53") return t + " study guide";
    if (g === "35" || g === "39" || g === "27") return t + " book";
    if (g === "47") return t + " exam study guide";
    if (g === "55") return "military to civilian career books";
    if (g === "25") return t + " books";
    return t + " handbook";
  }
  function wantsLaptop(title, codes, group) {
    if ((codes || []).some(function (c) { return /^15-/.test(c) || /^11-3021/.test(c); })) return true;
    if (String(group || "") === "15") return true;
    return /software|programmer|web develop|web admin|data scien|business intelligence|computer |cyber|information security|information technology|machine learning|digital interface|database admin|statistician|web and digital/i.test(title || "");
  }
  function itemLabel(q) {
    if (/handbook$/i.test(q)) return q.replace(/handbook$/i, "handbooks") + " on Amazon";
    if (/textbook$/i.test(q)) return q.replace(/textbook$/i, "textbooks") + " on Amazon";
    if (/books$/i.test(q)) return q + " on Amazon";
    if (/study guide$/i.test(q)) return q.replace(/study guide$/i, "study guides") + " on Amazon";
    if (/practice tests$/i.test(q)) return q + " on Amazon";
    return q + " on Amazon";
  }
  function amazonItems(opts) {
    opts = opts || {};
    var title = opts.title || "";
    var codes = opts.codes || [];
    var group = opts.group || ((codes[0] || "").slice(0, 2));
    var items = [];
    var seen = {};
    function add(query, label) {
      var k = amazonNorm(query);
      if (!k || seen[k] || items.length >= 4) return false;
      seen[k] = 1;
      items.push({ query: query, label: label || itemLabel(query) });
      return true;
    }
    /* Field books and well-known exam guides first, then at most one strong certification search. */
    fieldExtras(title, codes).forEach(function (q) { add(q, itemLabel(q)); });
    if (items.length < 2) {
      var fb = fallbackBook(title, group);
      if (fb) add(fb, itemLabel(fb));
    }
    if (items.length < 2) {
      var t2 = shortTitle(title);
      var used = items.map(function (it) { var m = /(handbooks?|study guides?|textbooks?|books|book|practice tests)$/i.exec(it.query); return m ? m[1].toLowerCase() : ""; }).join(" ");
      var opts = group === "29" || group === "19" ? [t2 + " study guide", t2 + " handbook"] : [t2 + " handbook", t2 + " textbook", t2 + " book", t2 + " study guide"];
      for (var i = 0; i < opts.length && items.length < 2; i++) {
        var suf = (/(handbook|study guide|textbook|book)$/i.exec(opts[i]) || [])[1] || "";
        if (suf && used.indexOf(suf.toLowerCase()) >= 0) continue;
        add(opts[i], itemLabel(opts[i]));
      }
    }
    var lpnOnly = onlyLpn(codes);
    var addedCert = 0;
    flattenCerts(opts.certs).forEach(function (c) {
      if (addedCert >= 1 || items.length >= 3) return;
      if (skipCert(c)) return;
      var q = certSearch(c);
      if (!q || !certIsStrong(c, q)) return;
      if (lpnOnly && /NCLEX-RN/i.test(q)) return;
      if (!lpnOnly && (codes || []).some(function (code) { return inSet(NCLEX_CODES, code); }) && /NCLEX-PN/i.test(q)) return;
      if (add(q, itemLabel(q))) addedCert += 1;
    });

    if (wantsLaptop(title, codes, group)) {
      if (items.length >= 4) items.pop();
      add("laptops for students", "Laptops for students and coding on Amazon");
    }
    return items.slice(0, 4);
  }
  function amazonSection(opts) {
    var items = amazonItems(opts);
    if (!items.length) return "";
    var links = items.map(function (it) {
      return '<span class="aff-live-action">' + affA(amazonSearchUrl(it.query), esc(it.label), "amazon").replace("<a ", '<a class="btn btn-sm" ') + "</span>";
    }).join("");
    return '<div class="aff-live-tip aff-amazon-box" id="amazon-resources" role="note">' +
      "<p><strong>Study resources on Amazon</strong></p>" +
      "<p>Optional books and study guides related to this path. These are Amazon search links, not reviews or product recommendations. We do not list prices or ratings, and none of these is required for the job.</p>" +
      '<p class="aff-live-actions">' + links + "</p>" +
      "<p class=\"aff-amazon-disclose\">" + AMAZON_DISCLOSE + "</p></div>";
  }

  window.SR_AFF_LIVE = {
    amazonTag: AMAZON_TAG,
    amazonDisclose: AMAZON_DISCLOSE,
    amazonSearchUrl: amazonSearchUrl,
    amazonItems: amazonItems,
    amazonSection: amazonSection,

    treehouseUrl: TREEHOUSE,
    loopcvUrl: LOOPCV,
    jobcopilotUrl: JOBCOPILOT,
    nclexdeckUrl: NCLEXDECK,
    scrumAllianceUrl: SCRUMALLIANCE,
    tcmUrl: TCMSEC,
    treehouseFits: function (c) { return inSet(TREEHOUSE_CODES, c); },
    treehouseFitsAny: function (codes) { return anyIn(TREEHOUSE_CODES, codes); },
    nclexFits: function (c) { return inSet(NCLEX_CODES, c); },
    nclexFitsAny: function (codes) { return anyIn(NCLEX_CODES, codes); },
    scrumAllianceFits: function (c) { return inSet(SCRUMALLIANCE_CODES, c); },
    scrumAllianceFitsAny: function (codes) { return anyIn(SCRUMALLIANCE_CODES, codes); },
    tcmFits: function (c) { return inSet(TCM_CODES, c); },
    tcmFitsAny: function (codes) { return anyIn(TCM_CODES, codes); },
    isScrumAllianceCert: function (c) { return !!(c && c.o === "Scrum Alliance"); },
    treehouseTip: function () {
      return '<div class="aff-live-tip" role="note"><p><strong>Optional learning:</strong> Treehouse offers online courses in web development, Python, JavaScript, data, and UX. It is not required for this job. Check Treehouse for current offerings; we do not list prices or outcomes here.</p>' +
        '<p class="aff-live-actions">' + btn(TREEHOUSE, "Explore Treehouse courses", "treehouse") + "</p></div>";
    },
    treehouseCard: function () {
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Online courses · optional</p>' +
        "<h3>Treehouse</h3>" +
        '<p class="course-by">Online courses in web development, Python, JavaScript, data, and UX. This is an optional learning option, not a requirement for the job. We do not list prices or outcomes; check Treehouse for current offerings.</p>' +
        '<div class="course-actions">' + btn(TREEHOUSE, "Explore Treehouse courses", "treehouse") + "</div></div>";
    },
    scrumAllianceTip: function () {
      return '<div class="aff-live-tip" role="note"><p><strong>Optional learning:</strong> Scrum Alliance offers on-demand courses and certifications, including Certified ScrumMaster (CSM), Certified Scrum Product Owner (CSPO), and related agile credentials. These are not required for this job. Check Scrum Alliance for current offerings; we do not list prices or outcomes here.</p>' +
        '<p class="aff-live-actions">' + btn(SCRUMALLIANCE, "Explore Scrum Alliance courses", "scrumalliance") + "</p></div>";
    },
    scrumAllianceCard: function () {
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Online courses · optional</p>' +
        "<h3>Scrum Alliance</h3>" +
        '<p class="course-by">On-demand Scrum and agile courses and certifications, including Certified ScrumMaster (CSM) and Certified Scrum Product Owner (CSPO). This is an optional learning option, not a requirement for the job. We do not list prices or outcomes; check Scrum Alliance for current offerings.</p>' +
        '<div class="course-actions">' + btn(SCRUMALLIANCE, "Explore Scrum Alliance courses", "scrumalliance") + "</div></div>";
    },
    scrumAllianceCertBtn: function () {
      return btn(SCRUMALLIANCE, "Explore Scrum Alliance courses", "scrumalliance").replace('class="btn btn-sm"', 'class="btn btn-ghost btn-sm"');
    },
    nclexTip: function () {
      return '<div class="aff-live-tip" role="note"><p><strong>Optional exam prep:</strong> NCLEXDeck offers NCLEX-RN and NCLEX-PN prep. It is not required by a board of nursing, and we do not list prices or pass rates; check NCLEXDeck for current offerings.</p>' +
        '<p class="aff-live-actions">' + btn(NCLEXDECK, "Explore NCLEXDeck", "nclexdeck") + "</p></div>";
    },
    nclexCard: function () {
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Exam prep · optional</p>' +
        "<h3>NCLEXDeck</h3>" +
        '<p class="course-by">NCLEX-RN and NCLEX-PN prep. This is an optional study option, not a requirement of any board of nursing. We do not list prices or pass rates; check NCLEXDeck for current offerings.</p>' +
        '<div class="course-actions">' + btn(NCLEXDECK, "Explore NCLEXDeck", "nclexdeck") + "</div></div>";
    },
    applyToolsTip: function () {
      return '<div class="aff-live-tip" role="note"><p><strong>Optional tools:</strong> LoopCV and JobCopilot can help automate job applications. They do not guarantee interviews or offers, and you are responsible for anything submitted in your name.</p>' +
        '<p class="aff-live-actions">' + btn(LOOPCV, "Visit LoopCV", "loopcv") + btn(JOBCOPILOT, "Visit JobCopilot", "jobcopilot") + "</p></div>" +
        (RESUME_TOOLS_ON_APPLY ? this.resumeToolsTip() : ""); /* v62 hook: "" until a Jobscan/Resumeble URL is set */
    },
    /* Keep a single combined tip; loopcvTip remains as an alias for older calls. */
    loopcvTip: function () { return this.applyToolsTip(); },

    tcmTip: function (codes) {
      return '<div class="aff-live-tip" role="note"><p><strong>Optional learning:</strong> TCM Security offers practical cybersecurity certifications, including ' + esc(tcmFeature(codes)) + '. They are not required for this job. Check TCM Security for current offerings; we do not list prices or outcomes here.</p>' +
        '<p class="aff-live-actions">' + btn(TCMSEC, "Explore TCM Security certifications", "tcm") + "</p></div>";
    },
    tcmCard: function (codes) {
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Certifications · optional</p>' +
        "<h3>TCM Security certifications</h3>" +
        '<p class="course-by">' + esc(tcmByline(codes)) + "</p>" +
        '<div class="course-actions">' + btn(TCMSEC, "Explore TCM Security certifications", "tcm") + "</div></div>";
    },
    sovrnMlCard: function () {
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Partner pick · optional</p>' +
        "<h3>Supervised Machine Learning: Regression and Classification</h3>" +
        '<p class="course-by">Stanford Online &amp; DeepLearning.AI (on Coursera). This is an optional course, not a requirement for the job. This is a partner link; SkillReceipt may earn a commission at no extra cost to you. We do not list prices or outcomes; check Coursera for current offerings.</p>' +
        '<div class="course-actions">' + btn(SOVRN_ML, "View this Coursera course", "coursera") + "</div></div>";
    },
    /* ---- v62: Jobscan (Impact) and Resumeble (Awin). Same pattern as tcmCard/applyToolsTip. No prices, no outcomes, no promises. ---- */
    jobscanUrl: JOBSCAN_URL,
    resumebleUrl: RESUMEBLE_URL,
    resumeToolsLive: function () { return okUrl(JOBSCAN_URL) || okUrl(RESUMEBLE_URL); },
    jobscanCard: function () {
      if (!okUrl(JOBSCAN_URL)) return "";
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Resume tool · optional</p>' +
        "<h3>Jobscan</h3>" +
        '<p class="course-by">Compares your resume with a specific job description and shows which keywords and skills it mentions. This is an optional tool, not a requirement for any job. We do not list prices or outcomes; check Jobscan for current offerings.</p>' +
        '<div class="course-actions">' + btn(JOBSCAN_URL, "Visit Jobscan", "jobscan", REL_NET) + "</div></div>";
    },
    resumebleCard: function () {
      if (!okUrl(RESUMEBLE_URL)) return "";
      return '<div class="course-card aff-live-card">' +
        '<p class="course-kind">Resume service · optional</p>' +
        "<h3>Resumeble</h3>" +
        '<p class="course-by">A professional resume-writing service, where a human writer prepares your resume. This is an optional service, not a requirement for any job. We do not list prices or outcomes; check Resumeble for current offerings.</p>' +
        '<div class="course-actions">' + btn(RESUMEBLE_URL, "Visit Resumeble", "resumeble", REL_NET) + "</div></div>";
    },
    resumeToolsTip: function () {
      var j = okUrl(JOBSCAN_URL), r = okUrl(RESUMEBLE_URL);
      if (!j && !r) return "";
      var txt = j && r ? "Jobscan compares a resume with a job description; Resumeble is a professional resume-writing service."
        : j ? "Jobscan compares a resume with a job description." : "Resumeble is a professional resume-writing service.";
      return '<div class="aff-live-tip" role="note"><p><strong>Optional resume help:</strong> ' + txt + ' Neither is required for any job, and neither guarantees interviews or offers. We do not list prices or outcomes; check each site for current offerings.</p>' +
        '<p class="aff-live-actions">' + (j ? btn(JOBSCAN_URL, "Visit Jobscan", "jobscan", REL_NET) : "") + (r ? btn(RESUMEBLE_URL, "Visit Resumeble", "resumeble", REL_NET) : "") + "</p></div>";
    },
    mountResumeTools: function (el) {
      if (!el || el.getAttribute("data-aff-mounted")) return;
      el.setAttribute("data-aff-mounted", "1");
      el.innerHTML = this.resumeToolsTip();
      if (el.innerHTML && window.SR9_LABEL_PAID) SR9_LABEL_PAID(el);
    },
    liveCards: function (codes) {
      var html = "";
      if (anyIn(TREEHOUSE_CODES, codes)) html += this.treehouseCard();
      if (anyIn(NCLEX_CODES, codes)) html += this.nclexCard();
      if (anyIn(SCRUMALLIANCE_CODES, codes)) html += this.scrumAllianceCard();
      if (anyIn(SOVRN_ML_CODES, codes)) html += this.sovrnMlCard();
      if (anyIn(TCM_CODES, codes)) html += this.tcmCard(codes);
      return html;
    },
    mountApplyTools: function (el) {
      if (!el || el.getAttribute("data-aff-mounted")) return;
      el.setAttribute("data-aff-mounted", "1");
      el.innerHTML = this.applyToolsTip();
      if (window.SR9_LABEL_PAID) SR9_LABEL_PAID(el);
    },
    mountMarked: function () {
      var self = this;
      document.querySelectorAll('[data-aff-live="apply-tools"]').forEach(function (el) {
        self.mountApplyTools(el);
      });
      document.querySelectorAll('[data-aff-live="resume-tools"]').forEach(function (el) {
        self.mountResumeTools(el);
      });
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { window.SR_AFF_LIVE.mountMarked(); });
  } else {
    window.SR_AFF_LIVE.mountMarked();
  }
})();
