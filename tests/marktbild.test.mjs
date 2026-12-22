import {test} from 'node:test';
import assert from 'node:assert/strict';
import {marktbild,sectorSession,stressIndex,fundFlows,funding} from '../job/marktbild.mjs';
import {basis} from '../job/chancen.mjs';

const stamp='2026-12-22T06:00:00Z',now=Date.parse(stamp);
const sectors=['Communication Services','Technology','Consumer Cyclical','Healthcare','Consumer Defensive','Industrials','Financial Services','Energy','Utilities','Real Estate','Basic Materials'];
function sample(gain=1,createdAt='2026-12-21T22:00:00Z'){
 return Array.from({length:1100},(_,i)=>({symbol:'T'+i,createdAt,latest:true,assetProfile:{sector:sectors[i%11]},quote:{regularMarketChangePercent:gain*(i%11-3)}}))
}
const ofr='Date,OFR FSI,Credit,Equity valuation,Safe assets,Funding,Volatility,United States,Other advanced economies,Emerging markets\n2026-12-17,-1.755,-0.729,-0.316,-0.305,-0.171,-0.234,-0.848,-0.475,-0.432\n';
const fed={refRates:[{effectiveDate:'2026-12-18',type:'SOFR',percentRate:4.18,percentPercentile25:4.14,percentPercentile75:4.22}]};
const ici='Estimated Fund Flows&nbsp;</strong><br><span>Millions of dollars</span></h5><table><tbody>'+
 [['','12/9/2026'],['Equity','-3,033'],['Hybrid','-4,106'],['Bond','-4,641'],['Commodity','627'],['Total','-11,153']].map(([name,value])=>'<tr><td>'+name+'</td><td><span>'+value+'</span></td></tr>').join('')+'</tbody></table>';
const issue={stamp,markets:{market:{rows:[{id:'yield',status:'ok',value:5.02,change:4,date:'2026-12-21',previousDate:'2026-12-18',source:'US Treasury'}]}}};
function requestFor(batch=sample(),special=fed){
 const calls=[];
 const request=async url=>{
  calls.push(url);
  if(url.endsWith('/all'))return Response.json(batch);
  if(url.includes('ici.org/'))return new Response(ici);
  if(url.includes('financialresearch.gov/'))return new Response(ofr);
  if(url.includes('newyorkfed.org/'))return Response.json(special);
  throw Error('Unbekannte Quelle')
 };
 return {request,calls}
}
test('Marktbreite aus eindeutigen US-Schlussdaten, mit allen elf Sektoren, ohne private Gewichte',async()=>{
 const {request,calls}=requestFor();
 const [first,second]=await Promise.all([marktbild(issue,request),marktbild({...issue,holdings:['X'],watch:['Y']},request),basis(request)]);
 assert.deepEqual(first,second);
 assert.equal(calls.filter(s=>s.endsWith('/all')).length,1);
 const {risk,intelligence}=first;
 assert.equal(intelligence.session.n,1100);
 assert.equal(intelligence.session.up,700);
 assert.equal(Object.keys(intelligence.session.medians).length,11);
 assert.match(intelligence.summary,/Grundstoffe/);
 assert.equal(risk.level,'ruhig');
 assert.equal(intelligence.items.length,3);assert.equal(risk.items.length,3);
 assert.ok([...intelligence.items,...risk.items].every(x=>x.url.startsWith('https://')&&x.date<=stamp));
 assert.doesNotMatch(JSON.stringify(first),/assetProfile|regularMarket|holdings|watch|T100/);
 const cached=requestFor([]);
 assert.deepEqual(await marktbild(issue,cached.request,first),first);
 assert.equal(cached.calls.length,3)
});
test('Gemischte Chargen, doppelte Werte, fehlende Branchen und zukünftige Stände',()=>{
 const rows=sample();
 assert.equal(sectorSession([...rows,...rows],now),null);
 assert.equal(sectorSession(sample(1,'2026-12-21T20:59:59Z'),now),null);
 assert.equal(sectorSession(sample(1,'2026-12-22T08:00:00Z'),now),null);
 assert.equal(sectorSession(rows.map(x=>({...x,assetProfile:{sector:'Energy'}})),now),null);
 rows[0].quote.regularMarketChangePercent=null;
 rows[1].quote.regularMarketChangePercent=Infinity;
 assert.equal(sectorSession(rows,now).n,1098);
 const holiday=Date.parse('2026-12-25T18:00:00Z');
 assert.equal(sectorSession(sample(1,'2026-12-24T18:01:00Z'),holiday).date,'2026-12-24');
 assert.equal(sectorSession(sample(1,'2026-12-24T17:59:00Z'),holiday),null)
});
test('Wochenflüsse erfordern Datierung, korrekte Einheit und passende Gesamtsumme',()=>{
 assert.match(fundFlows(ici,now).summary,/-3,03/);
 for(const invalid of ['12/9/2026','Millions','-11,153','Equity']){
  assert.equal(fundFlows(ici.replace(invalid,'x'),now),null)
 }
 assert.equal(fundFlows(ici,now+7*86400000),null);
 assert.equal(fundFlows(ici,now-15*86400000),null)
});
test('OFR und SOFR mit echten Einheiten, Fristen und fehlenden Werten',()=>{
 assert.equal(stressIndex(ofr,now).hit,false);
 assert.equal(stressIndex(ofr.replace('-1.755','4.1'),now),null);
 assert.equal(stressIndex(ofr,now+4*86400000),null);
 assert.equal(funding(fed,now).hit,false);
 assert.equal(funding(fed,now+2*86400000),null);
 assert.equal(funding({refRates:[{...fed.refRates[0],percentPercentile25:4.4}]},now),null);
 assert.equal(funding({refRates:[]},now),null)
});
test('Rotation nur im direkten Sitzungsvergleich, zwei Warnungen und keine Entwarnung bei Ausfall',async()=>{
 const previous=sectorSession(sample(-1,'2026-12-18T22:00:00Z'),Date.parse('2026-12-21T06:00:00Z'));
 const strained={refRates:[{...fed.refRates[0],percentPercentile75:4.42}]};
 const rates=structuredClone(issue);rates.markets.market.rows[0].change=10;
 const r=await marktbild(rates,requestFor(sample(),strained).request,{intelligence:{session:previous}});
 assert.equal(r.risk.level,'erhöht');
 assert.match(r.intelligence.summary,/Vortag lag Kommunikation/);
 assert.equal((await marktbild(issue,requestFor(sample(),strained).request)).risk.level,'gemischt');
 const offline=await marktbild({stamp},async()=>{throw Error('offline')});
 assert.equal(offline.risk.level,'offen');assert.equal(offline.risk.gaps.length,4);
 assert.equal(offline.intelligence.items.length,0);
 assert.equal(offline.intelligence.gaps.length,2)
});
test('Ein Teilausfall hebt die Entwarnung auf und unterdrückt alte Daten',async()=>{
 const good=await marktbild(issue,requestFor().request);
 const source=requestFor().request;
 const recheck=await marktbild(issue,url=>url.includes('financialresearch.gov')?new Response('offen'):source(url),good);
 assert.equal(recheck.risk.level,'offen');
 assert.equal(recheck.risk.items.length,2);
 assert.equal(recheck.risk.gaps.length,1);
 assert.equal(recheck.intelligence.session.n,1100);
 const manipulated=structuredClone(good);
 manipulated.intelligence.session.private='privat';
 manipulated.intelligence.session.previousLeader='<img>';
 const clean=await marktbild(issue,requestFor().request,manipulated);
 assert.deepEqual(clean,good)
});
test('Vorhandene Stichprobe ohne Bewegung ist ein gültiger Nullwert, keine Sektorrotation',async()=>{
 const previous=sectorSession(sample(-1,'2026-12-18T22:00:00Z'),Date.parse('2026-12-21T06:00:00Z'));
 const r=await marktbild(issue,requestFor(sample(0)).request,{intelligence:{session:previous}});
 assert.equal(r.intelligence.session.up,0);
 assert.equal(r.intelligence.session.down,0);
 assert.doesNotMatch(r.intelligence.summary,/Vortag lag/);
 assert.equal(r.risk.level,'ruhig')
});
