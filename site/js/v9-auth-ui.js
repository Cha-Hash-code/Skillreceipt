/* SkillReceipt v9: sign-up / sign-in UI (onboarding page, account sign-in) + shared job picker.
   Every sign-up method (Google, Apple, Microsoft, LinkedIn, email + password, magic link) requires:
   a neutral age check (13+; under-13 entries are blocked and not stored) and the unchecked Terms/Privacy box. */
(function () {
  var H = window.SR9, A = window.SRAcct, AU = window.SRAuth; if (!H || !A || !AU) return;
  var esc = H.esc, href = H.href, SINGLE = !!window.SR_SINGLE;
  var TERMS_VERSION = "terms-2026-11-25";
  var LCH = (window.SR_CONFIG && window.SR_CONFIG.launch) || {};
  var PUB_ACCT = LCH.publicAccounts !== false, PUB_SUG = LCH.publicSuggestions !== false;
  var D = window.SR_JOBS, J = D ? D.jobs : [], BY = {}; J.forEach(function (j) { BY[j.c] = j; });
  var CERTS = window.SR_CERTS;
  function variantTitle(v) { return CERTS && CERTS.variants && CERTS.variants[v] ? CERTS.variants[v].t : null; }

  /* ---------- job picker (type-ahead over every O*NET title + aliases) ---------- */
  function jobPicker(el, onPick, ph) {
    var id = "jp" + Math.random().toString(36).slice(2, 7);
    el.innerHTML = '<div class="jp9"><label class="visually-hidden" for="' + id + '">Search a job</label><input id="' + id + '" type="search" autocomplete="off" placeholder="' + esc(ph || "Type a job, e.g. electrician, nurse, video editor") + '" role="combobox" aria-expanded="false" aria-controls="' + id + '-l" aria-autocomplete="list"><ul id="' + id + '-l" class="jp9-list" role="listbox" hidden></ul></div>';
    var inp = el.querySelector("input"), ul = el.querySelector("ul"), items = [], act = -1;
    function render() {
      var q = inp.value.trim(); if (!q || !window.SR_SEARCH) { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); lift(false); return; }
      items = (window.SR_SEARCH(q, 7) || []).map(function (r) { var j = J[r.i]; var v = r.al && r.al.v; return { c: j.c, v: v || null, t: v ? (variantTitle(v) || r.al.t) : (r.al ? r.al.t : r.alt || j.t), off: j.t, w: j.w }; });
      ul.innerHTML = items.map(function (it, i) { return '<li role="option" id="' + id + "-" + i + '" data-i="' + i + '"' + (i === act ? ' aria-selected="true"' : "") + "><strong>" + esc(it.t) + "</strong>" + (it.t !== it.off ? "<small>part of " + esc(it.off) + "</small>" : "") + (it.w ? '<span class="jp9-w">' + "$" + Math.round(it.w / 1000) + "k/yr median</span>" : "") + "</li>"; }).join("") || '<li class="jp9-none">' + (PUB_SUG ? 'No match yet. Try another word, or <button type="button" class="link-btn" data-suggest data-suggest-title="' + esc(q) + '">tell us the job</button> and we’ll email you a free report.' : 'No match yet. Try another keyword or <a href="' + href("all-jobs") + '">browse all jobs</a>.') + '</li>';
      ul.hidden = false; inp.setAttribute("aria-expanded", "true"); lift(true);
    }
    /* keep the open list above later content (e.g. the footer wave) and in view on phones */
    function lift(on) {
      var n = el; while (n && n !== document.body) { if (n.matches && n.matches("section, .page-section, .st9-pane, .wrap, main")) n.classList.toggle("dd9-open", on); n = n.parentElement; }
      if (on && !lift.done) { lift.done = true; var r = inp.getBoundingClientRect(), vh = window.innerHeight; if (r.top > vh * 0.35 && vh < 900) window.scrollBy({ top: r.top - 88, behavior: "smooth" }); }
      if (!on) lift.done = false;
    }
    function pick(i) { var it = items[i]; if (!it) return; inp.value = it.t; ul.hidden = true; inp.setAttribute("aria-expanded", "false"); lift(false); onPick(it); }
    inp.addEventListener("input", function () { act = -1; render(); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); act = Math.min(items.length - 1, act + 1); render(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, act - 1); render(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(act < 0 ? 0 : act); }
      else if (e.key === "Escape") { ul.hidden = true; }
    });
    ul.addEventListener("mousedown", function (e) { var li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); pick(+li.getAttribute("data-i")); } });
    inp.addEventListener("blur", function () { setTimeout(function () { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); lift(false); }, 150); });
    return { input: inp, set: function (t) { inp.value = t || ""; } };
  }

  /* ---------- auth panel ---------- */
  var PROV_ICON = { google: "G", apple: "", azure: "⊞", linkedin_oidc: "in" };
  function ageCheck(f) {
    var y = +f.querySelector("[name=by]").value, m = +f.querySelector("[name=bm]").value;
    if (!y || !m) return { err: "Please choose your birth month and year." };
    var d = new Date(), age = d.getFullYear() - y - ((d.getMonth() + 1) < m ? 1 : 0);
    if (age < 13) return { block: true };
    return { band: age < 18 ? "13-17" : "18+" };
  }
  function ageFields() {
    var y = new Date().getFullYear(), yrs = "", mos = "";
    for (var i = y; i >= y - 100; i--) yrs += "<option>" + i + "</option>";
    ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].forEach(function (n, i) { mos += '<option value="' + (i + 1) + '">' + n + "</option>"; });
    return '<fieldset class="age9"><legend>Date of birth <small>(we only keep whether you’re 13–17 or 18+)</small></legend><label><span class="visually-hidden">Birth month</span><select name="bm" required><option value="">Month</option>' + mos + '</select></label><label><span class="visually-hidden">Birth year</span><select name="by" required><option value="">Year</option>' + yrs + "</select></label></fieldset>";
  }
  function legalLinks() { return '<a href="' + href("terms") + '" target="_blank">Terms</a> and <a href="' + href("privacy") + '" target="_blank">Privacy Policy</a>'; }
  function authPanel(el, opts) {
    opts = opts || {}; var mode = opts.mode || "signup";
    var blocked = sessionStorage.getItem("sr_age_block") === "1";
    function draw() {
      var demo = AU.isDemo;
      if (mode === "signup" && blocked) { el.innerHTML = '<div class="auth9 auth9-blocked"><h3>Sorry, we can’t create an account</h3><p>SkillReceipt accounts are for people 13 and older. Nothing you entered was saved.</p><p><a href="' + href("home") + '">Back to the homepage</a></p></div>'; return; }
      el.innerHTML = '<div class="auth9">' +
        (demo ? '<p class="demo9"><strong>Demo mode.</strong> Accounts are saved only in this browser. Google, Apple, Microsoft and LinkedIn buttons are simulated until sign-in is configured (handoff/AUTH_SETUP.md).</p>' : "") +
        '<div class="auth9-tabs" role="tablist"><button type="button" role="tab" data-mode="signup" aria-selected="' + (mode === "signup") + '">Create account</button><button type="button" role="tab" data-mode="signin" aria-selected="' + (mode === "signin") + '">Sign in</button></div>' +
        '<form class="auth9-form" novalidate>' +
        (mode === "signup" ? ageFields() : "") +
        '<div class="oauth9">' + AU.oauthProviders.map(function (p) { return '<button type="button" class="oauth9-btn" data-oauth="' + p.id + '"><span class="oi oi-' + p.id + '" aria-hidden="true">' + PROV_ICON[p.id] + "</span>Continue with " + p.label + (demo ? ' <em>(demo)</em>' : "") + "</button>"; }).join("") + "</div>" +
        (AU.oauthProviders.length ? '<p class="or9"><span>or with email</span></p>' : "") +
        (mode === "signup" ? '<label class="fl9"><span>First name</span><input name="name" autocomplete="given-name" maxlength="40"></label>' : "") +
        '<label class="fl9"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>' +
        (AU.passwordless ? '<p class="cite">No password needed. We’ll email you a one-time link that signs you in.</p>' : '<div class="pw9"><label class="fl9"><span>Password <small>(10+ characters)</small></span><input name="password" type="password" autocomplete="' + (mode === "signup" ? "new-password" : "current-password") + '" minlength="10"></label></div>') +
        (mode === "signup" ? '<label class="ck9"><input type="checkbox" name="terms"> <span>I’m 13 or older and agree to the ' + legalLinks() + '. If I’m under 18, I have a parent’s or guardian’s permission.</span></label>' +
          '<label class="ck9"><input type="checkbox" name="optin"> <span>Email me job alerts for my fields. About one email a week, or up to one email a day if you choose daily. Unsubscribe anytime. See the <a href="' + href("privacy") + '" target="_blank">Privacy Policy</a>. <small>(Optional. We’ll ask you to confirm by email first.)</small></span></label>' :
          '<p class="cite clickwrap9">By continuing, you agree to the ' + legalLinks() + ".</p>") +
        '<p class="auth9-err" role="alert" hidden></p>' +
        (AU.passwordless ? '<div class="auth9-actions"><button type="submit" class="btn btn-lg" data-act="magic">' + (mode === "signup" ? "Email me a sign-up link" : "Email me a sign-in link") + "</button></div>" :
        '<div class="auth9-actions"><button type="submit" class="btn btn-lg" data-act="password">' + (mode === "signup" ? "Create my account" : "Sign in") + '</button><button type="button" class="btn btn-ghost" data-act="magic">Email me a ' + (mode === "signup" ? "sign-up" : "sign-in") + " link instead</button></div>") +
        (mode === "signup" ? '<p class="cite clickwrap9">By creating an account' + (AU.oauthProviders.length ? " with any method above (including Google, Apple, Microsoft or LinkedIn)" : "") + ', you agree to the ' + legalLinks() + ".</p>" : "") +
        '<div class="magic9" hidden></div></form></div>';
      bind();
    }
    function err(m) { var p = el.querySelector(".auth9-err"); p.textContent = m; p.hidden = !m; if (m) p.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    function gather(needPw) {
      var f = el.querySelector("form"), o = { email: (f.email.value || "").trim(), password: f.password ? f.password.value : "", profile: opts.profile ? opts.profile() : {} };
      if (mode === "signup") {
        var a = ageCheck(f);
        if (a.err) return err(a.err), null;
        if (a.block) { sessionStorage.setItem("sr_age_block", "1"); blocked = true; draw(); return null; } /* nothing stored */
        if (!f.terms.checked) return err("Please check the box to agree to the Terms and Privacy Policy."), null;
        o.ageBand = a.band; o.name = (f.name.value || "").trim(); o.emailOptIn = f.optin.checked;
        o.terms = { version: TERMS_VERSION, ts: new Date().toISOString(), method: null };
      }
      return o;
    }
    function done(u, how) { if (opts.onDone) opts.onDone(u, how); }
    function bind() {
      el.querySelectorAll("[data-mode]").forEach(function (b) { b.onclick = function () { mode = b.getAttribute("data-mode"); draw(); }; });
      var f = el.querySelector("form"); if (!f) return;
      f.onsubmit = function (e) {
        e.preventDefault(); err("");
        if (AU.passwordless) { sendLink(); return; }
        var o = gather(true); if (!o) return;
        if (!AU.validEmail(o.email.toLowerCase())) return err("Enter a valid email address.");
        if (mode === "signup") o.terms.method = "email+password";
        var btn = f.querySelector("[data-act=password]"); btn.disabled = true; btn.classList.add("is-busy");
        (mode === "signup" ? AU.signUp(o) : AU.signIn(o)).then(function (u) { done(u, mode); }).catch(function (x) { err(x.message || String(x)); }).then(function () { btn.disabled = false; btn.classList.remove("is-busy"); });
      };
      function sendLink() {
        err(""); var o = gather(false); if (!o) return;
        if (!AU.validEmail(o.email.toLowerCase())) return err("Enter your email first.");
        if (mode === "signup") o.terms.method = "magic link";
        if (mode === "signin" && !AU.exists(o.email)) return err("No account with that email yet. Choose Create account.");
        if (mode === "signup" && AU.isDemo && AU.exists(o.email)) return err("That email already has an account. Choose Sign in.");
        o.mode = mode;
        var mb = f.querySelector("[data-act=magic]"); if (mb) { mb.disabled = true; mb.classList.add("is-busy"); }
        AU.magicLink(o).then(function (r) {
          var box = el.querySelector(".magic9"); box.hidden = false;
          box.innerHTML = r.demoToken ? '<p><strong>Demo inbox</strong> — in production we’d email a one-time link to <strong>' + esc(o.email) + '</strong>. Nothing was sent.</p><button type="button" class="btn btn-sm" data-redeem>Open the sign-in link (demo)</button>' : "<p>Check your email: we sent a sign-in link to <strong>" + esc(o.email) + "</strong>.</p>";
          if (!r.demoToken) box.innerHTML = "<p>" + (mode === "signup" ? "Check your email. We sent a one-time link to <strong>" + esc(o.email) + "</strong>." : "Check your email. If <strong>" + esc(o.email) + "</strong> has an account, we sent it a one-time sign-in link.") + " It expires in 15 minutes.</p>" + (r.devLink ? '<p class="demo9">Local test only: <a href="' + esc(r.devLink) + '">open the link</a></p>' : "");
          var b = box.querySelector("[data-redeem]"); if (b) b.onclick = function () { AU.redeemMagic(r.demoToken).then(function (u) { done(u, "magic"); }).catch(function (x) { err(x.message); }); };
        }).catch(function (x) { err(x.message); }).then(function () { if (mb) { mb.disabled = false; mb.classList.remove("is-busy"); } });
      }
      var mbtn = f.querySelector("[data-act=magic]"); if (mbtn && !AU.passwordless) mbtn.onclick = sendLink;
      el.querySelectorAll("[data-oauth]").forEach(function (b) {
        b.onclick = function () {
          err(""); var o = gather(false); if (!o) return;
          var p = b.getAttribute("data-oauth"), label = b.textContent.replace(/\(demo\)/, "").replace("Continue with ", "").trim();
          if (mode === "signup") o.terms.method = p;
          if (!AU.isDemo) { AU.oauth(p, o).catch(function (x) { err(x.message); }); return; }
          var d = H.modal("m-oauth", "Continue with " + esc(label) + " (demo)",
            '<p class="demo9"><strong>Simulated sign-in.</strong> Nothing is sent to ' + esc(label) + ". Once Supabase Auth is configured this button opens " + esc(label) + "’s real sign-in screen and asks only for your basic profile and email (openid, email, profile).</p>" +
            '<form class="oauth9-form"><label class="fl9"><span>Name on the demo account</span><input name="n" value="' + esc(o.name || "") + '" required maxlength="40"></label><label class="fl9"><span>Email on the demo account</span><input name="e" type="email" value="' + esc(o.email || "") + '" required></label>' +
            (mode === "signin" ? '<p class="cite clickwrap9">By continuing, you agree to the ' + legalLinks() + ".</p>" : '<p class="cite clickwrap9">You already agreed to the ' + legalLinks() + " above.</p>") +
            '<p class="auth9-err" role="alert" hidden></p><p class="mod-actions"><button class="btn" type="submit">Continue as this person</button></p></form>');
          var ff = d.querySelector("form");
          ff.onsubmit = function (e) {
            e.preventDefault(); o.name = ff.n.value.trim(); o.email = ff.e.value.trim();
            if (mode === "signin" && !AU.exists(o.email)) { var pe0 = ff.querySelector(".auth9-err"); pe0.textContent = "No account with that email yet. Close this and choose Create account (you’ll confirm your age and the Terms first)."; pe0.hidden = false; return; }
            AU.oauth(p === "azure" ? "microsoft" : p === "linkedin_oidc" ? "linkedin" : p, o).then(function (u) { d.close(); done(u, p); }).catch(function (x) { var pe = ff.querySelector(".auth9-err"); pe.textContent = x.message; pe.hidden = false; });
          };
          H.openModal("m-oauth"); setTimeout(function () { (ff.n.value ? ff.e : ff.n).focus(); }, 50);
        };
      });
    }
    draw();
    return { setMode: function (m) { mode = m; draw(); } };
  }

  /* ---------- onboarding page: pick path -> pick field/job -> create account ---------- */
  var PATHS = {
    first: { t: "I’ve never had a job", s: "Internships, apprenticeships and entry-level roles. We’ll show where to find them and how to get in.", art: "door" },
    switch: { t: "I want to switch careers", s: "See jobs near what you do now, what changes, and the fastest bridge.", art: "paths" },
    level: { t: "I want to level up where I am", s: "Next roles up, certifications that count, and how to ask for more.", art: "grow" },
    /* v30: 4th path links straight to the combined Make money yourself / Go independent page (make-money?type=indie); no extra steps. */
    indie: { t: "I want to go independent", s: "Freelance, contract or start your own business. See what licenses, skills and steps it takes to work for yourself.", art: "own30", link: "independent" }
  };
  var FIELDS = [["health", "Healthcare", ["29", "31"]], ["trades", "Skilled trades", ["47", "49", "51"]], ["tech", "Tech & AI", ["15"]], ["creative", "Creative & media", ["27"]], ["business", "Business & office", ["11", "13", "43"]], ["public", "Public service & law", ["33", "21", "23"]], ["transport", "Driving & logistics", ["53"]], ["education", "Teaching", ["25"]], ["hospitality", "Food, retail & service", ["35", "39", "41", "37"]], ["science", "Science & engineering", ["17", "19"]]];
  var STARTERS = { health: ["31-9097.00", "31-1131.00", "29-2061.00", "31-9092.00"], trades: ["47-2111.00", "47-2152.00", "49-9021.00", "51-4121.00"], tech: ["15-1232.00", "15-1252.00", "15-1212.00", "15-2051.00"], creative: ["27-1024.00", "27-4032.00", "27-3043.00", "27-4021.00"], business: ["43-4051.00", "43-3031.00", "13-1161.00", "43-6014.00"], public: ["33-2011.00", "33-3051.00", "21-1093.00", "23-2011.00"], transport: ["53-3032.00", "53-3031.00", "43-5021.00", "53-7062.00"], education: ["25-9045.00", "25-2021.00", "25-3031.00", "39-9011.00"], hospitality: ["35-2014.00", "41-2031.00", "35-3031.00", "39-5012.00"], science: ["17-3023.00", "19-4021.00", "17-2051.00", "19-4031.00"] };
  /* v29: the career-switch path has its own two job steps (current job, then target job) with separate state,
     so a pick never carries over between questions. Other paths are unchanged: Your path → Your job (→ Your account). */
  function startPage() {
    var host = document.getElementById("start9"); if (!host) return;
    var st = { step: 1, path: null, field: null, job: null, cur: null, curField: null };
    var s0 = H.sub(); if (PATHS[s0] && PATHS[s0].link) { location.replace(href(PATHS[s0].link)); return; } if (PATHS[s0]) { st.path = s0; st.step = 2; }
    var u = A.user();
    function keys() { var k = st.path === "switch" ? ["path", "cur", "tgt"] : ["path", "job"]; if (PUB_ACCT) k.push("acct"); return k; }
    var LBL = { path: "Path", cur: "Current job", tgt: "Target job", job: "Your job", acct: "Your account" };
    function stepKey() { var k = keys(); return st.step <= k.length ? k[st.step - 1] : "done"; }
    function bar() { var k = keys(); return '<ol class="stepper9" aria-label="Progress">' + k.map(function (t, i) { var n = i + 1; return '<li class="' + (n < st.step ? "done" : n === st.step ? "on" : "") + '"' + (n === st.step ? ' aria-current="step"' : "") + "><span>" + (n < st.step ? "✓" : n) + "</span>" + (st.path === "switch" || t !== "path" ? LBL[t] : "Your path") + "</li>"; }).join("") + "</ol>"; }
    function jobHref(j, from) { var h = href("job/" + j.c + (j.v ? "/" + j.v : "")); return from && !SINGLE && !j.v ? h + "&from=" + encodeURIComponent(from.c) : h; }
    function saveSwitch() { try { if (st.path === "switch" && st.cur && st.job) localStorage.setItem("sr_switch29", JSON.stringify({ cur: { c: st.cur.c, t: st.cur.t }, tgt: { c: st.job.c, t: st.job.t }, ts: Date.now() })); } catch (e) {} }
    function finish() {
      saveSwitch();
      var from = st.path === "switch" ? st.cur : null;
      if (!PUB_ACCT) { location.href = st.job ? jobHref(st.job, from) : href("paths/" + (st.path || "first")); return; }
      st.step = A.user() ? keys().length + 1 : keys().indexOf("acct") + 1; if (A.user()) saveProfile(); render(); focusPane();
    }
    function picker(kind) {
      /* kind: "cur" (current job), "tgt" (target job, switch path) or "job" (other paths) */
      var fieldKey = kind === "cur" ? "curField" : "field", pick = kind === "cur" ? st.cur : st.job;
      var head = kind === "cur" ? "What job are you in now?" : kind === "tgt" ? "What job would you like to switch to?" : st.path === "level" ? "What job are you in now?" : "What kind of work interests you?";
      var sub = kind === "cur" ? "Pick your field, or type your job title. We’ll compare it with the job you want next." : kind === "tgt" ? "Now pick the job you want next" + (st.cur ? " (you’re coming from <strong>" + esc(st.cur.t) + "</strong>)" : "") + ". We’ll show the gap to close." : "Pick a field to see a few ideas, or type any job.";
      return '<div class="st9-pane" data-step="' + st.step + '" data-kind="' + kind + '"><h2>' + head + '</h2><p class="sub">' + sub + " Official U.S. occupations are searchable, including by everyday job titles.</p>" +
        '<div class="chips9" role="group" aria-label="Fields">' + FIELDS.map(function (f) { return '<button type="button" class="chip9' + (st[fieldKey] === f[0] ? " is-on" : "") + '" data-field="' + f[0] + '" aria-pressed="' + (st[fieldKey] === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</div>" +
        '<div class="st9-ideas">' + (st[fieldKey] ? (STARTERS[st[fieldKey]] || []).filter(function (c) { return BY[c]; }).map(function (c) { var j = BY[c]; return '<button type="button" class="idea9 glow9' + (pick && pick.c === c ? " is-on" : "") + '" data-job="' + c + '"><strong>' + esc(j.t) + "</strong><small>" + (j.z ? "Job Zone " + j.z + " · " : "") + (j.w ? "$" + Math.round(j.w / 1000) + "k median (BLS)" : "") + "</small></button>"; }).join("") : "") + "</div>" +
        '<div class="st9-search"><p class="st9-or">Or search any job</p><div id="st9-jp"></div></div>' +
        '<p class="st9-picked" aria-live="polite">' + (pick ? (kind === "cur" ? "Your job now: " : kind === "tgt" ? "Switching to: " : "Picked: ") + "<strong>" + esc(pick.t) + "</strong>" : "") + "</p>" +
        '<p class="st9-warn" role="alert" hidden></p>' +
        '<div class="st9-nav"><button type="button" class="btn btn-ghost" data-back>Back</button><button type="button" class="link-btn" data-skipjob>' + (kind === "cur" ? "Skip this step" : "Not sure yet") + '</button><button type="button" class="btn btn-lg" data-next' + (pick ? "" : " disabled") + ">" + (kind === "cur" ? "Next: target job" : kind === "tgt" ? "See my gap" : "Continue") + "</button></div></div>";
    }
    function render() {
      var html = bar(), k = stepKey();
      if (k === "path") {
        html += '<div class="st9-pane" data-step="1"><h2>Where are you starting from?</h2><p class="sub">Pick the one that sounds most like you. You can change it any time.</p><div class="path9-grid n4">' +
          Object.keys(PATHS).map(function (k) { var p = PATHS[k], inner = '<span class="path9-art" aria-hidden="true">' + (p.art === "own30" && window.SR_ILL ? SR_ILL.scene({ m: "briefcase", s: "store", seed: "indie", plain: true }) : window.SR_ART && SR_ART[p.art] ? SR_ART[p.art] : "") + "</span><strong>" + p.t + "</strong><small>" + p.s + "</small>"; return p.link ? '<a class="path9-card path9-big glow9" href="' + href(p.link) + '" data-path-link="' + k + '">' + inner + "</a>" : '<button type="button" class="path9-card path9-big glow9' + (st.path === k ? " is-on" : "") + '" data-path="' + k + '">' + inner + "</button>"; }).join("") + "</div></div>";
      } else if (k === "cur" || k === "tgt" || k === "job") {
        html += picker(k);
      } else if (k === "acct") {
        html += '<div class="st9-pane st9-acct" data-step="' + st.step + '"><div class="st9-recap"><h2>Save your plan</h2><p class="sub">Create an account to keep your roadmap, progress and alerts.</p><ul class="recap9"><li><span>Path</span><strong>' + esc(PATHS[st.path] ? PATHS[st.path].t : "Exploring") + "</strong></li>" + (st.path === "switch" ? "<li><span>Current job</span><strong>" + esc(st.cur ? st.cur.t : "Not given") + "</strong></li><li><span>Target job</span><strong>" : "<li><span>Job</span><strong>") + esc(st.job ? st.job.t : "Still deciding") + "</strong></li></ul>" + (A.pendingRef() ? '<p class="ref9-note">🎁 Invite code <strong>' + esc(A.pendingRef().code) + "</strong> will be applied.</p>" : "") + '<p><button type="button" class="link-btn" data-back>Change</button> · <a href="' + (st.job ? jobHref(st.job, st.path === "switch" ? st.cur : null) : href("all-jobs")) + '">Skip and just look around</a></p></div><div id="st9-auth"></div></div>';
      } else {
        var me = A.user();
        html = '<div class="st9-pane st9-done" data-step="done"><div class="done9-art" aria-hidden="true">' + (window.SR_ART ? SR_ART.receipt : "") + '</div><h2>You’re in, ' + esc(me ? (me.name || "friend").split(" ")[0] : "friend") + '.</h2><p class="sub">Your plan is saved' + (me && me.referredBy ? " and your friend’s invite was applied" : "") + '. Here’s where to go next.</p><div class="done9-ctas">' +
          (st.job ? '<a class="btn btn-lg" href="' + jobHref(st.job, st.path === "switch" ? st.cur : null) + '">Open my ' + esc(st.job.t) + " roadmap</a>" : '<a class="btn btn-lg" href="' + href("all-jobs") + '">Find my job</a>') +
          '<a class="btn btn-ghost btn-lg" href="' + href("paths/" + (st.path || "first")) + '">See my ' + (st.path === "switch" ? "career-switch" : st.path === "level" ? "level-up" : "first-job") + ' plan</a><a class="btn btn-ghost btn-lg" href="' + href("account") + '">Go to my account</a></div>' +
          (me && me.emailOptIn ? '<p class="cite">You asked for email alerts. We’ll ask you to confirm first (double opt-in). In this preview nothing is sent; confirm it in Account → Alerts.</p>' : "") + "</div>";
      }
      host.innerHTML = html;
      var kind = k;
      host.querySelectorAll("[data-path]").forEach(function (b) { b.onclick = function () { var np = b.getAttribute("data-path"); if (np !== st.path) { st.job = null; st.cur = null; st.field = null; st.curField = null; } st.path = np; st.step = 2; render(); focusPane(); }; });
      host.querySelectorAll("[data-field]").forEach(function (b) { b.onclick = function () { st[kind === "cur" ? "curField" : "field"] = b.getAttribute("data-field"); render(); }; });
      function setPick(o) {
        if (kind === "tgt" && st.cur && o.c === st.cur.c && !o.v) { var w = host.querySelector(".st9-warn"); w.textContent = "That’s the job you’re in now. Pick a different job to switch to."; w.hidden = false; return; }
        if (kind === "cur") st.cur = o; else st.job = o; render();
      }
      host.querySelectorAll(".idea9[data-job]").forEach(function (b) { b.onclick = function () { var j = BY[b.getAttribute("data-job")]; setPick({ c: j.c, v: null, t: j.t }); }; });
      var jp = host.querySelector("#st9-jp"); if (jp) jobPicker(jp, function (it) { setPick({ c: it.c, v: it.v, t: it.t }); }, kind === "cur" ? "Type your job now, e.g. cashier, customer service" : kind === "tgt" ? "Type the job you want, e.g. electrician, nurse" : null);
      var bk = host.querySelectorAll("[data-back]"); bk.forEach(function (b) { b.onclick = function () { st.step = Math.max(1, st.step - 1); render(); focusPane(); }; });
      var nx = host.querySelector("[data-next]"); if (nx) nx.onclick = function () { if (kind === "cur") { st.step++; render(); focusPane(); return; } finish(); };
      var sk = host.querySelector("[data-skipjob]"); if (sk) sk.onclick = function () { if (kind === "cur") { st.cur = null; st.step++; render(); focusPane(); return; } st.job = null; finish(); };
      var au = host.querySelector("#st9-auth");
      if (au) authPanel(au, { mode: "signup", profile: function () { return { path: st.path, field: st.field, job: st.job, cur: st.cur }; }, onDone: function () { saveProfile(); st.step = keys().length + 1; render(); focusPane(); H.toast("Account created. Welcome!"); } });
    }
    function saveProfile() { A.update(function (u) { u.profile = Object.assign(u.profile || {}, { path: st.path, field: st.field, job: st.job, cur: st.cur }); if (st.job && !u.saved.some(function (s) { return s.c === st.job.c && s.v === st.job.v; })) u.saved.unshift({ c: st.job.c, v: st.job.v, t: st.job.t, ts: Date.now() }); }); }
    function focusPane() { var h = host.querySelector(".st9-pane h2"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } host.scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (u && st.step < 2) { /* already signed in: keep onboarding useful as a "change my path" flow */ }
    render();
    window.addEventListener("sr:route", function (e) { if (String(e.detail).indexOf("start") === 0) { var s = H.sub(); if (PATHS[s]) { if (s !== st.path) { st.job = null; st.cur = null; } st.path = s; st.step = 2; } else if (!st.path) st.step = 1; render(); } });
  }

  window.SR9_AUTHPANEL = authPanel; window.SR9_JOBPICKER = jobPicker; window.SR9_PATHS = PATHS; window.SR9_FIELDS = FIELDS; window.SR9_STARTERS = STARTERS;
  startPage();
})();
