import {test} from 'node:test';
import assert from 'node:assert/strict';
import {international,globalIds,irHosts} from '../job/globalfinancials.mjs';
const date=Date.parse('2026-12-22T09:00:00Z');
const fail=async()=>{throw Error('offline')};
test('Feste Auslandsabdeckung, nur offizielle Seiten und kein erfundener Datenstand',async()=>{
 const x=await international({now:date,request:fail});
 assert.equal(globalIds.length,18);
 for(const id of globalIds){
  assert.ok(x[id].stale);
  assert.ok([...irHosts,'www.sec.gov'].includes(new URL(x[id].url).hostname));
  if(!['BYD','0700'].includes(id))assert.equal(x[id].noticeDate,undefined);
  else assert.ok(x[id].noticeDate<'2026-12-01'&&x[id].noticeUrl.endsWith('.pdf'));
  assert.equal(x[id].asOf,undefined);
 }
});
test('TSM meldet ein authentisches 6-K auch bei einer Lücke der strukturierten Angaben',async()=>{
 const a=await international({now:date,request:async url=>url.endsWith('submissions/CIK0001046179.json')?
  Response.json({cik:1046179,name:'Taiwan Semiconductor',filings:{recent:{form:['6-K'],filingDate:['2026-12-17'],accessionNumber:['0001046179-26-123456']}}}):fail()});
 assert.equal(a.TSM.noticeDate,'2026-12-17');
 assert.equal(a.TSM.noticeType,'6-K');assert.equal(a.TSM.asOf,undefined);
 assert.equal(a.TSM.stale,undefined);assert.equal(a.TSM.url,a.TSM.noticeUrl);
});
test('Finanzverzeichnisse liefern nur Periode und erste Erkennung, niemals ein angebliches Veröffentlichungsdatum',async()=>{
 const testhtml='<a href="/ir-magazine/2026/3q2026"></a> <a href="/ir-magazine/2026/4q2026"></a> <a href="/ir-magazine/2025/2q2025"></a>';
 const request=async u=>u.startsWith('https://www.basf.com/')?new Response(testhtml):fail();
 const a=await international({now:date,request});
 assert.equal(a.BAS.noticeType,'Q3 2026');assert.equal(a.BAS.noticeDate,undefined);
 assert.equal(a.BAS.detectedAt,'2026-12-22');
 const b=await international({now:date+864e5,previous:a,request});
 assert.deepEqual(b.BAS,a.BAS);
 const c=await international({now:date+864e5,previous:a,request:fail});
 assert.equal(c.BAS.stale,true);assert.equal(c.BAS.noticeType,'Q3 2026');
 const d=await international({now:Date.parse('2027-04-04'),previous:a,request});
 assert.equal(d.BAS.noticeType,'Q4 2026');assert.equal(d.BAS.detectedAt,'2027-04-04')
});
test('6-K ist kein Quartalsbericht. CNY und USD bleiben getrennt. Keine doppelte Anfrage für Alibaba.',async()=>{
 let count=0;
 const ref={form:'20-F',start:'2025-04-01',end:'2026-03-31',filed:'2026-05-20',val:100,accn:'0001577552-26-123456'};
 const facts={cik:1577552,entityName:'Alibaba Group Holding Ltd',facts:{'us-gaap':{
  Revenues:{units:{CNY:[ref],USD:[{...ref,val:300}]}},
  NetIncomeLoss:{units:{CNY:[{...ref,val:99,accn:'0001577552-26-123555',filed:'2027-01-01'},{...ref,val:12}]}}
 }}};
 const filings={cik:1577552,name:facts.entityName,filings:{recent:{form:['6-K'],filingDate:['2026-11-15'],accessionNumber:['0001577552-26-200000']}}};
 const request=async u=>{
  if(!u.includes('1577552'))return fail();
  count++;
  return Response.json(u.includes('companyfacts')?facts:filings)
 };
 const a=await international({now:date,request});
 assert.equal(count,2);assert.equal(a.BABA.noticeDate,'2026-11-15');assert.equal(a.BABA.filed,ref.filed);
 assert.equal(a.BABA.unit,'CNY');assert.equal(a.BABA.netIncome,12);assert.equal(a.BABA.revenue,100);
 assert.deepEqual(a.BABA,a['9988']);assert.equal(a.BABA.period,'FY');
 facts.cik=1;
 const b=await international({now:date,request,previous:a});
 assert.equal(b.BABA.stale,true);assert.equal(b.BABA.revenue,100)
});
