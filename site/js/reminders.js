/* SkillReceipt Renewal Radar: License & Certification Expiration Reminders
   Covers everyday personal/recreational licenses (driver's, fishing, hunting, boating, CDL, passport, etc.),
   state occupational licenses (from SR_JOBS), and 2,750+ certifications (from SR_CERTS).
   Stores reminders locally in localStorage (v36: calendar-file reminders only; nothing is sent by SMS or email) and
   generates downloadable .ics calendar files with VALARM alerts for every chosen lead time. */
(function () {
  var LS_KEY = "sr_reminders_v1";

  /* Curated catalog of universal licenses & high-frequency credentials with typical renewal cycles.
     Always labeled as a typical cycle to verify with the issuing agency. */
  var COMMON = [
    { id: "c-dl", n: "Driver's License (State DMV)", o: "State Department of Motor Vehicles", cat: "Driving & ID", cycle: 60, note: "Typical cycle ~5 yrs (varies 4–8 yrs by state — check your DMV)" },
    { id: "c-realid", n: "REAL ID / Enhanced Driver's License", o: "State DMV", cat: "Driving & ID", cycle: 60, note: "Typical cycle ~5 yrs (varies by state — check your DMV)" },
    { id: "c-cdl", n: "Commercial Driver's License (CDL Class A / B / C)", o: "State DMV / FMCSA", cat: "Driving & ID", cycle: 60, note: "Typical cycle ~5 yrs (varies by state; Hazmat HME & medical card differ)" },
    { id: "c-dotmed", n: "DOT Medical Examiner's Certificate (CDL Medical Card)", o: "FMCSA Certified Medical Examiner", cat: "Driving & ID", cycle: 24, note: "Typical maximum cycle 24 months (shorter if medically restricted — verify with examiner)" },
    { id: "c-hazmat", n: "CDL Hazardous Materials Endorsement (HME / TSA Threat Assessment)", o: "TSA / State DMV", cat: "Driving & ID", cycle: 60, note: "Typical cycle 5 years (verify with TSA & your state DMV)" },
    { id: "c-moto", n: "Motorcycle License / Endorsement", o: "State DMV", cat: "Driving & ID", cycle: 60, note: "Typical cycle ~5 yrs with state driver's license (verify with your DMV)" },
    { id: "c-vehreg", n: "Vehicle Registration & License Plate Tabs", o: "State DMV", cat: "Driving & ID", cycle: 12, note: "Typical cycle 1 year (some states offer 2-year renewal — check your DMV)" },
    { id: "c-fish", n: "State Fishing License (Freshwater / Saltwater)", o: "State Wildlife / Fish & Game Agency", cat: "Fishing, Hunting & Boating", cycle: 12, note: "Typical cycle 1 year (season or 365-day depending on state — verify with issuer)" },
    { id: "c-hunt", n: "State Hunting License & Big Game Tags", o: "State Wildlife / Fish & Game Agency", cat: "Fishing, Hunting & Boating", cycle: 12, note: "Typical cycle 1 year (verify season dates with your state agency)" },
    { id: "c-combo", n: "Combined Hunting & Fishing Sportsman License", o: "State Wildlife / Fish & Game Agency", cat: "Fishing, Hunting & Boating", cycle: 12, note: "Typical cycle 1 year (verify with your state wildlife agency)" },
    { id: "c-boatreg", n: "Boat / Watercraft Registration", o: "State Boating / DMV / Wildlife Agency", cat: "Fishing, Hunting & Boating", cycle: 12, note: "Typical cycle 1–3 years depending on state (default 1 yr — verify with issuer)" },
    { id: "c-boater", n: "Boating Safety Card / Vessel Operator License", o: "State Boating Authority / NASBLA", cat: "Fishing, Hunting & Boating", cycle: 60, note: "Many states issue lifetime cards while some commercial/rental permits renew — check your state" },
    { id: "c-uscg", n: "USCG Captain's License (Merchant Mariner Credential / OUPV)", o: "U.S. Coast Guard National Maritime Center", cat: "Fishing, Hunting & Boating", cycle: 60, note: "Typical cycle 5 years (verify with USCG NMC)" },
    { id: "c-ccw", n: "Concealed Carry Permit / Firearms License (CCW)", o: "State / County Licensing Authority", cat: "Personal & Government ID", cycle: 60, note: "Typical cycle 4–5 years (varies by state — verify with issuing authority)" },
    { id: "c-pass", n: "U.S. Passport Book / Card (Adult)", o: "U.S. Department of State", cat: "Personal & Government ID", cycle: 120, note: "Typical adult cycle 10 years (5 years for minors under 16 — check travel.state.gov)" },
    { id: "c-ge", n: "Global Entry / TSA PreCheck / NEXUS", o: "U.S. CBP / TSA", cat: "Personal & Government ID", cycle: 60, note: "Typical cycle 5 years (verify in your Trusted Traveler Program portal)" },
    { id: "c-twic", n: "TWIC Card (Transportation Worker Identification Credential)", o: "TSA", cat: "Driving & ID", cycle: 60, note: "Typical cycle 5 years (verify with TSA)" },
    { id: "c-part107", n: "FAA Remote Pilot Certificate (Part 107 Drone License)", o: "Federal Aviation Administration", cat: "Aviation & Maritime", cycle: 24, note: "Typical recurrent training cycle 24 calendar months (verify with FAA)" },
    { id: "c-drone", n: "FAA Drone / UAS Registration", o: "FAA DroneZone", cat: "Aviation & Maritime", cycle: 36, note: "Typical cycle 3 years (verify in FAA DroneZone)" },
    { id: "c-pilotmed", n: "FAA Pilot Medical Certificate", o: "FAA Aviation Medical Examiner", cat: "Aviation & Maritime", cycle: 12, note: "Typical cycle 6–60 months depending on class & age (verify with FAA)" },
    { id: "c-fcc", n: "Amateur Radio (Ham) License / FCC Commercial License", o: "Federal Communications Commission", cat: "Personal & Government ID", cycle: 120, note: "Typical cycle 10 years (verify in FCC ULS)" },
    { id: "c-rn", n: "Registered Nurse (RN) / LPN State License", o: "State Board of Nursing", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (varies 1–3 years by state — check your Board of Nursing)" },
    { id: "c-np", n: "Nurse Practitioner (APRN / NP) License & Certification", o: "State Board of Nursing / AANP / ANCC", cat: "Healthcare & Medical", cycle: 60, note: "National cert typically 5 years; state APRN license typically 2 years — verify both" },
    { id: "c-cpr", n: "CPR / AED / Basic Life Support (BLS) Card", o: "American Heart Association / Red Cross", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify expiration month on your card)" },
    { id: "c-acls", n: "ACLS / PALS Certification", o: "American Heart Association", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify on your AHA eCard)" },
    { id: "c-emt", n: "EMT / Paramedic (NREMT & State EMS License)", o: "NREMT / State EMS Office", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify NREMT & state dates)" },
    { id: "c-cpht", n: "Pharmacy Technician Certification (CPhT) & State Registration", o: "PTCB / State Board of Pharmacy", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify with PTCB & state board)" },
    { id: "c-cna", n: "Certified Nursing Assistant (CNA) Registry Renewal", o: "State Nurse Aide Registry", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify with your state registry)" },
    { id: "c-lcsw", n: "Licensed Clinical Social Worker / Counselor (LCSW / LPC)", o: "State Behavioral Health Board", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 2 years (verify CEU deadlines with your state board)" },
    { id: "c-vet", n: "Veterinary Technician / Veterinarian State License", o: "State Veterinary Medical Board", cat: "Healthcare & Medical", cycle: 24, note: "Typical cycle 1–2 years (verify with your state board)" },
    { id: "c-re", n: "Real Estate Salesperson / Broker License", o: "State Real Estate Commission", cat: "Real Estate, Finance & Legal", cycle: 24, note: "Typical cycle 2 years (varies 1–4 years by state — check your commission)" },
    { id: "c-mlo", n: "Mortgage Loan Originator (MLO / NMLS) License", o: "NMLS / State Regulator", cat: "Real Estate, Finance & Legal", cycle: 12, note: "Typical annual renewal window Nov 1 – Dec 31 (verify in NMLS)" },
    { id: "c-cpa", n: "CPA (Certified Public Accountant) License", o: "State Board of Accountancy", cat: "Real Estate, Finance & Legal", cycle: 24, note: "Typical cycle 1–3 years (default 2 yrs — check your state board & CPE rules)" },
    { id: "c-ea", n: "Enrolled Agent (EA) Credential", o: "IRS Office of Enrollment", cat: "Real Estate, Finance & Legal", cycle: 36, note: "Typical 3-year enrollment cycle based on SSN ending (verify with IRS)" },
    { id: "c-ptin", n: "IRS PTIN (Preparer Tax Identification Number)", o: "Internal Revenue Service", cat: "Real Estate, Finance & Legal", cycle: 12, note: "Annual renewal by Dec 31 each year (verify on IRS.gov)" },
    { id: "c-ins", n: "Insurance Producer / Adjuster License", o: "State Department of Insurance", cat: "Real Estate, Finance & Legal", cycle: 24, note: "Typical cycle 2 years (verify CE credits & birth-month rule with your state)" },
    { id: "c-notary", n: "Notary Public Commission & Bond", o: "State Secretary of State", cat: "Real Estate, Finance & Legal", cycle: 48, note: "Typical cycle 4 years (varies 2–10 years by state — verify with your state)" },
    { id: "c-bar", n: "State Bar License / Attorney Registration", o: "State Supreme Court / State Bar", cat: "Real Estate, Finance & Legal", cycle: 12, note: "Typical annual registration + CLE cycle (verify with your state bar)" },
    { id: "c-elec", n: "Licensed Electrician (Journeyman / Master)", o: "State Electrical Board / Municipality", cat: "Skilled Trades & Safety", cycle: 24, note: "Typical cycle 1–3 years (default 2 yrs — verify with your licensing board)" },
    { id: "c-plumb", n: "Licensed Plumber (Journeyman / Master)", o: "State Plumbing Board / Municipality", cat: "Skilled Trades & Safety", cycle: 24, note: "Typical cycle 1–3 years (default 2 yrs — verify with your licensing board)" },
    { id: "c-hvac", n: "HVAC Contractor / Technician State License", o: "State Contractor / Mechanical Board", cat: "Skilled Trades & Safety", cycle: 24, note: "Typical cycle 1–2 years (verify with your state board; EPA 608 does not expire)" },
    { id: "c-gc", n: "General Contractor / Home Improvement License", o: "State Contractors Board", cat: "Skilled Trades & Safety", cycle: 24, note: "Typical cycle 2 years (verify bond/insurance & renewal with your state board)" },
    { id: "c-fork", n: "Forklift / Powered Industrial Truck Evaluation", o: "Employer / OSHA 29 CFR 1910.178", cat: "Skilled Trades & Safety", cycle: 36, note: "OSHA requires operator performance evaluation at least once every 3 years" },
    { id: "c-osha", n: "OSHA 10 / OSHA 30 Refresher (Local / Employer Requirement)", o: "OSHA / Local Building Dept (e.g. NYC SST)", cat: "Skilled Trades & Safety", cycle: 60, note: "Federal OSHA cards don't expire, though some cities (e.g. NYC) & employers require 5-yr refreshers" },
    { id: "c-weld", n: "AWS Certified Welder (CW) Maintenance", o: "American Welding Society", cat: "Skilled Trades & Safety", cycle: 6, note: "AWS CW continuity must be verified every 6 months (verify with AWS)" },
    { id: "c-cosmo", n: "Cosmetology / Barber / Esthetician License", o: "State Board of Cosmetology", cat: "Personal Care & Service", cycle: 24, note: "Typical cycle 2 years (verify with your state board)" },
    { id: "c-food", n: "Food Handler Card / Permit", o: "County / State Health Department / ServSafe", cat: "Food & Hospitality", cycle: 36, note: "Typical cycle 2–3 years (verify with your local health department)" },
    { id: "c-servsafe", n: "ServSafe Food Protection Manager Certification", o: "National Restaurant Association", cat: "Food & Hospitality", cycle: 60, note: "Typical cycle 5 years (verify state/local rules)" },
    { id: "c-tips", n: "Alcohol Server Permit (TIPS / RBS / TABC)", o: "State Alcoholic Beverage Control", cat: "Food & Hospitality", cycle: 36, note: "Typical cycle 2–3 years (verify with your state ABC)" },
    { id: "c-sec", n: "Security Guard / Unarmed or Armed Guard Card", o: "State Security / Consumer Affairs Dept", cat: "Protective Service", cycle: 24, note: "Typical cycle 1–2 years (verify with your state agency)" },
    { id: "c-teach", n: "State Teaching License / Educator Certificate", o: "State Department of Education", cat: "Education", cycle: 60, note: "Typical cycle 5 years (verify PD credits with your state DOE)" },
    { id: "c-pmp", n: "PMP (Project Management Professional)", o: "Project Management Institute (PMI)", cat: "Business & Tech Certs", cycle: 36, note: "Typical cycle 3 years (60 PDUs — verify in PMI CCRS)" },
    { id: "c-secplus", n: "CompTIA Security+ / Network+ / A+ / CySA+", o: "CompTIA", cat: "Business & Tech Certs", cycle: 36, note: "Typical cycle 3 years (CEUs or CertMaster — verify in CompTIA account)" },
    { id: "c-cissp", n: "CISSP / CISM / CISA Certification", o: "(ISC)² / ISACA", cat: "Business & Tech Certs", cycle: 36, note: "Typical cycle 3 years with annual maintenance fee (verify with issuer)" },
    { id: "c-aws", n: "AWS Certified Solutions Architect / Cloud Certs", o: "Amazon Web Services", cat: "Business & Tech Certs", cycle: 36, note: "Typical cycle 3 years (verify in AWS Certification portal)" },
    { id: "c-azure", n: "Microsoft Certified: Azure / Role-Based Certifications", o: "Microsoft", cat: "Business & Tech Certs", cycle: 12, note: "Typical renewal cycle 1 year (free online renewal assessment within 6 months of expiry)" },
    { id: "c-gcp", n: "Google Cloud Professional / Associate Certifications", o: "Google Cloud", cat: "Business & Tech Certs", cycle: 24, note: "Typical cycle 2–3 years depending on track (verify in Google Cloud CertMetrics)" },
    { id: "c-shrm", n: "SHRM-CP / SHRM-SCP / PHR", o: "SHRM / HRCI", cat: "Business & Tech Certs", cycle: 36, note: "Typical cycle 3 years (verify recertification credits with issuer)" },
    { id: "c-life", n: "Lifeguard / Water Safety Instructor Certification", o: "American Red Cross", cat: "Personal Care & Service", cycle: 24, note: "Typical cycle 2 years (verify on your Red Cross certificate)" },
    { id: "c-pet", n: "Dog / Pet License & Rabies Vaccination Tag", o: "City / County Animal Control", cat: "Personal & Government ID", cycle: 12, note: "Typical cycle 1–3 years (verify with your city/county clerk)" }
  ];

  var _catalog = null;
  function buildCatalog() {
    if (_catalog) return _catalog;
    var list = [], seen = {};
    function add(item) {
      var key = (item.n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key || seen[key]) return;
      seen[key] = 1;
      item._s = (item.n + " " + (item.a || "") + " " + (item.o || "") + " " + (item.cat || "") + " " + (item.jobs || "")).toLowerCase();
      list.push(item);
    }
    COMMON.forEach(function (c) { add(Object.assign({}, c)); });

    /* Merge SkillReceipt curated certifications (SR_CERTS.cur) */
    var CE = window.SR_CERTS;
    if (CE && CE.cur) {
      Object.keys(CE.cur).forEach(function (k) {
        var c = CE.cur[k];
        var cyc = /annual|every year|at least annually/i.test(c.why || "") ? 12 : /24|2 year/i.test(c.why || "") ? 24 : 0;
        add({
          id: "cur-" + k, n: c.n, o: c.o || "Official issuer", cat: "Required / Curated Credential",
          u: c.u || "", cycle: cyc,
          note: cyc ? "Typical cycle " + cyc + " months per cited rule — verify with your employer or issuer" : "Verify renewal rules on the official page"
        });
      });
    }

    /* Merge State & Federal Occupational Licenses from SR_JOBS */
    var D = window.SR_JOBS;
    if (D && D.jobs) {
      var ltJobs = {};
      D.jobs.forEach(function (j) {
        (j.lt || []).forEach(function (t) {
          if (!ltJobs[t]) ltJobs[t] = [];
          if (ltJobs[t].length < 4) ltJobs[t].push(j.t);
        });
      });
      Object.keys(ltJobs).sort().forEach(function (t, idx) {
        add({
          id: "lic-" + idx, n: t + (/\blicense|permit|cert/i.test(t) ? "" : " License"),
          o: "State Licensing Board (CareerOneStop)", cat: "State Occupational License",
          jobs: ltJobs[t].join(", "),
          u: "https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx?keyword=" + encodeURIComponent(t),
          cycle: 24,
          note: "Many state occupational licenses renew every 1–2 years (estimated 2 yrs here — always verify exact cycle with your state board)"
        });
      });
    }

    /* Merge all 2,750+ CareerOneStop Certifications from SR_CERTS.cert */
    if (CE && CE.cert) {
      Object.keys(CE.cert).forEach(function (cid) {
        var c = CE.cert[cid];
        if (!c || !c.n) return;
        add({
          id: "cos-" + cid, n: c.n, a: c.a || "", o: c.o || "Certifying body",
          cat: "O*NET / CareerOneStop Certification", u: c.u || "", cycle: 0,
          note: "Check certifying body for exact renewal / CEU cycle"
        });
      });
    }

    _catalog = list;
    return _catalog;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function loadAll() {
    var list = [];
    try { list = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); if (!Array.isArray(list)) list = []; } catch (e) { list = []; }
    var A = window.SRAcct, u = A && A.user && A.user();
    if (u && Array.isArray(u.reminders) && u.reminders.length) {
      var byId = {};
      list.forEach(function (r) { byId[r.id] = r; });
      u.reminders.forEach(function (r) {
        if (!byId[r.id]) {
          list.push({
            id: r.id, n: r.n, o: r.o || "", cat: r.cat || "Saved credential",
            d: r.d, issued: r.issued || "", cycleMonths: r.cycleMonths || 0, estimated: !!r.estimated,
            leads: Array.isArray(r.leads) ? r.leads : [r.l || 30],
            channel: r.channel || "email", phone: r.phone || "", email: r.email || u.email || "",
            created: r.created || Date.now()
          });
        }
      });
    }
    return list;
  }

  function saveAll(list) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch (e) {}
    var A = window.SRAcct, u = A && A.user && A.user();
    if (u && A.update) {
      A.update(function (x) {
        x.reminders = list.map(function (r) {
          return Object.assign({}, r, { l: (r.leads && r.leads[0]) || 30 });
        });
      });
    }
  }

  function addMonthsISO(iso, months) {
    if (!iso || !months) return "";
    var p = iso.split("-").map(Number);
    if (p.length !== 3) return "";
    var dt = new Date(p[0], p[1] - 1 + months, p[2]);
    var y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, "0"), d = String(dt.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function daysLeft(iso) {
    if (!iso) return 9999;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var p = iso.split("-").map(Number);
    var target = new Date(p[0], p[1] - 1, p[2]);
    return Math.round((target - today) / 86400000);
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var p = iso.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function icsEsc(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  function buildIcs(items) {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//SkillReceipt//Renewal Radar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH"
    ];
    items.forEach(function (r) {
      var dtClean = (r.d || "").replace(/-/g, "");
      if (!/^\d{8}$/.test(dtClean)) return;
      var p = r.d.split("-").map(Number);
      var nextDay = new Date(p[0], p[1] - 1, p[2] + 1);
      var dtEnd = nextDay.getFullYear() + String(nextDay.getMonth() + 1).padStart(2, "0") + String(nextDay.getDate()).padStart(2, "0");
      var leads = (r.leads && r.leads.length) ? r.leads : [30, 7, 1];
      lines.push("BEGIN:VEVENT");
      lines.push("UID:" + (r.id || "sr") + "-" + dtClean + "@skillreceipt.com");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + dtClean);
      lines.push("DTEND;VALUE=DATE:" + dtEnd);
      lines.push("SUMMARY:" + icsEsc("RENEWAL DUE: " + r.n));
      lines.push("DESCRIPTION:" + icsEsc(
        "Credential: " + r.n +
        (r.o ? "\nIssuer: " + r.o : "") +
        (r.estimated ? "\nNote: Computed from a typical renewal cycle — verify exact date with the issuing agency." : "") +
        "\nManaged in SkillReceipt Renewal Radar."
      ));
      leads.forEach(function (d) {
        lines.push("BEGIN:VALARM");
        lines.push("ACTION:DISPLAY");
        lines.push("DESCRIPTION:" + icsEsc((d === 0 ? "EXPIRES TODAY: " : d + " days until expiration: ") + r.n));
        lines.push("TRIGGER:-P" + Math.max(0, Number(d) || 0) + "D");
        lines.push("END:VALARM");
      });
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }

  function downloadIcs(items, filename) {
    var content = buildIcs(items);
    var blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename || "skillreceipt-renewal-reminders.ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function maskContact(val, kind) {
    val = String(val || "").trim();
    if (!val) return "";
    if (kind === "sms") return val;
    return val;
  }

  function statusMeta(dLeft) {
    if (dLeft < 0) return { cls: "is-expired", label: "EXPIRED (" + Math.abs(dLeft) + "d AGO)", badge: "OVERDUE" };
    if (dLeft <= 7) return { cls: "is-crit", label: dLeft === 0 ? "EXPIRES TODAY!" : dLeft + " DAYS LEFT", badge: "CRITICAL" };
    if (dLeft <= 30) return { cls: "is-warn", label: dLeft + " DAYS LEFT", badge: "RENEW SOON" };
    if (dLeft <= 90) return { cls: "is-watch", label: dLeft + " DAYS LEFT", badge: "ON RADAR" };
    return { cls: "is-safe", label: dLeft + " DAYS LEFT", badge: "PROTECTED" };
  }

  function mount(host, opts) {
    if (!host) return;
    opts = opts || {};
    var cat = buildCatalog();
    var u = window.SRAcct && SRAcct.user && SRAcct.user();
    var H = window.SR9;
    var toast = (H && H.toast) ? H.toast : function () {};

    var params = new URLSearchParams(location.search);
    var jobCode = opts.jobCode || params.get("job") || "";
    var jobCode2 = opts.jobCode2 || params.get("job2") || "";
    var customTitle = opts.title || params.get("title") || "";
    var preCred = opts.cred || params.get("cred") || "";
    var jobObjs = [];
    if (window.SR_JOBS && SR_JOBS.jobs) {
      [jobCode, jobCode2].forEach(function (jc) {
        if (!jc) return;
        var found = SR_JOBS.jobs.filter(function (j) { return j.c === jc; })[0];
        if (found && jobObjs.indexOf(found) < 0) jobObjs.push(found);
      });
    }
    var jobObj = jobObjs[0] ? { t: customTitle || jobObjs.map(function (j) { return j.t; }).join(" + "), c: jobObjs[0].c } : null;

    var jobPicks = [], seenPick = {};
    jobObjs.forEach(function (jo) {
      (jo.lt || []).forEach(function (lt) {
        var nm = lt + (/\blicense|permit|cert/i.test(lt) ? "" : " License");
        if (!seenPick[nm.toLowerCase()]) { seenPick[nm.toLowerCase()] = 1; jobPicks.push({ n: nm, o: "State Licensing Board", cycle: 24, note: "Typical cycle ~2 yrs — verify with state board" }); }
      });
      var CE = window.SR_CERTS;
      if (CE && CE.by && CE.by[jo.c]) {
        CE.by[jo.c].l.slice(0, 5).forEach(function (p) {
          var c = CE.cert[p[0]];
          if (c && !seenPick[c.n.toLowerCase()]) { seenPick[c.n.toLowerCase()] = 1; jobPicks.push({ n: c.n, o: c.o, cycle: 0, note: "Check certifying body for renewal cycle" }); }
        });
      }
    });
    if (!preCred && jobPicks.length) preCred = jobPicks[0].n;

    var state = {
      q: preCred || "",
      selected: null,
      channel: "both",
      dateMode: "expiry",
      cycle: "24",
      leads: [90, 30, 7, 1],
      catFilter: "all"
    };

    if (preCred) {
      var m = cat.filter(function (x) { return x.n.toLowerCase() === preCred.toLowerCase(); })[0];
      if (m) { state.selected = m; if (m.cycle) state.cycle = String(m.cycle); }
    }

    var QUICK = [
      ["all", "All (" + cat.length.toLocaleString("en-US") + ")"],
      ["Driver's License (State DMV)", "Driver's License"],
      ["Commercial Driver's License (CDL Class A / B / C)", "CDL"],
      ["State Fishing License (Freshwater / Saltwater)", "Fishing License"],
      ["State Hunting License & Big Game Tags", "Hunting License"],
      ["Boat / Watercraft Registration", "Boating"],
      ["Registered Nurse (RN) / LPN State License", "Nursing (RN)"],
      ["Real Estate Salesperson / Broker License", "Real Estate"],
      ["CompTIA Security+ / Network+ / A+ / CySA+", "CompTIA / Tech"]
    ];

    function render() {
      var list = loadAll().sort(function (a, b) { return a.d.localeCompare(b.d); });
      var dueCount = list.filter(function (r) { return daysLeft(r.d) <= 30; }).length;
      var nextItem = list[0] || null;
      var nextDays = nextItem ? daysLeft(nextItem.d) : null;

      host.innerHTML =
        '<div class="rr14-shell">' +
          '<div class="rr14-ticker" role="status">' +
            '<span class="rr14-siren" aria-hidden="true"><svg class="rr14-bell" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6V11c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg></span>' +
            '<div class="rr14-ticker-copy"><strong>RENEWAL SHIELD STATUS:</strong> ' +
              (list.length
                ? (dueCount ? '<span class="rr14-alert-txt">' + dueCount + ' credential' + (dueCount === 1 ? '' : 's') + ' due within 30 days!</span> ' : '<span class="rr14-ok-txt">All ' + list.length + ' tracked credentials protected.</span> ') +
                  'Next up: <b>' + esc(nextItem.n) + '</b> (' + (nextDays < 0 ? Math.abs(nextDays) + ' days overdue' : nextDays + ' days left') + ').'
                : 'No credentials armed yet — add ANY license, tag, permit, or certification below so nothing ever slips through the cracks.') +
            '</div>' +
            '<span class="rr14-demo-pill">Works with Google, Apple &amp; Outlook calendars</span>' +
          '</div>' +

          '<div class="rr14-stats">' +
            '<div class="rr14-stat"><strong>' + cat.length.toLocaleString("en-US") + '+</strong><span>Searchable licenses &amp; certs</span></div>' +
            '<div class="rr14-stat"><strong>' + list.length + '</strong><span>Armed reminders</span></div>' +
            '<div class="rr14-stat rr14-stat-hot"><strong>' + (nextDays == null ? "—" : (nextDays < 0 ? "EXP" : nextDays + "d")) + '</strong><span>Next countdown</span></div>' +
            '<div class="rr14-stat"><strong>Add to calendar</strong><span>Alarms on your phone &amp; computer</span></div>' +
          '</div>' +

          (jobObj ? '<div class="rr14-jobbar"><div><span class="rr14-jtag">From roadmap</span> <strong>' + esc(jobObj.t) + '</strong> — tap a credential to load it:</div><div class="rr14-jpicks">' +
            (jobPicks.length ? jobPicks.map(function (p) { return '<button type="button" class="rr14-qchip" data-pick-name="' + esc(p.n) + '">' + esc(p.n) + '</button>'; }).join("") : '<span class="cite">Type any license or certification below.</span>') +
          '</div></div>' : '') +

          '<div class="rr14-grid">' +
            '<form class="rr14-builder" data-rr-form novalidate>' +
              '<div class="rr14-bhead">' +
                '<span class="rr14-stepbadge">ARM A NEW REMINDER</span>' +
                '<h3>1. Pick or search ANY license, tag, permit, or certification</h3>' +
                '<p class="cite">Covers driver’s licenses, fishing &amp; hunting licenses, boating registrations, CDL, passports, state occupational boards, and all 2,750+ O*NET / CareerOneStop certifications — or type anything custom.</p>' +
              '</div>' +

              '<div class="rr14-quick">' +
                QUICK.slice(1).map(function (q) {
                  return '<button type="button" class="rr14-qchip' + (state.q === q[0] ? ' is-on' : '') + '" data-pick-name="' + esc(q[0]) + '">' + esc(q[1]) + '</button>';
                }).join("") +
              '</div>' +

              '<div class="rr14-searchbox">' +
                '<label class="rr14-lab" for="rr14-q">Search credential or enter custom name</label>' +
                '<div class="rr14-inputwrap">' +
                  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' +
                  '<input id="rr14-q" name="cred" type="search" autocomplete="off" maxlength="120" required placeholder="Type e.g. Fishing, Driver\'s License, CDL, RN, Real Estate, PMP, Security+…" value="' + esc(state.q) + '">' +
                '</div>' +
                '<ul class="rr14-hits" id="rr14-hits" hidden></ul>' +
                '<div class="rr14-picked" id="rr14-picked"' + (state.selected ? '' : ' hidden') + '>' +
                  (state.selected ? '<strong>' + esc(state.selected.n) + '</strong><span>' + esc(state.selected.o || state.selected.cat) + '</span>' + (state.selected.note ? '<small>' + esc(state.selected.note) + '</small>' : '') : '') +
                '</div>' +
              '</div>' +

              '<div class="rr14-block">' +
                '<h3>2. Issue date, renewal cycle &amp; expiration date</h3>' +
                '<div class="rr14-mode" role="group" aria-label="Date entry mode">' +
                  '<button type="button" class="' + (state.dateMode === "expiry" ? "is-on" : "") + '" data-dmode="expiry">I know the Expiration Date</button>' +
                  '<button type="button" class="' + (state.dateMode === "issue" ? "is-on" : "") + '" data-dmode="issue">Compute from Issue Date + Cycle</button>' +
                '</div>' +
                '<div class="rr14-dates">' +
                  '<label class="rr14-fld" data-wrap-issue' + (state.dateMode === "issue" ? '' : ' hidden') + '>' +
                    '<span>Issue / last renewed date</span>' +
                    '<input type="date" name="issued" id="rr14-issued">' +
                  '</label>' +
                  '<label class="rr14-fld" data-wrap-cycle' + (state.dateMode === "issue" ? '' : ' hidden') + '>' +
                    '<span>Typical renewal cycle</span>' +
                    '<select name="cycle" id="rr14-cycle">' +
                      '<option value="6"' + (state.cycle === "6" ? " selected" : "") + '>6 months (AWS CW / short permit)</option>' +
                      '<option value="12"' + (state.cycle === "12" ? " selected" : "") + '>1 year (Fishing, Hunting, MLO, Azure, Reg)</option>' +
                      '<option value="24"' + (state.cycle === "24" ? " selected" : "") + '>2 years (RN, CPR, Real Estate, Trades, DOT)</option>' +
                      '<option value="36"' + (state.cycle === "36" ? " selected" : "") + '>3 years (CompTIA, PMP, EA, Food Handler)</option>' +
                      '<option value="48"' + (state.cycle === "48" ? " selected" : "") + '>4 years (Notary, some Driver’s Licenses)</option>' +
                      '<option value="60"' + (state.cycle === "60" ? " selected" : "") + '>5 years (Driver’s License, CDL, Global Entry)</option>' +
                      '<option value="120"' + (state.cycle === "120" ? " selected" : "") + '>10 years (U.S. Passport, Ham Radio)</option>' +
                    '</select>' +
                  '</label>' +
                  '<label class="rr14-fld">' +
                    '<span>Expiration / renewal date <em id="rr14-est-badge" class="rr14-est" hidden>Estimated</em></span>' +
                    '<input type="date" name="expiry" id="rr14-expiry" required>' +
                  '</label>' +
                '</div>' +
                '<p class="cite rr14-cycle-note" id="rr14-cycle-note" hidden>Estimated from a typical renewal cycle — rules vary by state and credential. Always verify your exact expiration date with the issuing agency.</p>' +
              '</div>' +

              '<div class="rr14-block">' +
                '<h3>3. Choose alert cadence (multi-stage countdown)</h3>' +
                '<div class="rr14-leads">' +
                  [[90, "90 days before"], [60, "60 days before"], [30, "30 days before"], [14, "14 days before"], [7, "7 days before"], [1, "1 day before"], [0, "Day of expiry"]].map(function (l) {
                    var chk = state.leads.indexOf(l[0]) >= 0;
                    return '<label class="rr14-lead"><input type="checkbox" name="lead" value="' + l[0] + '"' + (chk ? " checked" : "") + '><span>' + l[1] + '</span></label>';
                  }).join("") +
                '</div>' +
              '</div>' +

              '<div class="rr14-block">' +
                '<h3>4. Put it on your calendar</h3>' +
                '<p class="cite">When you save, we create a calendar file (.ics) with an alarm for each countdown you picked. Open it to add the reminders to Google Calendar, Apple Calendar or Outlook. Your list stays saved in this browser.</p>' +
              '</div>' +

              '<p class="rr14-err" role="alert" hidden></p>' +
              '<div class="rr14-submitrow">' +
                '<button type="submit" class="btn btn-lg rr14-armbtn">Save &amp; add to calendar</button>' +
              '</div>' +
            '</form>' +

            '<aside class="rr14-vault">' +
              '<div class="rr14-vhead">' +
                '<div><h3>Your Armed Reminders (' + list.length + ')</h3><p class="cite">Saved locally in this browser.</p><p class="rr14-ics-hint">Works with Google, Apple &amp; Outlook calendars</p></div>' +
                (list.length ? '<button type="button" class="btn btn-sm" data-ics-all>Add all to calendar</button>' : '') +
              '</div>' +
              (list.length
                ? '<ul class="rr14-list">' + list.map(function (r) {
                    var d = daysLeft(r.d), sm = statusMeta(d);
                    var chLbl = "Calendar"; /* v37: no SMS; email reminders not live yet, so every item is a calendar reminder */
                    return '<li class="rr14-card ' + sm.cls + '">' +
                      '<div class="rr14-ctop"><span class="rr14-badge">' + sm.badge + '</span><span class="rr14-cdown">' + sm.label + '</span></div>' +
                      '<h4>' + esc(r.n) + '</h4>' +
                      (r.o ? '<p class="rr14-org">' + esc(r.o) + '</p>' : '') +
                      '<p class="rr14-meta">Expires <strong>' + fmtDate(r.d) + '</strong>' + (r.estimated ? ' <span class="rr14-est-tag">(typical cycle — verify with issuer)</span>' : '') + '</p>' +
                      '<p class="rr14-meta">Alerts: ' + (r.leads || [30]).map(function (ld) { return '<span class="rr14-ldpill">' + (ld === 0 ? "Day-of" : ld + "d") + '</span>'; }).join(" ") + '</p>' +
                      '<div class="rr14-cact">' +
                        '<button type="button" class="btn btn-sm" data-ics-one="' + esc(r.id) + '">Add to calendar</button>' +
                        '<button type="button" class="link-btn rr14-del" data-del-one="' + esc(r.id) + '">Remove</button>' +
                      '</div>' +
                    '</li>';
                  }).join("") + '</ul>'
                : '<div class="rr14-empty"><p><strong>Your Renewal Shield is empty.</strong></p><p>Add your Driver’s License, Fishing/Hunting tag, Boating permit, CDL, Nursing/Real Estate license, or any Certification on the left — then use <strong>Add to calendar</strong> for phone and desktop calendar alarms.</p></div>') +
            '</aside>' +
          '</div>' +
        '</div>';

      /* Bind interactions */
      var form = host.querySelector("[data-rr-form]");
      var qIn = host.querySelector("#rr14-q");
      var hitsEl = host.querySelector("#rr14-hits");
      var pickedEl = host.querySelector("#rr14-picked");
      var issuedIn = host.querySelector("#rr14-issued");
      var cycleSel = host.querySelector("#rr14-cycle");
      var expIn = host.querySelector("#rr14-expiry");
      var estBadge = host.querySelector("#rr14-est-badge");
      var cycNote = host.querySelector("#rr14-cycle-note");
      var errEl = host.querySelector(".rr14-err");

      function showPicked(item) {
        state.selected = item;
        if (item) {
          qIn.value = item.n;
          state.q = item.n;
          pickedEl.hidden = false;
          pickedEl.innerHTML = '<strong>' + esc(item.n) + '</strong><span>' + esc(item.o || item.cat) + '</span>' + (item.note ? '<small>' + esc(item.note) + '</small>' : '');
          if (item.cycle) {
            state.cycle = String(item.cycle);
            cycleSel.value = state.cycle;
            recomputeExpiry();
          }
        } else {
          pickedEl.hidden = true;
          pickedEl.innerHTML = "";
        }
      }

      function recomputeExpiry() {
        if (state.dateMode === "issue" && issuedIn.value) {
          var comp = addMonthsISO(issuedIn.value, +cycleSel.value);
          if (comp) {
            expIn.value = comp;
            estBadge.hidden = false;
            cycNote.hidden = false;
          }
        } else {
          estBadge.hidden = true;
          cycNote.hidden = state.dateMode !== "issue";
        }
      }

      function searchHits(val) {
        var s = String(val || "").trim().toLowerCase();
        if (!s) { hitsEl.hidden = true; hitsEl.innerHTML = ""; return; }
        var words = s.split(/\s+/);
        var matches = [];
        for (var i = 0; i < cat.length; i++) {
          var it = cat[i];
          var ok = true;
          for (var w = 0; w < words.length; w++) {
            if (it._s.indexOf(words[w]) < 0) { ok = false; break; }
          }
          if (ok) {
            var score = it.n.toLowerCase().indexOf(s) === 0 ? 0 : (it.a && it.a.toLowerCase() === s ? 0 : 1);
            matches.push([score, it]);
          }
        }
        matches.sort(function (a, b) { return a[0] - b[0] || a[1].n.length - b[1].n.length; });
        var top = matches.slice(0, 14).map(function (x) { return x[1]; });
        hitsEl.innerHTML = top.map(function (it) {
          return '<li><button type="button" data-hit-id="' + esc(it.id) + '"><strong>' + esc(it.n) + (it.a && it.n.indexOf(it.a) < 0 ? ' (' + esc(it.a) + ')' : '') + '</strong><small>' + esc(it.cat) + (it.o ? ' · ' + esc(it.o) : '') + (it.cycle ? ' · ~' + (it.cycle >= 12 ? (it.cycle / 12) + ' yr cycle' : it.cycle + ' mo cycle') : '') + '</small></button></li>';
        }).join("") + '<li class="rr14-custom"><button type="button" data-hit-custom>Use custom name: “' + esc(val.trim()) + '”</button></li>';
        hitsEl.hidden = false;
      }

      qIn.addEventListener("input", function () {
        state.q = qIn.value;
        state.selected = null;
        pickedEl.hidden = true;
        searchHits(qIn.value);
      });
      qIn.addEventListener("focus", function () { if (qIn.value.trim() && !state.selected) searchHits(qIn.value); });
      document.addEventListener("click", function (e) { if (!e.target.closest(".rr14-searchbox")) hitsEl.hidden = true; });

      hitsEl.addEventListener("click", function (e) {
        var hb = e.target.closest("[data-hit-id]");
        if (hb) {
          var id = hb.getAttribute("data-hit-id");
          var found = cat.filter(function (x) { return x.id === id; })[0];
          if (found) showPicked(found);
          hitsEl.hidden = true;
          return;
        }
        if (e.target.closest("[data-hit-custom]")) {
          showPicked({ id: "custom", n: qIn.value.trim(), o: "Custom credential", cat: "Custom", cycle: 0, note: "Enter your exact renewal or expiration date below." });
          hitsEl.hidden = true;
        }
      });

      host.querySelectorAll("[data-pick-name]").forEach(function (b) {
        b.onclick = function () {
          var nm = b.getAttribute("data-pick-name");
          var found = cat.filter(function (x) { return x.n.toLowerCase() === nm.toLowerCase(); })[0] || { id: "pick", n: nm, o: "", cat: "Credential", cycle: 24 };
          showPicked(found);
          hitsEl.hidden = true;
          host.querySelectorAll(".rr14-quick .rr14-qchip").forEach(function (c) { c.classList.toggle("is-on", c === b); });
        };
      });

      host.querySelectorAll("[data-dmode]").forEach(function (b) {
        b.onclick = function () {
          state.dateMode = b.getAttribute("data-dmode");
          host.querySelectorAll("[data-dmode]").forEach(function (x) { x.classList.toggle("is-on", x === b); });
          host.querySelector("[data-wrap-issue]").hidden = state.dateMode !== "issue";
          host.querySelector("[data-wrap-cycle]").hidden = state.dateMode !== "issue";
          recomputeExpiry();
        };
      });
      issuedIn.addEventListener("change", recomputeExpiry);
      cycleSel.addEventListener("change", function () { state.cycle = cycleSel.value; recomputeExpiry(); });

      host.querySelectorAll('input[name="channel"]').forEach(function (r) { /* v36: channel picker removed; kept as a no-op */
        r.addEventListener("change", function () {
          state.channel = r.value;
          host.querySelectorAll(".rr14-ch").forEach(function (c) { c.classList.toggle("is-on", c.querySelector("input").checked); });
          host.querySelector("[data-wrap-phone]").hidden = state.channel === "email";
          host.querySelector("[data-wrap-email]").hidden = state.channel === "sms";
        });
      });

      form.onsubmit = function (e) {
        e.preventDefault();
        errEl.hidden = true;
        var name = (qIn.value || "").trim();
        var exp = expIn.value;
        var leads = [].slice.call(form.querySelectorAll('input[name="lead"]:checked')).map(function (c) { return +c.value; }).sort(function (a, b) { return b - a; });
        var ch = "calendar";

        function fail(msg) { errEl.textContent = msg; errEl.hidden = false; }
        if (!name) return fail("Enter or search for a license, permit, or certification name.");
        if (!exp) return fail("Enter an expiration date (or enter an issue date to calculate it).");
        if (!leads.length) return fail("Pick at least one reminder lead time.");

        var item = {
          id: "rem_" + Math.random().toString(36).slice(2, 10),
          n: name,
          o: state.selected ? state.selected.o : "",
          cat: state.selected ? state.selected.cat : "Credential",
          d: exp,
          issued: state.dateMode === "issue" ? issuedIn.value : "",
          cycleMonths: state.dateMode === "issue" ? +cycleSel.value : 0,
          estimated: state.dateMode === "issue" && !!issuedIn.value,
          leads: leads,
          channel: ch,
          phone: "",
          email: "",
          created: Date.now()
        };
        var all = loadAll();
        all.push(item);
        saveAll(all);
        state.q = "";
        state.selected = null;
        try { downloadIcs([item], (item.n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "renewal") + ".ics"); } catch (x) {}
        toast("Reminder saved in this browser. Calendar file ready — open it in Google, Apple, or Outlook.");
        render();
      };

      var allIcs = host.querySelector("[data-ics-all]");
      if (allIcs) allIcs.onclick = function () { downloadIcs(loadAll(), "skillreceipt-all-renewals.ics"); toast("Calendar file ready — open it in Google, Apple, or Outlook."); };

      host.querySelectorAll("[data-ics-one]").forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute("data-ics-one");
          var item = loadAll().filter(function (x) { return x.id === id; })[0];
          if (item) { downloadIcs([item], (item.n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "renewal") + ".ics"); toast("Calendar file ready — open it in Google, Apple, or Outlook."); }
        };
      });

      host.querySelectorAll("[data-del-one]").forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute("data-del-one");
          saveAll(loadAll().filter(function (x) { return x.id !== id; }));
          toast("Reminder removed.");
          render();
        };
      });

    }

    render();
  }

  window.SR_REMINDERS = {
    mount: mount,
    catalog: buildCatalog,
    buildIcs: buildIcs,
    downloadIcs: downloadIcs,
    loadAll: loadAll,
    saveAll: saveAll
  };

  var pageHost = document.getElementById("reminders-app");
  if (pageHost) mount(pageHost);
})();
