// expenseadvisor.js — 💡 Expense Advisor. Runs only when you press a button. The app does the math; AI sorts expenses by area and gives advice (ExpenseAdvisor.gs).
(function(root){
"use strict";
const MIX="Mixed or unclear", WAIT="Not sorted yet", LABOR="General labor";
// Obvious ones are sorted by their own words, with no AI. Two areas in one line, or none, goes to the AI.
const WORDS=[["Kitchen",/kitchen|cabinet|counter ?top|backsplash|appliance|refrigerator|fridge|dishwasher|microwave|range hood/],["Bathrooms",/\bbath|vanit|toilet|shower|\btub\b/],["Flooring",/\bfloor(s|ing)?\b|\blvp\b|hardwood|carpet/],["Paint & drywall",/\bpaint|drywall|sheet ?rock|\bprimer\b/],["Roof & exterior",/\broof|shingle|siding|gutter/],["Windows & doors",/\bwindows?\b|\bdoors?\b/],["HVAC",/\bhvac\b|furnace|duct ?work|heat pump|air condition|\bac unit/],["Plumbing",/plumb|water heater|sewer/],["Electrical",/electric|wiring|recessed|light fixture/],["Foundation & structure",/foundation|waterproof|crawl ?space|structural|joist/],["Landscaping",/landscap|\bsod\b|mulch|\bfence|\btree/],["Demo & dumpster",/\bdemo\b|demolition|dumpster|junk|haul/],["Permits & fees",/permit/],["Insulation",/insulation/]];
const BYCAT={"Utilities":"Utilities","Permits":"Permits & fees"};
function rule(x){
  if(BYCAT[x.category]) return BYCAT[x.category];
  const t=String(x.description||"").toLowerCase(), hit=WORDS.filter(w=>w[1].test(t)).map(w=>w[0]);
  if(hit.length===1) return hit[0]; if(hit.length) return "";
  if(x.category==="Demo/Cleanup") return "Demo & dumpster";
  return x.category==="Labor"&&/\b(labou?r|pay|payment|paid|invoice|phase|deposit|draw|balance)\b/.test(t)?LABOR:"";
}
// Order: your fix, then the AI's area, then the words. The words also rescue anything the AI called unclear.
function areaOf(k,x,saved,fixed){ const s=saved[k]; if(s&&(s!==MIX||(fixed||{})[k])) return s; return rule(x)||s||WAIT; }
const resolve=(pid,l,saved,fixed)=>{ const m={}; l.forEach(x=>{ const k=keyOf(pid,x); m[k]=areaOf(k,x,saved,fixed); }); return m; };
const PER_SQFT=["Flooring","Paint & drywall","Roof & exterior","Windows & doors","HVAC","Plumbing","Electrical","Demo & dumpster","Insulation","General labor","Mixed or unclear"];
const n0=v=>{ const x=parseFloat(String(v==null?"":v).replace(/[$,\s]/g,"")); return isNaN(x)?0:x; };
const isSold=p=>/Sold/.test(p.description||""), isGeneral=p=>/No budget/.test(p.description||"");
const keyOf=(pid,x)=>pid+"|"+x.id;
const day=v=>{ const s=String(v||""); if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10); const d=new Date(v); return isNaN(d)?"":d.toISOString().slice(0,10); };
const add=(o,k,v)=>{ o[k]=(o[k]||0)+v; return o; };
const round=o=>{ const r={}; Object.keys(o).sort((a,b)=>o[b]-o[a]).forEach(k=>{ r[k]=Math.round(o[k]); }); return r; };

function totals(pid,expenses,areas,rehabCats){
  const rehab=expenses.filter(x=>rehabCats.includes(x.category)), byArea={}, byVendor={}, byCat={};
  expenses.forEach(x=>add(byCat,x.category||"Other",n0(x.amount)));
  rehab.forEach(x=>{ add(byArea,areas[keyOf(pid,x)]||WAIT,n0(x.amount)); add(byVendor,String(x.vendor||"").trim()||"No vendor",n0(x.amount)); });
  return {spent:rehab.reduce((s,x)=>s+n0(x.amount),0),byArea:round(byArea),byVendor:round(byVendor),byCat:round(byCat),rehab};
}
// Same vendor and amount within 3 days: worth a look, not proof of a mistake.
function twins(expenses){
  const l=expenses.filter(x=>n0(x.amount)>=25&&String(x.vendor||"").trim()).map(x=>({x,a:n0(x.amount),v:String(x.vendor).trim().toLowerCase(),d:day(x.date)})).filter(o=>o.d).sort((a,b)=>a.d<b.d?-1:1), out=[];
  l.forEach((o,i)=>{ for(let j=i+1;j<l.length;j++){ const q=l[j]; if((new Date(q.d)-new Date(o.d))/864e5>3) break; if(q.a===o.a&&q.v===o.v){ out.push([o.x,q.x]); break; } } });
  return out;
}
// What you paid before, adjusted for size where both sizes are known.
function history(list,house){
  const by={};
  list.forEach(p=>Object.keys(p.byArea).forEach(a=>{ let v=p.byArea[a]; if(!(v>0)) return; let how="";
    if(a==="Bathrooms"&&n0(p.baths)&&n0(house.baths)){ v=v/n0(p.baths)*n0(house.baths); how="per bath"; }
    else if(PER_SQFT.includes(a)&&n0(p.sqft)&&n0(house.sqft)){ v=v/n0(p.sqft)*n0(house.sqft); how="per sqft"; }
    (by[a]=by[a]||[]).push({v,how}); }));
  const out={}; Object.keys(by).forEach(a=>{ const l=by[a]; out[a]={avg:Math.round(l.reduce((s,x)=>s+x.v,0)/l.length),n:l.length,scaled:l.every(x=>x.how)?l[0].how:""}; });
  return out;
}
// Deal Leads → coming project. The Deal Checker's repair lines are matched to our areas.
const FROM_DEAL={demo:"Demo & dumpster",roof:"Roof & exterior",exterior:"Roof & exterior",hvac:"HVAC",electrical:"Electrical",plumbing:"Plumbing",drywall:"Paint & drywall",paint:"Paint & drywall",flooring:"Flooring",kitchen:"Kitchen",bathrooms:"Bathrooms",landscape:"Landscaping"};
function fromLead(lead,now){
  const full=lead._full||{}, ed=lead._edits||{}, o=now||{}, pick=(...v)=>{ for(const x of v) if(n0(x)>0) return n0(x); return 0; };
  const rb=full.rehabBreakdown||{}, er=o.rehab||ed.rehab||{}, est={}; let lines=0, other=0;
  Object.keys(FROM_DEAL).forEach(k=>{ const v=o.rehab?n0(o.rehab[k]):pick(er[k],rb[k]); if(v>0){ add(est,FROM_DEAL[k],v); lines+=v; } });
  other=o.rehab?n0(o.rehab.other):pick(er.other,rb.other&&!er.landscape&&!rb.landscape?rb.other:0); lines+=other;
  return {id:"deal-"+lead.id, house:{name:String(lead.address||"").trim()||"Deal with no address",sqft:String(pick(o.sqft,ed.sqft,lead.sqft)||""),baths:String(pick(o.baths,ed.baths,lead.baths)||""),level:"Mid-range flip",max:"",notes:[full.conditionNotes,o.notes||ed.notes2||lead.notes].map(x=>String(x||"").replace(/\s+/g," ").trim()).filter(Boolean).join(" ").slice(0,900)},
    areas:Object.keys(est).length?["General labor"].concat(Object.keys(est),"Permits & fees"):null,
    deal:{ask:pick(o.ask,ed.askPrice,lead.askPrice)||null,arv:pick(o.arv,ed.arv,lead.arvEstimate)||null,offer:pick(lead.suggestedOffer)||null,rehab:Math.round(lines)||pick(lead.rehabEstimate)||null,est:round(est),other:Math.round(other)||null,beds:pick(lead.beds)||null}};
}
// Sent before: keep your own edits, refresh only the deal's numbers.
const mergeComing=(old,c)=>!old?c:Object.assign({},old,{deal:c.deal,house:Object.assign({},old.house,{sqft:old.house.sqft||c.house.sqft,baths:old.house.baths||c.house.baths})});
const Logic={fromLead,mergeComing,rule,areaOf,resolve,totals,twins,history,keyOf,n0};
if(typeof window!=="undefined") window.ExpenseAdvisorLogic=Logic;
if(typeof module!=="undefined"&&module.exports){ module.exports=Logic; return; }

const h=React.createElement,{useState,useEffect}=React;
const $=v=>v==null?"—":(v<0?"-$":"$")+Math.abs(Math.round(v)).toLocaleString("en-US");
const setup=m=>/Unknown action|not defined/i.test(m||"");
const NOTE="💡 Save: ";
const DEFAULT_AREAS=["General labor","Kitchen","Bathrooms","Flooring","Paint & drywall","Electrical","Plumbing","HVAC","Demo & dumpster","Permits & fees","Landscaping"];

function ExpenseAdvisor({api,S,showToast,projects,rehabCats,changeOrders,startId,incoming,onIncoming}){
  const real=projects.filter(p=>!isGeneral(p)), active=real.filter(p=>!isSold(p));
  const [older,setOlder]=useState(false), [tab,setTab]=useState("cut"), [st,setSt]=useState(null), [err,setErr]=useState(""), [busy,setBusy]=useState("");
  const [pid,setPid]=useState(()=>String((active.find(p=>String(p.id)===String(startId))||active[0]||real[0]||{}).id||""));
  const [brief,setBrief]=useState(true), [data,setData]=useState({}), [openArea,setOpenArea]=useState("");
  const [house,setHouse]=useState({name:"",sqft:"",baths:"2",level:"Mid-range flip",max:"",notes:""}), [areas,setAreas]=useState(DEFAULT_AREAS);
  const [learn,setLearn]=useState(null), [sel,setSel]=useState("");
  const BLANK={name:"",sqft:"",baths:"2",level:"Mid-range flip",max:"",notes:""};
  const proj=real.find(p=>String(p.id)===pid), learnIds=learn||(real.some(isSold)?real.filter(isSold):real).map(p=>String(p.id));

  const load=async()=>{ setErr(""); try{ const d=await api("ea.load",{},0); if(!Array.isArray(d.list)) throw new Error("Unknown action"); setSt(d); }catch(x){ setErr(x.message||"error"); } };
  useEffect(()=>{ load(); },[]);
  const coming=st&&st.coming||[], cur=coming.find(c=>c.id===sel);
  const openComing=c=>{ setSel(c?c.id:""); setHouse(Object.assign({},BLANK,c?c.house:{})); setAreas(c&&c.areas||DEFAULT_AREAS); setOlder(false); };
  const keepComing=async c=>{ setSt(o=>Object.assign({},o,{coming:[c].concat((o.coming||[]).filter(x=>x.id!==c.id))})); await api("ea.comingSave",{item:c},0); };
  // a deal just sent over from Deal Leads
  useEffect(()=>{ if(incoming) setTab("plan"); if(!st||!incoming) return;
    const c=mergeComing(coming.find(x=>x.id===incoming.id),incoming); openComing(c); onIncoming();
    keepComing(c).then(()=>showToast("Added to coming projects")).catch(x=>showToast(setup(x.message)?"You can plan it now, but it won't be saved until you update ExpenseAdvisor.gs and deploy a new version.":"It wasn't saved: "+x.message,"error")); },[incoming,!!st]);
  const dropComing=async c=>{ if(!window.confirm("Remove "+c.house.name+" from coming projects? The deal stays in Deal Leads.")) return; try{ await api("ea.comingRemove",{id:c.id},0); setSt(o=>Object.assign({},o,{coming:o.coming.filter(x=>x.id!==c.id)})); if(sel===c.id) openComing(null); }catch(x){ showToast(x.message,"error"); } };
  const fetchExp=async id=>{ const d=await api("getExpenses",{projectId:id}); const l=d.expenses||[]; setData(o=>Object.assign({},o,{[id]:l})); return l; };

  // sort only expenses that have no area yet
  const sortAll=async(ids,got)=>{
    let known=Object.assign({},st.areas); const todo=[];
    ids.forEach(id=>got[id].forEach(x=>{ const k=keyOf(id,x); if(rehabCats.includes(x.category)&&areaOf(k,x,known,st.fixed)===WAIT) todo.push({k,t:[x.description,x.vendor,x.category,x.notes].filter(Boolean).join(" | ").slice(0,220)}); }));
    for(let i=0;i<todo.length;i+=60){ setBusy("Sorting the unclear ones with AI… "+i+" of "+todo.length+" done"); const r=await api("ea.sort",{rows:todo.slice(i,i+60)},0); known=Object.assign(known,r.areas||{}); setSt(o=>Object.assign({},o,{areas:Object.assign({},o.areas,r.areas||{})})); }
    const out={}; ids.forEach(id=>Object.assign(out,resolve(id,got[id],known,st.fixed))); return out;
  };
  const tomorrow=()=>{ const d=new Date(); d.setDate(d.getDate()+1); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
  const tipLine=t=>NOTE+(t.title+". "+t.todo+(t.high?" (AI estimate: "+$(t.low||0)+" to "+$(t.high)+")":"")).slice(0,300);
  const toBrief=async(lines,name,replace)=>{
    const date=tomorrow();
    if(replace){ const c=await api("nl.list",{},0); for(const x of (c.notes||[]).filter(x=>x.date===date&&x.project===name&&String(x.text||"").startsWith(NOTE))) await api("nl.removeNote",{id:x.id},0); }   // a second run replaces the first one's notes
    await api("nl.addNote",{notes:lines.map(text=>({date,text,project:name}))},0);
  };

  const analyze=async()=>{
    if(!proj) return; setErr("");
    try{
      setBusy("Reading expenses…"); const got={}; for(const p of real) got[String(p.id)]=await fetchExp(String(p.id));
      if(!got[pid].length){ showToast("This project has no expenses yet.","error"); setBusy(""); return; }
      const [t,q]=await Promise.all([api("getTasks",{projectId:pid}).catch(()=>({})),api("getQuotes",{projectId:pid}).catch(()=>({}))]);
      const known=await sortAll(Object.keys(got),got);
      setBusy("Looking for savings…");
      const me=totals(pid,got[pid],known,rehabCats), budget=n0(proj.rehabBudget), tw=twins(me.rehab);
      const info={today:new Date().toISOString().slice(0,10),project:{name:proj.name,status:isSold(proj)?"sold":"active",rehabBudget:budget||null,rehabSpent:Math.round(me.spent),rehabLeft:budget?Math.round(budget-me.spent):null,spendByArea:me.byArea,spendByCategory:me.byCat,topVendors:Object.entries(me.byVendor).slice(0,15),
          biggestExpenses:me.rehab.slice().sort((a,b)=>n0(b.amount)-n0(a.amount)).slice(0,30).map(x=>({date:day(x.date),what:String(x.description||"").slice(0,120),vendor:x.vendor||"",amount:n0(x.amount),area:known[keyOf(pid,x)]||MIX})),
          openTasks:(t.tasks||[]).filter(x=>x.status!=="Done").slice(0,50).map(x=>({task:String(x.task||"").slice(0,120),status:x.status,due:day(x.dueDate)})),
          quotes:(q.quotes||[]).slice(0,40).map(x=>({item:x.item,vendor:x.vendor,amount:n0(x.amount),status:x.status})),
          changeOrders:(changeOrders||[]).filter(o=>String(o.projectId)===pid&&o.status!=="Declined").slice(0,30).map(o=>({company:o.company,item:String(o.item).slice(0,160),price:o.price,status:o.status==="New"?"waiting for approval":"approved"}))},
        otherProjects:real.filter(p=>String(p.id)!==pid).map(p=>{ const x=totals(String(p.id),got[String(p.id)],known,rehabCats); return {name:p.name,status:isSold(p)?"sold":"active, not finished",rehabBudget:n0(p.rehabBudget)||null,rehabSpent:Math.round(x.spent),spendByArea:x.byArea,topVendors:Object.entries(x.byVendor).slice(0,8)}; }).filter(x=>x.rehabSpent>0)};
      const r=await api("ea.advise",{project:{id:pid,name:proj.name},data:info,facts:{spent:Math.round(me.spent),budget,twins:tw.slice(0,8).map(([a,b])=>({vendor:a.vendor,amount:n0(a.amount),d1:day(a.date),d2:day(b.date)}))}},0);
      setSt(o=>Object.assign({},o,{runs:[r.run].concat(o.runs)}));
      const top=(r.run.tips||[]).slice(0,3);
      if(brief&&top.length){ try{ await toBrief(top.map(tipLine),proj.name,true); showToast("Done. Top "+top.length+" added to tomorrow's briefing"); }catch(x){ showToast("Analysis is done, but it couldn't be added to the briefing: "+x.message,"error"); } } else showToast("Analysis is done");
    }catch(x){ setErr(x.message||"error"); }
    setBusy("");
  };
  const plan=async()=>{
    if(!house.name.trim()){ showToast("Give the project a name or address.","error"); return; } if(!areas.length){ showToast("Pick at least one area.","error"); return; }
    setErr("");
    try{
      if(cur) keepComing(Object.assign({},cur,{house:Object.assign({},house),areas})).catch(()=>{});
      setBusy("Reading past projects…"); const got={}; for(const id of learnIds) got[id]=await fetchExp(id);
      const known=learnIds.length?await sortAll(learnIds,got):{};
      const hist=history(learnIds.map(id=>Object.assign({byArea:totals(id,got[id],known,rehabCats).byArea},(st.facts||{})[id]||{})),house);
      const d=cur&&cur.deal, use=st.list.filter(a=>areas.includes(a)&&(a!==LABOR||hist[a]));   // with no labor history, each area's price already includes labor
      if(!use.length) throw new Error("Pick at least one area besides General labor.");
      setBusy("Building the budget…");
      const r=await api("ea.plan",{project:{id:cur?cur.id:"",name:house.name.trim()},data:{house:{sqft:n0(house.sqft)||null,bathrooms:n0(house.baths)||null,finishLevel:house.level,pastSpendingNotSorted:hist[MIX]?hist[MIX].avg:null,maxBudget:n0(house.max)||null,notes:house.notes.slice(0,1500),dealCheckerEstimates:d&&Object.keys(d.est||{}).length?d.est:null,dealCheckerRehab:d&&d.rehab||null,ask:d&&d.ask||null,arv:d&&d.arv||null},areas:use.map(a=>({area:a,pastAverage:hist[a]?hist[a].avg:null,projects:hist[a]?hist[a].n:0,adjusted:hist[a]?hist[a].scaled||"not adjusted for size":""}))}},0);
      setSt(o=>Object.assign({},o,{runs:[r.run].concat(o.runs)})); showToast("Budget is ready");
    }catch(x){ setErr(x.message||"error"); }
    setBusy("");
  };
  const fix=async(k,area)=>{ const old=st.areas[k], was=(st.fixed||{})[k]; setSt(o=>Object.assign({},o,{areas:Object.assign({},o.areas,{[k]:area}),fixed:Object.assign({},o.fixed,{[k]:1})})); try{ await api("ea.setArea",{key:k,area},0); }catch(x){ setSt(o=>Object.assign({},o,{areas:Object.assign({},o.areas,{[k]:old}),fixed:Object.assign({},o.fixed,{[k]:was})})); showToast("Couldn't save it: "+x.message,"error"); } };
  const fact=(id,f,v)=>{ const facts=Object.assign({},st.facts,{[id]:Object.assign({},(st.facts||{})[id],{[f]:v})}); setSt(o=>Object.assign({},o,{facts})); return facts; };
  const saveFacts=()=>api("ea.facts",{facts:st.facts},0).catch(x=>showToast("Couldn't save: "+x.message,"error"));
  const remove=async r=>{ if(!window.confirm("Delete this saved result?")) return; try{ await api("ea.remove",{id:r.id},0); setSt(o=>Object.assign({},o,{runs:o.runs.filter(x=>x.id!==r.id)})); }catch(x){ showToast(x.message,"error"); } };

  /* pieces */
  const muted={fontSize:12.5,color:"var(--t-sub)",lineHeight:1.5}, small=v=>Object.assign({},S.btn(v),{fontSize:12,padding:"9px 14px"}), ink={color:"var(--t-ink)"};
  const card=(k,...c)=>h("div",{key:k,style:Object.assign({},S.card,{marginBottom:14})},...c), H=t=>h("div",{style:{fontWeight:800,fontSize:14,color:"var(--t-ink)",marginBottom:8}},t);
  const fld=(label,el)=>h("label",{style:{display:"block",minWidth:0}},h("span",{style:S.label},label),el), grid=(m,...c)=>h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax("+m+"px,1fr))",gap:10}},...c);
  const inp=(k,ph,mode)=>h("input",{style:S.input,value:house[k],placeholder:ph||"",inputMode:mode,onChange:ev=>setHouse(Object.assign({},house,{[k]:ev.target.value}))});
  const chk=(label,val,on,k)=>h("label",{key:k,style:{display:"flex",alignItems:"center",gap:7,fontSize:13,color:"var(--t-ink3)",cursor:"pointer",padding:"5px 0"}},h("input",{type:"checkbox",checked:!!val,onChange:ev=>on(ev.target.checked),style:{width:16,height:16,accentColor:"#d4a017",flexShrink:0}}),label);
  const when=r=>new Date(r.at).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
  const del=r=>h("button",{style:small("danger"),onClick:()=>remove(r)},"Delete");
  const send=(lines,name)=>async()=>{ setBusy("Adding…"); try{ await toBrief(lines,name,false); showToast("Added to tomorrow's briefing"); }catch(x){ showToast(x.message,"error"); } setBusy(""); };

  const Advice=r=>h("div",{key:r.id,"data-testid":"ea-advice"},
    card("s",h("div",{style:{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start"}},H(r.project+", "+when(r)),del(r)),h("div",{style:{fontSize:14,color:"var(--t-ink2)",lineHeight:1.55}},r.summary),
      r.facts&&r.facts.budget>0&&h("div",{style:Object.assign({},muted,{marginTop:8})},"Rehab spent "+$(r.facts.spent)+" of "+$(r.facts.budget)+(r.facts.spent>r.facts.budget?", "+$(r.facts.spent-r.facts.budget)+" over":", "+$(r.facts.budget-r.facts.spent)+" left")+" on that day.")),
    (r.tips||[]).map((t,i)=>card("t"+i,h("div",{style:{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start"}},h("div",{style:Object.assign({fontWeight:800,fontSize:15},ink)},(i+1)+". "+t.title),
        t.high!=null&&h("div",{style:{textAlign:"right",flexShrink:0}},h("div",{style:{fontWeight:800,fontSize:14,color:"var(--t-green)"}},t.low&&t.low!==t.high?$(t.low)+" to "+$(t.high):"Up to "+$(t.high)),h("div",{style:{fontSize:11,color:"var(--t-sub)"}},"AI estimate"))),
      h("div",{style:{fontSize:13.5,color:"var(--t-ink2)",lineHeight:1.55,marginTop:6}},t.todo),h("div",{style:Object.assign({},muted,{marginTop:6})},"Why: "+t.why),
      h("div",{style:{display:"flex",gap:10,alignItems:"center",marginTop:10,flexWrap:"wrap"}},h("span",{style:{fontSize:12,fontWeight:700,color:t.when==="now"?"var(--t-amber)":"var(--t-cyan)"}},t.when==="now"?"This project":"Next project"),h("button",{style:Object.assign({},small("ghost"),{marginLeft:"auto"}),disabled:!!busy,onClick:send([tipLine(t)],r.project)},"Add to briefing")))),
    r.facts&&(r.facts.twins||[]).length>0&&card("tw",H("Possible double entries"),h("div",{style:Object.assign({},muted,{marginBottom:6})},"Same vendor and same amount within 3 days. Check them in Expenses. They may be real."),r.facts.twins.map((x,i)=>h("div",{key:i,style:{fontSize:13,color:"var(--t-ink3)",padding:"5px 0",borderTop:"1px solid var(--t-line)"}},x.vendor+", "+$(x.amount)+": "+x.d1+(x.d1===x.d2?" (twice)":" and "+x.d2)))));

  const Areas=()=>{ const l=data[pid]; if(!l||!st||busy) return null; const m=resolve(pid,l,st.areas,st.fixed), t=totals(pid,l,m,rehabCats), top=Math.max(1,...Object.values(t.byArea)); if(!t.rehab.length) return null;
    return card("areas",H("Where the rehab money went"),h("div",{style:Object.assign({},muted,{marginBottom:8})},"Sorted by the words in each expense, and by AI when those aren't clear. Tap an area to check it and fix any mistakes. Your fixes are kept."),
      Object.keys(t.byArea).map(a=>h("div",{key:a,style:{borderTop:"1px solid var(--t-line)"}},
        h("button",{"aria-expanded":openArea===a,onClick:()=>setOpenArea(openArea===a?"":a),style:{width:"100%",background:"none",border:"none",padding:"9px 0",textAlign:"left",color:"inherit"}},
          h("div",{style:{display:"flex",justifyContent:"space-between",fontSize:13.5,color:"var(--t-ink)"}},h("span",null,a),h("b",null,$(t.byArea[a])+"  "+Math.round(t.byArea[a]/(t.spent||1)*100)+"%")),
          h("div",{style:{height:5,borderRadius:9,background:"var(--t-inset)",marginTop:5}},h("div",{style:{height:5,borderRadius:9,background:a===MIX||a===WAIT?"#6b7280":"var(--t-gold)",width:Math.max(0,t.byArea[a]/top*100)+"%"}}))),
        openArea===a&&t.rehab.filter(x=>m[keyOf(pid,x)]===a).sort((x,y)=>n0(y.amount)-n0(x.amount)).map(x=>h("div",{key:x.id,"data-testid":"ea-line",style:{display:"flex",gap:10,alignItems:"center",padding:"6px 0",flexWrap:"wrap"}},h("span",{style:{flex:"1 1 180px",minWidth:0,fontSize:12.5,color:"var(--t-ink3)",overflowWrap:"anywhere"}},[x.description,x.vendor].filter(Boolean).join(", ")),h("b",{style:{fontSize:12.5}},$(n0(x.amount))),
          h("select",{"aria-label":"Area for "+(x.description||"expense"),style:Object.assign({},S.input,{width:"auto",padding:"5px 8px",fontSize:12}),value:a,onChange:ev=>fix(keyOf(pid,x),ev.target.value)},(a===WAIT?[WAIT]:[]).concat(st.list).map(o=>h("option",{key:o,value:o},o)))))))); };

  const Plan=r=>{ const ok=r.rows.filter(x=>x.target!=null), sum=k=>ok.reduce((s,x)=>s+x[k],0), base=sum("target"), cont=Math.round(base*0.1), tot=base+cont, max=n0(r.input&&r.input.maxBudget), baths=n0(r.input&&r.input.bathrooms), get=a=>ok.find(x=>x.area===a), K=get("Kitchen"), B=get("Bathrooms");
    const cell={padding:"8px 8px",borderTop:"1px solid var(--t-line)",fontSize:13,verticalAlign:"top"}, num=Object.assign({},cell,{textAlign:"right",whiteSpace:"nowrap"}), D=r.input&&r.input.dealCheckerEstimates, dr=n0(r.input&&r.input.dealCheckerRehab), gap=(D?base:tot)-dr;
    const line=NOTE+"Budget for "+r.project+": "+$(tot)+" total"+(K?", kitchen "+$(K.target):"")+(B?", bathrooms "+$(B.target):"")+", with 10% set aside for surprises.";
    return h("div",{key:r.id,"data-testid":"ea-plan"},card("p",h("div",{style:{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start"}},h("div",null,H("Budget: "+r.project),h("div",{style:muted},[when(r),r.input&&r.input.sqft&&r.input.sqft.toLocaleString()+" sqft",baths&&baths+" bath",r.input&&r.input.finishLevel].filter(Boolean).join(" · "))),del(r)),
      h("div",{style:{fontSize:26,fontWeight:900,margin:"10px 0 2px",color:"var(--t-gold)"}},$(tot)),h("div",{style:muted},"Range "+$(sum("low")*1.1)+" to "+$(sum("high")*1.1)+(max?". Your limit is "+$(max)+", so this is "+(tot>max?$(tot-max)+" over":$(max-tot)+" under")+".":"")),
      dr>0&&Math.abs(gap)>=1000&&h("div",{style:{fontSize:13,marginTop:6,lineHeight:1.5,color:gap>0?"var(--t-amber)":"var(--t-green)"}},"The Deal Checker figured "+$(dr)+" for repairs. "+(D?"Before the 10% set aside, this budget is ":"This budget is ")+$(Math.abs(gap))+(gap>0?" higher, so your offer should come down by about that much.":" lower. Get contractor quotes before you raise your offer.")),
      r.input&&r.input.pastSpendingNotSorted>0&&h("div",{style:{fontSize:13,color:"var(--t-amber)",marginTop:6,lineHeight:1.5}},"Not included: your past projects also had about "+$(r.input.pastSpendingNotSorted)+" in Mixed or unclear. Sort those under Cut costs for a better budget."),
      h("div",{style:{overflowX:"auto",marginTop:12}},h("table",{style:{width:"100%",borderCollapse:"collapse",color:"var(--t-ink2)"}},h("thead",null,h("tr",null,["Area","Spend up to","Range","You paid before"].concat(D?["Deal Checker"]:[]).map((x,i)=>h("th",{key:x,style:{textAlign:i?"right":"left",fontSize:11.5,color:"var(--t-sub)",padding:"4px 8px",whiteSpace:"nowrap"}},x)))),
        h("tbody",null,r.rows.map(x=>h("tr",{key:x.area},h("td",{style:cell},h("b",{style:ink},x.area),x.note&&h("div",{style:{fontSize:12,color:"var(--t-sub)",marginTop:2,minWidth:150}},x.note)),h("td",{style:num},h("b",{style:ink},$(x.target)),x.area==="Bathrooms"&&baths>1&&x.target!=null&&h("div",{style:{fontSize:11.5,color:"var(--t-sub)"}},$(x.target/baths)+" each")),h("td",{style:num},x.low==null?"—":$(x.low)+" to "+$(x.high)),h("td",{style:num},x.past!=null?h("span",null,$(x.past),h("div",{style:{fontSize:11.5,color:"var(--t-sub)"}},x.n+" project"+(x.n===1?"":"s"))):h("span",{style:{fontSize:12,color:"var(--t-amber)"}},"AI guess")),D&&h("td",{style:num},D[x.area]?$(D[x.area]):"—"))),
          h("tr",null,h("td",{style:cell},"Set aside for surprises (10%)"),h("td",{style:num},$(cont)),h("td",{style:num}),h("td",{style:num}),D&&h("td",{style:num}))))),
      (r.tips||[]).length>0&&h("div",{style:{marginTop:12}},H("Ways to keep it down"),h("ul",{style:{paddingLeft:18,fontSize:13.5,color:"var(--t-ink2)",lineHeight:1.55}},r.tips.map((t,i)=>h("li",{key:i,style:{marginBottom:4}},t)))),
      h("button",{style:Object.assign({},small("ghost"),{marginTop:12}),disabled:!!busy,onClick:send([line],"")},"Add to briefing"))); };

  const runs=st?st.runs:[], adv=runs.filter(r=>r.kind==="advice"&&r.projectId===pid), plans=runs.filter(r=>r.kind==="plan"&&(!sel||r.projectId===sel));
  const show=(l,F)=>[l[0]&&F(l[0]),l.length>1&&h("button",{key:"o",style:Object.assign({},small("ghost"),{marginBottom:14}),onClick:()=>setOlder(!older)},older?"Hide older results":"Show "+(l.length-1)+" older"),older&&l.slice(1).map(F)];
  const tb=(id,t)=>h("button",{key:id,role:"tab","aria-selected":tab===id,onClick:()=>{setTab(id);setOlder(false);},style:{padding:"10px 16px",background:"transparent",border:"none",borderBottom:"2px solid "+(tab===id?"var(--t-gold)":"transparent"),color:tab===id?"var(--t-ink)":"var(--t-sub)",fontWeight:700,fontSize:13}},t);

  return h("div",{style:{maxWidth:900}},
    h("div",{style:{fontWeight:900,fontSize:20,color:"var(--t-ink)",letterSpacing:"-0.5px"}},"💡 Expense Advisor"),h("div",{style:Object.assign({},muted,{margin:"2px 0 10px"})},"Runs only when you press the button. It never changes your expenses."),
    err&&h("div",{role:"alert",style:{background:"color-mix(in srgb, var(--t-amber) 10%, transparent)",border:"1px solid color-mix(in srgb, var(--t-amber) 40%, transparent)",borderRadius:8,padding:"10px 14px",fontSize:13,color:"var(--t-ink2)",lineHeight:1.5,marginBottom:14}},setup(err)?"One step left: add ExpenseAdvisor.gs to your Apps Script, add its line in Code.gs, then deploy a new version. ":err+" ",h("button",{onClick:()=>st?setErr(""):load(),style:{background:"none",border:"none",color:"var(--t-gold)",fontWeight:700,fontSize:13,textDecoration:"underline"}},st?"Close":"Try again")),
    !st&&!err&&h("div",{style:muted},"Loading…"),
    st&&h("div",null,h("div",{role:"tablist",style:{display:"flex",borderBottom:"1px solid var(--t-line)",marginBottom:16}},tb("cut","Cut costs"),tb("plan","Plan a coming project")),
      tab==="cut"?h("div",null,card("go",grid(220,fld("Project",h("select",{style:S.input,value:pid,disabled:!!busy,onChange:ev=>{setPid(ev.target.value);setOlder(false);setOpenArea("");}},real.map(p=>h("option",{key:p.id,value:String(p.id)},p.name+(isSold(p)?" (sold)":"")))))),
          h("div",{style:{margin:"10px 0"}},chk("Put the top 3 in tomorrow's Daily Briefing",brief,setBrief)),h("button",{style:S.btn(),disabled:!!busy||!proj,onClick:analyze},busy||"Analyze expenses")),
        show(adv,Advice),!adv.length&&h("div",{style:Object.assign({},muted,{marginBottom:14})},"No analysis for this project yet."),Areas())
      :h("div",null,card("coming",H("Coming projects"),
          coming.length?h("div",null,coming.map(c=>h("div",{key:c.id,"data-testid":"ea-coming",style:{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",borderTop:"1px solid var(--t-line)",padding:"9px 0"}},
            h("div",{style:{flex:"1 1 220px",minWidth:0}},h("div",{style:{fontWeight:700,fontSize:14,color:sel===c.id?"var(--t-gold)":"var(--t-ink)",overflowWrap:"anywhere"}},c.house.name),h("div",{style:muted},[c.deal&&c.deal.ask&&"Ask "+$(c.deal.ask),c.deal&&c.deal.arv&&"ARV "+$(c.deal.arv),c.deal&&c.deal.rehab&&"Deal Checker repairs "+$(c.deal.rehab)].filter(Boolean).join(" · ")||"No deal numbers")),
            h("button",{style:small(sel===c.id?"primary":"ghost"),"aria-pressed":sel===c.id,disabled:!!busy,onClick:()=>openComing(c)},sel===c.id?"Open below":"Plan this one"),h("button",{style:small("danger"),disabled:!!busy,onClick:()=>dropComing(c)},"Remove"))),
            sel&&h("button",{style:Object.assign({},small("ghost"),{marginTop:8}),disabled:!!busy,onClick:()=>openComing(null)},"Start a blank one"))
          :h("div",{style:muted},"None yet. In Deal Leads, press Send to coming project on a deal, or fill in the form below.")),
        card("form",grid(180,fld("Name or address",inp("name","e.g. 12 Oak Ave")),fld("Square feet",inp("sqft","1,500","numeric")),fld("Bathrooms to redo",inp("baths","2","decimal")),fld("Finish level",h("select",{style:S.input,value:house.level,onChange:ev=>setHouse(Object.assign({},house,{level:ev.target.value}))},["Rental grade","Mid-range flip","High-end flip"].map(x=>h("option",{key:x},x)))),fld("Most you want to spend (optional)",inp("max","","numeric"))),
          h("div",{style:{margin:"10px 0"}},fld("Notes (optional)",h("textarea",{style:Object.assign({},S.input,{minHeight:60,resize:"vertical"}),value:house.notes,placeholder:"e.g. keep the cabinets, roof is 3 years old",onChange:ev=>setHouse(Object.assign({},house,{notes:ev.target.value}))}))),
          h("div",{style:S.label},"What needs work"),h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))",marginBottom:12}},st.list.filter(a=>a!==MIX).map(a=>chk(a,areas.includes(a),v=>setAreas(v?areas.concat(a):areas.filter(x=>x!==a)),a))),
          h("div",{style:S.label},"Learn from these projects"),h("div",{style:Object.assign({},muted,{marginBottom:6})},"Add size and bathrooms redone so past costs scale to the new house. Leave out projects that aren't finished, because they make costs look too low."),
          real.map(p=>{ const id=String(p.id), f=(st.facts||{})[id]||{}; return h("div",{key:id,style:{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",borderTop:"1px solid var(--t-line)",padding:"6px 0"}},h("div",{style:{flex:"1 1 180px"}},chk(p.name+(isSold(p)?" (sold)":" (active)"),learnIds.includes(id),v=>setLearn(v?learnIds.concat(id):learnIds.filter(x=>x!==id)))),
            ["sqft","baths"].map(k=>h("input",{key:k,"aria-label":p.name+" "+(k==="sqft"?"square feet":"bathrooms redone"),style:Object.assign({},S.input,{width:100,padding:"6px 10px",fontSize:12.5}),inputMode:"decimal",placeholder:k==="sqft"?"Sqft":"Baths",value:f[k]||"",onChange:ev=>fact(id,k,ev.target.value.replace(/[^0-9.,]/g,"")),onBlur:saveFacts}))); }),
          h("button",{style:Object.assign({},S.btn(),{marginTop:14}),disabled:!!busy,onClick:plan},busy||"Build the budget")),
        show(plans,Plan))));
}
root.ExpenseAdvisor=ExpenseAdvisor;
})(typeof window!=="undefined"?window:globalThis);
