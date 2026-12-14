/* SkillReceipt ATS-friendly direct PDF generator (uses vendored jsPDF vector text, never print dialog). */
(function () {
  var SRR = window.SRR = window.SRR || {};

  function clean(s) {
    var t = window.SR && SR.plain ? SR.plain(s) : String(s == null ? "" : s);
    return t
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2192/g, "->")
      .replace(/\u2713/g, "[ok]")
      .replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2022\n]/g, " ")
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function has(a) { return a && a.length; }

  SRR.downloadPdf = function (d, layout) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      if (window.SR && SR.toast) SR.toast("PDF library still loading — please try again.");
      return false;
    }
    var jsPDF = window.jspdf.jsPDF;
    var pdf = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
    var W = 612, H = 792, M = 44, BOT = H - 44;
    var BLUE = [0, 79, 203], INK = [35, 35, 38], MUTED = [95, 100, 105], RULE = [212, 210, 208];
    layout = layout || d.layout || "classic";
    var compact = layout === "compact";
    var y = 44;

    function ensure(need) {
      if (y + need > BOT) {
        pdf.addPage();
        y = 44;
      }
    }

    function textLines(txt, x, maxW, opts) {
      opts = opts || {};
      var size = opts.size || (compact ? 9.5 : 10);
      var lh = opts.lh || size * 1.38;
      var style = opts.style || "normal";
      var color = opts.color || INK;
      var str = clean(txt);
      if (!str) return;
      pdf.setFont("helvetica", style);
      pdf.setFontSize(size);
      pdf.setTextColor(color[0], color[1], color[2]);
      var lines = pdf.splitTextToSize(str, maxW);
      lines.forEach(function (ln) {
        ensure(lh);
        pdf.text(ln, x, y);
        y += lh;
      });
    }

    function rowLeftRight(left, right, x, maxW, opts) {
      opts = opts || {};
      var size = opts.size || (compact ? 9.5 : 10);
      var lh = opts.lh || size * 1.35;
      var lStr = clean(left), rStr = clean(right);
      pdf.setFont("helvetica", opts.lStyle || "bold");
      pdf.setFontSize(size);
      var rW = rStr ? pdf.getTextWidth(rStr) + 12 : 0;
      var lLines = lStr ? pdf.splitTextToSize(lStr, Math.max(80, maxW - rW)) : [""];
      ensure(lh * lLines.length);
      pdf.setTextColor((opts.lColor || INK)[0], (opts.lColor || INK)[1], (opts.lColor || INK)[2]);
      lLines.forEach(function (ln, idx) {
        pdf.text(ln, x, y);
        if (idx === 0 && rStr) {
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(size - 0.5);
          pdf.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
          pdf.text(rStr, x + maxW, y, { align: "right" });
          pdf.setFont("helvetica", opts.lStyle || "bold");
          pdf.setFontSize(size);
          pdf.setTextColor((opts.lColor || INK)[0], (opts.lColor || INK)[1], (opts.lColor || INK)[2]);
        }
        y += lh;
      });
    }

    function bullet(txt, x, maxW) {
      var str = clean(txt);
      if (!str) return;
      var size = compact ? 9.3 : 9.8;
      var lh = size * 1.35;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(size);
      pdf.setTextColor(INK[0], INK[1], INK[2]);
      var lines = pdf.splitTextToSize(str, maxW - 12);
      ensure(lh);
      lines.forEach(function (ln, i) {
        ensure(lh);
        if (i === 0) pdf.text("-", x + 2, y);
        pdf.text(ln, x + 12, y);
        y += lh;
      });
    }

    function secHead(title, x, maxW) {
      y += compact ? 6 : 9;
      ensure(24);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(compact ? 10 : 10.5);
      pdf.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
      pdf.text(clean(title).toUpperCase(), x, y);
      y += 4;
      pdf.setDrawColor(RULE[0], RULE[1], RULE[2]);
      pdf.setLineWidth(0.8);
      pdf.line(x, y, x + maxW, y);
      y += compact ? 10 : 12;
    }

    /* Header */
    var nameLine = clean(d.name || "Your Name") + (d.credentials ? ", " + clean(d.credentials) : "");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(compact ? 18 : 20);
    pdf.setTextColor(INK[0], INK[1], INK[2]);
    pdf.text(nameLine, M, y);
    y += compact ? 16 : 18;

    if (d.title) {
      textLines(d.title, M, W - 2 * M, { size: 11, style: "bold", color: BLUE, lh: 14 });
    }
    var contact = [d.location, d.phone, d.email, d.linkedin].concat((d.links || []).map(function (l) { return l && l.url; })).filter(Boolean).map(clean);
    if (contact.length) {
      textLines(contact.join("  |  "), M, W - 2 * M, { size: 9, color: MUTED, lh: 12 });
    }
    y += 2;
    pdf.setDrawColor(BLUE[0], BLUE[1], BLUE[2]);
    pdf.setLineWidth(1.4);
    pdf.line(M, y, W - M, y);
    y += 10;

    function renderSec(k, x, maxW) {
      if (k === "summary" && d.summary) {
        secHead("Professional Summary", x, maxW);
        textLines(d.summary, x, maxW);
      } else if (k === "skills" && has(d.skills)) {
        secHead(d.family === "tech" ? "Core Skills & Keywords" : "Core Skills", x, maxW);
        textLines(d.skills.map(clean).join("  |  "), x, maxW);
      } else if (k === "licenses" && has(d.licenses)) {
        var L = d.licenses.filter(function (l) { return l && l.name; });
        if (!L.length) return;
        var anyLic = L.some(function (l) { return /licen[cs]e|CDL|board/i.test(l.name + " " + l.issuer); });
        secHead(anyLic ? "Licenses & Certifications" : "Certifications", x, maxW);
        L.forEach(function (l) {
          var meta = [l.issuer, l.id].filter(Boolean).map(clean).join(" · ");
          var dt = (l.issued ? "Issued " + clean(l.issued) : "") + (l.expires ? (l.issued ? " · " : "") + "Exp. " + clean(l.expires) : "");
          rowLeftRight(clean(l.name) + (meta ? ", " + meta : ""), dt, x, maxW, { lStyle: "bold" });
        });
      } else if (k === "skillGroups" && has(d.skillGroups)) {
        secHead("Relevant Skills & Accomplishments", x, maxW);
        d.skillGroups.forEach(function (g) {
          if (g.heading) textLines(g.heading, x, maxW, { style: "bold", lh: 13 });
          (g.bullets || []).forEach(function (b) { bullet(b, x, maxW); });
          y += 3;
        });
      } else if (k === "experience" && has(d.experience)) {
        var X = d.experience.filter(function (c) { return c.company || ((c.roles || [])[0] || {}).title; });
        if (!X.length) return;
        secHead(d.format === "hybrid" ? "Work History" : "Professional Experience", x, maxW);
        X.forEach(function (c) {
          var roles = c.roles || [];
          rowLeftRight(clean(c.company) + (c.location ? " · " + clean(c.location) : ""), c.dates || "", x, maxW, { lStyle: "bold" });
          roles.forEach(function (r) {
            if (r.title) {
              rowLeftRight(r.title, roles.length > 1 ? (r.dates || "") : "", x, maxW, { lStyle: "italic", lColor: MUTED, size: 9.6, lh: 12.5 });
            }
            (r.bullets || []).forEach(function (b) { bullet(b, x, maxW); });
          });
          y += 4;
        });
      } else if (k === "projects" && has(d.projects)) {
        var P = d.projects.filter(function (p) { return p && p.name; });
        if (!P.length) return;
        secHead("Projects", x, maxW);
        P.forEach(function (p) {
          rowLeftRight(clean(p.name) + (p.stack ? " · " + clean(p.stack) : ""), p.link || "", x, maxW, { lStyle: "bold" });
          (p.bullets || []).forEach(function (b) { bullet(b, x, maxW); });
          y += 3;
        });
      } else if (k === "education" && has(d.education)) {
        var E = d.education.filter(function (e) { return e.degree || e.school; });
        if (!E.length) return;
        secHead("Education", x, maxW);
        E.forEach(function (e) {
          rowLeftRight(e.degree || e.school, e.date || "", x, maxW, { lStyle: "bold" });
          if (e.school && e.degree) textLines(clean(e.school) + (e.location ? ", " + clean(e.location) : ""), x, maxW, { color: MUTED, lh: 12.5 });
          if (e.details) textLines(e.details, x, maxW, { color: MUTED, size: 9.2, lh: 12 });
          y += 3;
        });
      } else if (k === "tools") {
        var ks = Object.keys(d.tools || {}).filter(function (t) { return d.tools[t]; });
        if (!ks.length) return;
        secHead(d.family === "tech" ? "Technical Skills" : "Tools & Technologies", x, maxW);
        ks.forEach(function (t) {
          textLines(t + ": " + d.tools[t], x, maxW, { lh: 13 });
        });
      } else if (k === "volunteer" && has(d.volunteer)) {
        var V = d.volunteer.filter(function (v) { return v.role || v.org; });
        if (!V.length) return;
        secHead("Volunteer Experience", x, maxW);
        V.forEach(function (v) {
          rowLeftRight([v.role, v.org].filter(Boolean).map(clean).join(", "), v.dates || "", x, maxW);
          if (v.bullet) bullet(v.bullet, x, maxW);
        });
      } else if (k === "awards" && has((d.awards || []).filter(Boolean))) {
        secHead("Awards & Recognition", x, maxW);
        d.awards.forEach(function (a) { bullet(a, x, maxW); });
      } else if (k === "extra" && has(d.extra)) {
        d.extra.filter(function (ex) { return ex.heading && has(ex.items); }).forEach(function (ex) {
          secHead(ex.heading, x, maxW);
          ex.items.forEach(function (it) { bullet(it, x, maxW); });
        });
      }
    }

    var order = (d.order || []).slice();
    if (compact) {
      var pri = ["summary", "skills", "tools"];
      var rest = order.filter(function (k) { return pri.indexOf(k) < 0; });
      order = pri.filter(function (k) { return order.indexOf(k) >= 0; }).concat(rest);
    }

    if (layout === "modern") {
      var sideKeys = SRR.SIDE || ["skills", "licenses", "tools", "awards"];
      var sideOrder = order.filter(function (k) { return sideKeys.indexOf(k) >= 0; });
      var mainOrder = order.filter(function (k) { return sideKeys.indexOf(k) < 0; });
      var startY = y;
      var sideW = 166, gap = 18, mainX = M + sideW + gap, mainW = W - M - mainX;

      /* render main column first (multi-page aware), then rewind to page 1 for sidebar if it fits */
      mainOrder.forEach(function (k) { renderSec(k, mainX, mainW); });
      var endPage = pdf.getNumberOfPages();
      var endY = y;

      pdf.setPage(1);
      y = startY;
      var origEnsure = ensure;
      ensure = function (need) {
        if (y + need > BOT) {
          if (pdf.getCurrentPageInfo().pageNumber < endPage) pdf.setPage(pdf.getCurrentPageInfo().pageNumber + 1);
          else pdf.addPage();
          y = 44;
        }
      };
      sideOrder.forEach(function (k) { renderSec(k, M, sideW); });
      ensure = origEnsure;
      pdf.setPage(pdf.getNumberOfPages());
      y = Math.max(y, endY);
    } else {
      order.forEach(function (k) { renderSec(k, M, W - 2 * M); });
    }

    if (d.isSample) {
      y += 10;
      ensure(18);
      textLines("Fictional sample by SkillReceipt: the person, employers, ID numbers and figures are invented for illustration.", M, W - 2 * M, { size: 8, color: MUTED, lh: 11 });
    }

    var fname = ((window.SR && SR.slug ? SR.slug(d.name) : "") || "resume") + ".pdf";
    pdf.save(fname);
    if (window.SR && SR.toast) SR.toast("Downloaded " + fname);
    return fname;
  };
})();
