/* LinkedIn profile kit as a step-by-step wizard (v11). */
document.addEventListener("DOMContentLoaded", function () {
  if (!window.SRWizard || !window.SRLinkedIn) return;
  var L = window.SRLinkedIn;
  var tune = function () { var i = document.getElementById("liInputs"); return i ? i.closest(".sec") : null; };
  var t = tune(); if (t) t.classList.add("sec-tune");
  var secs = document.querySelectorAll(".kit-side .sec"); if (secs[0]) secs[0].classList.add("sec-meter"); if (secs[1]) secs[1].classList.add("sec-check");
  var hasDraft = !!SR.load();
  var W = SRWizard({
    name: "linkedin", key: "sr_wz_li_step", label: "LinkedIn profile kit steps", before: "main.kit", watch: ["#kitMain"], finishLabel: "Done",
    managed: [".hero", "main.kit", ".kit-side", ".kit-side .sec", "#kitMain .kcard", "#kitMain .subnav", "#kitMain .pp", ".wz-start"],
    start: {
      html: '<div class="wz-start-in"><div class="wz-start-copy"><h3>Where should your profile kit come from?</h3><p>We draft every LinkedIn® section from a resume. Nothing is posted for you: you copy and paste what you like.</p>' +
        '<div class="wz-choices"><button type="button" class="wz-choice" data-start="mine"' + (hasDraft ? "" : " disabled") + '><strong>Use my resume</strong><small>' + (hasDraft ? "Drafts come from the resume saved in this browser." : "Build a resume first, then come back.") + '</small></button>' +
        '<a class="wz-choice" href="/resume-builder" target="_top" data-route="resume-builder"><strong>Build my resume first</strong><small>The resume builder walks you through it step by step.</small></a></div>' +
        '<p class="wz-or">Or explore a full sample profile (fictional people):</p></div><div class="wz-start-personas"></div></div>',
      bind: function (el, go) {
        var per = document.querySelector(".personas"); if (per) el.querySelector(".wz-start-personas").appendChild(per);
        el.addEventListener("click", function (e) { var b = e.target.closest("[data-start]"); if (!b || b.disabled) return; L.open("mine"); go(1); });
        el.querySelector(".wz-start-personas").addEventListener("click", function (e) { if (e.target.closest("button, a")) setTimeout(function () { go(1); }, 50); });
      }
    },
    steps: [
      { id: "start", short: "Start", title: "Start your profile kit", sub: "Use your resume or look at a sample profile.", show: [".wz-start"] },
      { id: "basics", short: "Basics", title: "Tell us your target", sub: "Target role, specialty and your best proof. Every section updates from these.", show: ["main.kit", ".kit-side", ".sec-tune"] },
      { id: "headline", short: "Headline", title: "Headline", sub: "Pick one of 6 options (220 characters max).", show: ["main.kit", "#k-head"] },
      { id: "about", short: "About", title: "About section", sub: "A first-person story with proof. Edit it, then copy it.", show: ["main.kit", "#k-about"] },
      { id: "experience", short: "Experience", title: "Experience, rewritten for LinkedIn", sub: "Shorter and more human than resume bullets.", show: ["main.kit", "#k-exp"] },
      { id: "skills", short: "Skills", title: "Skills", sub: "Choose your top 5, then the full list.", show: ["main.kit", "#k-skills"] },
      { id: "featured", short: "Featured", title: "Featured: proof people can click", sub: "Ideas for links, documents and posts to pin.", show: ["main.kit", "#k-feat"] },
      { id: "look", short: "Photo", title: "Banner and photo", sub: "Download a banner and check your photo.", show: ["main.kit", "#k-banner", "#k-photo"] },
      { id: "url", short: "URL", title: "Custom URL and recommendations", sub: "Claim a clean profile URL and ask for a recommendation.", show: ["main.kit", "#k-url", "#k-rec"] },
      { id: "otw", short: "Open to Work", title: "Open to Work", sub: "Choose who sees that you’re looking.", show: ["main.kit", "#k-otw"] },
      { id: "review", short: "Review", title: "Review your kit", sub: "Your completeness score and checklist. Tap any step above to go back and edit.", show: ["main.kit", ".kit-side", ".sec-meter", ".sec-check", "#kitMain .pp"], review: true }
    ],
    finish: function () { if (window.SR && SR.toast) SR.toast("Your kit is saved in this browser. Copy each section into LinkedIn yourself."); }
  });
  document.addEventListener("input", function (e) { if (e.target.matches("[data-li]") && !(L.state.doc || {}).isSample) W.saved("Saved ✓"); });
  window.SRLinkedInWizard = W;
});
