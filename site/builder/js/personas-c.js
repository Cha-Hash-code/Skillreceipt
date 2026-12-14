/* SkillReceipt sample personas, part C. FICTIONAL. {{...}} = sample metric. */
var SR_PERSONAS = window.SR_PERSONAS = window.SR_PERSONAS || [];

SR_PERSONAS.push({
  id: "web3", family: "tech", label: "Blockchain / Smart-Contract Developer", emoji: "⛓️", stage: "4 years Solidity, security-focused",
  layout: "compact",
  name: "Amara Nwosu", credentials: "",
  title: "Smart Contract Engineer | Solidity, EVM Security & DeFi",
  location: "Austin, TX (Remote)", phone: "(512) 555-0139", email: "amara.nwosu@example.com",
  linkedin: "linkedin.com/in/amara-nwosu-solidity", links: [{label:"GitHub", url:"github.com/amara-nwosu-sample"}, {label:"Audit reports", url:"amaranwosu.dev/audits (sample)"}],
  summary: "Smart contract engineer with 4 years writing and securing Solidity on Ethereum and Layer 2s, after 2 years of backend fintech engineering. Shipped vault and staking contracts that have held {{$85M+}} at peak with zero exploits, cut user gas costs {{31%}}, and reached {{98%}} line coverage with Foundry fuzz and invariant tests. Found {{2}} High and {{6}} Medium issues in public audit contests.",
  skills: ["Solidity","Ethereum Virtual Machine (EVM)","Smart Contract Security","Foundry","Hardhat","Fuzz & Invariant Testing","Gas Optimization","Upgradeable Proxies (UUPS/Transparent)","OpenZeppelin","DeFi Protocols (AMMs, Lending, Staking)","Layer 2 (Arbitrum, Optimism, Base)","Static Analysis (Slither)","TypeScript","ethers.js / viem","Threat Modeling","Multisig & Access Control","Code Review"],
  licenses: [
    {name:"Smart Contract Security & Auditing course (completed)", issuer:"Cyfrin Updraft", id:"", issued:"Feb 2024", expires:""},
    {name:"AWS Certified Developer: Associate", issuer:"Amazon Web Services", id:"Validation no. (sample)", issued:"Sep 2021", expires:"Sep 2024 (expired)"}
  ],
  experience: [
    {company:"Lumen Finance Labs (sample)", location:"Remote", dates:"Apr 2023 – Present",
     li:"I write and secure the core contracts for a yield and staking protocol on Ethereum and two Layer 2s. My two jobs are shipping safe code and making security everyone's habit.",
     roles:[{title:"Senior Smart Contract Engineer", dates:"Apr 2023 – Present", bullets:[
       "Designed and shipped ERC-4626 vault and staking contracts that reached {{$85M}} peak TVL across Ethereum, Arbitrum and Base with zero exploits or paused incidents",
       "Reduced average user gas cost {{31%}} by restructuring storage packing, batching reward claims and removing redundant external calls",
       "Raised test coverage to {{98%}} line / {{94%}} branch with Foundry unit, fuzz and invariant suites ({{420}} tests run in CI on every PR)",
       "Coordinated {{3}} external audits; triaged {{27}} findings and remediated all Highs/Mediums before mainnet with fix-review sign-off",
       "Implemented UUPS upgradeable architecture with a {{4}}-of-{{7}} multisig and 48-hour timelock, plus an incident-response runbook tested in {{2}} live drills",
       "Mentor {{3}} engineers through a weekly security review session using real audit findings"
     ]}]},
    {company:"Independent Security Researcher", location:"Remote", dates:"Jan 2022 – Present",
     li:"Nights and weekends I compete in public audit contests. It's the fastest way I know to see a lot of real code.",
     roles:[{title:"Competitive Auditor (part-time)", dates:"Jan 2022 – Present", bullets:[
       "Reported {{2}} High and {{6}} Medium severity findings across {{11}} public audit contests (lending, AMM, bridge and NFT-marketplace codebases)",
       "Published {{4}} write-ups explaining reentrancy, oracle-manipulation and rounding bugs, read by {{15K+}} developers",
       "Built custom Slither detectors and Echidna properties reused in later reviews"
     ]}]},
    {company:"Brightpay (sample)", location:"Austin, TX", dates:"Jun 2020 – Mar 2023",
     li:"My first engineering job was backend payments. Moving money taught me to treat every edge case like it costs real dollars.",
     roles:[{title:"Backend Engineer", dates:"Jun 2020 – Mar 2023", bullets:[
       "Built Node.js/TypeScript payment services processing {{$40M}} monthly with idempotent retries and reconciliation",
       "Led a stablecoin-settlement prototype (USDC on Ethereum) that became the company's first on-chain product",
       "Cut failed-payout tickets {{40%}} by redesigning webhook handling and alerting"
     ]}]}
  ],
  projects: [
    {name:"Invariant Testing Starter Kit (open source, sample)", link:"github.com/amara-nwosu-sample/invariant-kit", stack:"Solidity · Foundry · GitHub Actions", bullets:["Template repo with handler-based invariant tests; used by {{200+}} developers ({{650}} stars)"]},
    {name:"Gas-golfed Merkle airdrop contract", link:"github.com/amara-nwosu-sample/lean-drop", stack:"Solidity · Yul", bullets:["Claim cost {{38%}} below a common reference implementation; fully fuzzed"]}
  ],
  education: [
    {degree:"Bachelor of Science, Mathematics (minor in Computer Science)", school:"Hill Country State University (sample)", location:"Austin, TX", date:"May 2020", details:"Coursework: cryptography, discrete math, algorithms"}
  ],
  tools: {"Languages":"Solidity, Yul (inline assembly), TypeScript, Python, Rust (learning)","Frameworks":"Foundry, Hardhat, OpenZeppelin Contracts, viem, ethers.js, The Graph","Security":"Slither, Echidna, Medusa, Halmos (symbolic), Tenderly","Infra":"Safe multisig, Chainlink price feeds, GitHub Actions"},
  volunteer: [{role:"Workshop Lead", org:"Women in Web3 community meetup (sample)", dates:"2024 – Present", bullet:"Teach quarterly intro-to-Solidity-security workshops for {{40+}} developers"}],
  awards: ["Top-10 finish: public audit contest ({{2024}}, sample)","Conference speaker: \"Invariants for the rest of us\" ({{2025}})"],
  extra: [{heading:"Selected Audit Findings (public)", items:["High: share-price manipulation via donation in vault first-deposit (contest A, sample)","High: missing slippage check on liquidation path (contest B, sample)","Medium: rounding direction favors user in withdraw() (contest C, sample)"]}],
  order: ["summary","skills","experience","extra","projects","education","licenses","tools","awards","volunteer"],
  li: {
    target:"Smart Contract Engineer", specialty:"Solidity · EVM Security · DeFi", audience:"protocol teams", outcome:"ship contracts that don't get exploited",
    proof:"{{$85M}} peak TVL, zero exploits", credential:"2 High findings in public audits", personality:"Paranoid on purpose", years:"4 years",
    topSkills:["Solidity","Smart Contracts","Blockchain Security","Foundry","Decentralized Finance (DeFi)"],
    featured:["Public audit-contest findings page","Invariant testing starter kit (GitHub)","Conference talk video: Invariants for the rest of us","Write-up: anatomy of a vault inflation attack"],
    banner:{line:"Secure smart contracts, tested like money depends on it.", keys:["Solidity","EVM Security","DeFi"]},
    about:`In DeFi, a single missing check can drain a protocol in one block. I write contracts and tests as if that block is coming tomorrow.

I'm a smart contract engineer with 4 years of Solidity on Ethereum and Layer 2s (Arbitrum, Optimism, Base), plus 2 years of backend payments engineering before that. Today I'm senior smart contract engineer at a yield and staking protocol, and in my spare time I'm a competitive security researcher.

What I've shipped and found:
• ERC-4626 vaults and staking contracts that reached {{$85M}} peak TVL with zero exploits or emergency pauses
• {{31%}} lower average user gas through storage packing, batched claims and cutting redundant external calls
• {{98%}} line coverage and {{420}} Foundry unit, fuzz and invariant tests running on every PR
• {{3}} external audits coordinated, with all Highs and Mediums fixed before mainnet
• UUPS upgrades behind a 4-of-7 multisig and 48-hour timelock, plus an incident runbook we've drilled live
• Public audit contests: {{2}} High and {{6}} Medium findings across {{11}} codebases

How I got here: I studied math (cryptography was my favorite class), then built payment services moving {{$40M}} a month. When my company tried stablecoin settlement, I volunteered to lead the prototype and fell for the EVM. Payments taught me to respect edge cases. Auditing taught me to think like the attacker.

How I work: threat model first, write invariants before features, and keep code boring wherever it can be. Clever code is where bugs hide. I review PRs the way I'd audit them, and I explain findings so the whole team levels up, not just the author.

I also lead quarterly intro-to-security workshops for a Women in Web3 meetup and maintain an open-source invariant-testing starter kit.

Stack: Solidity, Yul, TypeScript, Python · Foundry, Hardhat, OpenZeppelin, viem/ethers · Slither, Echidna, Medusa, Halmos · Safe, Chainlink, The Graph.

Specialties: smart contract development · smart contract security · fuzz and invariant testing · gas optimization · upgradeable proxies · DeFi (vaults, lending, AMMs, staking) · audit remediation · Layer 2 deployment.

Note: I don't share wallet addresses or private keys in DMs, and I'll never ask for yours.

I'm open to senior or lead smart contract and protocol-security roles, and to private audit engagements. If you're shipping something that holds other people's money, let's talk before mainnet.`
  }
});

SR_PERSONAS.push({
  id: "changer", family: "tech", label: "Career Changer: Retail → Cybersecurity", emoji: "🛡️", stage: "Career change with Security+",
  layout: "classic",
  name: "Dana Whitaker", credentials: "Security+",
  title: "Cybersecurity Analyst (SOC Tier 1) | Incident Triage, SIEM & Risk",
  location: "Raleigh, NC", phone: "(919) 555-0110", email: "dana.whitaker@example.com",
  linkedin: "linkedin.com/in/dana-whitaker-security", links: [{label:"Home-lab write-ups", url:"github.com/dana-whitaker-sample/soc-lab"}],
  summary: "CompTIA Security+ and Network+ certified analyst moving into a SOC role after 8 years leading high-volume retail operations, where I owned loss-prevention investigations, PCI checks and incident response for a {{$9M}} store. Hands-on with Splunk, Microsoft Sentinel, Wireshark and EDR alert triage through a {{200}}+ hour home SOC lab and {{120}} completed hands-on labs. Brings calm incident leadership, clear documentation and a habit of following evidence to root cause.",
  skills: ["Security Monitoring","Incident Triage & Escalation","SIEM (Splunk, Microsoft Sentinel)","Log Analysis","Phishing Analysis","Endpoint Detection & Response (EDR)","Network Traffic Analysis (Wireshark)","MITRE ATT&CK","Vulnerability Management","Windows & Active Directory","Linux Command Line","PCI DSS","Risk Assessment","Incident Documentation","Security Awareness Training","Help Desk / Ticketing (ServiceNow)"],
  licenses: [
    {name:"CompTIA Security+ (SY0-701)", issuer:"CompTIA", id:"Verification code (sample)", issued:"Mar 2025", expires:"Mar 2028"},
    {name:"CompTIA Network+ (N10-009)", issuer:"CompTIA", id:"Verification code (sample)", issued:"Nov 2024", expires:"Mar 2028 (extended by Security+)"},
    {name:"Google Cybersecurity Professional Certificate", issuer:"Google via Coursera", id:"Credential ID (sample)", issued:"Jul 2024", expires:""},
    {name:"SOC Level 1 Learning Path (120 rooms)", issuer:"TryHackMe", id:"", issued:"Jun 2025", expires:""}
  ],
  skillGroups: [
    {heading:"Incident Response & Investigation", bullets:[
      "Investigated {{60+}} loss-prevention and fraud incidents as store manager by correlating POS logs, camera footage and inventory data; {{85%}} reached root cause and recovery",
      "Triaged {{300+}} simulated SIEM alerts in a Splunk/Sentinel home lab, documenting each in a ticket with ATT&CK mapping, severity and escalation decision",
      "Analyzed {{40}} phishing samples (headers, URLs, attachments in a sandbox) and wrote IOC summaries published on GitHub"
    ]},
    {heading:"Risk, Compliance & Controls", bullets:[
      "Owned monthly PCI DSS self-checks for {{12}} POS terminals; store passed {{4}} consecutive corporate audits with zero findings",
      "Built a vulnerability-scan workflow (Nessus Essentials to remediation tracker) for a {{15}}-host lab network"
    ]},
    {heading:"Communication & Leadership Under Pressure", bullets:[
      "Led {{45}}-person team through peak-season incidents (system outages, evacuations) with documented after-action reviews",
      "Wrote and delivered security-awareness micro-trainings (phishing, tailgating) to {{45}} staff; reported phishing clicks fell to {{0}} in quarterly tests"
    ]}
  ],
  experience: [
    {company:"Triangle Tech Support Services (sample)", location:"Raleigh, NC (contract)", dates:"Jul 2025 – Present",
     li:"Right now I'm on a part-time IT support contract while I interview for SOC roles. It's real tickets, real users and real security hygiene.",
     roles:[{title:"IT Support Technician (part-time contract)", dates:"Jul 2025 – Present", bullets:[
       "Resolve {{25+}} tickets a week (account lockouts, MFA resets, endpoint issues) in ServiceNow with a {{96%}} satisfaction score",
       "Flagged {{3}} suspicious login patterns to the security team, one of which was confirmed as a credential-stuffing attempt",
       "Documented {{18}} knowledge-base articles for password and MFA self-service",
       "Patched and imaged {{40}} Windows 11 endpoints against the CIS baseline checklist, closing {{100%}} of critical findings within SLA"
     ]}]},
    {company:"Harbor & Pine Outfitters (sample)", location:"Raleigh, NC", dates:"Jun 2017 – Jun 2025",
     li:"Eight years in retail leadership, the last five as store manager of a $9M location. Much of that job was security work under a different name.",
     roles:[
      {title:"Store Manager", dates:"Jun 2020 – Jun 2025", bullets:[
        "Ran a {{$9M}} store with {{45}} employees; grew sales {{14%}} while cutting inventory shrink from {{2.1%}} to {{0.9%}}",
        "Owned loss-prevention investigations, PCI compliance checks and incident reporting for the location",
        "Served as district point person for POS and network outages, coordinating with corporate IT to restore service"
      ]},
      {title:"Assistant Store Manager", dates:"Jun 2017 – May 2020", bullets:["Managed scheduling, cash controls and opening/closing security procedures for a {{30}}-person team"]}
     ]}
  ],
  projects: [
    {name:"Home SOC Lab", link:"github.com/dana-whitaker-sample/soc-lab", stack:"Splunk · Microsoft Sentinel (trial) · Sysmon · Security Onion · Windows Server AD", bullets:["{{200+}} hours building and attacking a {{15}}-host lab; wrote detection rules for {{12}} ATT&CK techniques with test evidence"]},
    {name:"Phishing Triage Playbook", link:"github.com/dana-whitaker-sample/phish-playbook", stack:"Markdown · PhishTool · VirusTotal", bullets:["Step-by-step playbook with decision tree and templates, reviewed by a working SOC analyst mentor"]}
  ],
  education: [
    {degree:"Associate of Applied Science, Cybersecurity (in progress, expected May 2027)", school:"Wake Tech Community College (sample)", location:"Raleigh, NC", date:"Expected May 2027", details:"Evening program"},
    {degree:"Bachelor of Arts, Business Administration", school:"Eastern Carolina State University (sample)", location:"Greenville, NC", date:"May 2016", details:""}
  ],
  tools: {"Security":"Splunk, Microsoft Sentinel, Wireshark, Nmap, Nessus Essentials, Security Onion, Sysmon, CyberChef, VirusTotal","Systems":"Windows 10/11, Windows Server/Active Directory, Ubuntu Linux, ServiceNow"},
  volunteer: [{role:"Cyber Safety Volunteer", org:"Senior center tech help desk (sample)", dates:"2024 – Present", bullet:"Teach scam and phishing awareness to {{20+}} older adults monthly"}],
  awards: ["District Manager's Award for Shrink Reduction ({{2023}})"],
  extra: [],
  format: "hybrid",
  order: ["summary","skills","licenses","skillGroups","projects","experience","education","tools","volunteer","awards"],
  li: {
    target:"Cybersecurity Analyst (SOC)", specialty:"Incident Triage · SIEM · Risk", audience:"security teams", outcome:"catch real threats early and document them clearly",
    proof:"{{300+}} alerts triaged in lab", credential:"Security+ · Network+", personality:"8 years leading through incidents", years:"8 years of leadership",
    topSkills:["Security Information and Event Management (SIEM)","Incident Response","Splunk","Network Security","Risk Assessment"],
    featured:["Home SOC lab write-ups (GitHub)","Phishing triage playbook","Security+ badge (Credly)","Post: What 8 years of loss prevention taught me about incident response"],
    banner:{line:"From loss prevention to threat detection.", keys:["SOC","SIEM","Security+"]},
    about:`For 8 years I investigated theft, fraud and system outages in retail. Now I do the same thing with logs.

I'm a CompTIA Security+ and Network+ certified analyst moving into a Security Operations Center (SOC) role. Before cybersecurity I spent 8 years in retail leadership, the last 5 as manager of a {{$9M}} store with 45 employees. A surprising amount of that job was security work: loss-prevention investigations, PCI checks on 12 POS terminals, badge and key control, and being the person corporate IT called when the network went down.

Why the switch: during a POS outage in 2023 I worked with our IT security team to rule out a breach. Watching them trace the problem through logs was the most interesting hour of my career. I enrolled in the Google Cybersecurity Certificate that month and haven't stopped.

What I've done to earn the jump:
• Security+ (SY0-701) and Network+, plus the Google Cybersecurity Certificate and the TryHackMe SOC Level 1 path (120 hands-on labs)
• {{200+}} hours in a home SOC lab: 15 hosts, Splunk and Sentinel, Sysmon, Active Directory, and detection rules for {{12}} MITRE ATT&CK techniques
• Triaged {{300+}} simulated alerts with written tickets showing severity, ATT&CK mapping and the reason for escalating or not
• Analyzed {{40}} phishing samples and published a triage playbook reviewed by a working SOC analyst
• Currently on an IT support contract, where I flagged a credential-stuffing attempt the security team confirmed

What I bring that a lab can't teach:
• Calm under pressure. I've led teams through outages, evacuations and Black Friday.
• Documentation that holds up. My store passed {{4}} corporate audits in a row with zero findings.
• Follow-the-evidence instincts: {{85%}} of my loss-prevention investigations reached root cause.
• Training people. After my phishing micro-trainings, staff phishing clicks dropped to zero in quarterly tests.

Skills: security monitoring · SIEM (Splunk, Microsoft Sentinel) · incident triage · log analysis · phishing analysis · EDR · Wireshark · MITRE ATT&CK · vulnerability scanning (Nessus) · Windows/Active Directory · Linux · PCI DSS · risk assessment.

I'm looking for SOC Analyst Tier 1, security operations or junior incident-response roles in the Raleigh-Durham area or remote. If you hire career-changers into security, or made the jump yourself, I'd really value a conversation.`
  }
});

SR_PERSONAS.push({
  id: "analyst", family: "business", label: "Entry-Level Data Analyst (New Grad)", emoji: "📊", stage: "New graduate, internship + projects",
  layout: "compact", level: "entry",
  name: "Luis Ortega", credentials: "",
  title: "Entry-Level Data Analyst | SQL, Power BI & Python",
  location: "Phoenix, AZ", phone: "(602) 555-0104", email: "luis.ortega@example.com",
  linkedin: "linkedin.com/in/luis-ortega-data", links: [{label:"Portfolio", url:"luisortega-data.example.com"}, {label:"GitHub", url:"github.com/luis-ortega-sample"}],
  summary: "Business analytics graduate (May 2026), PL-300 certified, with a data-analytics internship and end-to-end portfolio projects. Built a Power BI dashboard that flagged {{$64K}} a year in water loss and automated a report saving analysts {{6}} hours a week.",
  skills: ["SQL","Microsoft Power BI","Microsoft Excel (Power Query, PivotTables, XLOOKUP)","Python (pandas, matplotlib)","Data Cleaning","Data Visualization","Dashboard Design","Descriptive Statistics","A/B Test Basics","Tableau","Data Storytelling","Stakeholder Communication"],
  licenses: [
    {name:"Microsoft Certified: Power BI Data Analyst Associate (PL-300)", issuer:"Microsoft", id:"Credential ID (sample)", issued:"Apr 2026", expires:"Apr 2027 (annual renewal)"},
    {name:"Google Data Analytics Professional Certificate", issuer:"Google via Coursera", id:"Credential ID (sample)", issued:"Aug 2025", expires:""}
  ],
  experience: [
    {company:"Desert Valley Water Cooperative (sample)", location:"Phoenix, AZ", dates:"May 2025 – Aug 2025",
     li:"My internship was in the operations analytics team of a regional water co-op, which is where I learned that analysis only matters if someone acts on it.",
     roles:[{title:"Data Analytics Intern", dates:"May 2025 – Aug 2025", bullets:[
       "Built a Power BI dashboard joining meter, billing and work-order data ({{2.3M}} rows) that flagged {{37}} likely leaks worth an estimated {{$64K}} a year in water loss",
       "Automated a weekly operations report with Power Query and SQL, saving analysts {{6}} hours a week",
       "Cleaned and standardized {{18}} months of work-order data, cutting duplicate records {{92%}}",
       "Presented findings to the operations director and {{12}} field supervisors; {{2}} recommendations were adopted into the fall maintenance plan"
     ]}]},
    {company:"Sunbelt Coffee House (sample)", location:"Tempe, AZ", dates:"Aug 2022 – May 2026",
     li:"I worked my way through school as a barista and shift lead, and used the store's own sales data for my first analytics project.",
     roles:[{title:"Shift Lead (part-time)", dates:"Aug 2023 – May 2026", bullets:[
       "Led shifts of {{5–7}} baristas serving {{400+}} customers a day while working 20+ hours a week through college",
       "Analyzed {{12}} months of POS data to rebuild the staffing schedule around demand peaks, reducing wait-time complaints {{30%}}"
     ]}]}
  ],
  projects: [
    {name:"Phoenix Heat & ER Visits Analysis", link:"luisortega-data.example.com/heat", stack:"Python · pandas · Tableau", bullets:["Merged {{6}} years of public data showing ER heat-illness visits up {{4.2%}} per 1°F above 110°F; published a Tableau story"]},
    {name:"E-commerce Funnel SQL Case Study", link:"github.com/luis-ortega-sample/funnel-sql", stack:"PostgreSQL · CTEs", bullets:["Answered {{15}} business questions on a {{1M}}-row public dataset; found checkout drop-off worth {{11%}} of revenue"]}
  ],
  education: [
    {degree:"Bachelor of Science, Business Analytics", school:"Sonoran State University (sample)", location:"Tempe, AZ", date:"May 2026", details:"GPA 3.6 · Dean's List (5 semesters) · VP, Student Analytics Club (ran {{6}} SQL/Power BI workshops for {{150+}} students) · 2nd place, regional analytics case competition ({{2025}}) · Coursework: SQL databases, statistics, predictive analytics"}
  ],
  tools: {"Data":"SQL (PostgreSQL, SQL Server), Power BI (DAX, Power Query), Excel, Python (pandas, matplotlib), Tableau","Other":"Git/GitHub, Jupyter, Jira · English and Spanish (fluent)"},
  volunteer: [{role:"Data Volunteer", org:"Community food bank (sample)", dates:"2024 – Present", bullet:"Built a donation-tracking sheet used by {{8}} volunteers each week"}],
  awards: ["Analytics case competition, 2nd place ({{2025}})","First-generation college student scholarship"],
  extra: [],
  order: ["summary","skills","tools","education","licenses","experience","projects"],
  li: {
    target:"Data Analyst", specialty:"SQL · Power BI · Python", audience:"operations and business teams", outcome:"make faster, data-backed decisions",
    proof:"Flagged {{$64K}}/yr in water loss as an intern", credential:"PL-300 · Google Data Analytics", personality:"First-gen grad, curious about everything", years:"New grad",
    topSkills:["SQL","Microsoft Power BI","Data Analysis","Python (Programming Language)","Data Visualization"],
    featured:["Portfolio site with 3 case studies","Tableau Public: Phoenix heat & ER visits","GitHub: SQL funnel case study","PL-300 badge (Microsoft Learn)"],
    banner:{line:"Turning messy data into decisions.", keys:["SQL","Power BI","Python"]},
    about:`My first analytics project was a coffee-shop schedule. My latest one found an estimated {{$64K}} a year in hidden water leaks. I'm looking for my first full-time data analyst role to keep going.

I graduated in May 2026 with a B.S. in Business Analytics, a 3.6 GPA, and as the first person in my family to finish college. I'm a Microsoft Certified Power BI Data Analyst (PL-300) and hold the Google Data Analytics Certificate.

What I've built:
• Internship at a regional water co-op: a Power BI dashboard joining {{2.3M}} rows of meter, billing and work-order data that flagged {{37}} likely leaks, and an automated weekly report that saved analysts {{6}} hours a week. Two of my recommendations went into the fall maintenance plan.
• Phoenix heat and ER visits: Python and Tableau analysis of six years of public data showing heat-illness visits climbing about {{4.2%}} for every degree above 110°F.
• E-commerce funnel SQL case study: {{15}} business questions answered with CTEs and window functions on a 1M-row dataset.
• A Power BI budget template downloaded by 300+ students.

How I got here: I worked 20+ hours a week as a barista and shift lead through college. When customers complained about wait times, I pulled 12 months of POS data and rebuilt our staffing schedule around the real demand peaks. Complaints dropped {{30%}}. That's when I realized I wanted to do analysis for a living.

How I work: I start with the business question, not the chart. I clean data carefully, document my assumptions, and finish every analysis with a plain-English "so what" and a recommendation. I'm comfortable presenting to directors and to field crews, in English or Spanish.

Skills: SQL (PostgreSQL, SQL Server) · Power BI (DAX, Power Query) · Excel (PivotTables, XLOOKUP, Power Query) · Python (pandas, matplotlib) · Tableau · data cleaning · dashboard design · descriptive statistics · A/B testing basics · data storytelling.

Also: VP of our Student Analytics Club, where I ran 6 SQL and Power BI workshops for 150+ students, and 2nd place in a regional analytics case competition.

I'm open to Data Analyst, Business Intelligence Analyst and Operations Analyst roles in Phoenix or remote, starting now. If your team needs someone who will dig into messy data and come back with an answer, I'd love to talk. My portfolio is in the Featured section.`
  }
});
