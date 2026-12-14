/* SkillReceipt living resume builder: editor, live preview, strength meter, roadmap lines, bullet helper, job match. */
(function(){
  var E=SR.esc, R=SR.rich, I=SR.icon;
  var state = { id: SR.getCurrentId(), doc:null, layout:null, tab:"edit", open:{header:1}, proposal:null, approved:[] };
  var $ = function(s){ return document.querySelector(s); };

  /* ---------- verbs ---------- */
  var VERBS = new Set();
  Object.keys(SR_LIB.verbs).forEach(function(k){ SR_LIB.verbs[k].forEach(function(v){ VERBS.add(v.toLowerCase()); }); });
  Object.keys(SR_LIB.fieldVerbs).forEach(function(k){ SR_LIB.fieldVerbs[k].forEach(function(v){ VERBS.add(v.toLowerCase()); }); });
  var IRREG = "led lead built build taught teach ran run grew grow sold sell wrote write drove drive held hold brought bring cut set won win made make kept keep found met meet rebuilt rebuild hit drew draw gave give took take shipped ship co-led co-plan co-planned co-designed co-founded own owned earned earn pass passed serve served precept precepted haul hauled load loaded mentor mentored present presented produce produced resolve resolved raise raised deliver delivered install installed troubleshoot lay laid tutored tutor analyze analyzed bent bend pulled pull logged log maintained maintain".split(" ");
  IRREG.forEach(function(v){ VERBS.add(v); });
  function isVerb(w){
    w=String(w||"").toLowerCase().replace(/[^a-z\-]/g,""); if(!w) return false;
    if(VERBS.has(w)) return true;
    if(/^[a-z\-]{3,}ed$/.test(w)) return true;
    var b1=w.replace(/ed$/,""), b2=w.replace(/d$/,""), b3=w.replace(/ied$/,"y"), b4=w.replace(/([a-z])\1ed$/,"$1");
    return VERBS.has(b1)||VERBS.has(b2)||VERBS.has(b3)||VERBS.has(b4)||VERBS.has(w+"ed")||VERBS.has(w+"d");
  }
  function bulletFlags(b){
    var f=[], t=SR.plain(b).trim(); if(!t) return [{c:"warn",t:"Empty"}];
    var first=t.split(/\s+/)[0];
    f.push(isVerb(first)?{c:"ok",t:"Action verb"}:{c:"warn",t:"Start with an action verb"});
    f.push(/\d|\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|first|double|half)\b/i.test(t)?{c:"ok",t:"Has a number"}:{c:"warn",t:"Add a number (how many, how much, how fast)"});
    if(t.length<55) f.push({c:"warn",t:"Short: add scope or result"}); else if(t.length>230) f.push({c:"warn",t:"Long: trim to 1–2 lines"});
    if(/\[[^\]]+\]/.test(t)) f.push({c:"bad",t:"Fill or delete the [slots]"});
    SR_LIB.weak.forEach(function(w){ if(w.re.test(t)) f.push({c:"bad",t:w.tip}); });
    return f;
  }

  /* ---------- path helpers ---------- */
  function getP(o,p){ return p.split(".").reduce(function(a,k){ return a==null?a:a[k]; },o); }
  function setP(o,p,v){ var ks=p.split("."), last=ks.pop(), t=ks.reduce(function(a,k){ return a[k]; },o); t[last]=v; }

  /* ---------- open document ---------- */
  function open(id){
    var fresh=null; if(id==="new"){ fresh=SR.openDoc("new"); id="mine"; }
    state.id=id; SR.setCurrentId(id);
    state.doc = fresh || SR.openDoc(id);
    state.layout = state.doc.layout||"classic";
    state.approved=[]; state.proposal=null;
    SR.renderPersonaRow($("#personaRow"), id, open);
    var n=$("#sampleNotice");
    if(state.doc.isSample){ n.style.display=""; n.querySelector(".who").textContent=state.doc.name+", "+state.doc.label; } else n.style.display="none";
    renderEditor(); renderAll();
    $("#roleTarget") && fillRoleSelect();
  }

  /* ---------- editor ---------- */
  function inp(path,label,val,ph,cls){ return '<label class="fld '+(cls||"")+'"><span>'+E(label)+'</span><input type="text" data-path="'+path+'" value="'+E(val||"")+'" placeholder="'+E(ph||"")+'"></label>'; }
  function ta(path,label,val,ph,type,rows,counter){ return '<label class="fld"><span>'+E(label)+(counter?'<em data-count="'+path+'"></em>':"")+'</span><textarea data-path="'+path+'"'+(type?' data-type="'+type+'"':"")+' rows="'+(rows||3)+'" placeholder="'+E(ph||"")+'">'+E(val||"")+'</textarea></label>'; }
  function tools(path,i,len){ return '<span class="rt">'+(i>0?'<button class="iconbtn" title="Move up" data-act="up" data-path="'+path+'" data-i="'+i+'">'+I("up")+'</button>':"")+(i<len-1?'<button class="iconbtn" title="Move down" data-act="down" data-path="'+path+'" data-i="'+i+'">'+I("down")+'</button>':"")+'<button class="iconbtn" title="Remove" data-act="del" data-path="'+path+'" data-i="'+i+'">'+I("x")+'</button></span>'; }
  function acc(key,icon,title,meta,body){ return '<details class="acc" data-key="'+key+'"'+(state.open[key]?" open":"")+'><summary><span class="ic">'+I(icon)+'</span>'+E(title)+'<span class="meta">'+meta+'</span>'+I("chev","chev")+'</summary><div class="body">'+body+'</div></details>'; }
  function bulletsEd(path, arr){
    return (arr||[]).map(function(b,i){
      var p=path+"."+i;
      return '<div class="bul"><textarea data-path="'+p+'" rows="2">'+E(b)+'</textarea><div class="tools"><button class="iconbtn" title="Improve with the bullet helper" data-act="improve" data-path="'+p+'">'+I("wand")+'</button>'+(i>0?'<button class="iconbtn" title="Move up" data-act="up" data-path="'+path+'" data-i="'+i+'">'+I("up")+'</button>':"")+'<button class="iconbtn" title="Remove" data-act="del" data-path="'+path+'" data-i="'+i+'">'+I("x")+'</button></div><div class="flags" data-flags="'+p+'">'+flagsHTML(b)+'</div></div>';
    }).join("")+'<button class="btn xs ghost addrow" data-act="add" data-path="'+path+'" data-tpl="str">'+I("plus")+' Add bullet</button>';
  }
  function flagsHTML(b){ return bulletFlags(b).map(function(f){ return '<span class="flag '+f.c+'">'+E(f.t)+'</span>'; }).join(""); }

  function renderEditor(){
    var d=state.doc, h="";
    h+=acc("header","user","Header & contact", d.name?E(d.name):"empty",
      '<div class="grid2">'+inp("name","Full name",d.name,"First Last")+inp("credentials","Credentials (optional)",d.credentials,"BSN, RN · PMP")+'</div>'+
      inp("title","Target title | specialty (match the posting's wording)",d.title,"Registered Nurse | Telemetry")+
      '<div class="grid3">'+inp("location","City, State",d.location,"Columbus, OH")+inp("phone","Phone",d.phone,"(555) 555-0100")+inp("email","Email",d.email,"you@email.com")+'</div>'+
      inp("linkedin","LinkedIn URL",d.linkedin,"linkedin.com/in/your-name")+
      ta("links","Portfolio / GitHub / other links: one per line as Label | url",(d.links||[]).map(function(l){return l.label+" | "+l.url;}).join("\n"),"Portfolio | yoursite.com","links",2)+
      '<p class="help" style="margin-top:8px">No street address needed (Stanford Career Ed). Contact info stays in the body, not a document header, so ATS can read it (Jobscan).</p>');
    h+=acc("summary","doc","Professional summary", (d.summary||"").length+" chars",
      ta("summary","2–4 lines: title + years + specialty + 1–2 proof points + credential",d.summary,"Registered Nurse with 4+ years…",null,5,true)+'<div class="flags" data-flags="summary" style="margin-top:6px">'+summaryFlags(d.summary)+'</div>');
    h+=acc("skills","target","Core skills & keywords",(d.skills||[]).length+" skills",
      ta("skills","One per line. Use the posting's exact terms, with long form + acronym",(d.skills||[]).join("\n"),"Patient Assessment\nBasic Life Support (BLS)","lines",8,true)+'<p class="help" style="margin-top:6px">Aim for 12–24. Printed as one pipe-separated line, the ATS-safe format.</p>');
    h+=acc("licenses","award","Licenses & certifications",(d.licenses||[]).length+" items",
      (d.licenses||[]).map(function(l,i){ var p="licenses."+i; return '<div class="rep"><div class="rephead"><b>'+(E(SR.plain(l.name))||"New credential")+(l.self?' <span class="tag-self">self-reported</span>':"")+'</b>'+tools("licenses",i,d.licenses.length)+'</div>'+inp(p+".name","Name (spell out + acronym)",l.name)+'<div class="grid2">'+inp(p+".issuer","Issuer / board",l.issuer)+inp(p+".id","License / credential no.",l.id)+inp(p+".issued","Issued",l.issued,"Mar 2025")+inp(p+".expires","Expires",l.expires,"Mar 2028")+'</div></div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="licenses" data-tpl="lic">'+I("plus")+' Add credential</button>');
    if((d.skillGroups||[]).length || d.format==="hybrid") h+=acc("skillGroups","list","Skill groups (career-changer hybrid)",(d.skillGroups||[]).length+" groups",
      (d.skillGroups||[]).map(function(g,i){ var p="skillGroups."+i; return '<div class="rep"><div class="rephead"><b>'+E(g.heading||"Skill group")+'</b>'+tools("skillGroups",i,d.skillGroups.length)+'</div>'+inp(p+".heading","Group heading (a need from the target posting)",g.heading)+bulletsEd(p+".bullets",g.bullets)+'</div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="skillGroups" data-tpl="group">'+I("plus")+' Add skill group</button>');
    var nb=SR.allBullets(d).length;
    h+=acc("experience","bag","Experience",(d.experience||[]).length+" employers · "+nb+" bullets",
      '<p class="help">Most recent first. Current role: <b>4–6 bullets</b>; older roles: 3–4. Promotions go under one employer ("umbrella" format).</p>'+
      (d.experience||[]).map(function(c,i){ var p="experience."+i;
        return '<div class="rep"><div class="rephead"><b>'+(E(c.company)||"New employer")+'</b>'+tools("experience",i,d.experience.length)+'</div>'+
          '<div class="grid2">'+inp(p+".company","Employer",c.company)+inp(p+".location","City, State",c.location)+'</div>'+inp(p+".dates","Total dates at employer",c.dates,"Jun 2022 – Present")+
          (c.roles||[]).map(function(r,j){ var q=p+".roles."+j; return '<div class="rep"><div class="rephead"><b>'+(E(r.title)||"Role")+'</b>'+tools(p+".roles",j,c.roles.length)+'</div><div class="grid2">'+inp(q+".title","Job title",r.title)+inp(q+".dates","Dates in this role",r.dates)+'</div>'+bulletsEd(q+".bullets",r.bullets)+'</div>'; }).join("")+
          '<button class="btn xs gray addrow" data-act="add" data-path="'+p+'.roles" data-tpl="role">'+I("plus")+' Add role / promotion here</button></div>';
      }).join("")+'<button class="btn xs ghost addrow" data-act="add" data-path="experience" data-tpl="company">'+I("plus")+' Add employer</button>');
    h+=acc("projects","star","Projects",(d.projects||[]).length+" projects",
      (d.projects||[]).map(function(pj,i){ var p="projects."+i; return '<div class="rep"><div class="rephead"><b>'+(E(SR.plain(pj.name))||"Project")+'</b>'+tools("projects",i,d.projects.length)+'</div>'+inp(p+".name","Project name",pj.name)+'<div class="grid2">'+inp(p+".stack","Tools / type",pj.stack)+inp(p+".link","Link",pj.link)+'</div>'+ta(p+".bullets","Outcome bullets (one per line)",(pj.bullets||[]).join("\n"),"","lines",2)+'</div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="projects" data-tpl="project">'+I("plus")+' Add project</button>');
    h+=acc("education","cap","Education",(d.education||[]).length+" entries",
      (d.education||[]).map(function(e,i){ var p="education."+i; return '<div class="rep"><div class="rephead"><b>'+(E(e.degree)||"Degree / program")+'</b>'+tools("education",i,d.education.length)+'</div>'+inp(p+".degree","Degree or program (spelled out)",e.degree)+'<div class="grid3">'+inp(p+".school","School",e.school)+inp(p+".location","City, State",e.location)+inp(p+".date","Date",e.date)+'</div>'+inp(p+".details","Honors, GPA (3.0+), relevant coursework, clinical/practicum hours",e.details)+'</div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="education" data-tpl="edu">'+I("plus")+' Add education</button>');
    h+=acc("tools","tool","Tools & technical skills",Object.keys(d.tools||{}).length+" groups",
      ta("tools","One group per line, as Category: item, item, item",Object.keys(d.tools||{}).map(function(k){return k+": "+d.tools[k];}).join("\n"),"Clinical systems: Epic, Pyxis","kv",4));
    h+=acc("volunteer","heart","Volunteer",(d.volunteer||[]).length+" entries",
      (d.volunteer||[]).map(function(v,i){ var p="volunteer."+i; return '<div class="rep"><div class="rephead"><b>'+(E(v.role)||"Volunteer role")+'</b>'+tools("volunteer",i,d.volunteer.length)+'</div><div class="grid3">'+inp(p+".role","Role",v.role)+inp(p+".org","Organization",v.org)+inp(p+".dates","Dates",v.dates)+'</div>'+inp(p+".bullet","Impact line",v.bullet)+'</div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="volunteer" data-tpl="vol">'+I("plus")+' Add volunteer role</button>');
    h+=acc("awards","award","Awards & recognition",(d.awards||[]).length+" items",ta("awards","One per line",(d.awards||[]).join("\n"),"Employee of the Quarter, Q2 2025","lines",3));
    h+=acc("extra","list","Extra sections",(d.extra||[]).length+" sections",
      '<p class="help">Field-specific blocks recruiters look for: Clinical Rotations, Apprenticeship Hours, Driving Record, Production Snapshot, Languages, Affiliations, Clearance, Publications.</p>'+
      (d.extra||[]).map(function(x,i){ var p="extra."+i; return '<div class="rep"><div class="rephead"><b>'+(E(x.heading)||"Section")+'</b>'+tools("extra",i,d.extra.length)+'</div>'+inp(p+".heading","Heading",x.heading)+ta(p+".items","Items (one per line)",(x.items||[]).join("\n"),"","lines",3)+'</div>'; }).join("")+
      '<button class="btn xs ghost addrow" data-act="add" data-path="extra" data-tpl="extra">'+I("plus")+' Add section</button>');
    var all=Object.keys(SRR.SECTION_LABELS);
    h+=acc("order","list","Section order & visibility","",
      '<p class="help">Licensed fields (nursing, trades, CDL, teaching, real estate) put credentials right under the summary. New grads put Education higher.</p>'+
      d.order.map(function(k,i){ return '<div class="rephead" style="padding:4px 0;border-bottom:1px solid var(--mist)"><b style="font-weight:600">'+(i+1)+'. '+E(SRR.SECTION_LABELS[k]||k)+'</b>'+tools("order",i,d.order.length)+'</div>'; }).join("")+
      '<div class="chips" style="margin-top:10px">'+all.filter(function(k){return d.order.indexOf(k)<0;}).map(function(k){return '<button class="chip" data-act="showsec" data-k="'+k+'">+ '+E(SRR.SECTION_LABELS[k])+'</button>';}).join("")+'</div>');
    $("#pane-edit").innerHTML = '<div class="notice-mini">'+(d.isSample?'<div class="notice"><div class="inner info" style="margin:0 0 12px">'+I("eye")+'<div>You\'re editing a <b>fictional sample</b>. Changes here aren\'t saved. <button class="btn xs" data-act="adopt">Use this as my starting point</button></div></div></div>':"")+'</div>'+h;
    updateCounters();
  }
  function summaryFlags(s){
    var t=SR.plain(s||""), f=[];
    if(!t) return '<span class="flag warn">Add a 2–4 line summary: recruiters read the top third first</span>';
    f.push(t.length<200?{c:"warn",t:"A bit short: aim for 250–600 characters"}:t.length>650?{c:"warn",t:"Long: trim to 4 lines"}:{c:"ok",t:"Good length"});
    f.push(/\d/.test(t)?{c:"ok",t:"Includes proof numbers"}:{c:"warn",t:"Add 1–2 proof numbers"});
    if(/\b(I|my|me)\b/.test(t)) f.push({c:"bad",t:"Drop I/my in a resume summary"});
    SR_LIB.weak.slice(4,5).forEach(function(w){ if(w.re.test(t)) f.push({c:"bad",t:w.tip}); });
    return f.map(function(x){return '<span class="flag '+x.c+'">'+E(x.t)+'</span>';}).join("");
  }
  function updateCounters(){
    document.querySelectorAll("[data-count]").forEach(function(el){
      var p=el.getAttribute("data-count"), v=getP(state.doc,p);
      if(Array.isArray(v)) el.textContent=v.length+" items"; else el.textContent=SR.plain(v||"").length+" chars";
    });
  }

  var TPL = { str:"", lic:{name:"",issuer:"",id:"",issued:"",expires:""}, group:{heading:"",bullets:[""]}, role:{title:"",dates:"",bullets:[""]},
    company:{company:"",location:"",dates:"",li:"",roles:[{title:"",dates:"",bullets:[""]}]}, project:{name:"",link:"",stack:"",bullets:[""]},
    edu:{degree:"",school:"",location:"",date:"",details:""}, vol:{role:"",org:"",dates:"",bullet:""}, extra:{heading:"",items:[""]} };

  function onEditorInput(e){
    var t=e.target, p=t.getAttribute("data-path"); if(!p) return;
    var type=t.getAttribute("data-type"), v=t.value;
    if(type==="lines") v=v.split("\n").map(function(x){return x.replace(/\s+$/,"");}).filter(function(x,i,a){ return x.trim()||i===a.length-1; }).filter(function(x){return x.trim();});
    if(type==="links") v=v.split("\n").filter(function(x){return x.trim();}).map(function(x){ var a=x.split("|"); return a.length>1?{label:a[0].trim(),url:a.slice(1).join("|").trim()}:{label:"Link",url:x.trim()}; });
    if(type==="kv"){ var o={}; v.split("\n").forEach(function(x){ var i=x.indexOf(":"); if(i>0) o[x.slice(0,i).trim()]=x.slice(i+1).trim(); }); v=o; }
    setP(state.doc,p,v);
    var fl=document.querySelector('[data-flags="'+p+'"]'); if(fl) fl.innerHTML = p==="summary"?summaryFlags(v):flagsHTML(v);
    updateCounters(); schedule();
  }
  function onEditorClick(e){
    var b=e.target.closest("[data-act]"); if(!b) return;
    var act=b.getAttribute("data-act"), p=b.getAttribute("data-path"), i=+b.getAttribute("data-i");
    rememberOpen();
    if(act==="adopt"){ var d=SR.clone(state.doc); if(state.doc.isSample) d.fromSample=state.doc.name; d.isSample=false; d.id="mine"; SR.save(d); state.doc=d; state.id="mine"; SR.setCurrentId("mine"); SR.renderPersonaRow($("#personaRow"),"mine",open); $("#sampleNotice").style.display="none"; renderEditor(); renderAll(); SR.toast("Copied to your own resume. Now replace every highlighted sample number with your real ones."); return; }
    if(act==="improve"){ var v=getP(state.doc,p); switchTab("helper"); $("#chkIn").value=SR.plain(v); runChecker(); state.improvePath=p; $("#hOut").value=SR.plain(v); renderHOut(); SR.toast("Loaded into the bullet helper"); return; }
    if(act==="showsec"){ state.doc.order.push(b.getAttribute("data-k")); renderEditor(); renderAll(); return; }
    var arr=getP(state.doc,p); if(!Array.isArray(arr)) return;
    if(act==="add"){ arr.push(SR.clone(TPL[b.getAttribute("data-tpl")]!==undefined?TPL[b.getAttribute("data-tpl")]:"")); }
    if(act==="del"){ arr.splice(i,1); }
    if(act==="up" && i>0){ var x=arr[i]; arr[i]=arr[i-1]; arr[i-1]=x; }
    if(act==="down" && i<arr.length-1){ var y=arr[i]; arr[i]=arr[i+1]; arr[i+1]=y; }
    renderEditor(); renderAll();
  }
  function rememberOpen(){ document.querySelectorAll("#pane-edit details.acc").forEach(function(d){ state.open[d.getAttribute("data-key")]=d.open?1:0; }); }

  /* ---------- preview ---------- */
  var timer=null;
  function schedule(){ clearTimeout(timer); timer=setTimeout(renderAll,180); }
  function renderAll(){
    var paper=$("#paper");
    paper.className="paper layout-"+state.layout;
    paper.innerHTML=SRR.html(state.doc,state.layout);
    document.querySelectorAll("#layoutSeg button").forEach(function(b){ b.classList.toggle("on", b.getAttribute("data-l")===state.layout); });
    $("#atsNote").innerHTML = state.layout==="modern"?I("eye")+' <span><b>Modern sidebar</b> is for people: networking, career fairs, email attachments. For online applications, switch to <b>Classic</b> or use <b>Copy ATS text</b>, because multi-column layouts can scramble in ATS parsers (Jobscan, 2026).</span>':I("check")+' <span><b>ATS-friendly:</b> single column, standard headings, real text (no images or tables), and skills separated by pipes.</span>';
    // page length
    paper.style.minHeight="0px";
    // Measure the way it prints: print-only rules simulated (.print-sim), page content area = 11in - 1in margins = 960px.
    paper.classList.add("print-sim");
    var cs=getComputedStyle(paper), pad=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom);
    var h=paper.scrollHeight-pad; paper.classList.remove("print-sim");
    var PH=1056, pages=Math.max(0.1,h/960);
    paper.style.minHeight=Math.max(1,Math.ceil(pages-0.02))*PH+"px";
    var wrap=$("#paperWrap"); wrap.querySelectorAll(".pagebreak").forEach(function(x){x.remove();});
    for(var k=1;k<Math.ceil(pages-0.02);k++){ var pb=document.createElement("div"); pb.className="pagebreak"; pb.style.top=(k*PH)+"px"; pb.innerHTML="<span>Page "+(k+1)+"</span>"; wrap.appendChild(pb); }
    state.pages=pages;
    $("#pageCount").textContent="≈ "+pages.toFixed(1)+" page"+(pages>1.05?"s":"");
    meter();
    if(!state.doc.isSample){ if(SR.save(state.doc)){ $("#savedFlag").style.visibility="visible"; } }
    else $("#savedFlag").style.visibility="hidden";
    if(state.tab==="match") runMatch(true);
  }

  /* ---------- strength meter ---------- */
  function meter(){
    var d=state.doc, B=SR.allBullets(d), pl=B.map(SR.plain), checks=[];
    function c(pass,pts,label,tip){ checks.push({pass:pass,pts:pts,label:label,tip:tip}); }
    var contact=[d.name,d.email,d.phone,d.location,d.linkedin].filter(Boolean).length;
    c(contact>=5,8,"Complete contact line",contact+"/5: name, email, phone, city/state, LinkedIn");
    c(!!d.title && d.title.length>8,5,"Target title matches the job","Use the posting's exact title (Jobscan)");
    var sl=SR.plain(d.summary||"").length; c(sl>=200&&sl<=650&&/\d/.test(d.summary||""),10,"Summary: 2–4 lines with proof",sl+" chars"+(/\d/.test(d.summary||"")?"":" · add a number"));
    var ns=(d.skills||[]).length; c(ns>=10&&ns<=26,10,"10–24 targeted skills",ns+" listed");
    var roles=[]; (d.experience||[]).forEach(function(co){ (co.roles||[]).forEach(function(r){ roles.push((r.bullets||[]).filter(function(x){return String(x).trim();}).length); }); });
    var firstOk = roles.length && roles[0]>=4 && roles[0]<=7; var restOk = roles.slice(1).every(function(n){return n>=1;});
    c(firstOk && restOk,12,"4–6 bullets in your current role",roles.length?("current role has "+roles[0]):"add experience");
    var withNum=pl.filter(function(t){return /\d/.test(t);}).length, pn=B.length?withNum/B.length:0;
    c(pn>=0.6,15,"60%+ of bullets quantified",Math.round(pn*100)+"% have a number");
    var verbs=pl.filter(function(t){return isVerb(t.trim().split(/\s+/)[0]);}).length, pv=B.length?verbs/B.length:0;
    c(pv>=0.85,10,"Bullets start with action verbs",Math.round(pv*100)+"% do");
    var weak=pl.filter(function(t){ return SR_LIB.weak.some(function(w){return w.re.test(t);}); }).length;
    c(B.length>0 && weak===0,8,"No weak phrases or pronouns",weak?weak+" bullet(s) flagged":"clean");
    var goodLen=pl.filter(function(t){return t.length>=55&&t.length<=230;}).length;
    c(B.length>0 && goodLen/B.length>=0.85,7,"Bullets are 1–2 lines",goodLen+"/"+B.length+" in range");
    var lic=(d.licenses||[]).filter(function(l){return l.name;}); c(lic.length>0 && lic.every(function(l){return l.issuer && (l.issued||l.expires);}),5,"Credentials have issuer + dates",lic.length+" credential(s)");
    c((d.education||[]).some(function(e){return e.degree||e.school;}),5,"Education or training listed","");
    var pg=state.pages||1;
    if(d.level==="entry") c(pg>=0.85 && pg<=1.08,5,"One full page (new-grad norm)","≈"+pg.toFixed(1)+" pages"+(pg>1.08?": tighten to one page (Harvard, Stanford)":pg<0.85?": add projects, coursework or activities":""));
    else c(pg>=0.85 && pg<=2.1,5,"Fills 1–2 full pages","≈"+pg.toFixed(1)+" pages"+(pg<0.85?": add projects, credentials or bullets":pg>2.1?": trim older roles to 2–3 bullets":""));
    var slots=JSON.stringify(d).match(/\[[^\]"]{1,60}\]/g)||[];
    if(!d.isSample){ var smp=(JSON.stringify(d).match(/\{\{/g)||[]).length; checks.push({pass:smp===0&&slots.length===0,pts:0,label:"No sample numbers or [slots] left",tip:smp?smp+" sample figure(s) to replace":slots.length?slots.length+" [slot](s) to fill":"all real"}); }
    var score=checks.reduce(function(a,x){return a+(x.pass?x.pts:0);},0);
    if(!d.isSample && checks[checks.length-1] && !checks[checks.length-1].pass) score=Math.min(score,79);
    var ring=$("#ring"); ring.style.setProperty("--p",score); ring.querySelector("b").textContent=score;
    var lvl= score>=90?"Recruiter-ready":score>=75?"Strong, a few fixes":score>=50?"Getting there":"Just getting started";
    $("#meterTitle").textContent=lvl;
    $("#meterBar").style.width=score+"%";
    $("#meterSub").textContent=B.length+" bullets · "+ns+" skills · "+lic.length+" credentials · ≈"+(state.pages||1).toFixed(1)+" pages";
    $("#checks").innerHTML=checks.map(function(x){ return '<li class="'+(x.pass?"pass":"fail")+'"><span class="dot">'+(x.pass?"✓":"!")+'</span><span>'+E(x.label)+(x.tip?'<small>'+E(x.tip)+'</small>':"")+'</span><span class="pts">'+(x.pts?"+"+x.pts:"")+'</span></li>'; }).join("");
  }

  /* ---------- roadmap → resume ---------- */
  function renderRoadmap(){
    var fam={}; SR_LIB.roadmapSteps.forEach(function(s){ (fam[s.family]=fam[s.family]||[]).push(s); });
    var famLabel=function(f){ var x=SR_LIB.families.filter(function(y){return y.id===f;})[0]; return x?x.label:"Any field"; };
    var quick=SR_LIB.roadmapSteps.filter(function(s){return s.family===state.doc.family||s.family==="any";}).slice(0,5);
    $("#pane-roadmap").innerHTML =
      '<h3>'+I("route")+' Your roadmap writes your resume</h3><p class="help">When you finish a step on your SkillReceipt roadmap, we <b>propose</b> resume lines: the credential, keywords, and a bullet or project. Nothing is added until you approve it, and completed steps are marked <b>self-reported</b> until a verification link exists. We never invent numbers: fill the [slots] with real facts.</p>'+
      '<div class="fld"><span>Try it: I just finished…</span><div class="chips">'+quick.map(function(s){return '<button class="chip" data-step="'+s.id+'">'+E(s.label)+'</button>';}).join("")+'</div></div>'+
      '<label class="fld"><span>Or pick any roadmap step</span><select id="stepSel"><option value="">Choose a completed step…</option>'+Object.keys(fam).map(function(f){ return '<optgroup label="'+E(famLabel(f))+'">'+fam[f].map(function(s){return '<option value="'+s.id+'">'+E(s.label)+'</option>';}).join("")+'</optgroup>'; }).join("")+'</select></label>'+
      '<div class="grid2"><label class="fld"><span>Date completed</span><input type="text" id="stepDate" placeholder="Nov 2026" value="'+monthNow()+'"></label><label class="fld"><span>Credential ID / no. (optional)</span><input type="text" id="stepId" placeholder="From your certificate"></label></div>'+
      '<div id="proposalBox"></div><div class="divider"></div><h3>Approved this session</h3><div id="approvedList"><p class="help">Nothing yet.</p></div>';
    $("#stepSel").addEventListener("change",function(){ if(this.value) propose(this.value); });
    document.querySelectorAll("#pane-roadmap [data-step]").forEach(function(b){ b.addEventListener("click",function(){ $("#stepSel").value=b.getAttribute("data-step"); propose(b.getAttribute("data-step")); }); });
    renderApproved();
  }
  function monthNow(){ var m=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], d=new Date(); return m[d.getMonth()]+" "+d.getFullYear(); }
  function addYears(s,n){ var m=String(s).match(/([A-Za-z]{3})\s+(\d{4})/); return m?m[1]+" "+(+m[2]+n):""; }
  function propose(id){
    var s=SR_LIB.roadmapSteps.filter(function(x){return x.id===id;})[0]; if(!s) return;
    var date=$("#stepDate").value.trim(), cid=$("#stepId").value.trim(), items=[];
    if(s.license){ items.push({k:"license",label:"Licenses & certifications",val:s.license.name, issuer:s.license.issuer, id:cid?((s.license.idHint?s.license.idHint+" ":"")+cid):(s.license.idHint?s.license.idHint+" [number]":""), issued:date, expires:s.license.expiresYears&&date?addYears(date,s.license.expiresYears):""}); }
    (s.skills||[]).forEach(function(k){ if((state.doc.skills||[]).map(function(x){return x.toLowerCase();}).indexOf(k.toLowerCase())<0) items.push({k:"skill",label:"Core skill",val:k}); });
    if(s.bullet) items.push({k:"bullet",label:"Bullet (goes in your most recent role)",val:s.bullet});
    if(s.project) items.push({k:"project",label:"Project",val:s.project.name, stack:s.project.stack, bullet:s.project.bullet});
    if(s.extra) items.push({k:"extra",label:s.extra.heading,val:s.extra.item, heading:s.extra.heading});
    if(s.experience) items.push({k:"exp",label:"Experience entry",val:s.experience.title+" | "+s.experience.company, exp:s.experience});
    state.proposal={step:s,items:items};
    $("#proposalBox").innerHTML='<div class="proposal pop-in"><h4>'+I("sparkle")+' Proposed from "'+E(s.label)+'"</h4>'+(s.note?'<p class="help">'+E(s.note)+'</p>':"")+
      items.map(function(it,i){
        var ed = it.k==="license"? '<input type="text" data-pi="'+i+'" data-f="val" value="'+E(it.val)+'"><div class="grid2" style="margin-top:4px"><input type="text" data-pi="'+i+'" data-f="issuer" value="'+E(it.issuer)+'"><input type="text" data-pi="'+i+'" data-f="id" value="'+E(it.id)+'" placeholder="ID / no."><input type="text" data-pi="'+i+'" data-f="issued" value="'+E(it.issued)+'" placeholder="Issued"><input type="text" data-pi="'+i+'" data-f="expires" value="'+E(it.expires)+'" placeholder="Expires"></div>'
          : it.k==="skill"? '<b>'+E(it.val)+'</b>'
          : '<textarea data-pi="'+i+'" data-f="'+(it.k==="project"?"bullet":"val")+'" rows="2">'+E(it.k==="project"?it.bullet:it.val)+'</textarea>'+(it.k==="project"?'<small class="help">Project: '+E(it.val)+' · '+E(it.stack)+'</small>':"");
        return '<div class="line"><input type="checkbox" data-pc="'+i+'" checked><div><span class="kind">'+E(it.label)+'</span>'+ed+'</div></div>';
      }).join("")+
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm" id="approveBtn">'+I("check")+' Approve selected</button><button class="btn sm gray" id="discardBtn">Discard</button></div><p class="help" style="margin:8px 0 0">Only approve what is true. You can edit every line first.</p></div>';
    $("#proposalBox").querySelectorAll("[data-pi]").forEach(function(el){ el.addEventListener("input",function(){ state.proposal.items[+el.getAttribute("data-pi")][el.getAttribute("data-f")]=el.value; }); });
    $("#approveBtn").addEventListener("click",approve);
    $("#discardBtn").addEventListener("click",function(){ $("#proposalBox").innerHTML=""; state.proposal=null; });
  }
  function approve(){
    var d=state.doc, P=state.proposal, n=0, added=[];
    P.items.forEach(function(it,i){
      if(!document.querySelector('[data-pc="'+i+'"]').checked) return; n++;
      if(it.k==="license"){ d.licenses=d.licenses||[]; d.licenses.unshift({name:it.val,issuer:it.issuer,id:it.id,issued:it.issued,expires:it.expires,self:true}); if(d.order.indexOf("licenses")<0) d.order.splice(2,0,"licenses"); added.push("Credential: "+it.val); }
      if(it.k==="skill"){ d.skills=d.skills||[]; d.skills.push(it.val); added.push("Skill: "+it.val); }
      if(it.k==="bullet"){ var r=((d.experience||[])[0]||{}).roles; if(r&&r[0]){ r[0].bullets.push(it.val); added.push("Bullet: "+it.val); } }
      if(it.k==="project"){ d.projects=d.projects||[]; d.projects.unshift({name:it.val,stack:it.stack,link:"",bullets:[it.bullet]}); if(d.order.indexOf("projects")<0) d.order.push("projects"); added.push("Project: "+it.val); }
      if(it.k==="extra"){ d.extra=d.extra||[]; var ex=d.extra.filter(function(x){return x.heading===it.heading;})[0]; if(!ex){ ex={heading:it.heading,items:[]}; d.extra.push(ex);} ex.items.push(it.val); if(d.order.indexOf("extra")<0) d.order.push("extra"); added.push(it.heading+": "+it.val); }
      if(it.k==="exp"){ d.experience=d.experience||[]; d.experience.push({company:it.exp.company,location:"",dates:"",li:"",roles:[{title:it.exp.title,dates:"",bullets:it.exp.bullets.slice()}]}); added.push("Experience: "+it.val); }
    });
    state.approved=added.concat(state.approved);
    $("#proposalBox").innerHTML=""; state.proposal=null;
    renderEditor(); renderAll(); renderApproved();
    SR.toast("Added "+n+" line"+(n===1?"":"s")+" to your resume");
    var paper=$("#paper"); paper.classList.add("flash"); setTimeout(function(){paper.classList.remove("flash");},1200);
  }
  function renderApproved(){ var el=$("#approvedList"); if(!el) return; el.innerHTML=state.approved.length?'<ul class="checks">'+state.approved.map(function(a){return '<li class="pass"><span class="dot">✓</span><span>'+R(a)+' <span class="tag-self">self-reported</span></span><span></span></li>';}).join("")+'</ul>':'<p class="help">Nothing yet.</p>'; }

  /* ---------- bullet helper ---------- */
  var hState={formula:"xyz",fields:{},family:null};
  var FLABEL={verb:"Action verb",result:"What improved (X)",metric:"Measured by (Y): number, %, $",how:"By doing (Z)",challenge:"The problem / challenge",task:"Task",scale:"Scale (#, $, scope)",situation:"Situation"};
  function renderHelper(){
    hState.family=hState.family||state.doc.family||"business";
    var F=SR_LIB.formulas.filter(function(f){return f.id===hState.formula;})[0];
    $("#pane-helper").innerHTML=
      '<h3>'+I("wand")+' Bullet formula builder</h3><p class="help">Strong bullets = <b>action verb + what + scale + result</b>. Pick a formula and fill in the boxes with true facts; the bullet writes itself.</p>'+
      '<div class="seg" id="fSeg">'+SR_LIB.formulas.map(function(f){return '<button data-f="'+f.id+'" class="'+(f.id===hState.formula?"on":"")+'">'+E(f.name.split(" (")[0])+'</button>';}).join("")+'</div><p class="help" style="margin-top:6px"><i>'+E(F.name)+':</i> '+E(F.hint)+'</p>'+
      F.fields.map(function(k){return '<label class="fld"><span>'+E(FLABEL[k])+'</span><input type="text" data-hf="'+k+'" value="'+E(hState.fields[k]||"")+'"></label>';}).join("")+
      '<label class="fld"><span>Verb ideas for</span><select id="famSel">'+SR_LIB.families.map(function(f){return '<option value="'+f.id+'"'+(f.id===hState.family?" selected":"")+'>'+E(f.label)+'</option>';}).join("")+'</select></label>'+
      '<div class="chips" style="margin-top:8px" id="verbChips">'+SR_LIB.fieldVerbs[hState.family].map(function(v){return '<button class="chip" data-v="'+E(v)+'">'+E(v)+'</button>';}).join("")+'</div>'+
      '<details style="margin-top:8px"><summary class="help" style="cursor:pointer;font-weight:700">More verbs by category (career-center lists)</summary>'+Object.keys(SR_LIB.verbs).map(function(k){return '<div style="margin-top:6px"><small style="font-weight:700;color:var(--wolf-dark)">'+E(k)+'</small><div class="chips" style="margin-top:4px">'+SR_LIB.verbs[k].map(function(v){return '<button class="chip" data-v="'+E(v)+'">'+E(v)+'</button>';}).join("")+'</div></div>';}).join("")+'</details>'+
      '<label class="fld"><span>Your bullet (edit freely)<em id="hLen"></em></span><textarea id="hOut" rows="3"></textarea></label><div class="formula-out" id="hPrev"></div><div class="flags" id="hFlags" style="margin-top:6px"></div>'+
      '<div class="grid2" style="margin-top:8px;align-items:end"><label class="fld"><span>Add to</span><select id="roleTarget"></select></label><div style="display:flex;gap:6px;margin-top:10px"><button class="btn sm" id="hAdd">'+I("plus")+' Add to resume</button><button class="btn sm gray" id="hCopy">'+I("copy")+'</button></div></div>'+
      '<div class="divider"></div><h3>'+I("list")+' Bullet templates for your field</h3><p class="help">Proven patterns from career-center and recruiter guides. <span class="slot">[Slots]</span> must be filled with real facts or deleted, and the meter flags any you leave.</p>'+
      '<div id="tplList"></div>'+
      '<div class="divider"></div><h3>'+I("check")+' Bullet checker</h3><p class="help">Paste any bullet to check it against the rules (verb first, quantified, no clichés or pronouns, 1–2 lines).</p><textarea id="chkIn" rows="2" placeholder="Responsible for helping customers with various issues"></textarea><div class="flags" id="chkOut" style="margin-top:6px"></div>';
    renderTpl(); fillRoleSelect(); buildFromFormula(true);
    $("#pane-helper").querySelectorAll("#fSeg button").forEach(function(b){ b.addEventListener("click",function(){ hState.formula=b.getAttribute("data-f"); renderHelper(); }); });
    $("#pane-helper").querySelectorAll("[data-hf]").forEach(function(el){ el.addEventListener("input",function(){ hState.fields[el.getAttribute("data-hf")]=el.value; buildFromFormula(); }); });
    $("#famSel").addEventListener("change",function(){ hState.family=this.value; renderHelper(); });
    $("#pane-helper").querySelectorAll("[data-v]").forEach(function(b){ b.addEventListener("click",function(){ hState.fields.verb=b.getAttribute("data-v"); var el=document.querySelector('[data-hf="verb"]'); if(el) el.value=hState.fields.verb; buildFromFormula(); }); });
    $("#hOut").addEventListener("input",renderHOut);
    $("#hAdd").addEventListener("click",addHelperBullet);
    $("#hCopy").addEventListener("click",function(){ SR.copy($("#hOut").value,this); });
    $("#chkIn").addEventListener("input",runChecker);
  }
  function buildFromFormula(init){ var F=SR_LIB.formulas.filter(function(f){return f.id===hState.formula;})[0]; if(init && $("#hOut").value) return; $("#hOut").value=F.build(hState.fields); renderHOut(); }
  function renderHOut(){ var v=$("#hOut").value; $("#hPrev").innerHTML=R(v)||"&nbsp;"; $("#hFlags").innerHTML=flagsHTML(v); $("#hLen").textContent=v.length+" chars"; }
  function renderTpl(){ $("#tplList").innerHTML=(SR_LIB.templates[hState.family]||[]).map(function(t,i){ return '<div class="tpl"><span>'+R(t)+'</span><button class="btn xs ghost" data-t="'+i+'">Use</button></div>'; }).join("");
    $("#tplList").querySelectorAll("[data-t]").forEach(function(b){ b.addEventListener("click",function(){ $("#hOut").value=SR_LIB.templates[hState.family][+b.getAttribute("data-t")]; renderHOut(); $("#hOut").focus(); SR.toast("Template loaded: fill the [slots] with your real facts"); }); }); }
  function fillRoleSelect(){
    var sel=$("#roleTarget"); if(!sel) return; var o=[];
    (state.doc.experience||[]).forEach(function(c,i){ (c.roles||[]).forEach(function(r,j){ o.push('<option value="experience.'+i+'.roles.'+j+'.bullets">'+E((r.title||"Role")+" · "+(c.company||"Employer"))+'</option>'); }); });
    (state.doc.skillGroups||[]).forEach(function(g,i){ o.push('<option value="skillGroups.'+i+'.bullets">Skill group: '+E(g.heading)+'</option>'); });
    sel.innerHTML=o.join("")||'<option value="">Add an employer first</option>';
    if(state.improvePath){ var base=state.improvePath.replace(/\.\d+$/,""); sel.value=base; }
  }
  function addHelperBullet(){
    var v=$("#hOut").value.trim(); if(!v) return;
    if(state.improvePath){ setP(state.doc,state.improvePath,v); state.improvePath=null; SR.toast("Bullet replaced"); }
    else { var p=$("#roleTarget").value; if(!p) return; getP(state.doc,p).push(v); SR.toast("Bullet added"); }
    rememberOpen(); state.open.experience=1; renderEditor(); renderAll();
  }
  function runChecker(){ var v=$("#chkIn").value; $("#chkOut").innerHTML=v.trim()?flagsHTML(v):""; }

  /* ---------- job match ---------- */
  var DICT=null;
  function dict(){
    if(DICT) return DICT; var s=new Set();
    (window.SR_PERSONAS||[]).forEach(function(p){ (p.skills||[]).forEach(function(k){s.add(k);}); (p.li&&p.li.topSkills||[]).forEach(function(k){s.add(k);}); Object.keys(p.tools||{}).forEach(function(c){ String(p.tools[c]).split(/,\s*/).forEach(function(t){ t=t.replace(/\(.*?\)/g,"").trim(); if(t && t.length<32) s.add(t); }); }); });
    SR_LIB.roadmapSteps.forEach(function(r){ (r.skills||[]).forEach(function(k){s.add(k);}); });
    ["Customer Service","Communication","Leadership","Project Management","Scheduling","Microsoft Office","Excel","Budgeting","Compliance","Training","Inventory","Data Entry","Problem Solving","Time Management","Salesforce","HubSpot","Agile","Scrum","JavaScript","React","Node.js","Java","C#","Azure","Google Cloud","Terraform","Linux","Bilingual","Spanish","CPR","First Aid","OSHA","Forklift","Safety","Quality Assurance","Documentation","Reporting","Negotiation","Marketing","SEO","Content Strategy","Copywriting","Social Media","Accounts Payable","Accounts Receivable","QuickBooks","Payroll","HIPAA","EHR","Electronic Health Records","Medicare","Phlebotomy","Triage"].forEach(function(k){s.add(k);});
    DICT=Array.from(s); return DICT;
  }
  function variants(term){ var v=[term]; var m=term.match(/^(.*?)\s*\(([^)]+)\)\s*$/); if(m){ v.push(m[1]); v.push(m[2]); } return v.map(function(x){return x.trim();}).filter(function(x){return x.length>1;}); }
  function contains(text,term){ var t=term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); return new RegExp("(^|[^a-z0-9])"+t+"([^a-z0-9]|$)","i").test(text); }
  function renderMatch(){
    $("#pane-match").innerHTML='<h3>'+I("target")+' Match a job posting</h3><p class="help">Paste a job description. We pull out its keywords and show which your resume already covers. Recruiters search the posting\'s exact words, so mirror them <b>only where they\'re true</b>.</p>'+
      '<label class="fld"><span>Job title in the posting</span><input type="text" id="jTitle" placeholder="e.g., Registered Nurse, Telemetry"></label>'+
      '<label class="fld"><span>Job description</span><textarea id="jText" rows="9" placeholder="Paste the full posting here…"></textarea></label>'+
      '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm" id="jRun">'+I("target")+' Analyze</button><button class="btn sm gray" id="jDemo">Load a demo posting</button></div><div id="jOut"></div>';
    $("#jRun").addEventListener("click",function(){ runMatch(); });
    $("#jText").addEventListener("input",function(){ clearTimeout(state.jt); state.jt=setTimeout(function(){runMatch(true);},400); });
    $("#jDemo").addEventListener("click",function(){ var d=demoPosting(); $("#jTitle").value=d.t; $("#jText").value=d.b; runMatch(); });
  }
  function demoPosting(){
    var f=state.doc.family, P={
      healthcare:{t:"Registered Nurse - Cardiac Step-Down",b:"Seeking an RN for our 28-bed cardiac step-down unit. Requirements: active RN license, BLS and ACLS required, PCCN preferred. 2+ years acute care experience. Telemetry monitoring and cardiac rhythm interpretation. Experience with Epic EHR. Patient education and discharge planning. Charge nurse experience a plus. Strong communication and care coordination with interdisciplinary teams. Sepsis recognition, fall prevention, and infection control. Preceptor experience preferred."},
      trades:{t:"Journeyman Electrician - Commercial",b:"Journeyman Electrician needed for commercial projects. Must hold a state Journeyman license. Knowledge of NEC, blueprint reading, conduit bending (EMT, rigid), three-phase power, panel installation, motor controls and troubleshooting. OSHA 10 or OSHA 30 required. NFPA 70E arc flash training preferred. Lockout/tagout. Ability to mentor apprentices. Fire alarm and low voltage a plus. Valid driver's license."},
      transport:{t:"CDL-A Tanker Driver - Regional",b:"Regional CDL-A tanker driver. Requirements: Class A CDL with Hazmat and Tanker endorsements (X), TWIC card, clean MVR, 2 years experience. Pre-trip inspections, hours of service compliance, ELD experience. Customer service at delivery sites. Load securement. Home weekly. Safety bonus. DOT physical required."},
      education:{t:"3rd Grade Teacher",b:"Elementary teacher for 3rd grade. State teaching license required; ESL certification preferred. Experience with science of reading and structured literacy, guided reading, differentiated instruction, MTSS, data-driven instruction, classroom management (PBIS), IEP and 504 implementation, family engagement, and Google Classroom. Collaborate with grade-level PLC."},
      sales:{t:"Buyer's Agent",b:"Licensed real estate agent to join our team as a buyer's agent. Requirements: active state real estate license, CRM experience (Follow Up Boss), lead generation and prospecting, contract negotiation, transaction management, comparative market analysis, open houses, social media marketing. Bilingual Spanish preferred. Fair housing compliance."},
      tech:{t:"Machine Learning Engineer",b:"We're hiring an ML Engineer to build LLM features. Requirements: Python, PyTorch, large language models, retrieval-augmented generation (RAG), LLM evaluation, vector databases, MLOps, AWS (SageMaker), Kubernetes, Docker, CI/CD, SQL. Experience with fine-tuning and A/B testing. Familiarity with responsible AI. Security mindset; SIEM and incident response a plus for platform security."},
      creative:{t:"Senior Brand Designer",b:"Senior Brand Designer to own visual identity. Requirements: brand identity, design systems, typography, campaign design, motion graphics (After Effects), packaging design, Figma, Adobe Creative Cloud, art direction, presentation skills. Portfolio required. Accessibility knowledge a plus."},
      business:{t:"Data Analyst",b:"Data Analyst to support operations. Requirements: SQL, Microsoft Power BI (DAX, Power Query), Excel, Python (pandas), data cleaning, data visualization, dashboard design, stakeholder communication, A/B testing, Tableau a plus. Bachelor's degree in analytics or related field."}
    };
    return P[f]||P.business;
  }
  function runMatch(silent){
    var tx=($("#jText")||{}).value||""; if(!tx.trim()){ if(!silent) SR.toast("Paste a job description first"); if($("#jOut")) $("#jOut").innerHTML=""; return; }
    var resume=SR.plain(SRR.text(state.doc)).toLowerCase();
    var found=[]; dict().forEach(function(term){ var vs=variants(term); if(vs.some(function(v){return contains(tx,v);})) found.push(term); });
    var words=tx.toLowerCase().replace(/[^a-z0-9+#\/\- ]/g," ").split(/\s+/).filter(function(w){return w && !SR_LIB.stop.has(w) && w.length>2;});
    var bi={}; for(var i=0;i<words.length-1;i++){ var b=words[i]+" "+words[i+1]; bi[b]=(bi[b]||0)+1; }
    Object.keys(bi).filter(function(b){return bi[b]>=2;}).forEach(function(b){ if(!found.some(function(f){return f.toLowerCase().indexOf(b)>=0;})) found.push(b); });
    found=found.filter(function(f,i){ return found.findIndex(function(g){return g.toLowerCase()===f.toLowerCase();})===i; }).slice(0,40);
    var hit=found.filter(function(term){ return variants(term).some(function(v){return contains(resume,v);}); });
    var miss=found.filter(function(t){return hit.indexOf(t)<0;});
    var pct=found.length?Math.round(hit.length/found.length*100):0;
    var jt=($("#jTitle").value||"").trim(), titleOk=jt && contains(resume, jt.split(/[-,|(]/)[0].trim());
    $("#jOut").innerHTML='<div class="divider"></div><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:22px">'+pct+'% keyword match</b><small class="help">'+hit.length+' of '+found.length+' terms</small></div><div class="matchbar"><i style="width:'+pct+'%"></i></div>'+
      '<p class="help">'+(pct>=75?"Strong match. Tailor your summary's first line to this posting next.":pct>=50?"Decent. Add the missing terms you genuinely have, in your skills and bullets.":"Low match. Either this role is a stretch, or your resume uses different words for the same skills.")+'</p>'+
      (jt?'<p class="help">'+(titleOk?'✅ Your resume includes the posting title "'+E(jt)+'".':'⚠️ Add the exact title "'+E(jt)+'" to your target title line, if it fits you.')+'</p>':"")+
      '<h3 style="margin-top:10px">Missing: click to add to skills (only if true)</h3><div class="chips">'+miss.map(function(m){return '<button class="chip miss" data-add="'+E(m)+'">+ '+E(m)+'</button>';}).join("")+'</div>'+
      '<h3 style="margin-top:12px">Already on your resume</h3><div class="chips">'+hit.map(function(m){return '<span class="chip hit">'+E(m)+'</span>';}).join("")+'</div>';
    $("#jOut").querySelectorAll("[data-add]").forEach(function(b){ b.addEventListener("click",function(){ state.doc.skills=state.doc.skills||[]; state.doc.skills.push(b.getAttribute("data-add")); rememberOpen(); renderEditor(); renderAll(); runMatch(true); SR.toast("Added to Core Skills: back it up in a bullet too"); }); });
  }

  /* ---------- tabs & toolbar ---------- */
  function switchTab(t){
    state.tab=t; document.querySelectorAll(".ptabs button").forEach(function(b){ b.classList.toggle("on", b.getAttribute("data-tab")===t); });
    ["edit","roadmap","helper","match"].forEach(function(x){ $("#pane-"+x).style.display= x===t?"":"none"; });
    if(t==="roadmap") renderRoadmap(); if(t==="helper") renderHelper(); if(t==="match" && !$("#jText")) renderMatch();
  }

  function init(){
    $("#pane-edit").addEventListener("input",onEditorInput);
    $("#pane-edit").addEventListener("click",onEditorClick);
    $("#pane-edit").addEventListener("toggle",function(e){ if(e.target.matches("details.acc")) state.open[e.target.getAttribute("data-key")]=e.target.open?1:0; },true);
    document.querySelectorAll(".ptabs button").forEach(function(b){ b.addEventListener("click",function(){ switchTab(b.getAttribute("data-tab")); }); });
    document.querySelectorAll("#layoutSeg button").forEach(function(b){ b.addEventListener("click",function(){ state.layout=b.getAttribute("data-l"); state.doc.layout=state.layout; renderAll(); }); });
    $("#btnPrint").addEventListener("click",function(){ window.print(); });
    if($("#btnPdf")) $("#btnPdf").addEventListener("click",function(){ if(SRR.downloadPdf) SRR.downloadPdf(state.doc, state.layout); });
    $("#btnCopyTxt").addEventListener("click",function(){ SR.copy(SRR.text(state.doc),this); });
    $("#btnTxt").addEventListener("click",function(){ SR.download((SR.slug(state.doc.name)||"resume")+"-ats.txt",SR.plain(SRR.text(state.doc))); });
    $("#btnJson").addEventListener("click",function(){ SR.download((SR.slug(state.doc.name)||"resume")+".skillreceipt.json",JSON.stringify(state.doc,null,2),"application/json"); });
    $("#toggleSample").addEventListener("change",function(){ document.body.classList.toggle("hide-sample",!this.checked); });
    switchTab("edit");
    open(state.id);
  }
  function proposeStep(id){ switchTab("roadmap"); var sel=$("#stepSel"); if(sel) sel.value=id; propose(id); }
  function downloadPdf(){ return SRR.downloadPdf ? SRR.downloadPdf(state.doc, state.layout) : false; }
  window.SRResume={open:open,state:state,switchTab:switchTab,proposeStep:proposeStep,downloadPdf:downloadPdf};
  /* Roadmap hook: ?step=<id> (or the injected params in the single file) opens the Roadmap tab with that proposal. Nothing is added until the user approves. */
  document.addEventListener("DOMContentLoaded",function(){ init(); if(SR.param("pdf")==="1") setTimeout(function(){ downloadPdf(); },500); else if(SR.param("print")==="1") setTimeout(function(){ window.print(); },900); var st=SR.param("step"); if(st && SR_LIB.roadmapSteps.some(function(x){return x.id===st;})) setTimeout(function(){ proposeStep(st); var pb=$("#proposalBox"); if(pb&&pb.scrollIntoView) pb.scrollIntoView({block:"center"}); },60); });
})();
