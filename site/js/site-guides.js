/* SkillReceipt v14: reusable expandable "How to use this site, step by step" guides
   for external license, certification, training, and school-search sites. */
(function () {
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function matchTemplate(url, ctx) {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    var u = url.toLowerCase();
    var job = (ctx && ctx.job) || "your target occupation";
    var cred = (ctx && ctx.cred) || job;
    var state = (ctx && ctx.state) || "your state";

    if (u.indexOf("careeronestop.org/toolkit/training/find-licenses.aspx") >= 0) {
      return {
        site: "CareerOneStop License Finder",
        verified: true,
        steps: [
          'Open the link. Notice it can prefill <strong>' + esc(job) + '</strong> and <strong>' + esc(state) + '</strong>; if empty, type <strong>' + esc(cred) + '</strong> into <em>Search by Occupation, License Name or Licensing Agency</em>.',
          'Type or pick your state in the <em>Location</em> box, then click <strong>Search</strong>.',
          'The results table lists matching state licenses and the licensing agency for each one. Click a license title to view requirements and the official agency link.',
          'Follow the agency link on that detail page to the state board’s own site to check exact education/exam rules, pay the application fee, and submit your license application.'
        ]
      };
    }

    if (u.indexOf("careeronestop.org/toolkit/training/find-certifications.aspx") >= 0) {
      return {
        site: "CareerOneStop Certification Finder",
        verified: false,
        steps: [
          'Open the link and check the site’s search box or occupation filter for <strong>' + esc(cred) + '</strong>.',
          'Run the search or pick the matching occupation from the list (exact field and button labels on CareerOneStop Certification Finder couldn’t be verified automatically — check the page).',
          'The results show certifications tied to that role along with the certifying organization, accreditation flags, and links to official details.',
          'Click the certifying organization’s link on the credential you want so you can review eligibility, register for the exam, and pay any exam fee directly with the issuer.'
        ]
      };
    }

    if (u.indexOf("careeronestop.org/toolkit/training/find-local-training.aspx") >= 0) {
      return {
        site: "CareerOneStop Local Training Finder",
        verified: true,
        steps: [
          'Choose the <strong>Programs</strong> tab (or switch to <strong>College or training provider</strong> if you already have a school in mind).',
          'Enter <strong>' + esc(job) + '</strong> in <em>Occupation or program name</em>, enter your <em>Location</em> (<em>City, State or ZIP Code</em>), adjust the <em>Within</em> radius, and click <strong>Search</strong>.',
          'The result list shows local short-term training programs, Eligible Training Providers, and 2- or 4-year college programs near you.',
          'Compare program length and outcomes, contact the school’s admissions office, or ask your local American Job Center whether WIOA funding covers tuition before enrolling.'
        ]
      };
    }

    if (u.indexOf("careeronestop.org/localhelp/americanjobcenters/") >= 0) {
      return {
        site: "CareerOneStop American Job Center Finder",
        verified: true,
        steps: [
          'Type your <em>City, State or ZIP Code</em> into <em>Search by Location</em>, choose a distance under <em>Within</em>, and click <strong>Search</strong>.',
          'The results list nearby Comprehensive and Affiliate American Job Centers with addresses and phone numbers.',
          'Click a center’s name to see which services it offers (job search help, WIOA training grants, veteran services, youth programs).',
          'Call or visit the center’s website and ask about WIOA tuition assistance or registration steps before you pay for training.'
        ]
      };
    }

    if (u.indexOf("collegescorecard.ed.gov/search") >= 0) {
      return {
        site: "U.S. Dept. of Education College Scorecard",
        verified: true,
        steps: [
          'At the top of the search area, choose <strong>Colleges</strong> to compare schools or <strong>Field of Study</strong> to compare specific programs.',
          'Click <strong>Show Filters</strong> if filters are collapsed, then open <strong>Degree Types</strong> (such as <em>Certificate</em>, <em>Associate’s Degree</em>, or <em>Bachelor’s Degree</em>), <strong>Fields of Study</strong>, or <strong>Select a state…</strong>.',
          'Each matching card shows <em>Average Annual Cost</em>, <em>Graduation Rate</em>, and typical post-graduation earnings/debt figures.',
          'Shortlist accredited public or nonprofit schools with strong graduation rates, then click through to the school’s website to apply and complete the FAFSA.'
        ]
      };
    }

    if (u.indexOf("apprenticeship.gov/apprenticeship-job-finder") >= 0) {
      return {
        site: "Apprenticeship.gov Finder",
        verified: true,
        steps: [
          'Type <strong>' + esc(job) + '</strong> and your city, state, or ZIP code into the search inputs on the page and submit the search.',
          'Review each listing and look for the <strong>Registered Occupation</strong> or <strong>Registered Partner</strong> tag.',
          'If no open posting appears nearby, open the <strong>Partner Finder</strong> linked on the page to see sponsors and when they accept applications.',
          'Click into a matching opportunity to apply directly with the sponsoring employer or union apprenticeship committee.'
        ]
      };
    }

    if (u.indexOf("pmi.org") >= 0) {
      return {
        site: "PMI (Project Management Institute)",
        verified: true,
        steps: [
          'On the certification page, review the 5-step path (<strong>Step 1 Prepare</strong> → <strong>Step 2 Apply</strong> → <strong>Step 3 Study</strong> → <strong>Step 4 Earn</strong> → <strong>Step 5 Maintain</strong>) and confirm the education + experience + 35-hour training rules.',
          'Create or sign in to a PMI account and complete the online application listing your qualifying project experience and training hours.',
          'Once your application is approved, pay the exam fee and schedule your appointment (at a <em>Pearson VUE Testing Center</em> or online).',
          'After passing, maintain the credential by logging the required PDUs within the renewal cycle.'
        ]
      };
    }

    if (u.indexOf("comptia.org") >= 0) {
      return {
        site: "CompTIA",
        verified: true,
        steps: [
          'Find <strong>' + esc(cred) + '</strong> on the Certifications page and click <strong>Learn More</strong>.',
          'Review the exam details, download the exam objectives, and check whether training or a voucher bundle fits your budget.',
          'Create a CompTIA / testing account, buy or apply your exam voucher, and schedule the exam online or at an authorized testing center.',
          'Take and pass the exam, then track your 3-year continuing education renewal date.'
        ]
      };
    }

    if (u.indexOf("nasba.org") >= 0) {
      return {
        site: "NASBA (Uniform CPA Examination)",
        verified: true,
        steps: [
          'On NASBA’s CPA Exam page, read the <em>Candidate Guide</em> or try the <em>Pathway To CPA Exam Quiz</em> to confirm your jurisdiction’s rules.',
          'Under <em>Choose a jurisdiction below to begin the Exam process</em>, click your state or jurisdiction.',
          'Bolded jurisdictions apply through NASBA’s <strong>CPA Portal</strong>; others link to your state board of accountancy’s application.',
          'Submit transcripts for eligibility evaluation, pay the application/section fees to receive your Notice to Schedule (NTS), and book your exam.'
        ]
      };
    }

    if (u.indexOf("irs.gov") >= 0 && u.indexOf("enrolled-agent") >= 0) {
      return {
        site: "IRS Enrolled Agent (EA)",
        verified: true,
        steps: [
          'First, obtain a Preparer Tax Identification Number (<strong>PTIN</strong>) through the IRS PTIN system.',
          'Go to <strong>PSI Services’ Special Enrollment Examination (SEE)</strong> page (IRS transitioned testing from Prometric to PSI in March 2026) to schedule and pass all 3 exam parts within 3 years.',
          'Submit <strong>Form 23</strong> electronically via <strong>Pay.gov</strong> (or by mail) and pay the enrollment fee.',
          'Complete the IRS suitability and tax-compliance check; once enrolled, renew every 3 years and renew your PTIN annually.'
        ]
      };
    }

    if (u.indexOf("learn.microsoft.com/en-us/credentials") >= 0) {
      return {
        site: "Microsoft Learn Credentials",
        verified: true,
        steps: [
          'Click <strong>Browse Certifications</strong> (or search for <strong>' + esc(cred) + '</strong>) to open the credential’s detail page.',
          'Work through the free self-paced learning paths and practice assessments listed on that credential page.',
          'Click the exam scheduling button on the credential page to pick a testing provider, pay the exam fee, and choose an exam date.',
          'After earning a role-based certification, renew it online annually at no cost before it expires.'
        ]
      };
    }

    if (u.indexOf("cool.osd.mil") >= 0) {
      return {
        site: "DoD COOL",
        verified: false,
        steps: [
          'Open DoD COOL and select your military branch (Army, Navy, Air Force, Marine Corps, Coast Guard, or Space Force) — exact menus couldn’t be verified automatically; check the site.',
          'Search by your MOS, AFSC, rating, or NEC code, or by the credential <strong>' + esc(cred) + '</strong>.',
          'Review which civilian licenses and certifications map to your service training and check credentialing assistance / voucher eligibility.',
          'Contact your Education Center or Credentialing Program office to apply for exam funding before scheduling.'
        ]
      };
    }

    if (u.indexOf("mortgage.nationwidelicensingsystem.org") >= 0) {
      return {
        site: "NMLS Resource Center",
        verified: false,
        steps: [
          'Open the NMLS Resource Center and look for <em>State Licensing</em> or <em>Professional Requirements</em> (exact labels couldn’t be verified automatically — check the site).',
          'Pick your state to see required pre-licensure education hours (typically 20+ hours), SAFE MLO Test rules, background check, and surety bond/sponsorship requirements.',
          'Create an NMLS account, complete approved pre-licensure education, and schedule the SAFE MLO Test.',
          'Submit your MU4 application through NMLS, pay state/NMLS fees, and link employer sponsorship when hired.'
        ]
      };
    }

    if (u.indexOf("ged.com") >= 0 || u.indexOf("hiset.org") >= 0) {
      return {
        site: u.indexOf("ged.com") >= 0 ? "GED.com" : "HiSET.org",
        verified: false,
        steps: [
          'Open the site and check your state’s eligibility rules (exact button names vary — check the site).',
          'Create an account, locate a local adult-education prep class or practice test, and verify fees in your state.',
          'Schedule each subject test online (where allowed) or at an approved local test center and pay the test fee.',
          'Order your official transcript/diploma after passing all sections.'
        ]
      };
    }

    return null;
  }

  function genericIssuer(url, ctx) {
    var cred = (ctx && ctx.cred) || (ctx && ctx.job) || "this credential";
    var issuer = (ctx && ctx.issuer) || "the certifying body or state board";
    var host = "";
    try { host = new URL(url).hostname.replace(/^www\./, ""); } catch (e) {}
    return {
      site: issuer + (host ? " (" + host + ")" : ""),
      verified: false,
      steps: [
        'Open the official page for <strong>' + esc(cred) + '</strong> and locate the <em>Certification</em>, <em>Licensing</em>, or <em>Apply / Eligibility</em> section (exact button and tab names vary — check the site).',
        'Check all prerequisites first: required education, work hours, background checks, or state residency rules.',
        'Create an account on the portal or testing vendor (such as Pearson VUE, PSI, or the board’s portal), complete the application, and upload any transcripts or proof.',
        'Pay the application or exam fee, schedule your test date or await board approval, and record your expiration date on Renewal Radar.'
      ]
    };
  }

  function renderDetails(tpl, label, dark) {
    if (!tpl) return "";
    return '<details class="sg14-how' + (dark ? " sg14-dark" : "") + '">' +
      '<summary><span class="sg14-ico" aria-hidden="true">?</span><span>' + esc(label || "How to use this site, step by step") + '</span><small class="sg14-site">' + esc(tpl.site) + '</small></summary>' +
      '<div class="sg14-body"><ol>' + tpl.steps.map(function (st) { return "<li>" + st + "</li>"; }).join("") + "</ol>" +
      (!tpl.verified ? '<p class="sg14-note">Note: External site layouts and button names change — check the destination page for current labels.</p>' : "") +
      "</div></details>";
  }

  function guideHtml(url, ctx, opts) {
    var tpl = matchTemplate(url, ctx);
    if (!tpl && opts && opts.fallbackIssuer) tpl = genericIssuer(url, ctx);
    if (!tpl) return "";
    return renderDetails(tpl, (opts && opts.label) || "How to use this site, step by step", opts && opts.dark);
  }

  function enhance(root, ctx) {
    var el = root || document;
    el.querySelectorAll('a[href^="http"]').forEach(function (a) {
      if (a.closest(".sg14-skip") || a.hasAttribute("data-sg14-done")) return;
      var next = a.nextElementSibling;
      if (next && next.classList && next.classList.contains("sg14-how")) { a.setAttribute("data-sg14-done", "1"); return; }
      var url = a.getAttribute("href") || "";
      var tpl = matchTemplate(url, ctx);
      if (!tpl) return;
      a.setAttribute("data-sg14-done", "1");
      var wrap = document.createElement("div");
      wrap.className = "sg14-wrap";
      wrap.innerHTML = renderDetails(tpl, "How to use this site, step by step", !!a.closest(".op12, .rr14-homeband, .rr14-hero"));
      if (wrap.firstElementChild) {
        var host = a.closest("li, p, .st12-links, .cert-actions") || a.parentNode;
        if (host && host.tagName === "LI") host.appendChild(wrap.firstElementChild);
        else if (a.parentNode) a.parentNode.insertBefore(wrap.firstElementChild, a.nextSibling);
      }
    });
  }

  window.SR_SITE_GUIDES = { guideHtml: guideHtml, enhance: enhance, matchTemplate: matchTemplate };
  document.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("job-app") && !document.getElementById("combo-app")) enhance(document.body, {});
  });
})();
