// Generated from Meridian’s shared local calculation modules.
const ret=(a,n)=>(a.at(-1)/a.at(-1-n)-1)*100,mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
'use strict';
// Meridian V01 · kennzahlen
function stats(a){
 let change=a.slice(1).map((v,i)=>Math.log(v/a[i])),last=change.slice(-20),avg=mean(last),vol=Math.sqrt(last.reduce((s,x)=>s+(x-avg)**2,0)/(last.length-1)*252)*100;
 let peak=0,dd=0;for(let p of a){peak=Math.max(peak,p);dd=Math.min(dd,(p/peak-1)*100)}
 const moves=a.slice(1).map((p,i)=>p-a[i]),smooth=v=>v.slice(14).reduce((s,c)=>(13*s+c)/14,mean(v.slice(0,14))),g=smooth(moves.map(v=>Math.max(0,v))),l=smooth(moves.map(v=>Math.max(0,-v))),prior=a.slice(-21,-1);
 return {vol,dd,rsi:g+l?100*g/(g+l):50,ma:n=>a.length>=n?mean(a.slice(-n)):null,low:Math.min(...prior),high:Math.max(...prior),month:ret(a,20),loss:(a.at(-1)/peak-1)*100}
}

export function tradeStudy(s){
 if(!s||s.stale||s.offline||!/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(s.url)||!Array.isArray(s.rows)||s.rows.length<21)return null;
 const a=s.rows;
 for(let i=0;i<a.length;i++){
  if(!Array.isArray(a[i]))return null;
  const [day,p,h,l]=a[i];
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return null;
  if([p,h,l].some(n=>!(Number.isFinite(n)&&n>0))||l>p||h<p||(i>0&&day<=a[i-1][0]))return null;
  if(i>=a.length-20&&Date.parse(day)-Date.parse(a[i-1][0])>7*86400000)return null
 }
 const prices=a.map(r=>r[1]),s20=a.slice(-21,-1),price=prices.at(-1),sma=mean(s20.map(r=>r[1]));
 const atr=mean(s20.slice(-14).map((r,i)=>{
  const prior=s20[i+5][1];return Math.max(r[2]-r[3],Math.abs(r[2]-prior),Math.abs(r[3]-prior))
 }));
 const breakout=Math.max(...s20.map(r=>r[2])),floor=Math.min(...s20.map(r=>r[3]));
 const low=Math.max(floor,sma-atr*.5),high=Math.min(breakout,sma+atr*.5),stop=floor-atr*.25;
 if(!(atr>0&&low<high&&high<breakout&&stop>0&&stop<low))return null;
 const vol=s20.map(r=>r[4]),today=a.at(-1)[4];
 const volume=[...vol,today].every(v=>Number.isFinite(v)&&v>0)?today/mean(vol):null;
 const m=stats(prices),ma50=m.ma(50),ma200=m.ma(200);
 const above=volume===null?'Über 20-Tage-Hoch · Volumen offen':volume>=1.2?'Ausbruch mit Volumen':'Ausbruch ohne Volumenbestätigung';
 const state=price<stop?'Unter der technischen Grenze':price<low?'Erholung abwarten':price<=high?'In der Prüfzone':price>breakout?above:'Oberhalb der Prüfzone';
 return {price,low,high,stop,breakout,atr,sma,volume,m,ma50,ma200,state,short:a.length<50,relative:Number.isFinite(s.benchmark)?m.month-s.benchmark:null}
}
