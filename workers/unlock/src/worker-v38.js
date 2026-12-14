/* SkillReceipt v38 Pages _worker.js entry.
   v38 (MAR-55): visitor + affiliate-click counters write to D1 (visitors-v38.js) instead of Workers KV; the admin API
   reads them through withD1Counters(); accounts-v38 (reminder-email opt-in, email log for the alerts sender).
   v37 notes: v36 (unlock + admin + redirects + visitors/pixels + jobs) plus GET /api/jobs USAJOBS-only (jobs-v37.js) and
   member accounts under /api/account/* and /api/email/* (off unless ACCOUNTS_ENABLED="true" and the ACCOUNTS_DB binding exist).
   _routes.json unchanged. */
import v36 from "./worker-v36.js";
import { handleAccounts } from "./accounts-v38.js";
import { handleJobs } from "./jobs-v37.js";
import { handleVisitD1, handleClickD1, withD1Counters } from "./visitors-v38.js";

const off = (env) => String(env.VISITS_COUNTER_OFF || env.VISITS_KV_OFF || "").toLowerCase() === "true";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/visit" || path === "/api/click") {
      /* Emergency switch: VISITS_COUNTER_OFF="true" stops counting entirely. The v34 KV writes are gone in v38 either way. */
      if (off(env)) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      return path === "/api/visit" ? handleVisitD1(request, env, ctx) : handleClickD1(request, env, ctx);
    }
    if (path === "/api/jobs") return handleJobs(request, env, ctx); /* v37: USAJOBS only */
    if (path.startsWith("/api/account/") || path.startsWith("/api/email/")) return handleAccounts(request, env, ctx);
    if (path === "/api/admin" || path.startsWith("/api/admin/")) return v36.fetch(request, withD1Counters(env), ctx);
    return v36.fetch(request, env, ctx);
  }
};
