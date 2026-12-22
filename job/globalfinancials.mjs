// Public consolidated reports; no watchlist, credentials or per-user inputs.
// SEC 20-F and 6-K facts may be denominated in the issuer's reporting currency.
// Only ARM has a quarterly USD history and a checked one-for-one ADS ratio.
// https://www.sec.gov/Archives/edgar/data/1973239/000197323926000097/R1.htm
import {parse} from './usfinancials.mjs';
const sec={
 ASML:[937966,/asml holding/i,'EUR'], SAP:[1000184,/sap se/i,'EUR'],
 TSM:[1046179,/taiwan semiconductor/i,'TWD'],NVO:[353278,/novo nordisk/i,'DKK'],
 ARM:[1973239,/arm holdings/i,'USD'],BABA:[1577552,/alibaba group/i,'CNY'],
 BIDU:[1329099,/baidu/i,'CNY']
};
const day=t=>new Date(t).toISOString().slice(0,10);
const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&day(d)===d;
const formOK=f=>/^(20-F|6-K)(\/A)?$/.test(f);
const accession=a=>/^\d{10}-\d{2}-\d{6}$/.test(a);
const report=(cik,a)=>'https://www.sec.gov/Archives/edgar/data/'+cik+'/'+a.replaceAll('-','')+'/'+a+'-index.htm';
const company=cik=>'https://www.sec.gov/edgar/browse/?CIK='+cik;
const tags={
 revenue:['Revenues','RevenueFromContractWithCustomerExcludingAssessedTax','Revenue'],
 operatingIncome:['OperatingIncomeLoss','ProfitLossFromOperatingActivities'],
 netIncome:['NetIncomeLoss','ProfitLossAttributableToOwnersOfParent','ProfitLoss'],
 cfo:['NetCashProvidedByUsedInOperatingActivities','CashFlowsFromUsedInOperatingActivities'],
 capex:['PaymentsToAcquirePropertyPlantAndEquipment','PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities']
};
function annual(data,cik,unit,cutoff){
 const facts=data.facts?.['ifrs-full']||data.facts?.['us-gaap'];
 const all=new Map();
 for(const tag of Object.values(tags).flat())for(const row of facts?.[tag]?.units?.[unit]||[]){
  const {start,end,filed,form,accn,val}=row;
  const span=(Date.parse(end)-Date.parse(start))/864e5+1;
  if(!/^20-F(\/A)?$/.test(form)||!accession(accn)||![start,end,filed].every(iso)||span<355||span>375||
    end>filed||filed>cutoff||Date.parse(filed)-Date.parse(end)>200*864e5||!Number.isFinite(val))continue;
  const key=accn+'|'+start+'|'+end;
  if(!all.has(key))all.set(key,{asOf:end,filed,form,accn,url:report(cik,accn),period:'FY',values:new Map()});
  const values=all.get(key).values;
  values.set(tag,values.has(tag)&&values.get(tag)!==val?null:val)
 }
 const rows=[...all.values()].sort((a,b)=>b.asOf.localeCompare(a.asOf)||b.filed.localeCompare(a.filed)||b.accn.localeCompare(a.accn));
 function extract({values,...x}){
  for(const [key,names] of Object.entries(tags)){
   const choice=names.filter(name=>values.has(name)).map(name=>values.get(name));
   x[key]=key==='revenue'&&choice.length&&choice.every(Number.isFinite)?Math.max(...choice):choice[0]??null
  }
  if(!(x.revenue>0))throw Error('Umsatz fehlt');
  if(x.capex<0)x.capex=null;
  x.fcf=[x.cfo,x.capex].every(Number.isFinite)?x.cfo-x.capex:null;
  return x
 }
 if(!rows.length||Date.parse(cutoff)-Date.parse(rows[0].asOf)>550*864e5)throw Error('Kein aktueller Jahresbericht');
 const x=extract(rows[0]);
 const prev=rows.findLast(r=>Math.abs((Date.parse(x.asOf)-Date.parse(r.asOf))/864e5-365)<10&&r.filed<x.filed);
 const previous=prev?extract(prev):null;
 // No price multiple from this annual-only fallback or a synthetic ADS conversion.
 return {...x,source:'SEC',cik,unit,previous,previousRevenue:previous?.revenue??null}
}
function arm(data,cik,cutoff){
 // Both SEC forms carry US-GAAP facts for ARM. Adapt only their period class,
 // retaining the actual form and accession for every reported period.
 const gaap={},forms=new Map();
 for(const [tag,values] of Object.entries(data.facts?.['us-gaap']||{})){
  const units={};
  for(const [unit,rows] of Object.entries(values.units||{}))if(Array.isArray(rows)){
   units[unit]=rows.filter(r=>formOK(r.form)).map(r=>{
    forms.set(r.accn,r.form);
    return {...r,form:r.form.replace(/^20-F/,'10-K').replace(/^6-K/,'10-Q')}
   })
  }
  gaap[tag]={units}
 }
 const x=parse({cik,entityName:data.entityName,facts:{'us-gaap':gaap}},cik,cutoff);
 for(const entry of [x,x.previous,...(x.history||[])])if(entry)entry.form=forms.get(entry.accn);
 delete x.history;
 return x
}
function notice(data,cik,cutoff){
 const r=data.filings?.recent;
 if(!Array.isArray(r?.form))throw Error('Keine Einreichungsliste');
 return r.form.map((form,i)=>({form,date:r.filingDate[i],a:r.accessionNumber[i]}))
  .filter(v=>formOK(v.form)&&iso(v.date)&&v.date<=cutoff&&accession(v.a))
  .sort((a,b)=>b.date.localeCompare(a.date)||b.a.localeCompare(a.a))[0]
}

const ir={
 "BAS": "https://www.basf.com/global/en/investors/calendar-and-publications/service-for-shareholders/ir-magazine/",
 "RHM": "https://www.rheinmetall.com/en/investor-relations/publications/financial-publications-and-presentations",
 "SIE": "https://www.siemens.com/en-gb/company/investor-relations/financial-results/",
 "ENR": "https://www.omterra.com/global/en/home/investor-relations/publications-ad-hoc.html",
 "SU": "https://www.se.com/ww/en/about-us/investor-relations/financial-results/",
 "ABB": "https://www.abb.com/global/en/company/investors/reporting/quarterly-results",
 "ROG": "https://www.roche.com/investors/reports",
 "0700": "https://www.tencent.com/category/financial/",
 "BYD": "https://www.bydglobal.com/en/investor-relations",
 "7011.T": "https://www.mhi.com/finance/library/result"
};
export const globalIds=Object.freeze([...Object.keys(sec),'9988',...Object.keys(ir)]);
export const irHosts=Object.freeze([...new Set(Object.values(ir).map(u=>new URL(u).hostname))]);
// Direct issuer releases. These dates are fixed documentary baselines,
// never a claim that the current retrieval completed successfully.
const releases={
 '0700':['2026-11-18','https://www.tencent.com/wp-content/uploads/2026/11/Tencent-Announces-2026-Third-Quarter-Results.pdf'],
 BYD:['2026-10-29','https://www.bydglobal.com/material/__CN/group-official-website/file/en/investor-relations/financial-reports/2026-THIRD-QUARTERLY-REPORT.pdf']
};

// Check public report directories only. A 6-K can be unrelated to earnings.
// A link in a directory proves discovery, never the publication hour or a price effect.
function directory(id,html,cutoff){
 const text=html.replaceAll('\\u002F','/').replaceAll('&quot;','"').replaceAll('%20',' ');
 const patterns={
  BAS:/\/ir-magazine\/20\d\d\/([1-4])q(20\d\d)/ig,
  RHM:/Rheinmetall-(?:Quarterly-Statement|Half-Yearly-Financial-Report|Half-Year-Financial-Report)-(20\d\d)-Q([1-4])\.pdf/ig,
  SIE:/\/(20\d\d)-q([1-4])-earnings-release-en\.pdf/ig,
  SU:/\/release-(q[1-4]|hy|fy)-(?:revenues|results)-(20\d\d)/ig,
  ROG:/\/investors\/events\/(q[1-4]|hy|fy)-(20\d\d)/ig,
  '7011.T':/\/finance\/library\/result\/pdf\/fy(20\d\d)([1-4])q\/financial_results\.pdf/ig,
  '0700':/Tencent-Announces-(20\d\d)-(First|Second|Third|Fourth)-Quarter-Results\.pdf/ig,
  BYD:/(20\d\d)-(First|Second|Third|Fourth)-Quarterly-Report\.pdf/ig,
  ABB:/<td>Q([1-4]) (20\d\d)<\/td>\s*<td><a href="https:\/\/[^"]{1,480}"/ig,
  ENR:/earnings[-_ ]release[-_ ]q([1-4])[-_ ](?:fy[-_ ]?)?(20\d\d)/ig
 };
 const words={first:1,second:2,third:3,fourth:4,hy:2,fy:4};
 const matches=[];
 for(const m of text.matchAll(patterns[id])){
  const [y,q]=m[1].startsWith('20')?[m[1],m[2]]:[m[2],m[1]];
  const n=words[q.toLowerCase()]||Number(q.replace(/^q/i,''));
  if(!n||y<2024||y>+cutoff.slice(0,4))continue;
  const offset=['SIE','ENR'].includes(id)?-3:id==='7011.T'?3:0;
  if(Date.UTC(+y,n*3+offset,0)>Date.parse(cutoff))continue;
  matches.push({key:+y*4+n,noticeType:(q.toLowerCase()==='hy'?'H1':q.toLowerCase()==='fy'?'FY':'Q'+n)+' '+y})
 }
 return matches.sort((a,b)=>b.key-a.key)[0]
}
export async function international({now=Date.now(),previous={},request=fetch}={}){
 const cutoff=day(now),result={};
 let last=0;
 async function read(url,json=true){
  if(request===fetch)await new Promise(r=>setTimeout(r,Math.max(0,last+240-Date.now())));
  last=Date.now();
  const response=await request(url,{credentials:'omit',redirect:'error',headers:{'User-Agent':'Ecliptic Research financial filings',Accept:json?'application/json':'text/html'},signal:AbortSignal.timeout(10000)});
  const max=json?32e6:4e6;
  if(!response.ok||Number(response.headers.get('content-length'))>max)throw Error('Quelle nicht erreichbar');
  const raw=await response.text();
  if(raw.length>max)throw Error('Ungültige Größe');
  return json?JSON.parse(raw):raw
 }
 for(const [id,[cik,name,unit]] of Object.entries(sec)){
  const old=previous[id]?.cik===cik?previous[id]:null;
  const file='CIK'+String(cik).padStart(10,'0')+'.json';
  let row=old||{url:company(cik),source:'SEC',cik};
  let latest;
  try{
   const d=await read('https://data.sec.gov/submissions/'+file);
   if(Number(d.cik)!==cik||!name.test(d.name))throw Error('Emittent');
   latest=notice(d,cik,cutoff);
   if(!latest||latest.date<old?.noticeDate)throw Error('Rückstand')
  }catch{latest=null}
  try{
   // A notice change can precede tagged disclosures. Retry such cases. Otherwise
   // reuse the verified statement within the same day instead of downloading it repeatedly.
   const cached=old?.asOf&&latest&&old.noticeUrl===report(cik,latest.a)&&old.lastVerifiedDay===cutoff&&!old.stale&&
    latest.date<day(now-2*86400000);
   if(cached)row=old;
   else{
   const d=await read('https://data.sec.gov/api/xbrl/companyfacts/'+file);
   if(Number(d.cik)!==cik||!name.test(d.entityName))throw Error('Emittent');
   const fresh=id==='ARM'?arm(d,cik,cutoff):annual(d,cik,unit,cutoff);
   if(fresh.asOf<old?.asOf||fresh.asOf===old?.asOf&&fresh.filed<old?.filed)throw Error('Rückstand');
   row=fresh;
   }
  }catch{
   // A current filing notice can be verified without a usable XBRL report.
   // Do not label an old statement fresh just because the submissions feed works.
   row=latest&&!row.asOf?{url:report(cik,latest.a),source:'SEC',cik}:{...row,stale:true}
  }
  if(latest)row={...row,noticeType:latest.form,noticeDate:latest.date,noticeUrl:report(cik,latest.a)};
  else row={...row,stale:true,...(old?.noticeDate?{noticeType:old.noticeType,noticeDate:old.noticeDate,noticeUrl:old.noticeUrl}:{})};
  result[id]=row
 }
 // Same consolidated accounts on both listings, never a translated or substituted quote.
 result['9988']={...result.BABA};
 for(const [id,url] of Object.entries(ir)){
  const base={source:'Investor Relations',url};
  const pinned=releases[id];
  const initial=pinned&&pinned[0]<=cutoff?{...base,noticeType:'Q3 2026',noticeDate:pinned[0],noticeUrl:pinned[1]}:null;
  const prior=previous[id]?.url===url&&previous[id]?.noticeType?previous[id]:initial;
  try{
   const found=directory(id,await read(url,false),cutoff);
   if(!found)throw Error('Keine eindeutige Periode');
   const old=/^(Q[1-4]|H1|FY) (20\d\d)$/.exec(prior?.noticeType);
   if(old&&(+old[2]*4+({FY:4,H1:2}[old[1]]||+old[1][1]))>found.key)throw Error('Rückstand');
   result[id]=initial&&found.noticeType===initial.noticeType?initial:
    {...base,noticeUrl:url,noticeType:found.noticeType,detectedAt:found.noticeType===prior?.noticeType&&iso(prior.detectedAt)&&prior.detectedAt<=cutoff?prior.detectedAt:cutoff}
  }catch{result[id]={...(prior||base),stale:true}}
 }
 return result
}
