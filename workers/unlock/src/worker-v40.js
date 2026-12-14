/* SkillReceipt v40 Pages _worker.js entry = v39 (unchanged) plus server-side referral rewards (referrals-v40.js).
   Everything below is skipped (pure v39) unless REFERRALS_ENABLED="true" and accounts are on (ACCOUNTS_ENABLED + ACCOUNTS_DB).
   Wraps, never replaces, the v39 handlers:
     POST /api/account/magic-link  -> v39, then stores {email hash -> ref code} for sign-ups (migration 0005)
     POST /api/account/verify      -> v39, then attributes a NEW account to its referrer; adds referral progress + comp Plus
     GET  /api/account/me          -> v39, then adds referral progress + comp Plus
     GET  /api/account/referrals   -> new: code, link, progress, rewards (signed-in member)
     POST /api/stripe/webhook      -> v39 verifies the signature and updates KV exactly as before; on a 200 the same
                                      verified event is read for referral paid / refund bookkeeping (no Stripe API calls)
     GET  /api/plus/status         -> v39; if inactive, falls back to referral comp for the token's email
     GET|POST /api/admin/referrals -> new owner review (Cloudflare Access)
   _routes.json unchanged ("/api/*" already routed). */
import v39 from "./worker-v39.js";
import { referralsEnabled, captureRefFromSignup, attributeNewUser, clearPending, augmentAccount, referralsRoute, referralStripeHook, plusStatusWithComp, referralsAdmin } from "./referrals-v40.js";

async function withJson(res, fn) {
  let body; try { body = await res.clone().json(); } catch { return res; }
  try { body = await fn(body); } catch (e) { console.error("[referrals] wrap", e && e.message); return res; }
  const h = new Headers(res.headers); h.delete("Content-Length");
  return new Response(JSON.stringify(body), { status: res.status, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    if (!referralsEnabled(env)) return v39.fetch(request, env, ctx);
    const url = new URL(request.url), path = url.pathname, m = request.method, now = Date.now();
    if (path === "/api/account/magic-link" && m === "POST") {
      const raw = await request.clone().text().catch(() => "");
      const res = await v39.fetch(request, env, ctx);
      if (res.status === 200) { try { await captureRefFromSignup(env, raw, now); } catch (e) { console.error("[referrals] capture", e && e.message); } }
      return res;
    }
    if (path === "/api/account/verify" && m === "POST") {
      const res = await v39.fetch(request, env, ctx);
      if (res.status !== 200) return res;
      return withJson(res, async (b) => {
        if (b.user) {
          try { if (b.created) { const r = await attributeNewUser(env, b.user, now); if (r) b.referral = r; } else await clearPending(env, b.user.email); }
          catch (e) { console.error("[referrals] attribute", e && e.message); }
        }
        return augmentAccount(env, b, now, url.origin);
      });
    }
    if (path === "/api/account/me" && m === "GET") {
      const res = await v39.fetch(request, env, ctx);
      return res.status === 200 ? withJson(res, (b) => augmentAccount(env, b, now, url.origin)) : res;
    }
    if (path === "/api/account/referrals") return referralsRoute(request, env, now);
    if (path === "/api/stripe/webhook" && m === "POST") {
      const raw = await request.clone().text().catch(() => "");
      const res = await v39.fetch(request, env, ctx);
      if (res.status === 200) { /* only after v39 accepted the Stripe signature */
        try { await referralStripeHook(env, JSON.parse(raw), now); } catch (e) { console.error("[referrals] webhook", e && e.message); }
      }
      return res;
    }
    if (path === "/api/plus/status" && m === "GET") {
      const res = await v39.fetch(request, env, ctx);
      try { return await plusStatusWithComp(request, env, res, now); } catch (e) { console.error("[referrals] status", e && e.message); return res; }
    }
    if (path === "/api/admin/referrals") return referralsAdmin(request, env, now);
    return v39.fetch(request, env, ctx);
  }
};
