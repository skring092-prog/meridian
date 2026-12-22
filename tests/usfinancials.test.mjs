import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,issuers} from '../job/usfinancials.mjs';

const asOf='2026-12-22',id=1652044;
function fixture(){
 const g={},doc={cik:id,entityName:'Alphabet Inc.',facts:{'us-gaap':g}};
 let n=0;
 function row(start,end,filed,form,amt,extra={}){
  const accn='0001652044-'+filed.slice(2,4)+'-'+String(++n).padStart(6,'0');
  const template={start,end,filed,form,accn};
  function fact(tag,val,unit='USD',options={}){
   const meta=g[tag]??={units:{}};
   (meta.units[unit]??=[]).push({...template,val,...options})
  }
  fact('Revenues',amt);
  if(extra.onlySales)return {fact,accn};
  fact('NetIncomeLoss',amt*.1);
  fact('OperatingIncomeLoss',amt*.16);
  fact('NetCashProvidedByUsedInOperatingActivities',amt*.2);
  fact('PaymentsToAcquirePropertyPlantAndEquipment',amt*.04);
  fact('WeightedAverageNumberOfDilutedSharesOutstanding',extra.shares??10,'shares');
  fact('EarningsPerShareDiluted',amt*.01,'USD/shares');
  fact('Assets',amt*5,'USD',{start:undefined});
  fact('DebtCurrent',20,'USD',{start:undefined});
  fact('LongTermDebtNoncurrent',30,'USD',{start:undefined});
  fact('LongTermDebtCurrent',10,'USD',{start:undefined});
  fact('CashAndCashEquivalentsAtCarryingValue',10,'USD',{start:undefined});
  return {fact,accn}
 }
 row('2024-01-01','2024-09-30','2024-10-25','10-Q',60);
 row('2024-01-01','2024-12-31','2025-02-05','10-K',100);
 row('2025-01-01','2025-09-30','2025-10-25','10-Q',80);
 row('2025-01-01','2025-12-31','2026-02-05','10-K',110);
 const last=row('2026-01-01','2026-09-30','2026-10-25','10-Q',130);
 return {doc,g,row,last}
}

test('SEC-Verzeichnis · eindeutige Firmen und neu erfasste Fälle',()=>{
 const all=Object.values(issuers);
 assert.equal(new Set(all.map(([cik])=>cik)).size,all.length);
 for(const [ticker,cik,name] of [['GOOGL',id,'Alphabet Inc.'],['JPM',19617,'JPMORGAN CHASE & CO'],['WOLF',895419,'WOLFSPEED, INC.'],['ANT',2130357,'Anthropic, PBC']]){
  assert.equal(issuers[ticker][0],cik);assert.match(name,issuers[ticker][1])
 }
});
test('TTM aus Jahreswert plus laufendem Jahr abzüglich Vorjahreszeitraum, keine doppelte Erfassung von Schulden',()=>{
 const {doc,last}=fixture();
 last.fact('Revenues',50,'USD',{start:'2026-07-01'});
 last.fact('SalesRevenueNet',20);
 const x=parse(doc,id,asOf);
 assert.equal(x.revenue,110+130-80);assert.equal(x.asOf,'2026-09-30');
 assert.equal(x.period,'TTM');assert.equal(x.previousRevenue,100+80-60);
 assert.equal(x.previous.asOf,'2025-09-30');assert.equal(x.previous.filed,'2025-10-25');
 assert.equal(x.debt,50);assert.equal(x.cash,10);assert.equal(x.shares,10);
 assert.equal(x.fcf,x.cfo-x.capex);assert.equal(x.eps,1.6);assert.equal(x.assets,650);
 assert.equal(x.accn,last.accn);assert.match(x.annualUrl,/www\.sec\.gov\/Archives\/edgar\/data\/1652044/);
 assert.equal(parse(doc,id,'2026-03-01').period,'FY');
 assert.equal(parse(doc,id,'2026-03-01').previous.asOf,'2024-12-31')
});
test('Gleicher Stichtag mit Berichtigung erhält jüngste Version und eigenen Beleg',()=>{
 const {doc,row}=fixture();
 const a=row('2026-01-01','2026-09-30','2026-11-02','10-Q/A',140);
 row('2026-01-01','2026-09-30','2026-11-02','10-Q',120);
 row('2026-01-01','2026-09-30','2027-01-01','10-Q/A',300);
 const x=parse(doc,id,asOf);
 assert.equal(x.revenue,170);assert.equal(x.filed,'2026-11-02');
 assert.equal(x.form,'10-Q/A');assert.equal(x.accn,a.accn);assert.ok(x.url.endsWith(a.accn+'-index.htm'));
 assert.equal(parse(doc,id,'2026-11-01').revenue,160)
});
test('Berichtigung nur mit Umsatz übernimmt keine alten Cashflows, Gewinne oder Aktienzahlen',()=>{
 const {doc,row}=fixture();
 row('2026-01-01','2026-09-30','2026-11-02','10-Q/A',140,{onlySales:true});
 const x=parse(doc,id,asOf);
 assert.equal(x.revenue,170);assert.equal(x.cfo,null);assert.equal(x.netIncome,null);
 assert.equal(x.cash,null);assert.equal(x.shares,null);assert.equal(x.eps,null)
});
test('Nachträgliche Vergleichsspalten ändern die damalige Bewertungsgrundlage nicht',()=>{
 const {doc,last}=fixture();
 last.fact('Revenues',75,'USD',{start:'2025-01-01',end:'2025-09-30'});
 last.fact('Assets',300,'USD',{start:undefined,end:'2025-09-30'});
 const x=parse(doc,id,asOf);
 assert.equal(x.revenue,165);assert.equal(x.previous.revenue,120);
 assert.equal(x.previous.assets,400);assert.equal(x.previous.filed,'2025-10-25');
 assert.equal(x.cfo,null);assert.equal(x.fcf,null)
});
test('Aktiensplit und falsche Einheiten lösen keine spekulative Hochrechnung aus',()=>{
 const {doc,g,last}=fixture();
 last.fact('StockholdersEquityNoteStockSplitConversionRatio1',1.2,'pure',{start:undefined,end:'2026-02-01'});
 const a=parse(doc,id,asOf);
 assert.equal(a.previous.shares,null);assert.equal(a.previous.eps,null);assert.equal(a.previous.shareBasisOpen,true);
 g.WeightedAverageNumberOfDilutedSharesOutstanding.units.shares.at(-1).val=40;
 g.EarningsPerShareDiluted.units.EUR=g.EarningsPerShareDiluted.units['USD/shares'];
 delete g.EarningsPerShareDiluted.units['USD/shares'];
 const b=parse(doc,id,asOf);assert.equal(b.shares,null);assert.equal(b.eps,null);
 assert.ok(b.revenue>0)
});
test('Einzelquartal ohne kumulierte Basis, Nachfolgeperiode und fehlerhafte Zuordnungen werden abgewiesen',()=>{
 const {doc,g}=fixture();
 assert.throws(()=>parse(doc,id+1,asOf),/US-GAAP/);
 assert.throws(()=>parse(doc,id,'2027-02-29'),/Stichtag/);
 assert.throws(()=>parse(doc,id,'2027-08-01'),/Veraltete/);
 for(const fact of Object.values(g))for(const rows of Object.values(fact.units))for(const r of rows){
  if(r.start==='2026-01-01')r.start='2026-07-01'
 }
 assert.throws(()=>parse(doc,id,asOf),/Jahresabschluss/)
});
test('Widersprüchliche Einträge in einem Bericht sind keine gültige Umsatzzahl',()=>{
 const {doc,last}=fixture();last.fact('Revenues',200);
 assert.throws(()=>parse(doc,id,asOf),/Umsatz/)
});
test('JPM verwendet Nettoerträge statt Umsatz der Industrie und ist gesondert markiert',()=>{
 const {doc,g}=fixture();doc.cik=19617;
 g.RevenuesNetOfInterestExpense=structuredClone(g.Revenues);
 for(const r of g.Revenues.units.USD)r.val*=10;
 const x=parse(doc,19617,asOf);assert.equal(x.revenue,160);assert.equal(x.bank,true)
});
test('Geschäftsjahr mit 53 Wochen und zeitlich versetzte erste Quartale',()=>{
 const doc={cik:id,facts:{'us-gaap':{}}};
 const g=doc.facts['us-gaap'];
 const input=[
  ['2023-10-01','2024-09-28','2024-11-08','10-K',95],
  ['2023-10-01','2023-12-30','2024-02-05','10-Q',19],
  ['2024-09-29','2024-12-28','2025-02-05','10-Q',23],
  ['2024-09-29','2025-10-04','2025-11-08','10-K',105],
  ['2025-10-05','2026-01-03','2026-02-05','10-Q',30]
 ];
 g.Revenues={units:{USD:input.map(([start,end,filed,form,val],i)=>({start,end,filed,form,val,accn:'0001652044-26-00000'+i}))}};
 const x=parse(doc,id,'2026-03-01');
 assert.equal(x.revenue,112);assert.equal(x.previousRevenue,99);
 assert.equal(x.previous.asOf,'2024-12-28');assert.equal(x.asOf,'2026-01-03')
});
test('Korrigierter Jahresbericht ändert aktuelle zwölf Monate, nicht das damalige Vergleichsjahr',()=>{
 const {doc,row}=fixture();
 const a=row('2025-01-01','2025-12-31','2026-03-01','10-K/A',115);
 const corrected=parse(doc,id,'2026-03-02');
 assert.equal(corrected.revenue,115);assert.equal(corrected.accn,a.accn);
 assert.equal(corrected.previous.revenue,100);
 const ttm=parse(doc,id,asOf);
 assert.equal(ttm.revenue,165);assert.equal(ttm.previous.revenue,120);
 assert.ok(ttm.annualUrl.endsWith(a.accn+'-index.htm'))
});
