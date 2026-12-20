// Public, read-only catalogue. One fetch per endpoint, independent of all device profiles.
// Reports are available to the verifier in memory only. They are never added to the feed output.
const HOUR=3600000;
const SYNTH='https://www.synthszr.com/api/agents/feed?lang=de';
const FX='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
const catalog=[
 ['china','National Bureau of Statistics of China','https://www.stats.gov.cn/english/PressRelease/rss.xml'],
 ['pod','Doppelgänger','https://feeds.megaphone.fm/LINDALA4208458418'],
 ['usa','U.S. Bureau of Economic Analysis','https://apps.bea.gov/rss/rss.xml',['www.bea.gov']],
 ['usa','U.S. Securities and Exchange Commission','https://www.sec.gov/news/pressreleases.rss'],
 ['fed','Federal Reserve','https://www.federalreserve.gov/feeds/press_all.xml'],
 ['ecb','EZB','https://www.ecb.europa.eu/rss/press.html'],
 ['google','Google','https://blog.google/rss/',null,'GOOGL'],
 ['msft','Microsoft','https://blogs.microsoft.com/feed/',null,'MSFT'],
 ['nvda','NVIDIA','https://nvidianews.nvidia.com/releases.xml',['nvidianews.nvidia.com','blogs.nvidia.com','www.nvidia.com'],'NVDA'],
 ['auswahl','Cloudflare','https://blog.cloudflare.com/rss/',null,'NET'],
 ['ruestung','Lockheed Martin','https://news.lockheedmartin.com/news-releases?pagetemplate=rss',null,'LMT'],
 ['metalle','The Silver Institute','https://silverinstitute.org/feed/'],
 ['krypto','Ethereum Foundation','https://blog.ethereum.org/en/feed.xml',null,'ETH'],
 ['krypto','Kraken','https://blog.kraken.com/rss.xml'],
 ['firmen','Amazon Web Services','https://aws.amazon.com/blogs/aws/feed/',null,'AMZN'],
 ['firmen','Meta','https://about.fb.com/news/feed/',null,'META']
];
const aliases={
 GOOGL:'Google|Alphabet|DeepMind|Gemini',ANT:'Anthropic|Claude',MSFT:'Microsoft|Azure',NVDA:'Nvidia',
 TSM:'TSMC|Taiwan Semiconductor',ENR:'Siemens Energy',DELL:'Dell',AVGO:'Broadcom',ASML:'ASML',
 SAP:'SAP',NET:'Cloudflare',CRWD:'CrowdStrike',PANW:'Palo Alto Networks',ETN:'Eaton',
 SU:'Schneider Electric',CEG:'Constellation Energy',VRT:'Vertiv',AMD:'AMD|Advanced Micro Devices',
 '9988':'Alibaba','0700':'Tencent',BYD:'BYD',TSLA:'Tesla',RHM:'Rheinmetall',
 SIE:'Siemens(?!\\s+Energy)',ABB:'ABB',ROG:'Roche',LLY:'Eli Lilly',AAPL:'Apple',
 AMZN:'Amazon',META:'Meta Platforms|Facebook|Instagram',INTC:'Intel',MU:'Micron',LMT:'Lockheed Martin'
};
const names=Object.entries(aliases).map(([id,n])=>[id,new RegExp('(?:^|[^\\p{L}\\d])(?:'+n+')(?![\\p{L}\\d])','iu')]);
const matches=s=>names.filter(([,rx])=>rx.test(s)).map(([id])=>id);
function text(s,n=320){
 if(typeof s!=='string')return '';
 return s.slice(0,24000).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
 .replace(/&(#x[\da-f]{1,6}|#\d{1,7}|amp|apos|quot|lt|gt|nbsp);/gi,(_,code)=>{
  if(code[0]!=='#')return {amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"',apos:"'"}[code.toLowerCase()];
  const i=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):+code.slice(1);
  return i>0&&i<=0x10ffff&&!(i>=0xd800&&i<=0xdfff)?String.fromCodePoint(i):' '
 }).replace(/<[^<>]{0,800}>/g,' ').replace(/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)
}
function safe(s,hosts){
 if(typeof s!=='string'||s.length>1500||!s.startsWith('https://')||/[\s\\<>"\0]/.test(s))return null;
 try{
  const url=new URL(s);
  if(!hosts.includes(url.hostname)||url.username||url.password||url.port)return null;
  url.hash='';
  for(const key of [...url.searchParams.keys()])if(/^utm_|^(?:gclid|fbclid)$/i.test(key))url.searchParams.delete(key);
  return url.href
 }catch{return null}
}
function stamp(raw,now,china=false){
 if(!raw||raw.length>80)return null;
 if(china&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw))raw=raw.replace(' ','T')+'+08:00';
 if(!/(?:Z|UTC|GMT|[ECMP][SD]T|[+-]\d\d:?\d\d)$/i.test(raw))return null;
 const n=Date.parse(raw);
 if(!Number.isFinite(n)||n>now||now-n>42*24*HOUR)return null;
 return new Date(n).toISOString()
}
// The podcast and NBS feeds include years of back catalogue. Consume a bounded prefix,
// stop after complete items, and cancel the remaining stream even when Content-Length is absent.
async function download(url,items=0){
 const response=await fetch(url,{signal:AbortSignal.timeout(10500),redirect:'error',credentials:'omit',
  headers:{Accept:url===SYNTH?'application/json':'application/rss+xml, application/xml, text/xml, */*;q=0.1'}});
 if(!response.ok||!response.body)throw Error('offline');
 const reader=response.body.getReader(),decode=new TextDecoder('utf-8',{fatal:true});
 let s='',bytes=0,start=0,left=items;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done){s+=decode.decode();break}
   bytes+=value.byteLength;
   if(bytes>1048576)throw Error('limit');
   s+=decode.decode(value,{stream:true});
   while(left){
    const p=s.indexOf('</item>',start);
    if(p<0){start=Math.max(0,s.length-6);break}
    start=p+7;
    if(--left===0){s=s.slice(0,start);break}
   }
   if(items&&!left)break
  }
 }finally{reader.cancel().catch(()=>{})}
 if(url!=='https://www.doppelgaenger.io/'&&/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('xml');
 return s
}
const tag=(item,key)=>new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+key+'>','i').exec(item)?.[1]?.trim()||'';
const iso=n=>new Date(n).toISOString();
const byDate=(a,b)=>b.publishedAt.localeCompare(a.publishedAt);
async function digest(s){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return [...new Uint8Array(hash).slice(0,12)].map(i=>i.toString(16).padStart(2,'0')).join('')
}
function podcast(item){
 const episode=/<enclosure\s[^>]*?\burl=["']https:\/\/traffic\.megaphone\.fm\/(LINDALA\d{5,18})\.mp3["']/i.exec(item)?.[1];
 if(!episode)return null;
 const d=tag(item,'itunes:duration'),duration=/^\d{1,5}$/.test(d)?Number(d):0;
 const chapters=[],desc=tag(item,'description').slice(0,50000);
 for(const [,time,line] of desc.matchAll(/\((\d\d:[0-5]\d:[0-5]\d)\)\s*([^\r\n(]{1,130})/g)){
  if(chapters.length>=36)break;
  const title=text(line,110),seconds=time.split(':').reduce((n,v)=>n*60+Number(v),0);
  if(title&&(!duration||seconds<duration)&&(!chapters.length||time>chapters.at(-1)[0]))chapters.push([time,title])
 }
 return {episode,duration,chapters,topics:chapters.map(c=>c[1]),url:'https://www.doppelgaenger.io/'}
}
// Only use a URL already linked by the publisher, with the exact episode number.
async function episodeLinks(rows){
 const home='https://www.doppelgaenger.io/';
 const index=await download(home);
 const links=new Map();
 for(const [,path,id] of index.matchAll(/<a\b[^>]{0,800}?\bhref=["'](?:https:\/\/www\.doppelgaenger\.io)?(\/[a-z0-9-]{4,220}-(\d{2,6})\/)["']/gi)){
  links.set(id,new URL(path,home).href)
 }
 for(const row of rows){
  const id=row.title.match(/#(\d{2,6})\s*$/)?.[1];
  if(id&&links.has(id))row.url=links.get(id)
 }
}
async function rss(spec,now){
 const [provider,source,endpoint,allowed,id]=spec,pod=provider==='pod';
 const xml=await download(endpoint,pod?6:14);
 if(!/<rss\b/i.test(xml)||!/<channel\b/i.test(xml))throw Error('format');
 const rows=[];
 for(const raw of xml.split(/<item(?:\s[^>]*)?>/i).slice(1,21)){
  const end=raw.indexOf('</item>');
  if(end<0||end>240000)continue;
  const item=raw.slice(0,end),title=text(tag(item,'title')),publishedAt=stamp(text(tag(item,'pubDate')),now,provider==='china');
  if(!title||!publishedAt)continue;
  const extra=pod?podcast(item):{url:safe(text(tag(item,'link'),1500),allowed||[new URL(endpoint).hostname])};
  if(!extra?.url)continue;
  const docId=pod?'pod:'+extra.episode:'rss:'+await digest(extra.url);
  const version=await digest(JSON.stringify([title,extra.chapters||[]]));
  rows.push({provider,source,title,publishedAt,fetchedAt:iso(now),...extra,access:pod?'Kapitelmetadaten':'Originalquelle',
   ids:id?[id]:[],docId,version,key:docId+'@'+version})
 }
 if(!rows.length)throw Error('empty');
 if(pod&&rows.some(x=>/#\d{2,6}$/.test(x.title)))await episodeLinks(rows).catch(()=>{});
 return rows.sort(byDate)
}
async function fx(now){
 const xml=await download(FX),daily=new Map();
 for(const [,d,raw] of xml.matchAll(/<Cube\s+time=["'](\d{4}-\d\d-\d\d)["']>\s*<Cube\s+currency=["']USD["']\s+rate=["']([\d.]+)["']/g)){
  if(!stamp(d+'T00:00:00Z',now)||!(+raw>0&&+raw<100)||daily.has(d))continue;
  daily.set(d,Number(raw))
 }
 const [date,previous]=[...daily.keys()].sort().reverse();
 if(!previous||now-Date.parse(date)>7*24*HOUR)throw Error('empty');
 const rate=daily.get(date),change=(rate/daily.get(previous)-1)*100;
 return {rows:[{date,previous,rate,change,url:FX}],fetchedAt:iso(now)}
}
async function synthFeed(now,previous,review){
 const age=now-Date.parse(previous?.attemptedAt||previous?.fetchedAt);
 if(age>=0&&age<5*HOUR&&Array.isArray(previous?.entries))return {...previous,cached:true};
 const attemptedAt=iso(now);
 try{
  const {articles}=JSON.parse(await download(SYNTH)),entries=[],seen=new Set();
  if(!Array.isArray(articles))throw Error('format');
  for(const a of articles.slice(0,20)){
   if(a?.lang!=='de')continue;
   const url=safe(a.url,['www.synthszr.com']),title=text(a.title),publishedAt=stamp(a.publishedAt,now);
   const id=typeof a.postId==='string'&&/^[\w-]{1,100}$/.test(a.postId)?a.postId:null;
   if(!title||!url?.startsWith('https://www.synthszr.com/de/posts/')||!publishedAt||seen.has(url)||seen.has(id))continue;
   seen.add(url);if(id)seen.add(id);
   const sections=Array.isArray(a.sections)?a.sections.slice(0,20):[];
   const topics=sections.map(x=>text(x?.headline,160)).filter(Boolean).slice(0,10);
   const reports=sections.map(x=>text(x?.report,6000)).filter(Boolean);
   if(review instanceof Map&&entries.length<3)review.set(url,reports);
   const mentions=matches(reports.join('\n'));
   entries.push({key:id||url,id,title,url,publishedAt,fetchedAt:attemptedAt,topics,main:matches(title),head:matches(topics.join('\n')),mentions})
  }
  if(!entries.length)throw Error('empty');
  return {entries:entries.sort(byDate),fetchedAt:attemptedAt,attemptedAt}
 }catch(e){
  const error=e.name==='TimeoutError'?'timeout':e.message==='empty'?'empty':'offline';
  return {entries:previous?.entries||[],fetchedAt:previous?.fetchedAt||null,attemptedAt,error,cached:!!previous?.entries?.length}
 }
}
// Only public data is accepted here. Cache the full return value server-side between scheduled runs.
export async function getFeeds(now=Date.now(),{previousSynth,review}={}){
 now=Number(now);
 if(!Number.isFinite(now))throw TypeError('Ungültiger Stichtag');
 const fetchedAt=iso(now),sources={},buckets=new Map();
 const list=[...catalog],results=[];
 async function next(){
  while(list.length){
   const spec=list.shift();
   try{results.push([spec,await rss(spec,now)])}catch{results.push([spec,null])}
  }
 }
 const [synth,fxref]=await Promise.all([synthFeed(now,previousSynth,review),fx(now).catch(()=>({rows:[],error:'EZB-Kurs fehlt',attemptedAt:fetchedAt})),next(),next(),next(),next()]);
 for(const [[provider,source],rows] of results.sort(([a],[b])=>catalog.indexOf(a)-catalog.indexOf(b))){
  if(!buckets.has(provider))buckets.set(provider,{rows:[],failed:[]});
  const group=buckets.get(provider);
  if(rows)group.rows.push(...rows);else group.failed.push(source)
 }
 for(const [provider,{rows,failed}] of buckets){
  const seen=new Set(),out=[];
  for(const row of rows.sort(byDate)){
   const title=row.source+'|'+row.title.toLowerCase();
   if(seen.has(row.docId)||seen.has(title))continue;
   seen.add(row.docId);seen.add(title);
   out.push(row);
   if(out.length>=12)break
  }
  sources[provider]=!out.length?{rows:[],attemptedAt:fetchedAt,error:'Keine gültigen Einträge von '+failed.join(', ')}
   :{rows:out,fetchedAt,...(failed.length?{partial:failed}:{})}
 }
 sources.fxref=fxref;
 // Google News RSS only permits personal readers, so the shared edition links directly.
 sources.reuters={rows:[],manual:true,url:'https://www.reuters.com/newsletters/morning-bid-us/'};
 return {sources,synth}
}
