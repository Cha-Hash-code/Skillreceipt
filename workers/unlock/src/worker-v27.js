/* SkillReceipt v27 Pages _worker.js entry: v24/v25 entry (unlock worker + admin API) unchanged, plus one SEO redirect.
   GET/HEAD /job.html?c=<SOC> or /job?c=<SOC> -> 301 /roadmaps/<slug>, only for SOC codes that have a pre-rendered page
   and only when no variant (v=), title (t=) or code= parameter is present. Every other request goes to the v24 entry.
   _routes.json adds "/job" and "/job.html" so these two paths reach the Worker; non-matching requests pass to static assets. */
import v24 from "./worker-v24.js";
import { ROADMAP_SLUGS } from "./roadmap-redirects.js";

export function roadmapRedirect(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return null;
  const c = (url.searchParams.get("c") || "").trim();
  if (!c || url.searchParams.has("v") || url.searchParams.has("t") || url.searchParams.has("code")) return null;
  if (url.searchParams.getAll("c").length !== 1) return null;
  const slug = Object.prototype.hasOwnProperty.call(ROADMAP_SLUGS, c) ? ROADMAP_SLUGS[c] : null;
  if (!slug) return null;
  const rest = new URLSearchParams(url.search); rest.delete("c");
  const qs = rest.toString();
  return new Response(null, { status: 301, headers: { Location: `${url.origin}/roadmaps/${slug}${qs ? "?" + qs : ""}${url.hash}`, "Cache-Control": "public, max-age=3600" } });
}

export default {
  async fetch(request, env, ctx) {
    const r = roadmapRedirect(request);
    if (r) return r;
    return v24.fetch(request, env, ctx);
  }
};
