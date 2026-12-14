(function () {
  const form = document.getElementById("job-search");
  if (!form) return;
  const title = form.querySelector('[name="title"]');
  const location = form.querySelector('[name="location"]');
  const out = document.getElementById("search-result");
  const root = document.body.getAttribute("data-root") || "";

  const demos = [
    { keys: ["registered nurse", "rn", "nurse", "nursing"], href: "how-it-works.html", label: "Registered Nurse (RN)" },
    { keys: ["electrician", "electrical", "apprentice electrician"], href: "how-it-works.html?role=electrician", label: "Electrician (sample path notes on the RN demo page)" },
    { keys: ["truck", "cdl", "truck driver", "commercial driver"], href: "index.html#mvp", label: "CDL truck driver (MVP occupation — full interactive demo is the RN roadmap in this preview)" },
    { keys: ["teacher", "elementary"], href: "index.html#mvp", label: "Elementary teacher (MVP occupation — interactive demo is the RN roadmap in this preview)" },
    { keys: ["real estate", "realtor", "sales agent"], href: "index.html#mvp", label: "Real estate sales agent (MVP occupation — interactive demo is the RN roadmap in this preview)" },
  ];

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    const q = (title.value || "").trim().toLowerCase();
    const loc = (location.value || "").trim();
    if (out) {
      const match = demos.find((d) => d.keys.some((k) => q.includes(k) || k.includes(q)));
      if (!q) {
        out.innerHTML = "<p class='search-note'>Enter a job title to try the preview search. This is not a live job board.</p>";
        return;
      }
      if (match) {
        out.innerHTML = `<p class="search-note">Preview match${loc ? " in " + loc.replace(/</g, "") : ""}: <a href="${root + match.href}"><strong>${match.label}</strong></a>. This search does not list vacancies. It routes you to a labeled sample roadmap or an MVP occupation card.</p>`;
      } else {
        out.innerHTML = `<p class="search-note">“${q.replace(/</g, "")}” has no interactive demo yet. Matching official occupations are listed below; the fully interactive demo is the <a href="${root}how-it-works.html">Registered Nurse roadmap</a>.</p>`;
      }
    }
  });

  document.querySelectorAll("[data-fill-title]").forEach((el) => {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      title.value = el.getAttribute("data-fill-title");
      if (location && !location.value) location.value = "United States";
      form.dispatchEvent(new Event("submit"));
    });
  });
})();
