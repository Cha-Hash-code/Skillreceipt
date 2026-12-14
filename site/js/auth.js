/* SkillReceipt v9 (+v37 "cloudflare" adapter): pluggable auth + account store + referrals + plan + consent.
   Adapters: "demo" (this browser only: localStorage accounts, PBKDF2-SHA256 password hashes via WebCrypto,
   sessions, sign out) and "supabase" (real accounts; see handoff/AUTH_SETUP.md). Pages talk only to window.SRAuth
   and window.SRAcct, so switching adapters is a config change (js/config.js).
   Storage keys follow the cookie policy names: sr_session (essential), sr_consent (essential), sr_prefs (preferences,
   only with consent). Demo account data: sr_accounts, sr_u_<id>, sr_refs (referral ledger). */
(function () {
  var CFG = window.SR_CONFIG || {}, AC = CFG.auth || {}, PAY = CFG.payments || {};
  var LS = window.localStorage;
  function get(k, d) { try { var v = LS.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function del(k) { try { LS.removeItem(k); } catch (e) {} }
  function now() { return Date.now(); }
  function rid(n) { var a = new Uint8Array(n || 16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256 | 0; }); return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function b64(buf) { var s = "", b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function normEmail(e) { return String(e || "").trim().toLowerCase(); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
  var listeners = [];
  function emit() { var u = SRAcct.user(); listeners.forEach(function (f) { try { f(u); } catch (e) {} }); try { window.dispatchEvent(new CustomEvent("sr:auth", { detail: u })); } catch (e) {} }

  /* ---------- password hashing (demo) ---------- */
  var ITER = 210000; /* OWASP 2023 guidance for PBKDF2-HMAC-SHA256 is 600k; demo uses 210k to stay fast on phones. Production hashing is done by Supabase (bcrypt). */
  function hashPw(pw, saltHex) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error("This browser blocks secure hashing here. Open the site over https or as a local file."));
    var salt = new Uint8Array(saltHex.match(/../g).map(function (h) { return parseInt(h, 16); }));
    return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]).then(function (key) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: ITER }, key, 256);
    }).then(b64);
  }

  /* ---------- referral codes ---------- */
  var ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function makeCode(name) {
    var p = String(name || "SR").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "SR";
    var codes = get("sr_codes", {}), c;
    do { c = p + "-"; for (var i = 0; i < 4; i++) c += ALPH[(Math.random() * ALPH.length) | 0]; } while (codes[c]);
    return c;
  }
  var REF_RE = /^[A-Z]{1,4}-[A-Z2-9]{4}$/;
  function captureRef() {
    var m = /[?&]ref=([A-Za-z0-9-]{4,12})/.exec(location.search) || /[#&?]ref=([A-Za-z0-9-]{4,12})/.exec(location.hash);
    if (!m) return null;
    var code = m[1].toUpperCase();
    if (!REF_RE.test(code)) return null;
    var cur = get("sr_ref", null);
    if (!cur || cur.code !== code) set("sr_ref", { code: code, ts: now() }); /* last click wins, 30-day window */
    return code;
  }

  /* ---------- demo adapter ---------- */
  var Demo = {
    name: "demo",
    _accounts: function () { return get("sr_accounts", {}); },
    _save: function (a) { set("sr_accounts", a); },
    _session: function () { var s = get("sr_session", null); if (s && s.exp > now()) return s; if (s) del("sr_session"); return null; },
    _start: function (uid) { set("sr_session", { uid: uid, token: rid(24), at: now(), exp: now() + 30 * 864e5 }); },
    current: function () { var s = this._session(); if (!s) return null; var u = get("sr_u_" + s.uid, null); return u ? { id: s.uid, email: u.email, name: u.name, provider: u.provider } : null; },
    _create: function (o) {
      var a = this._accounts(), em = normEmail(o.email);
      var uid = "u_" + rid(8);
      a[em] = { uid: uid, salt: o.salt || null, hash: o.hash || null, provider: o.provider || "email", created: now(), verified: o.provider !== "email" };
      this._save(a);
      var code = makeCode(o.name || em);
      var codes = get("sr_codes", {}); codes[code] = uid; set("sr_codes", codes);
      var u = {
        id: uid, email: em, name: o.name || em.split("@")[0], provider: o.provider || "email", created: now(),
        ageBand: o.ageBand || null, termsAccepted: o.terms || null, emailOptIn: o.emailOptIn ? { ts: now(), confirmed: false } : null,
        profile: o.profile || {}, plan: { tier: "free" }, saved: [], resumes: [], tracker: [], reminders: [],
        alerts: { roles: [], locations: [], freq: "weekly", interns: false, status: o.emailOptIn ? "pending" : "off" },
        news: {}, requests: [], referral: { code: code }, invites: [], privacy: { optOut: false }
      };
      set("sr_u_" + uid, u);
      SRAcct._applyReferral(u);
      SRAcct._consumeInvite(u);
      this._start(uid);
      return u;
    },
    signUp: function (o) {
      var self = this, em = normEmail(o.email);
      if (!validEmail(em)) return Promise.reject(new Error("Enter a valid email address."));
      if (!o.password || o.password.length < 10) return Promise.reject(new Error("Use at least 10 characters for your password."));
      if (this._accounts()[em]) return Promise.reject(new Error("An account with this email already exists on this device. Sign in instead."));
      var salt = rid(16);
      return hashPw(o.password, salt).then(function (h) { var u = self._create({ email: em, name: o.name, salt: salt, hash: h, provider: "email", ageBand: o.ageBand, terms: o.terms, emailOptIn: o.emailOptIn, profile: o.profile }); emit(); return u; });
    },
    signIn: function (o) {
      var self = this, em = normEmail(o.email), a = this._accounts()[em];
      if (!a || !a.hash) return Promise.reject(new Error(a ? "This account uses " + a.provider + " sign-in (demo). Use that button." : "No account with that email on this device."));
      return hashPw(o.password || "", a.salt).then(function (h) { if (h !== a.hash) throw new Error("That password doesn’t match."); self._start(a.uid); emit(); return self.current(); });
    },
    /* Demo magic link: the "email" is shown on screen instead of sent. */
    magicLink: function (o) {
      var em = normEmail(o.email); if (!validEmail(em)) return Promise.reject(new Error("Enter a valid email address."));
      var tok = rid(16); set("sr_magic", { email: em, tok: tok, exp: now() + 15 * 60e3, o: { name: o.name, ageBand: o.ageBand, terms: o.terms, emailOptIn: o.emailOptIn, profile: o.profile } });
      return Promise.resolve({ demoToken: tok });
    },
    redeemMagic: function (tok) {
      var m = get("sr_magic", null); if (!m || m.tok !== tok || m.exp < now()) return Promise.reject(new Error("This sign-in link expired. Request a new one."));
      del("sr_magic");
      var a = this._accounts()[m.email];
      if (a) { this._start(a.uid); emit(); return Promise.resolve(this.current()); }
      var u = this._create({ email: m.email, name: m.o.name, provider: "magic link", ageBand: m.o.ageBand, terms: m.o.terms, emailOptIn: m.o.emailOptIn, profile: m.o.profile }); emit(); return Promise.resolve(u);
    },
    /* Demo OAuth: simulated; nothing is sent to Google, Apple, Microsoft or LinkedIn. */
    oauth: function (provider, o) {
      var em = normEmail(o.email); if (!validEmail(em)) return Promise.reject(new Error("Enter the email for the demo account."));
      var a = this._accounts()[em];
      if (a) { this._start(a.uid); emit(); return Promise.resolve(this.current()); }
      var u = this._create({ email: em, name: o.name, provider: provider, ageBand: o.ageBand, terms: o.terms, emailOptIn: o.emailOptIn, profile: o.profile }); emit(); return Promise.resolve(u);
    },
    exists: function (email) { return !!this._accounts()[normEmail(email)]; },
    signOut: function () { del("sr_session"); emit(); return Promise.resolve(); },
    token: function () { return Promise.resolve(null); },
    deleteAccount: function () {
      var s = this._session(); if (!s) return Promise.resolve();
      var u = get("sr_u_" + s.uid, null), a = this._accounts();
      if (u) { delete a[u.email]; this._save(a); var codes = get("sr_codes", {}); if (u.referral) delete codes[u.referral.code]; set("sr_codes", codes); }
      set("sr_refs", get("sr_refs", []).filter(function (r) { return r.referrer !== s.uid; }).map(function (r) { if (r.referee === s.uid) { r.referee = null; r.status = "account deleted"; } return r; }));
      del("sr_u_" + s.uid); del("sr_session"); emit(); return Promise.resolve();
    }
  };

  /* ---------- Supabase adapter (activates when config has url + anon key) ---------- */
  var Supa = {
    name: "supabase", client: null, user: null, ready: null,
    init: function () {
      var self = this;
      this.ready = new Promise(function (res, rej) {
        function go() {
          try {
            self.client = window.supabase.createClient(AC.supabaseUrl, AC.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" } });
            self.client.auth.getSession().then(function (r) { self._set(r.data.session); res(); });
            self.client.auth.onAuthStateChange(function (_e, session) { self._set(session); });
          } catch (e) { rej(e); }
        }
        if (window.supabase && window.supabase.createClient) return go();
        var s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"; s.async = true;
        s.onload = go; s.onerror = function () { rej(new Error("Could not load the Supabase client.")); };
        document.head.appendChild(s);
      });
      return this.ready;
    },
    _set: function (session) {
      var u = session && session.user;
      this.user = u ? { id: u.id, email: u.email, name: (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || (u.email || "").split("@")[0], provider: (u.app_metadata && u.app_metadata.provider) || "email" } : null;
      if (this.user) SRAcct._ensureLocal(this.user);
      emit();
    },
    _redirect: function () { var p = location.pathname.replace(/[^\/]*$/, ""); return location.origin + p + (AC.redirectPath || "account.html"); },
    _meta: function (o) { var r = get("sr_ref", null); return { name: o.name || "", age_band: o.ageBand || "", terms_version: o.terms ? o.terms.version : "", email_opt_in: !!o.emailOptIn, ref: r ? r.code : "" }; },
    current: function () { return this.user; },
    signUp: function (o) { var self = this; return this.ready.then(function () { return self.client.auth.signUp({ email: o.email, password: o.password, options: { data: self._meta(o), emailRedirectTo: self._redirect() } }); }).then(function (r) { if (r.error) throw r.error; return r.data.user; }); },
    signIn: function (o) { var self = this; return this.ready.then(function () { return self.client.auth.signInWithPassword({ email: o.email, password: o.password }); }).then(function (r) { if (r.error) throw r.error; return r.data.user; }); },
    magicLink: function (o) { var self = this; return this.ready.then(function () { return self.client.auth.signInWithOtp({ email: o.email, options: { emailRedirectTo: self._redirect(), data: self._meta(o) } }); }).then(function (r) { if (r.error) throw r.error; return { sent: true }; }); },
    oauth: function (provider, o) {
      var self = this; set("sr_pending_meta", self._meta(o || {}));
      var opts = { redirectTo: self._redirect() };
      if (provider === "azure") opts.scopes = "email"; /* basic scopes only: openid, email, profile */
      return this.ready.then(function () { return self.client.auth.signInWithOAuth({ provider: provider, options: opts }); }).then(function (r) { if (r.error) throw r.error; return { redirecting: true }; });
    },
    signOut: function () { var self = this; return this.ready.then(function () { return self.client.auth.signOut(); }); },
    token: function () { var self = this; return this.ready.then(function () { return self.client.auth.getSession(); }).then(function (r) { return r.data.session ? r.data.session.access_token : null; }); },
    deleteAccount: function () { var self = this; return this.ready.then(function () { return self.client.functions.invoke("delete-account"); }).then(function () { return self.client.auth.signOut(); }); }
  };

  /* ---------- v37 Cloudflare adapter: passwordless email link + D1 via the same-origin worker (/api/account).
     Active only when auth.provider === "cloudflare". The worker also refuses everything unless ACCOUNTS_ENABLED and the
     ACCOUNTS_DB binding are set, so shipping this file changes nothing until both sides are switched on.
     The member record stays cached in this browser (sr_u_<id>) for the existing pages; the server copy wins on sign-in,
     and every SRAcct.update is pushed back (debounced). Plan/Plus come from the server only. ---------- */
  var Cloud = {
    name: "cloudflare", user: null, ready: null, _t: null, _pending: false,
    api: (AC.accountsApi || "/api/account").replace(/\/+$/, ""),
    _req: function (path, method, body) {
      var o = { method: method || "GET", credentials: "same-origin", headers: {} };
      if (body !== undefined) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(body); }
      return fetch(this.api + path, o).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "Something went wrong. Please try again."); e.status = r.status; throw e; } return d; });
      });
    },
    _apply: function (v) {
      if (!v || !v.user) { this.user = null; emit(); return null; }
      var su = v.user, d = v.data || {};
      this.user = { id: su.id, email: su.email, name: su.name || (su.email || "").split("@")[0], provider: "email link" };
      var u = get("sr_u_" + su.id, null) || {
        id: su.id, plan: { tier: "free" }, resumes: [], requests: [], referral: { code: makeCode(su.name) }, invites: [], privacy: { optOut: false }, news: {}
      };
      u.email = su.email; u.name = su.name || u.name; u.provider = "email link"; u.created = su.created; u.ageBand = su.ageBand;
      u.profile = su.profile || u.profile || {};
      u.saved = d.saved || [];
      u.tracker = (d.tracker || []).map(function (t) { var x = Object.assign({}, t); x.s = t.s || t.status; delete x.status; delete x.updated; return x; });
      u.reminders = (d.reminders || []).map(function (r) { var x = Object.assign({}, r); x.n = r.n || r.title; x.d = r.d || r.due; delete x.title; delete x.due; delete x.updated; return x; });
      u.reminderEmails = !!d.reminderEmails; /* v38 */
      var a = d.alerts || {}; u.alerts = { roles: a.roles || [], locations: a.locations || [], freq: a.freq || "weekly", interns: !!a.interns, status: a.status || "off", confirmed: a.confirmedAt || null };
      u.news = a.news || {};
      u.plan = { tier: "free" };
      if (v.referrals) { /* v40: server progress (counts only); under-18 members get eligible:false and no code */
        if (v.referrals.code) u.referral = { code: v.referrals.code, link: v.referrals.link };
        u.serverReferrals = v.referrals; u.serverReferralsAt = now();
      }
      if (v.referral) { del("sr_ref"); if (!v.referral.applied && v.referral.note) u.referralNote = v.referral.note; else delete u.referralNote; }
      set("sr_u_" + su.id, u);
      if (v.plus && v.plus.active && v.plus.token && v.plus.entitlement) SRAcct.setServerEntitlement(v.plus.entitlement, v.plus.token);
      emit();
      return this.user;
    },
    init: function () {
      var self = this, h = location.hash || "", m;
      var first = (m = /[#&]sr_login=([0-9a-f]{64})/.exec(h)) ? this._req("/verify", "POST", { token: m[1] }).then(function (v) { self._clearHash(); self._justSignedIn = v.created ? "signup" : "signin"; return v; }, function (e) { self._clearHash(); self.lastError = e.message; return self._req("/me"); })
        : this._req("/me");
      this.ready = first.then(function (v) { self._apply(v); }).catch(function () { self.user = null; });
      if ((m = /[#&]sr_alerts_confirm=([0-9a-f]{64})/.exec(h))) {
        this._req("/alerts/confirm", "POST", { token: m[1] }).then(function () { self._clearHash(); self.notice = "Email confirmed. Your job alerts are on."; return self._req("/me"); }).then(function (v) { self._apply(v); })
          .catch(function (e) { self._clearHash(); self.notice = e.message; emit(); });
      }
      if (!this._hc) { this._hc = true; window.addEventListener("hashchange", function () { var mm = /[#&]sr_login=([0-9a-f]{64})/.exec(location.hash || ""); if (mm) { self._clearHash(); self.redeemMagic(mm[1]).catch(function (e) { self.lastError = e.message; emit(); }); } }); }
      return this.ready;
    },
    _clearHash: function () { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} },
    current: function () { return this.user; },
    _body: function (o, mode) {
      var b = { email: o.email, mode: mode, name: o.name, ageBand: o.ageBand, terms: o.terms, emailOptIn: !!o.emailOptIn, profile: o.profile || {} };
      var r = get("sr_ref", null); /* v40: ref code from ?ref= (30-day window) rides along; the server decides if it counts */
      if (mode === "signup" && r && r.code && now() - r.ts <= 30 * 864e5) b.ref = r.code;
      return b;
    },
    magicLink: function (o) { return this._req("/magic-link", "POST", this._body(o, o.mode || "signin")).then(function (d) { return { sent: true, devLink: d.devLink || null, message: d.message }; }); },
    signUp: function (o) { o.mode = "signup"; return this.magicLink(o); },
    signIn: function (o) { o.mode = "signin"; return this.magicLink(o); },
    redeemMagic: function (tok) { var self = this; return this._req("/verify", "POST", { token: tok }).then(function (v) { return self._apply(v); }); },
    oauth: function () { return Promise.reject(new Error("Use the email link to sign in.")); },
    exists: function () { return true; },
    signOut: function () { var self = this, id = this.user && this.user.id; return this._req("/sign-out", "POST", {}).catch(function () {}).then(function () { if (id) del("sr_u_" + id); self.user = null; emit(); }); },
    token: function () { return Promise.resolve(null); },
    /* v40: fresh referral progress for the Refer tab / account card (GET /api/account/referrals). */
    refreshReferrals: function () {
      var self = this; if (!this.user) return Promise.resolve(null);
      return this._req("/referrals").then(function (r) {
        var u = get("sr_u_" + self.user.id, null); if (!u || !r || !r.version) return null;
        if (r.code) u.referral = { code: r.code, link: r.link }; u.serverReferrals = r; u.serverReferralsAt = now(); set("sr_u_" + u.id, u); return r;
      }).catch(function () { return null; });
    },
    deleteAccount: function () {
      var self = this, id = this.user && this.user.id;
      return this._req("/delete", "POST", { confirm: "DELETE" }).then(function (r) { if (id) del("sr_u_" + id); del("sr_plus_entitlement"); self.user = null; emit(); return r; });
    },
    /* Push the synced sections after any local change (debounced). Phone numbers are never sent (no SMS). */
    sync: function (u) {
      var self = this; if (!this.user || !u) return;
      clearTimeout(this._t);
      this._t = setTimeout(function () {
        var al = u.alerts || {};
        var body = {
          name: u.name, profile: u.profile || {},
          saved: (u.saved || []).map(function (s) { return { c: s.c, v: s.v || null, t: s.t, ts: s.ts, combo: s.combo || 0, skey: s.skey, total: s.total, fp: s.fp && s.fp.k ? { k: s.fp.k.slice(-30), st: s.fp.st || null, at: s.fp.at || null } : undefined }; }) /* v72: fee checklist picks */,
          tracker: (u.tracker || []).map(function (t) { var x = Object.assign({}, t); x.status = t.s; return x; }),
          reminders: (u.reminders || []).filter(function (r) { return r && r.id && (r.n || r.title); }).map(function (r) {
            var x = Object.assign({}, r); delete x.phone; x.title = r.n || r.title; x.due = r.d || r.due || null;
            x.leadDays = Array.isArray(r.leads) && r.leads.length ? Math.max.apply(null, r.leads) : (r.l || 30); return x;
          }),
          reminderEmails: typeof u.reminderEmails === "boolean" ? u.reminderEmails : undefined, /* v38: optional reminder emails */
          alerts: { roles: al.roles || [], locations: al.locations || [], freq: al.freq, interns: !!al.interns, news: u.news || {}, status: al.status === "off" ? "off" : (al.status ? "pending" : "off") }
        };
        self._req("/data", "PUT", body).then(function (v) {
          var a = v && v.data && v.data.alerts;
          if (a) { var cur = get("sr_u_" + u.id, null); if (cur) { cur.alerts = Object.assign(cur.alerts || {}, { status: a.status, confirmed: a.confirmedAt || null }); set("sr_u_" + u.id, cur); } }
          self.lastSyncError = null;
        }).catch(function (e) { self.lastSyncError = e.message; if (e.status === 401) { self.user = null; emit(); } });
      }, 800);
    }
  };

  var cloud = AC.provider === "cloudflare";
  var live = !cloud && AC.provider === "supabase" && AC.supabaseUrl && AC.supabaseAnonKey;
  var A = cloud ? Cloud : live ? Supa : Demo;
  if (live) Supa.init().catch(function (e) { console.warn("[SkillReceipt] Supabase not reachable, staying signed out:", e.message); });

  window.SRAuth = {
    mode: cloud ? "cloudflare" : live ? "supabase" : "demo",
    isDemo: !live && !cloud,
    passwordless: cloud,                     /* v37: email link only, no passwords stored */
    ready: function () { return A.ready || Promise.resolve(); },
    notice: function () { var n = A.notice || A.lastError || null; A.notice = null; A.lastError = null; return n; },
    oauthProviders: [
      { id: "google", label: "Google" }, { id: "apple", label: "Apple" },
      { id: "azure", label: "Microsoft" }, { id: "linkedin_oidc", label: "LinkedIn" }
    ].filter(function (p) { return !cloud && (AC.oauth || []).indexOf(p.id) >= 0; }),
    current: function () { return A.current(); },
    signUp: function (o) { return A.signUp(o); },
    signIn: function (o) { return A.signIn(o); },
    magicLink: function (o) { return A.magicLink(o); },
    redeemMagic: function (t) { return A.redeemMagic ? A.redeemMagic(t) : Promise.reject(new Error("Not available")); },
    oauth: function (p, o) { return A.oauth(p, o); },
    signOut: function () { return A.signOut(); },
    accessToken: function () { return A.token ? A.token() : Promise.resolve(null); },
    exists: function (e) { return A.exists ? A.exists(e) : true; },
    deleteAccount: function () { return A.deleteAccount(); },
    refreshReferrals: function () { return A.refreshReferrals ? A.refreshReferrals() : Promise.resolve(null); },
    onChange: function (f) { listeners.push(f); },
    validEmail: validEmail
  };

  /* ---------- account data (local copy; Supabase build syncs profiles.data, see AUTH_SETUP.md) ---------- */
  window.SRAcct = {
    user: function () { var c = A.current(); if (!c) return null; return get("sr_u_" + c.id, null); },
    _ensureLocal: function (c) {
      var u = get("sr_u_" + c.id, null); if (u) return u;
      var meta = get("sr_pending_meta", {}); del("sr_pending_meta");
      u = { id: c.id, email: c.email, name: c.name, provider: c.provider, created: now(), ageBand: meta.age_band || null, profile: {}, plan: { tier: "free" }, saved: [], resumes: [], tracker: [], reminders: [], alerts: { roles: [], locations: [], freq: "weekly", interns: false, status: "off" }, news: {}, requests: [], referral: { code: makeCode(c.name) }, invites: [], privacy: { optOut: false } };
      set("sr_u_" + c.id, u); return u;
    },
    update: function (fn) { var u = this.user(); if (!u) return null; fn(u); u.updated = now(); set("sr_u_" + u.id, u); if (A.sync) A.sync(u); emit(); return u; },
    serverEntitlement: function () {
      var se = get("sr_plus_entitlement", null);
      if (!se || !se.token || !se.entitlement) return null;
      var ent = se.entitlement;
      if (ent.status === "expired" || ent.status === "unpaid" || ent.status === "incomplete_expired") return null;
      if (ent.currentPeriodEnd && ent.currentPeriodEnd <= now()) return null;
      return se;
    },
    setServerEntitlement: function (entitlement, token) {
      if (!entitlement || !token) return null;
      var rec = { token: token, entitlement: entitlement, syncedAt: now() };
      set("sr_plus_entitlement", rec);
      emit();
      return rec;
    },
    clearServerEntitlement: function () {
      del("sr_plus_entitlement");
      emit();
    },
    syncPlusStatus: function () {
      var api = ((PAY.stripe || {}).unlockApiUrl || "").replace(/\/+$/, "");
      var se = this.serverEntitlement();
      if (!api || !se || !se.token) return Promise.resolve(se);
      var self = this;
      return fetch(api + "/plus/status", { headers: { Authorization: "Bearer " + se.token } })
        .then(function (r) {
          if (r.ok) return r.json();
          /* Only a rejected token (401) ends the unlock; outages and 5xx keep the cached entitlement until its own end date. */
          return r.status === 401 ? { active: false } : { keep: true };
        })
        .then(function (d) {
          if (d && d.keep) return se;
          if (d && d.active && d.entitlement) {
            set("sr_plus_entitlement", { token: d.token || se.token, entitlement: d.entitlement, syncedAt: now() });
            emit();
            return d.entitlement;
          }
          self.clearServerEntitlement();
          return null;
        })
        .catch(function () { return se; });
    },
    isPlus: function () {
      if (this.serverEntitlement()) return true;
      var u = this.user(); if (!u || !u.plan) return false; var p = u.plan;
      return p.tier === "plus" && (!p.endsAt || p.endsAt > now());
    },
    plan: function () {
      var se = this.serverEntitlement();
      if (se && se.entitlement) {
        var e = se.entitlement;
        return {
          tier: "plus",
          provider: e.plan === "referral" ? "referral" : "stripe", /* v40: free Plus earned through referrals */
          billing: e.plan,
          status: e.status,
          renews: e.currentPeriodEnd || null,
          endsAt: e.status === "canceled" ? (e.currentPeriodEnd || null) : null,
          email: e.email,
          serverVerified: true
        };
      }
      var u = this.user(); return u ? u.plan : { tier: "free" };
    },

    /* Plus (demo): no charge. Logs the consent record the checkout must keep (time, terms version, price label). */
    startPlusDemo: function (consent) {
      var u = this.update(function (u) {
        var start = now(), next = new Date(start); next.setMonth(next.getMonth() + 1);
        u.plan = { tier: "plus", since: start, renews: next.getTime(), status: "active", demo: true, provider: "demo", subscriptionId: "DEMO-" + rid(4).toUpperCase() };
        u.consents = u.consents || [];
        u.consents.push({ type: consent.billing === "annual" ? "plus_one_time_pass" : "plus_auto_renewal", ts: new Date(start).toISOString(), termsVersion: consent.termsVersion, price: consent.price, method: consent.method || "card", ip: "recorded server-side in production", ua: navigator.userAgent.slice(0, 120) });
      });
      if (u) this._refStatus(u.id, "subscribed");
      return u;
    },
    /* Consent record for a live PayPal checkout (logged when the buyer clicks the PayPal button; the server logs it again with IP). */
    logConsent: function (consent, extra) {
      return this.update(function (u) { u.consents = (u.consents || []).concat([Object.assign({ type: "plus_auto_renewal", ts: new Date().toISOString(), termsVersion: consent.termsVersion, price: consent.price, processor: "paypal", ip: "recorded server-side", ua: navigator.userAgent.slice(0, 120) }, extra || {})]); });
    },
    /* Live PayPal: buyer approved the subscription. Status stays "pending" until the webhook (BILLING.SUBSCRIPTION.ACTIVATED) or the
       activate endpoint confirms it; the server is the source of truth for plan status. */
    paypalApproved: function (subscriptionId) {
      return this.update(function (u) { u.plan = { tier: u.plan && u.plan.tier === "plus" ? "plus" : "free", pending: true, provider: "paypal", subscriptionId: subscriptionId, approvedAt: now() }; });
    },
    setPlanFromServer: function (p) {
      return this.update(function (u) {
        if (!p || p.plan !== "plus") { u.plan = { tier: "free", endedAt: p && p.plan_ends_at ? Date.parse(p.plan_ends_at) : now(), provider: "paypal" }; return; }
        u.plan = { tier: "plus", provider: "paypal", subscriptionId: p.paypal_subscription_id, status: p.plan_status === "cancelled" ? "canceled" : p.plan_status || "active", since: p.plan_since ? Date.parse(p.plan_since) : now(), renews: p.plan_renews_at ? Date.parse(p.plan_renews_at) : null, endsAt: p.plan_ends_at ? Date.parse(p.plan_ends_at) : null };
      });
    },
    /* Two-click online cancel: Account → Plan → Cancel Plus → Confirm. Keeps Plus until the paid period ends. */
    cancelPlus: function () {
      return this.update(function (u) { if (!u.plan || u.plan.tier !== "plus") return; u.plan.status = "canceled"; u.plan.canceledAt = now(); u.plan.endsAt = u.plan.renews || now(); u.cancellations = (u.cancellations || []).concat([{ ts: new Date().toISOString(), confirmation: "SR-C-" + rid(4).toUpperCase() }]); });
    },
    resumePlus: function () { return this.update(function (u) { if (u.plan && u.plan.tier === "plus") { u.plan.status = "active"; delete u.plan.endsAt; delete u.plan.canceledAt; } }); },
    endPlusNow: function () { return this.update(function (u) { u.plan = { tier: "free", endedAt: now() }; }); },

    /* ---------- referrals ---------- */
    refLink: function () {
      var u = this.user(); if (!u) return "";
      var base = (CFG.publicUrl || (location.origin === "null" || location.protocol === "file:" ? location.href.split("#")[0].split("?")[0] : location.origin + location.pathname.replace(/[^\/]*$/, "")));
      if (!CFG.publicUrl && !/\.html$/.test(base) && location.protocol !== "file:") base += "index.html";
      if (cloud && u.referral && u.referral.link) return u.referral.link; /* v40: server-issued code */
      return base + "?ref=" + encodeURIComponent(u.referral.code) + (window.SR_SINGLE ? "#start" : "");
    },
    pendingRef: function () { var r = get("sr_ref", null); if (r && now() - r.ts > 30 * 864e5) { del("sr_ref"); return null; } return r; },
    referrerOf: function (code) { var uid = get("sr_codes", {})[code]; return uid ? get("sr_u_" + uid, null) : null; },
    _applyReferral: function (u) {
      var r = this.pendingRef(); if (!r) return;
      var uid = get("sr_codes", {})[r.code];
      var ledger = get("sr_refs", []);
      var reason = !uid ? "unknown code" : uid === u.id ? "self-referral" : ledger.some(function (x) { return x.refereeEmail === u.email; }) ? "email already referred" : null;
      del("sr_ref");
      if (reason) { u.referralNote = "Referral code " + r.code + " not applied (" + reason + ")."; set("sr_u_" + u.id, u); return; }
      u.referredBy = { code: r.code, uid: uid, ts: now() }; set("sr_u_" + u.id, u);
      ledger.push({ id: rid(6), code: r.code, referrer: uid, referee: u.id, refereeEmail: u.email, name: (u.name || "").split(" ")[0], status: "joined", joined: now() });
      set("sr_refs", ledger);
    },
    _consumeInvite: function (u) {
      /* If someone invited this email and the person signed up without the link, credit nothing automatically
         (the link is the record); just mark the invite as answered so the inviter sees it. */
      var ledger = get("sr_refs", []), hit = false;
      Object.keys(localStorage).filter(function (k) { return k.indexOf("sr_u_") === 0; }).forEach(function (k) {
        var x = get(k, null); if (!x || !x.invites || x.id === u.id) return;
        x.invites.forEach(function (i) { if (i.email === u.email && i.status === "invited") { i.status = ledger.some(function (r) { return r.referee === u.id && r.referrer === x.id; }) ? "joined" : "joined without link"; hit = true; } });
        if (hit) set(k, x);
      });
    },
    _refStatus: function (uid, status) {
      var ledger = get("sr_refs", []), ch = false;
      ledger.forEach(function (r) { if (r.referee === uid && r.status !== status) { r.status = status; r[status] = now(); ch = true; } });
      if (ch) set("sr_refs", ledger);
    },
    myReferrals: function () {
      var u = this.user(); if (!u) return [];
      var rows = get("sr_refs", []).filter(function (r) { return r.referrer === u.id; }).map(function (r) { return { who: r.name ? r.name + " (" + mask(r.refereeEmail) + ")" : mask(r.refereeEmail), status: r.status, ts: r.subscribed || r.joined }; });
      (u.invites || []).forEach(function (i) { if (i.status === "invited") rows.push({ who: mask(i.email), status: "invited", ts: i.ts }); });
      return rows.sort(function (a, b) { return b.ts - a.ts; });
    },
    invite: function (email) { var em = normEmail(email); if (!validEmail(em)) return false; return this.update(function (u) { u.invites = (u.invites || []).filter(function (i) { return i.email !== em; }); u.invites.push({ email: em, ts: now(), status: "invited" }); }); },
    exportData: function () { var u = this.user(); return u ? JSON.stringify({ exported: new Date().toISOString(), account: u, referrals: this.myReferrals(), consent: get("sr_consent", null) }, null, 2) : ""; },
    get: get, set: set, del: del, rid: rid
  };
  function mask(e) { e = String(e || ""); var p = e.split("@"); return p.length < 2 ? e : p[0].slice(0, 2) + "•••@" + p[1]; }
  captureRef();
  if (cloud) Cloud.init();
  if (window.SRAcct && SRAcct.syncPlusStatus) SRAcct.syncPlusStatus();
})();
