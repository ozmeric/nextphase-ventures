// budget.js — 📐 Budget page in each project: materials, labor, limit, quote and what's been paid.
// Each expense can carry a budget line, kept in its notes as [line:Cabinets]. With no tag, the app works it out from the words.
// Paid comes from the project's expenses. The budget itself is saved in the "Project Budgets" tab by ExpenseAdvisor.gs.
// Never put real budgets in this file: the website's files are public.
(function(root){
"use strict";
const A=root.ExpenseAdvisorLogic||(typeof require!=="undefined"?require("./expenseadvisor.js"):null);
const n0=v=>{ const x=parseFloat(String(v==null?"":v).replace(/[$,\s]/g,"")); return isNaN(x)?0:x; };
const LABOR="General labor", WAIT="Not sorted yet";
const AREAS=["Kitchen","Bathrooms","Flooring","Paint & drywall","Roof & exterior","Windows & doors","HVAC","Plumbing","Electrical","Foundation & structure","Landscaping","Demo & dumpster","Permits & fees","Tools & equipment","Utilities","Insulation"];
const uid=()=>Math.random().toString(36).slice(2,10);
const lim=i=>n0(i.m)+n0(i.l), sum=(l,f)=>l.reduce((s,x)=>s+f(x),0);

// ── Which budget line is an expense for? ──
const SURP="Surprise money", CREW="Contractor payment, whole job", TAG=/\s*\[line:([^\]]*)\]/;
const low=v=>String(v||"").toLowerCase().replace(/[\[\]]/g,"").replace(/\s+/g," ").trim();
const tagOf=x=>((String(x&&x.notes||"").match(TAG)||[])[1]||"").trim();
const setTag=(notes,name)=>{ const n=String(notes||"").replace(/\s*\[line:[^\]]*\]/g,"").trim(), t=String(name||"").replace(/[\[\]]/g,"").trim(); return t?(n?n+" ":"")+"[line:"+t+"]":n; };
const named=(bud,t)=>{ const k=low(t); return k?bud.items.find(i=>low(i.name)===k)||bud.items.find(i=>(i.aka||[]).some(a=>low(a)===k)):null; };
// [words in the expense, words in the budget line]
const HINTS=[[/cabinet/,/cabinet/],[/counter ?top|quartz|granite/,/counter/],[/backsplash/,/backsplash/],[/refrigerator|fridge|dishwasher|microwave|\bstove\b|\bappliance/,/appliance/],[/washer (and|&) dryer|\bdryer\b|washing machine/,/dryer/],[/kitchen (sink|faucet)|disposal/,/sink/],
  [/half bath|powder room/,/half bath|powder/],[/\bbath|vanit|toilet|shower|\btub\b/,/^(?!.*(half|powder)).*\bbath/],[/\bwindows?\b/,/window/],[/heat pump|\bhvac\b|furnace|air condition|\bac unit|duct ?work|thermostat/,/heat pump|hvac|\bac\b|heating/],[/\blvp\b|vinyl plank|transition strip/,/\blvp\b|vinyl/],[/hardwood|refinish|sand(ing)? (the )?floor/,/hardwood|refinish/],
  [/\bpaint|drywall|sheet ?rock|\bprimer\b/,/paint|drywall/],[/oil tank/,/oil tank/],[/electric|wiring|recessed|light fixture|\boutlets?\b/,/electric/],[/dumpster|\bdemo\b|demolition|junk|haul/,/dumpster|^demo(?!.*install)/],[/permit|final clean/,/permit/],[/\bdoors?\b|baseboard|\btrim\b|door knob/,/doors?,|\btrim\b|doors? and/],
  [/landscap|\bsod\b|mulch|\bshrub|\byard\b/,/landscap|yard/],[/power ?wash|pressure ?wash|siding|gutter|fascia/,/exterior/],[/smoke (alarm|detector)|\bco detector|carbon monoxide|\bmirrors?\b/,/detector|mirror/]];
function guess(x,bud,area){
  const d=low(x.description).replace(/^return: /,""); if(!d) return null;
  if(/^change order:/.test(d)) return SURP;
  const own=named(bud,d); if(own) return own;
  const side=l=>{ const k=x.category==="Labor"?"l":x.category==="Materials"?"m":""; const f=k?l.filter(i=>n0(i[k])>0):[]; return f.length===1?f[0]:null; };
  if((/kitchen/.test(d)||(x.category==="Labor"&&/cabinet/.test(d)))&&/install|labor|demo/.test(d)&&!/paint/.test(d)){ const i=bud.items.find(i=>i.area==="Kitchen"&&/install/i.test(i.name)&&!/installed/i.test(i.name)); if(i) return i; }
  let hit=[], n=0; HINTS.forEach(([w,l])=>{ if(!w.test(d)) return; const m=bud.items.filter(i=>[i.name].concat(i.aka||[]).some(y=>l.test(low(y)))); if(m.length) n++; m.forEach(i=>{ if(!hit.includes(i)) hit.push(i); }); });
  if(/half bath|powder/.test(d)&&hit.length>1&&hit.every(i=>i.area==="Bathrooms")) hit=hit.filter(i=>/half|powder/i.test(i.name));
  if(hit.length===1) return hit[0]; if(hit.length) return side(hit);
  const inA=bud.items.filter(i=>i.area===area); return inA.length===1?inA[0]:null;
}
// → {item, key, name, how}. key: a line's id, "hold", "crew" or "" (nobody knows yet). how: "you" or "auto".
function lineOf(x,bud,area,exps){
  const out=(v,how)=>v===SURP?{key:"hold",name:SURP,how}:v===CREW?{key:"crew",name:CREW,how}:v?{key:v.id,name:v.name,item:v,how}:{key:"",name:"",how:""};
  const t=tagOf(x); if(t){ if(low(t)===low(SURP)) return out(SURP,"you"); if(low(t)===low(CREW)) return out(CREW,"you"); const i=named(bud,t); if(i) return out(i,"you"); }
  const pre=bud.items.find(i=>(i.ids||[]).includes(String(x.id))); if(pre) return out(pre,"auto");   // sorted ahead of time in the imported file
  const ret=(String(x.notes||"").match(/\[ret:([^\]]+)\]/)||[])[1], o=ret&&(exps||[]).find(y=>String(y.id)===ret&&y!==x&&!/\[ret:/.test(String(y.notes||"")));
  if(o){ const l=lineOf(o,bud,area&&area.of?area.of(o):area); return Object.assign(l,l.key?{how:"auto"}:{}); }
  const a=area&&area.of?area.of(x):area, g=guess(x,bud,a); return g?out(g,"auto"):a===LABOR&&!bud.items.some(i=>i.area===LABOR)?out(CREW,"auto"):out(null);
}

// The whole picture, worked out from the budget, the expenses and approved change orders.
function status(bud,exps,areaMap,pid,rehabCats,orders){
  const rehab=exps.filter(x=>rehabCats.includes(x.category)), of={of:x=>areaMap[pid+"|"+x.id]||WAIT}, by={}, loose={}, todo=[], lines={};
  const known=bud.items.map(i=>i.area), put=(o,k,x,isL,l)=>{ const p=o[k]=o[k]||{m:0,l:0,list:[]}; p[isL?"l":"m"]+=n0(x.amount); p.list.push({x,how:l.how}); };
  rehab.forEach(x=>{ const a=of.of(x), l=lineOf(x,bud,of,exps), isL=x.category==="Labor"||(l.key==="crew")||(!l.key&&a===LABOR); lines[x.id]=l;
    if(l.key) put(by,l.key,x,isL,l); else { put(loose,a,x,isL,l); todo.push(x); } });
  const zero={m:0,l:0,list:[]}, areas=[]; bud.items.forEach(i=>{ if(!areas.includes(i.area)) areas.push(i.area); });
  const rows=areas.map(a=>{ const items=bud.items.filter(i=>i.area===a).map(i=>{ const p=by[i.id]||zero, pl=n0(i.q)>0?n0(i.q):lim(i), pd=p.m+p.l; return Object.assign({},i,{limit:lim(i),plan:pl,paid:pd,left:lim(i)-pd,list:p.list}); });
    const m=sum(items,i=>n0(i.m)), l=sum(items,i=>n0(i.l)), lo=loose[a]||zero, rest=lo.m+lo.l, spare=sum(items,i=>Math.max(0,i.plan-i.paid)), pd=sum(items,i=>i.paid)+rest;
    const paidL=sum(items,i=>(by[i.id]||zero).l)+lo.l;
    return {area:a,items,m,l,limit:m+l,q:sum(items,i=>n0(i.q)),plan:sum(items,i=>i.plan),paid:pd,rest,restList:lo.list,paidL,left:m+l-pd,heading:sum(items,i=>Math.max(i.plan,i.paid))+Math.max(0,rest-spare)}; });
  const extra=Object.keys(loose).filter(a=>!known.includes(a)).map(a=>({area:a,paid:loose[a].m+loose[a].l,list:loose[a].list}));
  const ok=(orders||[]).filter(o=>o.status==="Approved"), openCo=sum(ok.filter(o=>!exps.some(x=>String(x.id)===String(o.id))),o=>n0(o.price));
  // Lump payments to the contractor use up unspent labor limits first; only the rest is extra.
  const crew=by.crew||zero, gl=crew.m+crew.l, sur=by.hold||zero, surprise=sur.m+sur.l, room=sum(rows,r=>Math.max(0,Math.min(r.l-r.paidL,r.heading-r.paid)));
  const hold=n0(bud.hold), planned=sum(rows,r=>r.limit), total=planned+hold, spent=sum(rehab,x=>n0(x.amount)), all=Object.values(by).concat(Object.values(loose));
  const heading=sum(rows,r=>r.heading)+sum(extra,e=>e.paid)+Math.max(0,gl-room)+surprise+openCo;
  return {rows,extra,crew:{paid:gl,list:crew.list},surprise:{paid:surprise,list:sur.list},todo,lines,planned,hold,total,spent,m:sum(rows,r=>r.m),l:sum(rows,r=>r.l),q:sum(rows,r=>r.q),paidM:sum(all,p=>p.m),paidL:sum(all,p=>p.l),
    co:sum(ok,o=>n0(o.price)),coN:ok.length,heading,used:Math.max(0,heading-planned)};
}
const AREA_OF=n=>{ const r=A&&A.rule({description:n,category:""}); return AREAS.includes(r)?r:""; };
function parse(text){
  const rows=[]; let row=[],c="",q=false; text=String(text).replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){ const ch=text[i]; if(q){ if(ch==='"'){ if(text[i+1]==='"'){c+='"';i++;} else q=false; } else c+=ch; } else if(ch==='"') q=true; else if(ch===","){row.push(c);c="";} else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&text[i+1]==="\n") i++; row.push(c); c=""; rows.push(row); row=[]; } else c+=ch; }
  row.push(c); rows.push(row); return rows.map(r=>r.map(x=>x.trim())).filter(r=>r.some(Boolean));
}
function fromCSV(text){
  const r=parse(text), head=(r.shift()||[]).map(x=>x.toLowerCase()), at=k=>head.indexOf(k);
  if(at("item")<0||at("materials")<0||at("labor")<0) throw new Error("The first row needs the columns Area, Item, Materials and Labor.");
  let hold=0; const items=[];
  r.forEach(x=>{ const g=k=>at(k)<0?"":x[at(k)]||"", name=g("item"); if(!name) return; if(/^surprises?\b/i.test(name)){ hold=n0(g("materials"))+n0(g("labor")); return; }
    const a=AREAS.find(y=>y.toLowerCase()===g("area").toLowerCase())||(g("area")===LABOR?LABOR:"")||AREA_OF(name); if(!a) throw new Error('I don\'t know the area "'+g("area")+'" for '+name+"."); items.push({id:uid(),area:a,name:name.slice(0,120),m:n0(g("materials")),l:n0(g("labor")),q:n0(g("quote"))||"",ids:g("expenses").split(/\s+/).filter(Boolean).slice(0,400)}); });
  if(!items.length) throw new Error("That file has no budget lines."); return {items,hold};
}
const cell=v=>{ v=String(v==null?"":v); if(/^[=+\-@]/.test(v)) v="'"+v; return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
const toCSV=b=>[["Area","Item","Materials","Labor","Quote","Expenses"]].concat(b.items.map(i=>[i.area,i.name,n0(i.m)||"",n0(i.l)||"",n0(i.q)||"",(i.ids||[]).join(" ")]),n0(b.hold)?[["","Surprises",n0(b.hold),0,"",""]]:[]).map(r=>r.map(cell).join(",")).join("\r\n");
const Logic={lineOf,guess,tagOf,setTag,SURP,CREW,status,fromCSV,toCSV,n0};
if(typeof module!=="undefined"&&module.exports){ module.exports=Logic; return; }

const h=React.createElement,{useState,useEffect}=React;
const $=v=>(v<0?"-$":"$")+Math.abs(Math.round(v)).toLocaleString("en-US");
const setup=m=>/Unknown action|not defined/i.test(m||"");
const RED="var(--t-red)",GREEN="var(--t-green)",AMB="var(--t-amber)";

function useBudget(api,pid){
  const [st,setSt]=useState({pid:null});
  const load=async()=>{ setSt({pid,busy:true}); try{ const d=await api("ea.budgetGet",{projectId:pid},0); if(!("budget" in d)) throw new Error("Unknown action"); setSt({pid,budget:d.budget,areas:d.areas||{},fixed:d.fixed||{}}); }catch(x){ setSt({pid,err:x.message||"error"}); } };
  useEffect(()=>{ if(pid) load(); },[pid]);
  return {st:st.pid===pid?st:{pid,busy:true},setSt,load};
}
// The list of choices, in the budget's own order
const Options=(bud,first)=>[h("option",{key:"_",value:""},first)].concat(bud.items.reduce((l,i)=>l.includes(i.area)?l:l.concat(i.area),[]).map(a=>h("optgroup",{key:a,label:a},bud.items.filter(i=>i.area===a).map(i=>h("option",{key:i.id,value:i.name},i.name)))),
  h("optgroup",{key:"_o",label:"Other"},h("option",{value:CREW},CREW),h("option",{value:SURP},SURP)));
const areaFor=(st,pid,x)=>A.resolve(pid,[x],st.areas||{},st.fixed||{})[pid+"|"+x.id];
const lineFor=(b,pid,x,exps)=>b&&b.st.budget?lineOf(x,b.st.budget,{of:y=>areaFor(b.st,pid,y)},exps):null;

// In the expense form. value: undefined = follow the app's guess, "" = not sure, or a line's name.
function Field(p){
  const b=p.bud; if(!b||!b.st.budget) return null;
  const g=lineFor(b,p.pid,{id:"new",description:p.form.description,category:p.form.category,notes:p.form._returnOf?"[ret:"+p.form._returnOf+"]":""},p.expenses), auto=p.form._line===undefined, v=auto?(g&&g.name||""):p.form._line;
  return h("div",null,h("label",{style:p.S.label,htmlFor:"bud-line"},"Budget line"),h("select",{id:"bud-line",style:p.S.input,value:v,onChange:ev=>p.set(ev.target.value)},Options(b.st.budget,"Pick a line")),
    h("div",{style:{fontSize:11.5,color:v?"var(--t-mute)":AMB,marginTop:6}},auto&&v?"Picked from the description. Change it if it's wrong.":v===CREW?"Use this when one payment covers many kinds of work.":v===SURP?"Use this for hidden problems that weren't in the plan.":v?"This counts against that line in Budget.":"Pick what this was for, so it counts against the right line."));
}
// A small tag on each expense. Tap it to change the line.
function Tag(p){
  const [open,setOpen]=useState(false), [busy,setBusy]=useState(false), l=lineFor(p.bud,p.pid,p.ex,p.expenses); if(!l) return null;
  const pick=async v=>{ if(!v){ setOpen(false); return; } setBusy(true); await p.save([p.ex],v); setBusy(false); setOpen(false); };
  if(open||p.open) return h("select",{"aria-label":"Budget line for "+p.ex.description,autoFocus:open,disabled:busy,style:Object.assign({},p.S.input,{padding:"6px 8px",fontSize:12.5,width:"auto",maxWidth:240}),value:l.name,onChange:ev=>pick(ev.target.value),onBlur:()=>setOpen(false)},Options(p.bud.st.budget,"Pick a line"));
  return h("button",{type:"button","data-testid":"bud-tag",title:l.how==="auto"?"Picked by the app. Tap to change.":"Tap to change the budget line",onClick:()=>setOpen(true),style:{background:"transparent",border:"1px "+(l.how==="you"?"solid":"dashed")+" "+(l.key?"var(--t-line)":AMB),color:l.key?"var(--t-sub)":AMB,borderRadius:99,padding:"3px 9px",fontSize:11,fontWeight:600,cursor:"pointer",textAlign:"left"}},l.key?l.name+(l.how==="auto"?" (auto)":""):"+ Budget line");
}
// No limits yet: show what each part cost, and compare the total with the project's Rehab Budget.
const calc=(st,p)=>{ const s=calc0(st,p); if(!s.total){ s.bare=true; s.total=n0(p.project.rehabBudget); } return s; };
const calc0=(st,p)=>status(st.budget,p.expenses,A.resolve(String(p.project.id),p.expenses,st.areas,st.fixed),String(p.project.id),p.rehabCats,(p.changeOrders||[]).filter(o=>String(o.projectId)===String(p.project.id)));

function Summary(p){
  const st=p.bud.st, S=p.S, s=st.budget&&!p.loadingExp?calc(st,p):null, over=s&&s.total>0&&s.heading>s.total;
  return h("button",{"data-testid":"bud-summary",onClick:p.go,style:Object.assign({},S.card,{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,width:"100%",marginBottom:16,textAlign:"left",padding:"14px 20px"})},
    h("span",null,h("span",{style:{display:"block",fontWeight:800,fontSize:14,color:"var(--t-ink)"}},"📐 Budget"),h("span",{style:{display:"block",fontSize:12.5,color:over?RED:"var(--t-sub)",marginTop:3}},s?$(s.spent)+(s.total?" paid of "+$(s.total)+". ":" paid. ")+(!s.total?"No Rehab Budget set":s.bare?(over?$(s.heading-s.total)+" over":"Within budget"):over?"Heading "+$(s.heading-s.total)+" over":"On track"):st.err?"Not connected yet":st.busy||p.loadingExp?"Loading…":"No budget yet")),
    h("span",{style:{color:"var(--t-gold)",fontWeight:700,fontSize:13,whiteSpace:"nowrap"}},"Open →"));
}

function View(p){
  const {api,S,showToast,project}=p, pid=String(project.id), {st,setSt,load}=p.bud, [open,setOpen]=useState(null), [all,setAll]=useState(false), [ed,setEd]=useState(null), [saving,setSaving]=useState(false);
  const small=v=>Object.assign({},S.btn(v),{fontSize:12,padding:"9px 14px"}), muted={fontSize:12.5,color:"var(--t-sub)",lineHeight:1.5};
  // A renamed line keeps its old names, so expenses tagged with the old name still count.
  const akaOf=i=>{ const o=st.budget&&st.budget.items.find(x=>x.id===i.id), l=(i.aka||[]).slice(); if(o&&low(o.name)!==low(i.name)&&!l.some(a=>low(a)===low(o.name))) l.push(o.name); return l.filter(a=>low(a)!==low(i.name)).slice(-5); };
  const save=async b=>{ setSaving(true); try{ const clean={items:b.items.filter(i=>String(i.name).trim()).map(i=>({id:i.id,area:i.area,name:String(i.name).replace(/[\[\]]/g,"").trim().slice(0,120),aka:akaOf(i),ids:i.ids||[],m:n0(i.m),l:n0(i.l),q:n0(i.q)||""})),hold:n0(b.hold)};
      if(!clean.items.length) throw new Error("Add at least one line."); const seen={}; clean.items.forEach(i=>{ const k=low(i.name); if(seen[k]) throw new Error('Two lines are called "'+i.name+'". Give each line its own name.'); seen[k]=1; });
      const d=await api("ea.budgetSave",{projectId:pid,project:project.name,budget:clean,base:st.budget?st.budget.updatedAt:""},0); setSt(o=>Object.assign({},o,{budget:d.budget})); setEd(null); showToast("Budget saved"); }
    catch(x){ showToast(x.message,"error"); } setSaving(false); };
  const importFile=async f=>{ if(!f) return; try{ const b=fromCSV(await f.text()); if(st.budget) b.items.forEach(i=>{ const o=named(st.budget,i.name); if(o&&!b.items.some(x=>x.id===o.id)){ i.id=o.id; i.aka=o.aka; if(!i.ids.length) i.ids=o.ids||[]; if(!i.q) i.q=o.q; } }); setEd(b); showToast("Check it, then press Save budget"); }catch(x){ showToast(x.message,"error"); } };
  const download=()=>{ const u=URL.createObjectURL(new Blob(["\uFEFF"+toCSV(st.budget)],{type:"text/csv"})), a=document.createElement("a"); a.href=u; a.download="budget-"+project.name.replace(/[^A-Za-z0-9]+/g,"-")+".csv"; a.click(); setTimeout(()=>URL.revokeObjectURL(u),2000); };
  const imp=(t,v)=>h("label",{style:Object.assign({},small(v),{display:"inline-block",cursor:"pointer",position:"relative"})},t,h("input",{type:"file",accept:".csv","data-testid":"bud-file",style:{position:"absolute",width:1,height:1,opacity:0},onChange:ev=>{importFile(ev.target.files[0]);ev.target.value="";}}));
  const td={padding:"8px 10px",borderTop:"1px solid var(--t-line)",fontSize:13,color:"var(--t-ink2)"}, num=Object.assign({},td,{textAlign:"right",whiteSpace:"nowrap"}), bold={fontWeight:800,color:"var(--t-ink)"};
  const th=(t,i)=>h("th",{key:t,className:i===1||i===2||i===4?"bud-x":undefined,style:{textAlign:i?"right":"left",fontSize:11.5,color:"var(--t-sub)",padding:"6px 10px",whiteSpace:"nowrap"}},t), D=v=>v?$(v):"-";
  const tile=(t,v,sub,c)=>h("div",{key:t,style:{background:"var(--t-inset)",borderRadius:8,padding:"12px 14px"}},h("div",{style:{fontSize:12,color:"var(--t-sub)"}},t),h("div",{style:{fontSize:20,fontWeight:800,color:c||"var(--t-ink)",marginTop:3}},v),h("div",{style:{fontSize:12,color:"var(--t-sub)",marginTop:2}},sub));

  const Edit=()=>{ const set=(id,c)=>setEd(Object.assign({},ed,{items:ed.items.map(i=>i.id===id?Object.assign({},i,c):i)})), tot=sum(ed.items,lim)+n0(ed.hold);
    // What's already paid on each line, worked out from the lines as they are on screen
    const live=p.loadingExp?null:calc(Object.assign({},st,{budget:{items:ed.items.map(i=>Object.assign({},i,{aka:akaOf(i)})),hold:ed.hold}}),p), paid={}; if(live) live.rows.forEach(w=>w.items.forEach(i=>{ paid[i.id]=i.paid; }));
    const pc=(i,left)=>{ const v=paid[i.id]||0, l=lim(i)-v; return h("td",{"data-testid":left?"ed-left":"ed-paid",style:{padding:"4px 8px",textAlign:"right",whiteSpace:"nowrap",fontSize:13,fontWeight:700,color:left&&live&&lim(i)?(l<0?RED:GREEN):"var(--t-ink)"}},!live?"…":left?(lim(i)?(l<0?$(-l)+" over":$(l)):"-"):v?$(v):"-"); };
    const other=live?live.spent-Object.values(paid).reduce((a,b)=>a+b,0):0;
    const f=(i,k,l)=>h("input",{"aria-label":(i.name||"New line")+" "+l,style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,textAlign:"right",width:92}),inputMode:"decimal",value:i[k]===0?"":i[k],placeholder:"0",onChange:ev=>set(i.id,{[k]:ev.target.value})});
    return h("div",{style:S.card},h("div",{style:{fontWeight:800,color:"var(--t-ink)",marginBottom:10}},"Edit budget: "+$(tot),live&&h("div",{"data-testid":"ed-sum",style:{fontWeight:600,fontSize:13,marginTop:4,color:live.spent>tot?RED:"var(--t-sub)"}},$(live.spent)+" paid already. "+(live.spent>tot?$(live.spent-tot)+" over":$(tot-live.spent)+" left")+(Math.abs(other)>=1?". "+$(other)+" of it isn't on one of these lines":""))),
      h("div",{style:{overflowX:"auto"}},h("table",{style:{width:"100%",borderCollapse:"collapse"}},h("thead",null,h("tr",null,["Line","Area","Materials","Labor","Quote","Paid","Left",""].map((t,i)=>h("th",{key:i,style:{textAlign:i===5||i===6?"right":"left",fontSize:11.5,color:"var(--t-sub)",padding:"4px 4px"}},t)))),h("tbody",null,ed.items.map(i=>h("tr",{key:i.id},
        h("td",{style:{padding:4}},h("input",{"aria-label":"Line name",style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,minWidth:150}),value:i.name,placeholder:"e.g. Cabinets",onChange:ev=>set(i.id,{name:ev.target.value})})),
        h("td",{style:{padding:4}},h("select",{"aria-label":(i.name||"New line")+" area",style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,width:150}),value:i.area,onChange:ev=>set(i.id,{area:ev.target.value})},AREAS.concat(LABOR).map(a=>h("option",{key:a,value:a},a)))),
        h("td",{style:{padding:4}},f(i,"m","materials")),h("td",{style:{padding:4}},f(i,"l","labor")),h("td",{style:{padding:4}},f(i,"q","quote")),pc(i),pc(i,1),
        h("td",{style:{padding:4}},h("button",{"aria-label":"Remove "+(i.name||"line"),style:{background:"none",border:"none",color:RED,fontSize:16,padding:"4px 8px"},onClick:()=>setEd(Object.assign({},ed,{items:ed.items.filter(x=>x.id!==i.id)}))},"✕"))))))),
      h("div",{style:{display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap",marginTop:12}},h("button",{style:small("ghost"),onClick:()=>setEd(Object.assign({},ed,{items:ed.items.concat({id:uid(),area:"Kitchen",name:"",m:"",l:"",q:""})}))},"+ Add line"),
        h("label",null,h("span",{style:S.label},"Surprise money"),h("input",{style:Object.assign({},S.input,{width:130,padding:"8px 10px"}),inputMode:"decimal",value:ed.hold,onChange:ev=>setEd(Object.assign({},ed,{hold:ev.target.value}))}))),
      h("div",{style:{display:"flex",gap:8,justifyContent:"flex-end",marginTop:14}},h("button",{style:small("ghost"),disabled:saving,onClick:()=>setEd(null)},"Cancel"),h("button",{style:small(),disabled:saving,onClick:()=>save(ed)},saving?"Saving…":"Save budget"))); };

  const Table=()=>{ const s=calc(st,p), over=s.heading-s.total;
    const share=v=>s.spent>0?(v>0&&v/s.spent<.005?"under 1":Math.round(v/s.spent*100))+"% of all spending":"", pct=v=>s.spent>0&&v?(v>0&&v/s.spent<.005?"<1%":Math.round(v/s.spent*100)+"%"):"-";
    const toggle=k=>setOpen(open===k?null:k);
    const paidCell=(k,v,list,name)=>list&&list.length?h("button",{type:"button","aria-expanded":open===k,"aria-label":"Show expenses for "+name,onClick:()=>toggle(k),style:{background:"none",border:"none",color:"var(--t-gold)",fontWeight:700,fontSize:13,padding:"2px 0",cursor:"pointer",textDecoration:"underline"}},$(v)):D(v);
    const line=(k,name,m,l,li,q,paid,left,o)=>h("tr",{key:k,"data-testid":o&&o.id||"bud-row",style:{background:o&&o.bg||"transparent"}},h("td",{style:Object.assign({},td,o&&o.sub?{paddingLeft:26}:bold)},name),h("td",{className:"bud-x",style:num},m),h("td",{className:"bud-x",style:num},l),h("td",{style:Object.assign({},num,bold)},li),h("td",{className:"bud-x",style:Object.assign({},num,o&&o.qOver?{color:RED,fontWeight:700}:{})},q),h("td",{style:num},paid),h("td",{style:Object.assign({},num,left==null?{}:{fontWeight:700,color:typeof left==="string"?"var(--t-ink2)":left<0?RED:GREEN})},typeof left==="string"?left:left==null?"":left<0?$(-left)+" over":$(left)));
    const more=(k,list)=>open===k&&list&&list.length?[h("tr",{key:k+"-list","data-testid":"bud-list"},h("td",{colSpan:7,style:{padding:"4px 10px 12px 26px",background:"var(--t-inset)"}},list.map(({x})=>h("div",{key:x.id,style:{display:"flex",gap:10,alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",padding:"6px 0",fontSize:12.5,color:"var(--t-ink2)"}},h("span",{style:{flex:"1 1 180px"}},x.description+(x.vendor?" · "+x.vendor:"")),h("b",null,$(n0(x.amount))),h(Tag,{bud:p.bud,pid,ex:x,expenses:p.expenses,S,save:p.saveLine})))))]:[];
    const item=(i,sub,area)=>[line(i.id,i.name,D(n0(i.m)),D(n0(i.l)),D(i.limit),D(n0(i.q)),paidCell(i.id,i.paid,i.list,i.name),s.bare?pct(i.paid):i.limit?i.left:"no limit",{sub,id:sub?"bud-item":"bud-row",qOver:n0(i.q)>i.limit})].concat(more(i.id,i.list));
    const rest=r=>r.rest||r.restList.length?[line("r"+r.area,r.area+", no line picked","","","-","",paidCell("r"+r.area,r.rest,r.restList,r.area+" with no line"),null,{sub:1,id:"bud-rest"})].concat(more("r"+r.area,r.restList)):[];
    const todo=s.todo.slice().sort((a,b)=>Math.abs(n0(b.amount))-Math.abs(n0(a.amount))), show=all?todo:todo.slice(0,6);
    return h("div",null,
      todo.length>0&&h("div",{"data-testid":"bud-todo",style:Object.assign({},S.card,{marginBottom:14,borderColor:AMB})},h("div",{style:{fontWeight:800,fontSize:14,color:"var(--t-ink)"}},todo.length===1?"1 expense needs a budget line":todo.length+" expenses need a budget line"),h("div",{style:Object.assign({},muted,{margin:"3px 0 8px"})},"Pick what each one was for. It saves right away."),
        show.map(x=>h("div",{key:x.id,style:{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",padding:"8px 0",borderTop:"1px solid var(--t-line)",fontSize:13,color:"var(--t-ink2)"}},h("span",{style:{flex:"1 1 180px"}},x.description,h("span",{style:{display:"block",fontSize:11.5,color:"var(--t-sub)"}},[x.vendor,x.category].filter(Boolean).join(" · "))),h("b",null,$(n0(x.amount))),h(Tag,{open:true,bud:p.bud,pid,ex:x,expenses:p.expenses,S,save:p.saveLine}))),
        todo.length>show.length&&h("button",{style:Object.assign({},small("ghost"),{marginTop:8}),onClick:()=>setAll(true)},"Show all "+todo.length)),
      h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10,marginBottom:14}},tile("Paid so far",$(s.spent),s.total?"of "+$(s.total):"No Rehab Budget set"),s.bare?s.total>0&&tile(over>0?"Over budget":"Under budget",$(Math.abs(over)),Math.round(Math.abs(over)/s.total*100)+"% "+(over>0?"over":"under"),over>0?RED:GREEN):tile("Heading to",$(s.heading),over>0?$(over)+" over budget":$(-over)+" under budget",over>0?RED:GREEN),
        !s.bare&&tile("Surprise money left",$(Math.max(0,s.hold-s.used)),"of "+$(s.hold)+(s.coN?". Approved change orders: "+$(s.co):""),s.used>s.hold?RED:s.used>s.hold/2?AMB:null),tile("Labor paid",$(s.paidL),s.bare?share(s.paidL):"of "+$(s.l)+" planned",!s.bare&&s.paidL>s.l?RED:null),tile("Materials paid",$(s.paidM),s.bare?share(s.paidM):"of "+$(s.m)+" planned",!s.bare&&s.paidM>s.m?RED:null)),
      h("div",{style:Object.assign({},S.card,{padding:"8px 6px",overflowX:"auto"})},h("table",{className:"bud-t",style:{width:"100%",borderCollapse:"collapse"}},h("thead",null,h("tr",null,["Part of the house","Materials","Labor","Limit","Quote","Paid",s.bare?"Share":"Left"].map(th))),h("tbody",null,
        s.rows.map(r=>r.items.length===1?item(r.items[0]).concat(rest(r)):[line(r.area,r.area,D(r.m),D(r.l),D(r.limit),D(r.q),D(r.paid),s.bare?pct(r.paid):r.limit?r.left:"no limit",{bg:"var(--t-inset)"})].concat(...r.items.map(i=>item(i,1)),rest(r))),
        s.crew.list.length>0&&[line("crew","Contractor payments, whole job","","","-","",paidCell("crew",s.crew.paid,s.crew.list,"contractor payments"),null)].concat(more("crew",s.crew.list)),
        s.extra.map(e=>[line("x"+e.area,e.area===WAIT||e.area==="Mixed or unclear"||e.area===LABOR?"No line picked yet":e.area+" (not in budget)","","","-","",paidCell("x"+e.area,e.paid,e.list,e.area),null)].concat(more("x"+e.area,e.list))),
        !s.bare&&line("plan","Planned total",$(s.m),$(s.l),$(s.planned),D(s.q),"",null,{bg:"var(--t-inset)",id:"bud-total"}),(!s.bare||s.surprise.list.length>0)&&line("hold","Surprises","","",D(s.hold),"",paidCell("hold",s.surprise.paid,s.surprise.list,"surprises"),s.bare?pct(s.surprise.paid):s.hold-s.surprise.paid),more("hold",s.surprise.list),line("tot",s.bare?"Total":"Total budget","","",D(s.total),"",$(s.spent),s.total?s.total-s.spent:null,{bg:"var(--t-inset)",id:"bud-grand"})))),
      h("div",{style:Object.assign({},muted,{marginTop:10})},"Paid fills in from this project's Expenses, by budget line. Tap a gold amount to see what's behind it or move an expense. "+(s.bare?"This budget has no limits yet. Press Edit and add what you planned for each part, and the page will show where you went over.":"Heading to uses your quotes where you have them, otherwise the limits.")),
      !s.bare&&n0(project.rehabBudget)>0&&Math.abs(n0(project.rehabBudget)-s.total)>=1&&h("div",{style:Object.assign({},muted,{marginTop:6,color:AMB})},"This project's Rehab Budget is set to "+$(n0(project.rehabBudget))+", but this budget adds up to "+$(s.total)+". Edit the project to make them match."),
      h("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}},h("button",{style:small("ghost"),onClick:download},"Download"),imp("Replace from file","ghost"))); };

  return h("div",{style:{maxWidth:980}},h("div",{style:{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",marginBottom:16}},h("div",null,h("div",{style:{fontWeight:900,fontSize:20,color:"var(--t-ink)",letterSpacing:"-0.5px"}},"📐 Budget"),h("div",{style:muted},project.name)),st.budget&&!ed&&h("button",{style:small(),onClick:()=>setEd({items:st.budget.items.map(i=>Object.assign({},i)),hold:st.budget.hold})},"Edit and add quotes")),
    st.err?h("div",{role:"alert",style:Object.assign({},S.card,{fontSize:13,color:"var(--t-ink2)"})},setup(st.err)?"One step left: paste the new ExpenseAdvisor.gs into Apps Script and deploy a new version. ":"Couldn't load the budget: "+st.err+" ",h("button",{style:{background:"none",border:"none",color:"var(--t-gold)",fontWeight:700,fontSize:13,textDecoration:"underline"},onClick:load},"Try again"))
    :ed?Edit():st.busy||p.loadingExp?h("div",{style:muted},"Loading…"):st.budget?Table()
    :h("div",{style:Object.assign({},S.card,{textAlign:"center",padding:"36px 16px"})},h("div",{style:{fontWeight:700,color:"var(--t-ink)",marginBottom:6}},"No budget for this project yet"),h("div",{style:Object.assign({},muted,{marginBottom:16})},"Import a budget file, or start with the usual areas and fill in your numbers."),
      h("div",{style:{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}},imp("Import budget file"),h("button",{style:small("ghost"),onClick:()=>setEd({hold:"",items:["Kitchen","Bathrooms","Windows & doors","HVAC","Flooring","Paint & drywall","Plumbing","Electrical","Demo & dumpster","Permits & fees","Landscaping"].map(a=>({id:uid(),area:a,name:a,m:"",l:"",q:""}))})},"Start with the usual areas"))));
}
root.ProjectBudget={View,Summary,Field,Tag,useBudget,lineFor,Options,tagOf,setTag};
})(typeof window!=="undefined"?window:globalThis);
