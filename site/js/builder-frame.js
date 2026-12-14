/* Loads the resume / LinkedIn builder into the site frame.
   Multi-file: builder/<doc>.html plus this page's ?p= / ?step= query.
   Single file: the inlined builder document (window.SRB_DOCS) as srcdoc, with params taken from the hash
   route (#resume-builder/p=rn&step=nclex). */
(function () {
  var frames = document.querySelectorAll("iframe.srb-frame");
  if (!frames.length) return;
  function paramsFromHash(raw) { var i = raw.indexOf("/"); return i >= 0 ? raw.slice(i + 1) : ""; }
  function load(frame, params) {
    var doc = frame.getAttribute("data-builder");
    if (window.SR_SINGLE && window.SRB_DOCS) {
      var key = doc + "|" + params;
      if (frame._key === key) return;
      frame._key = key;
      var inject = "<script>window.SR_SRCDOC=true;window.SR_EMBED_PARAMS=" + JSON.stringify(params) + ";<\/script>";
      frame.srcdoc = window.SRB_DOCS[doc].replace("<!--SRB-PARAMS-->", inject);
    } else {
      var root = document.body.getAttribute("data-root") || "";
      frame.src = root + "builder/" + doc + ".html" + (location.search || "");
    }
  }
  if (window.SR_SINGLE) {
    function onRoute(raw) {
      raw = raw || (location.hash || "").replace(/^#/, "");
      var base = raw.split("/")[0];
      if (base === "resume") base = "resume-builder";
      frames.forEach(function (f) {
        var page = f.getAttribute("data-builder") === "resume" ? "resume-builder" : "linkedin-builder";
        if (page === base) load(f, paramsFromHash(raw));
      });
    }
    window.addEventListener("sr:route", function (e) { onRoute(e.detail); });
    onRoute();
  } else {
    frames.forEach(function (f) { load(f, ""); });
  }
})();
