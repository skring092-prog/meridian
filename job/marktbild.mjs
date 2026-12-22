// Öffentliche Aggregationen. Keine Einzelkurse, Nutzermerkmale oder Depotgewichte.
// Datenstand ist der jeweilige Beobachtungstag, nicht die Uhrzeit des Abrufs.
import {lastClose} from './kurse.mjs';
import {basis} from './chancen.mjs';

const sectors={
 Technology:'Technologie',Healthcare:'Gesundheit','Financial Services':'Finanzen',
 'Consumer Cyclical':'Zyklischer Konsum','Communication Services':'Kommunikation',
 Industrials:'Industrie','Consumer Defensive':'Basiskonsum',Energy:'Energie',
 'Basic Materials':'Grundstoffe','Real Estate':'Immobilien',Utilities:'Versorger'
};
const names=Object.values(sectors);
const stocks='https://stocksscores.com/posts/46/';
const ici='https://www.ici.org/research/stats/combined_flows';
const ofr='https://www.financialresearch.gov/financial-stress-index/';
const fed='https://markets.newyorkfed.org/api/rates/secured/sofr/last/10.json';
const treasury='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve';
const day=86400000;
const ny=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'});
const fmt=(n,d=2)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const sign=(n,d=2)=>(n>0?'+':'')+fmt(n,d);
const stamp=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const recent=(date,now,days)=>stamp(date)&&Date.parse(date)<=now&&now-Date.parse(date)<(days+1)*day;
const short=date=>date.slice(8)+'.'+date.slice(5,7)+'.';
const prior=date=>lastClose(Date.parse(date)-1);
const valid=x=>Number.isFinite(x)&&Math.abs(x)<1000;
const median=a=>{
 const s=a.toSorted((x,y)=>x-y);
 return Number(((s[(s.length-1)>>1]+s[s.length>>1])/2).toFixed(3))
};
async function read(url,request){
 const res=await request(url,{signal:AbortSignal.timeout(10000),redirect:'error',credentials:'omit'});
 if(!res.ok||Number(res.headers.get('content-length'))>1100000)throw Error('Quelle');
 let size=0,body='';
 const decoder=new TextDecoder('utf-8',{fatal:true});
 for await(const part of res.body){
  if((size+=part.byteLength)>1100000)throw Error('Umfang');
  body+=decoder.decode(part,{stream:true})
 }
 return body+decoder.decode()
}
// Nächtlicher Sammelabruf. createdAt gehört zum Berechnungslauf, nicht zu
// Einzeltrades. Gemischte oder unvollständige Chargen nicht hochrechnen.
export function sectorSession(rows,now){
 const date=lastClose(now),seen=new Set(),moves=[],groups=new Map();
 if(!Array.isArray(rows)||!/^202[678]-/.test(date))return null;
 for(const x of rows){
  const time=Date.parse(x?.createdAt),n=x?.quote?.regularMarketChangePercent,id=x?.symbol;
  if(!Number.isFinite(time)||time>now||ny.format(time)!==date||lastClose(time)!==date||
   typeof id!=='string'||!/^[A-Z][A-Z0-9.-]{0,11}$/.test(id)||seen.has(id)||!valid(n)||n< -100||x.latest===false)continue;
  seen.add(id);moves.push(n);
  const sector=x?.assetProfile?.sector;
  if(!Object.hasOwn(sectors,sector))continue;
  const name=sectors[sector];
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(n)
 }
 const medians=Object.fromEntries([...groups].filter(([,values])=>values.length>=20).map(([name,values])=>[name,median(values)]));
 if(moves.length<1000||moves.length<.90*rows.length||Object.keys(medians).length<9)return null;
 return {date,n:moves.length,up:moves.filter(n=>n>0).length,down:moves.filter(n=>n<0).length,medians}
}
function cachedSession(s){
 if(!stamp(s?.date)||![s.n,s.up,s.down].every(n=>Number.isSafeInteger(n)&&n>=0)||s.n<1000||s.n>50000||s.up+s.down>s.n||
  !s.medians||Object.keys(s.medians).length<9||!Object.entries(s.medians).every(([k,n])=>names.includes(k)&&valid(n)&&n>=-100))return null;
 const {date,n,up,down,medians}=s;
 return {date,n,up,down,medians,...(names.includes(s.previousLeader)?{previousLeader:s.previousLeader}:{})}
}
function leader(s){
 const top=Object.entries(s.medians).sort((a,b)=>b[1]-a[1]);
 return top.length===names.length&&top[0][1]>top[1][1]?top[0][0]:null
}
function describe(s){
 const source='StocksScores',url=stocks,date=s.date;
 const order=Object.entries(s.medians).sort((a,b)=>b[1]-a[1]);
 const label=([name,p])=>name+' '+sign(p)+' %';
 const lead=leader(s),was=s.previousLeader;
 const change=lead&&was&&was!==lead?' Am Vortag lag '+was+' vorn.':'';
 return [
  {title:'Marktbreite in den USA',summary:fmt(s.up/s.n*100,0)+' % von '+fmt(s.n,0)+' US-gelisteten Aktien stiegen, '+fmt(s.down/s.n*100,0)+' % fielen.',
   counter:'Alle erfassten Titel zählen gleich viel. Große Indexwerte können ein anderes Bild zeigen.',source,url,date},
  {title:change?'Branchenwechsel an der Spitze':'Branchen im Tagesvergleich',
   summary:label(order[0])+', '+label(order.at(-1))+'.'+change,
   counter:'Median der Tagesänderung in '+order.length+' Branchen. Ein Tag allein belegt keine anhaltende Rotation.',source,url,date}
 ]
}
// Die ICI-Schätzung kombiniert Nettozuflüsse von Fonds und ETF-Nettoemissionen.
// Keine Schätzung aus Kursbewegungen oder Börsenumsätzen.
export function fundFlows(html,now){
 const table=html.match(/Estimated Fund Flows[^]*?Millions of dollars\s*(?:<[^>]+>\s*)*?<table\b[^>]*>([^]*?)<\/table>/i)?.[1];
 if(!table)return null;
 const rows=[...table.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)].map(r=>
  [...r[1].matchAll(/<t[dh]\b[^>]*>([^]*?)<\/t[dh]>/gi)].map(c=>c[1].replace(/<[^>]*>|&nbsp;/g,'').trim()));
 const header=rows[0]?.[1]?.match(/^(\d\d?)\/(\d\d?)\/(\d{4})$/);
 if(!header)return null;
 const date=header[3]+'-'+header[1].padStart(2,'0')+'-'+header[2].padStart(2,'0');
 if(!recent(date,now,16))return null;
 const values=['Equity','Hybrid','Bond','Commodity','Total'].map(name=>{
  const r=rows.filter(c=>c[0]===name);
  const raw=r.length===1?r[0][1]:'';
  return /^-?\d{1,3}(?:,\d{3})*$/.test(raw)?Number(raw.replaceAll(',','')):NaN
 });
 const [equity,hybrid,bond,commodity,total]=values;
 if(!values.every(n=>Number.isFinite(n)&&Math.abs(n)<1000000)||Math.abs(equity+hybrid+bond+commodity-total)>3)return null;
 return {title:'Kapitalflüsse der Woche',summary:'Aktienfonds '+sign(equity/1000)+' Mrd. USD, Anleihefonds '+sign(bond/1000)+' Mrd. USD.',
  counter:'Schätzung für US-Fonds inklusive ETF-Nettoemissionen. Die Werte beziehen sich auf die Woche bis zum Stichtag und erscheinen nachträglich.',
  source:'Investment Company Institute',url:ici,date}
}
// Werte der OFR-Untergruppen sind additive Indexbeiträge. Weder VIX noch Spreads.
export function stressIndex(csv,now){
 const lines=csv.trim().split(/\r?\n/);
 if(!lines.shift()?.startsWith('Date,OFR FSI,Credit,Equity valuation,Safe assets,Funding,Volatility,'))return null;
 const [date,...cells]=lines.at(-1)?.split(',')||[];
 if(!recent(date,now,7)||date>lastClose(now)||cells.length!==9||!cells.every(c=>/^-?\d+(?:\.\d+)?$/.test(c)&&valid(+c)))return null;
 const [total,credit,equity,safe,funding,volatility]=cells.map(Number);
 if(Math.abs(total-credit-equity-safe-funding-volatility)>.01)return null;
 return {hit:total>0,item:{title:'Globaler Finanzstress',date,source:'US Office of Financial Research',url:ofr,
  summary:'Stressindex '+sign(total)+' ('+(total>0?'über dem historischen Mittel':total<0?'unter dem historischen Mittel':'im historischen Mittel')+'). Kreditrisiken tragen '+sign(credit)+', Volatilität '+sign(volatility)+' Punkte bei.',
  counter:'Der Index läuft zwei Geschäftstage nach. Einzelne Märkte können stärker belastet sein.'}}
}
export function funding(data,now){
 const latest=data?.refRates?.[0];
 const date=latest?.effectiveDate;
 if(!recent(date,now,5)||date>lastClose(now)||latest.type!=='SOFR')return null;
 const {percentRate:r,percentPercentile25:l,percentPercentile75:h}=latest;
 if(![l,r,h].every(valid)||l>r||h<r)return null;
 const gap=Math.round((h-l)*100);
 return {hit:gap>=20,item:{title:'Liquidität am US-Geldmarkt',date,source:'Federal Reserve Bank of New York',url:'https://www.newyorkfed.org/markets/reference-rates/sofr',
  summary:'Besicherter Tageszins (SOFR) '+fmt(r)+' %. Die mittlere Hälfte des Handelsvolumens lag innerhalb von '+gap+' Basispunkten.',
  counter:'Die Zinsspanne ist ein Hinweis auf Finanzierungsbedingungen. Zum Monatsende kann sie vorübergehend steigen.'}}
}
function yieldCheck(row,close){
 if(row?.status!=='ok'||row.source!=='US Treasury'||row.date!==close||row.previousDate!==prior(close)||!valid(row.change)||!valid(row.value))return null;
 return {hit:row.change>=10,item:{title:'Zehnjährige US-Staatsanleihen',date:close,source:row.source,url:treasury,
  summary:'Rendite '+fmt(row.value)+' %, Tagesänderung '+sign(row.change,0)+' Basispunkte.',
  counter:'Steigende Renditen können die Finanzierung verteuern. Auch stärkere Wachstumserwartungen können die Zinsen bewegen.'}}
}
export async function marktbild(issue,request=fetch,previous={}){
 const now=Date.parse(issue.stamp),close=lastClose(now),old=cachedSession(previous?.intelligence?.session);
 const [breadth,flows,stress,liquidity]=await Promise.allSettled([
  old?.date===close?old:basis(request).then(rows=>sectorSession(rows,now)),
  read(ici,request).then(s=>fundFlows(s,now)),
  read(ofr+'data/fsi.csv',request).then(s=>stressIndex(s,now)),
  read(fed,request).then(s=>funding(JSON.parse(s),now))
 ]);
 const session=breadth.value;
 const intelligence={headline:'US-Marktbreite offen',summary:'Keine aktuelle, ausreichend breite Stichprobe.',items:[],gaps:[]};
 const risk={level:'offen',headline:'Risikolage offen',summary:'',items:[],gaps:[]};
 const checks=[];
 if(session){
  if(old?.date===prior(close)&&leader(old))session.previousLeader=leader(old);
  intelligence.session=session;
  intelligence.items.push(...describe(session));
  intelligence.headline=session.up/session.n>=.65?'Breiter Anstieg in den USA':session.down/session.n>=.65?'Breite Verluste in den USA':'Geteilter US-Markt';
  intelligence.summary='Am '+short(session.date)+' stiegen '+fmt(session.up/session.n*100,0)+' % der '+fmt(session.n,0)+' erfassten US-Notierungen. '+intelligence.items[1].summary;
  checks.push(session.down/session.n>=.65?'Marktbreite':null)
 }else{
  intelligence.gaps.push('US-Marktbreite und Branchenvergleich fehlen für den letzten Schluss.');
  risk.gaps.push('Aktuelle Marktbreite fehlt.');
  if(old?.date===prior(close))intelligence.session=old
 }
 if(flows.value)intelligence.items.push(flows.value);
 else intelligence.gaps.push('Keine belastbare ICI-Wochenschätzung verfügbar.');
 const bonds=yieldCheck(issue.markets?.market?.rows?.find(x=>x.id==='yield'),close);
 for(const [x,gap] of [[stress.value,'Globaler Finanzstress'],[bonds,'US-Rendite'],[liquidity.value,'US-Geldmarkt']]){
  if(x){checks.push(x.hit?gap:null);risk.items.push(x.item)}
  else risk.gaps.push(gap+' aktuell offen.')
 }
 const hits=checks.filter(Boolean).length;
 risk.level=hits>=2?'erhöht':checks.length<3?'offen':hits?'gemischt':checks.length===4?'ruhig':'offen';
 risk.headline={erhöht:'Mehrere Stresssignale',gemischt:'Einzelnes Stresssignal',ruhig:'Keine Schwelle erreicht',offen:'Risikolage unvollständig'}[risk.level];
 const flagged=checks.filter(Boolean);
 const detail=hits?new Intl.ListFormat('de-DE').format(flagged)+(hits===1?' fällt auf.':' fallen auf.'):
  stress.value?'Stand '+short(stress.value.item.date)+' · '+stress.value.item.summary:'';
 risk.summary=checks.length?(hits+' von '+checks.length+' Warnschwellen erreicht. '+detail).trim():'Kein belastbarer Überblick.';
 risk.method='Eigene Warnschwellen je Stichtag. Mindestens 65 % Verlierer, OFR über null, zehnjährige US-Rendite ab +10 Basispunkten oder mittlere SOFR-Spanne ab 20 Basispunkten. Zwei Treffer bedeuten erhöhte Aufmerksamkeit. Keine Prognose für den nächsten Handelstag.';
 return {intelligence,risk}
}
