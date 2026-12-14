(function () {
  const form = document.getElementById("roadmap-form");
  if (!form) return;
  const eligEl = document.getElementById("score-elig");
  const standEl = document.getElementById("score-stand");
  const gateEl = document.getElementById("gate-msg");
  const nextEl = document.getElementById("next-step");
  const ringElig = document.getElementById("ring-elig");
  const ringStand = document.getElementById("ring-stand");
  const eligWrap = document.getElementById("elig-ring-wrap");

  const eligBoxes = Array.from(form.querySelectorAll('input[data-group="elig"]'));
  const standBoxes = Array.from(form.querySelectorAll('input[data-group="stand"]'));
  const license = form.querySelector("#step-license");
  const RING = 2 * Math.PI * 52;

  function score(boxes) {
    if (!boxes.length) return 0;
    const n = boxes.filter((b) => b.checked).length;
    return Math.round((n / boxes.length) * 100);
  }

  function setRing(el, pct) {
    if (!el) return;
    el.style.strokeDasharray = String(RING);
    const p = Math.max(0, Math.min(100, pct));
    el.style.strokeDashoffset = String(RING * (1 - p / 100));
  }

  function refresh() {
    const gated = license && !license.checked;
    const eRaw = score(eligBoxes);
    const s = score(standBoxes);
    if (eligEl) {
      eligEl.textContent = gated ? "Gated" : eRaw + "%";
      eligEl.classList.toggle("gated", !!gated);
    }
    if (standEl) standEl.textContent = s + "%";
    if (gateEl) gateEl.hidden = !gated;
    if (eligWrap) eligWrap.classList.toggle("is-gated", !!gated);
    setRing(ringElig, gated ? 0 : eRaw);
    setRing(ringStand, s);

    document.querySelectorAll(".milestones [data-step]").forEach((li) => {
      const box = document.getElementById(li.getAttribute("data-step"));
      li.classList.toggle("is-on", !!(box && box.checked));
    });

    form.querySelectorAll(".step-item").forEach((item) => {
      const box = item.querySelector("input[type=checkbox]");
      item.classList.toggle("done", !!(box && box.checked));
    });

    let next = "You’ve checked every sample step in this demo. In the live product, the next step would update as official requirements and your inputs change.";
    if (gated) {
      next = "Start or continue the official path to an RN license in the state where you will practice. A missing license is a hard gate — it is not averaged into a high blended score.";
    } else {
      const first = [...eligBoxes, ...standBoxes].find((b) => !b.checked);
      if (first) {
        const label = form.querySelector("label[for='" + first.id + "']");
        next = (label ? label.textContent : first.name) + ".";
      }
    }
    if (nextEl) nextEl.textContent = next;
  }

  form.addEventListener("change", refresh);
  refresh();
})();
