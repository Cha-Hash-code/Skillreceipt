/* SkillReceipt v37 Pages _worker.js entry: v36 (unlock + admin + redirects + visitors/pixels + jobs)
   plus GET /api/jobs now USAJOBS-only (jobs-v37.js) and member accounts under /api/account/* and /api/email/* (accounts-v37.js). Accounts stay OFF
   unless ACCOUNTS_ENABLED="true" and the ACCOUNTS_DB (D1) binding exist; otherwise they answer 503
   and /api/account/config reports enabled:false. _routes.json unchanged. */
import v36 from "./worker-v36.js";
import { handleAccounts } from "./accounts-v37.js";
import { handleJobs } from "./jobs-v37.js";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/jobs") return handleJobs(request, env, ctx); /* v37: USAJOBS only */
    if (path.startsWith("/api/account/") || path.startsWith("/api/email/")) return handleAccounts(request, env, ctx);
    return v36.fetch(request, env, ctx);
  }
};
