// Public, non-commercial digest. No user endpoints, credentials or profile input.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {getFeeds} from './feeds.mjs';
import {equities} from './aktien.mjs';
import {pressReview} from './boersenmeldungen.mjs';
import {updateMarkets} from './kurse.mjs';
import {montage,asMarkdown} from './kurzbrief.mjs';
import {pruefen} from './faktencheck.mjs';
const file=new URL('../edition.json',import.meta.url);
const now=Date.now(),stamp=new Date(now).toISOString();
let old={};
try{old=JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const review=new Map();
const [{sources,synth},markets,stocks,press]=await Promise.all([
  getFeeds(now,{previousSynth:old.synth,review}),updateMarkets(old.markets,now),equities(now,old.markets?.stocks),pressReview(now,old.sources?.press)
]);
markets.stocks=stocks;
markets.credits.push({name:'StocksScores · Aktienanalyse und Presseverweise',url:'https://stocksscores.com/posts/46/'});
sources.press=press;
const live=[];
for(const [id,part] of Object.entries(sources)){
 if(part.manual)continue;
 if(!part.error&&part.rows?.length){live.push(id);continue}
 if(id==='press')continue;
 const prev=old.sources?.[id];
 if(prev?.rows?.length)sources[id]={...prev,error:part.error||'Quelle ohne Daten',attemptedAt:stamp}
}
if(!live.some(key=>key!=='fxref')&&(!synth.entries?.length||synth.error||synth.cached)){
 throw Error('Keine neuen Quellen erreichbar. Die bisherige Ausgabe bleibt erhalten.')
}
const distinct=new Map();
for(const [k,s] of Object.entries(sources)){
 if(s.error||s.manual||k==='fxref')continue;
 for(const row of s.rows)if(row.docId&&row.url?.startsWith('https://')&&now-Date.parse(row.publishedAt)<=7*86400000)distinct.set(row.docId,row)
}
const ordered=[...distinct.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
const briefs={};
for(const [mode,order] of Object.entries({
 morning:['press','pod','china','ecb','fed','firmen','usa','google','msft','nvda','krypto','metalle','ruestung'],
 eu:['ecb','china','metalle','firmen','usa','ruestung','fed','krypto'],
 us:['press','fed','usa','nvda','msft','google','firmen','krypto','china']
})){
 const lead=order.map(k=>ordered.find(x=>x.provider===k&&now-Date.parse(x.publishedAt)<2*86400000)).filter(Boolean);
 const current=synth.error?[]:synth.entries.filter(x=>now-Date.parse(x.publishedAt)<2*86400000).slice(0,1);
 briefs[mode]=[...new Set([...(mode==='morning'?current:[]),...lead,...ordered].map(x=>x.key))].slice(0,12)
}
const issue={schema:1,stamp,live,briefs,sources,synth,markets};
// The transcript is temporary. Only reviewed, explicitly selected fields may leave the runner.
let transcript=null;
const probeFailed=[process.env.PODCAST_PROBE,process.env.PODCAST_AUDIO].includes('failure');
if(process.env.PODCAST_FILE){
 try{transcript=JSON.parse(await readFile(process.env.PODCAST_FILE,'utf8'))}catch(e){if(e.code!=='ENOENT')issue.podcastError=true}
}
if(probeFailed)issue.podcastError=true;
function pick(obj,keys){
 return Object.fromEntries(keys.split(' ').map(k=>[k,obj?.[k]]).filter(([,v])=>v===null||typeof v==='string'&&v.length<=1200||Number.isFinite(v)))
}
function checks(rows){
 return (Array.isArray(rows)?rows:[]).filter(c=>c?.summary&&['offen','belegt','abweichend'].includes(c.status)
  &&(c.status==='offen'||/^https:\/\//.test(c.url))).slice(0,12)
  .map(c=>pick(c,'topic summary status start source url articleUrl publishedAt')).filter(c=>c.summary)
}
let p=old.podcast;
try{
 const expanded={entries:synth.entries.slice(0,3).map(n=>({...n,topics:[...n.topics,...(review.get(n.url)||[]).flatMap(r=>r.split(/(?<=[.!?])(?<!\bMio\.)(?<!\bMrd\.)\s+(?=[A-ZÄÖÜ])/))]}))};
 const result=await pruefen({transcript,edition:{...issue,synth:expanded,podcast:p}});
 p=result.podcast||p;
 issue.newsletterChecks=checks((synth.cached||synth.error)&&old.newsletterChecks?.length?old.newsletterChecks:result.newsletterChecks);
}catch{
 issue.podcastError=true;
 console.log('Quellenvergleich vorübergehend nicht verfügbar.')
}
if(p?.status==='ok'&&p.episode?.id){
 issue.podcast={status:'ok',episode:pick(p.episode,'id date title url'),...pick(p,'method duration'),checks:checks(p.checks)};
}
const episodeSource=sources.pod?.rows?.find(row=>row.episode===issue.podcast?.episode?.id);
if(episodeSource&&issue.podcast)issue.podcast.episode.url=episodeSource.url;
if(sources.pod?.rows?.[0]?.episode!==issue.podcast?.episode.id)issue.podcastError=true;
if(issue.podcastError)console.warn('::warning title=Podcast ausstehend::Die jüngste Folge konnte nicht vollständig verarbeitet werden. Erneute Prüfung beim nächsten Lauf.');
// Editorial data is separate from the automatic feeds and never required to build them.
try{
 const desk=JSON.parse(await readFile(new URL('../redaktion.json',import.meta.url),'utf8'));
 if(Array.isArray(desk.rows)&&desk.rows.length<=12&&Date.parse(desk.asOf)<=now&&now-Date.parse(desk.asOf)<7*86400000&&desk.rows.every(r=>r.provider==='desk'&&r.publishedAt===desk.asOf&&r.url?.startsWith('https://')))issue.desk=desk
}catch{console.warn('Redaktion nicht verfügbar. Automatische Ausgabe bleibt aktiv.')}
issue.shortBrief=montage(issue);
const md=asMarkdown(issue);
const body=JSON.stringify(issue);
if(body.length>1400000||md.length>44000||/"segments":|"transcript":|traffic\.megaphone\.fm/i.test(body)||/\/Users\/|meridian_web_v1_|127\.0\.0\.1|localhost:|\/private\/tmp\//i.test(body))throw Error('Ausgabe prüfen');
await writeFile(new URL('../edition.tmp',import.meta.url),body);
await writeFile(new URL('../briefing.md',import.meta.url),md);
console.log('Podcast:',issue.podcastError?'ausstehend':issue.podcast?.method,'· Podcast-Prüfpunkte:',issue.podcast?.checks.length||0,'· Newsletter-Prüfpunkte:',issue.newsletterChecks?.length||0);
await rename(new URL('../edition.tmp',import.meta.url),file);
console.log(stamp,'· Quellengruppen:',live.length,'· Meldungen:',distinct.size,'· Synthszr:',synth.entries.length,'· Aktienanalysen:',Object.keys(stocks).length,'· Tageskurse:',Object.keys(markets.atlas).length);

