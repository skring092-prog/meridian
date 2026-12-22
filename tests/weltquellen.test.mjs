import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weltquellen} from '../job/weltquellen.mjs';
const date=Date.parse('2026-12-22T06:00:00Z');
const fail=()=>new Response('',{status:503});
const event=(time,extra='')=>'BEGIN:VEVENT\nSUMMARY:Consumer Price Index\nDTSTART'+time+'\n'+extra+'END:VEVENT\n';
const ics=rows=>'BEGIN:VCALENDAR\n'+rows+'END:VCALENDAR';
test('Nur amtliche HTTPS-Originale der letzten 72 Stunden, keine doppelten Links',async()=>{
 const row=(time,host='www.boj.or.jp')=>'<item><title>Indicators for Core CPI</title><link>http://'+host+'/en/cpi</link><pubDate>'+time+'</pubDate></item>';
 const now='Tue, 22 Dec 2026 14:00:00 +0900';
 const {items,calendar,gaps}=await weltquellen(date,async (url,options)=>{
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'error');
  return !url.includes('boj.or.jp')?fail():new Response('<rss>'+row(now)+row(now)+row(now,'www.boj.or.jp.example')+row(now,'name@www.boj.or.jp')+row('Tue, 22 Dec 2026 19:00:00 +0900')+row('Fri, 18 Dec 2026 09:00:00 +0900')+'</rss>')
 });
 assert.equal(items.length,1);
 assert.equal(items[0].date,'2026-12-22T05:00:00.000Z');
 assert.equal(items[0].url,'https://www.boj.or.jp/en/cpi');
 assert.equal(items[0].primary,true);
 assert.match(items[0].title,/Kerninflation/);
 assert.equal(calendar.length,0);
 assert.ok(gaps.length>0)
});
test('US-Ostzeit folgt der Sommerzeit, UTC bleibt erhalten und abgesagte Termine fehlen',async()=>{
 for(const [stamp,day,h] of [[date,'20261222','13'],[Date.parse('2026-03-16T00:00:00Z'),'20260316','12']]){
  const body=ics(event(';TZID=US-Eastern:'+day+'T083000')+event(':'+day+'T173000Z')+event(':'+day+'T180000Z','STATUS:CANCELLED\n')+event(':'+day+'T083000'));
  const {calendar}=await weltquellen(stamp,async url=>url.includes('bls.gov')?new Response(body):fail());
  assert.equal(calendar.length,2);
  assert.equal(calendar[0].date.slice(11,16),h+':30');
  assert.equal(calendar[1].date.slice(11,16),'17:30')
 }
});
test('Termine sind keine Marktberichte, selbst nach dem ursprünglich angekündigten Zeitpunkt',async()=>{
 const mock=async url=>url.includes('www.ons.gov.uk')?new Response('<rss><item><title>GDP quarterly national accounts, UK</title><link>https://www.ons.gov.uk/releases/gdp</link><pubDate>Tue, 22 Dec 2026 07:00:00 +0000</pubDate></item></rss>'):fail();
 assert.equal((await weltquellen(date,mock)).calendar.length,1);
 const later=await weltquellen(date+7200000,mock);
 assert.equal(later.items.length+later.calendar.length,0)
});
test('Ausfälle und unzulässige XML-Quellen bleiben sichtbar',async()=>{
 const result=await weltquellen(date,async()=>new Response('<!DOCTYPE fake><rss/>'));
 assert.equal(result.items.length+result.calendar.length,0);
 assert.ok(result.gaps.includes('Bank of Japan nicht abrufbar.'))
})
test('Chinas Statistikportal liefert datierte Hinweise und keine eigenständige Bestätigung',async()=>{
 const cn='<a href="//english.www.gov.cn/archive/statistics/202612/21/content_WS0123ab.html">China industrial output</a>';
 const {items}=await weltquellen(date,async url=>url.includes('english.www.gov.cn')?new Response(cn):fail());
 assert.equal(items.length,1);
 assert.equal(items[0].primary,false);
 assert.equal(items[0].dateOnly,true);
 assert.equal(items[0].region,'China')
});
