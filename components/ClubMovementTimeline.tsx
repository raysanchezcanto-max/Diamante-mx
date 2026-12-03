import type {CardData} from "@/lib/movementCardPresentation";
import {projectMovementCards,movementCatalog} from "@/lib/movementCardPresentation";
import {movementCardFilterGroups} from "@/lib/movementHistoryFilters";
import MovementHistoryFilters from "./MovementHistoryFilters";
import ClubMovementCard from "./ClubMovementCard";
export default function ClubMovementTimeline({items,logo,gemini=true}:{items:CardData[];logo:string|null;gemini?:boolean}){
 const cards=projectMovementCards(items);
 if(!cards.length)return <div className="clubDirectoryNotice"><p>No hay movimientos oficiales disponibles para esta consulta.</p></div>;
 return <MovementHistoryFilters items={cards.map(item=>({date:item.date,label:item.label,typeIds:item.typeIds,search:[item.title,item.player,item.description,item.transfer?.otherClub,...(item.badges??[]),...(item.people??[]).map(p=>p.name)].filter(Boolean).join(" "),groups:movementCardFilterGroups(item),card:<ClubMovementCard key={item.key} item={item} logo={logo} gemini={gemini}/>}))} catalog={movementCatalog[items[0].league]}/>;
}
