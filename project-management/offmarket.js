// offmarket.js — NPV Off-Market Finder
// Finds owners who haven't listed yet, scores them, and works out a wholesale-level offer.
// Loaded by index.html before the main app. Saved leads go to the "Off-Market" tab through OffMarket.gs.
(function(root){
"use strict";

/* ───────────── LOGIC (plain functions, no React) ───────────── */
const num = v => { if(v==null||v==="") return null; const n=parseFloat(String(v).replace(/[$,%\s]/g,"")); return isNaN(n)?null:n; };
const up  = s => String(s==null?"":s).toUpperCase().replace(/[.,#]/g," ").replace(/\s+/g," ").trim();
const SUF = {STREET:"ST",AVENUE:"AVE",AV:"AVE",ROAD:"RD",DRIVE:"DR",LANE:"LN",COURT:"CT",CIRCLE:"CIR",BOULEVARD:"BLVD",PLACE:"PL",TERRACE:"TER",TERR:"TER",PARKWAY:"PKWY",TURNPIKE:"TPKE",HIGHWAY:"HWY",TRAIL:"TRL",NORTH:"N",SOUTH:"S",EAST:"E",WEST:"W"};
const normAddr = s => up(s).replace(/\b(APT|UNIT|STE|SUITE)\b.*$/,"").trim().split(" ").map(w=>SUF[w]||w).join(" ");
const isPO = s => /\bP\s*O\s*BOX\b|^BOX \d/.test(up(s));

// "yes" = owner's mail goes elsewhere, "no" = same address, "" = can't tell
function absentee(situs, mail){
  const a=normAddr(situs), b=normAddr(mail);
  if(!a||!b||isPO(b)) return "";
  if(a===b) return "no";
  const na=(a.match(/^\d+/)||[""])[0], nb=(b.match(/^\d+/)||[""])[0];
  if(/^\d+$/.test(a)) return na===nb?"no":"yes";           // record only has the house number
  if(na&&na===nb){
    const core=x=>x.split(" ").slice(1).filter(w=>!/^(N|S|E|W|ST|AVE|RD|DR|LN|CT|CIR|BLVD|PL|TER|PKWY|TPKE|HWY|TRL)$/.test(w)).join(" ");
    if(core(a)===core(b)) return "no";
  }
  return "yes";
}
const isPublic  = o => /\b(CITY OF|COUNTY OF|COMMONWEALTH|STATE OF|UNITED STATES|U S A|HOUSING AUTH|REDEVELOPMENT|SCHOOL|UNIVERSITY|CHURCH|MINISTR|TEMPLE|CEMETERY|HABITAT|LAND TRUST|BAPTIST|RAILROAD|RAILWAY|DOMINION ENERGY)/.test(up(o));
const isCompany = o => /\b(LLC|L L C|INC|CORP|CORPORATION|LP|LLP|LTD|COMPANY|HOLDINGS|PROPERTIES|INVESTMENTS?|PARTNERS|PARTNERSHIP|VENTURES|HOMES|BUILDERS|REALTY|BANK|MORTGAGE|ASSOCIATION|ASSOC|FUND)\b/.test(up(o));
const isEstate  = o => { const u=up(o); return !isCompany(o) && (/\b(ESTATE|EST OF|HEIRS|HRS|DECEASED|DECD)\b/.test(u)); };

function yearsSince(d, now){
  if(!d) return null;
  const t=new Date(d); if(isNaN(t.getTime())||t.getFullYear()<1900) return null;
  const y=((now||Date.now())-t.getTime())/(365.25*864e5); return y<0?null:y;
}
const yes = v => v===true||/^(y|yes|true|1|active)$/i.test(String(v==null?"":v).trim());

// Every point has a reason the user can read.
function score(p){
  const r=[]; const add=(pts,txt)=>r.push({pts,txt});
  if(p.preforeclosure) add(25,"Pre-foreclosure");
  if(p.taxDelinquent)  add(25,"Behind on taxes");
  if(p.estate)         add(25,"Estate / heirs own it");
  if(p.vacant)         add(20,"Marked vacant");
  if(p.absentee==="yes") p.outOfState?add(20,"Owner lives out of state"):add(12,"Owner lives elsewhere");
  if(p.yearsOwned!=null&&p.yearsOwned>=15) add(15,"Owned "+Math.floor(p.yearsOwned)+" years");
  if(p.equityPct!=null){ if(p.equityPct>=50) add(15,Math.round(p.equityPct)+"% equity"); else if(p.equityPct>=30) add(8,Math.round(p.equityPct)+"% equity"); }
  if(p.absentee==="yes"&&p.portfolio>=2&&p.portfolio<=15) add(10,"Landlord with "+p.portfolio+" properties in this list");
  if(p.bldgShare!=null&&p.bldgShare<0.5) add(10,"House is only "+Math.round(p.bldgShare*100)+"% of assessed value");
  if(p.yearBuilt&&p.yearBuilt<1970) add(5,"Built "+p.yearBuilt);
  return {score:Math.min(100,r.reduce((s,x)=>s+x.pts,0)), reasons:r.sort((a,b)=>b.pts-a.pts)};
}

const DEFAULTS = {arvFactor:1.15, rehabSqft:45, rehabFlat:60000, profitPct:10, fee:10000, openPct:88, holdMonths:4.5};

// Same cost assumptions as the Deal Leads calculator (4% closing, 10% loan, 2 points, 6% selling).
function offer(p, set, strategy){
  const s=Object.assign({},DEFAULTS,set||{});
  const base=p.estValue||p.assessed||0;
  const ownArv=num(p.arv), ownRehab=num(p.rehab);
  const arv=ownArv||Math.round(base*s.arvFactor/1000)*1000;
  const rehab=ownRehab!=null?ownRehab:(p.sqft?Math.round(p.sqft*s.rehabSqft/1000)*1000:s.rehabFlat);
  const rule70=arv*0.70-rehab, formula=arv*0.88-rehab-arv*s.profitPct/100;
  const npvMax=Math.min(rule70,formula);
  const max=strategy==="assign"?npvMax-s.fee:npvMax;
  const flr=n=>Math.floor(n/1000)*1000;
  const maxO=max>0?flr(max):0, open=maxO?flr(maxO*s.openPct/100):0;
  // profit for whoever flips it at NPV's own ceiling
  const buy=Math.max(0,flr(npvMax)), loan=buy*0.8+rehab;
  const profit=arv*0.94-(buy*1.04+rehab+loan*0.10/12*s.holdMonths+loan*0.02);
  const owed=num(p.loanBal);
  return {arv,arvOwn:!!ownArv,rehab,rehabOwn:ownRehab!=null,rule70,formula,npvMax:flr(npvMax),max:maxO,open,profit,fee:strategy==="assign"?s.fee:0,
    works:maxO>0, underwater:owed!=null&&maxO>0&&owed>maxO, owed};
}

function finish(p){
  p.absentee = p.absentee!=null&&p.absentee!=="" ? p.absentee : absentee(p.address,p.mail);
  p.outOfState = !!(p.mailState && up(p.mailState)!==(up(p.state)||"VA"));
  if(p.outOfState && p.absentee==="") p.absentee="yes";
  p.estate=isEstate(p.owner); p.company=isCompany(p.owner); p.pub=isPublic(p.owner);
  if(p.land!=null&&p.building!=null&&p.land+p.building>0) p.bldgShare=p.building/(p.land+p.building);
  return p;
}
function rank(list){
  const by={};
  list.forEach(p=>{ const k=normAddr(p.mail)+"|"+(p.mailZip||""); if(p.mail) by[k]=(by[k]||0)+1; p._k=k; });
  list.forEach(p=>{ p.portfolio=p.mail?by[p._k]:1; delete p._k; const s=score(p); p.score=s.score; p.reasons=s.reasons; });
  return list.sort((a,b)=>b.score-a.score||(a.assessed||a.estValue||0)-(b.assessed||b.estValue||0));
}

/* CSV: PropStream exports, county downloads, any list with a header row */
function parseCSV(text){
  const rows=[]; let row=[],c="",q=false; text=String(text).replace(/^\uFEFF/,"");
  const first=text.slice(0,text.search(/[\r\n]/)<0?text.length:text.search(/[\r\n]/)), sep=(first.match(/\t/g)||[]).length>(first.match(/,/g)||[]).length?"\t":",";
  for(let i=0;i<text.length;i++){ const ch=text[i];
    if(q){ if(ch==='"'){ if(text[i+1]==='"'){c+='"';i++;} else q=false; } else c+=ch; }
    else if(ch==='"') q=true;
    else if(ch===sep){ row.push(c); c=""; }
    else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&text[i+1]==="\n") i++; row.push(c); c=""; if(row.some(x=>x.trim())) rows.push(row); row=[]; }
    else c+=ch; }
  row.push(c); if(row.some(x=>x.trim())) rows.push(row);
  return rows;
}
const COLS = {
  address:["address","property address","situs address","site address","street address","location","location address","property location"],
  unit:["unit #","unit","unit number"], city:["city","property city","situs city"], state:["state","property state","situs state"], zip:["zip","zip code","property zip","situs zip"],
  pin:["apn","pin","parcel id","parcel number","parcel","gpin"],
  owner:["owner","owner name","owner names","owner 1","owner1","owner 1 name"], of1:["owner 1 first name"], ol1:["owner 1 last name"], of2:["owner 2 first name"], ol2:["owner 2 last name"],
  occupied:["owner occupied"], mail:["mailing address","mail address","owner address","owner mailing address","mailing street"], mailUnit:["mailing unit #"], mailCity:["mailing city","mail city","owner city"], mailState:["mailing state","mail state","owner state"], mailZip:["mailing zip","mail zip","owner zip","mailing zip code"],
  sqft:["building sqft","living sqft","sqft","square feet","building square feet","finished sqft","living area"], beds:["bedrooms","beds"], baths:["total bathrooms","bathrooms","baths"], yearBuilt:["year built","effective year built","yr built"],
  assessed:["total assessed value","assessed value","assessment","total assessment","total value"], land:["assessed land value","land value"], building:["assessed improvement value","improvement value","building value","dwelling value"],
  saleDate:["last sale recording date","last sale date","sale date","transfer date"], salePrice:["last sale amount","sale price","last sale price"],
  loanBal:["est. remaining balance of open loans","est remaining balance of open loans","open loan balance","loan balance"], estValue:["est. value","est value","estimated value"], equity:["est. equity","est equity","estimated equity"], ltv:["est. loan-to-value","est loan-to-value","ltv"],
  preforeclosure:["pre-foreclosure","pre foreclosure","preforeclosure","foreclosure factor"], taxDelinquent:["tax delinquent","delinquent taxes","tax lien"], vacant:["vacant"], mls:["mls status"], phone:["phone","phone 1","mobile"], type:["property type","land use"]
};
function fromCSV(text, flags){
  const rows=parseCSV(text); if(rows.length<2) throw new Error("That file has no rows under the header.");
  const head=rows[0].map(h=>h.toLowerCase().replace(/\s+/g," ").trim()), at={};
  Object.keys(COLS).forEach(k=>{ for(const n of COLS[k]){ const i=head.indexOf(n); if(i>-1){ at[k]=i; break; } } });
  if(at.address==null) throw new Error("I couldn't find an address column. The first row needs a header called \"Address\".");
  let listed=0; const out=[];
  rows.slice(1).forEach(r=>{
    const g=k=>at[k]==null?"":String(r[at[k]]||"").trim();
    if(!g("address")) return;
    if(/^(active|pending|contingent|coming soon|under contract)/i.test(g("mls"))){ listed++; return; }
    const pf=g("preforeclosure");
    const owner=g("owner")||[[g("of1"),g("ol1")],[g("of2"),g("ol2")]].map(x=>x.filter(Boolean).join(" ")).filter(Boolean).join(" & ");
    const estValue=num(g("estValue")); let loanBal=num(g("loanBal")); const eq=num(g("equity")), ltv=num(g("ltv"));
    let equityPct=null;
    if(estValue&&eq!=null) equityPct=eq/estValue*100; else if(estValue&&loanBal!=null) equityPct=(estValue-loanBal)/estValue*100; else if(ltv!=null) equityPct=100-ltv;
    if(loanBal==null&&estValue&&eq!=null) loanBal=Math.max(0,estValue-eq);
    const occ=g("occupied");
    out.push(finish({ id:"om-"+(g("pin")||normAddr(g("address"))+"-"+g("zip")).replace(/[^A-Za-z0-9]+/g,"").toLowerCase(), src:"Imported list", pin:g("pin"),
      address:g("address")+(g("unit")?" "+g("unit"):""), city:g("city"), state:g("state")||"VA", zip:g("zip").slice(0,5), owner,
      mail:g("mail"), mailCity:g("mailCity"), mailState:g("mailState"), mailZip:g("mailZip").slice(0,5), absentee:occ?(yes(occ)?"no":/^(n|no|false|0)$/i.test(occ)?"yes":""):"",
      sqft:num(g("sqft")), beds:num(g("beds")), baths:num(g("baths")), yearBuilt:num(g("yearBuilt")), assessed:num(g("assessed")), land:num(g("land")), building:num(g("building")),
      saleDate:g("saleDate"), yearsOwned:yearsSince(g("saleDate")), loanBal, estValue, equityPct,
      preforeclosure:!!(flags&&flags.preforeclosure)||yes(pf), taxDelinquent:!!(flags&&flags.taxDelinquent)||yes(g("taxDelinquent"))||(num(g("taxDelinquent"))||0)>1, vacant:!!(flags&&flags.vacant)||yes(g("vacant")), phone:g("phone") }));
  });
  const seen={}; const uniq=out.filter(p=>seen[p.id]?false:(seen[p.id]=1));
  return {list:uniq, listed, found:Object.keys(at)};
}

/* City of Richmond parcels — public, free, no key */
const RVA="https://services1.arcgis.com/k3vhq11XkBNeeOfM/ArcGIS/rest/services/Parcels/FeatureServer/0/query";
const RVA_FIELDS="OBJECTID,PIN,OwnerName,AsrLocationBldgNo,MailAddress,MailCity,MailState,MailZip,LandValue,DwellingValue,TotalValue,PropertyClass,TaxExemptCode,ProvalAsmtNhood";
function fromRVA(a){
  return finish({ id:"om-"+String(a.PIN||a.OBJECTID).replace(/[^A-Za-z0-9]+/g,"").toLowerCase(), src:"City of Richmond", pin:a.PIN||"", address:String(a.AsrLocationBldgNo||"").trim(), city:"Richmond", state:"VA", zip:"",
    owner:String(a.OwnerName||"").trim(), mail:String(a.MailAddress||"").trim(), mailCity:String(a.MailCity||"").trim(), mailState:String(a.MailState||"").trim(), mailZip:String(a.MailZip||"").trim(),
    land:num(a.LandValue), building:num(a.DwellingValue), assessed:num(a.TotalValue), type:String(a.PropertyClass||"").trim(), hood:String(a.ProvalAsmtNhood||"").trim(), exempt:String(a.TaxExemptCode||"").trim() });
}
async function rvaGet(params){
  const res=await fetch(RVA+"?"+new URLSearchParams(Object.assign({f:"json"},params)));
  if(!res.ok) throw new Error("The city's data service answered with an error ("+res.status+"). Try again in a few minutes.");
  const d=await res.json(); if(d.error) throw new Error("The city's data service said: "+(d.error.message||"error")+(d.error.details&&d.error.details.length?" ("+d.error.details.join("; ")+")":""));
  return d;
}
const homeClass = c => /single|two fam|duplex|res(idential)?\b|1.?-?.?4|r\d/i.test(c) && !/vacant|condo|commercial|apartment|multi|exempt|paved|common/i.test(c);
async function rvaClasses(){
  const d=await rvaGet({where:"1=1",outFields:"PropertyClass",returnDistinctValues:"true",returnGeometry:"false",orderByFields:"PropertyClass"});
  return (d.features||[]).map(f=>f.attributes.PropertyClass).filter(Boolean);
}
async function rvaPull(opt,onProgress){
  let last=-1, out=[];
  const cls=opt.classes.map(c=>"'"+c.replace(/'/g,"''")+"'").join(",");
  for(let page=0;page<60;page++){
    const d=await rvaGet({where:"OBJECTID>"+last+" AND TotalValue>="+opt.min+" AND TotalValue<="+opt.max+" AND DwellingValue>0 AND PropertyClass IN ("+cls+")",outFields:RVA_FIELDS,returnGeometry:"false",orderByFields:"OBJECTID",resultRecordCount:"2000"});
    const fs=d.features||[]; if(!fs.length) break;
    fs.forEach(f=>out.push(fromRVA(f.attributes))); last=fs[fs.length-1].attributes.OBJECTID; onProgress(out.length);
    if(fs.length<2000&&!d.exceededTransferLimit) break;
  }
  const seen={}; return out.filter(p=>p.address&&!p.pub&&!p.exempt&&(seen[p.id]?false:(seen[p.id]=1)));
}

/* Letter + exports */
const nice = s => String(s||"").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\b(Llc|Po|Nw|Ne|Sw|Se)\b/g,c=>c.toUpperCase());
const fullAddr = p => [nice(p.address),nice(p.city),[p.state,p.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
function letter(p, me){
  const street=nice(p.address), who=me&&me.name||"[YOUR NAME]", ph=me&&me.phone||"[PHONE]";
  return ["Hello,","",
    "My name is "+who+". I'm with NextPhase Ventures, a small local company that buys and renovates houses around Richmond. I'm writing to ask whether you would consider selling "+street+".","",
    "We buy houses as they are, so you wouldn't need to make repairs or clear anything out. You would also not pay us a commission.","",
    "To be upfront, we are investors, not your real estate agent. Our offers account for the cost of repairs and are usually below what a fully renovated house would sell for."+(p.strategy==="assign"?" If we agree on a price, we may assign our contract to another buyer.":"")+" You're welcome to compare our offer with an agent's opinion or talk it over with an attorney.","",
    "If you'd like to hear a number, call or text me at "+ph+", or email contact@nextphaseventures.co. If you'd rather not hear from us again, let me know and I'll take you off our list.","",
    "Thank you for reading,","",who,"NextPhase Ventures","",
    "If your property is already listed with an agent, please disregard this letter."].join("\n");
}
const cell = v => { v=String(v==null?"":v); if(/^[=+\-@]/.test(v)) v="'"+v; return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
function toCSV(list,set){
  const H=["Owner","Mailing Address","Mailing City","Mailing State","Mailing Zip","Property Address","Property City","Parcel","Score","Why","ARV (rough unless checked)","Repairs","Opening Offer","Max Offer","Plan","Status"];
  return [H.join(",")].concat(list.map(p=>{ const o=offer(p,set,p.strategy); return [p.owner,p.mail,p.mailCity,p.mailState,p.mailZip,p.address,p.city,p.pin,p.score,(p.reasons||[]).map(r=>r.txt).join("; "),o.arv,o.rehab,o.open,o.max,p.strategy==="assign"?"Assign":"NPV buys",p.status||""].map(cell).join(","); })).join("\r\n");
}
// Contracts assigned (or being assigned) in the last 12 months — Virginia license check
const assignCount = (leads,now) => leads.filter(l=>l.strategy==="assign"&&l.contractAt&&((now||Date.now())-new Date(l.contractAt).getTime())<365*864e5).length;

const Logic={num,normAddr,absentee,isEstate,isCompany,isPublic,score,offer,finish,rank,parseCSV,fromCSV,fromRVA,homeClass,letter,toCSV,assignCount,DEFAULTS};
if(typeof module!=="undefined"&&module.exports){ module.exports=Logic; return; }

/* ───────────── SCREEN ───────────── */
const h=React.createElement, {useState,useEffect,useMemo,useRef}=React;
const STATUSES=["New","Contacted","Offer","Contract","Closed","Dead"];
const ST_CLR={New:"var(--t-cyan)",Contacted:"var(--t-amber)",Offer:"var(--t-purple)",Contract:"var(--t-green)",Closed:"var(--t-gold)",Dead:"#6b7280"};
const LS={ get:(k,d)=>{ try{ const v=JSON.parse(localStorage.getItem("npv-om-"+k)); return v==null?d:v; }catch(_){ return d; } }, set:(k,v)=>{ try{ localStorage.setItem("npv-om-"+k,JSON.stringify(v)); return true; }catch(_){ return false; } } };
const $=n=>n==null||isNaN(n)?"—":(n<0?"-$":"$")+Math.abs(Math.round(n)).toLocaleString("en-US");
let CACHE=null;   // last search, kept while the app is open

function OffMarket({api,S,showToast}){
  const [tab,setTab]=useState("find");
  const [set,setSet]=useState(()=>Object.assign({},DEFAULTS,LS.get("settings",{})));
  const [me,setMe]=useState(()=>LS.get("me",{name:"",phone:""}));
  const [res,setRes]=useState(()=>CACHE||LS.get("results",null));
  const [saved,setSaved]=useState(()=>LS.get("leads",[]));
  const [skip,setSkip]=useState(()=>LS.get("skip",{}));
  const [sync,setSync]=useState("loading");     // loading | on | off
  const [syncMsg,setSyncMsg]=useState("");
  const [busy,setBusy]=useState(""), [err,setErr]=useState("");
  const [src,setSrc]=useState("rva"), [min,setMin]=useState("100000"), [max,setMax]=useState("350000");
  const [classes,setClasses]=useState(null), [picked,setPicked]=useState([]), [showCls,setShowCls]=useState(false);
  const [flags,setFlags]=useState({});
  const [noCo,setNoCo]=useState(true), [onlyAbs,setOnlyAbs]=useState(false), [limit,setLimit]=useState(25), [q,setQ]=useState("");
  const [open,setOpen]=useState(null), [showSet,setShowSet]=useState(false), [stFilter,setStFilter]=useState("Open"), [ltr,setLtr]=useState(null);
  const savedRef=useRef(saved), timers=useRef({});

  const keep=list=>{ savedRef.current=list; setSaved(list); LS.set("leads",list); };
  const patch=(id,ch)=>keep(savedRef.current.map(l=>l.id===id?Object.assign({},l,ch):l));

  const connect=async()=>{
    setSync("loading");
    try{
      const d=await api("om.list",{},0); if(!Array.isArray(d.leads)) throw new Error("Unknown action");
      const here=savedRef.current, dirty=here.filter(l=>l._dirty), ids={};
      dirty.forEach(l=>ids[l.id]=1);
      keep(dirty.concat(d.leads.filter(l=>!ids[l.id])));
      setSync("on"); setSyncMsg("");
      for(const l of dirty) await push(l.id);
    }catch(x){ setSync("off"); setSyncMsg(/Unknown action|not defined/i.test(x.message)?"setup":x.message); }
  };
  useEffect(()=>{ connect(); },[]);

  const push=async id=>{
    const l=savedRef.current.find(x=>x.id===id); if(!l) return;
    const stamp=l.updatedAt;
    try{ await api("om.save",{lead:Object.assign({},l,{_dirty:undefined})},0);
      const n=savedRef.current.find(x=>x.id===id); if(n&&n.updatedAt===stamp) patch(id,{_dirty:false});
      setSync("on");
    }catch(x){ setSync("off"); setSyncMsg(/Unknown action|not defined/i.test(x.message)?"setup":x.message); }
  };
  const edit=(id,ch,now)=>{ patch(id,Object.assign({_dirty:true,updatedAt:new Date().toISOString()},ch)); clearTimeout(timers.current[id]); timers.current[id]=setTimeout(()=>push(id),now?0:900); };

  const setResults=(list,label,note)=>{ const r={list:rank(list),label,note,at:new Date().toISOString(),total:list.length}; CACHE=r; setRes(r); LS.set("results",Object.assign({},r,{list:r.list.slice(0,300)})); setLimit(25); setOpen(null); };

  const loadClasses=async()=>{ const c=await rvaClasses(); setClasses(c); const p=c.filter(homeClass); setPicked(p); return p; };
  const search=async()=>{
    setErr(""); const lo=num(min)||0, hi=num(max)||99999999;
    if(lo>hi){ setErr("The lowest value is higher than the highest value."); return; }
    try{
      setBusy("Asking the city for property types…");
      const p=classes?picked:await loadClasses();
      if(!p.length){ setShowCls(true); setErr("Pick at least one property type below, then search again."); return; }
      setBusy("Pulling properties…");
      const list=await rvaPull({min:lo,max:hi,classes:p},n=>setBusy("Pulling properties… "+n.toLocaleString()+" so far"));
      if(!list.length){ setErr("The city returned no houses in that range. Try a wider value range or other property types."); return; }
      setResults(list,"City of Richmond","");
    }catch(x){ setErr(/Failed to fetch|NetworkError|Load failed/i.test(x.message)?"Couldn't reach the city's data service. Check your connection and try again.":x.message); }
    finally{ setBusy(""); }
  };
  const importFile=async f=>{
    if(!f) return; setErr("");
    if(/\.xlsx?$/i.test(f.name)){ setErr("That's an Excel file. Open it, choose Save As → CSV, and import the CSV."); return; }
    try{ setBusy("Reading "+f.name+"…"); const r=fromCSV(await f.text(),flags);
      if(!r.list.length) throw new Error("No usable properties in that file."+(r.listed?" "+r.listed+" were skipped because they're already listed.":""));
      const miss=[["owner","owner names"],["mail","mailing address"],["estValue","estimated value"],["assessed","assessed value"]].filter(x=>!r.found.includes(x[0])&&!(x[0]==="owner"&&r.found.includes("ol1"))).map(x=>x[1]);
      const noVal=!r.found.includes("estValue")&&!r.found.includes("assessed");
      setResults(r.list.filter(p=>!p.pub),f.name,(r.listed?r.listed+" already listed, skipped. ":"")+(noVal?"No value column found, so you'll need to enter an ARV for each house. ":miss.length?"Not in this file: "+miss.join(", ")+".":""));
    }catch(x){ setErr(x.message); } finally{ setBusy(""); }
  };

  const savedIds=useMemo(()=>{ const m={}; saved.forEach(l=>m[l.id]=1); return m; },[saved]);
  const shown=useMemo(()=>!res?[]:res.list.filter(p=>!savedIds[p.id]&&!skip[p.id]&&!(noCo&&p.company)&&!(onlyAbs&&p.absentee!=="yes")&&(!q||up([p.address,p.owner,p.hood,p.zip].join(" ")).includes(up(q)))),[res,savedIds,skip,noCo,onlyAbs,q]);
  const save=(p,strategy)=>{ const l=Object.assign({},p,{strategy,status:"New",notes:"",savedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),_dirty:true}); keep([l].concat(savedRef.current)); push(l.id); showToast("Saved to your leads"); };
  const doSkip=p=>{ const s=Object.assign({},skip,{[p.id]:1}); setSkip(s); LS.set("skip",s); };
  const remove=async l=>{ if(!window.confirm("Remove "+nice(l.address)+" from your leads?")) return;
    if(sync==="on"){ try{ await api("om.delete",{id:l.id},0); }catch(x){ showToast("Couldn't remove it: "+x.message,"error"); return; } }
    else if(!l._dirty){ showToast("Reconnect to the Sheet before removing this lead.","error"); return; }
    clearTimeout(timers.current[l.id]); keep(savedRef.current.filter(x=>x.id!==l.id)); };
  const setStatus=(l,st)=>edit(l.id,Object.assign({status:st},(st==="Contract"||st==="Closed")&&!l.contractAt?{contractAt:new Date().toISOString()}:{}),true);
  const download=list=>{ const u=URL.createObjectURL(new Blob(["\uFEFF"+toCSV(list,set)],{type:"text/csv"})); const a=document.createElement("a"); a.href=u; a.download="npv-off-market-"+new Date().toISOString().slice(0,10)+".csv"; a.click(); setTimeout(()=>URL.revokeObjectURL(u),2000); };
  const updSet=(k,v)=>{ const s=Object.assign({},set,{[k]:v===""?0:num(v)||0}); setSet(s); LS.set("settings",s); };
  const nAssign=assignCount(saved);

  /* pieces */
  const muted={fontSize:12,color:"var(--t-sub)",lineHeight:1.5};
  const small=v=>Object.assign({},S.btn(v),{fontSize:12,padding:"9px 14px"});
  const tabBtn=(id,t)=>h("button",{key:id,role:"tab","aria-selected":tab===id,onClick:()=>setTab(id),style:{padding:"10px 16px",background:"transparent",border:"none",borderBottom:"2px solid "+(tab===id?"var(--t-gold)":"transparent"),color:tab===id?"var(--t-ink)":"var(--t-sub)",fontWeight:700,fontSize:13}},t);
  const fld=(label,val,on,ph,mode)=>h("label",{style:{display:"block",minWidth:0}},h("span",{style:S.label},label),h("input",{style:S.input,value:val==null?"":val,placeholder:ph||"",inputMode:mode||"numeric",onChange:ev=>on(ev.target.value)}));
  const chk=(label,val,on)=>h("label",{style:{display:"inline-flex",alignItems:"center",gap:7,fontSize:13,color:"var(--t-ink3)",cursor:"pointer",padding:"6px 0"}},h("input",{type:"checkbox",checked:!!val,onChange:ev=>on(ev.target.checked),style:{width:16,height:16,accentColor:"#d4a017"}}),label);
  const warn=(k,txt,clr)=>h("div",{key:k,style:{background:__ta(clr||"var(--t-amber)","1a"),border:"1px solid "+__ta(clr||"var(--t-amber)","55"),borderRadius:8,padding:"10px 14px",fontSize:13,color:"var(--t-ink2)",lineHeight:1.5,marginBottom:14}},txt);
  const grid=(m,kids,x)=>h("div",{style:Object.assign({display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax("+m+"px,1fr))",gap:10},x||{})},...kids);
  const stat=(l,v,c)=>h("div",{style:{background:"var(--t-inset)",borderRadius:8,padding:"10px 12px",minWidth:0}},h("div",{style:{fontSize:11,color:"var(--t-sub)",marginBottom:3}},l),h("div",{style:{fontSize:15,fontWeight:800,color:c||"var(--t-ink)"}},v));

  const facts=p=>[p.owner&&"Owner: "+nice(p.owner),p.mail&&"Mail: "+[nice(p.mail),nice(p.mailCity),p.mailState,p.mailZip].filter(Boolean).join(", "),p.sqft&&p.sqft.toLocaleString()+" sqft",p.beds&&p.beds+" bed",p.baths&&p.baths+" bath",p.yearBuilt&&"Built "+p.yearBuilt,p.assessed&&"Assessed "+$(p.assessed),p.estValue&&"Est. value "+$(p.estValue),p.loanBal!=null&&"Owes about "+$(p.loanBal),p.phone&&"Phone: "+p.phone,p.pin&&"Parcel "+p.pin].filter(Boolean);
  const links=p=>{ const a=encodeURIComponent(fullAddr(p)); return h("div",{style:{display:"flex",gap:14,flexWrap:"wrap",margin:"10px 0"}},[["Zillow","https://www.zillow.com/homes/"+a+"_rb/"],["Google Maps","https://www.google.com/maps/search/?api=1&query="+a],["Sold comps search","https://www.google.com/search?q="+encodeURIComponent("recently sold homes near "+fullAddr(p))]].map(x=>h("a",{key:x[0],href:x[1],target:"_blank",rel:"noopener noreferrer",style:{color:"var(--t-gold)",fontSize:13,fontWeight:600}},x[0]))); };

  const Row=(p,isLead)=>{
    const st=p.strategy||"npv", o=offer(p,set,st), isOpen=open===p.id;
    return h("div",{key:p.id,"data-testid":"om-row",style:Object.assign({},S.card,{marginBottom:10,padding:"14px 16px",borderColor:isOpen?"var(--t-gold)":"var(--t-line)"})},
      h("button",{"aria-expanded":isOpen,onClick:()=>setOpen(isOpen?null:p.id),style:{display:"flex",gap:14,alignItems:"flex-start",width:"100%",background:"none",border:"none",textAlign:"left",color:"inherit",padding:0}},
        h("div",{style:{flexShrink:0,width:44,textAlign:"center"}},h("div",{style:{fontSize:22,fontWeight:900,color:p.score>=50?"var(--t-green)":p.score>=30?"var(--t-amber)":"var(--t-sub)"}},p.score),h("div",{style:{fontSize:10,color:"var(--t-sub)"}},"score")),
        h("div",{style:{flex:1,minWidth:0}},
          h("div",{style:{fontWeight:800,fontSize:15,color:"var(--t-ink)"}},nice(p.address),h("span",{style:{fontWeight:500,color:"var(--t-sub)",fontSize:12}},p.city?"  "+nice(p.city)+(p.zip?" "+p.zip:""):"")),
          h("div",{style:Object.assign({},muted,{marginTop:3})},(p.reasons||[]).slice(0,4).map(r=>r.txt).join(" · ")||"No motivation signs in this data"),
          h("div",{style:{display:"flex",gap:14,flexWrap:"wrap",fontSize:13,marginTop:6,color:"var(--t-sub)"}},
            h("span",null,"Open at ",h("b",{style:{color:"var(--t-green)"}},o.works?$(o.open):"—")),h("span",null,"Max ",h("b",{style:{color:"var(--t-ink)"}},o.works?$(o.max):"—")),h("span",null,(o.arvOwn?"ARV ":"Rough ARV "),h("b",{style:{color:"var(--t-ink)"}},o.arv?$(o.arv):"—")),
            isLead&&h("span",{style:{color:ST_CLR[p.status],fontWeight:700}},p.status+(st==="assign"?" · Assign":"")))),
        h("span",{"aria-hidden":true,style:{color:"var(--t-sub)",fontSize:12}},isOpen?"▲":"▼")),
      isOpen&&h("div",{style:{marginTop:14,paddingTop:14,borderTop:"1px solid var(--t-line)"}},
        h("div",{style:muted},facts(p).join(" · ")), links(p),
        isLead&&h("div",{style:{marginBottom:12}},h("div",{style:S.label},"Status"),h("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},STATUSES.map(x=>h("button",{key:x,"aria-pressed":p.status===x,onClick:()=>setStatus(p,x),style:{padding:"8px 14px",borderRadius:99,fontSize:12,fontWeight:700,border:"1px solid "+(p.status===x?ST_CLR[x]:"var(--t-line)"),background:p.status===x?__ta(ST_CLR[x],"33"):"transparent",color:p.status===x?ST_CLR[x]:"var(--t-sub)"}},x)))),
        isLead&&h("div",{style:{marginBottom:12}},h("div",{style:S.label},"Plan"),h("div",{style:{display:"flex",gap:6}},[["npv","NPV buys it"],["assign","Assign for a fee"]].map(x=>h("button",{key:x[0],"aria-pressed":st===x[0],onClick:()=>edit(p.id,{strategy:x[0]},true),style:small(st===x[0]?"primary":"ghost")},x[1])))),
        isLead&&st==="assign"&&warn("lic",h("span",null,h("b",null,"License check: "),nAssign+" assigned contract"+(nAssign===1?"":"s")+" in the last 12 months. In Virginia, dealing in contracts for pay twice or more in 12 months can require a broker's license, and offers may count too. Ask your attorney before going further."),nAssign>=1?"var(--t-red)":"var(--t-amber)"),
        isLead&&grid(150,[fld("ARV from comps",p.arv,v=>edit(p.id,{arv:v.replace(/[^0-9.]/g,"")}),"Rough: "+$(o.arv)),fld("Repairs",p.rehab,v=>edit(p.id,{rehab:v.replace(/[^0-9.]/g,"")}),"Rough: "+$(o.rehab))],{marginBottom:12}),
        grid(120,[stat("Opening offer",o.works?$(o.open):"—","var(--t-green)"),stat(st==="assign"?"Max to seller":"Max offer",o.works?$(o.max):"—","var(--t-gold)"),stat("ARV"+(o.arvOwn?"":" (rough)"),$(o.arv)),stat("Repairs"+(o.rehabOwn?"":" (rough)"),$(o.rehab)),st==="assign"?stat("Your fee",$(o.fee)):stat("Est. flip profit",o.works?$(o.profit):"—",o.profit<0?"var(--t-red)":"var(--t-green)")]),
        h("div",{style:Object.assign({},muted,{marginTop:8})},"Max is the lower of 70% rule ("+$(o.rule70)+") and your NPV formula ("+$(o.formula)+")"+(st==="assign"?", minus the "+$(o.fee)+" fee":"")+"."),
        !o.works&&warn("no","At this value and repair cost there's no price that works. Check comps before you spend a stamp on it."),
        o.underwater&&warn("uw","The owner owes about "+$(o.owed)+", more than your max. They would have to bring money to closing."),
        !isLead?h("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}},h("button",{style:small(),onClick:()=>save(p,"npv")},"Save lead"),h("button",{style:small("ghost"),onClick:()=>save(p,"assign")},"Save as assignment"),h("button",{style:small("ghost"),onClick:()=>doSkip(p)},"Skip"))
        :h("div",{style:{marginTop:12}},h("label",{style:{display:"block"}},h("span",{style:S.label},"Notes"),h("textarea",{style:Object.assign({},S.input,{minHeight:64,resize:"vertical",fontSize:13}),value:p.notes||"",placeholder:"Calls, counter offers, condition…",onChange:ev=>edit(p.id,{notes:ev.target.value})})),
            h("div",{style:{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}},h("button",{style:small(),onClick:()=>setLtr(p.id)},"Write letter"),h("button",{style:small("danger"),onClick:()=>remove(p)},"Remove")))));
  };

  const Find=()=>h("div",null,
    h("div",{style:Object.assign({},S.card,{marginBottom:16})},
      h("div",{style:{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}},[["rva","City of Richmond (free)"],["csv","Import a list"]].map(x=>h("button",{key:x[0],"aria-pressed":src===x[0],onClick:()=>{setSrc(x[0]);setErr("");},style:small(src===x[0]?"primary":"ghost")},x[1]))),
      src==="rva"?h("div",null,
        grid(150,[fld("Assessed from",min,setMin),fld("Assessed to",max,setMax)]),
        h("div",{style:{display:"flex",gap:10,alignItems:"center",marginTop:14,flexWrap:"wrap"}},h("button",{style:small(),disabled:!!busy,onClick:search},busy||"Find houses"),
          h("button",{style:small("ghost"),disabled:!!busy,onClick:async()=>{ if(!classes){ setErr(""); setBusy("Loading property types…"); try{ await loadClasses(); }catch(x){ setErr("Couldn't load property types: "+x.message); } setBusy(""); } setShowCls(v=>!v); }},"Property types"+(classes?" ("+picked.length+")":""))),
        showCls&&classes&&h("div",{style:{marginTop:12,maxHeight:220,overflowY:"auto",background:"var(--t-inset)",borderRadius:8,padding:"8px 12px",display:"flex",flexDirection:"column"}},classes.map(c=>h("div",{key:c},chk(c,picked.includes(c),v=>setPicked(v?picked.concat(c):picked.filter(x=>x!==c)))))),
        h("div",{style:Object.assign({},muted,{marginTop:12})},"The city's data has owners, mailing addresses and assessments. It doesn't have mortgages, years owned, foreclosures, phone numbers, or whether a house is already listed. Import a PropStream list for those."))
      :h("div",null,
        h("div",{style:Object.assign({},muted,{marginBottom:10})},"Works with PropStream exports and any CSV that has a header row, including Henrico or Chesterfield lists. Houses already listed for sale are skipped."),
        h("div",{style:S.label},"Everyone in this file is…"),
        h("div",{style:{display:"flex",gap:16,flexWrap:"wrap",marginBottom:12}},chk("In pre-foreclosure",flags.preforeclosure,v=>setFlags(Object.assign({},flags,{preforeclosure:v}))),chk("Behind on taxes",flags.taxDelinquent,v=>setFlags(Object.assign({},flags,{taxDelinquent:v}))),chk("Vacant",flags.vacant,v=>setFlags(Object.assign({},flags,{vacant:v})))),
        h("label",{style:Object.assign({},small(),{display:"inline-block"})},busy||"Choose CSV file",h("input",{type:"file",accept:".csv,.tsv,.txt,.xlsx","data-testid":"om-file",style:{position:"absolute",width:1,height:1,opacity:0},onChange:ev=>{importFile(ev.target.files[0]);ev.target.value="";}}))),
      err&&h("div",{role:"alert",style:{marginTop:12,color:"var(--t-red)",fontSize:13,lineHeight:1.5}},err)),
    !res?h("div",{style:Object.assign({},S.card,{textAlign:"center",padding:"36px 16px"})},h("div",{style:{fontWeight:700,color:"var(--t-ink)",marginBottom:6}},"No search yet"),h("div",{style:muted},"Search the city or import a list. The most motivated owners come up first."))
    :h("div",null,
      h("div",{style:{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center",marginBottom:8}},
        h("div",{style:{fontSize:13,color:"var(--t-ink2)"}},h("b",null,"Top "+Math.min(limit,shown.length)+" of "+shown.length.toLocaleString()),"  from "+res.label+", "+new Date(res.at).toLocaleDateString("en-US",{month:"short",day:"numeric"})+(res.total>res.list.length?" (best "+res.list.length+" kept)":"")),
        shown.length>0&&h("button",{style:small("ghost"),onClick:()=>download(shown.slice(0,limit))},"Download these")),
      res.note&&h("div",{style:Object.assign({},muted,{marginBottom:8})},res.note),
      h("div",{style:{display:"flex",gap:16,flexWrap:"wrap",alignItems:"center",marginBottom:12}},h("input",{"aria-label":"Search results",style:Object.assign({},S.input,{maxWidth:240,padding:"8px 12px"}),placeholder:"Street, owner or zip",value:q,onChange:ev=>setQ(ev.target.value)}),chk("Hide companies",noCo,setNoCo),chk("Only absentee owners",onlyAbs,setOnlyAbs)),
      shown.slice(0,limit).map(p=>Row(p,false)),
      shown.length===0&&h("div",{style:Object.assign({},S.card,muted)},"Nothing left with these filters."),
      shown.length>limit&&h("button",{style:Object.assign({},S.btn("ghost"),{width:"100%"}),onClick:()=>setLimit(limit+25)},"Show 25 more")));

  const open_=l=>l.status!=="Closed"&&l.status!=="Dead";
  const leadList=saved.filter(l=>stFilter==="All"?true:stFilter==="Open"?open_(l):l.status===stFilter);
  const Leads=()=>h("div",null,
    h("div",{style:{display:"flex",gap:6,flexWrap:"wrap",marginBottom:14,alignItems:"center"}},["Open","All"].concat(STATUSES).map(x=>{ const n=x==="All"?saved.length:x==="Open"?saved.filter(open_).length:saved.filter(l=>l.status===x).length; return h("button",{key:x,"aria-pressed":stFilter===x,onClick:()=>setStFilter(x),style:{padding:"7px 13px",borderRadius:99,fontSize:12,fontWeight:700,border:"1px solid "+(stFilter===x?"var(--t-gold)":"var(--t-line)"),background:"transparent",color:stFilter===x?"var(--t-gold)":"var(--t-sub)"}},x+" "+n); }),
      leadList.length>0&&h("button",{style:Object.assign({},small("ghost"),{marginLeft:"auto"}),onClick:()=>download(leadList)},"Download mailing list")),
    leadList.length?leadList.map(p=>Row(p,true)):h("div",{style:Object.assign({},S.card,{textAlign:"center",padding:"36px 16px"})},h("div",{style:{fontWeight:700,color:"var(--t-ink)",marginBottom:6}},saved.length?"No leads with this status":"No saved leads yet"),h("div",{style:muted},"Open a house under Find and press Save lead.")));

  const Settings=()=>h("div",{style:Object.assign({},S.card,{marginBottom:16})},
    h("div",{style:{fontWeight:800,color:"var(--t-ink)",marginBottom:12}},"Offer settings (saved on this device)"),
    grid(150,[fld("Rough ARV = value ×",set.arvFactor,v=>{const s=Object.assign({},set,{arvFactor:v});setSet(s);if(num(v))LS.set("settings",Object.assign({},s,{arvFactor:num(v)}));},"1.15","decimal"),fld("Repairs per sqft",set.rehabSqft,v=>updSet("rehabSqft",v)),fld("Repairs if no sqft",set.rehabFlat,v=>updSet("rehabFlat",v)),fld("Target profit, % of ARV",set.profitPct,v=>updSet("profitPct",v)),fld("Assignment fee",set.fee,v=>updSet("fee",v)),fld("Open at, % of max",set.openPct,v=>updSet("openPct",v)),
      fld("Your name on letters",me.name,v=>{const m=Object.assign({},me,{name:v});setMe(m);LS.set("me",m);},"","text"),fld("Your phone on letters",me.phone,v=>{const m=Object.assign({},me,{phone:v});setMe(m);LS.set("me",m);},"","tel")]),
    h("div",{style:Object.assign({},muted,{marginTop:12})},"The rough ARV is only a sorting guess from the assessed or estimated value. Enter an ARV from real comps on each lead before you make an offer."));

  const lead=ltr&&saved.find(l=>l.id===ltr);
  return h("div",{style:{maxWidth:980}},
    h("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:10}},
      h("div",null,h("div",{style:{fontWeight:900,fontSize:20,color:"var(--t-ink)",letterSpacing:"-0.5px"}},"🎯 Off-Market Finder"),h("div",{style:Object.assign({},muted,{marginTop:2})},"Property owners ranked by signs they may sell below market.")),
      h("button",{"aria-expanded":showSet,style:Object.assign({},small("ghost"),{flexShrink:0}),onClick:()=>setShowSet(!showSet)},"Offer settings")),
    sync==="off"&&warn("sync",h("span",null,h("b",null,"Saving on this device only. "),syncMsg==="setup"?"Add OffMarket.gs to your Apps Script to share leads with your partners.":"Couldn't reach your Sheet ("+syncMsg+"). ",h("button",{onClick:connect,style:{background:"none",border:"none",color:"var(--t-gold)",fontWeight:700,fontSize:13,padding:"0 4px",textDecoration:"underline"}},"Try again"))),
    showSet&&Settings(),
    h("div",{role:"tablist",style:{display:"flex",borderBottom:"1px solid var(--t-line)",marginBottom:16}},tabBtn("find","Find"),tabBtn("leads","My leads ("+saved.length+")")),
    tab==="find"?Find():Leads(),
    lead&&h("div",{style:{position:"fixed",inset:0,background:"#000c",display:"flex",alignItems:"center",justifyContent:"center",zIndex:50,padding:16},onMouseDown:ev=>{if(ev.target===ev.currentTarget)setLtr(null);}},
      h("div",{role:"dialog","aria-label":"Letter to owner",style:Object.assign({},S.card,{width:"100%",maxWidth:620,maxHeight:"90vh",overflowY:"auto"})},
        h("div",{style:{fontWeight:800,color:"var(--t-ink)",marginBottom:4}},"Letter to "+(nice(lead.owner)||"the owner")),h("div",{style:Object.assign({},muted,{marginBottom:10})},[nice(lead.mail),nice(lead.mailCity),lead.mailState,lead.mailZip].filter(Boolean).join(", ")||"No mailing address in this data"),
        h("textarea",{key:lead.id,id:"om-letter","aria-label":"Letter text",defaultValue:letter(lead,me),style:Object.assign({},S.input,{minHeight:340,lineHeight:1.55,fontSize:14,resize:"vertical"})}),
        h("div",{style:{display:"flex",gap:8,justifyContent:"flex-end",marginTop:12,flexWrap:"wrap"}},h("button",{style:small("ghost"),onClick:()=>setLtr(null)},"Close"),h("button",{style:small("ghost"),onClick:()=>{setStatus(lead,"Contacted");setLtr(null);}},"Mark contacted"),h("button",{style:small(),onClick:()=>{const t=document.getElementById("om-letter");navigator.clipboard.writeText(t.value).then(()=>showToast("Letter copied")).catch(()=>{t.select();showToast("Press copy on your keyboard","error");});}},"Copy letter")))));
}
root.OffMarket=OffMarket; root.OffMarketLogic=Logic;
})(typeof window!=="undefined"?window:globalThis);
