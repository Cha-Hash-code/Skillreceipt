/* SkillReceipt v36 Pages _worker.js entry: v34 (unlock + admin + redirects + visitors/pixels)
   plus GET /api/jobs (live USAJOBS / Adzuna openings, keys server-side, cached). _routes.json unchanged. */
import v34 from "./worker-v34.js";
import { handleJobs } from "./jobs-v36.js";

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/jobs") return handleJobs(request, env, ctx);
    return v34.fetch(request, env, ctx);
  }
};
