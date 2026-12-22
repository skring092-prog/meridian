// Input stays in the job. No intraday or incomplete weeks, no forward-looking pivot before confirmation.
const ms=86400000,day=t=>new Date(t).toISOString().slice(0,10);
const pos=n=>Number.isFinite(n)&&n>0;
const round=n=>+n.toFixed(3);
export function weekly(rows,lastClose){
 const close=rows.at(-1)?.[0],parts=new Map();
 for(const [date,p,h,l,,o] of rows.slice(-540)){
  const ts=Date.parse(date),wd=new Date(ts).getUTCDay();
  if(wd===0||wd===6)return null;
  const fri=day(ts+(5-wd)*ms);
  if(!parts.has(fri))parts.set(fri,[]);
  parts.get(fri).push([date,o,h,l,p])
 }
 const w=[];
 for(const [fri,list] of parts){
  const end=Date.parse(fri)+22*3600000;
  if(lastClose(end)>close)continue;
  const expected=[];
  for(let i=4;i>=0;i--)if(lastClose(end-ms*i)===day(end-ms*i))expected.push(day(end-ms*i));
  if(list.length!==expected.length||list.some(([date,o,h,l,c],i)=>date!==expected[i]||![o,h,l,c].every(pos)||Math.min(o,c)<l-.01||Math.max(o,c)>h+.01)){
   w.length=0;continue
  }
  if(w.length&&(Date.parse(fri)-Date.parse(w.at(-1)[0])>10*ms||list[0][1]/w.at(-1)[4]>1.45||list[0][1]/w.at(-1)[4]<1/1.45))w.length=0;
  if(list.some((r,i)=>i&&Math.max(r[1]/list[i-1][4],list[i-1][4]/r[1])>1.45)){w.length=0;continue}
  w.push([list.at(-1)[0],list[0][1],Math.max(...list.map(r=>r[2])),Math.min(...list.map(r=>r[3])),list.at(-1)[4]])
 }
 if(!w.length||Date.parse(close)-Date.parse(w.at(-1)[0])>7*ms)return null;
 const bars=w.slice(-52).map(([d,...v])=>[d,...v.map(round)]);
 return {bars,zones:supports(bars)}
}
export function supports(bars){
 if(bars.length<26)return [];
 const ranges=bars.map(([,o,h,l])=>(h-l)/o).sort((a,b)=>a-b);
 const width=Math.min(.04,.3*ranges[Math.floor(bars.length/2)]);
 if(!(width>0))return [];
 const pivots=[];
 for(let i=2;i<bars.length-2;i++){
  const low=bars[i][3];
  if([-2,-1,1,2].every(j=>low<bars[i+j][3]))pivots.push(i)
 }
 const found=[];
 for(let k=0;k<pivots.length;k++)for(let j=k+1;j<pivots.length;j++){
  const first=pivots[k],last=pivots[j];
  if(last-first<4)continue;
  const center=(bars[first][3]+bars[last][3])/2,lo=round(center*(1-width)),hi=round(center*(1+width));
  if(bars.slice(first).some(r=>r[4]<lo))continue;
  const touches=[];
  for(const i of pivots){
   if(i<first||i-(touches.at(-1)??-4)<4)continue;
   if(bars[i][3]>=lo&&bars[i][3]<=hi&&Math.max(bars[i+1][4],bars[i+2][4])>hi)touches.push(i)
  }
  if(!touches.includes(first)||!touches.includes(last))continue;
  found.push({lo,hi,tests:touches.map(i=>bars[i][0])})
 }
 const unique=[];
 for(const z of found.sort((a,b)=>b.tests.length-a.tests.length||b.tests.at(-1).localeCompare(a.tests.at(-1)))){
  if(!unique.some(q=>q.hi>=z.lo&&q.lo<=z.hi))unique.push(z)
 }
 return unique.sort((a,b)=>b.hi-a.hi).slice(0,2)
}
