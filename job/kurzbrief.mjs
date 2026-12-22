// Public inputs only. The reader can re-rank stories on their own device.
const hour=3600000;
const line=(value,n=250)=>String(value??'').replace(/[\x00-\x1f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const link=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
export const minute=seconds=>Number.isFinite(seconds)&&seconds>=0?Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0'):'';
export function nearChapter(chapters,start){
 if(!Number.isFinite(start)||start<0)return '';
 const match=(chapters||[]).filter(([time])=>/^\d\d:[0-5]\d:[0-5]\d$/.test(time)&&time.split(':').reduce((n,k)=>60*n+Number(k),0)<=start).at(-1);
 return match?line(match[1],110):''
}
export function montage(issue){
 const now=Date.parse(issue.stamp),age=d=>(now-Date.parse(d))/hour;
 const fresh=(d,h=24)=>age(d)>=0&&age(d)<=h;
 const {sources,synth,podcast,newsletterChecks=[]}=issue;
 const rows=Object.values(sources).flatMap(s=>s.error||s.manual?[]:s.rows||[]).filter(x=>fresh(x.publishedAt)&&link(x.url));
 const press=rows.filter(x=>x.provider==='press'&&x.summary&&!x.stale).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 const seen=new Set(),recent=[];
 for(const a of press){
  if(!a.ids?.[0]||seen.has(a.ids[0]))continue;
  seen.add(a.ids[0]);recent.push({section:a.title.split(' · ')[0],text:a.summary,question:a.hint,source:a.source,url:a.url,date:a.publishedAt,key:a.key,type:'press'});
  if(recent.length===6)break
 }
 const newsletter=!synth.error&&synth.entries.find(x=>fresh(x.publishedAt,36));
 const newest=sources.pod?.rows?.[0];
 const ok=!!(newest&&podcast?.status==='ok'&&podcast.episode?.id===newest.episode);
 const audio=ok&&!sources.pod?.error&&fresh(newest.publishedAt,120)?podcast:null;
 const byEvidence=(a,b)=>Number(a.status==='offen')-Number(b.status==='offen');
 const podFact=audio?.checks?.slice().sort(byEvidence)[0];
 const synthFact=newsletter&&newsletterChecks.filter(c=>c.articleUrl===newsletter.url).sort(byEvidence)[0];
 const items=recent.slice(0,1);
 if(newsletter)items.push({section:'Synthszr',type:'synth',key:newsletter.key,
  text:synthFact?.url?synthFact.summary:newsletter.topics?.[0]||newsletter.title,source:'Synthszr',url:newsletter.url,date:newsletter.publishedAt,status:synthFact?.status||'offen'});
 if(podFact)items.push({section:'Doppelgänger',type:'pod',key:newest.key,text:podFact.url?podFact.summary:podFact.topic+' · '+podFact.summary,status:podFact.status,source:'Doppelgänger',url:newest.url,date:newest.publishedAt,start:podFact.start});
 if(items.length<3)items.push(...recent.slice(1,4-items.length));
 const notices=[];
 if(!newsletter||synth.error)notices.push(synth.error?'Synthszr-Abruf fehlgeschlagen. Letzter Stand verfügbar.':'Keine neue Synthszr-Ausgabe in 36 Stunden.');
 if(!ok||sources.pod?.error||issue.podcastError)notices.push('Podcast-Abruf oder Transkription ausstehend.');
 else if(!audio)notices.push('Keine neue Folge in fünf Tagen.');
 else if(!podFact)notices.push('Folge verarbeitet. Keine zuordenbare Aussage.');
 if(!press.length)notices.push('Keine frischen Pressehinweise zu Aktien.');
 if(issue.research) return {items:issue.research.global.items.slice(0,3).map(x=>({section:x.title,text:x.summary,status:x.evidence,date:x.date,url:x.url,source:x.source,type:'global'})),notices:[],recent};
 return {items,notices,recent}
}
export function asMarkdown(issue){
 const {items,notices,recent}=issue.shortBrief;
 const lines=['# ECLIPTIC · Morgenbriefing', 'Stand '+issue.stamp+' (UTC). Veröffentlichungszeit je Quelle beachten.',
  'Automatische Auswahl. Quelleninhalte sind unbestätigt, soweit ein konkreter Abgleich fehlt.','','## Kurzüberblick'];
 const add=(what,sentence,date,url)=>lines.push('- '+line(what,110)+' · '+line(date,85)+' · '+line(sentence,420)+' '+link(url));
 const berlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
 const r=issue.research;
 if(r){
  lines.push('','### Global Markets');
  for(const x of items)add(x.section,x.text,x.date,x.url);
  if(!items.length)lines.push('Keine ausreichend belegte neue Hauptmeldung.');
  for(const [name,v] of [['Market Intelligence',r.intelligence],['Opportunity Scout',r.scout],['Risk Manager',r.risk],['Gegenprüfung',r.check]]){
   lines.push('','### '+name,line(v.summary,380));
   for(const x of v.items.slice(0,3))add(x.title,(x.status||'')+' '+x.summary+' '+(x.counter||'')+' '+(x.next||''),x.date,x.url);
   if(v.gaps.length)lines.push(line(v.gaps.join(' '),420))
  }
  lines.push('','### Nächste Termine · UTC');
  for(const x of r.calendar.slice(0,5))add(x.title,x.source,x.date,x.url);
  if(!r.calendar.length)lines.push('Keine bestätigten Termine im Kalender.');
  lines.push('','### Auswahl der letzten sieben Tage',r.weekly.days+' erfasste Tage. '+r.weekly.chosen+' Schwerpunkte aus '+r.weekly.available+' Meldungen.');
  for(const key of ['sector','region','publisher'])lines.push('- '+r.weekly.totals[key].slice(0,4).map(x=>line(x.label,50)+' ('+x.chosen+' aus '+x.available+')').join(' · '));
  const m=r.weekly.missed;
  if(m)add('Außerhalb der Auswahl',m.title,m.date,m.url);
  lines.push('','## Quellenanhang')
 }
 const desk=issue.desk;
 if(desk?.rows?.length&&berlin.format(Date.parse(desk.asOf))===berlin.format(Date.parse(issue.stamp))){
  lines.pop();lines.push('## Geprüfte Tagesanalyse · '+desk.asOf);
  for(const entry of desk.rows.slice(0,12))add(entry.title,entry.summary,entry.direction,entry.url);
  lines.push('','## Automatische Quellenprüfung')
 }
 if(!r)for(const item of items)add(item.section+' · '+(item.status||'Pressehinweis'),item.text,item.date,item.url);
 for(const note of notices)lines.push('- '+note);
 const checks=(rows=[],chapters=[])=>{for(const x of rows.slice(0,8)){
  const mark=minute(x.start);
  const chapter=nearChapter(chapters,x.start);
  if(chapter)lines.push('  Kapitel laut Feed (ungefähr) · '+chapter);
  add(x.topic+(mark?' ab '+mark:'')+' · '+x.status,x.summary,x.publishedAt||x.source||'Prüfung',x.url);
  if(x.articleUrl)lines.push('  Newsletter '+link(x.articleUrl))
 }};
 const p=issue.podcast;
 if(p?.status==='ok'){
  lines.push('','## Letzte verarbeitete Folge · Doppelgänger');
  add(p.method,p.episode.title,p.episode.date,p.episode.url);
  const chapters=issue.sources.pod?.rows?.find(r=>r.episode===p.episode.id)?.chapters;
  checks(p.checks,chapters)
 }
 lines.push('','## Synthszr');
 for(const n of issue.synth.entries.slice(0,2))add('Newsletter',n.title+' · '+n.topics.slice(0,3).join(' / '),n.publishedAt,n.url);
 checks(issue.newsletterChecks);
 lines.push('','## Börsenpresse · offene Fragen zu den letzten 24 Stunden');
 for(const a of recent)add(a.section+' · '+a.source,a.text+' '+(a.question||''),a.date,a.url);
 lines.push('','## Weitere Originalquellen · bis 72 Stunden');
 for(const [k,s] of Object.entries(issue.sources)){
  if(s.error||s.manual||['pod','press','fxref'].includes(k))continue;
  const x=s.rows.find(x=>Date.parse(x.publishedAt)<=Date.parse(issue.stamp)&&Date.parse(x.publishedAt)>=Date.parse(issue.stamp)-72*hour);
  if(x)add(x.source,x.title,x.publishedAt,x.url)
 }
 return lines.join('\n')+'\n'
}
