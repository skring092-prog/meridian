// Fixed public endpoints only. No symbols or device information enter the requests.
// All times in the output are ISO UTC. News and scheduled releases stay separate.
const DAY=86400000;
const feeds=[
 ['cn','Chinesisches Regierungsportal','China','https://english.www.gov.cn/archive/statistics/'],
 ['boj','Bank of Japan','Japan','https://www.boj.or.jp/en/rss/whatsnew.xml'],
 ['eia','US Energy Information Administration','USA','https://www.eia.gov/rss/todayinenergy.xml'],
 ['wto','WTO','Global','https://www.wto.org/library/rss/latest_news_e.xml'],
 ['destatis','Destatis','Deutschland','https://www.destatis.de/SiteGlobals/Functions/RSSFeed/DE/RSSNewsfeed/Aktuell.xml'],
 ['buba','Bundesbank','Europa','https://www.bundesbank.de/service/rss/de/633286/feed.rss'],
 ['ep','EU-Parlament','Europa','https://www.europarl.europa.eu/rss/doc/press-releases/de.xml'],
 ['boc','Bank of Canada','Kanada','https://www.bankofcanada.ca/content_type/press-releases/feed/'],
 ['rba','Reserve Bank of Australia','Australien','https://www.rba.gov.au/rss/rss-cb-media-releases.xml'],
 ['uk','Britisches Handelsministerium','Großbritannien','https://www.gov.uk/government/organisations/department-for-business-and-trade.atom'],
 ['ofsi','UK Treasury · OFSI','Großbritannien','https://www.gov.uk/government/organisations/office-of-financial-sanctions-implementation.atom'],
 ['hk','Hong Kong Monetary Authority','Hongkong','https://api.hkma.gov.hk/public/press-releases?lang=en'],
 ['ons','ONS','Großbritannien','https://www.ons.gov.uk/releasecalendar?rss&highlight=true&limit=10&page=1&release-type=type-upcoming&sort=date-newest'],
 ['bls','US Bureau of Labor Statistics','USA','https://www.bls.gov/schedule/news_release/bls.ics','https://www.bls.gov/schedule/'],
 ['bea','US Bureau of Economic Analysis','USA','https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics','https://www.bea.gov/news/schedule']
];
const clean=s=>String(s||'').slice(0,2000).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(?:amp|nbsp|quot|apos|#39);/g,x=>({'&amp;':'&','&nbsp;':' ','&quot;':'"','&apos;':"'",'&#39;':"'"}[x])).replace(/<[^<>]*>/g,' ').replace(/[<>\x00-\x1f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const tag=(s,k)=>clean(new RegExp('<'+k+'(?: [^>]*)?>([\\s\\S]*?)</'+k+'>','i').exec(s)?.[1]);
function safeLink(raw,host){
 if(!raw||raw.length>1100||/[\s<>"\\]/.test(raw))return;
 try{
  const u=new URL(raw);
  if(u.host!==host||u.username||u.password||!['https:','http:'].includes(u.protocol))return;
  u.protocol='https:';
  return u.href
 }catch{}
}
async function read(endpoint,request,encoding){
 const response=await request(endpoint,{credentials:'omit',signal:AbortSignal.timeout(8500),redirect:'error'});
 if(!response.ok||!response.body)throw Error('offline');
 const reader=response.body.getReader(),decoder=new TextDecoder(encoding,{fatal:true});
 let length=0,text='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return text+decoder.decode();
   if((length+=value.byteLength)>512000)throw Error('size');
   text+=decoder.decode(value,{stream:true})
  }
 }finally{reader.cancel().catch(()=>{})}
}
function records(id,body){
 if(id==='cn'){
  // The portal also republishes agency reports. Treat these as leads only.
  const rows=[];
  for(const [,path,y,m,d,label] of body.matchAll(/href="(\/\/english\.www\.gov\.cn\/archive\/statistics\/(\d{4})(\d\d)\/(\d\d)\/content_WS[a-f0-9]+\.html)">([^<]+)<\/a>/gi)){
   rows.push([clean(label),'https:'+path,y+'-'+m+'-'+d+'T23:59:59+08:00',''])
  }
  if(!rows.length)throw Error('schema');
  return rows
 }
 if(id==='hk'){
  const response=JSON.parse(body);
  if(!response.header?.success||!Array.isArray(response.result?.records))throw Error('schema');
  // HKMA gives only a local date. Use the end of the local day conservatively.
  return response.result.records.filter(x=>/^\d{4}-\d\d-\d\d$/.test(x.date))
   .map(x=>[clean(x.title),clean(x.link),x.date+'T23:59:59+08:00',''])
 }
 if(/<!DOCTYPE|<!ENTITY/i.test(body)||!/<(?:rss|rdf:RDF|feed)\b/i.test(body))throw Error('format');
 const atom=id==='uk'||id==='ofsi';
 const rows=Array.from(body.matchAll(atom?/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi:/<item\b[^>]*>([\s\S]*?)<\/item>/gi),([,s])=>[
  tag(s,'title'),atom?clean(/<link rel="alternate"[^>]*href="([^"]+)"/.exec(s)?.[1]):tag(s,'link'),
  atom?tag(s,'updated'):tag(s,'pubDate')||tag(s,'dc:date'),tag(s,'description')
 ]);
 if(!rows.length)throw Error('empty');
 return rows
}
const topics=[
 [/Zins|Geldpolitik|monetary policy|policy rate|interest rate|base rate|cash rate|money market operations|monetary control/i,'Geldpolitik','Wie haben sich die kurzfristigen Anleiherenditen relativ zum Leitzins entwickelt?'],
 [/Inflation|Verbraucherpreis|Erzeugerpreis|CPI|consumer prices|Lebenshaltungskosten/i,'Inflation','Entwickeln sich Kernrate und Gesamtinflation in dieselbe Richtung?'],
 [/Handelsbilanz|Außenhandel|Zahlungsbilanz|trade|tariff|duties|import|export|subsidies|Sanktion|sanctions|Zoll|Zölle|digital barriers|supply chains/i,'Welthandel','Welche Güter sind betroffen und wann greifen die Regelungen?'],
 [/credit|mortgage|banks? lending|financial stability|Finanzstabilität|Banken|Kredit|loan|deposits|renminbi|RMB|swap connect|bond connect|bond market/i,'Finanzen','Was zeigen Kreditvolumen, Ausfallrisiken und Refinanzierungskosten?'],
 [/oil|\bgas\b|electricity|diesel|nuclear|petroleum|energy|coal|Strom|Energie|Ölpreis|Erdgas|Rohstoff/i,'Energie','Was zeigen Lagerstände und Terminpreise über die Versorgungslage?'],
 [/defen[cs]e|military|Ukraine|Verteidigung|Rüstung|security of supply/i,'Geopolitik','Welche Mittel sind bereits freigegeben und welche nur geplant?'],
 [/Konjunktur|Prognose|BIP|Wirtschafts|Bruttoinlandsprodukt|Auftrags|Industrie|Einzelhandel|Produktion|Arbeitslos|Beschäftig|Erwerbstät|Lohn|Baugen|Baupreis|Umsatz|Tankan|GDP|economic outlook|employment|retail sales|industrial (production|output|growth)|fiscal revenue/i,'Konjunktur','Bestätigen Auftragseingänge und reale Umsätze die Entwicklung?']
];
function describe(id,title,description){
 if(/research paper|\bappointments\b|\bmeeting schedule\b|\bfraudulent\b|\bphishing\b|^Guidance:|\bscam\b|^Official Statistics: Trade and investment factsheets|^(?:EP TODAY|The Bundesbank.s Forecast)/i.test(title))return;
 const gas=/^EU natural gas storage levels are the lowest since (\d{4})$/i.exec(title);
 if(id==='eia'&&gas&&description.includes('this time of year')){
  const pct=/about (\d{1,2})% full as of October 31 compared with (\d{1,2})% at the same time in (\d{4})/.exec(description);
  return {title:'EU-Gasspeicher im saisonalen Tief',region:'Europa',sector:'Energie',
   summary:'Für diese Jahreszeit meldet die EIA den niedrigsten Speicherstand seit '+gas[1]+'.'+(pct?' Ende Oktober waren die Speicher zu etwa '+pct[1]+' % gefüllt, nach '+pct[2]+' % Ende Oktober '+pct[3]+'.':''),
   counter:'Niedrige Vorräte allein belegen keinen Engpass. Wetter und LNG-Importe beeinflussen die Reichweite.',next:'Wie schnell fallen die Vorräte im Vergleich zum saisonalen Durchschnitt?'}
 }
 if(id==='boj'&&/^Indicators for Core CPI$/i.test(title))return {
  title:'Japan aktualisiert die Indikatoren zur Kerninflation',sector:'Inflation',
  summary:'Die Bank of Japan veröffentlicht Maße für den zugrunde liegenden Preisdruck. Der Hinweis enthält keinen Zinsentscheid.',
  next:'Ziehen auch der gewichtete Median und der um Ausreißer bereinigte Mittelwert an?'
 };
 if(id==='wto'&&/updated .*dataset on trade in services/i.test(title)&&/OECD/i.test(title))return {
  title:'WTO und OECD aktualisieren Daten zum Dienstleistungshandel',sector:'Welthandel',
  summary:'Die neue Datenbasis erlaubt einen Vergleich der Dienstleistungsströme zwischen Handelspartnern.',
  next:'Welche Exportmärkte gewinnen bei den Dienstleistungen an Gewicht?'
 };
 const topic=topics.find(([rx])=>rx.test(title));
 if(!topic||title.length>210)return;
 const [,sector,question]=topic;
 const region=/\b(?:china|chinese|PBOC)\b/i.test(title)?'China':/^EU\b/.test(title)?'Europa':undefined;
 const summary={
  cn:'Hinweis aus dem chinesischen Regierungsportal. Vorjahresvergleich, Bezugszeitraum und Originalstatistik abgleichen.',
  destatis:'Vergleichszeitraum und Preisbereinigung sind für die Einordnung entscheidend.',
  ep:'Die Mitteilung stammt aus dem Parlament. Vor einer Umsetzung sind Beschlussstand und Geltungsbeginn zu prüfen.',
  ofsi:'Die britische Sanktionsbehörde hat den Eintrag aktualisiert. Der Zeitpunkt bezieht sich auf das Update.',
  uk:'Das Handelsministerium hat das Dokument aktualisiert. Der Eintrag belegt kein Inkrafttreten zum Meldedatum.',
  hk:'Die Hongkonger Währungsbehörde nennt nur den Veröffentlichungstag. Die Angabe gilt für Hongkong.',
  wto:'Die Welthandelsorganisation berichtet zum Stand des Handelsverfahrens oder der Handelsdaten.'
 }[id];
 const first=description.match(/^([^.!?]{25,174}[.!?])(?:\s|$)/)?.[1];
 const snippet=['destatis','buba'].includes(id)&&first&&first!==title?first:summary;
 return {title:title.replace(/^(Press release|Pressemitteilung|Decision)\s*[-:]\s*/i,''),sector,...(region?{region}:{}),summary:snippet||question,...(snippet?{next:question}:{})}
}
const events=[
 [/^(?:Gross Domestic Product|GDP)\b/i,'Bruttoinlandsprodukt'],
 [/^Personal Income and Outlays/i,'Persönliche Einkommen, Konsum und PCE-Preise'],
 [/^U.S. International Trade/i,'Außenhandel mit Waren und Dienstleistungen'],
 [/^(?:The )?Employment Situation/i,'Arbeitsmarktbericht'],
 [/^Consumer Price Index/i,'Verbraucherpreise'],
 [/^Producer Price Index/i,'Erzeugerpreise'],
 [/^Job Openings/i,'Offene Stellen und Personalwechsel (JOLTS)'],
 [/^Employment Cost Index/i,'Arbeitskostenindex'],
 [/^Productivity and Costs/i,'Produktivität und Kosten'],
 [/^U.S. Import and Export/i,'Import- und Exportpreise'],
 [/^Public sector finances/i,'Öffentliche Finanzen'],
 [/^Balance of payments/i,'Zahlungsbilanz'],
 [/^Consumer price inflation/i,'Verbraucherpreise'],
 [/^Retail sales/i,'Einzelhandel'],
 [/^Labour market overview/i,'Arbeitsmarktbericht']
];
function scheduled(title,region){
 if(/time series|timeseries/i.test(title))return;
 const label=events.find(([rx])=>rx.test(title))?.[1];
 return label&&region+' · '+label
}
const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',minute:'2-digit',second:'2-digit'});
function calendarEntries(body){
 if(!body.startsWith('BEGIN:VCALENDAR')||!body.includes('END:VCALENDAR'))throw Error('calendar');
 const result=[];
 for(const [,s] of body.replace(/\r/g,'').replace(/\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\n([\s\S]*?)\nEND:VEVENT/g)){
  const title=/^SUMMARY:(.+)$/m.exec(s)?.[1];
  const start=/^DTSTART(?:;VALUE=DATE-TIME)?(;TZID=(?:US-Eastern|America\/New_York))?:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/m.exec(s);
  if(!title||!start||/^STATUS:CANCELLED$/m.test(s))continue;
  const [,east,y,m,d,h,mi,sec,z]=start;
  if(!!z===!!east)continue;
  const local=y+'-'+m+'-'+d+' '+h+':'+mi+':'+sec;
  const naive=Date.parse(local.replace(' ','T')+'Z');
  if(!Number.isFinite(naive))continue;
  // BLS uses local Eastern times, BEA sends UTC. Reject missing or ambiguous local hours.
  const possible=east?[4,5].map(offset=>naive+offset*3600000).filter(n=>eastern.format(n)===local):[naive];
  if(possible.length===1)result.push([title,'',new Date(possible[0]).toISOString()])
 }
 return result
}
export async function weltquellen(now,request=fetch){
 if(!Number.isFinite(now))throw TypeError('Zeitpunkt fehlt');
 const all=await Promise.all(feeds.map(async ([id,source,region,endpoint,calendarLink])=>{
  const items=[],calendar=[];
  try{
   const body=await read(endpoint,request,id==='eia'?'windows-1252':'utf-8');
   const recordsByTime=calendarLink?calendarEntries(body):records(id,body);
   for(const [title,raw,urlDate,description] of recordsByTime){
    if(!title||!/(?:GMT|UTC|EST|EDT|Z|[+-]\d\d:?\d\d)$/.test(urlDate))continue;
    const time=Date.parse(urlDate);
    if(!Number.isFinite(time))continue;
    const date=new Date(time).toISOString();
    const url=calendarLink||safeLink(raw,id==='hk'?'www.hkma.gov.hk':new URL(endpoint).hostname);
    if(!url)continue;
    if(id==='ons'||calendarLink){
     const label=scheduled(title,region);
     if(label&&time>=now&&time-now<7*DAY)calendar.push({title:label,date,source,url});
     continue
    }
    if(time>now||now-time>3*DAY)continue;
    const item=describe(id,title,description);
    if(item)items.push({source,region,url,date,primary:id!=='cn',...item,...(['cn','hk'].includes(id)?{dateOnly:true}:{})})
   }
   return {items:items.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5),calendar}
  }catch{return {items:[],calendar:[],gap:source+' nicht abrufbar.'}}
 }));
 const unique=(values,key)=>Array.from(new Map(values.map(x=>[key(x),x])).values());
 return {
  items:unique(all.flatMap(a=>a.items),x=>x.url).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,25),
  gaps:all.flatMap(a=>a.gap?[a.gap]:[]),
  calendar:unique(all.flatMap(a=>a.calendar),x=>x.title+x.date).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,10)
 }
}
