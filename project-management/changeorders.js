// changeorders.js — contractor change orders inside the NPV app.
// Contractors fill in /change-order.html from a private link (no PIN). Saved in the "Change Orders" tab by ChangeOrders.gs.
(function(root){
"use strict";
const h=React.createElement, {useState,useEffect,useCallback}=React;
const $=n=>"$"+(Number(n)||0).toLocaleString("en-US",{minimumFractionDigits:Number(n)%1?2:0,maximumFractionDigits:2});
const day=d=>{ const t=new Date(d); return isNaN(t)?"":t.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}); };
const CLR={New:"var(--t-amber)",Approved:"var(--t-green)",Declined:"#6b7280"};
const open=p=>!/No budget|Sold/.test(p.description||"");
const sum=l=>l.reduce((s,o)=>s+o.price,0);
const setup=m=>/Unknown action|not defined/i.test(m||"");

// Loaded once by the app, so new requests show on the home screen too.
function useChangeOrders(api,authed,projects){
  const [st,setSt]=useState({orders:[],links:null,loaded:false,err:"",busy:false});
  const sig=JSON.stringify(projects.filter(open).map(p=>[String(p.id),p.name]));
  const refresh=useCallback(async()=>{
    setSt(s=>Object.assign({},s,{busy:true}));
    try{ const d=await api("cho.list",{projects:JSON.parse(sig).map(x=>({id:x[0],name:x[1]}))},0);
      if(!Array.isArray(d.orders)) throw new Error("Unknown action");
      setSt({orders:d.orders,links:d.links,loaded:true,err:"",busy:false}); }
    catch(x){ setSt(s=>Object.assign({},s,{err:x.message||"error",busy:false})); }
  },[sig]);
  useEffect(()=>{ if(authed&&sig!=="[]") refresh(); },[authed,sig]);
  const change=async(o,status)=>{ await api("cho.update",{id:o.id,status},0); setSt(s=>Object.assign({},s,{orders:s.orders.map(x=>x.id===o.id?Object.assign({},x,{status,decidedAt:status==="New"?"":new Date().toISOString()}):x)})); };
  const remove=async o=>{ await api("cho.delete",{id:o.id},0); setSt(s=>Object.assign({},s,{orders:s.orders.filter(x=>x.id!==o.id)})); };
  const reset=async()=>{ const d=await api("cho.reset",{},0); setSt(s=>Object.assign({},s,{links:d.links})); };
  return Object.assign({},st,{refresh,change,remove,reset});
}
const forProject=(co,id)=>co.orders.filter(o=>String(o.projectId)===String(id));

// Home screen: only appears when something is waiting
function Banner({co,projects,go}){
  const w=co.orders.filter(o=>o.status==="New"&&projects.some(p=>String(p.id)===String(o.projectId))); if(!w.length) return null;
  const ids=Array.from(new Set(w.map(o=>String(o.projectId))));
  return h("div",{"data-testid":"cho-banner",style:{background:"color-mix(in srgb, var(--t-amber) 10%, transparent)",border:"1px solid color-mix(in srgb, var(--t-amber) 40%, transparent)",borderRadius:10,padding:"12px 16px",marginBottom:16}},
    h("div",{style:{fontWeight:800,fontSize:14,color:"var(--t-ink)",marginBottom:6}},w.length+" change order"+(w.length===1?"":"s")+" waiting for you"),
    ids.map(id=>{ const l=w.filter(o=>String(o.projectId)===id); return h("button",{key:id,onClick:()=>go(id),style:{display:"flex",justifyContent:"space-between",gap:10,width:"100%",background:"none",border:"none",padding:"6px 0",fontSize:13,color:"var(--t-ink2)",textAlign:"left"}},h("span",null,l[0].project+" ("+l.length+")"),h("b",{style:{color:"var(--t-gold)",whiteSpace:"nowrap"}},$(sum(l))+" →")); }));
}
// Project dashboard: one-line summary
function Summary({co,S,projectId,go}){
  const l=forProject(co,projectId), w=l.filter(o=>o.status==="New"), a=l.filter(o=>o.status==="Approved");
  return h("button",{"data-testid":"cho-summary",onClick:go,style:Object.assign({},S.card,{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,width:"100%",marginBottom:16,textAlign:"left",padding:"14px 20px"})},
    h("span",null,h("span",{style:{display:"block",fontWeight:800,fontSize:14,color:"var(--t-ink)"}},"🧾 Change Orders"),
      h("span",{style:{display:"block",fontSize:12.5,color:"var(--t-sub)",marginTop:3}},!co.loaded?(co.err?"Not connected yet":"Loading…"):l.length?$(sum(a))+" approved ("+a.length+")"+(w.length?" · "+$(sum(w))+" waiting ("+w.length+")":""):"None yet. Send your contractor the link.")),
    h("span",{style:{color:"var(--t-gold)",fontWeight:700,fontSize:13,whiteSpace:"nowrap"}},"Open →"));
}
function View({co,S,showToast,project,expenses,loadingExp,categories,addExpense}){
  const [busy,setBusy]=useState(""), [exp,setExp]=useState(null);
  const inExp=id=>(expenses||[]).find(x=>String(x.id)===String(id));   // the expense keeps the change order's id, so it can't be added twice
  const today=()=>{ const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
  const saveExp=async o=>{ const amount=parseFloat(String(exp.amount).replace(/[$,\s]/g,""));
    if(!(amount>0)){ showToast("Enter a valid amount.","error"); return; } if(!exp.date){ showToast("Pick a date.","error"); return; }
    setBusy(o.id); try{ const r=await addExpense(o,{amount,date:exp.date,category:exp.category}); setExp(null); showToast(r==="already"?"It was already in Expenses.":"Added to Expenses"); }catch(x){ showToast("Couldn't add it: "+x.message,"error"); } setBusy(""); };
  if(!project) return null;
  const l=forProject(co,project.id), small=v=>Object.assign({},S.btn(v),{fontSize:12,padding:"9px 14px"}), muted={fontSize:12.5,color:"var(--t-sub)",lineHeight:1.5};
  const url=k=>location.origin+"/change-order.html?k="+k, mine=co.links&&co.links.project[String(project.id)];
  const copy=async(k,msg)=>{ const u=url(k); try{ await navigator.clipboard.writeText(u); showToast(msg); }catch(_){ window.prompt("Copy this link:",u); } };
  const act=async(id,fn,msg)=>{ setBusy(id); try{ await fn(); showToast(msg); }catch(x){ showToast(x.message,"error"); } setBusy(""); };
  const tile=(t,list,c)=>h("div",{style:{background:"var(--t-inset)",borderRadius:8,padding:"12px 14px"}},h("div",{style:{fontSize:12,color:"var(--t-sub)"}},t+" ("+list.length+")"),h("div",{style:{fontSize:20,fontWeight:800,color:c,marginTop:3}},$(sum(list))));
  return h("div",{style:{maxWidth:900}},
    h("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:16}},
      h("div",null,h("div",{style:{fontWeight:900,fontSize:20,color:"var(--t-ink)",letterSpacing:"-0.5px"}},"🧾 Change Orders"),h("div",{style:Object.assign({},muted,{marginTop:2})},project.name)),
      h("button",{style:small("ghost"),disabled:co.busy,onClick:co.refresh},co.busy?"Refreshing…":"Refresh")),
    co.err&&h("div",{role:"alert",style:{background:"color-mix(in srgb, var(--t-amber) 10%, transparent)",border:"1px solid color-mix(in srgb, var(--t-amber) 40%, transparent)",borderRadius:8,padding:"10px 14px",fontSize:13,color:"var(--t-ink2)",lineHeight:1.5,marginBottom:16}},setup(co.err)?"One step left: add ChangeOrders.gs to your Apps Script, add its line in Code.gs, then deploy a new version. After that, press Refresh.":"Couldn't load change orders: "+co.err),
    co.loaded&&h("div",{style:Object.assign({},S.card,{marginBottom:16})},
      h("div",{style:{fontWeight:800,fontSize:14,color:"var(--t-ink)",marginBottom:4}},"Contractor link"),
      h("div",{style:Object.assign({},muted,{marginBottom:12})},"No PIN needed. They enter their company, the work item and the price, and it shows up here."),
      h("div",{style:{display:"flex",gap:8,flexWrap:"wrap"}},
        mine&&h("button",{style:small(),onClick:()=>copy(mine,"Link copied. It only works for "+project.name)},"Copy link for this project"),
        h("button",{style:small("ghost"),onClick:()=>copy(co.links.all,"Link copied. They'll pick the project from a list")},"Copy link for all projects"),
        h("button",{style:small("ghost"),disabled:!!busy,onClick:()=>{ if(window.confirm("Turn off every change order link you've sent, for all projects? You'll need to send new ones.")) act("reset",co.reset,"Old links are off. Copy a new one."); }},"Turn off old links")),
      !mine&&h("div",{style:Object.assign({},muted,{marginTop:10})},"This project is marked Sold, so its own link is off.")),
    co.loaded&&h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10,marginBottom:16}},tile("Waiting",l.filter(o=>o.status==="New"),"var(--t-amber)"),tile("Approved",l.filter(o=>o.status==="Approved"),"var(--t-green)")),
    co.loaded&&!l.length&&h("div",{style:Object.assign({},S.card,{textAlign:"center",padding:"32px 16px"})},h("div",{style:{fontWeight:700,color:"var(--t-ink)",marginBottom:6}},"No change orders yet"),h("div",{style:muted},"Copy the link and send it to your contractor.")),
    l.map(o=>h("div",{key:o.id,"data-testid":"cho-row",style:Object.assign({},S.card,{marginBottom:10,padding:"14px 16px"})},
      h("div",{style:{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start"}},
        h("div",{style:{minWidth:0}},h("div",{style:{fontWeight:800,fontSize:15,color:"var(--t-ink)",overflowWrap:"anywhere"}},o.company),h("div",{style:{fontSize:13.5,color:"var(--t-ink3)",lineHeight:1.5,marginTop:4,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}},o.item)),
        h("div",{style:{textAlign:"right",flexShrink:0}},h("div",{style:{fontWeight:800,fontSize:17,color:"var(--t-ink)"}},$(o.price)),h("div",{style:{fontSize:12,fontWeight:700,color:CLR[o.status],marginTop:2}},o.status==="New"?"Waiting":o.status))),
      h("div",{style:{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginTop:12}},
        h("span",{style:Object.assign({},muted,{marginRight:"auto"})},"Sent "+day(o.sentAt)+(o.decidedAt?" · "+o.status+" "+day(o.decidedAt):"")),
        o.status==="New"?[h("button",{key:"a",style:small(),disabled:!!busy,onClick:()=>act(o.id,()=>co.change(o,"Approved"),"Approved")},"Approve"),h("button",{key:"d",style:small("ghost"),disabled:!!busy,onClick:()=>act(o.id,()=>co.change(o,"Declined"),"Declined")},"Decline")]
          :inExp(o.id)?h("span",{style:{fontSize:13,fontWeight:700,color:"var(--t-green)"}},"✓ In Expenses, "+$(inExp(o.id).amount))
          :[o.status==="Approved"&&!(exp&&exp.id===o.id)&&h("button",{key:"e",style:small(),disabled:!!busy||loadingExp,onClick:()=>setExp({id:o.id,amount:String(o.price),date:today(),category:"Labor"})},"Add to expenses"),
            h("button",{key:"u",style:small("ghost"),disabled:!!busy,onClick:()=>{setExp(null);act(o.id,()=>co.change(o,"New"),"Back to waiting");}},"Undo")],
        !inExp(o.id)&&h("button",{style:small("danger"),disabled:!!busy,onClick:()=>{ if(window.confirm("Delete this "+$(o.price)+" change order from "+o.company+"? This can't be undone.")) act(o.id,()=>co.remove(o),"Deleted"); }},"Delete")),
      exp&&exp.id===o.id&&o.status==="Approved"&&!inExp(o.id)&&h("div",{"data-testid":"cho-exp",style:{marginTop:12,paddingTop:12,borderTop:"1px solid var(--t-line)"}},
        h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:10}},
          h("label",null,h("span",{style:S.label},"Amount paid"),h("input",{style:S.input,inputMode:"decimal",value:exp.amount,onChange:ev=>setExp(Object.assign({},exp,{amount:ev.target.value}))})),
          h("label",null,h("span",{style:S.label},"Date"),h("input",{style:S.input,type:"date",value:exp.date,onChange:ev=>setExp(Object.assign({},exp,{date:ev.target.value}))})),
          h("label",null,h("span",{style:S.label},"Category"),h("select",{style:S.input,value:exp.category,onChange:ev=>setExp(Object.assign({},exp,{category:ev.target.value}))},categories.map(c=>h("option",{key:c,value:c},c))))),
        h("div",{style:{display:"flex",gap:8,justifyContent:"flex-end",marginTop:12}},h("button",{style:small("ghost"),disabled:!!busy,onClick:()=>setExp(null)},"Cancel"),h("button",{style:small(),disabled:!!busy,onClick:()=>saveExp(o)},busy===o.id?"Saving…":"Save expense"))))));
}
const waiting=(co,id)=>forProject(co,id).filter(o=>o.status==="New").length;
root.ChangeOrders={useChangeOrders,Banner,Summary,View,waiting};
})(window);
