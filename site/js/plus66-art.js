/* SkillReceipt v67: six animated clipart scenes for the homepage Plus carousel.
   Inline SVG only (no images, no libraries). Motion is CSS (css/plus65.css, classes p66-*), transform/opacity only,
   started when the carousel is in view and stopped for prefers-reduced-motion. The resting (un-animated) state of every
   scene is its finished picture, so reduced motion shows a complete illustration. Palette: site navy/blue + the accents
   already used on the site (green, warm coral, cream gold). */
(function () {
  var FONT = 'font-family="Noto Sans, system-ui, sans-serif"';
  function defs(p) {
    function lg(id, a, b, vert) { return '<linearGradient id="' + p + id + '" x1="0" y1="0" x2="' + (vert === false ? 1 : 0) + '" y2="' + (vert === false ? 0 : 1) + '"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>'; }
    return "<defs>" + lg("b", "#3C86FF", "#004FCB") + lg("n", "#1B3F96", "#001C52") + lg("w", "#FFFFFF", "#DCE8FF") + lg("y", "#FFE07A", "#F2A900") + lg("c", "#FF9770", "#E5532D") + lg("g", "#46C682", "#1F8A4C") +
      '<radialGradient id="' + p + 'glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#6FA3FF" stop-opacity=".6"/><stop offset="1" stop-color="#6FA3FF" stop-opacity="0"/></radialGradient>' +
      '<filter id="' + p + 's" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="9" stdDeviation="8" flood-color="#00103A" flood-opacity=".55"/></filter>' +
      '<filter id="' + p + 's2" x="-25%" y="-25%" width="150%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#00103A" flood-opacity=".4"/></filter>' +
      "</defs>";
  }
  function wrap(label, body) { return '<svg class="plus65-art" viewBox="0 0 480 340" role="img" aria-label="' + label + '" focusable="false">' + body + "</svg>"; }
  function back(p, cx, cy, r) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#' + p + 'glow)"/><ellipse cx="240" cy="318" rx="190" ry="13" fill="#00103A" opacity=".38"/>'; }
  function spark(x, y, s, d, fill) { return '<g transform="translate(' + x + " " + y + ") scale(" + s + ')"><path class="p66-tw" style="--d:' + d + 's" d="M0-12l3.4 8.6L12 0l-8.6 3.4L0 12l-3.4-8.6L-12 0l8.6-3.4z" fill="' + (fill || "#FFE07A") + '"/></g>'; }
  function bar(x, y, w, c, h) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (h || 8) + '" rx="' + ((h || 8) / 2) + '" fill="' + (c || "#BFD3FF") + '"/>'; }

  var A = {};

  /* 1. Every Make Money guide: guide books + an open guide with Costs / Rules / Scams and a Week 1 plan checklist, unlocked */
  A.guides = (function () {
    var p = "pg";
    function book(x, y, w, h, fill, band, bandC, cls, d) {
      return '<g class="' + (cls || "") + '" style="--d:' + (d || 0) + 's"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="7" fill="' + fill + '"/>' +
        '<rect x="' + x + '" y="' + y + '" width="16" height="' + h + '" rx="7" fill="#000" opacity=".16"/>' +
        '<rect x="' + (x + band) + '" y="' + y + '" width="8" height="' + h + '" fill="' + bandC + '"/>' +
        '<rect x="' + (x + w - 13) + '" y="' + (y + 5) + '" width="11" height="' + (h - 10) + '" rx="3" fill="#fff"/>' +
        '<path d="M' + (x + w - 11) + " " + (y + 11) + "h7M" + (x + w - 11) + " " + (y + 17) + "h7M" + (x + w - 11) + " " + (y + 23) + 'h7" stroke="#BFD3FF" stroke-width="1.6"/></g>';
    }
    var body = defs(p) + back(p, 250, 170, 165) +
      '<g filter="url(#' + p + 's2)">' + book(30, 266, 176, 32, "url(#" + p + "n)", 70, "#F2A900") + book(46, 234, 148, 32, "url(#" + p + "b)", 100, "#fff") + book(60, 202, 120, 32, "url(#" + p + "w)", 40, "#E5532D", "p66-bob", 0).replace('fill="#000" opacity=".16"', 'fill="#004FCB" opacity=".9"') + "</g>" +
      /* open guide */
      '<g filter="url(#' + p + 's)"><path d="M146 102Q228 86 303 106Q378 86 460 102V286Q378 272 303 292Q228 272 146 286Z" fill="url(#' + p + 'n)"/></g>' +
      '<path d="M158 94Q230 80 303 100V274Q230 258 158 270Z" fill="#fff" stroke="#BFD3FF" stroke-width="2"/>' +
      '<path d="M307 100Q376 80 448 94V270Q376 258 307 274Z" fill="url(#' + p + 'w)" stroke="#BFD3FF" stroke-width="2"/>' +
      '<rect x="297" y="100" width="12" height="174" fill="#001C52" opacity=".13"/>' +
      /* left page: costs / rules / scams */
      '<g><circle cx="184" cy="132" r="15" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="2"/><text x="184" y="139" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="19" fill="#7A4D00">$</text>' +
      '<text x="209" y="133" ' + FONT + ' font-weight="800" font-size="17" fill="#001C52">Costs</text>' + bar(209, 142, 62) + "</g>" +
      '<g><rect x="169" y="165" width="30" height="30" rx="8" fill="url(#' + p + 'b)"/><path d="M177 175h14M177 181h14M177 187h9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' +
      '<text x="209" y="184" ' + FONT + ' font-weight="800" font-size="17" fill="#001C52">Rules</text>' + bar(209, 193, 56) + "</g>" +
      '<g><path d="M184 207l15 5v11c0 9-7 14-15 17-8-3-15-8-15-17v-11z" fill="url(#' + p + 'c)" stroke="#B53A18" stroke-width="2"/><path d="M184 216v10M184 232v2" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>' +
      '<text x="209" y="233" ' + FONT + ' font-weight="800" font-size="17" fill="#001C52">Scams</text>' + bar(209, 242, 60) + "</g>" +
      /* right page: week 1 plan */
      '<text x="330" y="128" ' + FONT + ' font-weight="800" font-size="18" fill="#001C52">Week 1 plan</text>' + bar(330, 137, 70, "#004FCB", 5) +
      [166, 202, 238].map(function (y, i) {
        return '<rect x="330" y="' + (y - 16) + '" width="24" height="24" rx="7" fill="#fff" stroke="#004FCB" stroke-width="2.6"/>' +
          '<path class="p66-tick" style="--d:' + (0.4 + i * 0.7) + 's" d="M336 ' + (y - 4) + "l5 5 9-11" + '" fill="none" stroke="#1F8A4C" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>' +
          bar(364, y - 12, [74, 60, 82][i], "#BFD3FF", 9) + bar(364, y + 1, [44, 52, 34][i], "#DCE8FF", 6);
      }).join("") +
      /* page turn */
      '<path class="p66-page" d="M307 100Q376 80 448 94V270Q376 258 307 274Z" fill="url(#' + p + 'w)" stroke="#BFD3FF" stroke-width="2"/>' +
      /* unlocked padlock */
      '<g class="p66-bob" style="--d:.6s"><g transform="translate(424 52)"><path class="p66-lift" d="M-13 2V-9a13 13 0 0 1 26 0V-6" fill="none" stroke="#E7EEFF" stroke-width="6.5" stroke-linecap="round"/>' +
      '<rect x="-23" y="0" width="46" height="34" rx="9" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="2"/><circle cx="0" cy="15" r="4.6" fill="#7A4D00"/><path d="M0 18v8" stroke="#7A4D00" stroke-width="3.4" stroke-linecap="round"/>' +
      '<g transform="translate(20 30)"><circle r="11" fill="url(#' + p + 'b)" stroke="#fff" stroke-width="2.4"/><path d="M-5 0h10M0-5v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></g></g></g>' +
      spark(100, 84, 1, 0) + spark(466, 226, .8, 1.1) + spark(30, 190, .7, 1.9, "#fff");
    return wrap("Illustration: a stack of guide books and an open guide with Costs, Rules, Scams and a Week 1 plan checklist, unlocked by Plus", body);
  })();

  /* 2. No ads: a browser window; ad blocks pop away and leave a clean page with an Ad-free badge */
  A.noads = (function () {
    var p = "pn";
    function ad(x, y, w, h, grad, cls, d, label) {
      return '<g class="p66-ad ' + cls + '" style="--d:' + d + 's"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="url(#' + p + grad + ')" stroke="#fff" stroke-width="2.5"/>' +
        '<rect x="' + (x + 8) + '" y="' + (y + 8) + '" width="34" height="17" rx="8.5" fill="#fff"/><text x="' + (x + 25) + '" y="' + (y + 21) + '" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="12" fill="#B53A18">AD</text>' +
        '<circle cx="' + (x + w - 15) + '" cy="' + (y + 15) + '" r="8" fill="#fff" opacity=".9"/><path d="M' + (x + w - 18.5) + " " + (y + 11.5) + "l7 7m0-7l-7 7" + '" stroke="#B53A18" stroke-width="2.2" stroke-linecap="round"/>' +
        bar(x + 12, y + h - 30, w * 0.5, "#fff", 8).replace('fill="#fff"', 'fill="#fff" opacity=".85"') + '<rect x="' + (x + w - 62) + '" y="' + (y + h - 36) + '" width="50" height="22" rx="11" fill="#fff"/></g>';
    }
    function burst(cx, cy, d) {
      var s = "";
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; s += '<path d="M' + (Math.cos(a) * 10).toFixed(1) + " " + (Math.sin(a) * 10).toFixed(1) + "L" + (Math.cos(a) * 24).toFixed(1) + " " + (Math.sin(a) * 24).toFixed(1) + '" stroke="#FFE07A" stroke-width="4" stroke-linecap="round"/>'; }
      return '<g transform="translate(' + cx + " " + cy + ')"><g class="p66-burst" style="--d:' + d + 's">' + s + "</g></g>";
    }
    var body = defs(p) + back(p, 240, 175, 170) +
      /* window */
      '<g filter="url(#' + p + 's)"><rect x="62" y="30" width="356" height="262" rx="18" fill="#fff"/></g>' +
      '<path d="M62 48a18 18 0 0 1 18-18h320a18 18 0 0 1 18 18v28H62z" fill="url(#' + p + 'n)"/>' +
      '<circle cx="86" cy="53" r="6" fill="#FF8A65"/><circle cx="106" cy="53" r="6" fill="#FFD25E"/><circle cx="126" cy="53" r="6" fill="#46C682"/>' +
      '<rect x="150" y="42" width="236" height="22" rx="11" fill="#E8F0FF"/><path d="M166 50.5v-2.5a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="#1F8A4C" stroke-width="2"/><rect x="164" y="50" width="13" height="9" rx="2.5" fill="#1F8A4C"/>' +
      '<text x="186" y="58" ' + FONT + ' font-weight="700" font-size="12.5" fill="#25407F">skillreceipt.com</text>' +
      /* clean page */
      '<rect x="82" y="92" width="316" height="78" rx="12" fill="url(#' + p + 'b)"/>' +
      '<rect x="98" y="108" width="132" height="14" rx="7" fill="#fff"/><rect x="98" y="130" width="96" height="9" rx="4.5" fill="#fff" opacity=".7"/><rect x="98" y="146" width="84" height="10" rx="5" fill="#FFE07A"/>' +
      '<g transform="translate(330 100)"><rect x="0" y="0" width="52" height="62" rx="8" fill="#fff"/><path d="M10 14h32M10 24h24M10 34h28" stroke="#BFD3FF" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="46" r="9" fill="#1F8A4C"/><path d="M31.5 46l3.2 3.2 5.6-6.6" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      [0, 1, 2].map(function (i) { var x = 82 + i * 108; return '<rect x="' + x + '" y="186" width="100" height="92" rx="12" fill="#F1F6FF" stroke="#DCE8FF" stroke-width="2"/><rect x="' + (x + 10) + '" y="196" width="80" height="34" rx="8" fill="' + ["#BFD3FF", "#DCE8FF", "#BFD3FF"][i] + '"/>' + bar(x + 10, 240, 70, "#8FB0F0", 8) + bar(x + 10, 255, 48, "#BFD3FF", 7); }).join("") +
      /* ads that pop away */
      ad(84, 86, 312, 62, "c", "p66-ad1", 0) + ad(278, 164, 126, 112, "y", "p66-ad2", 0.25) + ad(80, 232, 186, 50, "c", "p66-ad3", 0.5) +
      burst(240, 118, 0) + burst(342, 220, 0.25) + burst(170, 256, 0.5) +
      /* ad-free badge */
      '<g transform="translate(396 236)"><g class="p66-badge"><path d="M0-44l38 12v26c0 24-17 40-38 50-21-10-38-26-38-50v-26z" fill="url(#' + p + 'g)" stroke="#fff" stroke-width="4"/><path d="M-17-4l12 12 24-26" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g></g>' +
      '<g class="p66-badge" style="--d:.15s"><rect x="268" y="278" width="128" height="30" rx="15" fill="url(#' + p + 'n)" stroke="#fff" stroke-width="2.5"/><text x="332" y="299" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="16" letter-spacing=".6" fill="#fff">AD-FREE</text></g>' +
      spark(44, 100, .9, 0) + spark(452, 80, 1, .9) + spark(446, 168, .7, 1.7, "#fff");
    return wrap("Illustration: a web page where ad blocks pop away, leaving a clean page and an ad-free badge", body);
  })();

  /* 3. Job alerts by email: bell + envelope with a letter, phone with an alert notification sliding in, Daily/Weekly */
  A.alerts = (function () {
    var p = "pj";
    var body = defs(p) + back(p, 250, 170, 165) +
      /* phone */
      '<g filter="url(#' + p + 's)"><rect x="262" y="14" width="168" height="304" rx="30" fill="url(#' + p + 'n)"/></g>' +
      '<rect x="272" y="26" width="148" height="280" rx="22" fill="url(#' + p + 'w)"/>' +
      '<rect x="318" y="33" width="56" height="12" rx="6" fill="#001C52"/>' +
      '<text x="346" y="92" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="36" fill="#001C52">9:41</text>' +
      '<text x="346" y="112" text-anchor="middle" ' + FONT + ' font-weight="600" font-size="12.5" fill="#46619E">Today</text>' +
      /* notification cards */
      '<g class="p66-note" style="--d:.2s"><rect x="280" y="130" width="132" height="64" rx="14" fill="#fff" stroke="#BFD3FF" stroke-width="2" filter="url(#' + p + 's2)"/>' +
      '<rect x="290" y="141" width="34" height="34" rx="9" fill="url(#' + p + 'b)"/><path d="M299 152h16M299 158h12M299 164h14" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="316" cy="168" r="6.5" fill="#1F8A4C" stroke="#fff" stroke-width="2"/>' +
      '<text x="332" y="154" ' + FONT + ' font-weight="800" font-size="14" fill="#001C52">Job alert</text>' +
      bar(332, 162, 70, "#8FB0F0", 7) + bar(332, 175, 48, "#BFD3FF", 6) + "</g>" +
      '<g class="p66-note" style="--d:.9s"><rect x="280" y="204" width="132" height="58" rx="14" fill="#fff" stroke="#DCE8FF" stroke-width="2" opacity=".96"/>' +
      '<rect x="290" y="214" width="34" height="34" rx="9" fill="#DCE8FF"/><rect x="298" y="223" width="18" height="14" rx="3" fill="#004FCB"/><path d="M298 225l9 7 9-7" fill="none" stroke="#fff" stroke-width="2"/>' +
      '<text x="332" y="228" ' + FONT + ' font-weight="800" font-size="11.5" fill="#001C52">Weekly digest</text>' + bar(332, 237, 62, "#BFD3FF", 7) + "</g>" +
      '<rect x="326" y="290" width="40" height="5" rx="2.5" fill="#001C52" opacity=".35"/>' +
      /* envelope: back, open flap behind, letter rising out, front pocket, closed flap that folds away */
      '<g filter="url(#' + p + 's)"><rect x="34" y="216" width="208" height="96" rx="16" fill="url(#' + p + 'n)"/></g>' +
      '<path class="p66-flapb" d="M34 232a16 16 0 0 1 16-16L138 166l88 50a16 16 0 0 1 16 16z" fill="#16407F" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>' +
      '<g class="p66-letter"><rect x="58" y="182" width="160" height="78" rx="10" fill="#fff" stroke="#BFD3FF" stroke-width="2"/><rect x="72" y="196" width="30" height="30" rx="8" fill="url(#' + p + 'b)"/><path d="M80 206h14M80 212h10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>' +
      '<text x="112" y="209" ' + FONT + ' font-weight="800" font-size="15" fill="#001C52">New matches</text>' + bar(112, 217, 78, "#BFD3FF", 7) + bar(72, 238, 132, "#DCE8FF", 8) + "</g>" +
      '<path d="M34 232a16 16 0 0 1 16-16h176a16 16 0 0 1 16 16v64a16 16 0 0 1-16 16H50a16 16 0 0 1-16-16z" fill="url(#' + p + 'b)"/>' +
      '<path d="M40 306L138 252l98 54" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path class="p66-flap" d="M34 232a16 16 0 0 1 16-16h176a16 16 0 0 1 16 16L148 280a20 20 0 0 1-20 0z" fill="url(#' + p + 'n)" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>' +
      /* bell */
      '<g transform="translate(118 18)"><circle class="p66-ping" cx="22" cy="46" r="26" fill="none" stroke="#FFE07A" stroke-width="3"/>' +
      '<g class="p66-ring"><path d="M-30 20Q-38 46-46 56M-30 20Q-38 46-46 56" fill="none"/><rect x="-6" y="-6" width="12" height="12" rx="6" fill="#C98A00"/>' +
      '<path d="M0 0c-26 0-36 20-36 44v18l-12 14h96l-12-14V44C36 20 26 0 0 0z" transform="translate(22 6) scale(.96)" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="2.4"/>' +
      '<path d="M-8 28c4-8 10-12 18-13" transform="translate(22 6)" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M2 82a14 12 0 0 0 40 0z" transform="translate(0 -2)" fill="#C98A00"/></g>' +
      '<path class="p66-wave" d="M-22 34q-9 14 0 28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path class="p66-wave" style="--d:.15s" d="M-34 26q-14 22 0 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>' +
      '<path class="p66-wave" d="M66 34q9 14 0 28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path class="p66-wave" style="--d:.15s" d="M78 26q14 22 0 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>' +
      '<g transform="translate(58 14)"><circle r="14" fill="url(#' + p + 'c)" stroke="#fff" stroke-width="3"/><text x="0" y="5.4" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="15" fill="#fff">1</text></g></g>' +
      /* daily / weekly */
      '<g transform="translate(40 124)"><rect x="0" y="0" width="76" height="30" rx="15" fill="#fff"/><text x="38" y="20.5" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="14" fill="#004FCB">Daily</text>' +
      '<rect x="84" y="0" width="86" height="30" rx="15" fill="#001C52" stroke="#6FA3FF" stroke-width="2"/><text x="127" y="20.5" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="14" fill="#fff">Weekly</text></g>' +
      spark(236, 52, .9, 0) + spark(448, 330 - 270, .7, 1.3, "#fff");
    return wrap("Illustration: a job alert notification arriving on a phone, an envelope with a letter and a ringing bell, with Daily and Weekly choices", body);
  })();

  /* 4. Internship & apprenticeship alerts: graduation cap on books, toolbox, ringing bell, federal USAJOBS ribbon */
  A.interns = (function () {
    var p = "pi";
    var body = defs(p) + back(p, 240, 175, 170) +
      /* floating cards */
      '<g class="p66-bob" style="--d:.2s"><g filter="url(#' + p + 's2)"><rect x="30" y="34" width="132" height="56" rx="14" fill="#fff" stroke="#BFD3FF" stroke-width="2"/></g>' +
      '<g transform="translate(54 62)"><path d="M0-14l4.3 9 9.7 1.3-7 6.8 1.7 9.6L0 8l-8.7 4.7 1.7-9.6-7-6.8 9.7-1.3z" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="1.6"/></g>' +
      '<text x="78" y="58" ' + FONT + ' font-weight="800" font-size="15" fill="#001C52">Pathways</text>' + bar(78, 67, 62, "#BFD3FF", 7) + "</g>" +
      '<g class="p66-bob" style="--d:1s"><g filter="url(#' + p + 's2)"><rect x="318" y="34" width="132" height="56" rx="14" fill="#fff" stroke="#BFD3FF" stroke-width="2"/></g>' +
      '<g transform="translate(342 62)"><rect x="-13" y="-9" width="26" height="19" rx="4" fill="url(#' + p + 'b)"/><path d="M-6-9v-4h12v4" fill="none" stroke="#001C52" stroke-width="2.6"/><path d="M-13 0h26" stroke="#fff" stroke-width="2"/></g>' +
      '<text x="366" y="58" ' + FONT + ' font-weight="800" font-size="15" fill="#001C52">Internship</text>' + bar(366, 67, 62, "#BFD3FF", 7) + "</g>" +
      /* bell */
      '<g transform="translate(240 20)"><circle class="p66-ping" cx="0" cy="48" r="28" fill="none" stroke="#FFE07A" stroke-width="3"/>' +
      '<g class="p66-ring"><rect x="-6" y="-2" width="12" height="12" rx="6" fill="#C98A00"/><path d="M0 0c-26 0-36 20-36 44v18l-12 14h96l-12-14V44C36 20 26 0 0 0z" transform="translate(0 6) scale(.98)" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="2.4"/>' +
      '<path d="M-14 28c4-9 10-13 18-14" transform="translate(0 6)" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/><path d="M-14 84a14 12 0 0 0 28 0z" fill="#C98A00"/></g>' +
      '<path class="p66-wave" d="M-54 40q-10 16 0 32" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path class="p66-wave" style="--d:.15s" d="M-68 30q-16 26 0 52" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>' +
      '<path class="p66-wave" d="M54 40q10 16 0 32" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path class="p66-wave" style="--d:.15s" d="M68 30q16 26 0 52" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>' +
      '<g transform="translate(34 14)"><rect x="-22" y="-12" width="44" height="24" rx="12" fill="url(#' + p + 'c)" stroke="#fff" stroke-width="2.6"/><text x="0" y="5.5" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="13" fill="#fff">NEW</text></g></g>' +
      /* books under the cap */
      '<g filter="url(#' + p + 's2)"><rect x="52" y="250" width="190" height="34" rx="8" fill="url(#' + p + 'n)"/><rect x="52" y="250" width="16" height="34" rx="8" fill="#000" opacity=".18"/><rect x="100" y="250" width="8" height="34" fill="#F2A900"/><rect x="226" y="255" width="12" height="24" rx="3" fill="#fff"/>' +
      '<rect x="68" y="216" width="160" height="34" rx="8" fill="url(#' + p + 'b)"/><rect x="68" y="216" width="16" height="34" rx="8" fill="#001C52" opacity=".28"/><rect x="118" y="216" width="8" height="34" fill="#fff"/><rect x="212" y="221" width="12" height="24" rx="3" fill="#fff"/></g>' +
      /* graduation cap */
      '<g class="p66-cap"><g filter="url(#' + p + 's2)"><path d="M96 168v32c0 8 24 20 52 20s52-12 52-20v-32z" fill="url(#' + p + 'n)"/>' +
      '<path d="M54 156L148 124l94 32-94 32z" fill="url(#' + p + 'b)" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" stroke-linejoin="round"/></g>' +
      '<path d="M148 124l94 32-94 32z" fill="#001C52" opacity=".16"/><circle cx="148" cy="156" r="6.5" fill="url(#' + p + 'y)"/>' +
      '<g class="p66-tassel"><path d="M148 156L224 164V200" fill="none" stroke="#F2A900" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M216 198h16l4 22h-24z" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="1.6"/></g></g>' +
      /* toolbox */
      '<g class="p66-wrench"><g transform="translate(374 150) rotate(16)"><path d="M-5-6v-8C-17-16-19-32-9-39v11l9 6 9-6v-11C19-32 17-16 5-14v8L5 52a5 5 0 0 1-10 0z" fill="#E8EEF9" stroke="#5F7DB8" stroke-width="2.4" stroke-linejoin="round"/><rect x="-2" y="2" width="4" height="40" rx="2" fill="#fff" opacity=".8"/></g></g>' +
      '<path d="M330 198v-14a14 14 0 0 1 14-14h40a14 14 0 0 1 14 14v14" fill="none" stroke="#DCE8FF" stroke-width="7" stroke-linecap="round"/>' +
      '<g filter="url(#' + p + 's)"><rect x="288" y="206" width="170" height="82" rx="14" fill="url(#' + p + 'c)"/></g>' +
      '<rect x="288" y="238" width="170" height="10" fill="#B53A18" opacity=".55"/>' +
      '<g class="p66-lid"><rect x="288" y="196" width="170" height="30" rx="12" fill="url(#' + p + 'c)" stroke="#B53A18" stroke-width="2"/><rect x="288" y="214" width="170" height="8" fill="#B53A18" opacity=".35"/></g>' +
      '<rect x="360" y="226" width="26" height="32" rx="7" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="2"/><circle cx="373" cy="241" r="4" fill="#7A4D00"/>' +
      '<rect x="304" y="262" width="30" height="7" rx="3.5" fill="#fff" opacity=".55"/><rect x="412" y="262" width="30" height="7" rx="3.5" fill="#fff" opacity=".55"/>' +
      /* USAJOBS ribbon */
      '<g transform="translate(240 316)"><rect x="-96" y="-24" width="192" height="32" rx="16" fill="url(#' + p + 'n)" stroke="#fff" stroke-width="2.6"/><text x="0" y="-2" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="15.5" letter-spacing=".5" fill="#fff">Federal · USAJOBS</text></g>' +
      spark(26, 168, .8, 0.4) + spark(462, 150, .9, 1.2, "#fff");
    return wrap("Illustration: a graduation cap on books, a toolbox and a ringing bell for federal internship and apprenticeship alerts from USAJOBS", body);
  })();

  /* 5. Application tracker: kanban board, a card moves Applied > Interview > Offer (a generic board, no outcome text) */
  A.tracker = (function () {
    var p = "pk", cols = [["Saved", 44], ["Applied", 146], ["Interview", 248], ["Offer", 350]];
    function card(x, y, stripe, w1, w2) {
      return '<g filter="url(#' + p + 's2)"><rect x="' + x + '" y="' + y + '" width="92" height="58" rx="10" fill="#fff"/></g><rect x="' + x + '" y="' + y + '" width="7" height="58" rx="3.5" fill="' + stripe + '"/>' +
        '<circle cx="' + (x + 24) + '" cy="' + (y + 20) + '" r="9" fill="#DCE8FF"/><path d="M' + (x + 20) + " " + (y + 20) + "h8M" + (x + 24) + " " + (y + 16) + 'v8" stroke="#004FCB" stroke-width="0"/>' +
        bar(x + 40, y + 14, w1, "#001C52", 8).replace('fill="#001C52"', 'fill="#25407F"') + bar(x + 40, y + 27, w2, "#BFD3FF", 6) + bar(x + 14, y + 40, 62, "#DCE8FF", 7);
    }
    var body = defs(p) + back(p, 240, 175, 175) +
      '<g filter="url(#' + p + 's)"><rect x="26" y="26" width="428" height="282" rx="20" fill="#EAF1FF"/></g>' +
      '<path d="M26 46a20 20 0 0 1 20-20h388a20 20 0 0 1 20 20v26H26z" fill="url(#' + p + 'n)"/>' +
      '<circle cx="50" cy="49" r="5.5" fill="#FF8A65"/><circle cx="68" cy="49" r="5.5" fill="#FFD25E"/><circle cx="86" cy="49" r="5.5" fill="#46C682"/>' +
      '<text x="112" y="55" ' + FONT + ' font-weight="800" font-size="16" fill="#fff">Application tracker</text>' +
      cols.map(function (c, i) {
        var x = c[1];
        return '<rect x="' + x + '" y="84" width="92" height="212" rx="12" fill="#D4E2FF"/><rect x="' + x + '" y="84" width="92" height="30" rx="12" fill="#BFD3FF"/><rect x="' + x + '" y="100" width="92" height="14" fill="#BFD3FF"/>' +
          '<text x="' + (x + 46) + '" y="105" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="14" fill="#001C52">' + c[0] + "</text>";
      }).join("") +
      /* static cards */
      card(44, 124, "#8FB0F0", 34, 22) + card(44, 190, "#8FB0F0", 30, 26) +
      card(146, 124, "#F2A900", 36, 20) +
      card(248, 124, "#46C682", 32, 24) +
      '<rect x="350" y="124" width="92" height="58" rx="10" fill="none" stroke="#8FB0F0" stroke-width="2.4" stroke-dasharray="6 6"/>' +
      /* moving card + pointer */
      '<g class="p66-move"><g filter="url(#' + p + 's)"><rect x="146" y="190" width="92" height="58" rx="10" fill="url(#' + p + 'b)" stroke="#fff" stroke-width="2.4"/></g><rect x="146" y="190" width="7" height="58" rx="3.5" fill="#FFE07A"/>' +
      '<circle cx="170" cy="210" r="9" fill="#fff"/><rect x="186" y="204" width="40" height="8" rx="4" fill="#fff"/><rect x="186" y="217" width="26" height="6" rx="3" fill="#fff" opacity=".7"/><rect x="160" y="232" width="62" height="7" rx="3.5" fill="#fff" opacity=".45"/>' +
      '<path d="M214 232l4 24 6-8 9 13 6-4-9-13 10-1z" fill="#fff" stroke="#001C52" stroke-width="2.6" stroke-linejoin="round"/></g>' +
      spark(18, 118, .8, 0) + spark(468, 96, .8, .9, "#fff");
    return wrap("Illustration: a kanban board with Saved, Applied, Interview and Offer columns and an application card being dragged from one column to the next", body);
  })();


  /* 6. Coming soon pack: five upcoming Plus tools on a tray, with a Coming soon banner */
  A.soonpack = (function () {
    var p = "ps";
    function card(x, y, w, h, icon, label, d) {
      return '<g transform="translate(' + x + ' ' + y + ')"><g class="p66-bob" style="--d:' + d + 's"><g filter="url(#' + p + 's2)"><rect x="0" y="0" width="' + w + '" height="' + h + '" rx="14" fill="#fff" stroke="#BFD3FF" stroke-width="2"/></g>' +
        icon + '<text x="56" y="32" ' + FONT + ' font-weight="800" font-size="13.5" fill="#001C52">' + label + '</text></g></g>';
    }
    var resume = '<g transform="translate(16 12)"><rect x="0" y="0" width="26" height="32" rx="4" fill="url(#' + p + 'b)"/><path d="M6 8h14M6 14h10M6 20h12" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>';
    var talk = '<g transform="translate(16 12)"><rect x="0" y="4" width="26" height="20" rx="6" fill="url(#' + p + 'n)"/><path d="M8 24l4-4h0" fill="url(#' + p + 'n)"/><circle cx="9" cy="14" r="2" fill="#fff"/><circle cx="13.5" cy="14" r="2" fill="#fff"/><circle cx="18" cy="14" r="2" fill="#fff"/></g>';
    var pay = '<g transform="translate(16 12)"><circle cx="13" cy="16" r="13" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="1.6"/><text x="13" y="21" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="16" fill="#7A4D00">$</text></g>';
    var bell = '<g transform="translate(16 10)"><path d="M13 4c-7 0-10 6-10 12v6l-3 4h26l-3-4v-6c0-6-3-12-10-12z" fill="url(#' + p + 'y)" stroke="#C98A00" stroke-width="1.6"/><path d="M9 26a4 3.5 0 0 0 8 0" fill="#C98A00"/></g>';
    var star = '<g transform="translate(29 28)"><path class="p66-tw" d="M0-12l3.4 8.6L12 0l-8.6 3.4L0 12l-3.4-8.6L-12 0l8.6-3.4z" fill="url(#' + p + 'y)"/></g>';
    var body = defs(p) + back(p, 240, 170, 170) +
      '<g transform="translate(240 36)"><rect x="-92" y="-18" width="184" height="36" rx="18" fill="url(#' + p + 'c)" stroke="#fff" stroke-width="2.5"/><text x="0" y="6" text-anchor="middle" ' + FONT + ' font-weight="800" font-size="16" letter-spacing=".6" fill="#fff">COMING SOON</text></g>' +
      card(28, 70, 204, 48, resume, "Resume versions", 0) +
      card(248, 70, 204, 48, talk, "Interview prep", 0.15) +
      card(28, 132, 204, 48, pay, "Salary scripts", 0.3) +
      card(248, 132, 204, 48, bell, "Renewal reminders", 0.45) +
      card(138, 194, 204, 48, star, "Priority roadmaps", 0.6) +
      spark(40, 40, .8, 0) + spark(440, 48, .9, .8) + spark(60, 250, .7, 1.2, "#fff");
    return wrap("Illustration: five upcoming Plus tools — resume versions, interview prep, salary scripts, renewal reminders and priority roadmaps — marked coming soon", body);
  })();

  window.SR_PLUS66 = A;
})();
