"""Bundle the v45 alerts sender into ONE file for the Cloudflare dashboard editor or `wrangler deploy`.
Output: deploy/skillreceipt-alerts-sender.js. Runs the tests first. Never deploys anything.
Does not touch the v42 bundle in skillreceipt-v20-plus-tools/alerts-sender-worker/deploy/."""
import os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
POLICY = os.path.join(HERE, "..", "unlock", "src", "email-policy-v37.js")
def body(path):
    t = open(path, encoding="utf-8").read()
    t = "\n".join(l for l in t.splitlines() if not l.startswith("import "))
    return re.sub(r"^export (?=(?:async )?(?:function|const|let|class) )", "", t, flags=re.M)
parts = [body(POLICY), body(os.path.join(HERE, "src", "email-templates-v45.js")), body(os.path.join(HERE, "src", "sender.js")), body(os.path.join(HERE, "src", "billing-annual-v92.js"))]
index = open(os.path.join(HERE, "src", "index.js"), encoding="utf-8").read()
index = "\n".join(l for l in index.splitlines() if not l.startswith("import "))
out = "/* skillreceipt-alerts-sender v45 + v92 annual Plus reminder (bundled by build_sender.py; edit src/, not this file). */\n" + "\n".join(parts) + "\n" + index + "\nexport { runSender };\n"
if re.search(r"^\s*import\b", out, re.M) or out.count("export default {") != 1: sys.exit("bundle shape problem")
for bad in ("adzuna", "twilio"):
    if bad in out.lower(): sys.exit(f"bundle mentions {bad}")
if 'SENDER_VERSION = "v45"' not in out: sys.exit("bundle is not v45")
os.makedirs(os.path.join(HERE, "deploy"), exist_ok=True)
dst = os.path.join(HERE, "deploy", "skillreceipt-alerts-sender.js")
open(dst, "w", encoding="utf-8").write(out)
r = subprocess.run(["npm", "test"], cwd=HERE, capture_output=True, text=True)
if r.returncode != 0: sys.exit("tests failed:\n" + (r.stdout or "")[-4000:] + (r.stderr or "")[-2000:])
print(f"{dst}: {os.path.getsize(dst):,} bytes; tests passed")
