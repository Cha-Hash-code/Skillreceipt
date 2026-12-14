/* SkillReceipt v39 (P0-3): /job?c=<SOC> and /job.html?c=<SOC>.
   1. Redirect: when the SOC has a pre-rendered /roadmaps/<slug> page, 301 to https://skillreceipt.com/roadmaps/<slug>
      (preview/other hosts: same origin). v27 already did this without v=; v39 also redirects v= unless that v= is a
      real variant of this SOC (data/certs.js variants; none of them are on SOCs with a static page today), and drops v.
      t= (specialty title pages), code= and combined c=a+b URLs keep their own pages.
   2. Head: for every other /job?c=<SOC> (no static page), the HTML from static assets gets a unique <title>, meta
      description, og:title/og:description/og:url and <link rel="canonical" href="https://skillreceipt.com/job?c=<SOC>">
      (plus &v=<variant> for a real variant), server-rendered. Same wording as js/jobs-directory.js updateJobSeo(),
      which still runs in the browser and sets the same values. t= pages are left to the browser (needs title data).
   JOB_SEO / JOB_VARIANTS are generated from data/jobs.json and data/certs.js by make_zip_v39.py. */
export const JOBSEO_VERSION = "v39";
const CANON = "https://skillreceipt.com";
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const canonOrigin = (url) => (/^(www\.)?skillreceipt\.com$/i.test(url.hostname) ? CANON : url.origin);

export function jobRedirectV39(request, SLUGS, VARIANTS) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return null;
  if (url.searchParams.getAll("c").length !== 1 || url.searchParams.has("t") || url.searchParams.has("code")) return null;
  const c = (url.searchParams.get("c") || "").trim();
  if (!c || !has(SLUGS, c)) return null;
  if (url.searchParams.has("v")) {
    if (url.searchParams.getAll("v").length !== 1) return null;
    const v = url.searchParams.get("v") || "";
    if (v && has(VARIANTS, v) && VARIANTS[v].c === c) return null; /* the variant is its own page */
  }
  const rest = new URLSearchParams(url.search); rest.delete("c"); rest.delete("v");
  const qs = rest.toString();
  return new Response(null, { status: 301, headers: { Location: `${canonOrigin(url)}/roadmaps/${SLUGS[c]}${qs ? "?" + qs : ""}`, "Cache-Control": "public, max-age=3600" } });
}

function escHtml(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])); }
function money(w) { return "$" + Math.round(w).toLocaleString("en-US"); }
/* mirrors updateJobSeo() in js/jobs-directory.js */
export function jobSeoFor(c, v, JOB_SEO, VARIANTS) {
  if (!has(JOB_SEO, c)) return null;
  const [t, edu, w, L] = JOB_SEO[c];
  let title = t, vkey = "";
  if (v) { if (!has(VARIANTS, v) || VARIANTS[v].c !== c) return null; title = VARIANTS[v].t; vkey = v; }
  let short = title + " Career Roadmap: Steps, Pay & Skills — SkillReceipt";
  if (short.length > 68) short = title + " Roadmap: Steps & Pay — SkillReceipt";
  if (short.length > 68) short = title + " roadmap — SkillReceipt";
  const payTxt = w ? "BLS May 2025 median pay " + money(w) + "/yr" : "BLS and O*NET official data";
  const licTxt = L === 4 ? "federal licensing, " : L ? "state licensing, " : "";
  let desc = "Step-by-step " + title + " roadmap: " + edu + " entry path, " + licTxt + "certifications, and " + payTxt + ".";
  if (desc.length > 160) desc = title + " roadmap: " + edu + " entry, " + licTxt + "certifications" + (w ? ", BLS median pay " + money(w) + "/yr." : ", BLS and O*NET data.");
  if (desc.length > 160) desc = desc.slice(0, 157).replace(/[\s,;:]+\S*$/, "") + "…";
  const canonical = CANON + "/job?c=" + encodeURIComponent(c) + (vkey ? "&v=" + encodeURIComponent(vkey) : "");
  return { title: short, desc, canonical };
}
export const JOB_TITLE_TAG = "<title>Job roadmap — SkillReceipt</title>";
export const JOB_DESC_TAG = '<meta name="description" content="Roadmap for one occupation: education, licensing, pay, outlook, and matched courses.">';

export async function jobHeadV39(request, res, SLUGS, JOB_SEO, VARIANTS) {
  if (request.method !== "GET" || !res || res.status !== 200) return res;
  if (!/text\/html/i.test(res.headers.get("Content-Type") || "")) return res;
  const url = new URL(request.url);
  if (url.pathname !== "/job" && url.pathname !== "/job.html") return res;
  if (url.searchParams.getAll("c").length !== 1 || url.searchParams.has("t") || url.searchParams.has("code")) return res;
  const c = (url.searchParams.get("c") || "").trim(), v = url.searchParams.has("v") ? (url.searchParams.get("v") || "") : "";
  if (!v && has(SLUGS, c)) return res; /* would have been redirected */
  const seo = jobSeoFor(c, v, JOB_SEO, VARIANTS);
  if (!seo) return res;
  let html = await res.text();
  if (!html.includes(JOB_TITLE_TAG) || !html.includes(JOB_DESC_TAG)) return new Response(html, res); /* unexpected shell: leave it */
  const e = { t: escHtml(seo.title), d: escHtml(seo.desc), u: escHtml(seo.canonical) };
  html = html.replace(JOB_TITLE_TAG, `<title>${e.t}</title>`)
    .replace(JOB_DESC_TAG, `<meta name="description" content="${e.d}">\n  <link rel="canonical" href="${e.u}">\n  <meta property="og:title" content="${e.t}">\n  <meta property="og:description" content="${e.d}">\n  <meta property="og:url" content="${e.u}">\n  <meta property="og:type" content="website">`);
  const h = new Headers(res.headers); h.delete("Content-Length"); h.delete("ETag"); h.set("X-SR-Job-SEO", "v39");
  return new Response(html, { status: 200, headers: h });
}
