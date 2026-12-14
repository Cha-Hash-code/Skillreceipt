/* SkillReceipt sample personas, part A. FICTIONAL people, employers, IDs and numbers.
   {{...}} marks a sample metric. The UI highlights it and labels it "sample". */
var SR_PERSONAS = window.SR_PERSONAS = window.SR_PERSONAS || [];

SR_PERSONAS.push({
  id: "rn", family: "healthcare", label: "Registered Nurse", emoji: "🩺", stage: "4 years experienced",
  layout: "classic",
  name: "Alana Whitfield", credentials: "BSN, RN, PCCN",
  title: "Registered Nurse | Medical-Surgical & Telemetry",
  location: "Columbus, OH", phone: "(614) 555-0142", email: "alana.whitfield@example.com",
  linkedin: "linkedin.com/in/alana-whitfield-rn", links: [],
  summary: "Registered Nurse with 4+ years of medical-surgical and telemetry experience on a 32-bed progressive care unit in a Level II trauma center. Manages 5–6 patient assignments, rotates as charge nurse, and precepts new graduates. Led the unit falls-prevention bundle that cut patient falls {{38%}} in 12 months. PCCN, ACLS and BLS certified; Epic super-user.",
  skills: ["Patient Assessment","Telemetry Monitoring","Cardiac Rhythm Interpretation","Medication Administration (BCMA)","IV Therapy & Central Line Care","Wound Care","Sepsis Bundle Compliance","Fall Prevention","Patient & Family Education","Discharge Planning","Care Coordination","Charge Nurse","Preceptor","Rapid Response","Infection Control","Epic EHR","Evidence-Based Practice","Interdisciplinary Collaboration"],
  licenses: [
    {name:"Registered Nurse (RN), Multistate License", issuer:"Ohio Board of Nursing", id:"RN.000000 (sample)", issued:"Jun 2022", expires:"Oct 2027"},
    {name:"Progressive Care Certified Nurse (PCCN)", issuer:"AACN Certification Corporation", id:"0000000 (sample)", issued:"Mar 2025", expires:"Mar 2028"},
    {name:"Advanced Cardiovascular Life Support (ACLS)", issuer:"American Heart Association", id:"", issued:"Feb 2025", expires:"Feb 2027"},
    {name:"Basic Life Support (BLS) for Healthcare Providers", issuer:"American Heart Association", id:"", issued:"Feb 2025", expires:"Feb 2027"},
    {name:"NIH Stroke Scale (NIHSS)", issuer:"American Heart Association / ASA", id:"", issued:"Aug 2025", expires:"Aug 2027"}
  ],
  experience: [
    {company:"Riverbend Regional Medical Center", location:"Columbus, OH", dates:"Jun 2022 – Present",
     li:"I care for adults recovering from cardiac, surgical and medical admissions on a 32-bed progressive care and telemetry unit. Most days I run a 5–6 patient assignment; several shifts a month I'm charge nurse for a team of 9.",
     roles:[
      {title:"Registered Nurse II, Progressive Care / Telemetry (Charge Rotation)", dates:"Jan 2024 – Present", bullets:[
        "Deliver care to 5–6 telemetry and post-procedure patients per 12-hour shift, interpreting cardiac rhythms and escalating changes through rapid response {{14}} times with zero missed escalations on audit",
        "Lead charge-nurse shifts {{6}}×/month for a team of {{9}} RNs and {{4}} PCTs: balance acuity-based assignments, coordinate {{20+}} admissions/discharges and resolve bed-flow delays with the house supervisor",
        "Cut unit patient falls {{38%}} in 12 months by co-leading the falls-prevention bundle (hourly rounding scripts, bed-alarm checks, yellow-sock signage) adopted by {{3}} sister units",
        "Raised 3-hour sepsis bundle compliance from {{71%}} to {{93%}} by building a lactate/blood-culture timing checklist into shift huddles",
        "Precept {{11}} new-graduate RNs through a 12-week residency; all {{11}} completed orientation on schedule and {{10}} remain on the unit after 1 year",
        "Serve as Epic super-user during the 2025 upgrade, training {{45}} staff on revised MAR and flowsheet workflows and fixing documentation errors in real time"
      ]},
      {title:"Registered Nurse I, Medical-Surgical", dates:"Jun 2022 – Dec 2023", bullets:[
        "Managed 5–6 medical-surgical patients per shift (post-op orthopedic, GI, diabetes, COPD), including wound vac, PICC and chest-tube care",
        "Taught insulin self-management and discharge medications using teach-back, contributing to a unit 30-day readmission rate {{2.1}} points below the hospital average",
        "Earned a {{94th}}-percentile HCAHPS nurse-communication score for the unit in Q3 2023 as a member of the patient-experience council",
        "Completed {{12}}-month nurse residency program and an evidence-based practice project on early mobility"
      ]}
    ]},
    {company:"Summit Care Senior Living", location:"Westerville, OH", dates:"Aug 2019 – May 2022",
     li:"Before nursing school graduation I worked as a State Tested Nursing Assistant, where I learned how much good basic care matters.",
     roles:[{title:"State Tested Nursing Assistant (STNA)", dates:"Aug 2019 – May 2022", bullets:[
        "Provided ADL support, vital signs and mobility assistance for {{12–14}} long-term care residents per shift",
        "Reported changes in condition to charge nurses, documenting intake/output and skin checks in PointClickCare",
        "Trained {{6}} new aides on safe-transfer and Hoyer-lift procedures"
     ]}]}
  ],
  projects: [
    {name:"Falls-Prevention Bundle (Unit Practice Council)", link:"", stack:"Quality improvement · PDSA cycles", bullets:["Designed audit tool and 6-week PDSA rollout; presented results at the hospital's nursing research day"]},
    {name:"Sepsis Huddle Checklist", link:"", stack:"Evidence-based practice", bullets:["One-page checklist adopted into the unit's standard huddle board"]}
  ],
  education: [
    {degree:"Bachelor of Science in Nursing (BSN)", school:"Lakeshore State University", location:"Columbus, OH", date:"May 2022", details:"Magna cum laude · Sigma Theta Tau member · 720 clinical hours"}
  ],
  tools: {"Clinical systems":"Epic (super-user), PointClickCare, Pyxis MedStation, Alaris IV pumps, Philips telemetry","Languages":"English (native), Spanish (conversational)"},
  volunteer: [{role:"Volunteer Nurse", org:"Franklin County Free Clinic (sample)", dates:"2023 – Present", bullet:"Run blood-pressure and A1c screening table at {{8}} community health fairs a year"}],
  awards: ["DAISY Award honoree, Riverbend Regional Medical Center ({{2025}})","Unit Employee of the Quarter, Q2 2024"],
  extra: [{heading:"Professional Affiliations", items:["Academy of Medical-Surgical Nurses (AMSN)","American Association of Critical-Care Nurses (AACN)"]}],
  order: ["summary","skills","licenses","experience","projects","education","tools","volunteer","awards","extra"],
  li: {
    target:"Registered Nurse (Progressive Care / Telemetry)", specialty:"Med-Surg & Telemetry", audience:"cardiac and post-surgical patients", outcome:"get home safely",
    proof:"Falls ↓{{38%}} on my unit", credential:"BSN, RN, PCCN", personality:"Calm in a rapid response", years:"4+ years",
    topSkills:["Telemetry Monitoring","Patient Assessment","Charge Nurse","Patient Education","Epic EHR"],
    featured:["Falls-prevention poster (PDF) from nursing research day","Ohio Board of Nursing license look-up link (eLicense Ohio)","PCCN certificate (image)","Short post: 5 things I teach every new grad on day one"],
    banner:{line:"Safe hands. Clear heads. Better discharges.", keys:["Telemetry","Charge RN","Preceptor"]},
    about:`I'm the nurse you want on the unit when the monitor alarms at 3 a.m.: steady, fast, and already halfway to the bedside.

For 4+ years I've cared for adults on a 32-bed progressive care and telemetry unit at a Level II trauma center. Most shifts I run a 5–6 patient assignment of post-cardiac-cath, post-surgical and medically complex patients. Several times a month I'm the charge nurse, balancing acuity, admissions and a team of nine.

How I got here: I started as a nursing assistant in long-term care, where I learned that basic care like turning, hydration and listening prevents a lot of emergencies. That mindset followed me into nursing school and onto the floor.

What I've been proud of lately:
• Co-led our falls-prevention bundle. Unit falls dropped {{38%}} in 12 months and three sister units adopted it.
• Built a sepsis huddle checklist that lifted 3-hour bundle compliance from {{71%}} to {{93%}}.
• Precepted {{11}} new-grad RNs. Every one finished orientation on time.
• Epic super-user during our 2025 upgrade, training {{45}} colleagues.
• DAISY Award honoree.

How I work: I chart as I go, I use teach-back for every discharge, and I escalate early. I would rather call a rapid response that turns out fine than wait on one that doesn't.

Outside the hospital I volunteer at free-clinic health fairs doing blood-pressure and A1c screening. I speak conversational Spanish and use it at the bedside every week.

What I'm learning now: I'm taking a 12-week cardiac critical-care course and shadowing in our CVICU once a month. I also read every rapid-response debrief on our unit, because the near-misses teach as much as the saves.

Credentials: RN (multistate license, Ohio), PCCN, ACLS, BLS, NIHSS.

Specialties: telemetry monitoring · cardiac rhythm interpretation · progressive care · sepsis recognition · fall prevention · wound and central-line care · discharge teaching · charge nurse · preceptor · Epic.

What's next: I'm building toward a cardiovascular ICU role and CCRN certification. If you lead a cardiac, step-down or ICU team, or you're a nurse who wants to compare notes on new-grad precepting, I'd love to connect.`
  }
});

SR_PERSONAS.push({
  id: "electrician", family: "trades", label: "Electrician: Apprentice → Journeyman", emoji: "⚡", stage: "Apprentice to licensed journeyman",
  layout: "classic",
  name: "Marcus Delgado", credentials: "",
  title: "Licensed Journeyman Electrician | Commercial & Industrial",
  location: "San Antonio, TX", phone: "(210) 555-0187", email: "marcus.delgado@example.com",
  linkedin: "linkedin.com/in/marcus-delgado-electrician", links: [],
  summary: "Texas-licensed Journeyman Electrician with 5 years in commercial and light-industrial construction, including a completed 4-year apprenticeship ({{8,000+}} OJT hours, {{576}} classroom hours). Installs and troubleshoots 120/208V and 277/480V three-phase systems, lays out conduit runs from blueprints, and has passed {{60+}} city inspections first time. OSHA 30 and NFPA 70E trained with zero recordable injuries.",
  skills: ["National Electrical Code (NEC 2023)","Three-Phase Power (120/208V, 277/480V)","Blueprint & Schematic Reading","Conduit Bending (EMT, IMC, Rigid, PVC)","Panelboard & Switchgear Installation","Motor Controls & VFDs","Troubleshooting & Testing","Lighting Controls","Fire Alarm Rough-In","EV Charger Installation","Grounding & Bonding","Load Calculations","Lockout/Tagout (LOTO)","Arc Flash Safety (NFPA 70E)","Apprentice Mentoring","Material Takeoffs"],
  licenses: [
    {name:"Journeyman Electrician License", issuer:"Texas Department of Licensing and Regulation (TDLR)", id:"000000 (sample)", issued:"Jul 2025", expires:"Jul 2026 (renews annually)"},
    {name:"OSHA 30-Hour Construction", issuer:"OSHA Outreach Training Program", id:"Card no. 00-000000000 (sample)", issued:"Mar 2024", expires:""},
    {name:"NFPA 70E Electrical Safety in the Workplace", issuer:"Authorized training provider (sample)", id:"", issued:"Jan 2025", expires:"Jan 2028"},
    {name:"Aerial & Scissor Lift (MEWP) Operator", issuer:"Employer-certified to ANSI A92", id:"", issued:"Apr 2023", expires:"Apr 2026"},
    {name:"First Aid / CPR / AED", issuer:"American Red Cross", id:"", issued:"Feb 2025", expires:"Feb 2027"}
  ],
  experience: [
    {company:"Bluebonnet Electrical Contractors", location:"San Antonio, TX", dates:"Jun 2021 – Present",
     li:"I joined Bluebonnet as a first-year apprentice and now run small crews as a licensed journeyman on commercial tenant finish-outs, schools and light-industrial jobs.",
     roles:[
      {title:"Journeyman Electrician", dates:"Jul 2025 – Present", bullets:[
        "Lead {{2–3}}-person crews on commercial tenant finish-outs up to {{18,000}} sq ft, laying out branch circuits, lighting and receptacles from stamped drawings",
        "Installed {{14}} 277/480V panelboards and a {{1,200}}A switchboard for a K-8 school addition, finishing rough-in {{4}} days ahead of the GC schedule",
        "Troubleshoot VFD faults, motor starters and nuisance breaker trips with a Fluke 87V and megohmmeter, cutting repeat service calls on the facilities contract {{30%}}",
        "Installed and commissioned {{22}} Level 2 EV chargers including load calculations and dedicated feeders, all passing city inspection first time",
        "Mentor {{4}} apprentices on conduit bending, NEC lookups and LOTO; {{2}} advanced a pay level ahead of schedule",
        "Produce material takeoffs and RFIs for the foreman, reducing wire and fitting overage {{12%}} on 3 projects"
      ]},
      {title:"Electrical Apprentice (Years 1–4)", dates:"Jun 2021 – Jun 2025", bullets:[
        "Logged {{8,240}} supervised OJT hours: commercial {{4,300}}, industrial {{1,900}}, residential {{1,400}}, service/maintenance {{640}}",
        "Bent and installed {{10,000+}} ft of EMT, IMC and rigid conduit, including offsets, kicks and 3-point saddles to spec",
        "Pulled and terminated feeders up to {{500}} kcmil; roughed in fire-alarm and low-voltage systems on {{6}} projects",
        "Passed every apprenticeship-level exam and the Texas Journeyman exam on the first attempt"
      ]}
    ]},
    {company:"Alamo Home & Hardware (sample)", location:"San Antonio, TX", dates:"Mar 2019 – May 2021",
     li:"My first job was helping contractors find the right parts, and it's why I chose the trade.",
     roles:[{title:"Electrical Department Associate", dates:"Mar 2019 – May 2021", bullets:[
       "Advised {{40+}} contractors and homeowners a day on breakers, wire gauge and fittings, and kept the department's inventory accurate",
       "Rebuilt the department's bin-location system, cutting time to fill a contractor pick list from {{25}} to {{10}} minutes"
     ]}]}
  ],
  projects: [],
  education: [
    {degree:"Electrical Apprenticeship: 4-Year Program (576 classroom hours)", school:"Gulf Coast Electrical Training Alliance (sample)", location:"San Antonio, TX", date:"Jun 2025", details:"Coursework: NEC, motor controls, PLC basics, fire alarm, blueprint reading"},
    {degree:"High School Diploma", school:"Southside High School (sample)", location:"San Antonio, TX", date:"May 2018", details:"Career & technical education: construction technology"}
  ],
  tools: {"Test equipment":"Fluke 87V, Fluke 1587 insulation tester, clamp meters, circuit tracers","Equipment":"Greenlee hydraulic benders, cable pullers, Milwaukee Force Logic, scissor/boom lifts","Software":"Procore (daily logs), Bluebeam Revu (plan markup)","Languages":"English and Spanish (fluent)"},
  volunteer: [{role:"Volunteer Electrician", org:"Habitat for Humanity build (sample)", dates:"2023 – Present", bullet:"Rough-in and trim-out on {{3}} affordable homes under a licensed master"}],
  awards: ["Apprentice of the Year: Bluebonnet Electrical ({{2024}})","Zero recordable injuries, 5 consecutive years"],
  extra: [{heading:"Apprenticeship Hours (verified by employer log)", items:["Commercial: {{4,300}} hrs","Industrial: {{1,900}} hrs","Residential: {{1,400}} hrs","Service & maintenance: {{640}} hrs","Total OJT: {{8,240}} hrs · Classroom: {{576}} hrs"]}],
  order: ["summary","licenses","skills","experience","extra","education","tools","volunteer","awards"],
  li: {
    target:"Journeyman Electrician", specialty:"Commercial & Industrial", audience:"GCs and facility teams", outcome:"pass inspection the first time",
    proof:"{{60+}} first-time inspection passes", credential:"TX Journeyman License", personality:"Clean conduit, clean records", years:"5 years",
    topSkills:["National Electrical Code (NEC)","Conduit Bending","Troubleshooting","Three-Phase Power","Blueprint Reading"],
    featured:["Photo set: conduit rack and panel work (no client-identifying info)","TDLR license look-up link","Before/after photos of an EV-charger install with load calc summary","OSHA 30 card (image)"],
    banner:{line:"Built to code. Finished on schedule.", keys:["NEC 2023","480V 3-Phase","EV Chargers"]},
    about:`If the drawings say it, I can build it. If the drawings are wrong, I'll catch it before it costs you a day.

I'm a Texas-licensed Journeyman Electrician working on commercial tenant finish-outs, schools and light-industrial jobs around San Antonio. I came up through a 4-year apprenticeship with more than 8,000 logged OJT hours across commercial, industrial, residential and service work, and I passed the journeyman exam on my first try.

Why the trade: my first job was in a hardware store's electrical aisle, helping contractors find parts. I kept asking how the parts went together. A foreman finally told me to apply for an apprenticeship, and that was the best advice I've ever taken.

What I bring to a crew:
• Three-phase work from 120/208V to 277/480V: panelboards, switchboards, feeders up to 500 kcmil
• Clean conduit: EMT, IMC, rigid and PVC, bent to spec, with 10,000+ ft installed
• Troubleshooting VFDs, motor starters and nuisance trips. On one facilities contract we cut repeat service calls {{30%}}.
• EV charging: {{22}} Level 2 chargers with load calcs, all passing inspection the first time
• {{60+}} first-time city inspection passes
• Safety: OSHA 30, NFPA 70E, LOTO, and zero recordable injuries in 5 years

How I work: I read the whole set before I pull wire, I write RFIs early, and I keep my takeoffs tight. On three projects that cut material overage {{12%}}. I also mentor apprentices, because somebody took the time with me.

What I'm working on now: code-update classes for NEC 2026, more PLC and controls work, and the business side of the trade (estimating, permitting, scheduling) so I'm ready to run larger jobs.

Bilingual in English and Spanish, which helps on mixed crews and with customers.

Specialties: NEC 2023 · commercial electrical · industrial maintenance · three-phase power · motor controls · VFDs · fire-alarm rough-in · EV charger installation · blueprint reading · Bluebeam · Procore.

What's next: I'm logging hours toward my Texas Master Electrician license and want to grow into a foreman role. GCs, project managers and contractors looking for a reliable journeyman, or apprentices with questions about getting started, feel free to message me.`
  }
});

SR_PERSONAS.push({
  id: "cdl", family: "transport", label: "CDL Truck Driver (Class A)", emoji: "🚛", stage: "7 years, regional tanker",
  layout: "classic",
  name: "Terrence Holloway", credentials: "",
  title: "Class A CDL Driver | Regional Tanker & Hazmat",
  location: "Memphis, TN", phone: "(901) 555-0123", email: "t.holloway@example.com",
  linkedin: "linkedin.com/in/terrence-holloway-cdl", links: [],
  summary: "Class A CDL driver with 7 years and {{640,000+}} accident-free miles across OTR dry van and regional liquid-bulk tanker. Hazmat + Tanker (X), Doubles/Triples (T) endorsements, TWIC card and clean MVR. {{98.7%}} on-time delivery and {{16}} consecutive clean DOT roadside inspections. Fluent with ELDs, pre-trip/post-trip DVIR and hazmat placarding and shipping papers.",
  skills: ["Class A CDL","Hazmat Endorsement","Tanker Endorsement","Liquid Bulk Loading/Unloading","Pre-Trip & Post-Trip Inspections (DVIR)","Hours of Service (HOS) Compliance","Electronic Logging Devices (ELD)","Defensive Driving","Route Planning","Load Securement","Hazmat Placarding & Shipping Papers","Customer Delivery Service","Winter & Mountain Driving","DOT / FMCSA Regulations"],
  licenses: [
    {name:"Commercial Driver's License: Class A", issuer:"Tennessee Department of Safety", id:"Endorsements: X (Hazmat + Tanker), T (Doubles/Triples)", issued:"Apr 2019", expires:"Apr 2027"},
    {name:"DOT Medical Examiner's Certificate", issuer:"FMCSA National Registry examiner", id:"", issued:"Aug 2025", expires:"Aug 2027"},
    {name:"Transportation Worker Identification Credential (TWIC)", issuer:"TSA", id:"", issued:"Jan 2023", expires:"Jan 2028"},
    {name:"Hazmat Security Threat Assessment", issuer:"TSA", id:"", issued:"Mar 2024", expires:"Mar 2029"},
    {name:"Smith System Defensive Driving", issuer:"Employer training (sample)", id:"", issued:"May 2022", expires:""}
  ],
  experience: [
    {company:"Riverline Freight & Tank Lines (sample)", location:"Memphis, TN", dates:"May 2022 – Present",
     li:"I run regional liquid-bulk tanker routes, mostly food-grade and chemical loads, across TN, MS, AR and AL, and I'm home most weekends.",
     roles:[{title:"Regional Tanker Driver: Hazmat", dates:"May 2022 – Present", bullets:[
       "Haul liquid-bulk chemical and food-grade loads across {{4}} states, logging {{95,000}} miles a year with zero preventable accidents",
       "Hold {{98.7%}} on-time delivery across {{1,100+}} deliveries by planning around HOS limits, weather and plant receiving windows",
       "Pass {{16}} consecutive DOT roadside inspections with no violations through documented pre-trip, en-route and post-trip DVIRs",
       "Load and unload at {{30+}} shipper and receiver sites, following site-specific PPE, grounding and vapor-recovery procedures with zero spills",
       "Train {{5}} new tanker drivers on surge control, hose handling and hazmat paperwork during 2-week ride-alongs",
       "Cut idle time {{18%}} by planning fuel and rest stops in the ELD, saving about {{$4,200}} in fuel per truck per year"
     ]}]},
    {company:"Crossroads Carriers (sample)", location:"Southaven, MS", dates:"Jun 2019 – Apr 2022",
     li:"Out of CDL school I ran OTR dry van in 48 states for almost three years, which taught me trip planning and patience.",
     roles:[{title:"OTR Dry Van Driver", dates:"Jun 2019 – Apr 2022", bullets:[
       "Drove {{340,000+}} miles OTR in {{48}} states with zero preventable accidents and zero cargo claims",
       "Maintained an average {{2,600}} miles/week while staying fully HOS-compliant on ELD",
       "Earned fleet fuel-efficiency recognition {{4}} quarters by managing speed, idle and cruise settings",
       "Handled drop-and-hook and live loads for retail distribution centers with appointment compliance above {{97%}}"
     ]}]},
    {company:"Midsouth Distribution Center (sample)", location:"Memphis, TN", dates:"2016 – 2019",
     li:"", roles:[{title:"Warehouse Associate / Forklift Operator", dates:"2016 – 2019", bullets:[
       "Loaded {{20+}} trailers a shift using sit-down and reach forklifts with {{99.8%}} pick accuracy",
       "Trained and certified {{8}} new associates as forklift operators"
     ]}]}
  ],
  projects: [],
  education: [
    {degree:"Commercial Driver Training: Class A (160 hours, ELDT-compliant)", school:"Delta Professional Driving School (sample)", location:"Memphis, TN", date:"Apr 2019", details:"Entry-Level Driver Training (FMCSA Training Provider Registry)"},
    {degree:"High School Diploma", school:"Whitehaven High School (sample)", location:"Memphis, TN", date:"May 2016", details:""}
  ],
  tools: {"ELD / telematics":"Motive (KeepTruckin), Samsara, Omnitracs","Navigation":"Rand McNally TND, Trucker Path","Equipment":"Peterbilt 579, Freightliner Cascadia; stainless and DOT-407 tank trailers; 53' dry van"},
  volunteer: [{role:"Volunteer Driver", org:"Mid-South Food Bank route (sample)", dates:"2021 – Present", bullet:"Deliver donated loads to {{6}} pantry sites on weekends {{once a month}}"}],
  awards: ["1 Million Safe Miles track: {{640,000}} accident-free miles to date","Driver of the Quarter: Riverline (Q1 2024)"],
  extra: [{heading:"Driving Record", items:["Clean MVR (no moving violations, 5+ years)","Clean PSP / CSA record","{{16}} consecutive clean DOT roadside inspections"]}],
  order: ["summary","licenses","skills","experience","extra","education","tools","awards","volunteer"],
  li: {
    target:"Class A CDL Driver", specialty:"Regional Tanker & Hazmat", audience:"shippers and fleet managers", outcome:"get every load delivered safely and on time",
    proof:"{{640K}} accident-free miles", credential:"CDL-A · X & T endorsements · TWIC", personality:"Safety first, every mile", years:"7 years",
    topSkills:["Hazmat Transportation","Tanker Operations","DOT Compliance","Pre-Trip Inspections","Electronic Logging Devices (ELD)"],
    featured:["Photo: clean inspection report (personal details redacted)","Safe-miles award (image)","Short post: my pre-trip checklist for tanker surge","Link to an FMCSA Hours of Service overview I share with new drivers"],
    banner:{line:"Safe miles. On-time loads. Clean inspections.", keys:["CDL-A","Hazmat + Tanker","TWIC"]},
    about:`{{640,000}} miles and zero preventable accidents. That's the number I'm proudest of, because it means every load and every person around my truck got where they were going.

I'm a Class A CDL driver with Hazmat + Tanker (X) and Doubles/Triples (T) endorsements, a TWIC card, and a clean MVR. For the last few years I've run regional liquid-bulk tanker routes, chemical and food-grade, across Tennessee, Mississippi, Arkansas and Alabama. Before that I spent almost three years OTR dry van in 48 states.

My path: I started on a warehouse dock loading trailers. Watching drivers come and go, I decided I wanted the other side of the dock door. I went through a 160-hour ELDT-compliant CDL program and never looked back.

What dispatchers and safety managers can count on:
• {{98.7%}} on-time across {{1,100+}} deliveries
• {{16}} DOT roadside inspections in a row with no violations
• Zero spills at {{30+}} shipper and receiver sites, following each site's PPE, grounding and vapor-recovery rules
• About {{18%}} less idle time from planning fuel and rest stops in the ELD
• Trained {{5}} new tanker drivers on surge, hoses and hazmat paperwork

How I drive: thorough pre-trips, honest logs, and calling dispatch early when weather or a plant delay is going to change the plan. I'd rather make one extra call than miss an appointment window without warning.

Equipment I'm comfortable in: Peterbilt 579 and Freightliner Cascadia tractors, stainless and DOT-407 tank trailers, 53' dry vans, plus sit-down and reach forklifts from my warehouse days. ELDs: Motive, Samsara and Omnitracs.

Off the road I volunteer a weekend a month driving donated loads for a local food bank.

Specialties: Class A CDL · hazmat transportation · liquid bulk tanker · DOT/FMCSA compliance · hours of service · ELD (Motive, Samsara, Omnitracs) · pre-trip/DVIR · load securement · defensive driving · winter and mountain driving.

What I'm looking for: a regional or dedicated tanker or hazmat lane, home weekly, with a carrier that takes safety as seriously as I do. Recruiters and safety managers can reach me here.`
  }
});

SR_PERSONAS.push({
  id: "teacher", family: "education", label: "Elementary School Teacher", emoji: "🍎", stage: "6 years, grades 2–4",
  layout: "classic",
  name: "Priya Raman", credentials: "M.Ed.",
  title: "Elementary Teacher (Grades 2–4) | Literacy & STEM",
  location: "Charlotte, NC", phone: "(704) 555-0168", email: "priya.raman@example.com",
  linkedin: "linkedin.com/in/priya-raman-teaches", links: [{label:"Teaching portfolio", url:"priyaraman-teaches.example.com"}],
  summary: "North Carolina-licensed elementary teacher with 6 years in grades 2–4 at Title I schools. Uses structured literacy (LETRS-trained), small-group instruction and data-driven MTSS to grow readers: {{78%}} of students met or exceeded typical growth on i-Ready reading in 2024–25 (school: {{61%}}). Grade-level chair, STEM club founder, and ESL add-on licensed.",
  skills: ["Structured Literacy / Science of Reading","Differentiated Instruction","Small-Group Guided Reading","Multi-Tiered System of Supports (MTSS)","Formative & Summative Assessment","Data-Driven Instruction","Classroom Management (PBIS)","IEP & 504 Plan Implementation","English Language Learners (ELL)","Standards-Aligned Lesson Planning","Family Engagement","Project-Based STEM","Social-Emotional Learning (SEL)","Google Classroom"],
  licenses: [
    {name:"Professional Educator's License: Elementary Education (K-6)", issuer:"North Carolina Department of Public Instruction", id:"License no. 0000000 (sample)", issued:"Jul 2020", expires:"Jun 2030"},
    {name:"Add-on License: English as a Second Language (K-12)", issuer:"NC Department of Public Instruction", id:"", issued:"Jun 2024", expires:"Jun 2030"},
    {name:"LETRS (Language Essentials for Teachers of Reading and Spelling): Volumes 1 & 2", issuer:"Lexia", id:"", issued:"May 2023", expires:""},
    {name:"Google Certified Educator: Level 1", issuer:"Google for Education", id:"", issued:"Aug 2022", expires:"Aug 2025 (renewal in progress)"}
  ],
  experience: [
    {company:"Maplewood Elementary School, Pinecrest Unified Schools (sample)", location:"Charlotte, NC", dates:"Aug 2020 – Present",
     li:"I teach in a Title I school where most of my students are multilingual and many start the year below grade level. My job is to close that gap without losing the joy.",
     roles:[
      {title:"3rd Grade Teacher & Grade-Level Chair", dates:"Aug 2022 – Present", bullets:[
        "Teach all subjects to {{24–26}} third graders (about {{40%}} multilingual learners, {{4}} IEPs per year) using structured-literacy and workshop models",
        "Grew reading outcomes: {{78%}} of students met or exceeded typical i-Ready growth in 2024–25 versus {{61%}} schoolwide, by running data-driven guided-reading groups 4×/week",
        "Lead a 5-teacher grade-level team as chair: facilitate weekly PLCs, build common assessments and align pacing to NC Standard Course of Study",
        "Raised family conference attendance from {{58%}} to {{91%}} by offering flexible and virtual slots and translated invitations in {{3}} languages",
        "Co-plan with the ESL and EC teachers to implement IEP/504 accommodations and MTSS Tier 2 interventions, moving {{9}} students out of Tier 2 in one year",
        "Cut office referrals {{45%}} year over year with a PBIS classroom-economy system and morning SEL circles"
      ]},
      {title:"2nd Grade Teacher", dates:"Aug 2020 – Jun 2022", bullets:[
        "Taught {{22}} second graders in hybrid and in-person settings, building {{120+}} Google Classroom lessons reused by the grade-level team",
        "Brought {{68%}} of students to grade-level benchmark on end-of-year reading assessment after a {{31%}} start",
        "Mentored {{2}} student teachers from a partner university through a full semester of co-teaching"
      ]}
    ]},
    {company:"Charlotte After-School Learning Center (sample)", location:"Charlotte, NC", dates:"2018 – 2020",
     li:"", roles:[{title:"Literacy Tutor (part-time)", dates:"2018 – 2020", bullets:[
       "Tutored {{15}} K-3 students weekly in phonics and fluency; {{80%}} advanced at least one reading level per semester"
     ]}]}
  ],
  projects: [
    {name:"Maplewood STEM Club (founder)", link:"", stack:"Project-based learning · grant-funded", bullets:["Built a 30-student after-school club; won a {{$2,500}} local education foundation grant for robotics kits","Students presented engineering projects at the district STEM night to {{200+}} families"]},
    {name:"Schoolyard Garden Science Unit", link:"", stack:"Cross-curricular unit (science, math, writing)", bullets:["6-week unit adopted by all 3rd-grade classes; shared on the district curriculum hub"]}
  ],
  education: [
    {degree:"Master of Education (M.Ed.), Curriculum & Instruction: Literacy", school:"Carolina Piedmont University (sample)", location:"Charlotte, NC", date:"May 2024", details:"GPA 3.9"},
    {degree:"Bachelor of Science, Elementary Education", school:"Carolina Piedmont University (sample)", location:"Charlotte, NC", date:"May 2020", details:"Student teaching: 2nd grade, full semester, Title I school"}
  ],
  tools: {"Instructional tech":"Google Classroom, Seesaw, i-Ready, Amplify mCLASS, Nearpod, Canva for Education","Languages":"English, Tamil (fluent), Spanish (basic classroom)"},
  volunteer: [{role:"Reading Buddies Coordinator", org:"Public library summer program (sample)", dates:"2021 – Present", bullet:"Match {{30}} teen volunteers with early readers each summer"}],
  awards: ["Maplewood Elementary Teacher of the Year ({{2024–25}})","Local education foundation STEM grant: {{$2,500}} ({{2023}})"],
  extra: [],
  order: ["summary","licenses","skills","experience","projects","education","tools","awards","volunteer"],
  li: {
    target:"Elementary Teacher", specialty:"Literacy & STEM", audience:"multilingual young readers", outcome:"read with confidence",
    proof:"{{78%}} met i-Ready growth", credential:"NC Licensed · M.Ed. · ESL", personality:"Joyful, data-driven classroom", years:"6 years",
    topSkills:["Structured Literacy","Differentiated Instruction","Classroom Management","Data-Driven Instruction","English Language Learners"],
    featured:["Teaching portfolio site with a sample lesson video (student faces blurred, with permission)","STEM club photo story (permission on file)","Garden science unit plan (PDF)","Teacher of the Year announcement post"],
    banner:{line:"Every kid a reader. Every day a reason to come back.", keys:["Literacy","STEM","MTSS"]},
    about:`Most of my third graders walk in reading below grade level, and many are learning English at the same time. By June most of them have caught up, and they love coming to school.

I'm a North Carolina-licensed elementary teacher (K-6, plus an ESL add-on) with 6 years in grades 2–4 at a Title I school. I teach with structured literacy (I'm LETRS-trained), small-group guided reading, and a lot of hands-on STEM.

Why teaching: I was an English learner myself in elementary school. A second-grade teacher who stayed after school to read with me changed my life, and I've been trying to pay that forward ever since.

What the data says (sample results from my classroom):
• {{78%}} of my students met or exceeded typical i-Ready reading growth in 2024–25, compared with {{61%}} schoolwide.
• {{9}} students moved out of MTSS Tier 2 in one year.
• Family conference attendance rose from {{58%}} to {{91%}} after I added flexible times and invitations in three languages.
• Office referrals dropped {{45%}} after I started a PBIS classroom economy and morning SEL circles.

Beyond my classroom:
• Grade-level chair leading a 5-teacher PLC
• Founder of our 30-student STEM club, funded by a {{$2,500}} grant
• Mentor to student teachers
• Teacher of the Year, {{2024–25}}

What I'm learning now: my M.Ed. capstone was on vocabulary instruction for multilingual learners, and this year I'm piloting decodable-text book clubs with our reading specialist.

How I teach: I'm warm and I set high expectations, I plan backwards from standards, and I check for understanding constantly. If the data says a lesson didn't land, we reteach. No shame, just another way in.

Specialties: science of reading · structured literacy · guided reading · MTSS · differentiated instruction · ELL/ESL strategies · IEP and 504 implementation · PBIS · SEL · project-based STEM · Google Classroom · i-Ready.

What's next: I'm interested in literacy coach and instructional coach roles where I can help more teachers do this work. Principals, curriculum leaders and fellow teachers, I'd love to connect and swap ideas.`
  }
});
