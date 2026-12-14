/* skillreceipt-alerts-sender: Cron Trigger only. No public routes (workers_dev = false, no routes). */
import { runSender, senderLogLine, budgetFor, parseTestOnlyEmail } from "./sender.js";
import { runAnnualBilling } from "./billing-annual-v92.js";
export default {
  async scheduled(controller, env, ctx) {
    const t0 = Date.now();
    console.log("sr-sender start");
    try {
      const s = await runSender(env, { now: controller.scheduledTime || Date.now() });
      console.log(senderLogLine(s, Date.now() - t0));
      /* v92: once-a-year Plus reminder (subscription-terms section 6). Own try/catch: never breaks the alerts run. */
      try {
        const now = controller.scheduledTime || Date.now();
        const dry = String(env.DRY_RUN ?? "true").toLowerCase() !== "false";
        const b = await budgetFor(env, now);
        const a = await runAnnualBilling(env, { now, dry, testOnly: parseTestOnlyEmail(env), left: b.left });
        console.log("sr-billing " + JSON.stringify(a));
      } catch (e) { console.log("sr-billing error " + ((e && e.name) || "Error")); }
    } catch (e) {
      console.log(senderLogLine({}, Date.now() - t0, (e && e.name) || "Error"));
      throw e;
    }
  },
  async fetch() { return new Response("Not found", { status: 404 }); }
};
