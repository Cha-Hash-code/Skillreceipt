/* LinkedIn lets you tag skills on each Experience entry. These are the per-role skill tags for the fictional sample personas
   (used by the LinkedIn kit; resume output is unaffected). Key: persona id -> [companyIndex][roleIndex]. */
(function(){
  var M={
    rn:[[["Telemetry Monitoring","Cardiac Rhythm Interpretation","Charge Nurse","Sepsis Bundle Compliance","Preceptor"],["Patient Assessment","Medication Administration (BCMA)","Wound Care","Patient & Family Education","Discharge Planning"]],[["Patient Care","Vital Signs","Mobility Assistance","Patient Safety","PointClickCare"]]],
    electrician:[[["Conduit Bending (EMT, IMC, Rigid, PVC)","Load Calculations","NEC 2023","Crew Leadership","Material Takeoffs"],["Fire Alarm Rough-In","Conduit Bending (EMT, IMC, Rigid, PVC)","Blueprint Reading","OSHA Safety"]],[["Customer Service","Electrical Products","Inventory Management"]]],
    cdl:[[["Hazmat Transport","Liquid Bulk Loading/Unloading","Pre-Trip & Post-Trip Inspections (DVIR)","Route Planning","ELD / Hours of Service"]],[["Pre-Trip & Post-Trip Inspections (DVIR)","ELD / Hours of Service","Route Planning","Defensive Driving"]],[["Forklift Operation","Inventory Control","Warehouse Safety","RF Scanning"]]],
    teacher:[[["Structured Literacy / Science of Reading","Small-Group Guided Reading","Multi-Tiered System of Supports (MTSS)","Classroom Management (PBIS)","Team Leadership"],["Classroom Management (PBIS)","Google Classroom","Lesson Planning","Parent Communication"]],[["Structured Literacy / Science of Reading","Tutoring","English Language Learners (ELL)"]]],
    realestate:[[["Buyer Representation","Transaction Management","First-Time Homebuyer Programs","Negotiation","Social Media & Video Marketing"]],[["Team Leadership","Customer Experience","Revenue Management","Staff Training"],["Customer Service","Bilingual Communication (English/Spanish)","Upselling"]]],
    aieng:[[["Retrieval-Augmented Generation (RAG)","LLM Evaluation","MLOps","Team Leadership","A/B Testing"],["PyTorch","Feature Stores","Model Deployment","Python"]],[["Python","Go","AWS","Distributed Systems","SQL"]]],
    designer:[[["Brand Identity","Campaign Design","Packaging Design","Art Direction","Figma"]],[["Campaign Design","Adobe Creative Cloud","Social Media Creative","Client Presentations"]],[["Logo Design","Brand Identity","Client Management"]]],
    web3:[[["Solidity","Smart Contract Security","Foundry","Fuzz & Invariant Testing","Layer 2 (Arbitrum, Optimism, Base)"]],[["Smart Contract Auditing","Code Review","Vulnerability Research"]],[["TypeScript","Node.js","PostgreSQL","Payments APIs"]]],
    changer:[[["Technical Support","Ticketing (ServiceNow)","Active Directory","Endpoint Troubleshooting","Documentation"]],[["Incident Response","Loss Prevention","Team Leadership","Risk Assessment","Policy Compliance"],["Cash Handling & Audits","Inventory Control","Staff Training"]]],
    analyst:[[["SQL","Power BI","Python","Data Cleaning","Stakeholder Reporting"]],[["Team Leadership","Scheduling","Inventory Management","Customer Service"]]]
  };
  (window.SR_PERSONAS||[]).forEach(function(p){ var m=M[p.id]; if(!m) return; (p.experience||[]).forEach(function(c,ci){ (c.roles||[]).forEach(function(r,ri){ if(m[ci]&&m[ci][ri]) r.liSkills=m[ci][ri]; }); }); });
})();
