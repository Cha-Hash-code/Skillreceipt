/* SkillReceipt v72/v73: estimated license and certification fees + a cost checklist for saved roadmaps.
   Data: data/fees.js (window.SR_FEES), built by tools/make_fees.py from official board/agency pages and certification
   issuers' own pages. Every amount carries its source and the date we checked it. Anything we couldn't verify shows
   "Fee not listed. Check the official page." and is left out of the total. No external calls from the browser.
   Hooks (no edits to statecheck.js or jobs-directory.js):
     - "sr:statecheck" event (state license pop-up opened) -> fee line under each license + new "Cost and exams" text
     - cert cards (.cert-card) -> fee line replaces the "Cost" line when we have a fee
     - #certs section -> "Estimate your costs" checklist; tick boxes only on a roadmap saved to the account
       (picks are stored on the saved roadmap record as `fp`, synced with the rest of the account) */
(function () {
  if (window.SR_FEES72) return;
  var F = window.SR_FEES || { lic: {}, cert: {} };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var NAME = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands", PR: "Puerto Rico", VI: "U.S. Virgin Islands" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function day(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? MON[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] : ""; }
  function money(a) { return "$" + (Math.round(a * 100) % 100 ? a.toFixed(2) : String(Math.round(a))).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function state() { var s = lsGet("sr_state"); return NAME[s] ? s : ""; }
  /* ---- lookups ---- */
  function licFee(st, name) {
    var T = F.lic && F.lic[st]; if (!T) return null;
    var n = norm(name); if (!n) return null;
    if (T[n]) return T[n];
    var best = null;
    Object.keys(T).forEach(function (k) { if (!best && !T[k].x && (n.indexOf(k + " ") === 0 || k.indexOf(n + " ") === 0)) best = T[k]; });
    return best;
  }
  var CIDX = null;
  function certFee(name, org) {
    if (!CIDX) { CIDX = {}; Object.keys(F.cert || {}).forEach(function (id) { var e = F.cert[id]; e.id = id; CIDX[norm(e.n) + "|" + norm(e.o)] = e; if (!CIDX["n|" + norm(e.n)]) CIDX["n|" + norm(e.n)] = e; else CIDX["n|" + norm(e.n)] = "dup"; }); }
    var e = CIDX[norm(name) + "|" + norm(org)];
    if (!e && !org) { e = CIDX["n|" + norm(name)]; if (e === "dup") e = null; }
    return e || null;
  }
  /* ---- one fee line: "Est. $X, from <issuer>, checked <Mon D, YYYY>" ---- */
  function feeLine(e, issuer, opt) {
    opt = opt || {};
    if (e && e.nolic) return '<p class="fe72"><strong>No state license needed.</strong> ' + esc(e.nolic) + " Source: " + esc(e.by || "the agency") + ", checked " + day(e.chk) +
      (e.src ? ' · <a href="' + esc(e.src) + '" target="_blank" rel="noopener noreferrer">Official page ↗<span class="sr-only"> (opens a new tab)</span></a>' : "") + "</p>";
    if (!e || !e.fees) return '<p class="fe72 fe72-none">Fee not listed. Check the official page.' + (e && e.why && opt.why ? ' <span class="fe72-why">' + esc(e.why) + "</span>" : "") + "</p>";
    var parts = e.fees.length > 1 ? '<span class="fe72-parts">' + e.fees.map(function (f) { return esc(f[0]) + " " + money(f[1]); }).join(" · ") + "</span>" : "";
    return '<p class="fe72"><strong>Est. ' + money(e.total) + (e.partial ? "+" : "") + "</strong>, from " + esc(e.by || issuer || e.o || "the issuer") + ", checked " + day(e.chk) +
      (e.src ? ' · <a href="' + esc(e.src) + '" target="_blank" rel="noopener noreferrer">Fee source ↗<span class="sr-only"> (opens a new tab)</span></a>' : "") + parts +
      (e.partial ? '<span class="fe72-note">' + esc(e.partial) + "</span>" : e.note && opt.note ? '<span class="fe72-note">' + esc(e.note) + "</span>" : "") + "</p>";
  }
  /* ---- styles ---- */
  if (!document.getElementById("fe72-css")) {
    var css = document.createElement("style"); css.id = "fe72-css";
    css.textContent = [
      ".fe72{margin:.35rem 0 0;font-size:.88rem;line-height:1.45;color:#2D2D2D}",
      ".fe72 strong{color:#002970;font-weight:800}",
      ".fe72 a{color:#004FCB;font-weight:700;white-space:nowrap}",
      ".fe72-parts,.fe72-note,.fe72-why{display:block;margin-top:.15rem;color:#595959;font-size:.8rem}",
      ".fe72-none{color:#595959;font-style:normal}",
      ".cert-card .fe72{margin:.1rem 0 .2rem}",
      ".fe72-box{margin:1.4rem 0 .6rem;padding:1rem 1rem .9rem;border:1px solid #D5DEEC;border-radius:16px;background:#fff;font-family:'Noto Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2D2D2D}",
      ".fe72-box h3{margin:0;color:#002970;font-size:clamp(1.05rem,3.6vw,1.25rem);line-height:1.25;font-weight:800}",
      ".fe72-sub{margin:.3rem 0 .7rem;font-size:.9rem;color:#4A4F55}",
      ".fe72-st{margin:.2rem 0 .6rem;font-size:.85rem;color:#4A4F55}.fe72-st a{color:#004FCB;font-weight:700}",
      ".fe72-gh{margin:.8rem 0 .2rem;font-size:.78rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#4A4F55}",
      ".fe72-list{list-style:none;margin:0;padding:0}",
      ".fe72-list li{border-top:1px solid #ECEFF4}",
      ".fe72-row{display:grid;grid-template-columns:28px 1fr auto;gap:.65rem;align-items:start;padding:.6rem .1rem;min-height:44px;cursor:pointer}",
      ".fe72-box .fe72-row input[type=checkbox]{-webkit-appearance:checkbox;appearance:auto;display:block;width:22px;height:22px;min-width:22px;min-height:22px;margin:.1rem 0 0;padding:0;accent-color:#004FCB;cursor:pointer}",
      ".fe72-row input:focus-visible{outline:3px solid #5592FD;outline-offset:2px}",
      ".fe72-row b{display:block;font-size:.95rem;line-height:1.3;color:#2D2D2D}",
      ".fe72-row small{display:block;margin-top:.1rem;color:#595959;font-size:.8rem;line-height:1.35}",
      ".fe72-amt{font-weight:800;color:#002970;font-size:.95rem;white-space:nowrap;text-align:right}",
      ".fe72-amt.is-none{font-weight:600;color:#595959;font-size:.85rem}",
      ".fe72-more{margin:.3rem 0 0;border:0;background:none;color:#004FCB;font:inherit;font-weight:700;font-size:.88rem;text-decoration:underline;cursor:pointer;padding:.3rem 0;min-height:44px}",
      ".fe72-tot{margin:.8rem 0 0;padding:.85rem 1rem;border-radius:12px;background:#F7F6F5;border:1px solid #E6E2DD}",
      ".fe72-tot p{margin:0}",
      ".fe72-tot .fe72-big{display:flex;justify-content:space-between;align-items:baseline;gap:.75rem;font-size:1rem;font-weight:800;color:#002970}",
      ".fe72-tot .fe72-big span:last-child{font-size:1.45rem;color:#004FCB}",
      ".fe72-tot .fe72-ex{margin-top:.25rem;font-size:.85rem;color:#4A4F55}",
      ".fe72-fine{margin:.6rem 0 0;font-size:.78rem;line-height:1.4;color:#595959}",
      ".fe72-lock{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin-top:.2rem}",
      ".fe72-save{display:inline-flex;align-items:center;min-height:48px;padding:0 1.1rem;border:0;border-radius:12px;background:#004FCB;color:#fff;font:inherit;font-weight:800;font-size:.98rem;cursor:pointer}",
      ".fe72-save:hover{background:#003A9B}.fe72-save:focus-visible{outline:3px solid #5592FD;outline-offset:3px}",
      ".fe72-cnt{margin:.5rem 0 0;font-size:.85rem;color:#4A4F55}",
      ".fe72-alt{display:block;margin-top:.15rem;color:#002970;font-weight:600}",
      ".fe72-info{cursor:default}"
    ].join("");
    document.head.appendChild(css);
  }
  /* ---- 1. state license pop-up ---- */
  window.addEventListener("sr:statecheck", function (ev) {
    var d = ev.detail || {}, st = d.state, ov = document.querySelector(".sc29-ov"); if (!ov || !st) return;
    var sn = NAME[st] || st, any = 0, listed = 0;
    ov.querySelectorAll(".sc29-li > li").forEach(function (li) {
      var h = li.querySelector("h4"); if (!h || li.querySelector(".fe72")) return;
      var fed = /Federal license/.test((li.parentNode.previousElementSibling || {}).textContent || "");
      var e = fed ? null : licFee(st, h.textContent); any++; if (e && e.fees) listed++;
      var by = li.querySelector(".sc29-by"), html = feeLine(e, by ? by.textContent.replace(/^Issued by /, "") : "", { note: true });
      (by || h).insertAdjacentHTML("afterend", html);
    });
    /* "Your next step" named the agency of the first row in the data's order, which can be a general-name row from a different agency (Florida esthetician: DOH instead of DBPR). Name the board of the first license shown instead. */
    var firstBy = ov.querySelector(".sc29-li > li .sc29-by"), issuer = firstBy ? firstBy.textContent.replace(/^Issued by /, "").trim() : "";
    ov.querySelectorAll(".sc29-mb h3").forEach(function (h3) {
      if (!issuer || !/^Your next step$/.test(h3.textContent.trim())) return;
      var li = h3.nextElementSibling && h3.nextElementSibling.querySelector("li");
      if (li && /^Open the .* board page \(/.test(li.textContent) && li.textContent.indexOf(issuer) < 0) li.textContent = "Open the " + sn + " board page (" + issuer + ") and find the license that matches the job you want.";
    });
    ov.querySelectorAll(".sc29-mb h3").forEach(function (h3) {
      if (!/^Cost and exams$/.test(h3.textContent.trim())) return;
      var p = h3.nextElementSibling; if (!p || p.tagName !== "P") return;
      p.innerHTML = any ? (listed ? "Estimated fees are shown under each license above, from the " + esc(sn) + " board or agency page on the date shown. " : "We couldn’t verify a fee for these " + esc(sn) + " licenses yet, so each one says “Fee not listed.” ") +
        "Fees change, and the board has the final word. School, training, fingerprint and background-check costs aren’t included. The tags on each license show what CareerOneStop records about exams, education and experience."
        : "Fees and exams aren’t in this data. If a license turns out to apply, the state board lists current fees.";
    });
  });
  /* ---- 2. cert cards ---- */
  function cardOrg(card) { var o = card.querySelector(".cert-org"); return o ? o.textContent.replace(/^\s*Issued by\s*/, "").trim() : ""; }
  /* same name match statecheck.js uses for the "Official page" button, so the fee and the link point at the same license */
  function cardRow(st, nm) {
    var D = window.SR_SL && SR_SL[pageCode()], rows = D && D.s && D.s[st] || [], n = norm(nm), hit = null;
    rows.forEach(function (r) { if (!hit && norm(r[0]) === n) hit = r; });
    rows.forEach(function (r) { var m = norm(r[0]); if (!hit && n && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0)) hit = r; });
    return hit ? hit[0] : "";
  }
  function paintCards(scope) {
    var st = state();
    scope.querySelectorAll(".cert-card").forEach(function (card) {
      var a = card.querySelector("a[data-sc29-off]"); if (!a) return;
      var kind = a.getAttribute("data-sc29-off"), nm = a.getAttribute("data-sc29-name") || "", e;
      if (kind === "s") e = st ? licFee(st, cardRow(st, nm) || nm) : null; else e = certFee(nm, cardOrg(card));
      var key = (kind === "s" ? st : "c") + "|" + (e ? "1" : "0"); if (card.getAttribute("data-fe72") === key) return;
      card.setAttribute("data-fe72", key);
      var old = card.querySelector(".fe72"); if (old) old.parentNode.removeChild(old);
      var cost = card.querySelector(".cert-cost");
      if (cost && !cost.hasAttribute("data-fe72-orig")) cost.setAttribute("data-fe72-orig", cost.innerHTML);
      if (e && (e.fees || e.nolic)) {
        var html = feeLine(e, cardOrg(card));
        if (cost) { cost.style.display = "none"; cost.insertAdjacentHTML("afterend", html); }
        else { var org = card.querySelector(".cert-org"); if (org) org.insertAdjacentHTML("afterend", html); }
      } else if (cost) {
        cost.style.display = "";
        var orig = cost.getAttribute("data-fe72-orig");
        if (/Not published in the data/.test(orig)) cost.innerHTML = "<span>Cost</span> Fee not listed. Check the official page.";
        else cost.innerHTML = orig;
      }
    });
  }
  /* ---- 3. checklist on the roadmap ---- */
  function pageCode() {
    var b = document.querySelector(".sc29[data-sc29]"); if (b) return b.getAttribute("data-sc29");
    return (document.body && document.body.getAttribute("data-job-code")) || "";
  }
  function pageTitle() { var h = document.querySelector("#job-app .job-hero h1, #combo-app .job-hero h1"); return h ? h.textContent.trim() : ""; }
  function acct() { return window.SRAcct && SRAcct.user ? SRAcct : null; }
  function savedRec() {
    var A = acct(), u = A && A.user(); if (!u || !u.saved) return null;
    var c = pageCode(), t = pageTitle(), hit = null;
    u.saved.forEach(function (s) { if (s.c === c && (!hit || s.t === t)) hit = s; });
    return hit;
  }
  function stateRows(st) {
    var c = pageCode(), D = window.SR_SL && SR_SL[c]; if (!D || !D.s || !D.s[st]) return null;
    var seen = {}, out = [];
    D.s[st].slice().sort(function (a, b) { return (a[2] === 1) - (b[2] === 1); }).forEach(function (r) {
      var k = norm(r[0]); if (seen[k]) return; seen[k] = 1;
      var ag = D.a && D.a[r[1]] ? D.a[r[1]][0] : "";
      var fe = licFee(st, r[0]);
      out.push({ key: "s:" + st + ":" + k, n: r[0], by: ag, e: fe, gen: r[2] === 1, info: !!(fe && fe.nolic), alt: fe && fe.alt ? fe.alt : "" });
    });
    return out.slice(0, 10);
  }
  function certItems(scope) {
    var out = [], seen = {};
    scope.querySelectorAll(".cert-group").forEach(function (g) {
      var lvl = (/cg-([a-z])/.exec(g.className) || [])[1] || "h"; if (lvl === "s") return;
      g.querySelectorAll(".cert-card").forEach(function (card) {
        var a = card.querySelector("a[data-sc29-off]"); if (!a) return;
        var nm = a.getAttribute("data-sc29-name") || "", org = cardOrg(card), k = "c:" + norm(nm) + "|" + norm(org);
        if (!nm || seen[k]) return; seen[k] = 1;
        var ce = certFee(nm, org);
        out.push({ key: k, n: nm, by: org, e: ce, opt: lvl === "h", alt: ce && ce.alt ? ce.alt : "" });
      });
    });
    return out;
  }
  var BOX = null, SHOWALL = false;
  var ALTMAP = {}, ALTN = {};
  function rowHtml(it, on, enabled) {
    var e = it.e, amt = e && e.fees ? money(e.total) + (e.partial ? "+" : "") : it.info ? "None needed" : "Not listed";
    var meta = it.info ? esc(e.nolic) + " Checked " + day(e.chk) + "." : e && e.fees ? "Estimate from " + esc(e.by || it.by) + ", checked " + day(e.chk) + (e.partial ? ". " + esc(e.partial) : "") : (it.by ? esc(it.by) + ". " : "") + "Fee not listed. Check the official page.";
    if (it.alt && ALTN[it.alt] > 1) meta += ' <span class="fe72-alt">Pick one: this is one of ' + ALTN[it.alt] + " alternative " + esc(((F.alts || {})[it.alt]) || "options") + ", so only one is added to the total.</span>";
    if (it.info) return '<li><div class="fe72-row fe72-info"><span aria-hidden="true"></span><span><b>' + esc(it.n) + "</b><small>" + meta + '</small></span><span class="fe72-amt is-none">' + amt + "</span></div></li>";
    return '<li><label class="fe72-row">' + (enabled ? '<input type="checkbox" data-fe72k="' + esc(it.key) + '"' + (on ? " checked" : "") + ">" : '<span aria-hidden="true"></span>') +
      "<span><b>" + esc(it.n) + "</b><small>" + meta + "</small></span>" + '<span class="fe72-amt' + (e && e.fees ? "" : " is-none") + '">' + amt + "</span></label></li>";
  }
  function render(scope) {
    var h2 = scope.querySelector("#certs"); if (!h2) return;
    var groups = [].filter.call(h2.parentNode.children, function (el) { return el.classList && el.classList.contains("cert-group"); });
    if (!groups.length) return;
    var last = groups[groups.length - 1];
    if (!BOX || !document.body.contains(BOX)) {
      /* v88: the estimate is a dropdown (details/summary). The summary is built once; only its small meta line and the body change. */
      BOX = document.createElement("details"); BOX.className = "fe72-box dd88"; BOX.id = "fe72"; BOX.setAttribute("data-dd88", "fe72");
      BOX.innerHTML = (window.SR_DD88_SUM ? SR_DD88_SUM({ lvl: 3, hid: "fe72-h", ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 8h7M8.5 12h2M13 12h2.5M8.5 16h2M13 16h2.5"/></svg>', t: "Estimate your license and certification costs", m: "" })
        : '<summary><h3 id="fe72-h">Estimate your license and certification costs</h3><span data-dd88-m></span></summary>') + '<div class="dd88-body" id="fe72-body"></div>';
    }
    var BODY = BOX.querySelector("#fe72-body"), MET = BOX.querySelector("[data-dd88-m]");
    function meta(t) { if (MET && MET.textContent !== t) MET.textContent = t; }
    if (BOX.previousElementSibling !== last) last.insertAdjacentElement("afterend", BOX);
    var st = state(), sn = NAME[st] || "", rec = savedRec(), enabled = !!rec, picks = {};
    var fp = rec && rec.fp && rec.fp.k ? rec.fp : null;
    if (fp) fp.k.forEach(function (k) { picks[k] = 1; });
    var srows = st ? stateRows(st) : null, certs = certItems(scope);
    var main = certs.filter(function (c) { return !c.opt; }), opt = certs.filter(function (c) { return c.opt; });
    /* alternatives (for example PTCB vs NHA pharmacy technician exams): only one per group counts, the one ticked last */
    ALTMAP = {}; ALTN = {};
    [].concat(srows || [], certs).forEach(function (i) { if (i.alt && !i.info) { ALTMAP[i.key] = i.alt; ALTN[i.alt] = (ALTN[i.alt] || 0) + 1; } });
    if (fp) { var seenA = {}; picks = {}; for (var q = fp.k.length - 1; q >= 0; q--) { var kk = fp.k[q], aa = ALTMAP[kk]; if (aa) { if (seenA[aa]) continue; seenA[aa] = 1; } picks[kk] = 1; } }
    var html = "";
    if (!enabled) {
      html += '<p class="fe72-sub">Save this roadmap to your account, then tick the licenses and certifications you plan to get. We add up the fees we could verify from official pages.</p>' +
        '<div class="fe72-lock"><button type="button" class="fe72-save" data-fe72-save>Save this roadmap to use the checklist</button></div>';
      var nf = (srows || []).concat(certs).filter(function (i) { return i.e && i.e.fees; }).length;
      if (nf) html += '<p class="fe72-cnt">' + nf + (nf === 1 ? " item on this roadmap has" : " items on this roadmap have") + " an estimated fee" + (sn ? " for " + esc(sn) : "") + ".</p>";
      meta(nf ? nf + (nf === 1 ? " item has" : " items have") + " an estimated fee" + (sn ? " in " + sn : "") + "." : "Add up the fees we could verify from official pages.");
      BODY.innerHTML = html; return;
    }
    html += '<p class="fe72-sub">Tick what you plan to get. Your picks are saved with this roadmap in your account.</p>';
    html += '<p class="fe72-st">' + (st ? "State licenses for <strong>" + esc(sn) + "</strong>. " : "") + '<a href="#sc29-box" data-fe72-zip>' + (st ? "Change state" : "Enter your ZIP in the license check above") + "</a>" + (st ? "" : " to add your state’s licenses.") + "</p>";
    var items = [];
    if (srows && srows.length) { html += '<p class="fe72-gh">' + esc(sn) + " licenses</p><ul class=\"fe72-list\">" + srows.map(function (i) { return rowHtml(i, picks[i.key], true); }).join("") + "</ul>"; items = items.concat(srows); }
    if (main.length) { html += '<p class="fe72-gh">National certifications</p><ul class="fe72-list">' + main.map(function (i) { return rowHtml(i, picks[i.key], true); }).join("") + "</ul>"; items = items.concat(main); }
    if (opt.length) {
      var showOpt = SHOWALL || opt.some(function (i) { return picks[i.key]; });
      if (showOpt) { html += '<p class="fe72-gh">Optional extras</p><ul class="fe72-list">' + opt.map(function (i) { return rowHtml(i, picks[i.key], true); }).join("") + "</ul>"; items = items.concat(opt); }
      else html += '<button type="button" class="fe72-more" data-fe72-more>Show ' + opt.length + " optional " + (opt.length === 1 ? "extra" : "extras") + "</button>";
    }
    var tot = 0, n = 0, miss = 0, part = 0;
    items.forEach(function (i) { if (!picks[i.key]) return; n++; if (i.e && i.e.fees) { tot += i.e.total; if (i.e.partial) part++; } else miss++; });
    html += '<div class="fe72-tot" aria-live="polite"><p class="fe72-big"><span>Estimated total</span><span>' + money(Math.round(tot * 100) / 100) + (part ? "+" : "") + "</span></p>" +
      '<p class="fe72-ex">' + (n ? n + (n === 1 ? " item ticked" : " items ticked") + (miss ? ", " + miss + (miss === 1 ? " item" : " items") + " without a listed fee (not included)" : "") + (part ? ". " + part + (part === 1 ? " estimate covers" : " estimates cover") + " only part of the fees (marked +)" : "") + "." : "Tick an item to add its fee.") + "</p></div>";
    html += '<p class="fe72-fine">Estimates only. Fees come from each board’s or issuer’s own page on the date shown, and they change. The board or issuer has the final word. School, training, fingerprint and background-check costs aren’t included.</p>';
    var fk = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-fe72k");
    meta(n ? (tot > 0 ? "Estimated total " + money(Math.round(tot * 100) / 100) + (part ? "+" : "") + " · " + n + (n === 1 ? " item ticked" : " items ticked") : n + (n === 1 ? " item ticked" : " items ticked") + ", no fee listed yet") : "Tick what you plan to get to see your total");
    BODY.innerHTML = html;
    if (fk) { var again = BOX.querySelector('[data-fe72k="' + fk.replace(/"/g, "") + '"]'); if (again) again.focus(); }
  }
  function savePicks(k, on) {
    var A = acct(); if (!A) return;
    var c = pageCode(), t = pageTitle(), st = state();
    A.update(function (x) {
      var r = null; (x.saved || []).forEach(function (s) { if (s.c === c && (!r || s.t === t)) r = s; }); if (!r) return;
      var fp = r.fp && r.fp.k ? r.fp : { k: [] }, i = fp.k.indexOf(k);
      if (on && i < 0) { var ga = ALTMAP[k]; if (ga) fp.k = fp.k.filter(function (q) { return ALTMAP[q] !== ga; }); fp.k.push(k); }
      if (!on && i >= 0) fp.k.splice(i, 1);
      fp.k = fp.k.slice(-30); fp.st = st || fp.st || null; fp.at = Date.now(); r.fp = fp;
    });
  }
  document.addEventListener("change", function (e) {
    var cb = e.target.closest && e.target.closest("[data-fe72k]"); if (!cb) return;
    savePicks(cb.getAttribute("data-fe72k"), cb.checked);
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-fe72-save],[data-fe72-more],[data-fe72-zip]"); if (!t) return;
    if (t.hasAttribute("data-fe72-more")) { SHOWALL = true; schedule(); return; }
    if (t.hasAttribute("data-fe72-zip")) { var z = document.getElementById("sc29-zip"); if (z) { e.preventDefault(); z.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function () { z.focus(); }, 300); } return; }
    var b = document.querySelector("[data-jsave]"); if (b) b.click(); else if (window.SR9 && SR9.toast) SR9.toast("Create an account to save roadmaps.");
  });
  var T = null;
  function run() { T = null; var scope = document.querySelector("#job-app, #combo-app") || document; paintCards(scope); render(scope); }
  function schedule() { if (!T) T = setTimeout(run, 60); }
  ["sr:zip", "sr:auth", "storage"].forEach(function (n) { window.addEventListener(n, function () { setTimeout(schedule, 30); }); });
  if ("MutationObserver" in window) {
    var mo = new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (BOX && (t === BOX || BOX.contains(t))) continue; if (t.closest && t.closest(".fe72,.sc29-ov")) continue; schedule(); return; } });
    var start = function () { mo.observe(document.body, { childList: true, subtree: true }); schedule(); };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  }
  /* statelic data arrives asynchronously after the box binds; re-render a few times until it is there */
  var tries = 0; (function poll() { if (tries++ > 12) return; var c = pageCode(); if (c && window.SR_SL && SR_SL[c]) { schedule(); return; } setTimeout(poll, 400); })();
  window.SR_FEES72 = { licFee: licFee, certFee: certFee, feeLine: feeLine, refresh: schedule };
})();
