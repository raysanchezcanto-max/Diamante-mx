import type {LmpDirectoryMovement} from "@/lib/lmpClubDirectoryData";
import {describeLmpMovement} from "@/lib/lmpMovementPresentation";
import {lmpTransferPresentation,lmpTransferTitle} from "@/lib/movementTransferPresentation";
import {movementPeople,hasUnparsedRosterClauses} from "@/lib/movementPeople";
import {staffRole,staffAction,verifiedStaffAction,type CardData} from "@/lib/movementCardPresentation";
import {verifiedPersonnelEventsForClub,staffEventLabel} from "@/lib/verifiedPersonnelEvents";
import ClubMovementTimeline from "./ClubMovementTimeline";
type Props={movements:LmpDirectoryMovement[];logo:string|null;sourceUrl:string;clubName:string;gemini?:boolean};
export default function LmpMovementTimeline({movements,logo,sourceUrl,clubName,gemini=false}:Props){
 const slug=sourceUrl.split("/").filter(Boolean).at(-1)??"";
 const verified=verifiedPersonnelEventsForClub("LMP",slug);
 const items:CardData[]=movements.map((item,index)=>{
  const presentation=describeLmpMovement(item.description);
  const isStaff=item.sourceKind==="official-appointment";
  const event=isStaff?verified.find(e=>e.url===item.sourceUrl&&e.person===item.person):undefined;
  const transfer=!isStaff&&!presentation.type.startsWith("Movimientos mixtos")&&presentation.type!=="Cuerpo técnico"?lmpTransferPresentation(item.description):null;
  const title=(transfer?lmpTransferTitle(item.description):null)||presentation.title;
  const staff=isStaff||presentation.type==="Cuerpo técnico";
  const direction=transfer?(transfer.label.includes("CEDIDOS")?"out":"in"):undefined;
  const people=movementPeople(item.description,{league:"LMP",staff,direction});
  const label=staff?(event?.kind==="appointment"?"Cuerpo técnico · "+staffEventLabel(event.kind):"Cuerpo técnico"):transfer?"Traspaso o derechos":presentation.type;
  const links=[{url:isStaff?(item.sourceUrl??sourceUrl):sourceUrl,text:isStaff?"Consultar anuncio oficial LMP":"Consultar registro oficial LMP"}];
  return {key:item.date+"-"+index,league:"LMP",club:clubName,date:item.date,label,title:event?.person??item.person??(transfer?title:null),description:item.description,people,partial:hasUnparsedRosterClauses(item.description,{league:"LMP",staff}),links,
   transfer:transfer?{direction,otherClub:transfer.otherClub,heading:transfer.label}:presentation.type==="Traspaso o derechos"?{heading:""}:undefined,
   staff:staff?{name:event?.person??item.person??"",role:staffRole(event?.role??item.description),action:event?verifiedStaffAction(event.kind):staffAction(item.description),source:isStaff?"announcement":"register",official:isStaff?Boolean(event):true}:undefined};
 });
 return items.length?<ClubMovementTimeline items={items} logo={logo} gemini={gemini}/>:<div className="clubDirectoryNotice"><h3>No fue posible consultar movimientos en este momento</h3><p>La fuente oficial no devolvió registros para esta consulta.</p><a href={sourceUrl} target="_blank" rel="noopener noreferrer">Ver movimientos oficiales LMP ↗</a></div>;
}
