/* Roadmap -> resume hook. When a demo step that maps to a resume line is checked, offer
   "Add to my resume": it opens the resume builder on the user's own resume with that step proposed
   (SRResume.proposeStep). Nothing is added until the user approves it in the builder. */
(function () {
  var form = document.getElementById("roadmap-form");
  if (!form) return;
  var MAP = { "step-nclex": "nclex", "step-license": "nclex", "step-exp": "clinicals", "step-cert": "course" };
  var root = document.body.getAttribute("data-root") || "";
  function href(step) { return window.SR_SINGLE ? "#resume-builder/p=mine&step=" + step : root + "resume-builder?p=mine&step=" + step; }
  Object.keys(MAP).forEach(function (id) {
    var box = document.getElementById(id); if (!box) return;
    var item = box.closest(".step-item") || box.parentNode;
    var a = document.createElement("a");
    a.className = "add-resume"; a.href = href(MAP[id]); a.hidden = !box.checked;
    a.innerHTML = '<span aria-hidden="true">+</span> Add to my resume';
    a.setAttribute("aria-label", "Add this step to my resume (opens the resume builder; you approve every line)");
    item.appendChild(a);
    box.addEventListener("change", function () { a.hidden = !box.checked; });
  });
})();
