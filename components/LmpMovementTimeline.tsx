import type {LmpDirectoryMovement} from "@/lib/lmpClubDirectoryData";
import {describeLmpMovement} from "@/lib/lmpMovementPresentation";
import {lmpTransferPresentation,lmpTransferTitle} from "@/lib/movementTransferPresentation";
import {movementPeople,hasUnparsedRosterClauses} from "@/lib/movementPeople";
import {staffRole,staffAction,verifiedStaffAction,type CardData} from "@/lib/movementCardPresentation";
import {verifiedPersonnelEventsForClub,staffEventLabel} from "@/lib/verifiedPersonnelEvents";
import ClubMovementTimeline from "./ClubMovementTimeline";
import {explicitLmpStaff,explicitLmpRights,explicitLmpLoan,verifiedLmpLoanExchange,explicitLmpDraftExchange,explicitLmpReturn,explicitLmpTechnicalNotice,prepareLmpRosterText,canonicalLmpClub} from "@/lib/lmpMovementCardDetails";
type Props={movements:LmpDirectoryMovement[];logo:string|null;sourceUrl:string;clubName:string;gemini?:boolean};
export default function LmpMovementTimeline({movements,logo,sourceUrl,clubName,gemini=false}:Props){
 const slug=sourceUrl.split("/").filter(Boolean).at(-1)??"";
 const verified=verifiedPersonnelEventsForClub("LMP",slug);
 const items:CardData[]=movements.map((item,index)=>{
  const technical=item.sourceKind==="official-appointment"?null:explicitLmpTechnicalNotice(item.description,clubName);
  if(technical)return {key:item.date+"-"+index,league:"LMP",club:clubName,date:item.date,label:"Cuerpo técnico",description:item.description,people:technical.rows,detailRows:technical.rows,nameAliases:technical.unclassifiedNames,partial:technical.unclassifiedNames.length>0,links:[{url:sourceUrl,text:"Consultar registro oficial LMP"}],officialRegister:true};
  const presentation=describeLmpMovement(item.description);
  const isStaff=item.sourceKind==="official-appointment";
  const event=isStaff?verified.find(e=>e.url===item.sourceUrl&&e.person===item.person):undefined;
  const transfer=!isStaff&&!presentation.type.startsWith("Movimientos mixtos")&&presentation.type!=="Cuerpo técnico"?lmpTransferPresentation(item.description):null;
  const title=(transfer?lmpTransferTitle(item.description):null)||presentation.title;
  const staffDetails=explicitLmpStaff(item.description);
  const rosterText=prepareLmpRosterText(item.description);
  const originalPeople=movementPeople(rosterText,{league:"LMP"});
  const playerRows=originalPeople.filter(row=>row.group==="Jugadores");
  const staff=isStaff||presentation.type==="Cuerpo técnico"||staffDetails.hasStaff&&!playerRows.length;
  const verifiedLoan=!staff?verifiedLmpLoanExchange(item.description,item.date,clubName):null;
  const explicitLoan=verifiedLoan??(!staff&&presentation.type==="Traspaso o derechos"?explicitLmpLoan(item.description,clubName):null);
  const explicitDraft=!explicitLoan&&!staff&&presentation.type==="Traspaso o derechos"?explicitLmpDraftExchange(item.description,clubName):null;
  const explicitReturn=!explicitDraft&&!explicitLoan&&!staff?explicitLmpReturn(item.description,item.date,clubName):null;
  const explicitRights=!explicitReturn&&!explicitDraft&&!explicitLoan&&!staff&&presentation.type==="Traspaso o derechos"?explicitLmpRights(item.description,clubName):null;
  const safeFallback=transfer&&canonicalLmpClub(transfer.otherClub)&&canonicalLmpClub(transfer.otherClub)!==clubName&&item.description.startsWith(clubName)?transfer:null;
  const direction=explicitRights?.direction??(safeFallback?(safeFallback.label.includes("CEDIDOS")?"out":"in"):undefined);
  const people=explicitReturn?.rows??(staff?[]:[...playerRows,...(staffDetails.hasStaff?staffDetails.rows:originalPeople.filter(row=>row.group==="Cuerpo técnico"))]);
  const staffPerson=staffDetails.rows.length===1?staffDetails.rows[0]:undefined;
  const label=staff?(event?.kind==="appointment"?"Cuerpo técnico · "+staffEventLabel(event.kind):"Cuerpo técnico"):explicitReturn?(explicitReturn.pool?"Actualización de plantilla":"Traspaso o derechos"):transfer||explicitRights||explicitLoan||explicitDraft?"Traspaso o derechos":presentation.type;
  const links=[{url:isStaff?(item.sourceUrl??sourceUrl):sourceUrl,text:isStaff?"Consultar anuncio oficial LMP":"Consultar registro oficial LMP"}];
  if(verifiedLoan)for(const url of verifiedLoan.sources)if(!links.some(link=>link.url===url))links.push({url,text:"Consultar confirmación oficial"});
  if(explicitReturn?.priorLoan&&!links.some(link=>link.url==="https://www.lmp.mx/rosters/aguilas"))links.push({url:"https://www.lmp.mx/rosters/aguilas",text:"Consultar registro del club de origen"});
  return {key:item.date+"-"+index,league:"LMP",club:clubName,date:item.date,label,title:event?.person??item.person??(staffPerson?.name??(transfer?title:null)),description:item.description,people,player:explicitReturn?.rows[0].name,detailRows:explicitReturn?.pool?explicitReturn.rows:undefined,partial:hasUnparsedRosterClauses(rosterText,{league:"LMP",staff})||(staffDetails.hasStaff&&!staffDetails.complete),links,officialRegister:!isStaff,transferRows:explicitReturn&&!explicitReturn.pool?explicitReturn.rows:explicitDraft?.rows??explicitLoan?.rows??(explicitRights?.rows.length?explicitRights.rows:undefined),
   transfer:staff?undefined:explicitReturn?(explicitReturn.pool?undefined:{direction:explicitReturn.direction,otherClub:explicitReturn.otherClub,heading:explicitReturn.heading}):explicitDraft?{otherClub:explicitDraft.otherClub,heading:explicitDraft.heading,exchange:true,draftSelection:explicitDraft.draftSelection}:explicitLoan?{direction:explicitLoan.direction,otherClub:explicitLoan.otherClub,heading:explicitLoan.heading,exchange:explicitLoan.exchange}:explicitRights?{direction,otherClub:explicitRights.otherClub,heading:explicitRights.exchange?"INTERCAMBIO DE DERECHOS CON":direction==="out"?"DERECHOS CEDIDOS A":"DERECHOS RECIBIDOS DE",exchange:explicitRights.exchange}:safeFallback?{direction,otherClub:canonicalLmpClub(safeFallback.otherClub),heading:safeFallback.label}:presentation.type==="Traspaso o derechos"?{heading:""}:undefined,
   staff:staff?{name:event?.person??item.person??staffPerson?.name??"",role:staffRole(event?.role??staffPerson?.role??item.description),action:event?verifiedStaffAction(event.kind):staffPerson?.action==="Interino"?"interim":staffAction(item.description),source:isStaff?"announcement":"register",official:isStaff?Boolean(event):true}:undefined};
 });
 return items.length?<ClubMovementTimeline items={items} logo={logo} gemini={gemini}/>:<div className="clubDirectoryNotice"><h3>No fue posible consultar movimientos en este momento</h3><p>La fuente oficial no devolvió registros para esta consulta.</p><a href={sourceUrl} target="_blank" rel="noopener noreferrer">Ver movimientos oficiales LMP ↗</a></div>;
}
