// SEC Company Facts, USD US-GAAP disclosures only. No account data or network requests.
// https://www.sec.gov/search-filings/edgar-application-programming-interfaces
const date=d=>new Date(d).toISOString().slice(0,10);
const DAY=86400000;
const duration=(start,end)=>1+(Date.parse(end)-Date.parse(start))/DAY;
export const issuers={
 JPM:[19617,/jpmorgan chase/i],ANT:[2130357,/anthropic/i],WOLF:[895419,/wolfspeed/i],
 GOOGL:[1652044,/alphabet/i],MSFT:[789019,/microsoft/i],AAPL:[320193,/apple/i],NET:[1477333,/cloudflare/i],
 NVDA:[1045810,/nvidia/i],AMZN:[1018724,/amazon/i],META:[1326801,/meta platforms/i],AMD:[2488,/advanced micro/i],
 TSLA:[1318605,/tesla/i],ADBE:[796343,/adobe/i],ALNY:[1178670,/alnylam/i],APP:[1751008,/applovin/i],AVGO:[1730168,/broadcom/i],
 BA:[12927,/boeing/i],BKR:[1701605,/baker hughes/i],CEG:[1868275,/constellation energy/i],COIN:[1679788,/coinbase/i],
 COST:[909832,/costco/i],CRM:[1108524,/salesforce/i],CRWD:[1535527,/crowdstrike/i],DELL:[1571996,/dell tech/i],DIS:[1744489,/disney/i],
 ETN:[1551182,/eaton/i],GD:[40533,/general dynamics/i],HII:[1501585,/huntington ingalls/i],HOOD:[1783879,/robinhood/i],
 IBM:[51143,/international business machines/i],INTC:[50863,/intel corp/i],JBL:[898293,/jabil/i],LLY:[59478,/lilly/i],LMT:[936468,/lockheed/i],
 MA:[1141391,/mastercard/i],MSTR:[1050446,/strategy/i],MU:[723125,/micron/i],NFLX:[1065280,/netflix/i],NKE:[320187,/nike/i],
 NOC:[1133421,/northrop/i],NOW:[1373715,/servicenow/i],ORCL:[1341439,/oracle/i],PANW:[1327567,/palo alto/i],
 PLTR:[1321655,/palantir/i],QCOM:[804328,/qualcomm/i],RTX:[101829,/rtx corp/i],SHOP:[1594805,/shopify/i],
 STLD:[1022671,/steel dynamics/i],UBER:[1543151,/uber tech/i],V:[1403161,/visa inc/i],VRT:[1674101,/vertiv/i],
 WMT:[104169,/wal.?mart/i],DD:[1666700,/dupont/i]
};
const fields={
 revenue:['Revenues','RevenueFromContractWithCustomerExcludingAssessedTax','SalesRevenueNet','RevenueFromContractWithCustomerIncludingAssessedTax'],
 operatingIncome:['OperatingIncomeLoss'],netIncome:['NetIncomeLoss'],
 cfo:['NetCashProvidedByUsedInOperatingActivities','NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
 capex:['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets'],sbc:['ShareBasedCompensation'],
 shares:['WeightedAverageNumberOfDilutedSharesOutstanding'],eps:['EarningsPerShareDiluted']
};
const units={eps:'USD/shares',shares:'shares'};
const valid=n=>typeof n==='number'&&Number.isFinite(n);
const balanceTags=['CashAndCashEquivalentsAtCarryingValue','ShortTermInvestments','MarketableSecuritiesCurrent',
 'StockholdersEquity','Assets','DebtCurrent','LongTermDebtNoncurrent','LongTermDebt','LongTermDebtCurrent',
 'ShortTermBorrowings','CommercialPaper','ConvertibleDebtCurrent','ConvertibleDebtNoncurrent'];
const iso=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&date(s)===s;
const newer=(a,b)=>b.filed.localeCompare(a.filed)||b.form.localeCompare(a.form)||b.accn.localeCompare(a.accn);
const latest=(a,b)=>b.end.localeCompare(a.end)||newer(a,b);
const yearApart=(x,y)=>{const days=duration(y.end,x.end)-1;return days>=355&&days<=375};
const yearLength=n=>n>=355&&n<=375;
const quarterLength=n=>[91,182,273].some(days=>Math.abs(n-days)<=12);
const mismatch=(a,b)=>a>0&&b>0&&(a/b>1.3||b/a>1.3);
const clearUnit=r=>{r.shares=null;r.eps=null;r.shareBasisOpen=true};
const splitTags=['StockholdersEquityNoteStockSplitConversionRatio1','StockholdersEquityNoteStockSplitConversionRatio'];

// A filing can repeat several earlier years or quarters. Its own reporting
// period is the latest end, with the cumulative flow from the fiscal start.
// All line items in one snapshot, including its balance sheet, come from one
// accession. An amendment never borrows missing items from the original.
export function parse(doc,cik,cutoff=date(Date.now())){
 const gaap=doc?.facts?.['us-gaap'];
 if(!Number.isSafeInteger(cik)||cik<1||cik>9999999999||Number(doc?.cik)!==cik||!gaap)throw Error('Keine passenden US-GAAP-Daten');
 if(!iso(cutoff))throw Error('Stichtag fehlt');
 const revenue=cik===19617?['RevenuesNetOfInterestExpense']:fields.revenue;
 const list={...fields,revenue};
 const reports=new Map(),splits=[];
 const minimum=String(+cutoff.slice(0,4)-9);
 function collect(tag,unit,instant=false){
  const facts=gaap[tag]?.units?.[unit];
  if(!Array.isArray(facts))return;
  for(const f of facts){
   if(!f||!valid(f.val)||!iso(f.filed)||!iso(f.end)||f.filed>cutoff||f.filed<minimum||f.end>f.filed||
      !/^10-[KQ](?:\/A)?$/.test(f.form)||!/^\d{10}-\d\d-\d{6}$/.test(f.accn))continue;
   if(splitTags.includes(tag)){if(f.val>0&&f.val!==1)splits.push(f);continue}
   if(instant?f.start!=null:!iso(f.start)||f.start>f.end)continue;
   const key=f.accn+'/'+f.filed+'/'+f.form;
   if(!reports.has(key))reports.set(key,{accn:f.accn,filed:f.filed,form:f.form,flows:new Map(),balances:new Map()});
   const filing=reports.get(key);
   const sets=instant?filing.balances:filing.flows;
   const interval=instant?f.end:f.start+'/'+f.end;
   if(!sets.has(interval))sets.set(interval,{start:f.start,end:f.end,values:new Map()});
   const values=sets.get(interval).values;
   // Conflicting duplicates from one filing cannot be resolved by array order.
   values.set(tag,values.has(tag)&&values.get(tag)!==f.val?null:f.val)
  }
 }
 for(const [field,tags] of Object.entries(list))for(const tag of tags)collect(tag,units[field]||'USD');
 for(const tag of balanceTags)collect(tag,'USD',true);
 for(const tag of splitTags)for(const unit of ['pure','shares/shares','shares'])collect(tag,unit);
 const periods=[];
 for(const filing of reports.values()){
  const annual=filing.form.startsWith('10-K');
  const possible=[...filing.flows.values()].filter(r=>(annual?yearLength:quarterLength)(duration(r.start,r.end)))
   .sort((a,b)=>b.end.localeCompare(a.end)||a.start.localeCompare(b.start));
  const top=possible[0];
  if(!top||(!filing.form.endsWith('/A')&&duration(top.end,filing.filed)>200))continue;
  periods.push({...filing,...top,annual})
 }
 periods.sort(latest);
 const top=periods[0];
 if(!top||duration(top.end,cutoff)>201)throw Error('Veraltete oder fehlende Berichte');
 const same=(a,b)=>a.start===b.start&&a.end===b.end&&a.annual===b.annual;
 // Do not attribute a later comparative column or amendment to the price
 // known a year earlier. The first independent filing is the reference.
 function original(p){
  if(!p)return null;
  return periods.filter(x=>same(x,p)).at(-1)
 }
 function value(row,tags){
  const found=tags.map(tag=>row?.values.get(tag)).filter(v=>v!==undefined);
  if(!found.length||found.some(v=>!valid(v)))return null;
  return tags===revenue?Math.max(...found):found[0]
 }
 function ref(r){return 'https://www.sec.gov/Archives/edgar/data/'+cik+'/'+r.accn.replaceAll('-','')+'/'+r.accn+'-index.htm'}
 function numbers(last){
  const asOf=last.end,bal=t=>last.balances.get(asOf)?.values.get(t)??null;
  const rec={asOf,filed:last.filed,period:last.annual?'FY':'TTM',url:ref(last),accn:last.accn,form:last.form};
  let fy=last,comparison;
  if(!last.annual){
   fy=periods.find(r=>r.annual&&r.filed<=last.filed&&duration(r.end,last.start)===2);
   if(!fy)throw Error('Kein passender Jahresabschluss');
   // Prefer the comparative YTD reported alongside the current YTD, including
   // any reported restatement. Never substitute a later FY or a single quarter.
   comparison=[...last.flows.values()].find(r=>r.start===fy.start&&yearApart(last,r)&&quarterLength(duration(r.start,r.end)));
   if(!comparison){
    comparison=periods.find(r=>!r.annual&&r.start===fy.start&&yearApart(last,r)&&r.filed<=last.filed);
    if(comparison)rec.comparisonUrl=ref(comparison)
   }
   if(!comparison)throw Error('Kumulierte Vorjahreszahlen fehlen');
   rec.annualUrl=ref(fy)
  }
  for(const [field,tags] of Object.entries(list)){
   const a=value(fy,tags),b=value(last,tags),c=value(comparison,tags);
   let n=a;
   if(comparison){
    if(![a,b,c].every(valid))n=null;
    else if(field==='shares'){
     const days=r=>duration(r.start,r.end);
     n=mismatch(c,a)||mismatch(b,a)?null:Math.round((a*days(fy)+b*days(last)-c*days(comparison))/(days(fy)+days(last)-days(comparison)))
    }else n=field==='eps'?+(a+b-c).toFixed(4):a+b-c;
   }
   rec[field]=valid(n)?n:null
  }
  if(!(rec.revenue>0))throw Error('Konsolidierter Umsatz fehlt');
  if(!(rec.shares>0))clearUnit(rec);
  if(rec.capex<0)rec.capex=null;
  rec.fcf=valid(rec.cfo)&&valid(rec.capex)?rec.cfo-rec.capex:null;
  if(valid(rec.capex)&&[fy,last,comparison].some(r=>r&&!valid(r.values.get(fields.capex[0]))))rec.capexTag=fields.capex[1];
  rec.cash=bal('CashAndCashEquivalentsAtCarryingValue');
  rec.investments=bal('ShortTermInvestments')??bal('MarketableSecuritiesCurrent');
  rec.equity=bal('StockholdersEquity');rec.assets=bal('Assets');
  const current=bal('DebtCurrent'),long=bal('LongTermDebtNoncurrent'),allLong=bal('LongTermDebt');
  const due=bal('LongTermDebtCurrent'),short=bal('ShortTermBorrowings')??bal('CommercialPaper');
  rec.debt=valid(current)&&valid(long)?current+long:valid(allLong)?allLong+(short??0):
    valid(due)&&valid(long)?long+due+(short??0):null;
  if(cik===1477333&&rec.debt===null&&valid(bal('ConvertibleDebtCurrent'))&&valid(bal('ConvertibleDebtNoncurrent')))
   rec.debt=bal('ConvertibleDebtCurrent')+bal('ConvertibleDebtNoncurrent');
  if(cik===19617)rec.bank=true;
  return rec
 }
 const x=numbers(top);
 const previousPeriod=original(periods.find(r=>r.annual===top.annual&&yearApart(top,r)&&yearApart({end:top.start},{end:r.start})&&r.filed<top.filed));
 function optional(r){
  if(!r)return null;
  try{return numbers(r)}catch{return null}
 }
 const previous=optional(previousPeriod);
 const history=periods.filter((r,i)=>r.annual&&r.end<top.end&&periods.findIndex(s=>same(r,s))===i)
  .slice(0,5).map(r=>optional(original(r))).filter(Boolean);
 // Do not apply a guessed split multiplier or splice predecessor share bases.
 const crossed=r=>splits.some(s=>s.end>r.asOf&&s.end<=x.asOf&&s.filed<=x.filed);
 if(previous&&(crossed(previous)||mismatch(x.shares,previous.shares)))clearUnit(previous);
 for(const r of history)if(crossed(r)||mismatch(r.shares,x.shares))clearUnit(r);
 return {...x,source:'SEC',unit:'USD',cik,previousRevenue:previous?.revenue??null,previous,history}
}
