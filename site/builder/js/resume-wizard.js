/* Resume builder as a step-by-step wizard (v11). */
document.addEventListener("DOMContentLoaded", function () {
  if (!window.SRWizard || !window.SRResume) return;
  var R = window.SRResume;
  function acc(k) { return '#pane-edit details.acc[data-key="' + k + '"]'; }
  function edit() { R.switchTab("edit"); }
  var hasDraft = !!SR.load();
  var W = SRWizard({
    name: "resume", key: "sr_wz_resume_step", label: "Resume steps", before: "main.workspace", watch: ["#pane-edit"], finishLabel: "Download PDF",
    managed: [".hero", "main.workspace", ".editor .meter", ".editor .ptabs", "#pane-edit details.acc", ".preview-col", ".wz-start"],
    start: {
      html: '<div class="wz-start-in"><div class="wz-start-copy"><h3>How do you want to start?</h3><p>Pick one. You can change anything later, and your work saves in this browser as you go.</p>' +
        '<div class="wz-choices"><button type="button" class="wz-choice" data-start="mine"><strong>' + (hasDraft ? "Continue my draft" : "Start my own resume") + '</strong><small>' + (hasDraft ? "Pick up where you left off." : "We’ll walk you through it one screen at a time.") + '</small></button>' +
        '<button type="button" class="wz-choice" data-start="blank"><strong>Start from a blank page</strong><small>Empty fields with tips beside each one.</small></button></div>' +
        '<p class="wz-or">Or look at a full sample resume first (fictional people, real best practices):</p></div><div class="wz-start-personas"></div></div>',
      bind: function (el, go) {
        var per = document.querySelector(".personas"); if (per) el.querySelector(".wz-start-personas").appendChild(per);
        el.addEventListener("click", function (e) {
          var b = e.target.closest("[data-start]"); if (!b) return;
          if (b.getAttribute("data-start") === "blank") {
            if (SR.load() && !confirm("Start over with a blank resume? Your current draft in this browser will be replaced.")) return;
            try { localStorage.removeItem(SR.KEY); } catch (x) {}
            R.open("new");
          } else R.open(SR.load() ? "mine" : "new");
          go(1);
        });
        el.querySelector(".wz-start-personas").addEventListener("click", function (e) { if (e.target.closest("button, a")) setTimeout(function () { go(1); }, 50); });
      }
    },
    steps: [
      { id: "start", short: "Start", title: "Start your resume", sub: "Continue your draft, start blank, or look at a sample.", show: [".wz-start"] },
      { id: "contact", short: "Contact", title: "Your name and contact", sub: "Name, target title, city, phone, email and links. No street address needed.", show: ["main.workspace", acc("header")], enter: edit },
      { id: "summary", short: "Summary", title: "Professional summary", sub: "2–4 lines: who you are, what you’re good at and one proof point.", show: ["main.workspace", acc("summary")], enter: edit },
      { id: "skills", short: "Skills", title: "Skills and keywords", sub: "Use the exact words from job postings. Aim for 12–24.", show: ["main.workspace", acc("skills"), acc("skillGroups")], enter: edit },
      { id: "experience", short: "Experience", title: "Work experience", sub: "Most recent first. Start each bullet with an action verb; add a real number when you have one.", show: ["main.workspace", acc("experience")], enter: edit },
      { id: "credentials", short: "Education", title: "Licenses, certifications and education", sub: "Licenses and certifications first if your field requires them.", show: ["main.workspace", acc("licenses"), acc("education")], enter: edit },
      { id: "extras", short: "Extras", title: "Projects, volunteering and more", sub: "Optional sections that help when you’re new or switching fields. Skip any that don’t fit.", show: ["main.workspace", acc("projects"), acc("volunteer"), acc("tools"), acc("awards"), acc("extra")], enter: edit },
      { id: "polish", short: "Polish", title: "Polish your bullets and match a job", sub: "Optional: improve bullets with proven formulas, or paste a job posting to check your keywords.", show: ["main.workspace", ".editor .ptabs", ".editor .meter"], enter: function () { R.switchTab("helper"); } },
      { id: "review", short: "Review", title: "Review and preview", sub: "Check your strength score, choose a layout and section order, then download your PDF or copy plain text for online forms.", show: ["main.workspace", ".editor .meter", acc("order"), ".preview-col"], review: true, enter: function () { edit(); setTimeout(function () { if (fitPaper) fitPaper(); }, 30); } }
    ],
    finish: function () { if (R.downloadPdf) R.downloadPdf(); else window.print(); },
    onStep: function () { setTimeout(function () { if (fitPaper) fitPaper(); }, 30); }
  });
  var fitPaper = window.SRFitPaper ? SRFitPaper() : function () {};
  if (SR.param("print") === "1" || SR.param("pdf") === "1") W.go(8, false);
  var flag = document.getElementById("savedFlag");
  if (flag) new MutationObserver(function () { if (flag.style.visibility === "visible") W.saved("Saved in this browser ✓"); }).observe(flag, { attributes: true, attributeFilter: ["style"] });
  document.getElementById("pane-edit").addEventListener("input", function () { setTimeout(function () { if (!R.state.doc.isSample) W.saved("Saved ✓"); }, 400); });
  window.SRResumeWizard = W;
});
