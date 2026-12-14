"""Apply the Dec 10 return-visit changes (wording, reminder emails, billing notices) to a copy of the v91 site.
Usage: python3 apply_v93.py <site_dir>. Each replacement asserts its exact count."""
import os, re, sys
root = sys.argv[1]
def rep(f, a, b, n):
    p = os.path.join(root, f); s = open(p, encoding="utf-8").read(); c = s.count(a)
    assert c == n, (f, a[:60], c); open(p, "w", encoding="utf-8").write(s.replace(a, b))
R = [
("js/v9-job.js",'H.toast("Create a free account to save roadmaps.")','H.toast("Create an account to save roadmaps.")',1),
("js/v9-job.js","<small>Free · keeps your checklist and progress</small>","<small>Keeps your checklist and progress</small>",1),
("js/v12.js",'H.toast("Create a free account to save roadmaps.")','H.toast("Create an account to save roadmaps.")',1),
("js/v12.js","<small>Free · keeps your checklist</small>","<small>Keeps your checklist</small>",2),
("js/fees72.js",'SR9.toast("Create a free account to save roadmaps.")','SR9.toast("Create an account to save roadmaps.")',1),
("js/combo.js",'">create a free account</a> to save your progress.','">create an account</a> to save your progress.',1),
("js/jobs-directory.js",'">create a free account</a> to save your progress.','">create an account</a> to save your progress.',1),
("js/v9-shell.js",'"Create your free account", "Pick a path, pick a job, save your r','"Create an account", "Pick a path, pick a job, save your r',1),
("js/v9-shell.js",'(A.isPlus() ? "Plus member" : "Free account")','(A.isPlus() ? "Plus member" : "Core account")',1),
("js/v9-shell.js",'(PUB_ACCT ? "Get started free" : "Browse all roadmaps")','(PUB_ACCT ? "Sign in to save roadmaps" : "Browse all roadmaps")',1),
("js/v9-shell.js","' Create a free account to accept.","' Create an account to accept.",1),
("js/v9-shell.js","I’ll look around first</button> · Free · No card needed</p>","I’ll look around first</button> · No card needed</p>",1),
("js/v11.js","<small>Free · reviewed by a person · no spam</small>","<small>Reviewed by a person · no spam</small>",1),
("js/v9-pages.js",'"Create a free account"','"Create an account"',3),
("js/v9-pages.js",'">Create a free account</a>','">Create an account</a>',1),
("js/v9-pages.js","Free accounts get 1 role, weekly.","Core accounts get 1 role, weekly.",1),
("js/v9-pages.js","Save a version per job you apply to. Free keeps 1.","Save a version per job you apply to. Core keeps 1.",1),
("js/plus65.js","Free accounts get 1 role, weekly.","Core accounts get 1 role, weekly.",1),
("js/plus65.js","Save a version per job you apply to. Free keeps 1.","Save a version per job you apply to. Core keeps 1.",1),
("js/v9-auth-ui.js","Create a free account to keep your roadmap, progress and aler","Create an account to keep your roadmap, progress and aler",1),
("js/v9-account.js",'">Create a free account</a> in under a minute.','">Create an account</a> in under a minute.',1),
("js/v9-account.js","Your free account and saved data stay.","Your account and saved data stay.",1),
("js/v9-account.js",'<span class="free-pill">Free plan</span>','<span class="free-pill">Core plan</span>',1),
("js/v9-account.js","<p><strong>Free plan.</strong> Plus unlocks","<p><strong>Core plan.</strong> Plus unlocks",1),
("js/v9-account.js","Free keeps <strong>1</strong> saved version; Plus keeps unlimited.","Core keeps <strong>1</strong> saved version; Plus keeps unlimited.",1),
("js/v9-account.js",'<h2>Your plan: Free</h2><p class="sub">Roadmaps, the readiness checklist, 1 job alert, 1 saved resume and the referral program are free.</p>','<h2>Your plan: Core</h2><p class="sub">Core includes roadmaps, the readiness checklist, 1 job alert, 1 saved resume and the referral program.</p>',1),
("js/config.js","    reminderEmails: false\n","    reminderEmails: true\n",1),
("js/config.js",'window.SR_BUILD = { version: "v38"','window.SR_BUILD = { version: "v93"',1),
]
for r in R: rep(*r)
# billing module into the Pages worker
here = os.path.dirname(os.path.abspath(__file__))
mod = open(os.path.join(here, "src", "billing-v92.js"), encoding="utf-8").read()
anchor = "export default {\n  async fetch(request, env, ctx) {\n    const p = new URL(request.url).pathname;\n"
hook = open(os.path.join(here, "src", "billing-hook-v92.txt"), encoding="utf-8").read()
rep("_worker.js", anchor, "const __srBilling92 = (() => {\n" + mod + "})();\n\n" + anchor + hook, 1)
# cache-bust the changed JS in every HTML page
changed = ['v9-job.js','v12.js','fees72.js','combo.js','jobs-directory.js','v9-shell.js','v9-pages.js','plus65.js','v9-auth-ui.js','v9-account.js','v11.js','config.js']
pat = re.compile(r'(js/(?:' + '|'.join(re.escape(c) for c in changed) + r'))\?v=[A-Za-z0-9]+')
n = files = 0
for dp, dn, fn in os.walk(root):
    for f in fn:
        if f.endswith(".html"):
            p = os.path.join(dp, f); s = open(p, encoding="utf-8").read(); s2, k = pat.subn(r'\1?v=20261210v93', s)
            if k: open(p, "w", encoding="utf-8").write(s2); n += k; files += 1
print(f"ok: {len(R)} copy/config edits, billing module added, {n} cache tokens in {files} HTML files")
