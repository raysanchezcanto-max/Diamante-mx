import type {ClubMovement} from "./lmbMovements";
import type {CardData} from "./movementCardPresentation";
import {staffRole,staffAction,verifiedStaffAction} from "./movementCardPresentation";
import {movementPeople,hasUnparsedRosterClauses} from "./movementPeople";
import {lmbMovementPlayerTitle,recoverLmbDefinitiveRights,recoverLmbMultipleRights,recoverLmbAbbreviatedRights,recoverLmbSeasonLoan,recoverLmbLoanRecall,recoverLmbMixedLoanRights,recoverLmbStaffRights,recoverLmbInjuredListLabel,recoverLmbRemainingRights} from "./lmbMovementPresentation";
import {findLmbClubByName,getLmbClub} from "./lmbClubs";
import {verifiedPersonnelEventsForClub} from "./verifiedPersonnelEvents";
import {verifiedTransferNewsForMovement} from "./verifiedLmbTransferNews";
export function lmbMovementCards(items:readonly ClubMovement[],club:string,slug:string):CardData[]{
 const verified=verifiedPersonnelEventsForClub("LMB",slug);
 return items.map((item,index)=>{
  const title=lmbMovementPlayerTitle(item.title),description=item.description;
  const announcement=item.sourceKind==="official-appointment"?verified.find(e=>e.url===item.url&&e.person===title):undefined;
  const register=/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-/.test(item.url);
  const isStaff=Boolean(announcement)||item.sourceKind==="official-appointment"||/^Cuerpo técnico/i.test(item.type);
  const staffTransfer=recoverLmbStaffRights(item,slug,findLmbClubByName);
  const recovered=staffTransfer??(!isStaff?(recoverLmbDefinitiveRights(item,slug,findLmbClubByName)??recoverLmbMultipleRights(item,slug,findLmbClubByName)??recoverLmbAbbreviatedRights(item,slug,findLmbClubByName,getLmbClub)??recoverLmbSeasonLoan(item,slug,findLmbClubByName)??recoverLmbLoanRecall(item,slug,findLmbClubByName)??recoverLmbMixedLoanRights(item,slug,findLmbClubByName)??(!movementPeople(description,{league:"LMB",direction:item.exchange?undefined:item.direction}).length?recoverLmbRemainingRights(item,slug,findLmbClubByName):undefined)):undefined);
  const direction=recovered?.transfer.direction??(item.exchange?undefined:item.direction);
  const correctedListLabel=recoverLmbInjuredListLabel(item);
  const transfer=correctedListLabel?undefined:recovered?.transfer??(item.direction||/traspaso o derechos|cesi[oó]n de derechos/i.test(item.type)?{direction,otherClub:item.otherClub,heading:item.exchange?"INTERCAMBIO DE DERECHOS CON":direction==="out"?"DERECHOS CEDIDOS A":direction==="in"?"DERECHOS RECIBIDOS DE":"",exchange:item.exchange}:undefined);
  const links=[{url:item.url,text:announcement?"Consultar anuncio oficial LMB":"Consultar comunicado LMB"}];
  const news=verifiedTransferNewsForMovement(slug,item);if(news)links.push({url:news,text:"Noticia relacionada"});
  return {key:item.url+"-"+index,league:"LMB",club,date:item.date,label:staffTransfer?"Cuerpo técnico":isStaff?(announcement?.kind==="appointment"?"Cuerpo técnico · Nombramiento oficial":"Cuerpo técnico"):transfer?"Traspaso o derechos":correctedListLabel??item.type,title,description,links,transfer,officialRegister:register,
   people:recovered?.rows??movementPeople(description,{league:"LMB",direction,staff:isStaff}),transferRows:recovered?.rows,partial:hasUnparsedRosterClauses(description,{league:"LMB",staff:isStaff}),
   staff:isStaff&&!staffTransfer?{name:announcement?.person??title,role:staffRole(announcement?.role??description),action:announcement?verifiedStaffAction(announcement.kind):staffAction(description),source:announcement?"announcement":"register",official:Boolean(announcement)||register}:undefined};
 });
}
