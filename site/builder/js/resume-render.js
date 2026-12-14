/* Resume rendering (HTML preview + plain-text ATS export). Shared by the builder and the LinkedIn kit. */
var SRR = window.SRR = {};
(function(){
  var R = SR.rich, E = SR.esc;
  function has(a){ return a && a.length; }
  function bullets(list){ list=(list||[]).filter(function(b){return String(b).trim();}); return list.length?'<ul>'+list.map(function(b){return '<li>'+R(b)+'</li>';}).join("")+'</ul>':""; }
  function sec(title, inner, key){ return inner?'<section data-sec="'+key+'"><h2>'+E(title)+'</h2>'+inner+'</section>':""; }

  var S = {};
  S.summary = function(d){ return d.summary?sec("Professional Summary",'<p>'+R(d.summary)+'</p>',"summary"):""; };
  S.skills = function(d, side){
    if(!has(d.skills)) return "";
    var t = d.family==="tech"?"Core Skills & Keywords":"Core Skills";
    if(side) return sec(t,'<div class="skills-line">'+d.skills.map(function(s){return '<span>'+R(s)+'</span>';}).join("")+'</div>',"skills");
    return sec(t,'<p class="skills-line">'+d.skills.map(R).join(' <span style="color:#9aa0a6">|</span> ')+'</p>',"skills");
  };
  S.licenses = function(d, side){
    var L=(d.licenses||[]).filter(function(l){return l.name;}); if(!L.length) return "";
    var anyLic = L.some(function(l){return /licen[cs]e|CDL|board/i.test(l.name+" "+l.issuer);});
    var inner = L.map(function(l){
      var meta=[]; if(l.issuer) meta.push(R(l.issuer)); if(l.id) meta.push(R(l.id));
      var dt = (l.issued?("Issued "+R(l.issued)):"")+(l.expires?((l.issued?" · ":"")+"Exp. "+R(l.expires)):"");
      if(side) return '<div class="lic"><b>'+R(l.name)+'</b><br><span class="m">'+meta.join(" · ")+(dt?'<br>'+dt:"")+'</span></div>';
      return '<div class="lic"><div class="row"><span><b>'+R(l.name)+'</b><span class="m">'+(meta.length?", "+meta.join(" · "):"")+'</span></span><span class="dt">'+dt+'</span></div></div>';
    }).join("");
    return sec(anyLic?"Licenses & Certifications":"Certifications", inner, "licenses");
  };
  S.skillGroups = function(d){
    if(!has(d.skillGroups)) return "";
    return sec("Relevant Skills & Accomplishments", d.skillGroups.map(function(g){ return '<div class="entry"><div class="subhead">'+R(g.heading)+'</div>'+bullets(g.bullets)+'</div>'; }).join(""), "skillGroups");
  };
  S.experience = function(d){
    var X=(d.experience||[]).filter(function(c){return c.company||((c.roles||[])[0]||{}).title;}); if(!X.length) return "";
    var inner = X.map(function(c){
      var roles=(c.roles||[]);
      var head='<div class="row"><span><b>'+R(c.company)+'</b>'+(c.location?' <span style="color:#555">· '+R(c.location)+'</span>':"")+'</span><span class="dt">'+R(c.dates)+'</span></div>';
      var body = roles.map(function(r){
        var multi = roles.length>1;
        return '<div class="rolewrap"><div class="row"><span class="role">'+R(r.title)+'</span>'+(multi?'<span class="dt">'+R(r.dates)+'</span>':"")+'</div>'+bullets(r.bullets)+'</div>';
      }).join("");
      return '<div class="entry">'+head+body+'</div>';
    }).join("");
    return sec(d.format==="hybrid"?"Work History":"Professional Experience", inner, "experience");
  };
  S.projects = function(d){
    var P=(d.projects||[]).filter(function(p){return p.name;}); if(!P.length) return "";
    return sec("Projects", P.map(function(p){
      return '<div class="entry"><div class="row"><span><b>'+R(p.name)+'</b>'+(p.stack?' <span style="color:#555">· '+R(p.stack)+'</span>':"")+'</span><span class="dt">'+R(p.link||"")+'</span></div>'+bullets(p.bullets)+'</div>';
    }).join(""), "projects");
  };
  S.education = function(d){
    var X=(d.education||[]).filter(function(e){return e.degree||e.school;}); if(!X.length) return "";
    return sec("Education", X.map(function(e){
      return '<div class="entry"><div class="row"><b>'+R(e.degree)+'</b><span class="dt">'+R(e.date)+'</span></div><div>'+R(e.school)+(e.location?", "+R(e.location):"")+'</div>'+(e.details?'<div style="color:#444">'+R(e.details)+'</div>':"")+'</div>';
    }).join(""), "education");
  };
  S.tools = function(d){
    var k=Object.keys(d.tools||{}).filter(function(x){return d.tools[x];}); if(!k.length) return "";
    return sec(d.family==="tech"?"Technical Skills":"Tools & Technologies", k.map(function(x){ return '<div class="tl"><b>'+R(x)+':</b> <span>'+R(d.tools[x])+'</span></div>'; }).join(""), "tools");
  };
  S.volunteer = function(d){
    var X=(d.volunteer||[]).filter(function(v){return v.role||v.org;}); if(!X.length) return "";
    return sec("Volunteer Experience", X.map(function(v){ return '<div class="entry"><div class="row"><span><b>'+R(v.role)+'</b>, '+R(v.org)+'</span><span class="dt">'+R(v.dates)+'</span></div>'+(v.bullet?bullets([v.bullet]):"")+'</div>'; }).join(""), "volunteer");
  };
  S.awards = function(d){ return has((d.awards||[]).filter(Boolean))?sec("Awards & Recognition", bullets(d.awards),"awards"):""; };
  S.extra = function(d){
    return (d.extra||[]).filter(function(x){return x.heading && has(x.items);}).map(function(x){ return sec(x.heading, bullets(x.items),"extra"); }).join("");
  };

  SRR.SECTION_LABELS = {summary:"Summary",skills:"Core skills",licenses:"Licenses & certifications",skillGroups:"Skill groups (hybrid)",experience:"Experience",projects:"Projects",education:"Education",tools:"Tools / technical skills",volunteer:"Volunteer",awards:"Awards",extra:"Extra sections"};
  SRR.SIDE = ["skills","licenses","tools","awards"];

  SRR.header = function(d){
    var c=[d.location,d.phone,d.email,d.linkedin].filter(Boolean).map(function(x){return '<span>'+R(x)+'</span>';});
    (d.links||[]).forEach(function(l){ if(l && l.url) c.push('<span>'+R(l.url)+'</span>'); });
    return '<div class="r-head"><h1>'+(E(d.name)||'<span style="color:#bbb">Your Name</span>')+(d.credentials?' <span class="cred">'+E(d.credentials)+'</span>':"")+'</h1><div class="r-title">'+(R(d.title)||'<span style="color:#bbb">Target job title | specialty</span>')+'</div><div class="r-contact">'+c.join("")+'</div></div>';
  };

  SRR.html = function(d, layout){
    layout = layout||d.layout||"classic";
    var order=(d.order||[]).slice();
    var foot = d.isSample?'<div class="sample-foot">Fictional sample by SkillReceipt: the person, employers, ID numbers and highlighted figures are invented for illustration.</div>':"";
    if(layout==="modern"){
      var side=order.filter(function(k){return SRR.SIDE.indexOf(k)>=0;}).map(function(k){return S[k](d,true);}).join("");
      var main=order.filter(function(k){return SRR.SIDE.indexOf(k)<0;}).map(function(k){return S[k]?S[k](d):"";}).join("");
      return SRR.header(d)+'<div class="r-side">'+side+'</div><div class="r-main">'+main+foot+'</div>';
    }
    if(layout==="compact"){
      // technical: skills + tools first for fast scanning
      var pri=["summary","skills","tools"]; var rest=order.filter(function(k){return pri.indexOf(k)<0;});
      var o2=pri.filter(function(k){return order.indexOf(k)>=0;}).concat(rest);
      return SRR.header(d)+o2.map(function(k){return S[k]?S[k](d):"";}).join("")+foot;
    }
    return SRR.header(d)+order.map(function(k){return S[k]?S[k](d):"";}).join("")+foot;
  };

  /* ATS plain text: single column, standard headings, pipes for skills (Jobscan guidance) */
  SRR.text = function(d){
    var P=SR.plain, out=[];
    out.push(P(d.name+(d.credentials?", "+d.credentials:"")).toUpperCase());
    if(d.title) out.push(P(d.title));
    out.push([d.location,d.phone,d.email,d.linkedin].concat((d.links||[]).map(function(l){return l.url;})).filter(Boolean).map(P).join(" | "));
    function H(t){ out.push(""); out.push(t.toUpperCase()); }
    (d.order||[]).forEach(function(k){
      if(k==="summary" && d.summary){ H("Professional Summary"); out.push(P(d.summary)); }
      if(k==="skills" && has(d.skills)){ H("Core Skills"); out.push(d.skills.map(P).join(" | ")); }
      if(k==="licenses" && has(d.licenses)){ H("Licenses & Certifications"); d.licenses.forEach(function(l){ if(l.name) out.push("- "+P([l.name,l.issuer,l.id].filter(Boolean).join(", "))+(l.issued?" | Issued "+P(l.issued):"")+(l.expires?" | Expires "+P(l.expires):"")); }); }
      if(k==="skillGroups" && has(d.skillGroups)){ H("Relevant Skills & Accomplishments"); d.skillGroups.forEach(function(g){ out.push(P(g.heading)); (g.bullets||[]).forEach(function(b){ if(b) out.push("- "+P(b)); }); }); }
      if(k==="experience" && has(d.experience)){ H(d.format==="hybrid"?"Work History":"Professional Experience"); d.experience.forEach(function(c){ out.push(P([c.company,c.location].filter(Boolean).join(", "))+(c.dates?" | "+P(c.dates):"")); (c.roles||[]).forEach(function(r){ out.push(P(r.title)+(r.dates&&c.roles.length>1?" | "+P(r.dates):"")); (r.bullets||[]).forEach(function(b){ if(String(b).trim()) out.push("- "+P(b)); }); }); out.push(""); }); }
      if(k==="projects" && has(d.projects)){ H("Projects"); d.projects.forEach(function(p){ out.push(P([p.name,p.stack,p.link].filter(Boolean).join(" | "))); (p.bullets||[]).forEach(function(b){ if(b) out.push("- "+P(b)); }); }); }
      if(k==="education" && has(d.education)){ H("Education"); d.education.forEach(function(e){ if(e.degree||e.school) out.push(P([e.degree,e.school,e.location,e.date].filter(Boolean).join(", "))+(e.details?"\n  "+P(e.details):"")); }); }
      if(k==="tools"){ var ks=Object.keys(d.tools||{}); if(ks.length){ H("Tools & Technologies"); ks.forEach(function(x){ out.push(P(x)+": "+P(d.tools[x])); }); } }
      if(k==="volunteer" && has(d.volunteer)){ H("Volunteer Experience"); d.volunteer.forEach(function(v){ out.push(P([v.role,v.org,v.dates].filter(Boolean).join(", "))); if(v.bullet) out.push("- "+P(v.bullet)); }); }
      if(k==="awards" && has(d.awards)){ H("Awards & Recognition"); d.awards.forEach(function(a){ if(a) out.push("- "+P(a)); }); }
      if(k==="extra"){ (d.extra||[]).forEach(function(x){ if(x.heading){ H(x.heading); (x.items||[]).forEach(function(i){ out.push("- "+P(i)); }); } }); }
    });
    return out.join("\n").replace(/\n{3,}/g,"\n\n").trim()+"\n";
  };
})();
