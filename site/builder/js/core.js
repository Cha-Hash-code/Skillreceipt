/* SkillReceipt builder core: shared helpers for the resume builder and LinkedIn kit. */
var SR = window.SR = window.SR || {};
SR.KEY = "sr_builder_doc_v1";

SR.esc = function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];}); };
/* {{x}} → highlighted sample metric; [slot] → highlighted slot */
SR.rich = function(s){
  var h = SR.esc(s);
  h = h.replace(/\{\{([\s\S]*?)\}\}/g,'<span class="smp" title="Sample number in a fictional example">$1</span>');
  h = h.replace(/\[([^\]\n]{1,60})\]/g,'<span class="slot">[$1]</span>');
  return h;
};
SR.plain = function(s){ return String(s==null?"":s).replace(/\{\{|\}\}/g,""); };
SR.clone = function(o){ return JSON.parse(JSON.stringify(o)); };

SR.icons = {
  healthcare:'<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/><path d="M12 9v5M9.5 11.5h5"/>',
  trades:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  transport:'<rect x="1" y="6" width="13" height="10" rx="1"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  education:'<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  sales:'<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  tech:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
  creative:'<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z"/>',
  business:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  service:'<path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 8V6"/>',
  public:'<path d="M12 2 4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5z"/>',
  web3:'<rect x="2" y="9" width="8" height="6" rx="3"/><rect x="14" y="9" width="8" height="6" rx="3"/><path d="M10 12h4"/>',
  shield:'<path d="M12 2 4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  doc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  star:'<path d="m12 2 3 7 7 .6-5.3 4.6L18.5 22 12 18l-6.5 4 1.8-7.8L2 9.6 9 9z"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bag:'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
  award:'<circle cx="12" cy="8" r="6"/><path d="M8.2 13 7 22l5-3 5 3-1.2-9"/>',
  cap:'<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  tool:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  up:'<path d="m18 15-6-6-6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  print:'<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  wand:'<path d="m15 4 5 5L9 20H4v-5z"/><path d="M13 6l5 5"/>',
  route:'<circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  sparkle:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
  camera:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'
};
SR.icon = function(n, cls){ return '<svg class="i '+(cls||"")+'" viewBox="0 0 24 24" aria-hidden="true">'+(SR.icons[n]||SR.icons.doc)+'</svg>'; };
SR.personaIcon = function(p){ return p.id==="web3"?"web3":(p.id==="changer"?"shield":p.family); };

SR.blankDoc = function(){
  return {id:"mine", isSample:false, family:"business", layout:"classic", name:"", credentials:"", title:"", location:"", phone:"", email:"", linkedin:"", links:[],
    summary:"", skills:[], licenses:[], experience:[{company:"",location:"",dates:"",li:"",roles:[{title:"",dates:"",bullets:[""]}]}],
    projects:[], education:[{degree:"",school:"",location:"",date:"",details:""}], tools:{}, volunteer:[], awards:[], extra:[], skillGroups:[],
    order:["summary","skills","experience","projects","licenses","education","tools","volunteer","awards","extra"], li:{}};
};
SR.fromPersona = function(id){
  var p = (window.SR_PERSONAS||[]).filter(function(x){return x.id===id;})[0];
  if(!p) return SR.blankDoc();
  var d = SR.clone(p); d.isSample = true; d.skillGroups = d.skillGroups||[]; d.extra = d.extra||[]; d.links=d.links||[]; d.li=d.li||{};
  if(d.skillGroups.length && d.order.indexOf("skillGroups")<0) d.order.splice(2,0,"skillGroups");
  return d;
};
/* Storage: the user's own resume lives under KEY; which document is open lives under CUR.
   Samples are never persisted (they reload fresh), so the user's data can't be overwritten by a sample. */
SR.CUR = "sr_builder_current_v1";
SR.load = function(){ try{ var s = localStorage.getItem(SR.KEY); return s?JSON.parse(s):null; }catch(e){ return null; } };
SR.save = function(doc){ if(doc && doc.isSample) return false; try{ localStorage.setItem(SR.KEY, JSON.stringify(doc)); return true; }catch(e){ return false; } };
/* Params come from ?p= (multi-file) or window.SR_EMBED_PARAMS (single-file preview, injected into the frame). */
SR.param = function(name){ var src=(location.search||"")+"&"+(window.SR_EMBED_PARAMS||""); var m=src.match(new RegExp("[?&]"+name+"=([A-Za-z0-9_-]+)")); return m?m[1]:null; };
SR.getCurrentId = function(){ var q=SR.param("p"); if(q) return q; try{ return localStorage.getItem(SR.CUR)||"rn"; }catch(e){ return "rn"; } };
SR.setCurrentId = function(id){ try{ localStorage.setItem(SR.CUR,id); }catch(e){} };
SR.openDoc = function(id){ if(id==="new"){ return SR.load()||SR.blankDoc(); } /* "new" never wipes: the account page clears the draft before linking here, so a refresh can't erase work */ if(id==="mine"){ return SR.load()||SR.blankDoc(); } return SR.fromPersona(id); };

SR.toast = function(msg){
  var t = document.getElementById("toast");
  if(!t){ t=document.createElement("div"); t.id="toast"; t.className="toast"; t.setAttribute("role","status"); document.body.appendChild(t); }
  t.innerHTML = SR.icon("check")+" "+SR.esc(msg); t.classList.add("on");
  clearTimeout(SR._tt); SR._tt = setTimeout(function(){ t.classList.remove("on"); }, 2300);
};
SR.copy = function(text, btn){
  text = SR.plain(text);
  function ok(){ if(btn){ var o=btn.innerHTML; btn.classList.add("done"); btn.innerHTML=SR.icon("check")+" Copied"; setTimeout(function(){btn.classList.remove("done"); btn.innerHTML=o;},1500);} SR.toast("Copied. Paste it where you need it."); }
  function fallback(){ var ta=document.createElement("textarea"); ta.value=text; ta.style.position="fixed"; ta.style.opacity="0"; document.body.appendChild(ta); ta.select(); try{ document.execCommand("copy"); ok(); }catch(e){ SR.toast("Copy blocked: select the text and press Ctrl+C."); } document.body.removeChild(ta); }
  if(navigator.clipboard && window.isSecureContext){ navigator.clipboard.writeText(text).then(ok, fallback); } else fallback();
};
SR.download = function(name, text, type){
  var a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:type||"text/plain"})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(function(){URL.revokeObjectURL(a.href); a.remove();},500);
};
SR.allBullets = function(doc){
  var out=[]; (doc.experience||[]).forEach(function(c){ (c.roles||[]).forEach(function(r){ (r.bullets||[]).forEach(function(b){ if(String(b).trim()) out.push(b); }); }); });
  (doc.skillGroups||[]).forEach(function(g){ (g.bullets||[]).forEach(function(b){ if(String(b).trim()) out.push(b); }); });
  return out;
};
SR.slug = function(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""); };

/* Persona picker strip (shared) */
SR.renderPersonaRow = function(el, currentId, onPick){
  var html = (window.SR_PERSONAS||[]).map(function(p){
    return '<button class="pcard'+(p.id===currentId?' on':'')+'" data-id="'+p.id+'"><span class="ic">'+SR.icon(SR.personaIcon(p))+'</span><b>'+SR.esc(p.label)+'</b><small>'+SR.esc(p.name)+' · '+SR.esc(p.stage)+'</small></button>';
  }).join("");
  html += '<button class="pcard blank'+(currentId==="mine"?' on':'')+'" data-id="mine"><span class="ic">'+SR.icon("user")+'</span><b>My own resume</b><small>Start blank or keep editing yours</small></button>';
  el.innerHTML = html;
  el.querySelectorAll(".pcard").forEach(function(b){ b.addEventListener("click", function(){ onPick(b.getAttribute("data-id")); }); });
};
