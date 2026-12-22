import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reference,referenceWindow} from '../job/comparables.mjs';
import {lastClose} from '../job/kurse.mjs';

const now=Date.parse('2026-12-22T09:30Z');
const facts={unit:'USD',asOf:'2026-09-30',filed:'2026-11-02',shares:990,
 previous:{asOf:'2025-09-30',filed:'2025-11-20',shares:1000}};
const source='https://stocksscores.com/posts/46/';
const day=n=>new Date(n).toISOString().slice(0,10);
const stamp=d=>Date.parse(d+'T14:30Z')/1000;
const fresh=()=>{
 const names=['close','adjclose','low','high','volume','timestamp'];
 const bars=Object.fromEntries(names.map(k=>[k,[]]));
 for(let t=Date.parse('2025-11-21T23:00Z');t<now;t+=86400000){
  if(lastClose(t)!==day(t)||['2025-11-27','2025-12-25'].includes(day(t)))continue;
  const p=100+bars.close.length%20;
  bars.timestamp.push(stamp(day(t)));
  bars.close.push(p);bars.adjclose.push(p-5);bars.high.push(p+1);bars.low.push(p-1);bars.volume.push(5000)
 }
 return {symbol:'NET','1d':bars}
};
function removeBar(bars,i){
 for(const col of Object.values(bars))col.splice(i,1)
}

test('Nur der Median von 20 damaligen Schlusskursen wird exportiert',async()=>{
 const res=await reference('NET',facts,now,async(url,options)=>{
  assert.equal(url,'https://api.stocksscores.com/api/analysis/technical?symbol=NET&interval=1d&series=symbol&fields=ohlcv');
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  const data=fresh(),bars=data['1d'];
  // An isolated outlier should not change the median of the middle two prices.
  bars.close[19]=bars.high[19]=130;
  return Response.json(data)
 });
 assert.deepEqual(res,{start:'2025-11-21',date:'2025-12-19',price:109.5,url:source,n:20})
});

test('Späte Meldung verschiebt den ersten zulässigen Vergleich auf den folgenden Handelstag',async()=>{
 const late=meridianDate=>({...facts,previous:{...facts.previous,filed:meridianDate}});
 const r=await reference('NET',late('2025-12-05'),now,async()=>Response.json(fresh()));
 assert.equal(r.start,'2025-12-08');assert.equal(r.date,'2026-01-06');
 assert.deepEqual(referenceWindow(late('2025-11-27'),now),{start:'2025-11-28',date:'2025-12-26'});
 assert.equal(referenceWindow(late('2026-01-30'),now),null)
});

test('US-Kurzhandel, Jahreswechsel und Schaltjahr ändern das Fenster korrekt',()=>{
 const window=t=>referenceWindow(facts,Date.parse(t));
 assert.equal(window('2026-12-24T17:59Z').date,'2025-12-23');
 assert.equal(window('2026-12-24T18:00Z').date,'2025-12-24');
 assert.equal(window('2026-12-26T14:00Z').date,'2025-12-24');
 assert.deepEqual(window('2027-01-01T22:00Z'),{start:'2025-12-03',date:'2025-12-31'});
 const leap={unit:'USD',asOf:'2027-12-31',filed:'2028-02-02',previous:{filed:'2027-01-21'}};
 assert.equal(referenceWindow(leap,Date.parse('2028-02-29T22:00Z')).date,'2027-02-26');
 assert.equal(window('2030-02-01T22:00Z'),null)
});

test('Falsche Datenbasis, Splits oder unpassende Berichtszeiträume lösen keinen Abruf aus',async()=>{
 let calls=0;
 const get=async()=>{calls++;return Response.json(fresh())};
 for(const patch of [{shares:499},{shareBasisOpen:true},{previous:null},{shares:null},{asOf:'2026-02-31'},
    {filed:'2026-12-23'},{filed:'2026-02-21'},{unit:'EUR'},{previous:{...facts.previous,unit:'CNY'}},
    {asOf:'2026-03-31',previous:{...facts.previous,asOf:'2025-03-31'}}]){
  assert.equal(await reference('NET',{...facts,...patch},now,get),null)
 }
 assert.equal(await reference('NET&x',facts,now,get),null);assert.equal(calls,0)
});

test('Unklare Splits, Lücken, Doppelungen, Ausfälle und verspätete Daten bleiben offen',async()=>{
 for(const change of [
  x=>{x.symbol='MSFT'},x=>{x.currency='CAD'},(_,b)=>removeBar(b,6),(_,b)=>removeBar(b,42),
  (_,b)=>{b.timestamp[3]=b.timestamp[2]},(_,b)=>{b.close[5]=0},(_,b)=>{b.volume[6]=null},
  (_,b)=>{b.close[21]=b.low[21]=50},(_,b)=>{for(const col of Object.values(b))col.splice(-2)},
  (_,b)=>{b.timestamp[2]=stamp('2025-11-27')}
 ]){
  const doc=fresh();change(doc,doc['1d']);
  assert.equal(await reference('NET',facts,now,async()=>Response.json(doc)),null)
 }
 for(const get of [async()=>new Response('',{status:429}),async()=>{throw Error('offline')},
   async()=>new Response('{'),async()=>new Response(' '.repeat(310000))]){
  assert.equal(await reference('NET',facts,now,get),null)
 }
});
