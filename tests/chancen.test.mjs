import test from 'node:test';
import assert from 'node:assert/strict';
import {basis,chancen} from '../job/chancen.mjs';
import {pressReview} from '../job/boersenmeldungen.mjs';
const stamp='2026-12-22T06:00:00Z',now=Date.parse(stamp);
const row=(symbol,sector='Healthcare')=>({symbol,latest:true,createdAt:'2026-12-21T23:00:00.000Z',
 assetProfile:{sector},quote:{marketCap:2e9,longName:'Test '+symbol},scores:{math:{fundamental:{earningsEstimates:40,insiderTransactions:80,revenueGrowthAnnual:90}}}});
const quarter={period:'0q',endDate:'2026-12-31T00:00:00.000Z',earningsEstimate:{numberOfAnalysts:8,earningsCurrency:'USD'},
 epsTrend:{current:1.04,'30daysAgo':1,epsTrendCurrency:'USD'},epsRevisions:{upLast30days:5,downLast30days:1}};
const trade={shares:2000,value:10000,ownership:'D',transactionText:'Purchase at price 5.00 per share.',startDate:'2026-12-14T00:00:00.000Z',filerName:'Do not publish'};
const history=[0,1,2].map(n=>({period:(2026-n)+'-03-31',revenue:150-n*20,netIncome:30-n*5}));
function client(list,records){
 return async(u,o)=>{
  assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');
  const id=new URL(u).searchParams.get('symbol');
  if(!id)return Response.json(list);
  if(!records[id])throw Error('Ausfall');
  return Response.json({symbol:id,fundamental:records[id]})
 }
}
test('Drei Signaltypen mit Herkunft, Gegenprobe und Datenschutz. Keine Personalisierung.',async()=>{
 const all=[row('AAA'),row('BBB','Industrials'),row('CCC','Financial Services')];
 const req=client(all,{AAA:{earningsTrend:[quarter]},BBB:{insiderTransactions:{transactions:[trade]}},CCC:{incomeStatementAnnualy:history}});
 assert.equal(basis(req),basis(req));
 const result=await chancen({stamp},req);
 assert.deepEqual(result,await chancen({stamp,watch:['AAA'],holdings:['BBB']},req));
 assert.equal(result.items.length,3);
 assert.ok(result.items.every(x=>x.source&&x.url.startsWith('https://api.stocksscores.com/')&&Date.parse(x.date)<=now&&x.counter&&x.next));
 assert.match(JSON.stringify(result),/4,0 %/);assert.match(JSON.stringify(result),/2.000 Aktien/);assert.match(JSON.stringify(result),/Umsatzwachstum/);
 assert.doesNotMatch(JSON.stringify(result),/Do not publish|filerName|ownership/)
});
test('Keine Signale aus Zukunft, gemischten Nachtläufen, Zuteilungen, Verlusten oder unzureichenden Belegen',async()=>{
 const bad=[{...row('AAA'),createdAt:'2026-12-18T21:59:00Z'},{...row('BBB'),createdAt:'2026-12-22T06:10:00Z'},row('CCC'),row('DDD','Energy'),row('EVIL/<')];
 const result=await chancen({stamp},client(bad,{AAA:{earningsTrend:[quarter]},BBB:{earningsTrend:[quarter]},CCC:{
  earningsTrend:[{...quarter,epsTrend:{...quarter.epsTrend,'30daysAgo':-1}}],
  insiderTransactions:{transactions:[{...trade,startDate:'2027-01-10'},{...trade,startDate:'2025-01-01'},{...trade,transactionText:'Stock Award'},{...trade,value:0}]},
  incomeStatementAnnualy:[{...history[0],period:'2027-03-31'},...history.slice(1)]}}));
 assert.equal(result.items.length,0);assert.match(result.summary,/2 Aktien/);assert.match(result.gaps.join(' '),/Einzelabruf/);
 assert.deepEqual((await chancen({stamp},async()=>new Response(null,{status:503}))).items,[])
});
test('Presse mit erweitertem Branchenkreis ohne Rohtext und mit stabilen Verweisen bei Ausfall',async()=>{
 let count=0;
 const source={JPM:'JPMorgan faces capital requirements',NVO:'Novo Nordisk FDA approval',STLD:'Steel Dynamics steel tariffs',LMT:'Lockheed Martin contract',WMT:'Walmart retail sales',GOOGL:'Google Cloud sales'};
 const result=await pressReview(now,{},async u=>{
  const id=new URL(u).searchParams.get('symbol');
  const news={datetime:now/1000,source:'Yahoo',headline:(source[id]||'nothing')+' RAW_HEADLINE',
   url:'https://api.stocksscores.com/api/news/out/'+String(++count).padStart(64,'0')};
  return Response.json({symbol:id,fundamental:{companyNews:[news]}})
 });
 assert.equal(count,36);
 assert.deepEqual(result.rows.map(r=>r.ids[0]).sort(),Object.keys(source).sort());
 assert.doesNotMatch(JSON.stringify(result),/RAW_HEADLINE/);
 const offline=await pressReview(now+3600000,result,async()=>new Response(null,{status:503}));
 assert.equal(offline.rows.length,result.rows.length);assert.ok(offline.rows.every(r=>r.stale))
});
test('Bei Teilausfall bleiben ausgewiesene Score-Hinweise getrennt von belegten Einzelwerten',async()=>{
 const x=row('AAA');x.scoreChange7d=8;x.scores.math.grandTotal=70;x.scores.math.fundamental.total=65;
 const r=await chancen({stamp},client([x],{}));
 assert.equal(r.session,'2026-12-21');assert.equal(r.scanned,1);assert.equal(r.checked,0);assert.equal(r.checkedItems,0);
 assert.match(r.headline,/Screening/);
 assert.equal(r.items.length,1);assert.match(r.items[0].summary,/8,0 Punkte/);
 assert.doesNotMatch(r.items[0].title,/Gewinn|Insider/);
});
