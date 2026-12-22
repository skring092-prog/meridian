// Public, non-commercial issuer data only. No account, portfolio or device input.
// SEC EDGAR submissions signal changes. Companyfacts is read only after a filing,
// on a retry or during reconciliation. No unstructured release becomes an XBRL fact.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {issuers,parse} from './usfinancials.mjs';
import {reference,referenceWindow} from './comparables.mjs';
const DAY=86400000, us='https://data.sec.gov/';
const iso=ms=>new Date(ms).toISOString(),day=ms=>iso(ms).slice(0,10);
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&day(Date.parse(d))===d;
const validAcc=n=>typeof n==='string'&&/^\d{10}-\d\d-\d{6}$/.test(n);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const unchanged=(a,b)=>a?.accn===b?.accn&&a?.filed===b?.filed&&a?.asOf===b?.asOf;
const key=cik=>'CIK'+String(cik).padStart(10,'0')+'.json';
function edgar(request){
 let next=0,pause=false;
 return async(path,max)=>{
  if(pause)throw Error('Quelle pausiert');
  if(next>Date.now())await wait(next-Date.now());
  next=Date.now()+320;
  const r=await request(us+path,{signal:AbortSignal.timeout(16000),redirect:'error',credentials:'omit',
   headers:{Accept:'application/json','User-Agent':'Ecliptic Research financial filings'}});
  if([403,429].includes(r.status))pause=true;
  if(!r.ok||!r.body||Number(r.headers.get('content-length'))>max)throw Error('SEC-Abruf');
  const chunks=[];let size=0;
  for await(const part of r.body){size+=part.byteLength;if(size>max)throw Error('Dateigröße');chunks.push(part)}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
 }
}
export function filings(id,doc,today){
 const [cik,match]=issuers[id];
 if(+doc.cik!==cik||!match.test(doc.name)||!doc.tickers?.includes(id))throw Error('Zuordnung');
 const list=doc.filings?.recent;
 if(!Array.isArray(list?.form)||!list.form.length||list.form.length>100000)throw Error('Register');
 const rows=[];
 for(const [i,form] of list.form.entries()){
  const results=/^8-K(\/A)?$/.test(form)&&String(list.items?.[i]).split(',').map(s=>s.trim()).includes('2.02');
  if(!results&&!/^10-[KQ](\/A)?$/.test(form))continue;
  const filed=list.filingDate?.[i],asOf=list.reportDate?.[i],accn=list.accessionNumber?.[i];
  if(!valid(filed)||!valid(asOf)||filed>today||asOf>filed||!validAcc(accn))continue;
  if(!results&&form.endsWith('/A')&&+list.isXBRL?.[i]===0)continue;
  const url='https://www.sec.gov/Archives/edgar/data/'+cik+'/'+accn.replaceAll('-','')+'/'+accn+'-index.htm';
  rows.push({form,filed,asOf,accn,url,index:i,results})
 }
 // A release alongside the report on the same day is not a new fiscal period.
 const latest=rows.filter(v=>!v.results).sort((a,b)=>b.asOf.localeCompare(a.asOf)||b.filed.localeCompare(a.filed)||a.index-b.index)[0];
 const news=rows.find(v=>v.results&&(!latest||v.filed>latest.filed));
 const clean=v=>v?{form:v.form,asOf:v.asOf,filed:v.filed,accn:v.accn,url:v.url}:null;
 return {document:clean(latest),results:clean(news)}
}
export function compact(x){
 if(!x)return null;
 const keys=['source','cik','asOf','filed','period','unit','url','annualUrl','form','accn','shares','eps','revenue','netIncome','operatingIncome','cfo','capex','fcf','cash','debt','shareBasisOpen','bank'];
 const select=r=>r?Object.fromEntries(keys.filter(k=>r[k]!==undefined).map(k=>[k,r[k]])):null;
 return {...select(x),previous:select(x.previous)}
}
async function withReference(id,x,old,now,request){
 if(!x||!x.previous)return x;
 const expected=referenceWindow(x,now);
 if(!expected)return x;
 const ref=old?.ref;
 if(ref&&expected.start===ref.start&&expected.date===ref.date&&unchanged(x,old)&&unchanged(x.previous,old.previous)&&x.shares===old.shares&&x.previous.shares===old.previous.shares)return {...x,ref};
 let fresh;
 try{fresh=await reference(id,x,now,request)}catch{}
 return fresh?{...x,ref:fresh}:x
}
export async function inspect(id,prev,now,sec,request=fetch){
 const [cik,match]=issuers[id],today=day(now);
 const {document,results}=filings(id,await sec('submissions/'+key(cik),18e6),today);
 if(prev?.document&&(!document||document.asOf<prev.document.asOf||document.asOf===prev.document.asOf&&document.filed<prev.document.filed))throw Error('Rückläufiges Register');
 if(prev?.results&&!results&&(!document||document.filed<prev.results.filed))throw Error('Meldung noch offen');
 const row={checkedAt:iso(now),document,results,facts:prev?.facts||null,status:'history'};
 if(!document)return {...row,status:results?'preliminary':'history'};
 if(prev?.status==='pending'&&unchanged(document,prev.document)&&Date.parse(document.filed)<now-3*DAY&&
    Date.parse(prev?.retriedAt)>now-6*3600000)return {...row,status:'pending',retriedAt:prev.retriedAt};
 const has=unchanged(document,prev?.facts);
 const freshEnough=Date.parse(prev?.retrievedAt)>now-7*DAY;
 const retryHistory=prev?.status==='history'&&unchanged(document,prev.document)&&Date.parse(prev?.retrievedAt)>now-12*3600000;
 if((!has||!freshEnough)&&!retryHistory){
  try{
   const doc=await sec('api/xbrl/companyfacts/'+key(cik),52e6);
   if(+doc.cik!==cik||!match.test(doc.entityName))throw Error('Identität');
   let x;
   try{x=compact(parse(doc,cik,today))}catch{
    if(!row.facts&&Date.parse(document.filed)<now-3*DAY)return {...row,status:results?'preliminary':'history',retrievedAt:iso(now)};
    throw Error('Auswertung offen')
   }
   if(!unchanged(document,x)||x.form!==document.form||x.unit!=='USD'||x.cik!==cik||!(x.revenue>0))throw Error('Bericht und Zahlen noch nicht synchron');
   row.facts=x;row.retrievedAt=iso(now)
  }catch{return {...row,status:'pending',retriedAt:iso(now)}}
 }else row.retrievedAt=prev.retrievedAt;
 if(retryHistory)return {...row,status:'history'};
 row.facts=await withReference(id,compact(row.facts),prev?.facts,now,request);
 row.status=results?'preliminary':'reported';
 return row
}
const stale=(prev={})=>({...prev,status:'failed'});
export async function refreshUS(previous={},now=Date.now(),request=fetch,ids=Object.keys(issuers)){
 const sec=edgar(request),out={};
 for(const id of ids){
  try{out[id]=await inspect(id,previous[id],now,sec,request)}
  catch{out[id]=stale(previous[id])}
 }
 return out
}


// Non-US data is kept in its original reporting currency. An ADR and a home
// listing can reference the same issuer, never each other's quote.
async function globalRows(previous,now,request){
 const {international,globalIds}=await import('./globalfinancials.mjs');
 const prior={};
 for(const id of globalIds){
  const r=previous[id];
  if(r)prior[id]={...r.facts,...r.notice,lastVerifiedDay:r.checkedAt?.slice(0,10),stale:r.status==='failed'}
 }
 let results={};
 try{results=await international({previous:prior,now,request})}catch{}
 const out={};
 for(const id of globalIds){
  const v=results[id],old=previous[id];
  if(!v?.url){out[id]=stale(old);continue}
  const keys=['source','url','noticeType','noticeUrl','noticeDate','detectedAt'];
  const notice=Object.fromEntries(keys.filter(k=>typeof v[k]==='string').map(k=>[k,v[k]]));
  if(v.stale){
   out[id]=stale(old);
   if(!old?.notice?.noticeType||notice.noticeDate>old?.notice?.noticeDate)out[id].notice=notice;
   continue
  }
  if(old?.facts?.asOf&&(!v.asOf||v.asOf<old.facts.asOf)||old?.notice?.noticeDate&&!notice.detectedAt&&(!notice.noticeDate||old.notice.noticeDate>notice.noticeDate)){
   out[id]=stale(old);continue
  }
  let facts=v.asOf&&v.filed&&v.revenue>0?compact(v):null;
  if(id==='ARM'&&facts?.period==='TTM'&&facts.unit==='USD')facts=await withReference(id,facts,old?.facts,now,request);
  const status=facts?'reported':notice.noticeDate||notice.detectedAt?'notice':'source';
  out[id]={checkedAt:iso(now),status,notice,facts}
 }
 return out
}
export function checkOutput(rows,now){
 const list=Object.entries(rows),has=Object.values(issuers);
 if(list.length!==71||!Object.keys(issuers).every(id=>rows[id]))throw Error('Katalog unvollständig');
 for(const [id,r] of list){
  if(!/^[A-Z0-9.]{1,9}$/.test(id)||!['reported','preliminary','history','pending','failed','notice','source'].includes(r.status))throw Error('Datensatz ungültig');
  const x=r.facts;
  if(!x)continue;
  if(!valid(x.asOf)||!valid(x.filed)||x.asOf>x.filed||x.filed>day(now)||!(x.revenue>0)||x.source!=='SEC'||
    !Number.isSafeInteger(x.cik)||issuers[id]&&x.cik!==issuers[id][0]||!x.url.startsWith('https://www.sec.gov/Archives/edgar/data/'+x.cik+'/'))throw Error('Bericht prüfen '+id);
  if(x.ref&&(!(x.ref.price>0)||x.ref.n!==20||!x.previous||x.ref.start<=x.previous.filed||x.ref.date>=x.asOf))throw Error('Kursbezug '+id)
 }
 const checked=Object.keys(issuers).filter(id=>rows[id].status!=='failed').length;
 if(checked<has.length*.75||list.filter(([,r])=>r.facts).length<30)throw Error('Zu viele Quellen ausgefallen. Bestehende Ausgabe bleibt erhalten.');
 return true
}
export function changed(old,rows,now){
 // Heartbeat at most once per 6 hours if no data or source status has changed.
 if(!old?.stamp||now-Date.parse(old.stamp)>=6*3600000)return true;
 const key=o=>JSON.stringify(o,(k,v)=>['checkedAt','retrievedAt','retriedAt'].includes(k)?undefined:v);
 return key(old.rows)!==key(rows)
}
export async function build({now=Date.now(),previous=null,request=fetch}={}){
 const before=previous?.rows||{};
 const usRows=await refreshUS(before,now,request);
 const rest=await globalRows(before,now,request);
 const rows={...usRows,...rest};
 checkOutput(rows,now);
 return {schema:1,stamp:iso(now),rows}
}
export async function publish(output,previous=null,now=Date.now()){
 const data=await build({now,previous});
 const stats={};
 for(const r of Object.values(data.rows))stats[r.status]=(stats[r.status]||0)+1;
 console.log('Berichtsprüfung',data.stamp,stats);
 if(!changed(previous,data.rows,now)){console.log('Keine neuen Daten.');return}
 const encoded=JSON.stringify(data)+'\n';
 if(Buffer.byteLength(encoded)>420000||/\/Users\/|@|<(?:html|script)|localhost|127\.0\.0\.1/i.test(encoded))throw Error('Datenumfang prüfen');
 await writeFile(output+'.new',encoded);
 await rename(output+'.new',output)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const file='financials.json';
 let old=null;
 try{old=JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
 await publish(file,old)
}
