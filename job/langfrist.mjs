// Public chart layer. No browser, personal symbols or raw volumes in the output.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {lastClose} from './kurse.mjs';
const DAY=86400000,day=t=>new Date(t).toISOString().slice(0,10),positive=n=>Number.isFinite(n)&&n>0;
export function endOf(close,frame){
 const t=Date.parse(close),x=new Date(t);
 if(frame==='w'){
  const friday=t+(5-x.getUTCDay())*DAY;
  return lastClose(friday+22*3600000)<=close?day(friday):day(friday-7*DAY)
 }
 const end=Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0);
 return day(lastClose(end+22*3600000)<=close?end:Date.UTC(x.getUTCFullYear(),x.getUTCMonth(),0))
}
export function normalize(raw,id,frame,end){
 const q=raw?.[frame==='w'?'1wk':'1mo'];
 if(raw?.symbol!==id||!Array.isArray(q?.timestamp)||q.timestamp.length>600||
  !['open','high','low','close','volume'].every(k=>Array.isArray(q[k])&&q[k].length===q.timestamp.length))return null;
 const a=[];
 for(let i=0;i<q.timestamp.length;i++){
  const ts=q.timestamp[i]*1000,x=new Date(ts);
  if(!Number.isSafeInteger(ts)||ts<0||ts>5e12)return null;
  const dt=frame==='w'?day(ts+(5-x.getUTCDay())*DAY):day(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0));
  if(dt>end)continue;
  const [o,h,l,c,v]=['open','high','low','close','volume'].map(k=>q[k][i]);
  const prev=a.at(-1),delta=prev?(Date.parse(dt)-Date.parse(prev[0]))/DAY:0;
  if((frame==='w'?x.getUTCDay()!==1:x.getUTCDate()!==1)||![o,h,l,c].every(n=>positive(n)&&n<1e7)||l>Math.min(o,c)+.01||h<Math.max(o,c)-.01||l>h){
   a.length=0;continue
  }
  if(prev&&((frame==='w'?delta!==7:delta<28||delta>31)||Math.max(o/prev[4],prev[4]/o)>1.65))a.length=0;
  a.push([dt,o,Math.max(o,h,c),Math.min(o,l,c),c,positive(v)?v:null])
 }
 if(a.length<3||a.at(-1)[0]!==end)return null;
 // Fixed period, reduced precision and relative volume in thousandths of the peak.
 const bars=a.slice(frame==='w'?-290:-120),peak=Math.max(...bars.map(r=>r[5]||0));
 return {end,data:bars.map(([,o,h,l,c,v])=>[...[o,h,l,c].map(n=>Math.round(n*1000)),v&&peak?Math.max(1,Math.round(v/peak*1000)):0])}
}
async function request(id,frame,end){
 const interval=frame==='w'?'1wk':'1mo';
 const url='https://api.stocksscores.com/api/analysis/technical?symbol='+id+'&interval='+interval+'&series=symbol&fields=ohlcv';
 const res=await fetch(url,{signal:AbortSignal.timeout(10500),credentials:'omit',redirect:'error'});
 if(!res.ok||Number(res.headers.get('content-length'))>300000)return null;
 const text=await res.text();
 return text.length<=300000?normalize(JSON.parse(text),id,frame,end):null
}
export async function collect(stocks,close,old={},get=request){
 const result={version:1,items:{}},tasks=[];
 for(const id of Object.keys(stocks).sort()){
  if(!/^[A-Z]{1,5}$/.test(id)||stocks[id].source!=='StocksScores')continue;
  const item=result.items[id]={};
  for(const frame of ['w','m']){
   const end=endOf(close,frame),prev=old.items?.[id]?.[frame];
   if(prev?.end===end){item[frame]=prev;continue}
   if(prev?.end<end)item[frame]=prev;
   tasks.push(async()=>{
    try{
     const data=await get(id,frame,end);
     if(!data||data.end!==end)return;
     // Don't lock in a partial final candle if the exchange has only just closed.
     if(lastClose(Date.parse(end)+22*3600000)===close&&
       (stocks[id].date!==close||Math.abs(data.data.at(-1)[3]/1000-stocks[id].price)>.011))return;
     item[frame]=data
    }catch{}
   })
  }
 }
 async function worker(){while(tasks.length)await tasks.shift()()}
 await Promise.all([worker(),worker(),worker()]);
 return result
}
async function publish(){
 const file=new URL('../chartbook.json',import.meta.url),e=JSON.parse(await readFile(new URL('../edition.json',import.meta.url),'utf8'));
 let old={};
 try{old=JSON.parse(await readFile(file,'utf8'))}catch(err){if(err.code!=='ENOENT')throw err}
 const pack=await collect(e.markets.stocks,e.markets.market.close,old);
 const values=Object.values(pack.items);
 console.log('Wochen / Monate',values.filter(r=>r.w).length,values.filter(r=>r.m).length);
 const body=JSON.stringify(pack);
 if(body.length>1400000||!values.some(r=>r.w))throw Error('Chartdaten unvollständig');
 const tmp=new URL('../chartbook.tmp',import.meta.url);
 await writeFile(tmp,body);await rename(tmp,file)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await publish()
