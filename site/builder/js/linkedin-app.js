/* SkillReceipt LinkedIn® profile kit: copy-paste only. No LinkedIn API, no login, no scraping (product spec §5.7). */
(function(){
  var E=SR.esc, R=SR.rich, P=SR.plain, I=SR.icon;
  var $=function(s){return document.querySelector(s);};
  var LIM={headline:220, about:2600, exp:2000, url:100, skills:100, top:5};
  var st={ id:SR.getCurrentId(), doc:null, li:null, pickHL:0, banner:0, employed:true, done:{} };

  function splitTop(str){ var out=[],cur="",dep=0; String(str).split("").forEach(function(ch){ if(ch==="(")dep++; if(ch===")")dep--; if((ch===","||ch==="·")&&dep===0){ if(cur.trim()) out.push(cur.trim()); cur=""; } else cur+=ch; }); if(cur.trim()) out.push(cur.trim()); return out; }
  function city(d){ return (d.location||"").split(",")[0]; }
  function first(d){ return (d.name||"").split(" ")[0]||"[First name]"; }
  function deriveLi(d){
    var li=SR.clone(d.li||{});
    li.target=li.target||(d.title||"").split("|")[0].trim()||"[Target role]";
    li.specialty=li.specialty||((d.title||"").split("|")[1]||"").trim()||"[Specialty]";
    li.credential=li.credential||((d.licenses||[])[0]||{}).name||d.credentials||"";
    li.audience=li.audience||"[who you help]"; li.outcome=li.outcome||"[the result you help them get]";
    li.proof=li.proof||"[your best number]"; li.personality=li.personality||"[one trait people know you for]"; li.years=li.years||"";
    li.topSkills=(li.topSkills&&li.topSkills.length?li.topSkills:(d.skills||[]).slice(0,5));
    li.featured=li.featured||[]; li.banner=li.banner||{line:li.target+": "+li.specialty, keys:(d.skills||[]).slice(0,3)};
    if(!li.about) li.about=genAbout(d,li);
    return li;
  }
  function genAbout(d,li){
    var B=SR.allBullets(d).slice(0,5).map(function(b){return "• "+P(b);}).join("\n");
    return "[Hook: one sentence about the result you create, or why you do this work. Only the first lines show before \"see more\".]\n\n"+
      "I'm a "+li.target+(li.specialty&&li.specialty.indexOf("[")<0?" focused on "+li.specialty:"")+(city(d)?" in "+city(d):"")+". "+(d.summary?P(d.summary).split(". ").slice(0,1).join(". ")+".":"[What you do now, for whom.]")+"\n\n"+
      "How I got here: [2–3 sentences connecting your path. Pivots are a strength, so explain them.]\n\n"+
      "What I've done:\n"+(B||"• [Your strongest result, with a number]\n• [Another]\n• [Another]")+"\n\n"+
      "How I work: [Your working style, in your own words.]\n\n"+
      "Skills: "+(d.skills||[]).slice(0,12).join(" · ")+"\n\n"+
      "[What you're looking for next + who should message you.]";
  }

  /* headline formulas (LinkedIn Talent Blog: up to 220 chars; most important words first) */
  function headlines(li,d){
    var c=P(li.credential), t=P(li.target), s=P(li.specialty);
    var list=[
      {f:"Title | Specialty | Credential", t:t+" | "+s+(c?" | "+c:"")},
      {f:"Who you help + outcome", t:t+" helping "+P(li.audience)+" "+P(li.outcome)+(c?" | "+c:"")},
      {f:"Proof-first", t:t+" | "+P(li.proof)+" | "+s},
      {f:"Keyword stack (recruiter search)", t:t+" | "+li.topSkills.slice(0,4).map(P).join(" · ")+(c?" | "+c:"")},
      {f:"Personality + proof", t:P(li.personality)+" · "+t+" ("+s+") · "+P(li.proof)},
      {f:"Open to opportunities", t:t+" | "+s+" | "+(c?c+" | ":"")+"Open to "+t+" roles"+(city(d)?" in "+city(d)+" & remote":"")}
    ];
    return list.map(function(h){ h.t=h.t.replace(/\s+/g," ").trim(); return h; });
  }

  function cnt(n,max,minGood){ var cls=n>max?"over":(minGood&&n<minGood?"low":""); return '<span class="cnt '+cls+'">'+n.toLocaleString()+" / "+max.toLocaleString()+'</span>'; }
  function card(id,icon,title,sub,acts,body){ return '<section class="kcard" id="'+id+'"><header><span class="ic">'+I(icon)+'</span><div><h3>'+title+'</h3><p>'+sub+'</p></div><div class="acts">'+(acts||"")+'</div></header><div class="kb">'+body+'</div></section>'; }
  function copyBtn(key,label){ return '<button class="btn sm copy" data-copy="'+key+'">'+I("copy")+(label||" Copy")+'</button>'; }

  var COPY={};
  function render(){
    var d=st.doc, li=st.li;
    var HL=headlines(li,d); COPY.headline=function(){ return HL[st.pickHL].t; };
    COPY.headlinesAll=function(){ return HL.map(function(h,i){return (i+1)+". "+h.t;}).join("\n"); };
    var about=P(li.about);
    var exps=[]; (d.experience||[]).forEach(function(c){ (c.roles||[]).forEach(function(r,j){ exps.push({c:c,r:r,j:j}); }); });
    function expText(x){
      var intro = x.j===0 && x.c.li ? P(x.c.li)+"\n\n" : "";
      var bl=(x.r.bullets||[]).filter(Boolean).slice(0,5).map(function(b){return "• "+P(b);}).join("\n");
      var txt=(x.r.bullets||[]).join(" ").toLowerCase();
      txt=P(txt+" "+(x.r.title||"")+" "+(x.c.li||"")).toLowerCase();
      var sk=(d.skills||[]).filter(function(s){ var k=P(s).toLowerCase().replace(/\s*\(.*?\)/g,"").trim(); if(txt.indexOf(k)>=0) return true;
        var ws=k.split(/[^a-z0-9+#]+/).filter(function(w){ return w.length>3 && !/^(care|with|and|management|patient|patients|data|team|skills|work)$/.test(w); });
        return ws.length>0 && ws.filter(function(w){ return txt.indexOf(w)>=0; }).length>=Math.min(2,ws.length); }).slice(0,5);
      if(x.r.liSkills&&x.r.liSkills.length) sk=x.r.liSkills;
      return intro+(bl?"Highlights:\n"+bl:"")+(sk.length?"\n\nSkills: "+sk.map(P).join(" · "):"");
    }
    // skills pool
    var pool=[], seen={}; function keyOf(x){ return x.toLowerCase().replace(/\s*\(.*?\)\s*/g,"").replace(/s$/,"").trim(); }
    function add(s){ s=P(s).replace(/\s+/g," ").trim(); if(!s || s.length>=60) return; if(!/[A-Z]/.test(s)) s=s.charAt(0).toUpperCase()+s.slice(1); var k=keyOf(s); if(seen[k]) return; seen[k]=1; pool.push(s); }
    (li.topSkills||[]).forEach(add); (d.skills||[]).forEach(add);
    Object.keys(d.tools||{}).forEach(function(k){ if(/language/i.test(k)&&d.family!=="tech") return; splitTop(P(d.tools[k])).forEach(function(item){
      var m=item.match(/^(.*?)\s*\((.*)\)\s*$/);
      if(!m){ add(item); return; }
      add(m[1]); var inner=splitTop(m[2]);
      if(inner.length>1 || /^[A-Z]/.test(inner[0])) inner.forEach(function(x){ if(!/^(basic|learning|fluent|native|super-user|sample)/i.test(x)) add(x); });
    }); });
    (d.experience||[]).forEach(function(c){ (c.roles||[]).forEach(function(r){ (r.liSkills||[]).forEach(add); }); });
    (d.licenses||[]).forEach(function(l){ var m=P(l.name).match(/\(([A-Z0-9+\-]{2,10})\)/); if(m) add(m[1]); });
    st.pool=pool; if(!st.skillSel){ st.skillSel={}; pool.forEach(function(s,i){ st.skillSel[s]=i<50; }); }
    COPY.skills=function(){ return pool.filter(function(s){return st.skillSel[s];}).join("\n"); };
    COPY.top=function(){ return (li.topSkills||[]).map(P).join("\n"); };
    COPY.about=function(){ return $("#aboutEd")?$("#aboutEd").value:about; };
    var urls=urlIdeas(d,li); COPY.urls=function(){ return urls.join("\n"); };
    var rec=recTemplate(d,li); COPY.rec=function(){ return rec; };
    var give=giveTemplate(d,li); COPY.give=function(){ return give; };
    var feat=featuredIdeas(d,li); COPY.featured=function(){ return feat.map(function(f){return "• "+f.t+" ("+f.k+")";}).join("\n"); };
    COPY.banner=function(){ return P(li.banner.line)+"\n"+li.banner.keys.map(P).join(" · "); };
    exps.forEach(function(x,i){ COPY["exp"+i]=function(){ return P(x.r.title)+"\n"+P(x.c.company)+" · "+P(x.r.dates||x.c.dates)+" · "+P(x.c.location)+"\n\n"+expText(x); }; });
    COPY.all=function(){ return ["HEADLINE\n"+COPY.headline(),"ABOUT\n"+COPY.about(),"TOP SKILLS\n"+COPY.top(),"EXPERIENCE\n"+exps.map(function(x,i){return COPY["exp"+i]();}).join("\n\n---\n\n"),"SKILLS\n"+COPY.skills(),"FEATURED IDEAS\n"+COPY.featured(),"CUSTOM URL IDEAS\n"+COPY.urls(),"RECOMMENDATION REQUEST\n"+COPY.rec()].join("\n\n==========\n\n"); };

    var h='';
    h+='<div class="subnav">'+[["pp","Preview"],["k-head","Headline"],["k-about","About"],["k-exp","Experience"],["k-skills","Skills"],["k-feat","Featured"],["k-banner","Banner"],["k-url","Custom URL"],["k-rec","Recommendations"],["k-otw","Open to Work"],["k-photo","Photo"]].map(function(x){return '<a href="#'+x[0]+'">'+x[1]+'</a>';}).join("")+' <button class="btn sm" data-copy="all" style="margin-left:auto">'+I("copy")+' Copy entire kit</button></div>';
    // preview
    h+='<section class="pp" id="pp"><div class="cover"><canvas id="ppCover" width="1584" height="396"></canvas><div class="av"><span>'+E(((d.name||"Y N").split(" ").map(function(x){return x[0];}).join("")).slice(0,2))+'</span></div></div><div class="body"><h2>'+E(d.name||"Your Name")+(d.credentials?' <span style="font-weight:600;color:var(--wolf-dark);font-size:16px">'+E(d.credentials)+'</span>':"")+'</h2><div class="hd" id="ppHead">'+E(HL[st.pickHL].t)+'</div><div class="loc">'+E(d.location||"")+' · '+E(urls[0]?("linkedin.com/in/"+urls[0]):"")+'</div><div class="ab">'+E(about.split("\n").filter(Boolean).slice(0,2).join("\n"))+' <b>…see more</b></div><div class="ts"><b style="color:var(--wolf-dark)">Top skills</b>'+(li.topSkills||[]).map(function(s){return '<span class="chip">'+E(P(s))+'</span>';}).join("")+'</div></div><div class="mock">Preview mock-up in SkillReceipt style. Not LinkedIn\'s interface.</div></section>';
    // headline
    h+=card("k-head","star","Headline: 6 options","Shown under your name in search, invites and comments. Up to 220 characters; put the key words first because it can be cut off (LinkedIn Talent Blog).",copyBtn("headline"," Copy")+copyBtn("headlinesAll"," All 6"),
      HL.map(function(x,i){ var n=x.t.length; return '<div class="hl'+(i===st.pickHL?" pick":"")+'" data-hl="'+i+'"><span class="n">'+(i+1)+'</span><div><span class="f">'+E(x.f)+'</span>'+R(x.t)+'</div>'+cnt(n,LIM.headline)+'<button class="btn xs ghost" data-hlpick="'+i+'">'+(i===st.pickHL?"Picked":"Pick")+'</button></div>'; }).join("")+
      '<p class="help" style="margin:6px 0 0">Formulas: Title | Specialty | Credential · Who you help + outcome · Proof-first · Keyword stack · Personality + proof · Open-to. Recruiter keyword search reads your headline, while the Job titles filter reads your Experience titles, so keep both precise.</p>');
    // about
    h+=card("k-about","doc","About section","Your story in your own words: hook → what you do → path → proof → how you work → keywords → call to action. Max 2,600 characters (LinkedIn Talent Blog); only the first lines show before \"see more\".",'<span id="aboutCnt"></span>'+copyBtn("about"),
      '<textarea class="about-ed" id="aboutEd">'+E(about)+'</textarea><div class="structure" id="aboutChecks"></div><p class="help" style="margin:8px 0 0">Write in first person, the way you talk. Skip "results-driven" and "proven track record", and show the proof instead. LinkedIn also lets you pin <b>5 Top Skills</b> under About (below).</p>');
    // experience
    h+=card("k-exp","bag","Experience, rewritten for LinkedIn","LinkedIn voice: a first-person line about the role, then your top wins and the skills used. Add media (photos, PDFs, links) to each role (LinkedIn Help). ~2,000 characters is the commonly reported limit, so check the editor.",copyBtn("expAll"," Copy all"),
      exps.map(function(x,i){ var t=expText(x); return '<div class="liexp"><div class="top"><span class="logo">'+E((P(x.c.company)||"?")[0])+'</span><div style="flex:1"><b>'+R(x.r.title)+'</b><div style="font-size:13px;color:var(--wolf-dark)">'+R(x.c.company)+' · '+R(x.r.dates||x.c.dates)+' · '+R(x.c.location)+'</div></div>'+cnt(t.length,LIM.exp)+' <button class="btn xs ghost copy" data-copy="exp'+i+'">'+I("copy")+'</button></div><pre>'+R(t)+'</pre></div>'; }).join(""));
    COPY.expAll=function(){ return exps.map(function(x,i){return COPY["exp"+i]();}).join("\n\n---\n\n"); };
    // skills
    var nSel=pool.filter(function(s){return st.skillSel[s];}).length;
    h+=card("k-skills","target","Skills: Top 5 + full list","Add up to 100 skills (LinkedIn Help) and pick 5 Top Skills in your About section. Recruiter's Skills filter reads your Skills section plus skill keywords in your profile.",copyBtn("top"," Top 5")+copyBtn("skills"," Selected"),
      '<p style="margin:0 0 8px;font-size:13.5px"><b>Top 5 for About:</b> '+(li.topSkills||[]).map(function(s){return '<span class="chip on" style="cursor:default">'+E(P(s))+'</span>';}).join(" ")+'</p><div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0 6px"><b style="font-size:13.5px">Pick list, ordered by importance for '+E(P(li.target))+'</b>'+cnt(nSel,LIM.skills)+'</div><div class="skillgrid">'+pool.map(function(s,i){ var top=(li.topSkills||[]).map(P).indexOf(s)>=0; return '<label class="'+(top?"top":"")+'"><input type="checkbox" data-sk="'+E(s)+'"'+(st.skillSel[s]?" checked":"")+'> '+E(s)+(top?" ★":"")+'</label>'; }).join("")+'</div><p class="help" style="margin:8px 0 0">Only add skills you can talk about in an interview. When you add each skill on LinkedIn, tick the roles where you used it.</p>');
    // featured
    h+=card("k-feat","star","Featured: proof people can click","Featured holds posts, articles, links and media such as images, documents, presentations and video (LinkedIn Help). Put your best proof here.",copyBtn("featured"),
      '<div class="feat">'+feat.map(function(f){ return '<div class="fi"><span class="ic">'+I(f.k==="Link"?"link":f.k==="Media"?"image":"doc")+'</span><div><small>'+E(f.k)+'</small>'+R(f.t)+'</div></div>'; }).join("")+'</div>');
    // banner
    h+=card("k-banner","image","Banner image: 3 templates (1584 × 396)","LinkedIn's recommended cover size, PNG or JPG under 8 MB, no GIFs (LinkedIn Help). Text stays right of center because your photo covers the lower left.",copyBtn("banner"," Copy text"),
      '<div class="grid2"><label class="fld"><span>Banner line</span><input type="text" id="bLine" value="'+E(P(li.banner.line))+'"></label><label class="fld"><span>3 keywords (comma-separated)</span><input type="text" id="bKeys" value="'+E(li.banner.keys.map(P).join(", "))+'"></label></div><div class="banners" style="margin-top:12px">'+["Blueprint blue","Clean wolf gray","Career path"].map(function(n,i){ return '<div class="banner-item"><canvas width="1584" height="396" data-bn="'+i+'"></canvas><div class="bar"><span>'+(i+1)+'. '+n+'</span><span style="display:flex;gap:6px"><button class="btn xs gray" data-bpick="'+i+'">Use in preview</button><button class="btn xs" data-bdl="'+i+'">'+I("download")+' Download PNG</button></span></div></div>'; }).join("")+'</div>');
    // url
    h+=card("k-url","link","Custom profile URL","3–100 characters, letters/numbers/hyphens, no \"linkedin\". You can change it up to 5 times in 6 months, so pick one and keep it (LinkedIn Help).",copyBtn("urls"," Copy all"),
      '<div class="urls">'+urls.map(function(u,i){ var ok=u.length>=3&&u.length<=100&&/^[a-z0-9-]+$/.test(u)&&u.indexOf("linkedin")<0; return '<div class="url"><code>linkedin.com/in/'+E(u)+'</code><span style="display:flex;gap:6px;align-items:center"><span class="cnt'+(ok?"":" over")+'">'+(ok?"valid":"invalid")+'</span><button class="btn xs ghost copy" data-copyraw="'+E(u)+'">'+I("copy")+'</button></span></div>'; }).join("")+'</div><p class="help" style="margin:8px 0 0">Put the same URL on your resume header so recruiters can jump straight to your profile.</p>');
    // recommendations
    h+=card("k-rec","mail","Recommendation request + return the favor","Ask a 1st-degree connection; choose Relationship and Position at the time, then personalize the note (LinkedIn Help). There's no limit on requests, but only one pending request per person.",copyBtn("rec"," Request")+copyBtn("give"," Offer"),
      '<div class="grid2" style="gap:14px"><div><b style="font-size:13px">Request (edit the [brackets])</b><div class="tpl-box" style="margin-top:6px">'+R(rec)+'</div></div><div><b style="font-size:13px">Write one for them first (outline)</b><div class="tpl-box" style="margin-top:6px">'+R(give)+'</div></div></div><p class="help" style="margin:8px 0 0">Aim for 2–3 recommendations: a manager, a peer and a customer, patient family (where allowed) or mentee. Ask right after a win, while it\'s fresh.</p>');
    // OTW
    h+=card("k-otw","eye","Open to Work: choose who sees it","Three visibility options (LinkedIn Help). Add exact job titles, locations, workplace types and start date. Recruiter filters workplace type for Open-to-Work members.",'<label style="font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" id="empChk"'+(st.employed?" checked":"")+'> I\'m currently employed</label>',
      '<div class="otw"><div class="opt'+(st.employed?" rec":"")+'">'+(st.employed?'<span class="tag">Recommended for you</span>':"")+'<b>Recruiters only</b>Visible to LinkedIn Recruiter users. LinkedIn tries to hide it from recruiters at your current company but "can\'t guarantee complete privacy." No photo frame.</div><div class="opt'+(!st.employed?" rec":"")+'">'+(!st.employed?'<span class="tag">Recommended for you</span>':"")+'<b>All LinkedIn members</b>Adds the #OpenToWork photo frame. Everyone sees it, including your current company. Best when you\'re between roles or graduating.</div><div class="opt"><b>Only you</b>Job preferences tune your own job recommendations only. Nobody else sees them.</div></div>'+
      '<div class="tpl-box" style="margin-top:12px">Job titles to add: '+E(P(li.target))+(li.specialty?", "+E(P(li.target))+" ("+E(P(li.specialty).split(/[·|]/)[0].trim())+")":"")+'\nLocations: '+E(d.location||"[City, State]")+' + Remote (if true)\nStart date: Immediately / Flexible\nTip: LinkedIn may switch Open to Work off if you stop answering recruiter InMails, so reply, even with a polite "not now."</div>');
    // photo
    h+=card("k-photo","camera","Photo checklist","Profiles with a photo get up to 2× more views (LinkedIn Help). At least 400 × 400 px, PNG/JPG, under 8 MB, and it must look like you.","",
      '<ul class="checks">'+["Recent photo, face filling about 60% of the frame, shoulders up","Plain or softly blurred background; natural light facing you","Dress like your target job on a good day (scrubs, hi-vis or a blazer are all fine)","No group crops, sunglasses, logos or filters","Same photo on every professional profile so recruiters recognize you"].map(function(t){return '<li class="pass"><span class="dot">✓</span><span>'+E(t)+'</span><span></span></li>';}).join("")+'</ul><p class="help" style="margin:8px 0 0">Creator mode was retired in 2024, so there\'s nothing to switch on. If you post often, you can choose Follow instead of Connect as your main profile button (LinkedIn Help).</p>');
    $("#kitMain").innerHTML=h;
    wire(); drawBanners(); aboutCheck(); checklist();
  }

  function urlIdeas(d,li){
    var n=SR.slug(d.name)||"your-name", parts=n.split("-"), cred=SR.slug((d.credentials||"").split(",").pop()||""), t=SR.slug(P(li.target).split(/[(|]/)[0]).split("-").slice(0,2).join("-"), c=SR.slug(city(d));
    var out=[n, n+(cred?"-"+cred:"-"+t), n+"-"+t, parts[0]+parts[parts.length-1], parts[0][0]+"-"+parts[parts.length-1]+"-"+t, n+(c?"-"+c:"")];
    return out.filter(function(u,i){ return u && out.indexOf(u)===i; }).map(function(u){return u.replace(/-+/g,"-").slice(0,100);}).slice(0,6);
  }
  function recTemplate(d,li){
    var c=(d.experience||[])[0]||{}, b=SR.allBullets(d).slice(0,3).map(function(x){ var t=P(x).split(/,| by | with /)[0]; return "• "+t.charAt(0).toLowerCase()+t.slice(1); });
    return "Hi [Name],\n\nI hope you're doing well! I'm updating my LinkedIn profile as I go after "+P(li.target)+" roles, and a short recommendation from you would mean a lot, since you saw my work at "+(P(c.company)||"[Company]")+" firsthand.\n\nIf you're comfortable, it would help most if you mentioned one or two of these:\n"+(b.join("\n")||"• [a specific project or result]")+"\n• what I'm like to work with when things get busy\n\nNo pressure at all. And I'd be glad to write one for you too.\n\nThank you!\n"+first(d);
  }
  function giveTemplate(d,li){
    return "1. How you know them: \"I worked with [Name] at [Company] for [time], where I was [your role].\"\n2. Their standout strength, with one specific story: \"When [situation], [Name] [did what], and [result].\"\n3. What they're like to work with: [one or two traits, each with an example].\n4. Who should hire them: \"Any team looking for a [role] who [strength] would be lucky to have [Name].\"\n\nKeep it 4–6 sentences, specific and true. Never write a recommendation for skills you didn't see.";
  }
  function featuredIdeas(d,li){
    var out=(li.featured||[]).map(function(t){ var k=/link|site|page|look-?up|github|repo|reviews|tableau|behance/i.test(t)?"Link":/video|photo|image|pdf|poster|deck|carousel|badge|reel|slides|certificate|card/i.test(t)?"Media":"Post"; return {t:t,k:k}; });
    var g={healthcare:"Post: what a great handoff looks like (no patient info)",trades:"Media: before/after photos of clean work (no client info)",transport:"Post: your pre-trip routine in 5 photos",education:"Media: a sample unit plan or student-work gallery (with permission)",sales:"Link: client reviews or recent sales page",tech:"Link: a GitHub repo with a clear README",creative:"Link: portfolio case study with process and results",business:"Link: dashboard or analysis write-up",service:"Post: a customer win story",public:"Media: a commendation or training certificate"}[d.family];
    if(g){ var gt=g.replace(/^\w+:\s*/,""); out.push({t:gt.charAt(0).toUpperCase()+gt.slice(1),k:g.split(":")[0]}); }
    out.push({t:"Your SkillReceipt roadmap progress card or a certificate you just earned",k:"Media"});
    return out;
  }

  /* banners */
  function wrapText(ctx,text,maxW){ var w=text.split(" "),lines=[],cur=""; w.forEach(function(x){ var t=cur?cur+" "+x:x; if(ctx.measureText(t).width>maxW && cur){ lines.push(cur); cur=x; } else cur=t; }); if(cur) lines.push(cur); return lines; }
  function drawBanner(cv,i){
    var ctx=cv.getContext("2d"), W=1584, H=396, line=($("#bLine")||{}).value||P(st.li.banner.line), keys=(($("#bKeys")||{}).value||st.li.banner.keys.map(P).join(",")).split(",").map(function(s){return s.trim();}).filter(Boolean).slice(0,3);
    var F='"Noto Sans", system-ui, sans-serif'; ctx.clearRect(0,0,W,H);
    var tx=560, tw=W-tx-90;
    if(i===0){ // Blueprint blue
      ctx.fillStyle="#004FCB"; ctx.fillRect(0,0,W,H);
      ctx.strokeStyle="rgba(255,255,255,.08)"; ctx.lineWidth=1.5; for(var x=0;x<W;x+=44){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();} for(var y=0;y<H;y+=44){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
      ctx.fillStyle="rgba(255,255,255,.10)"; ctx.beginPath(); ctx.arc(180,330,260,0,7); ctx.fill(); ctx.fillStyle="rgba(255,255,255,.07)"; ctx.beginPath(); ctx.arc(1460,-40,220,0,7); ctx.fill();
      ctx.strokeStyle="#BFD3FF"; ctx.lineWidth=6; ctx.lineCap="round"; ctx.beginPath(); ctx.moveTo(tx,96); ctx.lineTo(tx+90,96); ctx.stroke();
      ctx.fillStyle="#fff"; ctx.font="800 58px "+F; var L=wrapText(ctx,line,tw); L.slice(0,2).forEach(function(l,k){ ctx.fillText(l,tx,170+k*70); });
      var kx=tx, ky=170+Math.min(L.length,2)*70+10; ctx.font="700 26px "+F; keys.forEach(function(k){ var w=ctx.measureText(k).width+44; ctx.fillStyle="rgba(255,255,255,.16)"; rr(ctx,kx,ky,w,48,24); ctx.fill(); ctx.fillStyle="#fff"; ctx.fillText(k,kx+22,ky+33); kx+=w+14; });
    } else if(i===1){ // clean wolf gray
      ctx.fillStyle="#fff"; ctx.fillRect(0,0,W,H);
      ctx.fillStyle="#EEF0F1"; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(500,0); ctx.lineTo(420,H); ctx.lineTo(0,H); ctx.fill();
      ctx.fillStyle="#8C9196"; ctx.beginPath(); ctx.moveTo(500,0); ctx.lineTo(516,0); ctx.lineTo(436,H); ctx.lineTo(420,H); ctx.fill();
      ctx.fillStyle="#004FCB"; ctx.fillRect(tx,80,12,170);
      ctx.fillStyle="#2D2D2D"; ctx.font="800 56px "+F; var L2=wrapText(ctx,line,tw-40); L2.slice(0,2).forEach(function(l,k){ ctx.fillText(l,tx+40,140+k*68); });
      ctx.font="700 26px "+F; var kx2=tx+40, ky2=140+Math.min(L2.length,2)*68+16; keys.forEach(function(k,j){ ctx.fillStyle="#004FCB"; ctx.fillText(k,kx2,ky2); kx2+=ctx.measureText(k).width+18; if(j<keys.length-1){ ctx.fillStyle="#8C9196"; ctx.fillText("•",kx2,ky2); kx2+=34; } });
      ctx.strokeStyle="#D4D2D0"; ctx.lineWidth=2; ctx.strokeRect(W-150,H-110,70,70); ctx.strokeStyle="#004FCB"; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(W-136,H-75); ctx.lineTo(W-120,H-58); ctx.lineTo(W-92,H-92); ctx.stroke();
    } else { // career path on charcoal
      ctx.fillStyle="#2D2D2D"; ctx.fillRect(0,0,W,H);
      ctx.strokeStyle="#606468"; ctx.lineWidth=5; ctx.setLineDash([2,18]); ctx.lineCap="round"; ctx.beginPath(); ctx.moveTo(50,330); ctx.bezierCurveTo(160,330,150,130,260,130); ctx.bezierCurveTo(380,130,350,300,470,300); ctx.bezierCurveTo(600,300,560,62,760,62); ctx.lineTo(1520,62); ctx.stroke(); ctx.setLineDash([]);
      [[50,330,"#8C9196"],[260,130,"#8C9196"],[470,300,"#5592FD"],[1520,62,"#004FCB"]].forEach(function(p){ ctx.fillStyle=p[2]; ctx.beginPath(); ctx.arc(p[0],p[1],16,0,7); ctx.fill(); });
      ctx.strokeStyle="#fff"; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(1511,62); ctx.lineTo(1518,69); ctx.lineTo(1530,55); ctx.stroke();
      ctx.fillStyle="#fff"; ctx.font="800 54px "+F; var L3=wrapText(ctx,line,tw); L3.slice(0,2).forEach(function(l,k){ ctx.fillText(l,tx,175+k*66); });
      ctx.font="700 25px "+F; var kx3=tx, ky3=175+Math.min(L3.length,2)*66+6; keys.forEach(function(k){ var w=ctx.measureText(k).width+40; ctx.strokeStyle="#8C9196"; ctx.lineWidth=2; rr(ctx,kx3,ky3,w,46,23); ctx.stroke(); ctx.fillStyle="#E4E2E0"; ctx.fillText(k,kx3+20,ky3+32); kx3+=w+12; });
    }
  }
  function rr(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
  function drawBanners(){ document.querySelectorAll("canvas[data-bn]").forEach(function(cv){ drawBanner(cv,+cv.getAttribute("data-bn")); }); var pc=$("#ppCover"); if(pc) drawBanner(pc,st.banner); }

  function aboutCheck(){
    var v=$("#aboutEd").value, n=v.length, lines=v.split("\n").filter(Boolean);
    $("#aboutCnt").innerHTML=cnt(n,LIM.about,1500);
    var chk=[
      [lines[0] && lines[0].length<=220,"Hook fits in the first lines"],
      [/\b(I|I'm|I’ve|I've|my)\b/.test(v),"First person"],
      [/•|^- /m.test(v),"Scannable bullets"],
      [(v.match(/\d/g)||[]).length>=4,"Proof with numbers"],
      [/(specialties|skills|tech|stack|tools)\s*:/i.test(v),"Keyword line"],
      [/(connect|message|reach|talk|let's|let’s|send me)/i.test(v),"Call to action"],
      [!/(results[- ]driven|proven track record|go-getter|synergy|detail[- ]oriented)/i.test(v),"No buzzwords"],
      [!/\[[^\]]+\]/.test(v),"No [slots] left"],
      [n>=1500 && n<=2600,"1,500–2,600 characters"]
    ];
    $("#aboutChecks").innerHTML=chk.map(function(c){return '<span class="flag '+(c[0]?"ok":"warn")+'">'+(c[0]?"✓ ":"• ")+E(c[1])+'</span>';}).join("");
    st.aboutOk=chk.filter(function(c){return c[0];}).length>=8;
  }

  /* checklist & completeness */
  var CL=[
    {k:"photo",t:"Professional photo uploaded",w:10,auto:false},
    {k:"banner",t:"Banner image uploaded (1584×396)",w:5,auto:"kit"},
    {k:"headline",t:"Headline: keywords first, ≤220 chars",w:12,auto:"kit"},
    {k:"about",t:"About: 1,500–2,600 chars with hook + CTA",w:12,auto:"about"},
    {k:"top",t:"5 Top Skills pinned in About",w:8,auto:"kit"},
    {k:"skills",t:"Skills section: 30+ relevant skills",w:8,auto:"skills"},
    {k:"exp",t:"Every role has a description + wins",w:12,auto:"kit"},
    {k:"media",t:"Media or links on Featured / roles",w:6,auto:"kit"},
    {k:"lic",t:"Licenses & certifications with dates",w:7,auto:"lic"},
    {k:"edu",t:"Education added",w:4,auto:"edu"},
    {k:"url",t:"Custom URL claimed",w:4,auto:"kit"},
    {k:"recs",t:"2+ recommendations received",w:6,auto:false},
    {k:"otw",t:"Open to Work set on purpose",w:3,auto:false},
    {k:"loc",t:"Location + industry filled in",w:3,auto:false}
  ];
  function checklist(){
    var d=st.doc, ready={kit:true, about:!!st.aboutOk, skills:st.pool.filter(function(s){return st.skillSel[s];}).length>=30, lic:(d.licenses||[]).length>0, edu:(d.education||[]).length>0};
    var key="sr_li_done_"+st.id; try{ st.done=JSON.parse(localStorage.getItem(key)||"{}"); }catch(e){ st.done={}; }
    var score=0, kitScore=0;
    var html=CL.map(function(c){ var r=c.auto&&ready[c.auto]; var done=!!st.done[c.k]; if(done) score+=c.w; if(r||done) kitScore+=c.w;
      return '<li><input type="checkbox" data-done="'+c.k+'"'+(done?" checked":"")+' title="Tick when it\'s live on LinkedIn"><span>'+E(c.t)+'</span><span class="st '+(r?"ready":"todo")+'">'+(r?"kit ready":"you")+'</span></li>'; }).join("");
    $("#clList").innerHTML=html;
    var ring=$("#liRing"); ring.style.setProperty("--p",kitScore); ring.querySelector("b").textContent=kitScore;
    $("#kitReady").innerHTML="<b>"+kitScore+"%</b> of a complete profile is drafted in this kit.";
    $("#liveBar").style.width=score+"%"; $("#liveTxt").textContent=score+"% live on LinkedIn";
    $("#clList").querySelectorAll("[data-done]").forEach(function(cb){ cb.addEventListener("change",function(){ st.done[cb.getAttribute("data-done")]=cb.checked; try{ localStorage.setItem(key,JSON.stringify(st.done)); }catch(e){} checklist(); }); });
  }

  function wire(){
    document.querySelectorAll("[data-copy]").forEach(function(b){ b.addEventListener("click",function(){ var f=COPY[b.getAttribute("data-copy")]; if(f) SR.copy(f(),b); }); });
    document.querySelectorAll("[data-copyraw]").forEach(function(b){ b.addEventListener("click",function(){ SR.copy(b.getAttribute("data-copyraw"),b); }); });
    document.querySelectorAll("[data-hlpick]").forEach(function(b){ b.addEventListener("click",function(){ st.pickHL=+b.getAttribute("data-hlpick"); var y=window.scrollY; render(); window.scrollTo(0,y); }); });
    $("#aboutEd").addEventListener("input",function(){ aboutCheck(); checklist(); });
    document.querySelectorAll("[data-sk]").forEach(function(cb){ cb.addEventListener("change",function(){ st.skillSel[cb.getAttribute("data-sk")]=cb.checked; var y=window.scrollY; render(); window.scrollTo(0,y); }); });
    ["bLine","bKeys"].forEach(function(id){ $("#"+id).addEventListener("input",drawBanners); });
    document.querySelectorAll("[data-bpick]").forEach(function(b){ b.addEventListener("click",function(){ st.banner=+b.getAttribute("data-bpick"); drawBanners(); SR.toast("Preview banner updated"); }); });
    document.querySelectorAll("[data-bdl]").forEach(function(b){ b.addEventListener("click",function(){ var cv=document.querySelector('canvas[data-bn="'+b.getAttribute("data-bdl")+'"]'); var a=document.createElement("a"); a.href=cv.toDataURL("image/png"); a.download=(SR.slug(st.doc.name)||"profile")+"-banner-"+(+b.getAttribute("data-bdl")+1)+".png"; document.body.appendChild(a); a.click(); a.remove(); }); });
    var emp=$("#empChk"); if(emp) emp.addEventListener("change",function(){ st.employed=emp.checked; var y=window.scrollY; render(); window.scrollTo(0,y); });
  }

  function renderInputs(){
    var li=st.li, f=[["target","Target role (exact posting title)"],["specialty","Specialty / niche"],["audience","Who you help"],["outcome","Outcome you create"],["proof","Best proof (a real number)"],["credential","Credential(s)"],["personality","One true trait"]];
    $("#liInputs").innerHTML=f.map(function(x){ return '<label class="fld"><span>'+E(x[1])+'</span><input type="text" data-li="'+x[0]+'" value="'+E(P(li[x[0]]||""))+'"></label>'; }).join("");
    document.querySelectorAll("[data-li]").forEach(function(el){ el.addEventListener("input",function(){ st.li[el.getAttribute("data-li")]=el.value; saveLi(); clearTimeout(st.t); st.t=setTimeout(function(){ var y=window.scrollY; render(); window.scrollTo(0,y); },300); }); });
  }

  /* v11 autosave: the headline inputs you tune are saved per profile in this browser */
  function liKey(){ return "sr_li_inputs_"+st.id; }
  function saveLi(){ if(st.doc && st.doc.isSample) return; try{ localStorage.setItem(liKey(), JSON.stringify(st.li)); var f=$("#savedFlag"); if(f) f.style.visibility="visible"; }catch(e){} }
  function loadLi(){ if(st.doc && st.doc.isSample) return; try{ var o=JSON.parse(localStorage.getItem(liKey())||"null"); if(o) Object.keys(o).forEach(function(k){ if(o[k]) st.li[k]=o[k]; }); }catch(e){} }
  function open(id){
    st.id=id; SR.setCurrentId(id); st.doc=SR.openDoc(id); st.li=deriveLi(st.doc); loadLi(); st.pickHL=0; st.skillSel=null; st.banner=0;
    st.employed = !(st.doc.level==="entry");
    SR.renderPersonaRow($("#personaRow"),id,open);
    var n=$("#sampleNotice"); if(st.doc.isSample){ n.style.display=""; n.querySelector(".who").textContent=st.doc.name+", "+st.doc.label; } else n.style.display="none";
    renderInputs(); render();
  }
  function init(){
    $("#toggleSample").addEventListener("change",function(){ document.body.classList.toggle("hide-sample",!this.checked); });
    var go=function(){ open(st.id); };
    if(document.fonts && document.fonts.load){ document.fonts.load('800 56px "Noto Sans"').then(go,go); } else go();
  }
  document.addEventListener("DOMContentLoaded",init);
  window.SRLinkedIn={open:open,state:st};
})();
