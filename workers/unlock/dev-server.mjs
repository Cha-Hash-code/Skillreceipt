/* Zero-dependency local HTTP runner for testing unlock-worker without wrangler installed.
   Usage: node dev-server.mjs  (listens on http://127.0.0.1:8787) */
import http from "node:http";
import worker from "./src/worker.js";

const kvMap = new Map();
const memKv = {
  async get(k) {
    const e = kvMap.get(k);
    if (!e) return null;
    if (e.exp && Date.now() > e.exp) { kvMap.delete(k); return null; }
    return e.v;
  },
  async put(k, v, opts = {}) {
    kvMap.set(k, { v: String(v), exp: opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : null });
  },
  async delete(k) { kvMap.delete(k); }
};

const env = {
  ENTITLEMENTS_KV: memKv,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "whsec_local_dev_test_only",
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  ENTITLEMENT_SIGNING_SECRET: process.env.ENTITLEMENT_SIGNING_SECRET || "local_dev_signing_secret_change_in_prod",
  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN || "*",
  SITE_URL: process.env.SITE_URL || "http://127.0.0.1:4173",
  ALLOW_DEV_MAGIC_LINK: process.env.ALLOW_DEV_MAGIC_LINK || "true"
};

const port = Number(process.env.PORT || 8787);
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v != null) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  }
  const url = `http://${req.headers.host || `127.0.0.1:${port}`}${req.url}`;
  const webReq = new Request(url, {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body
  });
  const webRes = await worker.fetch(webReq, env);
  res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
  const ab = await webRes.arrayBuffer();
  res.end(Buffer.from(ab));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Preview unlock worker listening on http://127.0.0.1:${port}`);
});
