/* SkillReceipt builder library: action verbs, bullet formulas, bullet templates by occupation family,
   roadmap step → resume line mappings, weak-phrase rules. Plain data; no network. */
var SR_LIB = window.SR_LIB = {};

SR_LIB.families = [
  {id:"healthcare", label:"Healthcare & nursing"},
  {id:"trades", label:"Skilled trades & construction"},
  {id:"transport", label:"Transportation & logistics"},
  {id:"education", label:"Education & training"},
  {id:"sales", label:"Sales, real estate & customer success"},
  {id:"tech", label:"Software, AI, data & cybersecurity"},
  {id:"creative", label:"Design, media & marketing"},
  {id:"business", label:"Business, finance, analytics & admin"},
  {id:"service", label:"Hospitality, retail & service"},
  {id:"public", label:"Public safety, government & military"}
];

/* Universal verb categories (adapted from university career-center lists, e.g., Harvard MCS) */
SR_LIB.verbs = {
  "Achievement": ["Accelerated","Achieved","Attained","Delivered","Exceeded","Expanded","Generated","Improved","Increased","Outperformed","Reduced","Surpassed","Won"],
  "Leadership": ["Directed","Coached","Chaired","Delegated","Headed","Led","Managed","Mentored","Mobilized","Oversaw","Supervised","Trained","Unified"],
  "Build & create": ["Architected","Built","Created","Designed","Developed","Engineered","Established","Founded","Implemented","Launched","Pioneered","Produced","Shipped"],
  "Improve & fix": ["Automated","Consolidated","Cut","Debugged","Modernized","Optimized","Overhauled","Redesigned","Refactored","Resolved","Restructured","Simplified","Streamlined","Troubleshot"],
  "Analyze & research": ["Analyzed","Assessed","Audited","Diagnosed","Evaluated","Forecasted","Identified","Investigated","Mapped","Measured","Modeled","Quantified","Tested"],
  "Communicate & persuade": ["Advocated","Authored","Briefed","Convinced","Educated","Negotiated","Pitched","Presented","Published","Translated","Wrote"],
  "Organize & operate": ["Administered","Coordinated","Dispatched","Inspected","Maintained","Monitored","Operated","Organized","Prioritized","Processed","Scheduled","Tracked"],
  "Help & serve": ["Advised","Assisted","Cared for","Counseled","Guided","Resolved","Served","Supported","Taught"]
};

/* Field-specific verbs */
SR_LIB.fieldVerbs = {
  healthcare:["Assessed","Administered","Triaged","Monitored","Titrated","Educated","Charted","Escalated","Precepted","Stabilized","Coordinated","Advocated","Implemented","Audited","Reduced"],
  trades:["Installed","Wired","Terminated","Bent","Pulled","Troubleshot","Repaired","Commissioned","Inspected","Fabricated","Welded","Laid out","Retrofitted","Calibrated","Upgraded"],
  transport:["Hauled","Delivered","Inspected","Routed","Loaded","Secured","Logged","Maintained","Navigated","Dispatched","Coordinated","Trained","Reduced","Sustained","Documented"],
  education:["Taught","Designed","Differentiated","Assessed","Coached","Facilitated","Mentored","Grew","Engaged","Integrated","Modeled","Scaffolded","Tutored","Co-planned","Led"],
  sales:["Closed","Negotiated","Prospected","Generated","Grew","Converted","Retained","Listed","Marketed","Presented","Secured","Upsold","Renewed","Expanded","Forecasted"],
  tech:["Architected","Built","Shipped","Deployed","Automated","Refactored","Optimized","Scaled","Migrated","Secured","Instrumented","Fine-tuned","Evaluated","Hardened","Triaged"],
  creative:["Designed","Art-directed","Illustrated","Branded","Animated","Produced","Photographed","Edited","Wrote","Launched","Concepted","Storyboarded","Typeset","Prototyped","Pitched"],
  business:["Analyzed","Forecasted","Reconciled","Budgeted","Modeled","Automated","Reported","Audited","Streamlined","Negotiated","Implemented","Standardized","Presented","Recommended","Saved"],
  service:["Served","Resolved","Trained","Scheduled","Upsold","Opened","Closed","Managed","Merchandised","Reduced","Greeted","Coordinated","Recovered","Exceeded","Organized"],
  public:["Responded","Patrolled","Investigated","Enforced","Briefed","Coordinated","Secured","Deployed","Commanded","Administered","Inspected","Rescued","Documented","Trained","Protected"]
};

SR_LIB.formulas = [
  {id:"xyz", name:"XYZ (Google)", hint:"Accomplished [X] as measured by [Y], by doing [Z].", fields:["verb","result","metric","how"],
   build:function(f){ return cap(f.verb||"Improved")+" "+(f.result||"[what improved]")+" "+(f.metric?("by "+f.metric):"by [number]")+" "+(f.how?("by "+f.how):"by [how you did it]"); }},
  {id:"car", name:"CAR (Challenge-Action-Result)", hint:"Start with the action, name the challenge, end with the result.", fields:["verb","how","challenge","result"],
   build:function(f){ return cap(f.verb||"Redesigned")+" "+(f.how||"[what you did]")+(f.challenge?(" to address "+f.challenge):" to address [problem]")+", "+(f.result||"[result with a number]"); }},
  {id:"vtr", name:"Verb + Task + Scale + Result", hint:"Action verb, what, how big, so what.", fields:["verb","task","scale","result"],
   build:function(f){ return cap(f.verb||"Managed")+" "+(f.task||"[task]")+(f.scale?(" for "+f.scale):" for [#/scope]")+(f.result?(", "+f.result):", [result]"); }},
  {id:"star", name:"STAR, compressed", hint:"Situation → Task → Action → Result, compressed into one line.", fields:["verb","situation","how","result"],
   build:function(f){ return "During "+(f.situation||"[situation]")+", "+(f.verb?f.verb.toLowerCase():"led")+" "+(f.how||"[action]")+", "+(f.result||"[result]"); }}
];
function cap(s){ s=String(s||""); return s.charAt(0).toUpperCase()+s.slice(1); }
SR_LIB.cap = cap;

/* Bullet templates by family; [brackets] are slots the user MUST fill with true facts or delete. */
SR_LIB.templates = {
  healthcare:[
    "Delivered care to [#] [patient population] per [shift] on a [#]-bed [unit type] unit, maintaining [quality metric]",
    "Reduced [falls / CLABSI / readmissions] by [%] over [time] by [intervention you led or joined]",
    "Precepted [#] new [RNs/students]; [#] completed orientation on schedule",
    "Educated patients and families on [topic] using teach-back, improving [score / readmission metric] by [amount]",
    "Escalated [#] deteriorating patients via rapid response using [early-warning tool], with [outcome]",
    "Served as charge nurse [#]×/month for [#] staff, coordinating [#] admissions/discharges per shift",
    "Completed [#] clinical hours in [unit] at [facility], performing [skills]"
  ],
  trades:[
    "Installed [system/equipment] for [project type, size] per [code/standard], passing inspection [first time / # times]",
    "Logged [#] OJT hours across [commercial/industrial/residential] work under a licensed [journeyman/master]",
    "Troubleshot [faults] using [tools], reducing [callbacks/downtime] by [%]",
    "Read and laid out [conduit/piping/framing] from blueprints for [#] sq ft, finishing [#] days ahead of schedule",
    "Maintained zero recordable injuries over [#] years by following [LOTO/OSHA/NFPA 70E] procedures",
    "Mentored [#] apprentices on [skill], [#] advanced a pay level",
    "Prepared material takeoffs for [#] projects, cutting waste by [%]"
  ],
  transport:[
    "Hauled [load type] across [#] states, driving [#] miles/year with [#] preventable accidents",
    "Maintained [%] on-time delivery across [#] deliveries by [planning method]",
    "Passed [#] consecutive DOT roadside inspections with [#] violations",
    "Completed pre-trip/post-trip DVIRs and HOS logs on [ELD], with [#] compliance issues",
    "Trained [#] new drivers on [skill] during [duration] ride-alongs",
    "Reduced idle time/fuel use by [%] by [method]"
  ],
  education:[
    "Taught [subject] to [#] [grade] students ([%] ELL / [#] IEPs) using [method]",
    "Raised [assessment] scores: [%] of students met [benchmark] versus [comparison] by [strategy]",
    "Designed [#] standards-aligned [units/lessons] on [topic], adopted by [team/school]",
    "Implemented IEP/504 accommodations and MTSS Tier [#] interventions for [#] students, moving [#] to [outcome]",
    "Increased family engagement from [%] to [%] by [method]",
    "Led [club/committee/PLC] of [#], resulting in [outcome]"
  ],
  sales:[
    "Closed [#] [deals/transactions] totaling [$] in [volume/revenue] in [year], ranking [#] of [#]",
    "Grew [territory/book] revenue [%] year over year by [strategy]",
    "Converted [%] of [leads/demos] to [appointments/closed-won] using [CRM/process]",
    "Retained [%] of accounts and expanded [#] accounts by [$]",
    "Sold listings in [#] average days on market vs. [#]-day market median at [%] of list price",
    "Generated [#] qualified leads per [period] through [channel]"
  ],
  tech:[
    "Built [system/feature] using [stack] serving [#] users/requests, achieving [latency/uptime]",
    "Reduced [cost/latency/errors] by [%] by [technique]",
    "Automated [process] with [tool], saving [#] hours/week",
    "Raised [test coverage/accuracy/eval score] from [x] to [y] by [method]",
    "Migrated [system] from [old] to [new] with [zero downtime / # incidents]",
    "Triaged [#] [alerts/tickets] per [period], escalating [#] confirmed [incidents]",
    "Led [#]-engineer team to ship [feature] in [time], driving [business result]"
  ],
  creative:[
    "Designed [asset type] for [brand/client], driving [%] lift in [CTR/conversion/recall]",
    "Built a [#]-component design system that cut turnaround from [x] to [y] days",
    "Art-directed [#] campaigns across [channels], reaching [#] people",
    "Produced [#] [videos/motion assets] averaging [engagement metric]",
    "Delivered [#] projects for [#] clients on deadline with [quality signal]",
    "Pitched concepts that won [#] accounts worth [$]"
  ],
  business:[
    "Analyzed [dataset, size] to identify [finding], informing [decision] worth [$]",
    "Built [dashboard/model] in [tool] used by [#] stakeholders [frequency]",
    "Automated [report/process], saving [#] hours per [period]",
    "Reconciled [#] accounts monthly with [%] accuracy, closing books [#] days faster",
    "Reduced [cost/cycle time] by [%] by [process change]",
    "Presented recommendations to [audience]; [#] adopted"
  ],
  service:[
    "Served [#] customers per [shift/day] while maintaining [satisfaction/speed metric]",
    "Trained [#] new team members on [process], cutting onboarding time by [%]",
    "Increased [sales/upsells/average ticket] by [%] by [method]",
    "Resolved [#] customer issues per [period] with [%] first-contact resolution",
    "Reduced [shrink/waste/wait time] from [x] to [y] by [method]",
    "Managed [opening/closing/cash] procedures for a [#]-person team with [result]"
  ],
  public:[
    "Responded to [#] [calls/incidents] per [period] in [area], with [outcome metric]",
    "Led [#]-person [team/unit] through [mission/operation], achieving [result]",
    "Maintained [equipment/assets] worth [$] with [%] readiness",
    "Trained [#] personnel on [procedure], improving [metric]",
    "Investigated [#] cases, with [%] resolved/cleared",
    "Coordinated with [#] agencies on [effort], resulting in [outcome]"
  ]
};

/* Roadmap step → resume additions. Proposed only; the user approves each line.
   Never claims verification. issuedHint is filled from the date the user enters. */
SR_LIB.roadmapSteps = [
  {id:"secplus", label:"Passed CompTIA Security+ (SY0-701)", family:"tech", license:{name:"CompTIA Security+ (SY0-701)", issuer:"CompTIA", expiresYears:3}, skills:["Security+","Network Security","Risk Management","Incident Response","Identity & Access Management (IAM)","Threat Analysis"], bullet:"Earned CompTIA Security+ covering threat analysis, incident response, IAM and security operations"},
  {id:"netplus", label:"Passed CompTIA Network+", family:"tech", license:{name:"CompTIA Network+ (N10-009)", issuer:"CompTIA", expiresYears:3}, skills:["TCP/IP","Network Troubleshooting","Routing & Switching","Network+"]},
  {id:"aplus", label:"Passed CompTIA A+ (both cores)", family:"tech", license:{name:"CompTIA A+", issuer:"CompTIA", expiresYears:3}, skills:["Hardware Troubleshooting","Windows","Help Desk Support","A+"]},
  {id:"googlecyber", label:"Finished Google Cybersecurity Certificate", family:"tech", license:{name:"Google Cybersecurity Professional Certificate", issuer:"Google via Coursera"}, skills:["SIEM","Python","Linux","SQL","Incident Response"], project:{name:"Google Cybersecurity capstone: incident handler's journal", stack:"SIEM · Linux · Python", bullet:"Documented [#] simulated incidents with playbook-based response"}},
  {id:"awsccp", label:"Passed AWS Certified Cloud Practitioner", family:"tech", license:{name:"AWS Certified Cloud Practitioner", issuer:"Amazon Web Services", expiresYears:3}, skills:["Amazon Web Services (AWS)","Cloud Computing","Cloud Security Basics"]},
  {id:"awssaa", label:"Passed AWS Solutions Architect: Associate", family:"tech", license:{name:"AWS Certified Solutions Architect: Associate", issuer:"Amazon Web Services", expiresYears:3}, skills:["AWS Architecture","EC2","S3","VPC","High Availability","Cost Optimization"]},
  {id:"azai900", label:"Passed Microsoft Azure AI Fundamentals", family:"tech", license:{name:"Microsoft Certified: Azure AI Fundamentals (AI-900)", issuer:"Microsoft"}, skills:["Azure AI Services","Machine Learning Fundamentals","Responsible AI"]},
  {id:"mlspec", label:"Finished Machine Learning Specialization (DeepLearning.AI)", family:"tech", license:{name:"Machine Learning Specialization", issuer:"DeepLearning.AI & Stanford Online via Coursera"}, skills:["Machine Learning","Supervised Learning","Neural Networks","Python","scikit-learn"]},
  {id:"gda", label:"Finished Google Data Analytics Certificate", family:"business", license:{name:"Google Data Analytics Professional Certificate", issuer:"Google via Coursera"}, skills:["SQL","Spreadsheets","Tableau","R","Data Cleaning","Data Visualization"], project:{name:"Google Data Analytics capstone case study", stack:"SQL · spreadsheets · Tableau/R", bullet:"Analyzed [dataset] to answer [business question]; recommended [action]"}},
  {id:"pl300", label:"Passed Microsoft PL-300 (Power BI Data Analyst)", family:"business", license:{name:"Microsoft Certified: Power BI Data Analyst Associate (PL-300)", issuer:"Microsoft", expiresYears:1}, skills:["Microsoft Power BI","DAX","Power Query","Data Modeling"]},
  {id:"capm", label:"Passed PMI CAPM", family:"business", license:{name:"Certified Associate in Project Management (CAPM)", issuer:"Project Management Institute", expiresYears:3}, skills:["Project Management","Agile","Scheduling","Stakeholder Management"]},
  {id:"pmp", label:"Passed PMI PMP", family:"business", license:{name:"Project Management Professional (PMP)", issuer:"Project Management Institute", expiresYears:3}, skills:["Project Management","Risk Management","Budgeting","Agile & Hybrid Delivery"]},
  {id:"googleux", label:"Finished Google UX Design Certificate", family:"creative", license:{name:"Google UX Design Professional Certificate", issuer:"Google via Coursera"}, skills:["UX Design","Wireframing","Prototyping","Figma","Usability Testing"], project:{name:"UX case study: [app name]", stack:"Figma · usability testing", bullet:"Designed and tested [#]-screen prototype with [#] users; fixed [#] usability issues"}},
  {id:"adobevd", label:"Passed Adobe Certified Professional: Visual Design", family:"creative", license:{name:"Adobe Certified Professional: Visual Design", issuer:"Adobe / Certiport"}, skills:["Adobe Photoshop","Adobe Illustrator","Adobe InDesign","Visual Design"]},
  {id:"nclex", label:"Passed NCLEX-RN and received RN license", family:"healthcare", license:{name:"Registered Nurse (RN) License", issuer:"[State] Board of Nursing", idHint:"License no.", expiresYears:2}, skills:["Patient Assessment","Medication Administration","Care Planning","Patient Education"], note:"Add the license number from your board's public lookup."},
  {id:"bls", label:"Completed BLS for Healthcare Providers", family:"healthcare", license:{name:"Basic Life Support (BLS) for Healthcare Providers", issuer:"American Heart Association", expiresYears:2}, skills:["Basic Life Support (BLS)","CPR"]},
  {id:"acls", label:"Completed ACLS", family:"healthcare", license:{name:"Advanced Cardiovascular Life Support (ACLS)", issuer:"American Heart Association", expiresYears:2}, skills:["ACLS","Code Response","Cardiac Rhythm Interpretation"]},
  {id:"cna", label:"Passed state CNA exam", family:"healthcare", license:{name:"Certified Nursing Assistant (CNA)", issuer:"[State] Nurse Aide Registry", idHint:"Registry no.", expiresYears:2}, skills:["Activities of Daily Living (ADLs)","Vital Signs","Patient Safety","Infection Control"]},
  {id:"clinicals", label:"Logged a clinical rotation", family:"healthcare", extra:{heading:"Clinical Rotations", item:"[Facility], [Unit]: [#] hrs ([Course]; [Term])"}, skills:[]},
  {id:"osha10", label:"Completed OSHA 10 Construction", family:"trades", license:{name:"OSHA 10-Hour Construction", issuer:"OSHA Outreach Training Program", idHint:"Card no."}, skills:["Jobsite Safety","Hazard Recognition","OSHA Standards"]},
  {id:"osha30", label:"Completed OSHA 30 Construction", family:"trades", license:{name:"OSHA 30-Hour Construction", issuer:"OSHA Outreach Training Program", idHint:"Card no."}, skills:["Jobsite Safety","OSHA Standards","Safety Leadership"]},
  {id:"apprhours", label:"Logged apprenticeship hours", family:"trades", extra:{heading:"Apprenticeship Hours", item:"[Type of work]: [#] supervised OJT hrs (total [#] of [required #])"}, skills:[]},
  {id:"journeyman", label:"Passed journeyman electrician exam / license", family:"trades", license:{name:"Journeyman Electrician License", issuer:"[State licensing agency]", idHint:"License no.", expiresYears:1}, skills:["National Electrical Code (NEC)","Electrical Installation","Troubleshooting","Blueprint Reading"]},
  {id:"epa608", label:"Passed EPA Section 608 (HVAC)", family:"trades", license:{name:"EPA Section 608 Technician Certification: [Type I/II/III/Universal]", issuer:"U.S. EPA-approved certifying organization"}, skills:["Refrigerant Handling","HVAC Systems","EPA 608"]},
  {id:"cdla", label:"Earned Class A CDL", family:"transport", license:{name:"Commercial Driver's License: Class A", issuer:"[State] DMV / Dept. of Safety", idHint:"Endorsements:", expiresYears:5}, skills:["Class A CDL","Pre-Trip Inspections","Hours of Service (HOS)","Defensive Driving","ELD"]},
  {id:"hazmat", label:"Added Hazmat endorsement", family:"transport", license:{name:"Hazardous Materials (H) Endorsement + TSA Threat Assessment", issuer:"[State] DMV / TSA", expiresYears:5}, skills:["Hazmat Transportation","Placarding","Shipping Papers"]},
  {id:"forklift", label:"Forklift operator certification", family:"transport", license:{name:"Powered Industrial Truck (Forklift) Operator", issuer:"Employer-certified per OSHA 1910.178", expiresYears:3}, skills:["Forklift Operation","Warehouse Safety","Inventory Handling"]},
  {id:"praxis", label:"Passed Praxis / state teacher exam", family:"education", license:{name:"[State] Educator License: [Area, Grade Band]", issuer:"[State] Department of Education", idHint:"License no."}, skills:["Lesson Planning","Classroom Management","Differentiated Instruction","Assessment"]},
  {id:"studentteach", label:"Completed student teaching", family:"education", experience:{company:"[School], [District]", title:"Student Teacher, [Grade/Subject]", bullets:["Planned and taught [#] standards-aligned lessons for [#] students in [grade/subject]","Assessed student learning with [assessment] and adjusted instruction for [groups]"]}, skills:["Lesson Planning","Classroom Management"]},
  {id:"relicense", label:"Passed state real estate exam", family:"sales", license:{name:"Real Estate Sales Associate/Salesperson License", issuer:"[State] real estate commission", idHint:"License no.", expiresYears:2}, skills:["Buyer Representation","Listing Presentations","Contract Negotiation","Fair Housing"]},
  {id:"solidity", label:"Finished a Solidity / smart-contract course", family:"tech", license:{name:"[Course name] (completed)", issuer:"[Provider]"}, skills:["Solidity","Smart Contracts","Foundry","EVM"], project:{name:"[Smart contract project]", stack:"Solidity · Foundry", bullet:"Built and tested [contract] with [#] unit/fuzz tests and [%] coverage"}},
  {id:"portfolio", label:"Published a portfolio project", family:"any", project:{name:"[Project name]", stack:"[Tools]", bullet:"[Built/Designed/Analyzed] [what] for [who], resulting in [outcome]"}, skills:[]},
  {id:"course", label:"Completed any course on my roadmap", family:"any", license:{name:"[Course title]", issuer:"[Provider]"}, skills:[]}
];

/* Weak / risky phrases, flagged in bullets & summaries */
SR_LIB.weak = [
  {re:/\bresponsible for\b/i, tip:"Replace \"responsible for\" with what you actually did (Led, Managed, Built…)."},
  {re:/\bduties (included|include)\b/i, tip:"\"Duties included\" lists a job description. Show an accomplishment instead."},
  {re:/\b(helped|assisted) (with|in)\b/i, tip:"\"Helped with\" hides your role. Name your specific action."},
  {re:/\bworked on\b/i, tip:"\"Worked on\" is vague. Built? Fixed? Designed?"},
  {re:/\b(team player|hard[- ]working|detail[- ]oriented|results[- ]driven|go-getter|self-starter|proven track record|synergy)\b/i, tip:"Cliché. Prove the trait with a result instead."},
  {re:/\b(I|my|me)\b/, tip:"Resume bullets skip pronouns (Harvard MCS). Start with a verb."},
  {re:/\bvarious\b/i, tip:"\"Various\" says nothing. Give a number or name the things."},
  {re:/\betc\.?\b/i, tip:"Avoid \"etc.\" List the important items."}
];

SR_LIB.stop = new Set("a an and are as at be by for from has have in is it its of on or that the to was were will with you your we our this their they them who what when where which while also any all can may must should would could more most other such than then there these those into about over under per not no yes job role position candidate candidates ability able experience years year work working including include includes required preferred plus strong excellent skills skill knowledge using use new etc team teams company qualifications responsibilities duties apply applicants ideal opportunity equal employer benefits salary pay hour hours day days week".split(" "));
