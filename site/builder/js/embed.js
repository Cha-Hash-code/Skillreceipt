/* Builder embed glue: marks the page as embedded when it runs inside the site's frame, and routes
   builder tab links through the parent page (hash routes in the single-file preview). */
(function () {
  var embedded = false; try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
  if (embedded) document.documentElement.className += " embedded";
  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[data-route]") : null;
    if (!a || !window.SR_SRCDOC) return;
    e.preventDefault();
    try { window.parent.location.hash = "#" + a.getAttribute("data-route"); } catch (err) {}
  });
})();
