#!/usr/bin/env node
"use strict";
// Regression guard: a developer should not be able to reintroduce one-off
// capacity / venue / season KPIs where a stadium opening year belongs.
const fs=require("node:fs");
const assert=require("node:assert/strict");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const files=[
 "components/LmbClubEditorialHistory.tsx",
 "components/AlgodonerosHistory.tsx",
 "components/LmpAlgodonerosEditorialHistory.tsx",
 "components/LmpNaranjerosEditorialHistory.tsx",
 "components/LmpAguilasEditorialHistory.tsx",
 "components/LmpTomaterosEditorialHistory.tsx",
 "components/LmpYaquisEditorialHistory.tsx",
 "components/LmpCanerosEditorialHistory.tsx",
 "components/LmpVenadosEditorialHistory.tsx",
 "components/LmpJaguaresEditorialHistory.tsx",
 "components/LmpCharrosEditorialHistory.tsx",
 "components/LmpMayosEditorialHistory.tsx",
 "components/LmpDirectoryClubProfile.tsx"
];
let n=0;
const shared=read("components/ClubHistoryFacts.tsx");
for(const phrase of ["DEBUT HISTÓRICO {league}","CAMPEONATOS {league}","APERTURA DEL ESTADIO","AÑO DE INAUGURACIÓN","Año por verificar"]){
 assert(shared.includes(phrase),"Missing master wording: "+phrase);n++;
}
for(const p of files){
 const s=read(p);
 for(const label of ["ClubHistoryMetrics","ClubHistoryStadiumYear"]){
  assert(s.includes("<"+label),p+" is not using "+label);n++;
 }
 for(const obsolete of ['className="clubHistoryStats"','className="clubHistoryStadiumMark"']){
  assert(!s.includes(obsolete),p+" has duplicate one-off markup: "+obsolete);n++;
 }
}
const copy=read("lib/clubProfileCopy.ts");
for(const heading of ["EL PALMARÉS","Línea del tiempo","Figuras históricas del club","Inmortales vinculados al club","LA CASA DEL EQUIPO","FUENTES HISTÓRICAS","DEL BÉISBOL MEXICANO AL DIAMANTE INTERNACIONAL"]){
 assert(copy.includes(heading),"Missing shared copy: "+heading);n++;
}
const contract=read("CLUB_PROFILE_STANDARD.md");
assert(contract.includes("APERTURA DEL ESTADIO")&&contract.includes("AÑO DE INAUGURACIÓN"),"Design contract missing");n++;
// All profile summaries share copy and show the record before the calendar.
const pages=[
 "app/equipos/lmb/[slug]/page.tsx",
 "app/equipos/lmp/algodoneros/page.tsx",
 "components/LmpDirectoryClubProfile.tsx"
];
for(const p of pages){
 const text=read(p);
 const required=[
   "COPY.summary.calendarKicker",
   "COPY.summary.calendarTitle",
   "COPY.summary.recordTitle",
   "COPY.summary.newsTitle",
   "COPY.summary.videosKicker",
   "COPY.summary.videosTitle",
   "COPY.summary.headlineTitle",
   "COPY.roster.title",
   "COPY.movements.kicker",
   "COPY.movements.title"
 ];
 for(const symbol of required){
  assert(text.includes(symbol),p+" missing shared section copy: "+symbol);n++;
 }
 const calendar=text.indexOf("clubCalendarPanel");
 const record=text.indexOf("clubRecordPanel");
 assert(calendar>=0 && record>=0,p+" must include both calendar and standings record");n++;
 assert(record<calendar,p+" must show standings record before calendar");n++;
}
const special=read("app/equipos/lmb/algodoneros/page.tsx");
for(const symbol of ["COPY.summary.calendarKicker","COPY.summary.calendarTitle","COPY.summary.recordTitle","COPY.summary.newsTitle","COPY.summary.videosKicker","COPY.summary.videosTitle","COPY.summary.headlineTitle","COPY.roster.title","COPY.movements.kicker","COPY.movements.title"]){
 assert(special.includes(symbol),"Union Laguna bespoke page must use "+symbol);n++;
}
assert(special.indexOf("clubRecordPanel")<special.indexOf("clubCalendarPanel"),"Union Laguna must show standings record before calendar");n++;
const mlbSummary=read("app/equipos/mlb/[id]/page.tsx");
assert(mlbSummary.indexOf("clubRecordPanel")<mlbSummary.indexOf("clubCalendarPanel"),"MLB must show standings record before calendar");n++;
const specialMlb=read("components/AlgodonerosGrandesLigas.tsx");
for(const symbol of ["COPY.mlb.kicker","COPY.mlb.title","COPY.mlb.intro","COPY.mlb.minorKicker","COPY.mlb.minorTitle"]){
 assert(specialMlb.includes(symbol),"Union Laguna MLB page must use "+symbol);n++;
}
const lexicon=read("lib/clubProfileCopy.ts");
for(const phrase of ["Próximos juegos","Actualidad del equipo","Videos destacados","Balance del equipo","Movimientos de ","Jugadores de "]){
 assert(lexicon.includes(phrase),"missing common label "+phrase);n++;
}


// LMP histories must keep the same editorial section names and the same
// factual widgets, including new teams that have not won a championship.
for(const p of files.filter(p=>p.startsWith("components/Lmp")&&p.endsWith("EditorialHistory.tsx"))){
 const s=read(p);
 for(const symbol of ["COPY.history.recordTitle", "COPY.history.timelineTitle", "COPY.history.figuresTitle", "COPY.history.hallTitle", "COPY.history.sourcesKicker", "COPY.history.figuresNote"]){
  assert(s.includes(symbol),p+" must use shared History wording: "+symbol);n++;
 }
 for(const section of ["clubHistoryChampions","clubHistoryTimeline","clubHistoryLegends","clubHistoryHall","clubHistoryOrigins","clubHistorySources"]){
  assert(s.includes(section),p+" missing history section "+section);n++;
 }
}

console.log("OK "+n+" club profile standard checks (History + shared headings and Summary order).");

// A news article feed is not a transactions feed. All 10 Pacific teams must
// share the same official LMP movements API and the same visual timeline.
const movementData=read("lib/lmpClubDirectoryData.ts");
assert(movementData.includes("/teams/${id}/movements?limit=50"),"LMP must use the official team transactions API");n++;
assert(!movementData.includes("getLmpDirectoryNews(club.id)"),"LMP transactions must not be inferred from club news");n++;
const movementComponent=read("components/LmpMovementTimeline.tsx");
const {describeLmpMovement}=require("../lib/lmpMovementPresentation.ts");
const {lmbMovementPlayerTitle}=require("../lib/lmbMovementPresentation.ts");
const {mlbTransferPresentation,lmpTransferPresentation,lmpTransferTitle}=require("../lib/movementTransferPresentation.ts");
for(const [before,after] of [
 ["Derechos recibidos: Richard Reyes Martínez","Richard Reyes Martínez"],
 ["Alta y activación: Ricardo Alejandro Chapa Garza","Ricardo Alejandro Chapa Garza"],
 ["Alta de Jesús Antonio Hernández Villegas","Jesús Antonio Hernández Villegas"],
 ["Dos lanzadores cedidos a Leones","Dos lanzadores cedidos a Leones"]
]){
 assert(lmbMovementPlayerTitle(before)===after,"LMB player-first movement title: "+before);n++;
}
assert(mlbTransferPresentation("Intercambio","Boston intercambió a Juan García con New York Yankees a cambio de dinero.")?.otherClub==="New York Yankees","MLB verified trade counterpart");n++;
assert(mlbTransferPresentation("Intercambio","Boston registró un intercambio relacionado con Juan García.")===null,"MLB unknown counterparty must remain hidden");n++;
assert(lmpTransferPresentation("Naranjeros ceden los derechos de Gabriel Gutiérrez a Yaquis de Obregón, recibiendo a cambio un turno.")?.otherClub==="Yaquis de Obregón","LMP verified destination");n++;
assert(lmpTransferTitle("Naranjeros ceden los derechos de Gabriel Gutiérrez a Yaquis de Obregón.")==="Gabriel Gutiérrez","LMP transfer title displays player only");n++;
const lmbSource=read("lib/lmbMovements.ts");
const lmbPage=read("app/equipos/lmb/[slug]/page.tsx");
assert(lmbSource.includes("normalizedClub(transfer[1]) === destination")&&lmbSource.includes("normalizedClub(transfer[3]) === origin"),"LMB reciprocal rights must be detected in both directions");n++;
assert(lmbSource.includes("exchange: transfer.exchange")&&lmbPage.includes("<ClubMovementTimeline")&&read("lib/lmbMovementCards.ts").includes("INTERCAMBIO DE DERECHOS CON")&&read("components/ClubMovementCard.tsx").includes("data-direction={transfer.exchange?undefined:direction}"),"LMB reciprocal rights use a neutral counterpart strip");n++;
assert(!lmbSource.includes("words.slice(0, 35)"),"LMB official descriptions must not be silently shortened to 35 words");n++;
const samples=[
 ["Naranjeros informa la activación de Raúl Barrón y Omar Muñoz. Desactivando a Ángel Camacho.","Altas y bajas","Raúl Barrón y Omar Muñoz"],
 ["Cañeros informa la activación de Luis Roberto Urías, desactivando a Jayson Bass.","Altas y bajas","Luis Roberto Urías"],
 ["El equipo desactiva a Juan Pérez.","Baja de plantilla","Juan Pérez"],
 ["El club anuncia la firma de Pedro Pérez.","Contratación",""],
 ["El club informa ajustes administrativos sin detalle.","Actualización de plantilla",""]
];
for(const [description,type,title] of samples){
 const actual=describeLmpMovement(description);
 assert(actual.type===type&&actual.title===title,"LMP movement title/category regression: "+description);n++;
}
assert(movementComponent.includes("<ClubMovementTimeline")&&read("components/ClubMovementTimeline.tsx").includes("<MovementHistoryFilters items=")&&read("components/MovementHistoryFilters.tsx").includes('className="clubMovementsTimeline"'),"Shared LMP movement timeline must retain its layout inside the filter component");n++;
for(const label of ["clubMovementItem","clubMovementDate","clubMovementBody","describeLmpMovement"]){
 assert((movementComponent+read("components/ClubMovementCard.tsx")).includes(label),"Shared LMP movement design missing "+label);n++;
}
assert(read("components/LmpDirectoryClubProfile.tsx").includes("<LmpMovementTimeline"),"The nine directory profiles must use the shared timeline");n++;
assert(movementComponent.includes("const title=(transfer?lmpTransferTitle(item.description):null)||presentation.title"),"LMP transfer headings must fall back to a verified player title");n++;
const guasave=read("app/equipos/lmp/algodoneros/page.tsx");
assert(guasave.includes("<LmpMovementTimeline")&&guasave.includes("getLmpDirectoryMovements(5482)"),"Algodoneros must use the same live LMP transaction source");n++;
assert(read("app/equipos/lmp/[slug]/page.tsx").includes("getLmpDirectoryMovements(club.id)"),"Every LMP directory club must fetch its own transactions");n++;
console.log("OK "+(n-240)+" additional LMP official movements source + visual consistency checks.");
