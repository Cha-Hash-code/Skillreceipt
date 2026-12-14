// v39 P0 checks. Bundle: python3 make_zip_v39.py --variant preview --accounts on --reminder-emails on --worker-out /tmp/v39_worker.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import vm from "node:vm";
import { makeD1 } from "./d1-shim.mjs";
import { sourcesReport, cleanTag, cleanHost, sourceFields } from "../src/sources-v39.js";
import { ROADMAP_SLUGS } from "../src/roadmap-redirects.js";
const file = process.env.V39_BUNDLE || "/tmp/v39_worker.mjs";
const SITE = process.env.V39_SITE || "/workspace/skillreceipt-site-v39-p0";
const M = (f) => new URL("../migrations/" + f, import.meta.url).pathname;
const JOBHTML = fs.readFileSync(SITE + "/job.html", "utf8");
const JOBS = JSON.parse(fs.readFileSync(SITE + "/data/jobs.json", "utf8")).jobs;
const skip = !fs.existsSync(file);
async function setup(migrations = ["0001_accounts_v37.sql", "0002_alerts_sender_v38.sql", "0003_visitors_v38.sql", "0004_visit_sources_v39.sql"]) {
  const worker = (await import(pathToFileURL(file).href + "?t=" + Math.random())).default;
  const store = new Map();
  const kv = { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, String(v)); }, async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  const db = makeD1(...migrations.map(M));
  const env = { ENTITLEMENTS_KV: kv, ACCOUNTS_DB: db, ACCOUNTS_ENABLED: "true", ACCESS_TEAM_DOMAIN: "x.cloudflareaccess.com", ACCESS_AUD: "aud",
    ASSETS: { async fetch(r) { const u = new URL(r.url);
      if (u.pathname === "/job.html") return new Response(null, { status: 308, headers: { Location: "/job" + u.search } });
      if (u.pathname === "/job") return new Response(JOBHTML, { headers: { "Content-Type": "text/html; charset=utf-8", ETag: '"abc"' } });
      return new Response("static:" + u.pathname); } } };
  const req = (p, init, host = "https://skillreceipt.com") => worker.fetch(new Request(host + p, init), env, null);
  return { worker, env, db, req };
}
test("P0-3: every static-roadmap SOC 301s from /job and /job.html (with or without v=) to https://skillreceipt.com/roadmaps/<slug>", { skip }, async () => {
  const { req } = await setup();
  const codes = new Set(JOBS.map((j) => j.c));
  const files = new Set(fs.readdirSync(SITE + "/roadmaps").map((f) => f.replace(/\.html$/, "")));
  let n = 0;
  for (const [c, slug] of Object.entries(ROADMAP_SLUGS)) {
    assert.ok(codes.has(c), `${c} is in jobs.json`); assert.ok(files.has(slug), `roadmaps/${slug}.html exists`);
    for (const p of [`/job?c=${c}`, `/job.html?c=${c}`, `/job?c=${c}&v=anything`, `/job.html?c=${c}&v=`]) {
      const r = await req(p, { redirect: "manual" });
      assert.equal(r.status, 301, p); assert.equal(r.headers.get("Location"), `https://skillreceipt.com/roadmaps/${slug}`, p); n++;
    }
  }
  assert.equal(n, Object.keys(ROADMAP_SLUGS).length * 4);
  assert.equal((await req("/job?c=49-9041.00")).headers.get("Location"), "https://skillreceipt.com/roadmaps/industrial-machinery-mechanics", "49-9041.00 kept");
  assert.equal((await req("/job?c=13-1081.00&utm_source=x")).headers.get("Location"), "https://skillreceipt.com/roadmaps/logisticians?utm_source=x", "other params kept");
  assert.equal((await req("/job?c=13-1081.00", {}, "https://www.skillreceipt.com")).headers.get("Location"), "https://skillreceipt.com/roadmaps/logisticians", "www -> apex target");
  assert.equal((await req("/job?c=13-1081.00", {}, "https://abc.skillreceipt.pages.dev")).headers.get("Location"), "https://abc.skillreceipt.pages.dev/roadmaps/logisticians", "preview stays on preview");
  for (const p of ["/job?c=13-1081.00&t=Freight%20Planner", "/job?c=13-1081.00&code=x", "/job?c=13-1081.00&c=15-1252.00"]) assert.notEqual((await req(p)).status, 301, p);
  assert.equal((await req("/job?c=13-1081.00", { method: "POST", body: "x" })).status, 200, "POST passes through");
});
test("P0-3: SOCs with no static page get a server-rendered unique title, description and self-canonical", { skip }, async () => {
  const { req } = await setup();
  const titles = new Set(), canons = new Set(); let n = 0;
  for (const j of JOBS) {
    if (ROADMAP_SLUGS[j.c]) continue;
    const r = await req(`/job?c=${encodeURIComponent(j.c)}`);
    assert.equal(r.status, 200); assert.equal(r.headers.get("X-SR-Job-SEO"), "v39", j.c); assert.equal(r.headers.get("ETag"), null);
    const h = await r.text();
    const t = /<title>([^<]+)<\/title>/.exec(h)[1], can = /<link rel="canonical" href="([^"]+)">/.exec(h)[1], d = /<meta name="description" content="([^"]+)">/.exec(h)[1];
    assert.equal(can, `https://skillreceipt.com/job?c=${j.c}`); assert.ok(t.endsWith("— SkillReceipt"), t); assert.ok(d.length <= 160 && d.includes(" roadmap: ") && !/\$[0-9,]*[0-9]{1,2}$|\$[0-9]+,[0-9]{0,2}[^0-9,]/.test(d), d);
    assert.doesNotMatch(h, /Job roadmap — SkillReceipt/); assert.equal((h.match(/rel="canonical"/g) || []).length, 1);
    titles.add(t); canons.add(can); n++;
  }
  assert.equal(n, JOBS.length - Object.keys(ROADMAP_SLUGS).length);
  assert.equal(canons.size, n); assert.ok(titles.size >= n - 5, `titles nearly all unique (${titles.size}/${n})`);
  const r = await (await req("/job?c=17-3026.01")).text();
  assert.match(r, /<title>Industrial Engineering Technologists and Technicians[^<]*— SkillReceipt<\/title>|<title>[^<]+— SkillReceipt<\/title>/);
  const v = await (await req("/job?c=43-5021.00&v=medical-courier")).text();
  assert.match(v, /<title>Medical Courier Career Roadmap: Steps, Pay &amp; Skills — SkillReceipt<\/title>/);
  assert.match(v, /<link rel="canonical" href="https:\/\/skillreceipt.com\/job\?c=43-5021.00&amp;v=medical-courier">/);
  const bad = await (await req("/job?c=43-5021.00&v=not-a-variant")).text();
  assert.match(bad, /<title>Job roadmap — SkillReceipt<\/title>/, "unknown variant left to the browser script");
  assert.match(await (await req("/job?c=99-9999.99")).text(), /<title>Job roadmap — SkillReceipt<\/title>/, "unknown SOC untouched");
  assert.equal((await req("/job.html?c=17-3026.01", { redirect: "manual" })).status, 308, "/job.html non-static still 308s to /job");
  assert.match(await (await req("/job?c=17-3026.01&t=x")).text(), /<title>Job roadmap — SkillReceipt<\/title>/, "t= pages left to JS");
});
test("P0-4: /api/visit stores referrer host + UTM on the first view of a session only; page views still counted", { skip }, async () => {
  const { req, db } = await setup();
  const ua = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36", "CF-Connecting-IP": "192.0.2.10" };
  const post = (body, h = {}) => req("/api/visit", { method: "POST", headers: { ...ua, ...h }, body: JSON.stringify(body) });
  assert.equal((await post({ p: "/roadmaps/electricians", c: "", f: 1, r: "quora.com", us: "quora", um: "answer", uc: "g01-qu" })).status, 204);
  assert.equal((await post({ p: "/pricing", c: "" })).status, 204, "later view: no source");
  assert.equal((await post({ p: "/", f: 1, r: "https://WWW.T.CO/abc?x=1", us: "X Social!!", uc: "a".repeat(200) })).status, 204);
  assert.equal((await post({ p: "/", f: 1, r: "skillreceipt.com" })).status, 204, "self referrer -> direct");
  assert.equal((await post({ p: "/admin", f: 1, us: "x" })).status, 204);
  assert.equal((await post({ p: "/", f: 1, us: "bot" }, { "User-Agent": "Googlebot/2.1" })).status, 204);
  assert.equal((await post({ p: "/", f: 1, us: "self" }, { Cookie: "sr_internal=1" })).status, 204);
  assert.equal((await post({ p: "/", f: 1, us: "xsite" }, { "Sec-Fetch-Site": "cross-site" })).status, 204);
  const rows = db.raw.prepare("SELECT src, med, camp, ref, n FROM uv_day_sources ORDER BY src, ref").all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { src: "", med: "", camp: "", ref: "", n: 1 },
    { src: "*", med: "", camp: "", ref: "", n: 3 },
    { src: "quora", med: "answer", camp: "g01-qu", ref: "quora.com", n: 1 },
    { src: "x-social", med: "", camp: "a".repeat(64), ref: "t.co", n: 1 }]);
  assert.equal(db.raw.prepare("SELECT SUM(n) AS n FROM uv_day_ids").get().n, 4, "4 counted page views (admin path, bot, internal, cross-site skipped)");
  const rep = await sourcesReport(db, 7);
  assert.equal(rep.total, 3); assert.deepEqual(rep.bySource.map((r) => r.key).sort(), ["(none)", "quora", "x-social"]);
  assert.ok(rep.byReferrer.some((r) => r.key === "quora.com" && r.visits === 1)); assert.ok(rep.byCampaign.some((r) => r.key === "quora / g01-qu"));
  assert.equal((await req("/api/admin/sources")).status, 401, "admin sources is Access-locked");
});
test("P0-4: before migration 0004 is applied, visits still count and the admin says what to do", { skip }, async () => {
  const { req, db } = await setup(["0001_accounts_v37.sql", "0002_alerts_sender_v38.sql", "0003_visitors_v38.sql"]);
  const r = await req("/api/visit", { method: "POST", headers: { "User-Agent": "Mozilla/5.0 Chrome/131", "CF-Connecting-IP": "192.0.2.11" }, body: JSON.stringify({ p: "/", f: 1, us: "quora" }) });
  assert.equal(r.status, 204); assert.equal(db.raw.prepare("SELECT SUM(n) AS n FROM uv_day_ids").get().n, 1);
  const rep = await sourcesReport(db, 7); assert.equal(rep.tableMissing, true); assert.match(rep.note, /0004_visit_sources_v39/);
});
test("P0-4: sanitizers", () => {
  assert.equal(cleanTag("G01-QU"), "g01-qu"); assert.equal(cleanTag(" Spring Sale/2026 "), "spring-sale-2026"); assert.equal(cleanTag("<script>"), "script"); assert.equal(cleanTag("x".repeat(99)).length, 64);
  assert.equal(cleanHost("https://l.facebook.com/l.php?u=x"), "l.facebook.com"); assert.equal(cleanHost("www.quora.com"), "quora.com"); assert.equal(cleanHost("<bad>"), "bad"); assert.equal(cleanHost(""), "");
  assert.equal(sourceFields({ p: "/" }), null, "not first view"); assert.deepEqual(sourceFields({ f: 1, r: "www.skillreceipt.com" }, "skillreceipt.com"), { src: "", med: "", camp: "", ref: "" });
});
test("P0-4: sr-track.js sends f/r/us/um/uc only on the first view of a session; CF beacon stays off", () => {
  const code = fs.readFileSync(SITE + "/js/sr-track.js", "utf8");
  const ss = new Map();
  function run(search, referrer) {
    const sent = [];
    class B { constructor(parts) { this.s = parts.join(""); } }
    const ctx = { document: { cookie: "", referrer, addEventListener() {}, createElement() { throw new Error("no script"); }, head: { appendChild() {} } },
      navigator: { webdriver: false, sendBeacon: (u, b) => { sent.push([u, JSON.parse(b.s)]); return true; } },
      location: { href: "https://skillreceipt.com/x" + search, host: "skillreceipt.com", hostname: "skillreceipt.com", pathname: "/roadmaps/electricians", search },
      window: {}, sessionStorage: { getItem: (k) => (ss.has(k) ? ss.get(k) : null), setItem: (k, v) => ss.set(k, v) }, URL, URLSearchParams, Blob: B, JSON, fetch() { return { then() { return { catch() {} }; } }; } };
    vm.runInNewContext(code, ctx);
    return sent.filter((s) => s[0] === "/api/visit").map((s) => s[1]);
  }
  const a = run("?utm_source=Quora&utm_medium=answer&utm_campaign=G01-QU&x=1", "https://www.quora.com/What-is?share=1");
  assert.deepEqual(a, [{ p: "/roadmaps/electricians", c: "", f: 1, r: "quora.com", us: "quora", um: "answer", uc: "g01-qu" }]);
  const b = run("?utm_source=again", "https://t.co/x");
  assert.deepEqual(b, [{ p: "/roadmaps/electricians", c: "" }], "second view in the session: no source fields");
  ss.clear();
  assert.deepEqual(run("", "https://skillreceipt.com/"), [{ p: "/roadmaps/electricians", c: "", f: 1 }], "same-site referrer is empty");
  assert.ok(JSON.stringify(a[0]).length < 512 - 120, "payload well under the 512-byte beacon limit");
  assert.match(code, /var CF_BEACON_TOKEN = "";/);
});
