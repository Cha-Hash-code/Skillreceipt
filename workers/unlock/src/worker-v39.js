/* SkillReceipt v39 Pages _worker.js entry = v38 (unchanged) plus:
   - P0-3 jobseo-v39.js: 301 /job(.html)?c=<SOC>[&v=] -> /roadmaps/<slug> for SOCs with a static page; server-rendered
     title / description / canonical on every other /job?c=<SOC> page.
   - P0-4 sources-v39.js: /api/visit also records referrer host + utm_source/medium/campaign (first view of a session,
     daily totals in D1 uv_day_sources, migration 0004); GET /api/admin/sources?days=7 (Cloudflare Access).
   _routes.json unchanged ("/api/*", "/job", "/job.html"). */
import v38 from "./worker-v38.js";
import { ROADMAP_SLUGS } from "./roadmap-redirects.js";
import { handleVisitD1 } from "./visitors-v38.js";
import { jobRedirectV39, jobHeadV39 } from "./jobseo-v39.js";
import { handleVisitV39, sourcesAdmin } from "./sources-v39.js";
import { JOB_SEO, JOB_VARIANTS } from "./jobseo-data-v39.js";

const off = (env) => String(env.VISITS_COUNTER_OFF || env.VISITS_KV_OFF || "").toLowerCase() === "true";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/job" || path === "/job.html") {
      const r = jobRedirectV39(request, ROADMAP_SLUGS, JOB_VARIANTS);
      if (r) return r;
      return jobHeadV39(request, await v38.fetch(request, env, ctx), ROADMAP_SLUGS, JOB_SEO, JOB_VARIANTS);
    }
    if (path === "/api/visit" && !off(env)) return handleVisitV39(request, env, ctx, handleVisitD1);
    if (path === "/api/admin/sources") return sourcesAdmin(request, env);
    return v38.fetch(request, env, ctx);
  }
};
