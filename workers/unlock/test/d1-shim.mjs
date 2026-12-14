// Minimal Cloudflare D1 stand-in on node:sqlite for tests (prepare/bind/first/all/run/batch).
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
export function makeD1(...schemaFiles) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const f of schemaFiles) db.exec(fs.readFileSync(f, "utf8"));
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a.map((v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v))),
    async first() { return db.prepare(sql).get(...args) ?? null; },
    async all() { return { results: db.prepare(sql).all(...args), success: true }; },
    async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: r.changes } }; },
    _exec() { const st = db.prepare(sql); return /^\s*(select|with)/i.test(sql) || /\breturning\b/i.test(sql) ? { results: st.all(...args) } : (st.run(...args), { results: [] }); }
  });
  return {
    raw: db,
    prepare: (sql) => wrap(sql),
    async batch(stmts) { db.exec("BEGIN"); try { const out = stmts.map((s) => s._exec()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } }
  };
}
