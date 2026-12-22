import {test} from 'node:test';
import assert from 'node:assert/strict';
import {horizon} from '../job/aktien.mjs';
const days=Array.from({length:290},(_,i)=>[new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),100+i]);
test('Langfristbild endet am selben Fünf-Tage-Mittel und liefert höchstens 51 Stichproben',()=>{
 const line=horizon(days);
 assert.equal(line.length,51);
 assert.deepEqual(line.at(-1),[days.at(-1)[0],387]);
 assert.deepEqual(line.at(-2),[days.at(-6)[0],382]);
 assert.deepEqual(horizon(days.slice(-22)),[])
});
test('Keine Linie über Sprünge, falsche Chronologie oder fehlende Handelswochen',()=>{
 for(const bad of [[days[100][0],5],[days[90][0],200],[days[100][0],NaN]]){
  const copy=days.slice();copy[100]=bad;assert.deepEqual(horizon(copy),[])
 }
 assert.deepEqual(horizon(days.slice(0,100).concat(days.slice(110))),[])
});
