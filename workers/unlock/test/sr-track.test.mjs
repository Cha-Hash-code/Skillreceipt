// sr-track.js (public click beacon) must skip the admin's browser (sr_internal=1) and automated browsers.
// The Cloudflare Web Analytics beacon loads only with a token AND Analytics consent.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
const code = fs.readFileSync(process.env.SR_TRACK || "/workspace/skillreceipt-referrals/site/js/sr-track.js", "utf8");
const TOKEN = "0123456789abcdef0123456789abcdef";

function run(opts = {}) {
  const cookie = opts.cookie ?? "";
  const webdriver = opts.webdriver ?? false;
  const href = opts.href ?? "https://www.teamtreehouse.com/?via=charly";
  const token = opts.token ?? "";
  let analytics = !!opts.analytics;
  let listener = null, consentListener = null, beacons = [], scripts = [];
  const SR9 = { consent: () => (analytics ? { analytics: true, decided: true } : { analytics: false, decided: true }) };
  const windowObj = { SR9 };
  const ctx = {
    SR9,
    document: {
      cookie,
      referrer: "",
      addEventListener: (t, f) => { if (t === "click") listener = f; if (t === "sr-consent-change") consentListener = f; },
      createElement() {
        const el = { defer: false, src: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
        scripts.push(el);
        return el;
      },
      head: { appendChild() {} }
    },
    navigator: { webdriver, sendBeacon: (u) => { beacons.push(u); return true; } },
    location: { href: "https://skillreceipt.com/", host: "skillreceipt.com", hostname: "skillreceipt.com", pathname: "/", search: "" },
    window: windowObj,
    sessionStorage: { getItem: () => "1", setItem() {} },
    URL, URLSearchParams, Blob: class { constructor(parts) { this.s = String(parts && parts[0] || ""); } },
    JSON,
    fetch() { return { then() { return { catch() {} }; } }; }
  };
  let src = code;
  if (token) {
    if (!src.includes('var CF_BEACON_TOKEN = "";')) throw new Error("token line missing");
    src = src.replace('var CF_BEACON_TOKEN = "";', `var CF_BEACON_TOKEN = "${token}";`, 1);
  }
  vm.runInNewContext(src, ctx);
  if (listener) listener({ target: { closest: () => ({ href }) } });
  return {
    visits: beacons.filter((u) => u === "/api/visit").length,
    clicks: beacons.filter((u) => u === "/api/click").length,
    scripts,
    fireConsent(on) {
      analytics = on;
      if (consentListener) consentListener();
    }
  };
}

test("sr-track: counts normal visitors, skips sr_internal=1 and webdriver, ignores non-partners", () => {
  assert.equal(run({ cookie: "a=1" }).visits, 1);
  assert.equal(run({ cookie: "a=1" }).clicks, 1);
  assert.equal(run({ cookie: "sr_internal=0" }).visits, 1);
  assert.equal(run({ cookie: "a=1; sr_internal=1" }).visits, 0);
  assert.equal(run({ cookie: "a=1; sr_internal=1" }).clicks, 0);
  assert.equal(run({ webdriver: true }).visits, 0);
  assert.equal(run({ href: "https://evil.example.com/" }).visits, 1);
  assert.equal(run({ href: "https://evil.example.com/" }).clicks, 0, "non-partner clicks are ignored");
  assert.equal(run({}).scripts.length, 0, "no self-loaded analytics beacon while CF_BEACON_TOKEN is empty");
});

test("sr-track: Cloudflare beacon waits for a token and Analytics consent", () => {
  assert.equal(run({ token: TOKEN, analytics: false }).scripts.length, 0, "token alone is not enough");
  assert.equal(run({ analytics: true }).scripts.length, 0, "consent alone is not enough");
  const on = run({ token: TOKEN, analytics: true });
  assert.equal(on.scripts.length, 1);
  assert.equal(on.scripts[0].src, "https://static.cloudflareinsights.com/beacon.min.js");
  assert.match(on.scripts[0].attrs["data-cf-beacon"], new RegExp(TOKEN));
  const later = run({ token: TOKEN, analytics: false });
  assert.equal(later.scripts.length, 0);
  later.fireConsent(true);
  assert.equal(later.scripts.length, 1, "beacon loads after the visitor turns Analytics on");
  later.fireConsent(true);
  assert.equal(later.scripts.length, 1, "beacon is not injected twice");
  assert.equal(run({ cookie: "sr_internal=1", token: TOKEN, analytics: true }).scripts.length, 0, "admin browser never loads the beacon");
});
