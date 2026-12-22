import test from 'node:test';
import assert from 'node:assert/strict';
import {filings,inspect,changed,checkOutput,refreshUS} from '../job/financials.mjs';
import {issuers} from '../job/usfinancials.mjs';
const date='2026-12-22',now=Date.parse(date+'T10:00:00Z');
const at=d=>d+'T05:00:00Z';
const accn='0001652044-26-000084',next='0001652044-26-000095';
const doc=(rows=[['10-Q','2026-10-29','2026-09-30',accn]])=>{
 const recent={form:[],filingDate:[],reportDate:[],accessionNumber:[],items:[],isXBRL:[]};
 for(const [f,d,end,no,items='',flag=1] of rows){
  recent.form.push(f); recent.filingDate.push(d); recent.reportDate.push(end);
  recent.accessionNumber.push(no);recent.items.push(items);recent.isXBRL.push(flag)
 }
 return {name:'Alphabet Inc.',cik:'0001652044',tickers:['GOOGL','GOOG'],filings:{recent}}
};
const old=doc(),row=['10-Q','2026-10-29','2026-09-30',accn];
const report=filings('GOOGL',old,date).document;
const facts={...report,cik:1652044,source:'SEC',unit:'USD',period:'TTM',revenue:1e6};
const prev={checkedAt:at(date),document:report,facts,results:null,status:'reported',retrievedAt:at(date)};
test('Nur die richtige Gesellschaft und genau das Item für Ergebnisse',()=>{
 assert.throws(()=>filings('MSFT',old,date));assert.throws(()=>filings('GOOGL',{...old,tickers:['GOOG']},date));
 const sign=(items,d='2026-12-21')=>filings('GOOGL',doc([['8-K',d,d,next,items],row]),date);
 assert.equal(sign('2.02,9.01').results.accn,next);assert.equal(sign('8.01').results,null);
 assert.equal(sign('2.02','2026-12-25').results,null);
 assert.equal(sign('2.02','2026-10-29').results,null);
 assert.equal(filings('GOOGL',doc([['10-K/A','2026-12-21','2025-12-31',next],row]),date).document.accn,accn);
 assert.equal(filings('GOOGL',doc([['10-Q/A','2026-11-02','2026-09-30',next,'',0],row]),date).document.accn,accn)
});
test('Keine identische große Datei erneut laden, neue 8-K sichtbar vormerken',async()=>{
 let count=0;
 const r=await inspect('GOOGL',prev,now,async()=>{count++;return old});
 assert.equal(count,1);assert.equal(r.status,'reported');assert.equal(r.facts.revenue,facts.revenue);
 const x=await inspect('GOOGL',prev,now,async()=>doc([['8-K','2026-12-21','2026-12-21',next,'2.02'],row]));
 assert.equal(x.status,'preliminary');assert.equal(x.facts.accn,accn);assert.equal(x.results.accn,next);
});
test('Berichtigung trifft vor den XBRL-Zahlen ein. Alter Stand bleibt unverändert und der nächste Lauf versucht es erneut',async()=>{
 const amended=doc([['10-Q/A','2026-12-21','2026-09-30',next],row]);
 let reads=0;
 const sec=async path=>{if(path.startsWith('submissions/'))return amended;reads++;throw Error('noch nicht bereit')};
 const r=await inspect('GOOGL',prev,now,sec);
 assert.equal(r.status,'pending');assert.equal(r.document.accn,next);assert.equal(r.facts.accn,accn);
 await inspect('GOOGL',r,now+1200000,sec);
 assert.equal(reads,2)
});
test('Ältere und fehlerhafte Ausgaben überschreiben keine gültigen Berichte',async()=>{
 await assert.rejects(inspect('GOOGL',prev,now,async()=>doc([['10-Q','2026-07-14','2026-06-30',next]])));
 const data=await refreshUS({GOOGL:prev},now,async()=>new Response('busy',{status:429}),['GOOGL']);
 assert.equal(data.GOOGL.status,'failed');assert.deepEqual(data.GOOGL.facts,facts);
 assert.throws(()=>checkOutput(data,now));
 assert.equal(Object.keys(issuers).length,53)
});
test('Nur substanziell neue Daten oder eine neue Kontrollzeit ausgeben',()=>{
 const snapshot={rows:{GOOGL:prev},stamp:at(date)};
 assert.equal(changed(snapshot,{GOOGL:{...prev,checkedAt:new Date(now).toISOString()}},now),false);
 assert.equal(changed(snapshot,{GOOGL:{...prev,status:'pending'}},now),true);
 assert.equal(changed(snapshot,snapshot.rows,now+7200000),true);
});
