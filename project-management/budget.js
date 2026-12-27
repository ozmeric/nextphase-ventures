// budget.js — 📐 Budget page in each project: materials, labor, limit, quote and what's been paid.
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

// The whole picture, worked out from the budget, the expenses and approved change orders.
function status(bud,exps,areaMap,pid,rehabCats,orders){
  const rehab=exps.filter(x=>rehabCats.includes(x.category)), paid={};
  rehab.forEach(x=>{ const a=areaMap[pid+"|"+x.id]||WAIT, p=paid[a]=paid[a]||{m:0,l:0}, isL=x.category==="Labor"||a===LABOR; p[isL?"l":"m"]+=n0(x.amount); });
  const areas=[]; bud.items.forEach(i=>{ if(!areas.includes(i.area)) areas.push(i.area); });
  const rows=areas.map(a=>{ const items=bud.items.filter(i=>i.area===a), m=sum(items,i=>n0(i.m)), l=sum(items,i=>n0(i.l)), p=paid[a]||{m:0,l:0}, limit=m+l;
    const plan=sum(items,i=>n0(i.q)>0?n0(i.q):lim(i)), pd=p.m+p.l;
    return {area:a,items,m,l,limit,q:sum(items,i=>n0(i.q)),plan,paid:pd,paidM:p.m,paidL:p.l,left:limit-pd}; });
  const extra=Object.keys(paid).filter(a=>!areas.includes(a)).map(a=>({area:a,paid:paid[a].m+paid[a].l}));
  const ok=(orders||[]).filter(o=>o.status==="Approved"), openCo=sum(ok.filter(o=>!exps.some(x=>String(x.id)===String(o.id))),o=>n0(o.price));
  // Lump payments to the contractor use up unspent labor limits first; only the rest is extra.
  const gl=paid[LABOR]&&!areas.includes(LABOR)?paid[LABOR].l:0, room=sum(rows,r=>Math.max(0,Math.min(r.l-r.paidL,r.plan-r.paid)));
  const hold=n0(bud.hold), planned=sum(rows,r=>r.limit), total=planned+hold, spent=sum(rehab,x=>n0(x.amount));
  const heading=sum(rows,r=>Math.max(r.plan,r.paid))+sum(extra.filter(e=>e.area!==LABOR),e=>e.paid)+Math.max(0,gl-room)+openCo;
  return {rows,extra,planned,hold,total,spent,m:sum(rows,r=>r.m),l:sum(rows,r=>r.l),q:sum(rows,r=>r.q),paidM:sum(Object.values(paid),p=>p.m),paidL:sum(Object.values(paid),p=>p.l),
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
    const a=AREAS.find(y=>y.toLowerCase()===g("area").toLowerCase())||(g("area")===LABOR?LABOR:"")||AREA_OF(name); if(!a) throw new Error('I don\'t know the area "'+g("area")+'" for '+name+"."); items.push({id:uid(),area:a,name:name.slice(0,120),m:n0(g("materials")),l:n0(g("labor")),q:n0(g("quote"))||""}); });
  if(!items.length) throw new Error("That file has no budget lines."); return {items,hold};
}
const cell=v=>{ v=String(v==null?"":v); if(/^[=+\-@]/.test(v)) v="'"+v; return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
const toCSV=b=>[["Area","Item","Materials","Labor","Quote"]].concat(b.items.map(i=>[i.area,i.name,n0(i.m),n0(i.l),n0(i.q)||""]),[["","Surprises",n0(b.hold),0,""]]).map(r=>r.map(cell).join(",")).join("\r\n");
const Logic={status,fromCSV,toCSV,n0};
if(typeof module!=="undefined"&&module.exports){ module.exports=Logic; return; }

const h=React.createElement,{useState,useEffect}=React;
const $=v=>(v<0?"-$":"$")+Math.abs(Math.round(v)).toLocaleString("en-US");
const setup=m=>/Unknown action|not defined/i.test(m||"");
const RED="var(--t-red)",GREEN="var(--t-green)",AMB="var(--t-amber)";

function useBudget(api,pid){
  const [st,setSt]=useState({pid:null});
  const load=async()=>{ setSt({pid,busy:true}); try{ const d=await api("ea.budgetGet",{projectId:pid},0); if(!("budget" in d)) throw new Error("Unknown action"); setSt({pid,budget:d.budget,areas:d.areas||{},fixed:d.fixed||{}}); }catch(x){ setSt({pid,err:x.message||"error"}); } };
  useEffect(()=>{ if(pid) load(); },[pid]);
  return [st.pid===pid?st:{pid,busy:true},setSt,load];
}
const calc=(st,p)=>status(st.budget,p.expenses,A.resolve(String(p.project.id),p.expenses,st.areas,st.fixed),String(p.project.id),p.rehabCats,(p.changeOrders||[]).filter(o=>String(o.projectId)===String(p.project.id)));

function Summary(p){
  const [st]=useBudget(p.api,String(p.project.id)), S=p.S, s=st.budget&&!p.loadingExp?calc(st,p):null, over=s&&s.heading>s.total;
  return h("button",{"data-testid":"bud-summary",onClick:p.go,style:Object.assign({},S.card,{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,width:"100%",marginBottom:16,textAlign:"left",padding:"14px 20px"})},
    h("span",null,h("span",{style:{display:"block",fontWeight:800,fontSize:14,color:"var(--t-ink)"}},"📐 Budget"),h("span",{style:{display:"block",fontSize:12.5,color:over?RED:"var(--t-sub)",marginTop:3}},s?$(s.spent)+" paid of "+$(s.total)+". "+(over?"Heading "+$(s.heading-s.total)+" over":"On track"):st.err?"Not connected yet":st.busy||p.loadingExp?"Loading…":"No budget yet")),
    h("span",{style:{color:"var(--t-gold)",fontWeight:700,fontSize:13,whiteSpace:"nowrap"}},"Open →"));
}

function View(p){
  const {api,S,showToast,project}=p, pid=String(project.id), [st,setSt,load]=useBudget(api,pid), [ed,setEd]=useState(null), [saving,setSaving]=useState(false);
  const small=v=>Object.assign({},S.btn(v),{fontSize:12,padding:"9px 14px"}), muted={fontSize:12.5,color:"var(--t-sub)",lineHeight:1.5};
  const save=async b=>{ setSaving(true); try{ const clean={items:b.items.filter(i=>String(i.name).trim()).map(i=>({id:i.id,area:i.area,name:String(i.name).trim().slice(0,120),m:n0(i.m),l:n0(i.l),q:n0(i.q)||""})),hold:n0(b.hold)};
      if(!clean.items.length) throw new Error("Add at least one line.");
      const d=await api("ea.budgetSave",{projectId:pid,project:project.name,budget:clean,base:st.budget?st.budget.updatedAt:""},0); setSt(o=>Object.assign({},o,{budget:d.budget})); setEd(null); showToast("Budget saved"); }
    catch(x){ showToast(x.message,"error"); } setSaving(false); };
  const importFile=async f=>{ if(!f) return; try{ const b=fromCSV(await f.text()); setEd(b); showToast("Check it, then press Save budget"); }catch(x){ showToast(x.message,"error"); } };
  const download=()=>{ const u=URL.createObjectURL(new Blob(["\uFEFF"+toCSV(st.budget)],{type:"text/csv"})), a=document.createElement("a"); a.href=u; a.download="budget-"+project.name.replace(/[^A-Za-z0-9]+/g,"-")+".csv"; a.click(); setTimeout(()=>URL.revokeObjectURL(u),2000); };
  const imp=(t,v)=>h("label",{style:Object.assign({},small(v),{display:"inline-block",cursor:"pointer",position:"relative"})},t,h("input",{type:"file",accept:".csv","data-testid":"bud-file",style:{position:"absolute",width:1,height:1,opacity:0},onChange:ev=>{importFile(ev.target.files[0]);ev.target.value="";}}));
  const td={padding:"8px 10px",borderTop:"1px solid var(--t-line)",fontSize:13,color:"var(--t-ink2)"}, num=Object.assign({},td,{textAlign:"right",whiteSpace:"nowrap"}), bold={fontWeight:800,color:"var(--t-ink)"};
  const th=(t,i)=>h("th",{key:t,style:{textAlign:i?"right":"left",fontSize:11.5,color:"var(--t-sub)",padding:"6px 10px",whiteSpace:"nowrap"}},t), D=v=>v?$(v):"-";
  const tile=(t,v,sub,c)=>h("div",{key:t,style:{background:"var(--t-inset)",borderRadius:8,padding:"12px 14px"}},h("div",{style:{fontSize:12,color:"var(--t-sub)"}},t),h("div",{style:{fontSize:20,fontWeight:800,color:c||"var(--t-ink)",marginTop:3}},v),h("div",{style:{fontSize:12,color:"var(--t-sub)",marginTop:2}},sub));

  const Edit=()=>{ const set=(id,c)=>setEd(Object.assign({},ed,{items:ed.items.map(i=>i.id===id?Object.assign({},i,c):i)})), tot=sum(ed.items,lim)+n0(ed.hold);
    const f=(i,k,l)=>h("input",{"aria-label":(i.name||"New line")+" "+l,style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,textAlign:"right",width:92}),inputMode:"decimal",value:i[k]===0?"":i[k],placeholder:"0",onChange:ev=>set(i.id,{[k]:ev.target.value})});
    return h("div",{style:S.card},h("div",{style:{fontWeight:800,color:"var(--t-ink)",marginBottom:10}},"Edit budget: "+$(tot)),
      h("div",{style:{overflowX:"auto"}},h("table",{style:{width:"100%",borderCollapse:"collapse"}},h("thead",null,h("tr",null,["Line","Area","Materials","Labor","Quote",""].map((t,i)=>h("th",{key:i,style:{textAlign:"left",fontSize:11.5,color:"var(--t-sub)",padding:"4px 4px"}},t)))),h("tbody",null,ed.items.map(i=>h("tr",{key:i.id},
        h("td",{style:{padding:4}},h("input",{"aria-label":"Line name",style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,minWidth:150}),value:i.name,placeholder:"e.g. Cabinets",onChange:ev=>set(i.id,{name:ev.target.value})})),
        h("td",{style:{padding:4}},h("select",{"aria-label":(i.name||"New line")+" area",style:Object.assign({},S.input,{padding:"7px 9px",fontSize:13,width:150}),value:i.area,onChange:ev=>set(i.id,{area:ev.target.value})},AREAS.concat(LABOR).map(a=>h("option",{key:a,value:a},a)))),
        h("td",{style:{padding:4}},f(i,"m","materials")),h("td",{style:{padding:4}},f(i,"l","labor")),h("td",{style:{padding:4}},f(i,"q","quote")),
        h("td",{style:{padding:4}},h("button",{"aria-label":"Remove "+(i.name||"line"),style:{background:"none",border:"none",color:RED,fontSize:16,padding:"4px 8px"},onClick:()=>setEd(Object.assign({},ed,{items:ed.items.filter(x=>x.id!==i.id)}))},"✕"))))))),
      h("div",{style:{display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap",marginTop:12}},h("button",{style:small("ghost"),onClick:()=>setEd(Object.assign({},ed,{items:ed.items.concat({id:uid(),area:"Kitchen",name:"",m:"",l:"",q:""})}))},"+ Add line"),
        h("label",null,h("span",{style:S.label},"Surprise money"),h("input",{style:Object.assign({},S.input,{width:130,padding:"8px 10px"}),inputMode:"decimal",value:ed.hold,onChange:ev=>setEd(Object.assign({},ed,{hold:ev.target.value}))}))),
      h("div",{style:{display:"flex",gap:8,justifyContent:"flex-end",marginTop:14}},h("button",{style:small("ghost"),disabled:saving,onClick:()=>setEd(null)},"Cancel"),h("button",{style:small(),disabled:saving,onClick:()=>save(ed)},saving?"Saving…":"Save budget"))); };

  const Table=()=>{ const s=calc(st,p), over=s.heading-s.total, wait=s.extra.find(e=>e.area===WAIT);
    const line=(k,name,m,l,li,q,paid,left,o)=>h("tr",{key:k,"data-testid":o&&o.id||"bud-row",style:{background:o&&o.bg||"transparent"}},h("td",{style:Object.assign({},td,o&&o.sub?{paddingLeft:26}:bold)},name),h("td",{style:num},m),h("td",{style:num},l),h("td",{style:Object.assign({},num,bold)},li),h("td",{style:Object.assign({},num,o&&o.qOver?{color:RED,fontWeight:700}:{})},q),h("td",{style:num},paid),h("td",{style:Object.assign({},num,left==null?{}:{fontWeight:700,color:left<0?RED:GREEN})},left==null?"":left<0?$(-left)+" over":$(left)));
    return h("div",null,
      h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10,marginBottom:14}},tile("Paid so far",$(s.spent),"of "+$(s.total)),tile("Heading to",$(s.heading),over>0?$(over)+" over budget":$(-over)+" under budget",over>0?RED:GREEN),
        tile("Surprise money left",$(Math.max(0,s.hold-s.used)),"of "+$(s.hold)+(s.coN?". Approved change orders: "+$(s.co):""),s.used>s.hold?RED:s.used>s.hold/2?AMB:null),tile("Labor paid",$(s.paidL),"of "+$(s.l)+" planned",s.paidL>s.l?RED:null),tile("Materials paid",$(s.paidM),"of "+$(s.m)+" planned",s.paidM>s.m?RED:null)),
      h("div",{style:Object.assign({},S.card,{padding:"8px 6px",overflowX:"auto"})},h("table",{style:{width:"100%",borderCollapse:"collapse"}},h("thead",null,h("tr",null,["Part of the house","Materials","Labor","Limit","Quote","Paid","Left"].map(th))),h("tbody",null,
        s.rows.map(r=>r.items.length===1?line(r.area,r.items[0].name,D(r.m),D(r.l),$(r.limit),D(r.q),D(r.paid),r.left,{qOver:r.q>r.limit})
          :[line(r.area,r.area,D(r.m),D(r.l),$(r.limit),D(r.q),D(r.paid),r.left,{bg:"var(--t-inset)"})].concat(r.items.map(i=>line(i.id,i.name,D(n0(i.m)),D(n0(i.l)),$(lim(i)),D(n0(i.q)),"",null,{sub:1,id:"bud-item",qOver:n0(i.q)>lim(i)})))),
        s.extra.filter(e=>e.paid).map(e=>line("x"+e.area,e.area===LABOR?"Contractor payments, no area named":e.area===WAIT?"Expenses not sorted yet":e.area+" (not in budget)","","","-","",$(e.paid),null)),
        line("plan","Planned total",$(s.m),$(s.l),$(s.planned),D(s.q),$(s.spent),s.planned-s.spent,{bg:"var(--t-inset)",id:"bud-total"}),line("hold","Surprises","","",$(s.hold),"","",null),line("tot","Total budget","","",$(s.total),"","",s.total-s.spent,{bg:"var(--t-inset)"})))),
      h("div",{style:Object.assign({},muted,{marginTop:10})},"Paid fills in from this project's Expenses, by area. Labor is anything in the Labor category. Heading to uses your quotes where you have them, otherwise the limits."+(wait?" Some expenses aren't sorted yet: press Analyze expenses in Expense Advisor.":"")),
      n0(project.rehabBudget)>0&&Math.abs(n0(project.rehabBudget)-s.total)>=1&&h("div",{style:Object.assign({},muted,{marginTop:6,color:AMB})},"This project's Rehab Budget is set to "+$(n0(project.rehabBudget))+", but this budget adds up to "+$(s.total)+". Edit the project to make them match."),
      h("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}},h("button",{style:small("ghost"),onClick:download},"Download"),imp("Replace from file","ghost"))); };

  return h("div",{style:{maxWidth:980}},h("div",{style:{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",marginBottom:16}},h("div",null,h("div",{style:{fontWeight:900,fontSize:20,color:"var(--t-ink)",letterSpacing:"-0.5px"}},"📐 Budget"),h("div",{style:muted},project.name)),st.budget&&!ed&&h("button",{style:small(),onClick:()=>setEd({items:st.budget.items.map(i=>Object.assign({},i)),hold:st.budget.hold})},"Edit and add quotes")),
    st.err?h("div",{role:"alert",style:Object.assign({},S.card,{fontSize:13,color:"var(--t-ink2)"})},setup(st.err)?"One step left: paste the new ExpenseAdvisor.gs into Apps Script and deploy a new version. ":"Couldn't load the budget: "+st.err+" ",h("button",{style:{background:"none",border:"none",color:"var(--t-gold)",fontWeight:700,fontSize:13,textDecoration:"underline"},onClick:load},"Try again"))
    :ed?Edit():st.busy||p.loadingExp?h("div",{style:muted},"Loading…"):st.budget?Table()
    :h("div",{style:Object.assign({},S.card,{textAlign:"center",padding:"36px 16px"})},h("div",{style:{fontWeight:700,color:"var(--t-ink)",marginBottom:6}},"No budget for this project yet"),h("div",{style:Object.assign({},muted,{marginBottom:16})},"Import a budget file, or start with the usual areas and fill in your numbers."),
      h("div",{style:{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}},imp("Import budget file"),h("button",{style:small("ghost"),onClick:()=>setEd({hold:"",items:["Kitchen","Bathrooms","Windows & doors","HVAC","Flooring","Paint & drywall","Plumbing","Electrical","Demo & dumpster","Permits & fees","Landscaping"].map(a=>({id:uid(),area:a,name:a,m:"",l:"",q:""}))})},"Start with the usual areas"))));
}
root.ProjectBudget={View,Summary};
})(typeof window!=="undefined"?window:globalThis);
