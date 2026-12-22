// Public US coverage is fixed. No user or storage input. Only the resulting study is cached.
import {weekly} from './wochen.mjs';
import {tradeStudy} from './technik.mjs';
import {lastClose} from './kurse.mjs';
const coverage='GOOGL ANT MSFT NET AAPL AMD AMZN NVDA META TSLA JPM ORCL LMT ADBE ALNY APP ARM AVGO BA BABA BIDU BKR CEG COIN COST CRM CRWD DELL DIS ETN GD HII HOOD IBM INTC JBL LLY MA MSTR MU NFLX NKE NOC NOW NVO PANW PLTR QCOM RTX SHOP STLD TSM UBER V VRT WMT WOLF'.split(' ');
const day=n=>new Date(n).toISOString().slice(0,10);
const money=n=>Number.isFinite(n)&&n>0&&n<1e7;
const round=n=>Number.isFinite(n)?Number(n.toFixed(5)):null;
const stamp=ms=>new Date(ms).toISOString();
const source='https://stocksscores.com/posts/46/';
// Weekly samples of the same trailing five-session average as the short chart.
// Never draw across an unverified change of share basis or a gap in the series.
export function horizon(rows){
 const tail=rows.slice(-256);
 if(tail.length<=67)return [];
 for(let i=1;i<tail.length;i++){
  const [day,p]=tail[i],[before,q]=tail[i-1];
  if(!(p>0&&q>0)||!Number.isFinite(p/q)||Math.max(p/q,q/p)>1.45||
   !(day>before)||Date.parse(day)-Date.parse(before)>7*86400000)return []
 }
 const points=[];
 for(let i=tail.length-1;i>=4;i-=5){
  points.unshift([tail[i][0],Number((tail.slice(i-4,i+1).reduce((a,r)=>a+r[1],0)/5).toFixed(3))])
 }
 return points
}
export function study(id,input,now){
 if(input?.symbol!==id||!coverage.includes(id))throw Error('Instrument');
 const x=input['1d'],ts=x?.timestamp,end=lastClose(now);
 if(!Array.isArray(ts)||ts.length<21||ts.length>1200||!['high','low','close','adjclose','volume'].every(k=>Array.isArray(x[k])&&x[k].length===ts.length))throw Error('Reihe');
 const rows=[];
 for(let i=0;i<ts.length;i++){
  const n=ts[i];
  if(!Number.isSafeInteger(n)||n<1e9||n>now/1000+86400)throw Error('Zeit');
  const date=day(n*1000);
  if(date>end)continue;
  // The final 'close' may be an extended-hours quote. The final adjusted
  // daily point is on the day's own basis. Older bars use regular OHLC.
  const [p,h,l,v]=[i===ts.length-1?x.adjclose[i]:x.close[i],x.high[i],x.low[i],x.volume[i]];
  if(![p,h,l].every(money)||p>h+.01||p<l-.01||l>h||date<=String(rows.at(-1)?.[0]||''))throw Error('Kurs');
  rows.push([date,p,Math.max(h,p),Math.min(l,p),Number.isFinite(v)&&v>0?v:null,x.open?.[i]]);
 }
 const [date,price]=rows.at(-1)||[];
 if(!date||date!==end||rows.length<21||lastClose(Date.parse(date)-1)!==rows.at(-2)[0])throw Error('Kein aktueller Abschluss');
 const t=tradeStudy({rows,url:source});
 if(!t)throw Error('Kurszone');
 const periods={};
 for(const n of [1,7,30]){
  const cutoff=day(Date.parse(date)-n*86400000);
  const a=rows.findLast(([d])=>d<=cutoff);
  if(a&&Date.parse(cutoff)-Date.parse(a[0])<=6*86400000)periods[n]=[a[0],round((price/a[1]-1)*100)];
 }
 // Five-session trend, never a copy of the input OHLCV history.
 const trend=[];
 for(let i=Math.max(4,rows.length-63);i<rows.length;i++){
  trend.push([rows[i][0],Number((rows.slice(i-4,i+1).reduce((a,r)=>a+r[1],0)/5).toFixed(3))]);
 }
 const metrics=Object.fromEntries(['low','high','stop','breakout','atr','sma','volume','ma50','ma200'].map(k=>[k,round(t[k])]));
 return {date,price,periods,trend,horizon:horizon(rows),weekly:weekly(rows,lastClose),from:rows.at(-21)[0],length:rows.length,
  analysis:{...metrics,price,m:{rsi:round(t.m.rsi)},state:t.state,short:t.short,relative:null},
  fetchedAt:stamp(now),source:'StocksScores',url:source}
}
export async function equities(now=Date.now(),old={},request=fetch){
 const stocks={},close=lastClose(now),queue=[...coverage];
 async function worker(){
  while(queue.length){
   const id=queue.shift(),prev=old?.[id];
   if(prev?.date===close&&prev.source==='StocksScores'&&prev.analysis&&Array.isArray(prev.horizon)&&Object.hasOwn(prev,"weekly")){stocks[id]=prev;continue}
   try{
    const res=await request('https://api.stocksscores.com/api/analysis/technical?symbol='+id+'&interval=1d&series=symbol&fields=ohlcv',
     {redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10500)});
    if(!res.ok||Number(res.headers.get('content-length'))>300000)throw Error('Quelle');
    const raw=await res.text();
    if(raw.length>300000)throw Error('Größe');
    stocks[id]=study(id,JSON.parse(raw),now)
   }catch{
    if(prev?.source==='StocksScores'&&prev?.analysis&&prev.date<=close)stocks[id]=prev.date===close?prev:{...prev,stale:true};
   }
  }
 }
 await Promise.all([worker(),worker(),worker()]);
 return Object.fromEntries(coverage.filter(id=>stocks[id]).map(id=>[id,stocks[id]]))
}
