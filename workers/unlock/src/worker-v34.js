/* SkillReceipt v34 Pages _worker.js entry: v27 (unlock + admin + roadmap redirects)
   plus first-party unique visitors, retargeting aggregates, and pixel config.
   New routes (all under /api, so _routes.json is unchanged):
   - POST /api/visit     pageview beacon (hashes only; optional sr_aid cookie if consented)
   - GET  /api/pixels    public pixel config (IDs only when enabled; otherwise null)
   - GET  /api/admin/visitors|retargeting
   - POST /api/admin/pixels
   Existing /api/click also attributes returning-visitor clicks. */
import v27 from "./worker-v27.js";
import { handleAdminRequest, handleClick, verifyAccess, resolveRange } from "./admin.js";
import { handleVisit, handlePixelPublic, enhanceAdmin, recordClickForVisitor } from "./visitors-v34.js";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/visit") return handleVisit(request, env);
    if (path === "/api/pixels") return handlePixelPublic(request, env);
    if (path === "/api/admin" || path.startsWith("/api/admin/")) {
      return enhanceAdmin(request, env, { handleAdminRequest, verifyAccess, resolveRange });
    }
    if (path === "/api/click") {
      const copy = request.clone();
      const res = await handleClick(request, env);
      const task = recordClickForVisitor(copy, env);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(task); else await task;
      return res;
    }
    return v27.fetch(request, env, ctx);
  }
};
