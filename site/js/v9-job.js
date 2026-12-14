/* SkillReceipt v9: "Get your first foot in the door" on every job roadmap + job actions (save, follow alerts) + in-context notes. */
(function () {
  var H = window.SR9, A = window.SRAcct; if (!H) return;
  var esc = H.esc, href = H.href, D = window.SR_JOBS, F = window.SR_FIRST || { rapids: {}, related: {} }, CE = window.SR_CERTS;
  if (!D) return; var M = D.meta, BY = {}; D.jobs.forEach(function (j) { BY[j.c] = j; });
  var IDEAS = {
    "11": ["A one-page plan to improve something at school, work or a club, with numbers", "Run a small event or fundraiser and write up the results"],
    "13": ["A budget or price comparison spreadsheet for a real decision", "A short case study: a problem, the data you used, your recommendation"],
    "15": ["A small app or website on GitHub with a clear README", "Automate a boring task with a script and show before/after time", "Fix a bug or improve docs in an open-source project"],
    "17": ["A design you modeled in free CAD software, with drawings", "A build log of a robot, kit or repair project with photos"],
    "19": ["A lab notebook or science fair project written up clearly", "A data analysis of a public dataset with charts"],
    "21": ["Volunteer hours at a community program, with what you did", "A resource guide for a group you want to help"],
    "23": ["A plain-language summary of a law or court case", "Volunteer with a legal aid clinic or a court-watch program"],
    "25": ["A lesson plan you taught (tutoring, camp, Sunday school)", "Volunteer tutoring hours with feedback you received"],
    "27": ["A portfolio site with 3–5 of your best pieces", "A short video, design or writing sample made for a real local business or club"],
    "29": ["CPR/First Aid or Basic Life Support certification", "Volunteer hours at a hospital, clinic, care home or blood drive", "Shadow a professional for a day and write up what you learned"],
    "31": ["CPR/First Aid certification", "Caregiving experience (family counts) described with tasks and hours", "Volunteer at a care home or clinic"],
    "33": ["CPR/First Aid and a clean driving record", "Volunteer with a community safety, lifeguard or emergency program"],
    "35": ["A food handler card from your state or county", "Photos of dishes you made with the recipe and food cost"],
    "37": ["Before/after photos of a cleaning, landscaping or grounds project", "A simple schedule or checklist you used for a recurring job"],
    "39": ["CPR/First Aid and a babysitting or pet care course", "References from families or clients you helped"],
    "41": ["A product you resold with photos, price and profit tracked", "Customer service examples from any job or volunteer role"],
    "43": ["A tidy spreadsheet or filing system you set up for a club or family", "Typing speed test result and Microsoft or Google Workspace basics"],
    "45": ["A garden or animal care log with photos", "A 4-H, FFA or farm volunteer record"],
    "47": ["OSHA 10 Construction safety card", "Photos of something you built or repaired, with tools used", "A pre-apprenticeship or school shop class certificate"],
    "49": ["Photos of a car, bike, appliance or device you fixed, step by step", "OSHA 10 General Industry card"],
    "51": ["OSHA 10 General Industry card", "A small project made with hand or power tools, measured to spec"],
    "53": ["A clean driving record and, for driving jobs, a permit plan", "A log of deliveries or routes you planned"]
  };
  var NOEXP = ["Lead with a short summary: who you are, the job you want, and two strengths.", "Use a skills-first layout: skills, projects, education, then any work or volunteering.", "Describe school, volunteer and family work with action verbs and numbers (e.g. “Cared for 2 younger siblings 15 hrs/week”).", "Add quick credentials that fit the job (see the ideas below).", "Keep it to one page and save it as a PDF named Firstname-Lastname-Resume.pdf."];
  function route(j, rap) {
    if (rap.length && (j.j === "Apprenticeship" || j.L)) return ["Apprenticeship", "This job is often learned through an apprenticeship: paid work plus classroom training, ending with a recognized credential."];
    if (j.z && j.z <= 2) return ["Entry-level job", "Most people start right away with on-the-job training. Your best move is to apply widely and show you’re reliable."];
    if (j.ed != null && j.ed >= 4) return ["Internship", "This job usually needs a degree. Internships while you study (or right after) are the usual first step, along with entry-level roles in the same field."];
    return [rap.length ? "Apprenticeship or entry-level" : "Entry-level job", "Start in a related entry-level role or training program and work toward the credentials in Your steps."];
  }
  function first(d) {
    var slot = document.getElementById("first9"); if (!slot) return;
    var j = BY[d.c]; if (!j) return;
    var j2 = d.combo && d.c2 ? BY[d.c2] : null;
    function uniq(arr) { var o = [], s = {}; arr.forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }
    var rap1 = F.rapids[j.c] || [], rap2 = j2 ? (F.rapids[j2.c] || []) : [], rap = uniq(rap1.concat(rap2));
    var r1 = route(j, rap1), r2 = j2 ? route(j2, rap2) : null;
    var r = r1;
    var deg = (j.ed != null && j.ed >= 4) || (j2 && j2.ed != null && j2.ed >= 4);
    var hiZ = j2 ? Math.max(j.z || 0, j2.z || 0) : (j.z || 0);
    var hiEd = j2 ? ((j.ed != null ? j.ed : 1) >= (j2.ed != null ? j2.ed : 1) ? j.ed : j2.ed) : j.ed;
    var trainTags = uniq([j.j, j2 && j2.j]);
    if (j2) {
      if (d.both) {
        r = [r1[0] === r2[0] ? r1[0] : r1[0] + " or " + r2[0].toLowerCase(),
          "<strong>" + esc(j.t) + ":</strong> " + r1[0] + " — " + r1[1] + " <strong>" + esc(j2.t) + ":</strong> " + r2[0] + " — " + r2[1]];
      } else if (rap.length && (j.j === "Apprenticeship" || j2.j === "Apprenticeship" || j.L || j2.L)) {
        var appField = rap1.length ? j.t : j2.t, addField = rap1.length ? j2.t : j.t;
        r = ["Apprenticeship + second credential", "Start with a paid apprenticeship or entry training in " + esc(appField) + ", then layer on the " + esc(addField) + " training or credential."];
      } else if (deg) {
        r = ["Internship + dual credentials", "Complete internships while finishing the required education, and earn the required license or certification from the second field before applying."];
      } else {
        var starter = (j.z || 5) <= (j2.z || 5) ? j : j2, second = starter === j ? j2 : j;
        r = ["Entry-level job + add second skill", "Start in an entry-level role or trainee program in " + esc(starter.t) + ", then add the " + esc(second.t) + " credential."];
      }
    }
    var ideas = uniq((IDEAS[j.g] || []).concat(j2 ? (IDEAS[j2.g] || []) : [])).slice(0, 5);
    if (!ideas.length) ideas = ["A small project that shows the main task of this job", "Volunteer hours in a related setting"];
    var nearCodes = uniq((F.related[j.c] || []).concat(j2 ? (F.related[j2.c] || []) : [])).filter(function (c) { return c !== j.c && (!j2 || c !== j2.c); });
    var near = nearCodes.map(function (c) { return BY[c]; }).filter(function (x) { return x && (x.en || (x.z && x.z <= 2)); }).slice(0, j2 ? 6 : 4);
    var title = d.t;
    var outreach = "Hi [Name],\n\nI’m [your name], and I want to become a " + title.replace(/s$/, "") + ". I’ve been [one specific thing: a class, a project, a certification, volunteering].\n\nCould I ask you 3 quick questions about how people start at [Company]? I’m also open to internships, apprenticeships or entry-level roles.\n\nThank you,\n[Your name] · [Phone] · [Email]";
    function entryLine(jo) {
      return (jo.z && jo.z <= 2 ? "O*NET rates this job " + esc(M.jz[jo.z]).toLowerCase() + ". " : "") +
        (jo.j ? "Typical training after you’re hired (BLS): <strong>" + esc(jo.j.toLowerCase()) + "</strong>. " : "") +
        (jo.x ? "Some employers want " + esc(jo.x.toLowerCase()) + " in a related job first." : "");
    }
    var entryBody = j2
      ? "<p><strong>" + esc(j.t) + ":</strong> " + (entryLine(j) || "Check entry-level postings in this field.") + "</p><p><strong>" + esc(j2.t) + ":</strong> " + (entryLine(j2) || "Check entry-level postings in this field.") + "</p>"
      : "<p>" + (j.z && j.z <= 2 ? "Good news: O*NET rates this job " + esc(M.jz[j.z]).toLowerCase() + ". " : "") + (j.j ? "Typical training after you’re hired (BLS): <strong>" + esc(j.j.toLowerCase()) + "</strong>. " : "") + (j.x ? "Some employers want " + esc(j.x.toLowerCase()) + " in a related job first." : "") + "</p>";
    var tabs = [
      ["intern", "Internship", '<p>' + (deg ? "Internships are a common way in for this job." : "Internships are less common for this job, but related ones (in the same company or field) still build experience.") + '</p><ul class="ck9-list"><li><strong>Federal internships:</strong> the USAJOBS Pathways Internship Program is for current students, including those in career and technical programs, Registered Apprenticeship and Job Corps. Interns who finish 480 hours of work and their program can be eligible for conversion to a permanent job. <a href="https://www.usajobs.gov/help/working-in-government/unique-hiring-paths/students/" target="_blank" rel="noopener noreferrer">USAJOBS students &amp; grads ↗</a></li><li><strong>Recent graduates:</strong> the Pathways Recent Graduates Program is for people within 2 years of finishing a qualifying degree or certificate (veterans up to 6). <a href="https://www.usajobs.gov/help/working-in-government/unique-hiring-paths/students/" target="_blank" rel="noopener noreferrer">How Pathways works ↗</a></li><li><strong>School and college job boards:</strong> your school’s career center runs an internship board. Ask them for access and for alumni in this field.</li><li><strong>Company career pages:</strong> search “[company] ' + esc(title) + ' intern” or “[company] early careers”.</li></ul><p class="cite">Unpaid internships at for-profit companies must meet the “primary beneficiary” test: <a href="https://www.dol.gov/agencies/whd/fact-sheets/71-flsa-internships" target="_blank" rel="noopener noreferrer">DOL Fact Sheet #71</a>.</p>'],
      ["entry", "Entry-level", entryBody +
        (near.length ? '<p class="cite">Starter jobs O*NET lists as related, often a stepping stone:</p><div class="chips9">' + near.map(function (x) { return '<a class="chip9" href="' + href("job/" + x.c) + '">' + esc(x.t) + "</a>"; }).join("") + "</div>" : "") +
        '<ul class="ck9-list"><li>Apply on company career pages and at <a href="https://www.careeronestop.org/LocalHelp/AmericanJobCenters/find-american-job-centers.aspx" target="_blank" rel="noopener noreferrer">American Job Centers ↗</a> (free help).</li><li>Ages 16–24: <a href="https://www.jobcorps.gov/" target="_blank" rel="noopener noreferrer">Job Corps ↗</a> offers free training and job placement help.</li><li>Look for “trainee”, “helper”, “assistant” or “associate” in titles.</li></ul>'],
      ["appr", "Apprenticeship", rap.length ? '<p>The U.S. Department of Labor lists <strong>' + rap.length + (rap.length >= 40 ? "+" : "") + " registered apprenticeship occupation" + (rap.length === 1 ? "" : "s") + '</strong> linked to ' + (j2 ? "these fields" : "this job") + ', including:</p><div class="chips9 chips9-static">' + rap.slice(0, 8).map(function (t) { return '<span class="chip9">' + esc(t) + "</span>"; }).join("") + '</div><p class="row9"><a class="btn btn-sm" href="https://www.apprenticeship.gov/apprenticeship-job-finder?keyword=' + encodeURIComponent(j2 ? title : rap[0]) + '" target="_blank" rel="noopener noreferrer">Find openings near you ↗</a><a class="btn btn-ghost btn-sm" href="https://www.apprenticeship.gov/apprenticeship-occupations" target="_blank" rel="noopener noreferrer">Occupation finder ↗</a></p><p class="cite">Registered apprenticeships are paid jobs. You earn while you learn, and wages usually rise as your skills grow.</p>' :
        '<p>No registered apprenticeship is linked to ' + (j2 ? "either field" : "this exact job") + ' in the DOL crosswalk. Related programs may still exist: search the <a href="https://www.apprenticeship.gov/apprenticeship-job-finder" target="_blank" rel="noopener noreferrer">Apprenticeship.gov job finder ↗</a>, or try a pre-apprenticeship or community college program.</p>']
    ];
    var def = r[0].indexOf("Apprentice") === 0 ? "appr" : r[0].indexOf("Internship") === 0 ? "intern" : "entry";
    /* v88: when the slot is a <details> (roadmap dropdown) the title moves into the summary and the rest into .dd88-body */
    var dd88 = slot.tagName === "DETAILS" && window.SR_DD88_SUM;
    slot.innerHTML = (dd88 ? SR_DD88_SUM({ k: "No experience? Start here", t: "Get your first foot in the door", hid: "first9-h", m: "Best first route: " + esc(r[0]), ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4.5a1 1 0 0 1 1-1h9.5a1 1 0 0 1 1 1V21"/><path d="M3 21h18M12.5 12v.01"/></svg>' }) + '<div class="dd88-body">' : "") +
      '<section class="first9 glow9" aria-labelledby="first9-h"><div class="first9-art" aria-hidden="true">' + (window.SR_ART ? SR_ART.door : "") + '</div>' + (dd88 ? "" : '<p class="eyebrow">No experience? Start here</p><h2 class="h-sec" id="first9-h">Get your first foot in the door</h2>') +
      '<div class="first9-badges">' + (hiZ ? '<span class="tag">' + esc(M.jz[hiZ]) + "</span>" : "") + trainTags.map(function (t) { return '<span class="tag">Training: ' + esc(t) + "</span>"; }).join("") + '<span class="tag">' + esc(hiEd != null ? M.edu[hiEd] : "Education not listed") + "</span>" + (rap.length ? '<span class="tag tag-appr">Apprenticeship available</span>' : "") + "</div>" +
      '<div class="first9-route"><strong>Best first route: ' + esc(r[0]) + "</strong><p>" + r[1] + "</p></div>" +
      '<div class="tabs9" role="tablist" aria-label="Ways in">' + tabs.map(function (t) { return '<button type="button" role="tab" id="ft-' + t[0] + '" aria-controls="fp-' + t[0] + '" aria-selected="' + (t[0] === def) + '" tabindex="' + (t[0] === def ? 0 : -1) + '" data-ft="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      tabs.map(function (t) { return '<div class="tabp9" role="tabpanel" id="fp-' + t[0] + '" aria-labelledby="ft-' + t[0] + '"' + (t[0] === def ? "" : " hidden") + ">" + t[2] + "</div>"; }).join("") +
      '<div class="first9-more"><details class="det9"><summary>Cold outreach template</summary><pre class="tmpl9 pre9">' + esc(outreach) + '</pre><button type="button" class="btn btn-ghost btn-sm" data-copyfo>Copy</button><p class="cite">Personalize every message. Send to one person at a time.</p></details>' +
      '<details class="det9"><summary>Portfolio and project ideas</summary><ul class="ck9-list">' + ideas.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></details>" +
      '<details class="det9"><summary>No-experience resume</summary><ol class="cite-list">' + NOEXP.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + '</ol><a class="btn btn-sm" href="' + href("resume-builder") + '">Open the resume builder</a></details></div>' +
      '<p class="first9-links"><a href="' + href("paths/first") + '">Full first-job guide</a></p>' +
      '<p class="src-notes"><a href="#job-sources">Sources &amp; data notes</a></p></section>' + (dd88 ? "</div>" : "");
    var tl = slot.querySelector(".tabs9");
    tl.addEventListener("click", function (e) { var b = e.target.closest("[data-ft]"); if (b) sel(b.getAttribute("data-ft"), true); });
    tl.addEventListener("keydown", function (e) { if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; var bs = [].slice.call(tl.querySelectorAll("[data-ft]")), i = bs.indexOf(document.activeElement); if (i < 0) return; var n = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length]; sel(n.getAttribute("data-ft"), true); e.preventDefault(); });
    function sel(k, focus) { slot.querySelectorAll("[data-ft]").forEach(function (b) { var on = b.getAttribute("data-ft") === k; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }); slot.querySelectorAll(".tabp9").forEach(function (p) { p.hidden = p.id !== "fp-" + k; }); }
    slot.querySelector("[data-copyfo]").onclick = function () { H.copy(outreach); H.toast("Template copied."); };
    if (window.SR_REVEAL) SR_REVEAL(slot);
  }
  function sameSave(s, d) {
    if (d.combo) return s.c === (d.comboKey || d.c) && s.t === d.t;
    return s.c === d.c && (s.v || null) === (d.v || null);
  }
  function saveCode(d) { return d.combo ? (d.comboKey || d.c) : d.c; }
  function actions(d) {
    var hero = document.querySelector("#job-app .job-hero .wrap, #combo-app .job-hero .wrap"); if (!hero || hero.querySelector(".jact9")) return;
    /* v36: member accounts are not live yet (launch.publicAccounts must be exactly true to show Save / Job alerts).
       Offer what works today instead: print or save as PDF, plus the two jump links. */
    var LCH36 = (window.SR_CONFIG && window.SR_CONFIG.launch) || {};
    if (LCH36.publicAccounts !== true) {
      var bar0 = document.createElement("div"); bar0.className = "jact9";
      var PR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z"/></svg>';
      bar0.innerHTML = '<button type="button" class="save12" data-jprint>' + PR + '<span>Print or save this roadmap as a PDF</span><small>Your checkmarks stay saved in this browser</small></button><div class="jact9-sub"><a class="btn btn-ghost btn-sm" href="#open12" data-jopen>Where to apply</a><a class="btn btn-ghost btn-sm" href="#first9" data-jfirst>No experience? Start here</a></div>';
      hero.appendChild(bar0);
      var oldS = document.getElementById("save12-sticky"); if (oldS) oldS.remove();
      bar0.querySelector("[data-jprint]").onclick = function () { try { window.print(); } catch (e) { H.toast("Use your browser’s Print menu to save a PDF."); } };
      bar0.querySelector("[data-jopen]").onclick = function (e) { e.preventDefault(); var t = document.getElementById("open12"); if (!t && window.SR28 && SR28.more("open12")) return; if (t) t.scrollIntoView({ behavior: "smooth" }); };
      bar0.querySelector("[data-jfirst]").onclick = function (e) { e.preventDefault(); var t = document.getElementById("first9"); if (!t && window.SR28 && SR28.more("first9")) return; if (t) t.scrollIntoView({ behavior: "smooth" }); };
      if (/trad|crypto|blockchain|invest|securit|financial/i.test(d.t) && !hero.querySelector(".ctx9-fin")) hero.insertAdjacentHTML("beforeend", '<p class="ctx9 ctx9-fin" role="note">Career information only. Nothing here is financial or investment advice, and trading or crypto can lose money.</p>');
      return;
    }
    var u = A && A.user(), saved = u && u.saved.some(function (s) { return sameSave(s, d); });
    var bar = document.createElement("div"); bar.className = "jact9";
    var SV = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
    function lbl(on) { return on ? SV + "<span>Saved to your account ✓</span>" : SV + "<span>Save this roadmap to your account</span><small>Keeps your checklist and progress</small>"; }
    bar.innerHTML = '<button type="button" class="save12' + (saved ? " is-saved" : "") + '" data-jsave aria-pressed="' + !!saved + '">' + lbl(saved) + '</button><div class="jact9-sub"><button type="button" class="btn btn-ghost btn-sm" data-jalert>Get job alerts for this</button><a class="btn btn-ghost btn-sm" href="#open12" data-jopen>Where to apply</a><a class="btn btn-ghost btn-sm" href="#first9" data-jfirst>No experience? Start here</a></div>';
    hero.appendChild(bar);
    var old12 = document.getElementById("save12-sticky"); if (old12) old12.remove();
    var sticky = document.createElement("div"); sticky.id = "save12-sticky"; sticky.className = "save12-sticky" + (saved ? " is-saved" : "");
    sticky.innerHTML = '<p><strong>' + H.esc(d.t) + '</strong><span>Keep your steps and progress</span></p><button type="button" class="save12 save12-sm" data-jsave aria-pressed="' + !!saved + '">' + lbl(saved) + "</button>";
    document.body.appendChild(sticky);
    if ("IntersectionObserver" in window) { var io = new IntersectionObserver(function (es) { sticky.classList.toggle("on", !es[0].isIntersecting && !sticky.classList.contains("is-saved")); }); io.observe(bar); }
    function sync(now) { document.querySelectorAll("[data-jsave]").forEach(function (b) { b.innerHTML = lbl(now); b.setAttribute("aria-pressed", now); b.classList.toggle("is-saved", now); }); sticky.classList.toggle("is-saved", now); if (now) sticky.classList.remove("on"); }
    function onSave() {
      var rec = { c: saveCode(d), v: d.v || null, t: d.t, combo: d.combo ? 1 : 0, skey: d.skey || null };
      if (!A.user()) { H.toast("Create an account to save roadmaps."); try { sessionStorage.setItem("sr_pending_save", JSON.stringify(rec)); } catch (e) {} setTimeout(function () { location.href = href("start"); }, 900); return; }
      A.update(function (x) { var i = x.saved.findIndex(function (s) { return sameSave(s, d); }); if (i >= 0) x.saved.splice(i, 1); else x.saved.unshift(Object.assign({ ts: Date.now() }, rec)); });
      var now = A.user().saved.some(function (s) { return sameSave(s, d); });
      sync(now); if (now) celebrate(d.t); else H.toast("Removed from your account.");
    }
    document.querySelectorAll("[data-jsave]").forEach(function (b) { b.onclick = onSave; });
    bar.querySelector("[data-jopen]").onclick = function (e) { e.preventDefault(); var t = document.getElementById("open12"); if (!t && window.SR28 && SR28.more("open12")) return; if (t) t.scrollIntoView({ behavior: "smooth" }); };
    bar.querySelector("[data-jalert]").onclick = function () {
      if (!A.user()) { location.href = href("start"); return; }
      var isPlus = A.isPlus(), sc = saveCode(d);
      A.update(function (x) { x.alerts = x.alerts || { roles: [], locations: [], freq: "weekly" }; if (!x.alerts.roles.some(function (r) { return r.c === sc && (!d.combo || r.t === d.t); })) { if (!isPlus) x.alerts.roles = []; x.alerts.roles.push({ c: sc, v: d.v || null, t: d.t, combo: d.combo ? 1 : 0 }); } });
      H.toast(isPlus ? "Added to your alerts." : "Set as your free alert role (Plus allows more)."); setTimeout(function () { location.href = href("account/alerts"); }, 900);
    };
    bar.querySelector("[data-jfirst]").onclick = function (e) { e.preventDefault(); var t = document.getElementById("first9"); if (!t && window.SR28 && SR28.more("first9")) return; if (t) t.scrollIntoView({ behavior: "smooth" }); };
    if (/trad|crypto|blockchain|invest|securit|financial/i.test(d.t) && !hero.querySelector(".ctx9-fin")) hero.insertAdjacentHTML("beforeend", '<p class="ctx9 ctx9-fin" role="note">Career information only. Nothing here is financial or investment advice, and trading or crypto can lose money.</p>');
  }
  function celebrate(t) {
    var o = document.getElementById("cel12"); if (o) o.remove();
    o = document.createElement("div"); o.id = "cel12"; o.className = "cel12"; o.setAttribute("role", "status"); o.setAttribute("aria-live", "polite");
    var bits = ""; for (var i = 0; i < 28; i++) bits += '<i style="--x:' + ((i * 37) % 100) + "%;--d:" + (i % 7) * 0.06 + "s;--c:" + ["#004FCB", "#8C9196", "#5B8DEF", "#2D2D2D", "#BFD3F7"][i % 5] + '"></i>';
    o.innerHTML = '<div class="cel12-bits" aria-hidden="true">' + bits + '</div><div class="cel12-card"><div class="cel12-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg></div><h2>Roadmap saved!</h2><p><strong>' + H.esc(t) + "</strong> is in your account. Your checklist and progress come with it.</p>" +
      '<p class="cel12-btns"><a class="btn" href="' + href("account/roadmaps") + '">Go to my roadmaps</a><button type="button" class="btn btn-ghost" data-celx>Keep going</button></p></div>';
    document.body.appendChild(o);
    var close = function () { o.classList.add("out"); setTimeout(function () { o.remove(); }, 250); };
    o.querySelector("[data-celx]").onclick = close; o.addEventListener("click", function (e) { if (e.target === o) close(); });
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
    setTimeout(function () { var b = o.querySelector("[data-celx]"); if (b) b.focus(); }, 50);
  }
  window.SR12_CELEBRATE = celebrate;
  function indie(d) {
    var f = document.getElementById("first9"); if (!f || !window.SR_INDIE_CARD || !d) return;
    var box = document.getElementById("indie9-job"); if (!box) { box = document.createElement("div"); box.id = "indie9-job"; f.parentNode.insertBefore(box, f.nextSibling); }
    box.innerHTML = SR_INDIE_CARD(d.combo && d.c2 ? [d.c, d.c2] : d.c, d.t);
  }
  window.addEventListener("sr:job", function (e) { first(e.detail); actions(e.detail); indie(e.detail); });
  window.addEventListener("sr:auth", function () { if (window.SR9_LASTJOB) indie(window.SR9_LASTJOB); });
  window.addEventListener("sr:auth", function () { var b = document.querySelector(".jact9"); if (b) { b.remove(); var h = document.querySelector("#job-app h1, #combo-app h1"); if (h && window.SR9_LASTJOB) actions(window.SR9_LASTJOB); } });
  window.addEventListener("sr:job", function (e) { window.SR9_LASTJOB = e.detail; });
  if (window.SR_CURJOB) { window.SR9_LASTJOB = window.SR_CURJOB; first(window.SR_CURJOB); actions(window.SR_CURJOB); indie(window.SR_CURJOB); }
})();
