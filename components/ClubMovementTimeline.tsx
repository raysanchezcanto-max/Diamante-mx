import type {CardData} from "@/lib/movementCardPresentation";
import {projectMovementCards} from "@/lib/movementCardPresentation";
import {movementFilterGroups} from "@/lib/movementHistoryFilters";
import MovementHistoryFilters from "./MovementHistoryFilters";
import ClubMovementCard from "./ClubMovementCard";
export default function ClubMovementTimeline({items,logo,gemini=true}:{items:CardData[];logo:string|null;gemini?:boolean}){
 const cards=projectMovementCards(items);
 if(!cards.length)return <div className="clubDirectoryNotice"><p>No hay movimientos oficiales disponibles para esta consulta.</p></div>;
 return <MovementHistoryFilters items={cards.map(item=>({date:item.date,label:item.label,search:[item.title,item.player,item.description,item.transfer?.otherClub].filter(Boolean).join(" "),groups:movementFilterGroups(item.league,item.label,Boolean(item.staff),item.player),card:<ClubMovementCard key={item.key} item={item} logo={logo} gemini={gemini}/>}))}/>;
}
