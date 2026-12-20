// Öffentlicher Tagesstand. Feste Quellen und Symbole, keinerlei Profile oder Browserdaten.
// Coin Metrics Community Data, CC BY-NC 4.0. Nur für nichtkommerzielle Ausgaben.
// Keine Übernahme der lizenzpflichtigen Aktien- oder Indexzeitreihen vom lokalen Mac.
const cryptoNames={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',LINK:'Chainlink'};
const quotes=['USD','CHF','GBP','CNY','HKD','JPY'];
const DAY=86400000;
const day=t=>new Date(t).toISOString().slice(0,10);
const before=(d,n=1)=>day(Date.parse(d)-n*DAY);
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&day(d)===d;
const positive=x=>Number.isFinite(x)&&x>0&&x<1e10;
const asPrice=s=>typeof s==='string'&&/^\d+(\.\d+)?$/.test(s)&&positive(Number(s))?Number(s):null;
const ny=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
const US_CLOSED=new Set((
 '2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 '+
 '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24 '+
 '2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25'
).split(' '));
const EARLY=new Set('2026-11-27 2026-12-24 2027-11-26 2028-07-03 2028-11-24'.split(' '));
const weekend=d=>[0,6].includes(new Date(d).getUTCDay());
function usDay(d){
 while(weekend(d)||US_CLOSED.has(d))d=before(d);
 return d
}
export function lastClose(ms){
 const {year,month,day:dd,hour}=Object.fromEntries(ny.formatToParts(ms).map(x=>[x.type,x.value]));
 const d=year+'-'+month+'-'+dd;
 return usDay(+hour>=(EARLY.has(d)?13:16)?d:before(d))
}
const CM='https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc,eth,sol,link&metrics=PriceUSD&frequency=1d&page_size=1800&start_time=';
const ECB='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
const TREASURY='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/';
const INFO={
 btc:{label:'Bitcoin',source:'Coin Metrics',url:'https://coinmetrics.io/'},
 yield:{label:'US-Rendite 10J',source:'US Treasury',url:TREASURY+'TextView?type=daily_treasury_yield_curve',rule:'Anstieg ab 10 Basispunkten'}
};
const credits=[
 {name:'Coin Metrics · USD-Tagesstände und daraus berechnete Änderungen',url:INFO.btc.url},
 {name:'Kryptodaten · CC BY-NC 4.0',url:'https://creativecommons.org/licenses/by-nc/4.0/'},
 {name:'EZB · Referenzkurse je Euro',url:'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.de.html'},
 {name:'US Treasury · 10 Jahre, Änderung in Basispunkten',url:INFO.yield.url}
];

async function body(url,request){
 const res=await request(url,{signal:AbortSignal.timeout(10000),redirect:'error',credentials:'omit'});
 if(!res.ok||Number(res.headers.get('content-length'))>500000)throw Error('Quelle nicht verfügbar');
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let size=0,text='';
 while(true){
  const {done,value}=await reader.read();
  if(done)return text+decoder.decode();
  if((size+=value.length)>500000){await reader.cancel();throw Error('Größenlimit')}
  text+=decoder.decode(value,{stream:true})
 }
}
function sorted(map){return [...map.entries()].sort(([a],[b])=>a.localeCompare(b))}
function coins(text,end){
 const doc=JSON.parse(text);
 if(!Array.isArray(doc.data)||doc.next_page_url||doc.next_page_token)throw Error('Unvollständige Kursreihe');
 const series={BTC:new Map(),ETH:new Map(),SOL:new Map(),LINK:new Map()};
 for(const row of doc.data){
  const key=String(row?.asset).toUpperCase();
  if(!Object.hasOwn(series,key)||typeof row.time!=='string'||!/^\d{4}-\d\d-\d\dT00:00:00(?:\.0+)?Z$/.test(row.time))continue;
  const d=row.time.slice(0,10),value=asPrice(row.PriceUSD);
  if(!valid(d)||d>end||d<before(end,380)||!value)continue;
  if(series[key].has(d))throw Error('Doppelter Tag');
  series[key].set(d,value)
 }
 return series
}
function fxRows(text,today){
 if(!text.includes('European Central Bank')||!text.includes('eurofxref'))throw Error('Quelle unbekannt');
 const byDay=new Map();
 for(const [,d,xml] of text.matchAll(/<Cube\s+time=['"](\d{4}-\d\d-\d\d)['"]\s*>([\s\S]*?)<\/Cube>/g)){
  if(!valid(d)||d>today||weekend(d))continue;
  const rates={};
  for(const [,q,v] of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]\s*\/>/g)){
   if(!quotes.includes(q))continue;
   if(Object.hasOwn(rates,q))throw Error('Doppelte Währung');
   rates[q]=asPrice(v)
  }
  if(quotes.every(q=>rates[q]))byDay.set(d,rates)
 }
 return sorted(byDay).at(-1)
}
function treasury(text,year,close){
 const [head,...lines]=text.trim().split(/\r?\n/);
 const names=head.split(',').map(s=>s.replaceAll('"','').trim());
 const col=names.indexOf('10 Yr'),result=new Map();
 if(names[0]!=='Date'||col<1)throw Error('Reihe fehlt');
 for(const line of lines){
  const r=line.split(',').map(s=>s.replaceAll('"','').trim());
  const m=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec(r[0]);
  if(!m||m[3]!==year||r.length!==names.length)continue;
  const d=m[3]+'-'+m[1]+'-'+m[2],v=asPrice(r[col]);
  if(valid(d)&&!weekend(d)&&d<=close&&v&&v<100){
   if(result.has(d))throw Error('Doppelter Zinstag');
   result.set(d,v)
  }
 }
 return sorted(result)
}
function riskRow(id,time,rows,expected,failed){
 const base={id,...INFO[id]},latest=rows.at(-1),prev=rows.at(-2);
 if(!latest||!valid(latest[0])||!positive(latest[1]))return {...base,status:'missing',hit:null};
 const [date,value]=latest;
 const previousDate=prev?.[0]??null;
 const gap=!positive(prev?.[1])||previousDate!==(id==='btc'?before(date):usDay(before(date)));
 const status=failed?'offline':date!==expected?'stale':gap?'gap':
  id==='yield'&&!/^202[678]-/.test(date)?'calendar':'ok';
 const change=gap?null:Number((100*(id==='yield'?value-prev[1]:value/prev[1]-1)).toFixed(6));
 return {...base,status,date,previousDate,value,change,fetchedAt:time,hit:id==='yield'&&status==='ok'?change>=10:null}
}
function compile(old,ms,results){
 const now=new Date(ms).toISOString(),today=day(ms),close=lastClose(ms),end=before(today);
 const atlas={};
 for(const [key,name] of Object.entries(cryptoNames)){
  const cached=old.atlas?.[key],a=cached?.source==='Coin Metrics'?cached:null;
  const fresh=results?.coins?.[key];
  const points=new Map();
  for(const [d,p] of a?.rows||[])if(valid(d)&&d<=end&&positive(p))points.set(d,p);
  const latest=sorted(points).at(-1)?.[0];
  const ok=fresh?.size>=2&&(!latest||sorted(fresh).at(-1)[0]>=latest);
  if(ok)for(const [d,p] of fresh)points.set(d,p);
  const rows=sorted(points).slice(-121);
  if(!rows.length)continue;
  const last=rows.at(-1)[0],base=String(+last.slice(0,4)-1)+'-12-31';
  const basePrice=points.get(base)??(a?.yearBase?.[0]===base?a.yearBase[1]:null);
  const failed=results?!ok:!!a?.failed;
  atlas[key]={key,name,symbol:key+'-USD',exchange:'Coin Metrics',cur:'USD',zone:'UTC',source:'Coin Metrics',
   url:INFO.btc.url,rows,yearBase:positive(basePrice)?[base,basePrice]:null,cutoff:end,
   fetchedAt:ok?now:a?.fetchedAt,failed,stale:failed||last!==end}
 }
 const btc=atlas.BTC;
 const prior=old.market?.rows?.find(r=>r.id==='yield'&&r.source==='US Treasury');
 const cached=Array.isArray(prior?.observations)?prior.observations.filter(([d,p])=>valid(d)&&d<=close&&positive(p)):[];
 const income=results?.yield;
 const freshYield=income?.length>=2&&(!cached.length||income.at(-1)[0]>=cached.at(-1)[0]);
 const observations=(freshYield?income:cached).slice(-2);
 const yieldRow=riskRow('yield',freshYield?now:prior?.fetchedAt,observations,close,results?!freshYield:prior?.status==='offline');
 yieldRow.observations=observations;
 const market={checkedAt:results?now:old.market?.checkedAt||now,close,
  rows:[yieldRow,riskRow('btc',btc?.fetchedAt,btc?.rows||[],end,btc?.failed)]};
 const available=old.fx?.source==='EZB'&&valid(old.fx.date)&&old.fx.date<=today&&quotes.every(q=>positive(old.fx.rates?.[q]));
 const freshFx=results?.fx&&(!available||results.fx[0]>=old.fx.date);
 const [date,rates]=freshFx?results.fx:available?[old.fx.date,old.fx.rates]:[null,{}];
 const failed=results?!freshFx:!!old.fx?.failed;
 const fx={source:'EZB',url:credits[2].url,date,rates,fetchedAt:freshFx?now:old.fx?.fetchedAt,
  failed,stale:failed||!date||date<before(today,4),rows:date?quotes.map(quote=>({base:'EUR',quote,date,rate:rates[quote]})):[]};
 return {atlas,market,stocks:{},fx,credits}
}
// Zeitsteuerung und Persistenz liegen beim aufrufenden Job. Teilfehler beeinflussen andere Quellen nicht.
export function ageMarkets(previous={},now=Date.now()){return compile(previous??{},+now,null)}
export async function updateMarkets(previous={},now=Date.now(),options={}){
 const ms=+now,end=before(day(ms)),close=lastClose(ms),year=close.slice(0,4),request=options.fetch??fetch;
 const get=url=>body(url,request);
 const rates=async y=>treasury(await get(TREASURY+'daily-treasury-rates.csv/'+y+'/all?type=daily_treasury_yield_curve&field_tdr_date_value='+y+'&page&_format=csv'),y,close);
 const [cm,fx,yields]=await Promise.allSettled([
  get(CM+(+end.slice(0,4)-1)+'-12-29').then(s=>coins(s,end)),
  get(ECB).then(s=>fxRows(s,day(ms))),
  rates(year).then(async rows=>rows.length===1&&close.slice(5,7)==='01'?[...await rates(String(+year-1)),...rows]:rows)
 ]);
 return compile(previous??{},ms,{coins:cm.value,fx:fx.value,yield:yields.value})
}
