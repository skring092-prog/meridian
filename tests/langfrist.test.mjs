import test from 'node:test';
import assert from 'node:assert/strict';
import {collect,normalize,endOf} from '../job/langfrist.mjs';
test('Schließt laufende Perioden aus, berücksichtigt US-Feiertage',()=>{
 assert.equal(endOf('2026-12-21','w'),'2026-12-18');
 assert.equal(endOf('2026-12-24','w'),'2026-12-25');
 assert.equal(endOf('2026-11-30','m'),'2026-11-30');
 assert.equal(endOf('2026-12-21','m'),'2026-11-30')
});
const x={symbol:'MSFT','1wk':{timestamp:['2026-11-30','2026-12-07','2026-12-14','2026-12-21'].map(d=>Date.parse(d)/1000),high:[111,116,122,130],low:[98,100,107,112],open:[100,103,112,127],close:[102,114,120,128],volume:[0,2000,4000,8000]}};
test('Kerzen mit relativem Volumen, ohne offene Woche und ohne Lücken',()=>{
 const r=normalize(x,'MSFT','w','2026-12-18');
 assert.equal(r.data.length,3);
 assert.deepEqual(r.data[2],[112000,122000,107000,120000,1000]);
 assert.equal(r.data[1][4],500);assert.equal(r.data[0][4],0);
 assert.equal(normalize(x,'META','w','2026-12-18'),null);
 const bad=structuredClone(x);bad['1wk'].high[1]=100;
 assert.equal(normalize(bad,'MSFT','w','2026-12-18'),null)
});
test('Keine fiktiven Kurse bei Ausfall und kein doppelter Abruf gleicher Perioden',async()=>{
 const source={MSFT:{date:'2026-12-18',price:120,source:'StocksScores'}};
 const a=await collect(source,'2026-12-18',{},async(...args)=>normalize(x,...args));
 assert.equal(a.items.MSFT.w.data.length,3);
 const got=[];
 const b=await collect(source,'2026-12-21',a,async(_,p)=>{got.push(p);throw Error()});
 assert.deepEqual(got,['m']);assert.deepEqual(a,b);
 source.MSFT.price=12;
 assert.deepEqual((await collect(source,'2026-12-18',{},async(...args)=>normalize(x,...args))).items.MSFT,{})
})
