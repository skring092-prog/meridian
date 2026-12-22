import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weekly,supports} from '../job/wochen.mjs';
import {lastClose} from '../job/kurse.mjs';
const date=n=>new Date(Date.UTC(2026,0,n)).toISOString().slice(0,10);
const bars=Array.from({length:32},(_,i)=>[date(2+i*7),106,111,[6,13,28].includes(i)?100:105,108]);
test('Zwei Folgewochen, mindestens 26 Wochen Historie, keine Einzelreaktion oder gebrochene Zone',()=>{
 assert.equal(supports(bars.slice(0,24)).length,0);
 assert.equal(supports(bars.slice(0,30))[0].tests.length,2);
 assert.equal(supports(bars)[0].tests.length,3);
 const broken=structuredClone(bars);broken.at(-1)[4]=90;
 assert.deepEqual(supports(broken),[]);
 const once=structuredClone(bars);once[13][3]=once[28][3]=105;
 assert.deepEqual(supports(once),[])
});
test('Nur abgeschlossene Handelswochen, Feiertag, keine fehlende oder erfundene Eröffnung',()=>{
 const rows=[16,17,18,19,23].map(n=>['2026-02-'+n,101,110,91,5,100]);
 assert.deepEqual(weekly(rows,lastClose),null);
 rows.splice(4,0,['2026-02-20',105,114,92,5,102]);
 assert.equal(weekly(rows,lastClose),null);
 rows.shift();
 assert.deepEqual(weekly(rows,lastClose).bars,[['2026-02-20',100,114,91,105]]);
 rows[0][5]=undefined;assert.equal(weekly(rows,lastClose),null)
});
