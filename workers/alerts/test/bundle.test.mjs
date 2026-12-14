import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { makeD1 } from "../../unlock/test/d1-shim.mjs";
const B = new URL("../deploy/skillreceipt-alerts-sender.js", import.meta.url);
test("single-file bundle: no imports, scheduled() runs a dry run, fetch() is 404", { skip: !fs.existsSync(B) }, async () => {
  const src = fs.readFileSync(B, "utf8");
  assert.doesNotMatch(src, /^\s*import\b/m);
  assert.match(src, /titleMatchesRole/);
  assert.match(src, /parseTestOnlyEmail/);
  const mod = await import(B.href + "?t=" + Date.now());
  const db = makeD1(new URL("../../unlock/migrations/0001_accounts_v37.sql", import.meta.url).pathname, new URL("../../unlock/migrations/0002_alerts_sender_v38.sql", import.meta.url).pathname,
    new URL("../../unlock/migrations/0005_referrals_v40.sql", import.meta.url).pathname);
  const logs = []; const orig = console.log; console.log = (s) => logs.push(String(s));
  try { await mod.default.scheduled({ scheduledTime: Date.parse("2026-12-01T14:17:00Z") }, { ACCOUNTS_DB: db, ENTITLEMENT_SIGNING_SECRET: "s" }, {}); }
  finally { console.log = orig; }
  assert.ok(logs.some((l) => l === "sr-sender start"));
  const line = logs.find((l) => l.includes("sr-sender run"));
  assert.ok(line, "expected sr-sender run line, got: " + JSON.stringify(logs));
  const s = JSON.parse(line.slice(line.indexOf("{")));
  assert.equal(s.dryRun, true); assert.equal(s.version, "v45"); assert.deepEqual(s.errors, []);
  assert.equal((await mod.default.fetch(new Request("https://x/"))).status, 404);
});
