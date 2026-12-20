// Öffentliche Pressehinweise. Die feste Auswahl kennt weder Geräte noch Depots.
// https://stocksscores.com/posts/46/ – nur die Rubrik fundamental.companyNews.
// Die Überschrift dient zur Themenwahl. Weder sie noch der Artikeltext, das Bild,
// die API-Bewertung oder die Weiterleitungsziele werden in die Ausgabe kopiert.
import {createHash} from 'node:crypto';

const companies={
 GOOGL:['Alphabet',/\b(?:alphabet|google|googl|waymo|deepmind|youtube)\b/i],
 ANT:['Anthropic',/\b(?:anthropic|claude)\b/i],
 NET:['Cloudflare',/\bcloudflare\b/i],
 MSFT:['Microsoft',/\b(?:microsoft|msft|azure|copilot)\b/i],
 AAPL:['Apple',/\b(?:apple|aapl|iphones?)\b/i],
 AMZN:['Amazon',/\b(?:amazon|amzn|aws)\b/i],
 NVDA:['Nvidia',/\b(?:nvidia|nvda)\b/i],
 META:['Meta',/\b(?:meta|whatsapp|instagram|facebook)\b/i],
 TSLA:['Tesla',/\b(?:tesla|tsla)\b/i],
 AMD:['AMD',/\b(?:amd|advanced micro devices)\b/i],
 ORCL:['Oracle',/\b(?:oracle|orcl)\b/i],
 MU:['Micron',/\bmicron\b/i],
 INTC:['Intel',/\b(?:intel|intc)\b/i],
 PLTR:['Palantir',/\b(?:palantir|pltr)\b/i]
};
const symbols=Object.keys(companies);
const related={UBER:/\buber\b/i,NFLX:/\bnetflix\b/i,ARM:/\barm holdings\b/i,IBM:/\bibm\b/i};
const known=[...symbols,...Object.keys(related)];
// Jeweils ein enges Thema, eine neutrale Inhaltsangabe und eine offene Prüffrage.
// Ein Börsenkürzel im Feed allein ist kein Nachweis eines Unternehmensbezugs.
const topics={
 GOOGL:[
  [/\bwaymo\b.*\b(?:new york|nyc)\b|\b(?:new york|nyc)\b.*\bwaymo\b/i,'Waymo in New York','Der Beitrag behandelt Waymos Pläne für Robotaxis in New York.','Welche Genehmigungen liegen für Fahrten mit zahlenden Gästen vor?'],
  [/\bwaymo\b.*\buber\b|\buber\b.*\bwaymo\b/i,'Waymo und Uber','Der Beitrag vergleicht die Rolle von Waymo und Uber im Geschäft mit Fahrdiensten.','Welche Fahrten vermittelt Uber für Waymo und welche bucht der Kunde direkt?'],
  [/\bwaymo\b/i,'Waymos Fahrdienst','Im Mittelpunkt steht die Rolle von Waymo im Markt für autonome Fahrten.','Wie viele bezahlte Fahrten sind je Fahrzeug möglich?'],
  [/\bdeepmind\b.*\bsafety\b/i,'KI-Sicherheit bei DeepMind','Der Beitrag greift die Diskussion über Sicherheitsrisiken bei der KI-Entwicklung auf.','Welche Prüfungen verlangt DeepMind vor der Freigabe neuer Modelle?'],
  [/\byoutube\b/i,'Wettbewerb im Videogeschäft','Der Beitrag ordnet YouTube im Geschäft mit Onlinevideos ein.','Wie entwickeln sich Sehdauer und Werbeerlöse je Nutzer?'],
  [/\bgemini\b|\bdeepmind\b/i,'KI bei Google','Der Beitrag greift die Arbeit an Googles KI-Modellen auf.','Welche Funktionen nutzen Kunden regelmäßig gegen Bezahlung?'],
  [/\bgoogle cloud\b/i,'Google Cloud','Im Fokus steht das Geschäft mit Cloud-Diensten von Google.','Wie entwickeln sich Auftragsbestand und operative Marge?'],
  [/\bsearch\b/i,'Wandel der Onlinesuche','Der Bericht behandelt die Rolle von Google als Ausgangspunkt für Suchanfragen.','Wie verändern KI-Antworten die Zahl bezahlter Klicks?'],
  [/\b(?:ads?|advertising)\b/i,'Onlinewerbung','Das Thema ist Googles Werbegeschäft.','Wie entwickeln sich Klickpreise und Werbeerlöse?']
 ],
 ANT:[
  [/nasdaq[- ]?100/i,'Aufnahme in den Nasdaq 100','Der Beitrag behandelt eine Aufnahme von Anthropic in den Nasdaq 100.','Welchen Stichtag nennt der Indexanbieter für die Umstellung?'],
  [/\b(?:google|amazon|alphabet)\b.*\b(?:stake|own|hold|investment|invests?|shares?)\b|\bstake in anthropic\b/i,'Eigentümerstruktur','Im Mittelpunkt steht die Beteiligung anderer Unternehmen an Anthropic.','Welcher Anteil ist durch aktuelle Unternehmensberichte belegt?'],
  [/\b(?:biology|biological)\b.*\bgrants?\b/i,'Fördermittel für Biologie','Der Bericht behandelt ein Förderprogramm von Anthropic für die biologische Forschung.','Welche Mittel sind bereits vergeben?'],
  [/\b(?:robotics|robots?)\b/i,'KI für Robotik','Es geht um den Einsatz von Anthropics KI in der Robotik.','Welche Anwendungen reichen über Pilotversuche hinaus?'],
  [/\b(?:enterprise|businesses|corporate|ai spend)\b/i,'KI-Budgets von Unternehmen','Der Beitrag fragt nach der Rolle von Anthropic bei den KI-Ausgaben von Unternehmen.','Wie viele Firmen haben bereits verbindliche Verträge geschlossen?'],
  [/\bclaude\b.*\bbenchmark\b/i,'Claude im Leistungsvergleich','Der Beitrag vergleicht Claude mit anderen KI-Modellen in einem Leistungstest.','Wer hat die Aufgaben ausgewählt und wie praxisnah sind sie?'],
  [/quick write/i,'Schreibfunktion für Claude','Der Beitrag greift eine neue Schreibhilfe in Claude auf.','Welche Kunden können die Funktion bereits ausprobieren?'],
  [/\bclaude\b/i,'Einsatz von Claude','Der Beitrag beschäftigt sich mit Anthropics KI-Modell Claude.','Wie verändern sich Nutzungskosten und Erlöse je Kunde?']
 ],
 NET:[
  [/\b(?:ai|openai)\b.*\b(?:deal|contract|agreement)\b|\b(?:deal|contract|agreement)\b.*\b(?:ai|openai)\b/i,'Vertragsgeschäft mit KI-Kunden','Der Bericht behandelt einen möglichen Vertrag im KI-Geschäft von Cloudflare.','Welche Mindestabnahme und welche Laufzeit nennt Cloudflare selbst?'],
  [/\b(?:encryption|quantum|digital locks|cryptography)\b/i,'Schutz von Verbindungen','Es geht um neue Verfahren zum Schutz von Netzwerkverbindungen.','Welche Kunden setzen die Verfahren bereits im Betrieb ein?'],
  [/\b(?:outage|disruption|downtime)\b/i,'Verfügbarkeit des Netzwerks','Der Bericht greift eine mögliche Störung bei Cloudflare auf.','Was bestätigt der Statusbericht zu Dauer und betroffenen Diensten?'],
  [/\b(?:cybersecurity|ddos|security|bot traffic)\b/i,'Sicherheit im Netz','Thema sind Sicherheitsdienste von Cloudflare.','Welche Schutzfunktionen buchen Kunden zusätzlich?']
 ],
 MSFT:[
  [/national grid|uk data cent(?:er|re)/i,'Britische Rechenzentren','Der Bericht behandelt die Bedingungen für Microsofts Rechenzentren in Großbritannien.','Welche Regeln gelten für den Anschluss ans Stromnetz?'],
  [/\b(?:power plant|electricity|nuclear|power deal)\b/i,'Stromversorgung','Im Fokus steht die Energieversorgung von Microsofts Standorten.','Ab wann ist die benötigte Leistung vertraglich gesichert?'],
  [/\b(?:quantum.safe|post.quantum|encryption)\b/i,'Neue Verschlüsselung','Es geht um Microsofts Zeitplan für den Wechsel der Verschlüsselung.','Welche Fristen betreffen bestehende Unternehmenskunden?'],
  [/\bazure\b/i,'Azure','Der Beitrag behandelt Microsofts Cloud-Plattform Azure.','Welcher Teil des Wachstums entfällt auf KI-Dienste?'],
  [/\bcopilot\b.*paid seats/i,'Bezahlte Copilot-Zugänge','Der Bericht behandelt die Entwicklung der kostenpflichtigen Copilot-Lizenzen.','Wie unterscheiden sich die Zahlen zu aktiven Nutzern und verkauften Lizenzen?'],
  [/\bcopilot\b/i,'Copilot im Arbeitsalltag','Im Mittelpunkt steht der KI-Assistent von Microsoft.','Wie viele Nutzer wechseln in kostenpflichtige Tarife?']
 ],
 AAPL:[
  [/\b(?:apple services|services revenue|app store)\b/i,'Apples Dienstegeschäft','Das Thema sind Erlöse mit digitalen Diensten von Apple.','Welchen Anteil haben wiederkehrende Abos?'],
  [/\biphones?\b.*\b(?:claim|settlement)\b/i,'Mögliche Ansprüche von iPhone-Besitzern','Der Beitrag behandelt mögliche Zahlungen an Käufer bestimmter iPhones.','Welche Modelle, Regionen und Fristen nennt die offizielle Mitteilung?'],
  [/\biphone\b.*\bupgrade\b/i,'Wechsel zum neuen iPhone','Der Beitrag fragt, ob die neue iPhone-Generation mehr Kunden zum Gerätewechsel bewegt.','Welche Hinweise liefern die Verkaufszahlen zum Anteil der Wechselkunden?'],
  [/\b(?:iphone|iphones)\b/i,'iPhone','Der Beitrag dreht sich um Apples Smartphonegeschäft.','Wie entwickeln sich Absatz und Verkaufspreis je Gerät?'],
  [/\b(?:siri|apple intelligence)\b/i,'KI auf Apple-Geräten','Es geht um Apples KI-Funktionen für Endkunden.','Welche Funktionen sind bereits in welchen Märkten verfügbar?']
 ],
 AMZN:[
  [/\b(?:nuclear|reactors?)\b/i,'Pläne für Kernenergie','Der Beitrag behandelt Pläne zur Versorgung von Amazon mit Kernenergie.','Wann könnten die Anlagen Strom liefern und zu welchen Kosten?'],
  [/\b(?:nyc|new york)\b.*\bdeliver(?:y|ies)\b/i,'Zustellung in New York','Es geht um Regeln und Kosten für Amazons Lieferungen in New York.','Welche Gebühren ändern sich tatsächlich für Kunden und Händler?'],
  [/\baws\b|amazon web services/i,'AWS','Im Fokus steht Amazons Cloud-Geschäft.','Wie entwickeln sich Auslastung und Marge von AWS?']
 ],
 NVDA:[
  [/\bai capex\b/i,'Investitionen in KI-Hardware','Der Bericht fragt, was die Ausgaben für KI-Infrastruktur für Nvidia bedeuten.','Wie viel der geplanten Ausgaben entfällt auf Nvidia-Chips?'],
  [/\b(?:export|exports|ban|licenses?|restrictions?)\b/i,'Handelsbeschränkungen für Chips','Der Beitrag behandelt mögliche Einschränkungen beim Vertrieb von Nvidia-Chips.','Für welche Produkte sind Genehmigungen erforderlich?'],
  [/pricing power|gross margin|\bmargins?\b/i,'Preise und Margen','Im Fokus steht Nvidias Spielraum bei der Preisgestaltung.','Wie entwickelt sich die Bruttomarge mit der nächsten Chipgeneration?'],
  [/\b(?:rubin|blackwell|geforce)\b/i,'Chipgenerationen','Der Bericht befasst sich mit Nvidias Prozessoren.','Welche Liefertermine und Stückzahlen bestätigt der Hersteller?']
 ],
 META:[
  [/\bwhatsapp\b.*\b(?:probe|investigation|antitrust)\b|\b(?:probe|investigation|antitrust)\b.*\bwhatsapp\b/i,'Prüfung von WhatsApp','Es geht um eine mögliche behördliche Prüfung von WhatsApp.','Welche Vorgaben betreffen den Zugang anderer Anbieter?'],
  [/\b(?:power|gas) plants?\b/i,'Kraftwerkspläne','Der Beitrag befasst sich mit Kraftwerksplänen zur Stromversorgung von Meta.','Welche Standorte und Liefermengen sind verbindlich vereinbart?'],
  [/\b(?:glasses|eyewear)\b/i,'Datenbrillen','Der Bericht vergleicht Metas Position im Markt für vernetzte Brillen.','Wie viele Geräte verkauft Meta an Endkunden?'],
  [/\b(?:video|reels)\b/i,'Videoangebote','Im Mittelpunkt stehen Metas Videofunktionen.','Wie verändert sich die Nutzungsdauer der Videoangebote?']
 ],
 TSLA:[
  [/self.driving|\bfsd\b/i,'Fahrassistenz','Der Bericht behandelt Teslas Software für automatisiertes Fahren.','Welche Funktionen sind zugelassen und wann müssen Fahrer eingreifen?'],
  [/\brobotaxis?\b/i,'Robotaxis','Im Fokus steht Teslas Geschäft mit autonomen Fahrten.','Wie viele Fahrzeuge sind ohne Begleitpersonal im Einsatz?'],
  [/\b(?:deliveries|registrations)\b/i,'Auslieferungen','Es geht um Absatzdaten für Tesla-Fahrzeuge.','Wie unterscheiden sich Auslieferungen und Neuzulassungen nach Region?']
 ],
 AMD:[
  [/\bopenai\b/i,'Beziehung zu OpenAI','Der Beitrag bringt AMD mit den Plänen von OpenAI in Verbindung.','Welche Bestellungen sind bereits vertraglich vereinbart?'],
  [/\b(?:ai chips?|gpu|instinct|epyc)\b/i,'Hochleistungsprozessoren','Der Bericht behandelt AMDs Stellung im Geschäft mit Hochleistungsprozessoren.','Wie entwickelt sich der Marktanteil bei Serverkunden?']
 ],
 ORCL:[
  [/\bjupiter\b.*\b(?:late|delay|delayed)\b/i,'Zeitplan für Projekt Jupiter','Der Beitrag berichtet über eine mögliche Verzögerung beim Bau der Pipeline für Projekt Jupiter.','Welche Termine bestätigen Oracle und die beteiligten Versorger?'],
  [/\bjupiter\b.*\bapproval\b/i,'Genehmigungen für Projekt Jupiter','Es geht um eine mögliche Genehmigung der Pipeline für Oracles Projekt Jupiter.','Welche Auflagen und weiteren Genehmigungen stehen noch aus?'],
  [/\bjupiter\b/i,'Projekt Jupiter','Es geht um die Infrastruktur für Oracles Rechenzentrumsprojekt Jupiter.','Welche Bauabschnitte bestimmen den Starttermin?'],
  [/\b(?:flaw|vulnerability|oracle24shell)\b/i,'Sicherheitsmeldung','Der Beitrag thematisiert eine mögliche Sicherheitslücke in Oracle-Software.','Welche Versionen nennt der Hersteller in seinem Hinweis?']
 ],
 MU:[
  [/\bcapex\b.*\b(?:cuts?|trim|reduction)\b/i,'Mögliche Investitionskürzung','Im Zentrum steht die Frage, ob Micron weniger investieren will als bisher geplant.','Welche Ausgaben verschiebt das Unternehmen und welche streicht es?'],
  [/\b(?:nand|dram|hbm)\b/i,'Speicherchips','Der Bericht behandelt den Markt für Microns Speicherbausteine.','Welche Speichertypen treiben Absatz und Marge?'],
  [/\b(?:supply|shortage)\b/i,'Lieferkapazität','Es geht um die Verfügbarkeit von Speicherchips bei Micron.','Welcher Teil der Produktion ist bereits vertraglich gebunden?']
 ],
 INTC:[
  [/\bserver/i,'Serverprozessoren','Das Thema ist die Nachfrage nach Intels Chips für Server.','Wie entwickelt sich der Umsatz mit Rechenzentren?'],
  [/\b(?:foundry|fabs?|18a)\b/i,'Chipfertigung','Der Beitrag behandelt Intels Fertigungsgeschäft.','Welcher Teil der Kapazität entfällt auf externe Aufträge?']
 ],
 PLTR:[
  [/\bpentagon\b.*\b(?:prize|challenge)\b/i,'Wettbewerb des Pentagon','Der Beitrag befasst sich mit Palantirs Teilnahme an einem Wettbewerb des US-Verteidigungsministeriums.','Folgt auf den Wettbewerb ein finanzierter Auftrag?'],
  [/\b(?:pentagon|defen[cs]e|army|government)\b/i,'Behördengeschäft','Im Fokus steht Palantirs Geschäft mit öffentlichen Auftraggebern.','Welche Mittel sind freigegeben und welche nur vorgesehen?'],
  [/\b(?:pricing power|customers?|commercial)\b/i,'Kundengeschäft','Es geht um die Nachfrage nach Palantirs Software.','Wie viel wächst der Umsatz mit bestehenden Kunden?']
 ]
};
const common=[
 [/\b(?:capex|capital spending|capital expenditure)\b/i,'Investitionsbudget','Der Bericht behandelt die geplanten Investitionsausgaben.','Wie hoch ist der Mittelabfluss im Verhältnis zum operativen Cashflow?'],
 [/\b(?:quarterly results|earnings report|revenue growth|guidance|q[1-4] earnings)\b/i,'Quartalszahlen und Ausblick','Es geht um Geschäftszahlen oder die Erwartungen an das nächste Quartal.','Welche Prognose nennt das Unternehmen selbst?'],
 [/\b(?:antitrust|lawsuit)\b/i,'Rechtliche Fragen','Der Beitrag greift rechtliche Fragen zum Geschäft des Unternehmens auf.','Welcher Verfahrensstand ist durch Behörden oder Gerichte bestätigt?']
];
const WEEK=7*86400000;
const urlOK=u=>typeof u==='string'&&/^https:\/\/api\.stocksscores\.com\/api\/news\/out\/[0-9a-f]{64}$/.test(u);
const sourceOK=s=>typeof s==='string'&&/^[A-Za-z][A-Za-z0-9 .&-]{1,39}$/.test(s);
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
const iso=n=>new Date(n).toISOString();
const byDate=(a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.key.localeCompare(b.key);

function makeRow(ids,topic,source,url,publishedAt,fetchedAt){
 const [,name,summary,hint]=topic;
 const title=companies[ids[0]][0]+' · '+name,docId='press:'+hash(url);
 const version=hash(JSON.stringify([title,summary,hint,source,ids]));
 return {provider:'press',access:'Automatischer Pressehinweis',source,title,summary,hint,ids,url,publishedAt,fetchedAt,docId,version,key:docId+'@'+version}
}
function classify(item,id,now){
 const {headline:t,url,source,datetime}=item||{};
 if(!urlOK(url)||!sourceOK(source)||!Number.isSafeInteger(datetime)||datetime*1000>now||datetime*1000<now-WEEK)return;
 if(typeof t!=='string'||t.length>450||/[<>\u0000-\u001f]/.test(t)||!companies[id][1].test(t))return;
 if(/\b(?:rumou?rs?|predictions?|predicts?|winner|vs[.]?|week in review|stocks? to buy|price target|take profits|time to buy|should you buy|no.brainer|top picks?|better buy|better ai stock|technical analysis|hand over fist)\b/i.test(t))return;
 const ids=symbols.filter(k=>companies[k][1].test(t)).sort((a,b)=>t.search(companies[a][1])-t.search(companies[b][1]));
 // Bei mehreren Firmen nur Themen mit eindeutiger Zuordnung übernehmen.
 if(ids.length>3)return;
 const topic=topics[id].find(([rx])=>rx.test(t))||(ids.length===1&&t.search(companies[id][1])<10&&common.find(([rx])=>rx.test(t)));
 if(!topic)return;
 const other=Object.keys(related).filter(k=>related[k].test(t));
 const row=makeRow([id,...ids.filter(k=>k!==id),...other].slice(0,4),topic,source,url,iso(datetime*1000),iso(now));
 return {row,headline:t.toLowerCase().replace(/[^a-z0-9]+/g,''),priority:ids.indexOf(id)}
}
async function load(id,now,request){
 const res=await request('https://api.stocksscores.com/api/analysis/news?symbol='+id,{
  signal:AbortSignal.timeout(12000),redirect:'error',credentials:'omit',headers:{Accept:'application/json'}});
 const max=1500000;
 if(!res.ok||!res.body||Number(res.headers.get('content-length'))>max)throw Error('Quelle fehlt');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 for await(const part of res.body){
  if((bytes+=part.byteLength)>max)throw Error('Größenlimit');
  text+=decoder.decode(part,{stream:true})
 }
 const data=JSON.parse(text+decoder.decode()),items=data?.fundamental?.companyNews;
 if(data?.symbol!==id||!Array.isArray(items)||!items.length||items.length>1000)throw Error('Ungültiger Feed');
 return items.map(x=>classify(x,id,now)).filter(Boolean)
}
function cached(row,now,failed){
 const ids=row?.ids;
 if(!Array.isArray(ids)||!failed.includes(ids[0])||ids.length>4||!ids.every(id=>known.includes(id)))return;
 if(!urlOK(row.url)||!sourceOK(row.source)||row.provider!=='press')return;
 const p=Date.parse(row.publishedAt),f=Date.parse(row.fetchedAt);
 if(!(now-WEEK<=p&&p<=f&&f<=now))return;
 const id=ids[0],topic=[...topics[id],...common].find(([,title])=>companies[id][0]+' · '+title===row.title);
 if(!topic)return;
 const clean=makeRow(ids,topic,row.source,row.url,iso(p),iso(f));
 if(clean.key===row.key)return {...clean,stale:true}
}
function select(entries){
 const urls=new Set(),titles=new Set(),headlines=new Set(),groups=new Map();
 for(const {row,headline} of entries.sort((a,b)=>Number(!!a.row.stale)-Number(!!b.row.stale)||
  b.row.publishedAt.localeCompare(a.row.publishedAt)||a.priority-b.priority||byDate(a.row,b.row))){
  if(urls.has(row.url)||(headline&&headlines.has(headline)))continue;
  urls.add(row.url);
  if(headline)headlines.add(headline);
  // Pro Firma und Thema erscheint nur der neueste Hinweis der Woche.
  if(titles.has(row.title))continue;
  titles.add(row.title);
  const id=row.ids[0];
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row)
 }
 const out=[];
 // Kleine Firmen behalten Platz, auch wenn zu anderen viele Beiträge vorliegen.
 for(let round=0;round<6;round++)out.push(...[...groups.values()].map(g=>g[round]).filter(Boolean).sort(byDate));
 return out.slice(0,50).sort(byDate)
}
export async function pressReview(now=Date.now(),previous={},request=fetch){
 now=Number(now);
 if(!Number.isFinite(now))throw TypeError('Ungültiger Stichtag');
 const queue=[...symbols],entries=[],failed=[];
 async function next(){
  while(queue.length){
   const id=queue.shift();
   try{entries.push(...await load(id,now,request))}catch{failed.push(id)}
  }
 }
 await Promise.all([next(),next(),next()]);
 if(failed.length&&Array.isArray(previous?.rows)){
  for(const old of previous.rows.slice(0,50)){
   const row=cached(old,now,failed);
   if(row)entries.push({row,priority:0})
  }
 }
 const rows=select(entries);
 if(failed.length===symbols.length)return {rows,fetchedAt:rows.map(r=>r.fetchedAt).sort().at(-1)||null,attemptedAt:iso(now),error:'Presseabruf fehlgeschlagen'};
 return {rows,fetchedAt:iso(now),...(failed.length?{partial:failed.sort()}:{})}
}
