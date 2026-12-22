import test from 'node:test';
import assert from 'node:assert/strict';
import {compose,research} from '../job/research.mjs';
import {montage,asMarkdown} from '../job/kurzbrief.mjs';
const date='2026-12-22T05:10:00.000Z',stamp='2026-12-22T06:10:00.000Z';
const point=(title,region,sector,url)=>({title,region,sector,url,summary:'Einordnung nach aktuellem Stand.',date,primary:true,source:region});
const a=point('Preise steigen stärker als erwartet','Japan','Preise','https://a.org/1');
const b=point('Bundesbank senkt Konjunkturprognose','Deutschland','Konjunktur','https://b.org/2');
const c=point('Mehr Öl am Markt','Global','Energie','https://c.org/3');
const d=point('Handelsabkommen tritt im Frühjahr in Kraft','Kanada','Welthandel','https://d.org/4');
const issue={stamp,sources:{},synth:{entries:[]}};
test('Öffentliche Auswahl ist unabhängig von Profil, Favoriten, Lesestatus und Reihenfolge',()=>{
 const x=compose(issue,{}, {items:[a,b,c,d]});
 const y=compose({...issue,portfolio:['myHiddenId'],watch:['b'],fav:['ANT']},{},{items:[d,c,b,a].map(v=>({...v,direct:['myHiddenId'],fav:['ANT'],read:true}))});
 assert.deepEqual(x,y);assert.doesNotMatch(JSON.stringify(x),/myHiddenId|ANT/);
 assert.equal(x.global.items.length,4);assert.equal(x.weekly.chosen,3);assert.ok(x.weekly.missed);
 const edition={...issue,research:x};edition.shortBrief=montage(edition);
 assert.equal(edition.shortBrief.items.length,3);
 const md=asMarkdown(edition);
 for(const name of ['Global Markets','Market Intelligence','Opportunity Scout','Risk Manager','Gegenprüfung'])assert.ok(md.includes(name))
});
test('Keine Zukunftsmeldungen, kopierten Geschichten, veralteten Hinweise oder falschen Termine',()=>{
 const items=[a,{...a,url:a.url+'?utm_source=b',title:'Anderer Titel'}, {...a,url:'https://copy.org/h'},
  {...b,date:'2026-12-22T06:11:00Z'},{...c,date:'2026-12-21T06:09:59Z'},{...d,url:'javascript:1'}];
 const x=compose(issue,{}, {items,calendar:[a,{...a,date:'2026-12-23T09:00:00Z'}]});
 assert.equal(x.global.items.length,1);assert.equal(x.weekly.available,1);assert.equal(x.calendar.length,1);
 assert.ok(x.global.gaps.length);assert.equal(x.risk.level,'offen')
});
test('Medien sind getrennt und Selbstbelege oder fehlende Belegdaten bleiben offen',()=>{
 const media='https://www.letter.org/1';
 const checks=[{topic:'A',summary:'Keine unabhängige Quelle',url:'https://letter.org/2',source:'Ausgabe 2026',articleUrl:media,status:'belegt'},
 {topic:'B',summary:'Mit Quelle',url:a.url,source:'Behörde 22.12.2026',articleUrl:media,status:'abweichend'},
 {topic:'C',summary:'Ohne Stand',url:b.url,source:'Behörde',articleUrl:media,status:'belegt'},
 {topic:'D',summary:'Alte Ausgabe',url:b.url,articleUrl:media+'3',status:'belegt'}];
 const x=compose({...issue,synth:{entries:[{url:media,publishedAt:date}]},newsletterChecks:checks});
 assert.deepEqual(x.check.items.map(v=>v.status),['offen','abweichend','offen']);assert.equal(x.global.items.length,0);
 assert.ok(x.check.gaps.some(v=>v.includes('Podcast')))
});
test('Sieben Berliner Kalendertage, nur eine Beobachtung je Morgen, kein künstliches Auffüllen',()=>{
 let previous={};
 for(let i=0;i<9;i++){
  const t=new Date(Date.parse(stamp)+i*86400000).toISOString();
  previous=compose({stamp:t},previous,{items:[{...a,date:t}]});
  previous=compose({stamp:t},previous,{items:[{...b,date:t}]});
  const evening=new Date(Date.parse(t)+12*3600000).toISOString();
  previous=compose({stamp:evening},previous,{items:[{...c,date:t}]})
 }
 assert.equal(previous.weekly.days,7);assert.equal(previous.weekly.chosen,7);assert.equal(previous.weekly.available,7);
 assert.deepEqual(previous.weekly.totals.region,[{label:'Deutschland',chosen:7,available:7}]);
 const empty=compose({stamp:'2026-12-31T23:15:00Z'},previous);
 assert.equal(empty.weekly.days,5)
});
test('Gleiche US-Sitzung wird wiederverwendet, ausgefallene Quellen werden erkennbar',async()=>{
 const scout={session:'2026-12-21',scanned:3100,items:[a,b,c,d],checkedItems:4,summary:'Abschluss',gaps:[]};
 const x=await research(issue,{scout},async()=>{throw Error('offline')});
 assert.equal(x.scout.items.length,3);assert.equal(x.scout.checkedItems,3);assert.ok(x.global.gaps.length);
 assert.equal(x.risk.level,'offen');assert.ok(x.intelligence.gaps.length)
});
