import {movementDescription,movementNames,movementTextParts,type CardData} from "@/lib/movementCardPresentation";
import cardStyles from "./ClubMovementCard.module.css";
import MovementPeopleDetails from "./MovementPeopleDetails";
import {movementPeople} from "@/lib/movementPeople";
import MovementCounterpartLogo from "./MovementCounterpartLogo";
const dateLabel=(date:string)=>new Intl.DateTimeFormat("es-MX",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"}).format(new Date(date+"T12:00:00Z"));
export default function ClubMovementCard({item,logo,gemini=true}:{item:CardData;logo:string|null;gemini?:boolean}){
 const transfer=item.transfer;
 const transferOptions={league:item.league,player:item.player,label:item.league==="MLB"?"Intercambio":item.label,direction:transfer?.exchange?undefined:transfer?.direction};
 const transferRows=transfer?(item.transferRows??movementPeople(item.description,transferOptions)):[];
 const description=movementDescription(transfer?{...item,description:item.description.trim()===item.label.trim()?"":item.description,people:[...(item.people??[]),...transferRows]}:item);
 const statementNames=[...movementNames(item),...transferRows.map(row=>row.name)];
 const badges=item.badges??[item.label];
 const direction=transfer?.direction==="received"?"in":transfer?.direction==="sent"?"out":transfer?.direction;
 return <article className="clubMovementItem" data-movement-kind={item.label} data-movement-types={(item.typeIds??[]).join(" ")}>
  <div className="clubMovementDate"><span>{dateLabel(item.date)}</span><span className={cardStyles.badges}>{badges.map(badge=><span key={badge} className="clubMovementType">{badge}</span>)}</span></div>
  <div className="clubMovementBody">
   {logo&&<img src={logo} alt="" width={53} height={53}/>}
   <div style={{flex:1,minWidth:0}}>
    <div className={"movementPeopleDetails "+cardStyles.statement}><p>{movementTextParts(description,statementNames).map((part,i)=>part.bold?<strong key={i}>{part.text}</strong>:part.text)}</p>{!transfer&&item.registrationDate&&<p>Registrado oficialmente en la {item.league} el {dateLabel(item.registrationDate)}.</p>}</div>
    {transfer&&<MovementPeopleDetails {...transferOptions} description={description} gemini={gemini} explicitRows={transferRows} transferView draftSelection={transfer.draftSelection}/>}
    {!transfer&&item.detailRows?.length?<MovementPeopleDetails {...transferOptions} description={description} gemini={gemini} explicitRows={item.detailRows} transferView/>:null}
    {transfer?.otherClub&&<div className="clubMovementDirection" data-direction={transfer.exchange?undefined:direction}>
     <span>{gemini&&!transfer.exchange&&direction?(direction==="out"?"→ ":"← "):""}{transfer.heading}</span>
     {gemini&&<MovementCounterpartLogo league={item.league} name={transfer.otherClub}/>}
     <strong>{transfer.otherClub}</strong>
    </div>}
    {item.links.map(link=><a className={cardStyles.source} key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.text.replace(/[↗🔗\uFE0E\uFE0F]+/gu,"").trim()} <span aria-hidden="true" className={cardStyles.arrow}>{"\u2197\uFE0E"}</span></a>)}
   </div>
  </div>
 </article>;
}
