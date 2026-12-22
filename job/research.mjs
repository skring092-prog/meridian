// Public inputs only. No account, device, favorites or portfolio enter these stages.
import {weltquellen} from './weltquellen.mjs';
import {marktbild} from './marktbild.mjs';
import {chancen} from './chancen.mjs';
import {lastClose} from './kurse.mjs';
const DAY=86400000;
const berlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
const day=t=>berlin.format(t);
const clean=(v,n=230)=>String(v||'').replace(/[<>\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const link=str=>{try{const u=new URL(str);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=2200?u.href:''}catch{return ''}};
const domain=url=>new URL(url).hostname.replace(/^(www\.|investor\.|ir\.)/,'');
const canon=url=>{const u=new URL(url);u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|ref$|fbclid|gclid)/i.test(k))u.searchParams.delete(k);return u.href.replace(/\/$/,'')};
const tokens=t=>new Set(t.toLowerCase().replace(/[^a-zäöüß0-9]+/g,' ').split(' ').filter(k=>k.length>3));
const similar=(a,b)=>{const x=tokens(a),y=tokens(b),n=Math.min(x.size,y.size);return a===b||n>=4&&[...x].filter(k=>y.has(k)).length/n>=.8};
const sectors=[
 [/notenbank|zentralbank|leitzins|geldpolitik|monetary policy/i,'Geldpolitik'],
 [/bank|financial|kredit|versicher|zahlung|finance/i,'Finanzen'],
 [/energie|energy|oil|gas|opec|strom|ölpreis/i,'Energie'],
 [/pharma|health|medizin|impf|medikament|lupus|roche/i,'Gesundheit'],
 [/chip|halbleiter|nvidia|softwar|cloud|google|alphabet|microsoft|openai|anthropic|amazon web|\bki\b|\bai\b/i,'Technologie'],
 [/industrie|fertigung|rüst|defen[sc]e|flugzeug|auto/i,'Industrie'],
 [/handelspolitik|zölle|tariff|export|import|\btrade\b/i,'Welthandel'],
 [/gold|silber|metal|kupfer/i,'Rohstoffe'],
 [/bitcoin|krypto|crypto|ethereum/i,'Krypto'],
 [/zins|inflation|bond|preis|rates|cpi|bip|konjunktur/i,'Konjunktur'],
 [/konsum|retail|shopping|einzelhandel|reisen/i,'Konsum']
];
function fromFeed(x){
 const t=x.title||'',provider=x.provider;
 if(['pod','fxref','synth'].includes(provider)||!t||x.archived||x.stale)return;
 const desk=provider==='desk',press=provider==='press';
 const agency={fed:'USA',ecb:'Europa',china:'China',usa:'USA'}[provider];
 let title=t,summary=x.summary,next=x.next||x.hint;
 if(!desk&&!press&&!agency&&!/earnings|quarterly results|acquisit|profit warning|contract award|dividend|outlook|guidance|regulatory approval|buyback|restructur/i.test(t))return;
 if(agency&&!/rate|inflation|capital|liquidity|policy|prices|employment|production|sales|PMI|GDP|growth|consum|investment|financial stability|monetary|market structure/i.test(t))return;
 const buffer=t.match(/additional capital requirement for the largest and most complex banks will be maintained at (\d{4}) levels through December 31, (\d{4})/i);
 if(provider==='fed'&&buffer){
  title='Fed hält Kapitalaufschläge für US-Großbanken bis Ende '+buffer[2]+' konstant';
  summary='Die größten US-Banken können weiter mit den Aufschlägen von '+buffer[1]+' planen. Ihre übrigen Kapitalanforderungen können sich ändern.';
  next='Was ändert die endgültige Regel für die einzelnen Banken?'
 }else if(provider==='ecb'&&/build-up of releasable capital buffers/i.test(t)){
  title='EZB setzt auf freisetzbare Kapitalpuffer für Banken';
  summary='Zusätzliche Reserven sollen in Krisen die Kreditvergabe stützen. Die Strategie allein erhöht keine einzelne Bankanforderung.';
  next='Welche nationalen Behörden passen die Puffer an?'
 }
 if(!summary&&!agency&&!desk)return;
 const sector=sectors.find(([rx])=>rx.test(t))?.[1]||((agency||x.kind==='markt')?'Gesamtmarkt':'Weitere Unternehmen');
 return {key:x.key,title,summary:summary||'Originalmeldung der Behörde. Bezugsperiode und Details vor einer Einordnung prüfen.',
  date:x.publishedAt,url:x.url,source:desk?x.links?.[0]?.label||x.source:x.source,region:agency||(/australi/i.test(t)?'Australien':/kanad/i.test(t)?'Kanada':/japan/i.test(t)?'Japan':null)||x.labels?.find(l=>['Europa','USA','China'].includes(l))||'International',
  sector,ids:x.ids,next,counter:x.counter,effect:x.effect,origin:x.origin,
  evidence:desk?'Redaktion':agency?'Primärquelle':press?'Pressehinweis':'Unternehmen',primary:!!agency,kind:x.kind,press}
}
function normalize(x,now){
 if(!x||!link(x.url)||!x.title||!x.summary)return;
 const age=(now-Date.parse(x.date))/DAY;
 if(!(age>=0&&age<=1))return;
 const title=clean(x.title),summary=clean(x.summary,750),url=link(x.url);
 const evidence=x.evidence||(x.primary?'Primärquelle':'Hinweis');
 const source=clean(x.source,120)||domain(url),pub=x.press?source:domain(url);
 const item={title,summary,source,url,date:x.date,...(x.dateOnly?{dateOnly:true}:{}),region:clean(x.region,45)||'International',
  sector:clean(x.sector,50)||'Gesamtmarkt',publisher:pub,evidence,ids:(x.ids||[]).filter(s=>/^[A-Z0-9.-]{1,14}$/.test(s)).slice(0,8)};
 for(const k of ['key','effect','next','counter','origin'])if(x[k])item[k]=clean(x[k],750);
 // Impact proxies and evidence. No reward for a ticker, geography, or user action.
 const market=/zinssatz|inflation|ausblick|z[oö]ll|produktion|konjunktur|arbeitsmarkt|stabilit|kapital|energie|gas|ölpreis|beschluss|ausfuhr|trade|interest rates|preise|bank|growth|sanction|sanktion/i.test(title);
 const surprise=/erwartet|erwartung|konsens|prognose/i.test(summary)&&/\d/.test(summary)&&/über|unter|abweich|stärker|schwächer/i.test(summary);
 const evidenceScore=evidence==='Redaktion'?29:x.primary?25:evidence==='Unternehmen'?10:3;
 const score=evidenceScore+(market?12:0)+(x.kind==='markt'?8:0)+(x.effect?7:0)+(x.counter?4:0)+(surprise?4:0)+Math.round((1-age)*8);
 return {item,score,eligible:evidenceScore>=10&&!summary.startsWith('Originalmeldung')}
}
function select(rows){
 const pool=[],ranked=[];
 for(const a of rows.sort((a,b)=>b.score-a.score||b.item.date.localeCompare(a.item.date)||a.item.title.localeCompare(b.item.title))){
  if(pool.some(b=>canon(a.item.url)===canon(b.item.url)||similar(a.item.title,b.item.title)))continue;
  pool.push(a)
 }
 const rest=pool.filter(x=>x.eligible);
 const score=a=>a.score-ranked.reduce((p,b)=>p+(a.item.sector===b.sector?13:0)+(a.item.publisher===b.publisher?8:0)+
  (a.item.ids.some(id=>b.ids.includes(id))?12:0),0);
 while(rest.length&&ranked.length<8){
  rest.sort((a,b)=>score(b)-score(a));ranked.push(rest.shift().item)
 }
 return {pool:pool.map(x=>x.item),ranked}
}
const dims=['region','sector','publisher'];
const count=(rows,k)=>{const c=new Map();for(const x of rows)c.set(x[k],(c.get(x[k])||0)+1);return [...c].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))};
function audit(previous,now,pool,top,ranked){
 const today=day(now),min=new Date(Date.parse(today)-6*DAY).toISOString().slice(0,10);
 const history=(previous?.history||[]).filter(h=>h.day>=min&&h.day<today);
 const prior=previous?.history?.find(h=>h.day===today);
 const hour=+new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit'}).format(now);
 const sample={day:today,stamp:new Date(now).toISOString(),available:pool.length,chosen:top.length};
 for(const k of dims)sample[k]=[count(pool,k),count(top,k)];
 const missed=ranked.slice(3).find(a=>top.every(b=>b.sector!==a.sector))||ranked[3];
 if(missed)sample.missed={title:missed.title,url:missed.url,date:missed.date,source:missed.source,sector:missed.sector};
 // Keep one observation per Berlin day. Close the morning sample after 11.
 if(prior?.chosen&&((hour>=11&&prior.chosen>=sample.chosen)||!sample.chosen))history.push(prior);
 else if(sample.available)history.push(sample);
 const totals={};
 for(const k of dims){
  const n=new Map();
  for(const h of history)for(let i=0;i<2;i++)for(const [name,v] of h[k][i]){
   if(!n.has(name))n.set(name,[0,0]);n.get(name)[i]+=v
  }
  totals[k]=[...n].map(([label,[available,chosen]])=>({label,available,chosen})).sort((a,b)=>b.chosen-a.chosen||b.available-a.available)
 }
 return {history,totals,days:history.length,available:history.reduce((a,b)=>a+b.available,0),chosen:history.reduce((a,b)=>a+b.chosen,0),
  missed:history.slice().reverse().find(h=>h.missed)?.missed}
}

function verify(issue,now,top){
 const gaps=[],items=[],p=issue.podcast,n=issue.synth?.entries?.[0];
 function claims(name,date,raw,checks,failed){
  const media=link(raw),age=now-Date.parse(date);
  if(failed)gaps.push(name+' konnte nicht vollständig aktualisiert werden.');
  if(!media||!(age>=0&&age<7*DAY)||!checks?.length){
   gaps.push(name+' ohne aktuelle Prüfpunkte.');return
  }
  for(const c of checks.slice(0,12)){
   const proof=link(c.url);
   const independent=proof&&domain(proof)!==domain(media)&&!domain(proof).endsWith('.'+domain(media));
   const dated=/\b20\d{2}\b/.test(c.source||'');
   const status=independent&&dated&&['belegt','abweichend'].includes(c.status)?c.status:'offen';
   if(items.some(x=>x.media===media&&x.summary===c.summary))continue;
   items.push({title:name+' · '+clean(c.topic),summary:clean(c.summary,650),source:independent?clean(c.source)||domain(proof):name,
    date,url:independent?proof:media,media,status,...(name==='Podcast'&&Number.isFinite(c.start)?{start:c.start}:{})})
  }
 }
 claims('Podcast',p?.episode?.date,p?.episode?.url,p?.checks,issue.podcastError);
 claims('Synthszr',n?.publishedAt,n?.url,issue.newsletterChecks?.filter(c=>c.articleUrl===n?.url),issue.synth?.error||issue.synth?.cached);
 const count=status=>items.filter(x=>x.status===status).length;
 const summary=items.length?count('belegt')+' belegt · '+count('offen')+' offen · '+count('abweichend')+' abweichend. Letzte verfügbare Ausgaben.':'Keine aktuellen Medienbelege verfügbar.';
 const doubts=top.filter(x=>x.counter||x.next).map(x=>({title:x.title,summary:x.counter||x.next,date:x.date,url:x.url,source:x.source,status:x.counter?'Gegenargument':'Prüffrage'}));
 return {headline:'Podcast und Newsletter',summary,items:[...items,...doubts],gaps}
}
const missing=name=>({headline:name+' offen',summary:'Aktuelle Daten fehlen.',items:[],gaps:[name+' nicht abrufbar.']});
export function compose(issue,previous={},world={},signals={},scout){
 const now=Date.parse(issue.stamp),gaps=[...(world.gaps||[])],inputs=[...(world.items||[])];
 for(const [name,s] of Object.entries(issue.sources||{})){
  if(s.manual||['pod','fxref'].includes(name))continue;
  if(s.error){gaps.push((s.rows?.[0]?.source||name)+' ohne frische Daten.');continue}
  if(s.partial?.length&&name==='press')gaps.push('Presse zu '+s.partial.length+' Unternehmen nicht aktualisiert.');
  for(const x of s.rows||[])inputs.push(fromFeed(x))
 }
 for(const x of issue.desk?.rows||[])if(Number.isFinite(Date.parse(issue.desk.asOf))&&day(Date.parse(issue.desk.asOf))===day(now))inputs.push(fromFeed(x));
 const {pool,ranked}=select(inputs.map(x=>normalize(x,now)).filter(Boolean));
 const top=ranked.slice(0,3);
 if(top.length<3)gaps.push('Weniger als drei eigenständige Entwicklungen mit ausreichender Grundlage in 24 Stunden.');
 const weekly=audit(previous.weekly,now,pool,top,ranked);
 const global={headline:'Weltmärkte in 90 Sekunden',summary:top.length+' Schwerpunkte aus '+pool.length+' unterschiedlichen Meldungen in 24 Stunden.',items:ranked,gaps};
 const calendar=(world.calendar||[]).filter(x=>link(x.url)&&Date.parse(x.date)>=now&&Date.parse(x.date)<now+7*DAY).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,10);
 const check=verify(issue,now,top);
 const scan=scout||missing('Unternehmenssuche');
 const checked=Math.min(3,scan.checkedItems??scan.items.length);
 const shortList={...scan,items:scan.items.slice(0,3).map(x=>({...x,usScreen:true})),checkedItems:checked};
 if(scan.items.length>3)shortList.headline=checked+' Prüfkandidaten';
 return {version:1,stamp:issue.stamp,global,calendar,weekly,intelligence:signals.intelligence||missing('Marktbreite'),
  risk:signals.risk||{...missing('Risiko'),level:'offen'},scout:shortList,check}
}
export async function research(issue,previous={},request=fetch){
 const now=Date.parse(issue.stamp);
 const cached=previous.scout?.session===lastClose(now)&&previous.scout?.scanned>=1000&&Array.isArray(previous.scout?.items);
 const [world,signals,scout]=await Promise.allSettled([weltquellen(now,request),marktbild(issue,request,previous),cached?previous.scout:chancen(issue,request)]);
 return compose(issue,previous,world.value||missing('Weltquellen'),signals.value,scout.value)
}
