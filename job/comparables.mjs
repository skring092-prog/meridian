// Only the aggregate (median, first and last session, source) leaves this module.
// The same US dollar listing and unadjusted closing series as job/aktien.mjs.
import {lastClose} from './kurse.mjs';

const source='https://stocksscores.com/posts/46/';
const DAY=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&iso(d)===d;
const positive=n=>Number.isFinite(n)&&n>0;
const price=n=>positive(n)&&n<1e7;
// The live session calendar in kurse.mjs starts in 2026. A prior-year
// window may include December 2024 or 2025, including the Carter closure.
// https://www.nyse.com/trade/hours-calendars
const pastClosed=new Set(('2024-12-25 2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 '+
 '2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25').split(' '));
function session(t){
 const weekday=new Date(t).getUTCDay();
 if(weekday===0||weekday===6)return false;
 const d=iso(t);
 return d<'2026-01-01'?!pastClosed.has(d):lastClose(t+23*3600000)===d
}

function windowFor(x,now){
 const b=x?.previous;
 if(!b||x.unit!=='USD'||b.unit&&b.unit!=='USD'||x.shareBasisOpen||b.shareBasisOpen||
    ![b.filed,x.asOf,x.filed].every(valid)||!Number.isFinite(now)||
    now<Date.UTC(2026,0,1)||now>=Date.UTC(2029,0,1)||
    x.filed>iso(now)||x.filed<x.asOf||b.filed>=x.filed||now-Date.parse(x.asOf)>=176*DAY)return null;
 if(b.asOf!==undefined&&(!valid(b.asOf)||b.filed<b.asOf||
    Math.abs((Date.parse(x.asOf)-Date.parse(b.asOf))/DAY-365)>10))return null;
 if(x.period&&b.period&&x.period!==b.period)return null;
 if(x.shares!==undefined||b.shares!==undefined){
  if(!positive(x.shares)||!positive(b.shares)||x.shares/b.shares<.7||x.shares/b.shares>1.3)return null
 }
 const end=lastClose(now);
 // February 29 maps to February 28 rather than March 1.
 const year=+end.slice(0,4)-1;
 const anniversary=Date.parse(year+(end.endsWith('-02-29')?'-02-28':end.slice(4)));
 const firstAllowed=Date.parse(b.filed)+DAY;
 const days=[];
 for(let t=anniversary;t>=Math.max(firstAllowed,anniversary-38*DAY)&&days.length<20;t-=DAY){
  if(session(t))days.unshift(iso(t))
 }
 // The filing may have been published after trading. Begin no earlier
 // than the following session and shift only as far as necessary.
 for(let t=Math.max(firstAllowed,anniversary+DAY);days.length<20&&t<=anniversary+35*DAY;t+=DAY){
  if(session(t))days.push(iso(t))
 }
 if(days.length!==20||Date.parse(days.at(-1))-Date.parse(days[0])>38*DAY)return null;
 return {days,end}
}

export function referenceWindow(x,now=Date.now()){
 const window=windowFor(x,now);
 return window?{start:window.days[0],date:window.days.at(-1)}:null
}

function median(id,doc,{days,end},now){
 const bars=doc?.['1d'],ts=bars?.timestamp;
 if(doc?.symbol!==id||doc.currency&&doc.currency!=='USD'||!Array.isArray(ts)||ts.length<20||ts.length>1200||
    !['close','high','low','volume'].every(field=>Array.isArray(bars[field])&&bars[field].length===ts.length))return null;
 const values=[];
 let last='',priorPrice;
 for(let i=0;i<ts.length;i++){
  if(!Number.isSafeInteger(ts[i])||ts[i]<1e9||ts[i]*1000>now+DAY)return null;
  const d=iso(ts[i]*1000);
  if(i&&d<=iso(ts[i-1]*1000))return null;
  if(d<days[0]||d>end)continue;
  // Only the historical close enters the multiple. The last bar may
  // include extended trading, so it only contributes a continuity check.
  const p=bars.close[i],lo=bars.low[i],hi=bars.high[i];
  if(!price(p)||!price(lo)||!price(hi)||hi<lo||!positive(bars.volume[i])||
     (i!==ts.length-1&&(p<lo-.01||p>hi+.01)))return null;
  // Do not infer a split ratio or repair missing sessions. The adjusted
  // series may include dividends, making it unsuitable for this calculation.
  if(last){
   if(p/priorPrice>1.45||priorPrice/p>1.45)return null;
   const next=Date.parse(d);
   for(let t=Date.parse(last)+DAY;t<next;t+=DAY)if(session(t))return null;
  }
  if(values.length<20){
   if(days[values.length]!==d)return null;
   values.push(p)
  }
  last=d;priorPrice=p
 }
 // Accept one reporting session of delay at the close, never an old series.
 if(values.length!==20||last<lastClose(Date.parse(end)-1))return null;
 values.sort((a,b)=>a-b);
 return {start:days[0],date:days.at(-1),price:+((values[9]+values[10])/2).toFixed(6),url:source,n:20}
}

export async function reference(id,x,now=Date.now(),request=fetch){
 if(typeof id!=='string'||!/^[A-Z]{1,5}$/.test(id))return null;
 const window=windowFor(x,now);
 if(!window)return null;
 try{
  const url='https://api.stocksscores.com/api/analysis/technical?symbol='+id+'&interval=1d&series=symbol&fields=ohlcv';
  const res=await request(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10500)});
  if(!res.ok||!res.body||Number(res.headers.get('content-length'))>300000)return null;
  const reader=res.body.getReader(),decoder=new TextDecoder();
  let length=0,raw='';
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if((length+=value.length)>300000){await reader.cancel();return null}
   raw+=decoder.decode(value,{stream:true})
  }
  return median(id,JSON.parse(raw+decoder.decode()),window,now)
 }catch{return null}
}
