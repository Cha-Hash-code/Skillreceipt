import test from "node:test";
import assert from "node:assert/strict";
import { handleJobs } from "../src/jobs-v37.js";

function kv() { const m = new Map(); return { m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); } }; }
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36" };
function withFetch(fn, impl) { const real = globalThis.fetch; const calls = []; globalThis.fetch = async (u, i) => { calls.push(String(u)); return impl(String(u), i); }; return fn(calls).finally(() => { globalThis.fetch = real; }); }
const usaBody = (n) => JSON.stringify({ SearchResult: { SearchResultCountAll: n, SearchResultItems: Array.from({ length: n }, (_, i) => ({ MatchedObjectDescriptor: { PositionTitle: "Electrician " + i, OrganizationName: "VA", PositionLocationDisplay: "Denver, CO", PositionURI: "https://www.usajobs.gov/job/" + i, PositionRemuneration: [{ MinimumRange: "50000", MaximumRange: "60000", RateIntervalCode: "PA" }] } })) } });
const env = (extra = {}) => ({ ENTITLEMENTS_KV: kv(), USAJOBS_API_KEY: "k", USAJOBS_EMAIL: "e@example.com", ADZUNA_APP_ID: "still-set", ADZUNA_APP_KEY: "still-set", ...extra });

test("adzuna source is disabled and makes no outbound call, even with old ADZUNA_* vars set", async () => {
  await withFetch(async (calls) => {
    const r = await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=adzuna&q=nurse", { headers: UA }), env(), null);
    const j = await r.json();
    assert.equal(j.ok, false); assert.equal(j.reason, "disabled");
    assert.equal(calls.length, 0);
  }, () => { throw new Error("no fetch expected"); });
});

test("usajobs returns up to 6 results and caches; zero results is ok:true with empty list", async () => {
  await withFetch(async (calls) => {
    const e = env();
    const j = await (await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=usajobs&q=electrician", { headers: UA }), e, null)).json();
    assert.equal(j.ok, true); assert.equal(j.results.length, 6);
    assert.ok(calls.every((u) => u.startsWith("https://data.usajobs.gov/")));
    await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=usajobs&q=electrician", { headers: UA }), e, null);
    assert.equal(calls.length, 1, "second call served from KV");
  }, async () => new Response(usaBody(9)));
  await withFetch(async () => {
    const j = await (await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=usajobs&q=real+estate+agent", { headers: UA }), env(), null)).json();
    assert.equal(j.ok, true); assert.deepEqual(j.results, []);
  }, async () => new Response(usaBody(0)));
});

test("unknown source rejected; missing key -> not_configured", async () => {
  assert.equal((await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=indeed&q=nurse"), env(), null)).status, 400);
  const j = await (await handleJobs(new Request("https://skillreceipt.com/api/jobs?source=usajobs&q=nurse", { headers: UA }), env({ USAJOBS_API_KEY: "" }), null)).json();
  assert.equal(j.reason, "not_configured");
});
