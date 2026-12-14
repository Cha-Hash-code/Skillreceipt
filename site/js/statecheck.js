/* SkillReceipt v29: "Does your state require a license for this job?" quick check.
   Box sits in step 2 (Certifications & license), right under the "Needed in many states · State license" header.
   Search opens a pop-up with the answer for that state. Data: data/statelic/<O*NET code>.js, built from the
   CareerOneStop License Finder flat export (file dated Oct 14, 2024) with the same relevance filter as the
   state counts on the roadmap. No external calls from the browser. ZIP -> state uses a static 3-digit prefix table. */
(function () {
  if (window.SR_SC29) return;
  var root = (document.body && document.body.getAttribute("data-root")) || "";
  var ST = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["AS","American Samoa"],["GU","Guam"],["MP","Northern Mariana Islands"],["PR","Puerto Rico"],["VI","U.S. Virgin Islands"]];
  var NAME = {}; ST.forEach(function (x) { NAME[x[0]] = x[1]; });
  /* first 3 ZIP digits -> state (USPS prefix ranges). Military (AA/AE/AP) and unassigned prefixes return "". */
  var ZR = [[5,5,"NY"],[6,7,"PR"],[8,8,"VI"],[9,9,"PR"],[10,27,"MA"],[28,29,"RI"],[30,38,"NH"],[39,49,"ME"],[50,54,"VT"],[55,55,"MA"],[56,59,"VT"],[60,69,"CT"],[70,89,"NJ"],[100,149,"NY"],[150,196,"PA"],[197,199,"DE"],[200,200,"DC"],[201,201,"VA"],[202,205,"DC"],[206,219,"MD"],[220,246,"VA"],[247,268,"WV"],[270,289,"NC"],[290,299,"SC"],[300,319,"GA"],[320,339,"FL"],[341,349,"FL"],[350,369,"AL"],[370,385,"TN"],[386,397,"MS"],[398,399,"GA"],[400,427,"KY"],[430,459,"OH"],[460,479,"IN"],[480,499,"MI"],[500,528,"IA"],[530,549,"WI"],[550,567,"MN"],[569,569,"DC"],[570,577,"SD"],[580,588,"ND"],[590,599,"MT"],[600,629,"IL"],[630,658,"MO"],[660,679,"KS"],[680,693,"NE"],[700,714,"LA"],[716,729,"AR"],[730,732,"OK"],[733,733,"TX"],[734,749,"OK"],[750,799,"TX"],[800,816,"CO"],[820,831,"WY"],[832,838,"ID"],[840,847,"UT"],[850,865,"AZ"],[870,884,"NM"],[885,885,"TX"],[889,898,"NV"],[900,961,"CA"],[967,968,"HI"],[970,979,"OR"],[980,994,"WA"],[995,999,"AK"]];
  function zipState(z) {
    z = String(z || "").trim(); if (!/^\d{5}$/.test(z)) return "";
    if (z === "96799") return "AS";
    if (/^969(1|2|3)/.test(z)) return "GU";
    if (/^9695/.test(z)) return "MP";
    var p = +z.slice(0, 3);
    for (var i = 0; i < ZR.length; i++) if (p >= ZR[i][0] && p <= ZR[i][1]) return ZR[i][2];
    return "";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function lf(kw, st) { return "https://www.careeronestop.org/Toolkit/Training/find-licenses.aspx?keyword=" + encodeURIComponent(kw) + "&location=" + (st || "US"); }
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function savedState() {
    var s = lsGet("sr_state"); if (NAME[s]) return s;
    var z = zipState(lsGet("sr_zip")); if (z) return z;
    var l = lsGet("sr_loc").trim(), m = /\b(\d{5})\b/.exec(l); if (m && zipState(m[1])) return zipState(m[1]);
    m = /,\s*([A-Z]{2})\b/.exec(l); if (m && NAME[m[1]]) return m[1];
    return "";
  }
  /* ---- data loading (one small file per job; loaded when the box appears so Search answers instantly) ---- */
  var LOAD = {};
  function load(code, cb) {
    var e = LOAD[code];
    if (e && e.done) return cb(window.SR_SL && SR_SL[code], e.err);
    if (!e) {
      e = LOAD[code] = { cbs: [], done: false, err: false };
      var s = document.createElement("script"); s.async = true; s.src = root + "data/statelic/" + code + ".js?v=29";
      s.onload = function () { fin(false); }; s.onerror = function () { fin(true); };
      function fin(err) { e.done = true; e.err = err; var c = e.cbs; e.cbs = []; c.forEach(function (f) { f(window.SR_SL && SR_SL[code], err); }); }
      document.head.appendChild(s);
    }
    e.cbs.push(cb);
  }
  /* ---- styles ---- */
  if (!document.getElementById("sc29-css")) {
    var css = document.createElement("style"); css.id = "sc29-css";
    css.textContent = [
      ".sc29{--b:#004FCB;--n:#002970;margin:.3rem 0 .9rem;padding:.85rem .95rem .75rem;border:1px solid #BFD3FF;border-left:5px solid var(--n);border-radius:14px;background:#F6F9FF;font-family:'Noto Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
      ".sc29-h{margin:0 0 .5rem;color:var(--n);font-size:clamp(1.05rem,3.8vw,1.25rem);line-height:1.25;font-weight:800}",
      ".sc29-f{display:grid;grid-template-columns:1fr;gap:.35rem;margin:0}",
      ".sc29-fl{font-weight:700;color:var(--n);font-size:.88rem}",
      ".sc29-r{display:flex;gap:.5rem;align-items:stretch}",
      ".sc29-f input{flex:1 1 7rem;min-width:0;width:100%;min-height:50px;padding:.5rem .8rem;border:2px solid #8C9196;border-radius:12px;background:#fff;color:#2D2D2D;font:inherit;font-size:1.08rem;font-weight:600;box-sizing:border-box}",
      ".sc29-f input:focus{outline:3px solid #5592FD;outline-offset:2px;border-color:var(--b)}",
      ".sc29-f input[aria-invalid=true]{border-color:#B3261E}",
      ".sc29-go{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-height:50px;padding:0 1.1rem;border:0;border-radius:12px;background:var(--b);color:#fff;font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer}",
      ".sc29-go:hover{background:#003A9B}.sc29-go:focus-visible{outline:3px solid #5592FD;outline-offset:3px}",
      ".sc29-go svg{width:22px;height:22px}",
      ".sc29-zh{min-height:0;margin:.3rem 0 0;color:var(--n);font-size:.88rem;font-weight:600}.sc29-zh:empty{display:none}",
      ".sc29-err{margin:.3rem 0 0;color:#B3261E;font-size:.9rem;font-weight:700}.sc29-err:empty{display:none}",
      ".sc29-st{margin:.35rem 0 0;color:#2D2D2D;font-size:.85rem}.sc29-st:empty{display:none}",
      ".sc29-st button{border:0;background:none;color:var(--b);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:0}",
      ".sc29-note{margin:.4rem 0 0;color:#595959;font-size:.78rem;line-height:1.35}",
      ".sc29-lbl{display:block;flex-basis:100%;margin-top:.35rem;color:#002970;font-size:.8rem;font-weight:600;line-height:1.35}",
      "html.sc29-lock{overflow:hidden}",
      ".sc29-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(0,20,60,.55);display:flex;align-items:flex-end;justify-content:center}",
      ".sc29-m{position:relative;width:100%;max-width:720px;max-height:92vh;max-height:92dvh;overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;border-radius:22px 22px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.25);font-family:'Noto Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2D2D2D;padding:0 0 calc(1rem + env(safe-area-inset-bottom))}",
      "@media(min-width:720px){.sc29-ov{align-items:center;padding:2rem}.sc29-m{border-radius:22px;max-height:88vh}}",
      ".sc29-mh{position:sticky;top:0;z-index:1;display:flex;align-items:flex-start;gap:.75rem;padding:1rem 1rem .85rem 1.1rem;background:#002970;color:#fff}",
      ".sc29-mh h2{margin:0;font-size:1.25rem;line-height:1.25;color:#fff}.sc29-mh p{margin:.15rem 0 0;font-size:.9rem;opacity:.9}",
      ".sc29-x{flex:none;margin-left:auto;width:48px;height:48px;border-radius:50%;border:2px solid rgba(255,255,255,.6);background:transparent;color:#fff;font-size:1.6rem;line-height:1;cursor:pointer}",
      ".sc29-x:focus-visible{outline:3px solid #5592FD;outline-offset:2px}",
      ".sc29-mb{padding:1rem 1.1rem 0}",
      ".sc29-v{display:flex;gap:.75rem;align-items:flex-start;padding:.9rem 1rem;border-radius:14px;margin-bottom:1rem}",
      ".sc29-v b{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;color:#fff;font-size:1.35rem}",
      ".sc29-v strong{display:block;font-size:1.15rem;line-height:1.3}.sc29-v span{display:block;margin-top:.2rem;font-size:.95rem;line-height:1.45}",
      ".sc29-yes{background:#ECF2FF;border:2px solid #004FCB}.sc29-yes b{background:#004FCB}",
      ".sc29-no{background:#FFF7E6;border:2px solid #B26A00}.sc29-no b{background:#B26A00}",
      ".sc29-unk{background:#F3F2F1;border:2px solid #606468}.sc29-unk b{background:#606468}",
      ".sc29-m h3{margin:1.1rem 0 .5rem;color:#002970;font-size:1.05rem}",
      ".sc29-li{list-style:none;margin:0;padding:0;display:grid;gap:.7rem}",
      ".sc29-li>li{border:1px solid #D4D2D0;border-radius:14px;padding:.8rem .9rem}",
      ".sc29-li h4{margin:0 0 .2rem;font-size:1.05rem;color:#2D2D2D}",
      ".sc29-by{margin:0 0 .45rem;color:#424242;font-size:.92rem}",
      ".sc29-tags{display:flex;flex-wrap:wrap;gap:.35rem;margin:0 0 .6rem;padding:0;list-style:none}",
      ".sc29-tags li{padding:.18rem .55rem;border-radius:999px;background:#EEF0F1;font-size:.8rem;color:#2D2D2D}",
      ".sc29-a{display:flex;flex-wrap:wrap;gap:.5rem}",
      ".sc29-a a{display:inline-flex;align-items:center;min-height:44px;padding:.45rem .9rem;border-radius:12px;background:#004FCB;color:#fff !important;font-weight:700;font-size:.92rem;text-decoration:none}",
      ".sc29-a a.sc29-a2{background:#fff;color:#004FCB !important;border:2px solid #004FCB}",
      ".sc29-a a:focus-visible{outline:3px solid #5592FD;outline-offset:2px}",
      ".sc29-m ol{margin:0;padding-left:1.3rem;line-height:1.55}.sc29-m ol li{margin:.2rem 0}",
      ".sc29-more{border:0;background:none;color:#004FCB;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:.3rem 0}",
      ".sc29-src{margin:1rem 0 .2rem;color:#595959;font-size:.8rem;line-height:1.45}",
      ".sc29-done{display:block;width:100%;min-height:54px;margin:1rem 0 0;border:2px solid #004FCB;border-radius:14px;background:#fff;color:#004FCB;font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer}",
      "@media(prefers-reduced-motion:no-preference){.sc29-m{animation:sc29up .22s ease-out}@keyframes sc29up{from{transform:translateY(24px);opacity:.4}to{transform:none;opacity:1}}}"
    ].join("\n");
    document.head.appendChild(css);
  }
  var SEARCH_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
  /* o: { code, title, lt: [license titles], certs: [national cert names often requested], L } */
  function html(o) {
    var saved = savedState(), zip = lsGet("sr_zip");
    return '<div class="sc29" id="sc29-box" data-center tabindex="-1" role="search" aria-labelledby="sc29-h" data-sc29="' + esc(o.code) + '" data-title="' + esc(o.title) + '" data-lt="' + esc(JSON.stringify(o.lt || [])) + '" data-certs="' + esc(JSON.stringify(o.certs || [])) + '" data-l="' + (o.L || 0) + '">' +
      '<p class="sc29-h" id="sc29-h">Does your state require a license for this job?</p>' +
      '<form class="sc29-f" novalidate>' +
        '<label class="sc29-fl" for="sc29-zip">Your ZIP code</label>' +
        '<div class="sc29-r"><input id="sc29-zip" data-zip data-sc29-zip inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" placeholder="e.g. 33101" aria-describedby="sc29-zh" value="' + esc(/^\d{5}$/.test(zip) ? zip : "") + '">' +
        '<button type="submit" class="sc29-go">' + SEARCH_ICO + "<span>Search</span></button></div>" +
        '<input type="hidden" data-sc29-state value="' + esc(saved) + '">' +
      "</form>" +
      '<p class="sc29-zh" id="sc29-zh" aria-live="polite"></p><p class="sc29-err" role="alert"></p>' +
      '<p class="sc29-st" aria-live="polite"></p>' +
      '<p class="sc29-note">Source: U.S. Department of Labor’s CareerOneStop license list. Your state board has the final word.</p></div>';
  }
  /* CareerOneStop's own wording, shortened; "Undetermined" and non-informative values are left out */
  var TAGMAP = { "Experience": "Experience required", "No experience": "No experience required", "Affidavit or referral": "Experience: affidavit or referral", "Current employment": "Must be currently employed in the field",
    "Certification my substitute for license requirements": "A certification may substitute for some requirements", "Stand-alone license": "", "No mention of certification": "", "Undetermined": "", "": "" };
  function tags(D, inf) {
    var out = [];
    if (!inf || !D.v) return out;
    for (var i = 0; i < D.v.length && i < inf.length; i++) {
      var v = D.v[i][parseInt(inf.charAt(i), 16)];
      if (v == null) continue;
      if (Object.prototype.hasOwnProperty.call(TAGMAP, v)) v = TAGMAP[v];
      if (i === 0 && v) v = "License type: " + v;
      if (v) out.push(v);
    }
    return out;
  }
  function certReq(D, inf) { var i = 4; return inf && D.v && D.v[i] && /Certification required|substitute/.test(D.v[i][parseInt(inf.charAt(i), 16)] || ""); }
  function rank(rows, title, lt) {
    var words = norm(title).split(" ").filter(function (w) { return w.length > 3; }).map(function (w) { return w.slice(0, 5); });
    var LT = (lt || []).map(norm);
    function sc(r) { var n = norm(r[0]), s = LT.indexOf(n) >= 0 ? 10 : 0; words.forEach(function (w) { if (n.indexOf(w) >= 0) s += 2; }); if (r[2] === 1) s -= 5; return s; }
    return rows.slice().sort(function (a, b) { return sc(b) - sc(a); });
  }
  /* ---- pop-up ---- */
  var lastFocus = null, OV = null;
  function close() {
    if (!OV) return;
    OV.parentNode && OV.parentNode.removeChild(OV); OV = null;
    document.documentElement.classList.remove("sc29-lock");
    document.removeEventListener("keydown", onKey, true);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (!OV) return;
    if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); close(); return; }
    if (e.key === "Tab") {
      var f = OV.querySelectorAll('a[href],button,select,input,[tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }
  function open(box, st, D, err) {
    close();
    lastFocus = document.activeElement;
    var title = box.getAttribute("data-title"), code = box.getAttribute("data-sc29"), lt = [], certs = [];
    try { lt = JSON.parse(box.getAttribute("data-lt") || "[]"); certs = JSON.parse(box.getAttribute("data-certs") || "[]"); } catch (e) {}
    var L = +box.getAttribute("data-l") || 0, sn = NAME[st] || st, kw = (lt[0] || title);
    var rows = D && D.s && D.s[st] ? rank(D.s[st], title, lt) : [], x = D && D.x && D.x[st] ? rank(D.x[st], title, lt) : [], fed = D && D.f ? D.f : [];
    var known = !err && (D || !L);  // no file and no license level = nothing listed anywhere for this job
    var kind = !known ? "unk" : rows.length ? "yes" : x.length ? "unk" : "no";
    var v;
    if (kind === "yes") v = ['<b aria-hidden="true">✓</b>', "Yes — " + esc(sn) + " requires a license for this job", "CareerOneStop lists " + rows.length + (rows.length === 1 ? " license" : " licenses") + " for this job in " + esc(sn) + ". Not every listing fits every role, so check which one matches the work you’ll do."];
    else if (kind === "no") v = ['<b aria-hidden="true">!</b>', "No state license listed for this job in " + esc(sn), "CareerOneStop’s license list shows no " + esc(sn) + " license for this job. That is not a guarantee: lists lag behind new rules, and some cities or counties license work locally. Check with your state board to confirm."];
    else if (known && x.length) v = ['<b aria-hidden="true">?</b>', "Unclear for " + esc(sn) + " — please check with the state board", "CareerOneStop’s file lists a related " + esc(sn) + " license but marks it “" + esc(x[0][2]) + ".” That often means the record is out of date, not that no license is needed. Confirm with the board below."];
    else v = ['<b aria-hidden="true">?</b>', "We don’t have " + esc(sn) + " data for this job right now", "We couldn’t load the license list" + (err ? " (connection problem)" : "") + ". Use CareerOneStop’s License Finder for " + esc(sn) + " instead — it’s the same official source."];
    function licLi(r, inactive) {
      var a = D.a[r[1]] || ["", ""], t = tags(D, r[3]);
      if (inactive) t.unshift("Status in the data: " + r[2]);
      return "<li><h4>" + esc(r[0]) + "</h4>" + (a[0] ? '<p class="sc29-by">Issued by ' + esc(a[0]) + "</p>" : "") +
        (t.length ? '<ul class="sc29-tags">' + t.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" : "") +
        '<div class="sc29-a">' + (a[1] ? '<a href="' + esc(a[1]) + '" target="_blank" rel="noopener noreferrer">Official ' + esc(sn) + ' board page ↗<span class="sr-only"> (opens a new tab)</span></a>' : "") +
        '<a class="sc29-a2" href="' + esc(lf(r[0], st)) + '" target="_blank" rel="noopener noreferrer">' + esc(sn) + ' listing on CareerOneStop ↗<span class="sr-only"> (opens a new tab)</span></a></div></li>';
    }
    var main = rows.filter(function (r) { return r[2] !== 1; }), gen = rows.filter(function (r) { return r[2] === 1; });
    var SHOW = 4, body = "";
    if (kind === "yes") {
      body += "<h3>" + (main.length ? "Licenses listed in " + esc(sn) : "Listed in " + esc(sn)) + '</h3><ul class="sc29-li">' + (main.length ? main : gen).map(function (r, i) { return i >= SHOW ? licLi(r).replace("<li>", '<li hidden data-sc29-more>') : licLi(r); }).join("") + "</ul>";
      var nm = (main.length ? main : gen).length;
      if (nm > SHOW) body += '<button type="button" class="sc29-more" data-sc29-showmore>Show ' + (nm - SHOW) + " more listed " + (nm - SHOW === 1 ? "license" : "licenses") + "</button>";
      if (main.length && gen.length) body += "<p class=\"sc29-by\">Also listed under general names: " + gen.map(function (r) { return esc(r[0]); }).join("; ") + ".</p>";
    } else if (x.length) {
      body += "<h3>What the data lists for " + esc(sn) + '</h3><ul class="sc29-li">' + x.slice(0, 4).map(function (r) { return licLi(r, true); }).join("") + "</ul>";
    }
    if (fed.length && known) body += "<h3>Federal license (applies in every state)</h3><ul class=\"sc29-li\">" + fed.slice(0, 3).map(function (r) { return licLi(r).replace("Official " + esc(sn) + " board page", "Official federal page").replace(esc(sn) + " listing on CareerOneStop", "CareerOneStop listing"); }).join("") + "</ul>";
    var anyCert = rows.some(function (r) { return certReq(D, r[3]); });
    body += "<h3>Cost and exams</h3><p>" + (kind === "yes" ? "Fees aren’t in this data. The board page above lists current fees and exam steps; the tags on each license show what CareerOneStop records about exams, education and experience." : "Fees and exams aren’t in this data. If a license turns out to apply, the state board lists current fees.") + "</p>";
    body += "<h3>National certifications</h3><p>" + (anyCert ? "CareerOneStop marks at least one " + esc(sn) + " license above as needing a certification, so a national exam is likely part of getting licensed. " : "") +
      (certs.length ? "Employers often ask for " + certs.slice(0, 3).map(function (c) { return "<strong>" + esc(c) + "</strong>"; }).join(certs.length > 2 ? ", " : " and ").replace(/, (?=[^,]*$)/, ", and ") + " (CareerOneStop’s in-demand list), whatever the state rule. They’re listed in this section." : kind === "no" ? "Even with no state license listed, some employers ask for a certification — check job postings near you." : "No national certification is flagged as commonly requested for this job.") + "</p>";
    var b0 = rows[0] && D.a[rows[0][1]] ? D.a[rows[0][1]] : x[0] && D.a[x[0][1]] ? D.a[x[0][1]] : null;
    body += "<h3>Your next step</h3><ol>" + (kind === "yes" ? "<li>Open the " + esc(sn) + " board page" + (b0 && b0[0] ? " (" + esc(b0[0]) + ")" : "") + " and find the license that matches the job you want.</li><li>Note the education, exam and fees it lists before you pay for any training.</li>"
      : kind === "no" ? "<li>Search <a href=\"" + esc(lf(kw, st)) + "\" target=\"_blank\" rel=\"noopener noreferrer\">CareerOneStop’s License Finder for " + esc(sn) + " ↗</a> to double-check.</li><li>Ask your city or county whether they license this work locally.</li><li>Look at the certifications in this section — employers may still ask for one.</li>"
      : "<li>Open <a href=\"" + esc(lf(kw, st)) + "\" target=\"_blank\" rel=\"noopener noreferrer\">CareerOneStop’s License Finder for " + esc(sn) + " ↗</a>.</li><li>Contact the " + esc(sn) + " licensing board" + (b0 && b0[0] ? " (" + esc(b0[0]) + ")" : "") + " to confirm what you need.</li>") + "</ol>";
    body += '<p class="sc29-src">Source: U.S. Department of Labor, CareerOneStop License Finder data export (file dated Oct 14, 2024; downloaded Nov 22, 2026). Licenses change — the state board has the final word. SkillReceipt doesn’t issue licenses or certifications.</p>';
    body += '<button type="button" class="sc29-done" data-sc29-close>Close and go back to the list</button>';
    OV = document.createElement("div"); OV.className = "sc29-ov";
    OV.innerHTML = '<div class="sc29-m" role="dialog" aria-modal="true" aria-labelledby="sc29-mt" tabindex="-1"><div class="sc29-mh"><div><h2 id="sc29-mt">' + esc(title) + " in " + esc(sn) + "</h2><p>State license check</p></div>" +
      '<button type="button" class="sc29-x" data-sc29-close aria-label="Close">×</button></div><div class="sc29-mb"><div class="sc29-v sc29-' + kind + '">' + v[0] + "<div><strong>" + v[1] + "</strong><span>" + v[2] + "</span></div></div>" + body + "</div></div>";
    OV.addEventListener("click", function (e) { if (e.target === OV || e.target.closest("[data-sc29-close]")) close(); var m = e.target.closest("[data-sc29-showmore]"); if (m) { OV.querySelectorAll("[data-sc29-more]").forEach(function (li) { li.hidden = false; }); m.remove(); } });
    document.body.appendChild(OV);
    document.documentElement.classList.add("sc29-lock");
    document.addEventListener("keydown", onKey, true);
    OV.querySelector(".sc29-x").focus();
    try { window.dispatchEvent(new CustomEvent("sr:statecheck", { detail: { code: code, state: st, kind: kind } })); } catch (e) {}
  }
  /* ---- existing cards: point "Official page" at the chosen state's page (labels say where each link goes) ---- */
  function applyCards(scope, box, st, D) {
    var sn = NAME[st] || st;
    scope.querySelectorAll("a[data-sc29-off]").forEach(function (a) {
      if (!a.hasAttribute("data-sc29-orig")) a.setAttribute("data-sc29-orig", a.getAttribute("href"));
      var card = a.closest(".cert-card"), lbl = card && card.querySelector(".sc29-lbl");
      if (!lbl && card) { lbl = document.createElement("small"); lbl.className = "sc29-lbl"; a.parentNode.appendChild(lbl); }
      if (!st) { a.setAttribute("href", a.getAttribute("data-sc29-orig")); if (lbl) lbl.parentNode.removeChild(lbl); return; }
      var kind = a.getAttribute("data-sc29-off"), nm = a.getAttribute("data-sc29-name") || "";
      if (kind === "s") {
        var rows = D && D.s && D.s[st] || [], n = norm(nm), hit = null;
        rows.forEach(function (r) { if (!hit && norm(r[0]) === n && D.a[r[1]] && D.a[r[1]][1]) hit = r; });
        rows.forEach(function (r) { var m = norm(r[0]); if (!hit && n && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0) && D.a[r[1]] && D.a[r[1]][1]) hit = r; });
        if (hit) { a.setAttribute("href", D.a[hit[1]][1]); lbl.textContent = "Goes to the " + sn + " page: " + D.a[hit[1]][0] + " (" + hit[0] + ")."; }
        else { a.setAttribute("href", lf(nm, st)); lbl.textContent = "No " + sn + " page for this license in our data — opens CareerOneStop’s " + sn + " license search instead."; }
      } else {
        lbl.textContent = "National certification — same official page in every state, including " + sn + ".";
      }
    });
    var stEl = box && box.querySelector(".sc29-st");
    if (stEl) stEl.innerHTML = st ? "“Official page” buttons below now open <strong>" + esc(sn) + "</strong> pages where we have them. <button type=\"button\" data-sc29-clear>Clear</button>" : "";
  }
  function bind(scope) {
    scope = scope || document;
    var box = scope.querySelector(".sc29"); if (!box || box.getAttribute("data-bound")) return;
    box.setAttribute("data-bound", "1");
    var code = box.getAttribute("data-sc29"), f = box.querySelector("form"), sel = box.querySelector("[data-sc29-state]"), zi = box.querySelector("[data-sc29-zip]"),
        zh = box.querySelector(".sc29-zh"), er = box.querySelector(".sc29-err"), DATA = null, ERR = false, READY = false;
    var L = +box.getAttribute("data-l") || 0;
    var IDXP = null;
    function hasFile(cb) {
      if (L) return cb(true);
      /* jobs with no license listed anywhere: only a few have a file (status-flagged rows, e.g. Georgia); check the small index first so no request 404s */
      if (!window.__sc29idx) window.__sc29idx = (window.fetch ? fetch(root + "data/statelic/index.json?v=29").then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }) : Promise.resolve([]));
      window.__sc29idx.then(function (list) { cb(list.indexOf(code) >= 0); });
    }
    function withData(cb) {
      if (READY) return cb(DATA, ERR);
      hasFile(function (yes) {
        if (!yes) { READY = true; return cb(DATA, ERR); }
        load(code, function (d, e) { DATA = d || null; ERR = !!e || !d; READY = true; cb(DATA, ERR); });
      });
    }
    /* preload now so Search answers instantly */
    withData(function () { var s = sel.value; if (s) applyCards(scope, box, s, DATA); });
    function announce(z, st) { try { window.dispatchEvent(new CustomEvent("sr:zip", { detail: { zip: z, state: st, from: "sc29" } })); } catch (e) {} }
    function zipHint(quiet) {
      var z = zi.value.replace(/\D/g, "").slice(0, 5); if (z !== zi.value) zi.value = z;
      zi.removeAttribute("aria-invalid"); er.textContent = "";
      if (z.length < 5) { zh.textContent = ""; return ""; }
      var s = zipState(z);
      if (s) zh.textContent = "ZIP " + z + " is in " + NAME[s] + ".";
      else zh.innerHTML = "We couldn’t match ZIP " + esc(z) + " to a state. Try <a href=\"" + esc(lf(box.getAttribute("data-title") || "", "")) + "\" target=\"_blank\" rel=\"noopener noreferrer\">CareerOneStop’s License Finder ↗</a> instead.";
      if (s) { sel.value = s; if (!quiet) { lsSet("sr_zip", z); lsSet("sr_state", s); announce(z, s); withData(function (d) { applyCards(scope, box, s, d); }); } }
      return s;
    }
    zi.addEventListener("input", function () { zipHint(); });
    if (zi.value) zipHint(true); else if (sel.value) zh.textContent = "Using " + (NAME[sel.value] || sel.value) + ", the state you picked earlier.";
    /* a ZIP typed in the schools box above arrives here through sr:zip */
    window.addEventListener("sr:zip", function (ev) {
      var d = ev.detail; if (!d || d.from === "sc29" || !document.body.contains(box)) return;
      zi.value = d.zip || ""; zi.removeAttribute("aria-invalid"); er.textContent = ""; sel.value = d.state || "";
      zh.textContent = d.state ? "ZIP " + d.zip + " is in " + NAME[d.state] + "." : "";
      withData(function (dd) { applyCards(scope, box, d.state || "", dd); });
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var z = zi.value.trim(), st = sel.value;
      if (z) { if (!/^\d{5}$/.test(z)) { zi.setAttribute("aria-invalid", "true"); er.textContent = "Enter a 5-digit ZIP code."; zi.focus(); return; } var zs = zipState(z); if (!zs) { zi.setAttribute("aria-invalid", "true"); zipHint(); zi.focus(); return; } st = zs; sel.value = zs; lsSet("sr_zip", z); announce(z, zs); }
      if (!st) { er.textContent = "Type your 5-digit ZIP code first."; zi.focus(); return; }
      lsSet("sr_state", st);
      withData(function (d, err) { open(box, st, d, err && !!L); applyCards(scope, box, st, d); });
    });
    box.addEventListener("click", function (e) {
      if (!e.target.closest("[data-sc29-clear]")) return;
      try { localStorage.removeItem("sr_state"); localStorage.removeItem("sr_zip"); } catch (x) {}
      sel.value = ""; zi.value = ""; zh.textContent = ""; applyCards(scope, box, "", null); announce("", ""); zi.focus();
    });
  }
  window.SR_SC29 = { html: html, bind: bind, zipState: zipState, close: close };
})();
