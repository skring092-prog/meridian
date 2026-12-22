// Der gleiche Rohdatenabruf versorgt Marktbreite und Chancen. Keine Profile,
// keine Ablage der umfangreichen Rohdaten oder personenbezogener Insiderdaten.
import {lastClose} from './kurse.mjs';
const DAY=86400000;
const url='https://api.stocksscores.com/api/analysis/';
const cached=new WeakMap();
async function read(request,path,limit,ms){
 const r=await request(url+path,{signal:AbortSignal.timeout(ms),redirect:'error',credentials:'omit',headers:{Accept:'application/json'}});
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit)throw Error('Quelle fehlt');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 for await(const part of r.body){
  if((bytes+=part.byteLength)>limit)throw Error('Größenlimit');
  text+=decoder.decode(part,{stream:true})
 }
 return JSON.parse(text+decoder.decode())
}
export function basis(request=fetch){
 let entry=cached.get(request);
 if(!entry||entry.until<Date.now()){
  const data=read(request,'all',80000000,45000).then(list=>{
   if(!Array.isArray(list)||list.length>16000||!list.length)throw Error('Marktauswahl fehlt');
   return list
  });
  entry={until:Date.now()+300000,data};cached.set(request,entry)
 }
 return entry.data
}
const sectors={
 Healthcare:'Gesundheit','Basic Materials':'Grundstoffe',Industrials:'Industrie',
 'Financial Services':'Finanzen',Technology:'Technologie','Consumer Cyclical':'Zyklischer Konsum',
 'Real Estate':'Immobilien','Consumer Defensive':'Basiskonsum',Energy:'Energie',
 'Communication Services':'Kommunikation',Utilities:'Versorger'
};
function region(country){
 if(country==='United States')return 'USA';
 if(['China','Hong Kong'].includes(country))return 'China';
 if(['Japan','Taiwan','India','South Korea','Singapore','Indonesia','Malaysia'].includes(country))return 'Asien';
 if(['Germany','France','Italy','Ireland','United Kingdom','Belgium','Netherlands','Sweden','Norway','Finland','Spain','Switzerland','Denmark','Luxembourg'].includes(country))return 'Europa';
 return 'Weitere'
}
const fmt=(n,d=1)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d(?:T00:00:00(?:\.000)?Z)?$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s.slice(0,10);
const de=s=>s.slice(0,10).split('-').reverse().join('.');
const positive=n=>Number.isFinite(n)&&n>0;
const validScore=n=>Number.isFinite(n)&&n>=0&&n<=100;
// Vorsortierung je Branche mit vergleichbarer Prüftiefe. Ein hoher Score
// reicht nie als Anlass, der Einzelabruf muss die Kennzahl selbst liefern.
function sample(list,now){
 const end=lastClose(now),grouped=new Map(),seen=new Set();
 const start=Date.parse(end+'T16:00:00Z');
 for(const x of list){
  const symbol=x?.symbol,sector=x?.assetProfile?.sector,name=x?.quote?.longName||x?.quote?.shortName;
  if(!Object.hasOwn(sectors,sector)||typeof symbol!=='string'||!/^[A-Z]{1,5}$/.test(symbol)||seen.has(symbol))continue;
  const at=Date.parse(x.createdAt);
  if(x.latest!==true||!(at>=start&&at<=Math.min(now,start+12*3600000))||lastClose(at)!==end)continue;
  if(typeof name!=='string'||name.length<2||name.length>110||/[<>{}\[\]\\\u0000-\u001f]|https?:/i.test(name))continue;
  const scores=x.scores?.math?.fundamental;
  if(!scores||!positive(x.quote.marketCap)||x.quote.marketCap<250e6)continue;
  if(!grouped.has(sector))grouped.set(sector,[]);
  grouped.get(sector).push({symbol,sector:sectors[sector],name,scores,at:new Date(at).toISOString(),
   delta:x.scoreChange7d,total:x.scores.math.grandTotal});
  seen.add(symbol)
 }
 const choices=[],picked=new Set();
 for(const group of grouped.values()){
  for(const signal of ['earningsEstimates','insiderTransactions','revenueGrowthAnnual']){
   const ranked=group.filter(x=>validScore(x.scores[signal])&&!picked.has(x.symbol));
   ranked.sort((a,b)=>b.scores[signal]-a.scores[signal]||b.scores.total-a.scores.total||a.symbol.localeCompare(b.symbol));
   if(ranked.length){picked.add(ranked[0].symbol);choices.push(ranked[0])}
  }
 }
 return {choices,total:seen.size,count:grouped.size,pool:[...grouped.values()].flat()}
}
function signals(x,data,now){
 if(data?.symbol!==x.symbol||!data?.fundamental)throw Error('Falscher Titel');
 const f=data.fundamental,all=[];
 const add=(category,score,title,summary,counter,next,date=x.at)=>{
  const item={title:x.name+' · '+title,summary,counter,next,source:'StocksScores · '+x.symbol,
    url:url+'fundamental?symbol='+x.symbol,ids:[x.symbol],region:region(f.assetProfile?.country),sector:x.sector,date};
  all.push({category,score,item})
 };
 const trades=f.insiderTransactions?.transactions;
 const buy=Array.isArray(trades)&&trades.filter(t=>day(t?.startDate)&&Date.parse(t.startDate)<=now&&Date.parse(t.startDate)>=now-30*DAY&&
  /^Purchase at price [0-9.,]+ per share\.?$/i.test(t.transactionText)&&Number.isSafeInteger(t.shares)&&t.shares>0&&positive(t.value)&&t.ownership==='D')
  .sort((a,b)=>Date.parse(b.startDate)-Date.parse(a.startDate))[0];
 if(buy)add('insider',80+(1-(now-Date.parse(buy.startDate))/(30*DAY))*15,'Insiderkauf gemeldet',
  'Der Datenanbieter führt für den '+de(buy.startDate)+' einen direkten Kauf über '+fmt(buy.shares,0)+' Aktien.',
  'Ein einzelner Kauf belegt keine Unterbewertung. Die Originalmeldung ist noch zu prüfen.',
  'Transaktionsart, Preis und mögliche Gegenverkäufe mit der Pflichtmeldung abgleichen.',new Date(buy.startDate).toISOString());
 const trend=Array.isArray(f.earningsTrend)&&f.earningsTrend.find(t=>t?.period==='0q');
 if(trend&&day(trend.endDate)&&Date.parse(trend.endDate)>now&&Date.parse(trend.endDate)<=now+110*DAY){
  const eps=trend.epsTrend,old=eps?.['30daysAgo'],cur=eps?.current;
  const up=trend.epsRevisions?.upLast30days,down=trend.epsRevisions?.downLast30days,n=trend.earningsEstimate?.numberOfAnalysts;
  const change=positive(old)&&old>=.1&&positive(cur)?100*(cur/old-1):0;
  if([up,down,n].every(z=>Number.isSafeInteger(z)&&z>=0)&&n>=4&&up>=2&&up>down&&change>=3&&change<=100&&
    eps.epsTrendCurrency===trend.earningsEstimate.earningsCurrency&&/^[A-Z]{3}$/.test(eps.epsTrendCurrency)){
   add('revision',72+Math.min(change,15)+Math.min(up-down,8),'Gewinnschätzung steigt',
    'Für das Quartal bis '+de(trend.endDate)+' liegt der erwartete Gewinn je Aktie '+fmt(change)+' % über der Schätzung vor 30 Tagen. '+up+' Aufwärts- und '+down+' Abwärtsrevisionen.',
    'Schätzungen sind keine Ergebnisse. Die Zusammensetzung der Analystengruppe kann sich ändern.',
    'Im nächsten Bericht Umsatz, operative Marge und Ausblick gegen die Erwartungen prüfen.')
  }
 }
 const annual=f.incomeStatementAnnualy;
 if(Array.isArray(annual)&&annual.length>=3){
  const [a,b,c]=annual;
  if([a,b,c].every(r=>day(r?.period)&&positive(r.revenue))&&Date.parse(a.period)<=now&&Date.parse(a.period)>now-460*DAY&&
   [Date.parse(a.period)-Date.parse(b.period),Date.parse(b.period)-Date.parse(c.period)].every(v=>v>=350*DAY&&v<=380*DAY)){
   const current=100*(a.revenue/b.revenue-1),prior=100*(b.revenue/c.revenue-1);
   if(current>=10&&prior>=10&&current<=150&&prior<=150&&positive(a.netIncome)&&positive(b.netIncome)&&a.netIncome/a.revenue>=b.netIncome/b.revenue)
    add('trend',66+Math.min(18,Math.min(current,prior)/2),'Zwei Jahre Umsatzwachstum',
     'Bis '+de(a.period)+' stieg der Jahresumsatz um '+fmt(current)+' %, im Vorjahr um '+fmt(prior)+' %. Die Nettomarge blieb zuletzt mindestens stabil.',
     'Zukäufe, Wechselkurse und Sondereffekte können das Wachstum erklären.',
     'Organisches Wachstum und freien Cashflow im jüngsten Quartalsbericht prüfen.')
  }
 }
 return all
}
export async function chancen(issue,request=fetch){
 const until=Date.now()+115000;
 const now=Date.parse(issue.stamp);
 if(!Number.isFinite(now))throw TypeError('Stichtag fehlt');
 const none={headline:'Keine belastbare Vorauswahl',summary:'Der Marktscan ist derzeit unvollständig.',items:[],gaps:['Keine aktuelle Datengrundlage für den Chancenvergleich.']};
 let list;
 try{list=await basis(request)}catch{return none}
 const {choices,total,count,pool}=sample(list,now);
 if(!choices.length)return none;
 let failed=0;
 const queue=[...choices],candidates=[],gaps=[];
 async function worker(){
  while(queue.length){
   const x=queue.shift();
   const ms=Math.min(32000,until-Date.now());
   if(ms<=0){failed++;continue}
   try{candidates.push(...signals(x,await read(request,'fundamental?symbol='+x.symbol,2500000,ms),now))}
   catch{failed++}
  }
 }
 await Promise.all(Array.from({length:6},worker));
 const items=[],categories=new Set(),sectorsSeen=new Set();
 for(const [k,msg] of Object.entries({revision:'Keine hinreichend gestützte positive Gewinnrevision.',insider:'Kein direkter Insiderkauf in 30 Tagen identifiziert.',trend:'Kein bestätigter mehrjähriger Umsatztrend mit stabiler Nettomarge.'})){
  if(!candidates.some(c=>c.category===k))gaps.push(msg)
 }
 // Weicher Abzug für Wiederholung, keine feste Ergebnisquote je Sektor.
 const score=c=>c.score-(categories.has(c.category)?11:0)-(sectorsSeen.has(c.item.sector)?7:0);
 while(candidates.length&&items.length<5){
  candidates.sort((a,b)=>score(b)-score(a)||a.item.title.localeCompare(b.item.title));
  const winner=candidates.shift();
  if(items.some(item=>item.ids[0]===winner.item.ids[0]))continue;
  items.push(winner.item);categories.add(winner.category);sectorsSeen.add(winner.item.sector)
 }
 const checkedItems=items.length;
 if(failed)gaps.push(failed+' Einzelabrufe fehlgeschlagen.');
 // Bei unvollständiger Vertiefung liefert der breite Tageslauf separate
 // Prüfansätze. Ein Score ist weder eine Rendite noch eine Gewinnrevision.
 if(failed&&items.length<2){
  const movers=pool.filter(x=>validScore(x.delta)&&x.delta>=3&&validScore(x.total)&&x.total>=60&&
   x.total>x.delta&&validScore(x.scores.total)&&x.scores.total>=60).sort((a,b)=>b.delta-a.delta||a.symbol.localeCompare(b.symbol));
  for(const x of movers){
   if(items.length>=2)break;
   if(items.some(i=>i.ids[0]===x.symbol||i.sector===x.sector))continue;
   items.push({title:x.name+' · Auffällig im Screening',summary:'Der Gesamtwert bei StocksScores stieg in sieben Tagen um '+fmt(x.delta)+' Punkte auf '+fmt(x.total)+' von 100.',
    source:'StocksScores · '+x.symbol,url:url+'scores?symbol='+x.symbol,ids:[x.symbol],region:'Weitere',sector:x.sector,date:x.at,
    counter:'Eine Kursbewegung allein kann den Wert verändern. Der Score liefert keine Gewinnprognose.',
    next:'Anlass der Bewegung und letzte Unternehmenszahlen prüfen.'})
  }
 }
 if(count<11)gaps.push('Nur '+count+' von 11 Branchen im Screening.');
 gaps.push('US-Börsenstichprobe. Datum des Nachtlaufs oder der Transaktion. Der Anbieter datiert Schätzungen nicht einzeln.');
 return {session:lastClose(now),scanned:total,checked:choices.length-failed,checkedItems,
  headline:items.length>checkedItems?'Screening · Einzelprüfung unvollständig':items.length===1?'Ein Prüfkandidat':items.length?items.length+' Prüfkandidaten':'Keine eindeutigen Signale',
  summary:fmt(total,0)+' Aktien aus '+count+' Branchen gesichtet. '+(choices.length-failed)+' von '+choices.length+' ausgewählten Werten vertieft geprüft.',items,gaps}
}
