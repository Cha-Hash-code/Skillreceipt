/* Shared chrome for the SkillReceipt visual prototype */
(function () {
  const here = document.body.getAttribute("data-page") || "";
  const root = document.body.getAttribute("data-root") || "";
  const p = (href) => root + href;

  const links = [
    ["index.html", "Home"],
    ["all-jobs.html", "All jobs"],
    ["roadmaps/", "Roadmaps"],
    ["how-it-works.html", "How it works"],
    ["future-jobs.html", "Jobs of the Future"],
    ["scam-check.html", "Scam Check"],
    ["resume-builder.html", "Resume"],
    ...(((window.SR_CONFIG && window.SR_CONFIG.launch && window.SR_CONFIG.launch.publicPlus === false)) ? [] : [["pricing.html", "Pricing"]]),
    ["about.html", "About"],
  ];

  function navHtml() {
    return links
      .map(([href, label]) => {
        const current = (here === href || (here === "linkedin-builder.html" && href === "resume-builder.html")) ? ' aria-current="page"' : "";
        const cls = href === "how-it-works.html" ? ' class="btn-nav"' : "";
        return `<a href="${p(href)}"${cls}${current}>${label}</a>`;
      })
      .join("");
  }

  const header = document.getElementById("site-header");
  if (header) {
    header.className = "site-header";
    header.innerHTML = `
      <div class="header-inner">
        <a class="brand" href="${p("index.html")}"><img class="brand-logo" src="${p("assets/brand/logo.svg")}" width="190" height="46" alt="SkillReceipt home">
        </a>
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/>
          </svg>
        </button>
        <nav id="site-nav" class="site-nav" aria-label="Primary">${navHtml()}</nav>
      </div>`;
    const btn = header.querySelector(".nav-toggle");
    const nav = header.querySelector("#site-nav");
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.className = "site-footer";
    footer.innerHTML = `
      <div class="footer-inner">
        <div class="footer-grid">
          <div>
            <a class="brand" href="${p("index.html")}"><img class="brand-logo" src="${p("assets/brand/logo.svg")}" width="190" height="46" alt="SkillReceipt">
            </a>
            <p>Pick a job. See every step. Prove you’re ready.</p>
          </div>
          <div>
            <h2>Product</h2>
            <ul>
              <li><a href="${p("all-jobs.html")}">All jobs directory</a></li>
              <li><a href="${p("roadmaps/")}">Roadmaps</a></li>
              <li><a href="${p("how-it-works.html")}">How it works</a></li>
              <li><a href="${p("future-jobs.html")}">Jobs of the Future</a></li>
              <li><a href="${p("scam-check.html")}">Scam Check</a></li>
              <li><a href="${p("resume-builder.html")}">Resume builder</a></li>
              <li><a href="${p("linkedin-builder.html")}">LinkedIn&reg; profile kit</a></li>
              ${((window.SR_CONFIG && window.SR_CONFIG.launch && window.SR_CONFIG.launch.publicPlus === false)) ? "" : `<li><a href="${p("pricing.html")}">Pricing</a></li>${((window.SR_CONFIG && window.SR_CONFIG.launch && window.SR_CONFIG.launch.publicReferrals === false)) ? "" : `<li><a href="${p("referrals.html")}">Referrals</a></li>`}`}
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li><a href="${p("affiliate-disclosure.html")}">Affiliate disclosure</a></li>
              <li><a href="${p("privacy.html")}">Privacy Policy</a></li>
              <li><a href="${p("terms.html")}">Terms of Service</a></li>
              <li><a href="${p("credits.html")}">Photo credits</a></li>
            </ul>
          </div>
          <div>
            <h2>Guides</h2>
            <ul>
              <li><a href="${p("about.html")}">About</a></li>
              <li><a href="${p("articles.html")}">All career guides</a></li>
              <li><a href="${p("articles/project-manager-pmp-capm.html")}">Project manager: CAPM and PMP</a></li>
              <li><a href="${p("articles/cybersecurity-analyst-security-plus.html")}">Cybersecurity and Security+</a></li>
              <li><a href="${p("articles/cpa-enrolled-agent.html")}">CPA vs enrolled agent</a></li>
              <li><a href="${p("articles/real-estate-license-mortgage-loan-originator.html")}">Real estate and MLO licenses</a></li>
              <li><a href="${p("articles/job-search-tools.html")}">Job-search tools</a></li>
              <li><a href="${p("articles/google-data-analytics-certificate-worth-it.html")}">Google Data Analytics certificate</a></li>
              <li><a href="${p("articles/coursera-plus-vs-monthly.html")}">Coursera Plus vs monthly</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-legal footer-legal-short">
          <p>SkillReceipt is an affiliate site. Not affiliated with any job board, employer, school, or course provider. Some links are affiliate links; SkillReceipt may earn a commission at no extra cost to you. Official data can change. <button type="button" class="link-btn" data-modal="m-legal">Legal &amp; disclosures</button> · <a href="${p("credits.html")}">Photo credits</a></p>
          <p>© 2026 SkillReceipt.</p>
        </div>
      </div>`;
  }
})();

/* Scroll-reveal and motion preference */
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  document.documentElement.classList.add("js-reveal");
  const nodes = document.querySelectorAll("[data-reveal]");
  if (!nodes.length || !("IntersectionObserver" in window)) {
    nodes.forEach((n) => n.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
  nodes.forEach((n) => io.observe(n));
})();
