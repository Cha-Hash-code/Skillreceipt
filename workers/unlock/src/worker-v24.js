/* SkillReceipt v24/v25 Pages _worker.js entry: the unchanged v20+ unlock worker plus the live admin API.
   v25 adds (inside admin.js): POST /api/admin/config (start date) and POST /api/admin/internal (exclude-this-browser cookie).
   New routes (all under /api, so _routes.json is unchanged):
   - GET  /api/admin/summary|stripe|entitlements|events|traffic|search|clicks|health|me  (Cloudflare Access JWT required)
   - POST /api/click   affiliate click beacon, counts only
   The existing POST /api/stripe/webhook is passed through untouched; after it answers, a short masked
   entry is appended to the admin event log in KV. */
import base from "./worker.js";
import { handleAdminRequest, handleClick, recordWebhookOutcome } from "./admin.js";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/admin" || path.startsWith("/api/admin/")) return handleAdminRequest(request, env);
    if (path === "/api/click") return handleClick(request, env);
    if (request.method === "POST" && path === "/api/stripe/webhook" && env.ENTITLEMENTS_KV) {
      const copy = request.clone();
      const res = await base.fetch(request, env, ctx);
      const task = (async () => {
        try {
          if (res.status === 200) {
            const out = await res.clone().json().catch(() => ({}));
            const event = JSON.parse(await copy.text());
            await recordWebhookOutcome(env, { ok: true, duplicate: !!out.duplicate, event });
          } else {
            try { await copy.body?.cancel(); } catch { /* ignore */ }
            await recordWebhookOutcome(env, { ok: false, status: res.status });
          }
        } catch (e) { console.error("admin_log_error", e && e.message); }
      })();
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
      return res;
    }
    return base.fetch(request, env, ctx);
  }
};
