(function () {
  const root = document.body.getAttribute("data-root") || "";
  const grid = document.getElementById("fj-grid");
  const countEl = document.getElementById("job-count");
  const search = document.getElementById("fj-search");
  const fieldSel = document.getElementById("fj-field");
  const badgeBar = document.getElementById("fj-badges");
  if (!grid) return;

  let jobs = [];
  let badgeFilter = "all";


  function fieldIcon(field) {
    const f = String(field || "").toLowerCase();
    const svg = (d) =>
      `<span class="fj-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span>`;
    if (/quantum|cryptograph|security|cyber/.test(f))
      return svg('<path d="M12 3l7 4v5c0 5-3 8-7 9-4-1-7-4-7-9V7l7-4z"/>');
    if (/space|aerospace|aviation/.test(f))
      return svg('<path d="M12 2l2.2 6.8H21l-5.4 3.9L17.8 20 12 15.8 6.2 20l2.2-7.3L3 8.8h6.8z"/>');
    if (/energy|electric|solar|wind|climate|nuclear/.test(f))
      return svg('<path d="M13 2L4 14h7l-1 8 10-13h-7l1-7z"/>');
    if (/health|nurs|care|bio|pharma|medical/.test(f))
      return svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>');
    if (/ai|data|software|compute|robot|chip|semicon/.test(f))
      return svg('<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M8 7V5M12 7V4M16 7V5M8 17v2M12 17v3M16 17v2"/>');
    if (/logist|transport|truck|supply/.test(f))
      return svg('<rect x="2" y="8" width="11" height="7" rx="1"/><path d="M13 10h5l3 3v2h-8"/><circle cx="6.5" cy="16.5" r="1.5"/><circle cx="17.5" cy="16.5" r="1.5"/>');
    if (/construct|trade|manufactur|industrial/.test(f))
      return svg('<path d="M3 20h18M5 20V10l7-5 7 5v10M10 20v-6h4v6"/>');
    return svg('<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>');
  }

  const badgeClass = { Wide: "tag-wide", Open: "tag-open", Narrowing: "tag-narrow", Uncertain: "tag-uncertain" };

  function esc(s) {
    s = String(s || "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*\*/g, "");
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function render() {
    const q = (search && search.value || "").trim().toLowerCase();
    const field = fieldSel && fieldSel.value || "all";
    const list = jobs.filter((j) => {
      if (badgeFilter !== "all" && j.badge !== badgeFilter) return false;
      if (field !== "all" && j.field !== field) return false;
      if (!q) return true;
      const hay = [j.title, j.field, j.what, j.soc, j.pay, j.entry].join(" ").toLowerCase();
      return hay.includes(q);
    });
    if (countEl) {
      countEl.textContent = list.length + " of " + jobs.length + " catalog cards";
    }
    grid.innerHTML = list.map((j) => `
      <article class="card fj-card" data-id="${j.id}">
        <div class="body">
          <div class="meta">
            <span class="tag ${badgeClass[j.badge] || ""}">${esc(j.badge)}</span>
            <span class="tag">${esc(j.field)}</span>
            ${j.payShort ? `<span class="tag tag-pay">${esc(j.payShort)}</span>` : ""}
          </div>
          <div class="fj-title-row">${fieldIcon(j.field)}<h3>${esc(j.title)}</h3></div>
          <p>${esc(j.what)}</p>
          <p class="cite">Closest official SOC: ${esc(j.soc)}</p>
          <details class="fj-more">
            <summary>Why it’s in the catalog, pay, path, and risks</summary>
            <p><strong>Why it’s growing (cited):</strong> ${esc(j.why)}</p>
            ${j.pay ? `<p><strong>Pay (observed):</strong> ${esc(j.pay)}</p>` : ""}
            <p><strong>Entry path:</strong> ${esc(j.entry)}</p>
            <p><strong>Talent-supply signal:</strong> ${esc(j.supply)}</p>
            <p><strong>Early-mover window (${esc(j.badge)}):</strong> ${esc(j.windowNote || j.window)}</p>
            <p><strong>Risks:</strong> ${esc(j.risks)}</p>
          </details>
        </div>
      </article>`).join("") || `<p>No cards match those filters. Clear search or choose All fields.</p>`;
  }

  fetch(root + "data/future-jobs.json")
    .then((r) => r.json())
    .then((data) => {
      jobs = data.jobs || [];
      if (fieldSel) {
        const fields = Array.from(new Set(jobs.map((j) => j.field))).sort();
        fieldSel.innerHTML = `<option value="all">All fields</option>` + fields.map((f) => `<option value="${esc(f)}">${esc(f)}</option>`).join("");
      }
      render();
    })
    .catch(() => {
      grid.innerHTML = "<p>Could not load <code>data/future-jobs.json</code>. Open this preview from the local site root (or the included local server), not as a raw file blocked from loading JSON.</p>";
    });

  if (search) search.addEventListener("input", function () {
    document.querySelectorAll("#fj-tiles .field-tile").forEach((t) => t.classList.toggle("is-on", t.getAttribute("data-q") === search.value.trim().toLowerCase()));
    render();
  });
  const tiles = document.getElementById("fj-tiles");
  if (tiles && search) {
    tiles.addEventListener("click", (e) => {
      const t = e.target.closest("[data-q]");
      if (!t) return;
      const on = t.classList.contains("is-on");
      search.value = on ? "" : t.getAttribute("data-q");
      if (fieldSel) fieldSel.value = "all";
      tiles.querySelectorAll(".field-tile").forEach((x) => x.classList.toggle("is-on", !on && x === t));
      render();
      if (!on && countEl) countEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  if (fieldSel) fieldSel.addEventListener("change", render);
  if (badgeBar) {
    badgeBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-badge]");
      if (!btn) return;
      badgeFilter = btn.getAttribute("data-badge");
      badgeBar.querySelectorAll("[data-badge]").forEach((b) => b.classList.toggle("is-on", b === btn));
      render();
    });
  }
})();
