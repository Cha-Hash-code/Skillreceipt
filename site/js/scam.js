(function () {
  const form = document.getElementById("scam-form");
  const out = document.getElementById("scam-result");
  if (!form || !out) return;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    const n = form.querySelectorAll("input[type=checkbox]:checked").length;
    const total = form.querySelectorAll("input[type=checkbox]").length;
    out.hidden = false;
    out.className = "notice notice-warn";
    out.innerHTML = `<p><strong>${n} of ${total} risk signals</strong> are checked in this preview. That is a checklist count, not a verdict, a fraud score, or a finding that a person or company committed a crime. Official agencies decide what to investigate. Use the reporting links on this page if something feels wrong.</p>
      <p>In a later release, a link checker may flag technical risk signals (new domains, look-alike names, unsafe browsing lists). Those would also be signals, not a “scam / not scam” label.</p>`;
  });
  form.addEventListener("reset", function () {
    out.hidden = true;
    out.innerHTML = "";
  });
})();
