import type {CardData} from "@/lib/movementCardPresentation";
import MovementPeopleDetails from "./MovementPeopleDetails";
import MovementCounterpartLogo from "./MovementCounterpartLogo";
import styles from "./MovementPeopleDetails.module.css";
const dateLabel=(date:string)=>new Intl.DateTimeFormat("es-MX",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"}).format(new Date(date+"T12:00:00Z"));
export default function ClubMovementCard({item,logo,gemini=true}:{item:CardData;logo:string|null;gemini?:boolean}){
 const transfer=item.transfer;
 const description=item.description.trim()||[item.title,item.label].filter(Boolean).join(" · ");
 const direction=transfer?.direction==="received"?"in":transfer?.direction==="sent"?"out":transfer?.direction;
 return <article className="clubMovementItem" data-movement-kind={item.label}>
  <div className="clubMovementDate"><span>{dateLabel(item.date)}</span><span className="clubMovementType">{item.label}</span></div>
  <div className="clubMovementBody">
   {logo&&<img src={logo} alt="" width={53} height={53}/>}
   <div style={{flex:1,minWidth:0}}>
    {transfer?<MovementPeopleDetails league={item.league} title={item.title} description={description} player={item.player} label={item.league==="MLB"?"Intercambio":item.label} direction={transfer.exchange?undefined:transfer.direction} gemini={gemini} explicitRows={item.transferRows} transferView/>:<div className={"movementPeopleDetails "+styles.content}>{item.title&&item.title.trim()!==description&&<h3>{item.title}</h3>}<p>{description}</p>{item.registrationDate&&<p>Registrado oficialmente en la {item.league} el {dateLabel(item.registrationDate)}.</p>}</div>}
    {transfer?.otherClub&&<div className="clubMovementDirection" data-direction={transfer.exchange?undefined:direction}>
     <span>{gemini&&!transfer.exchange&&direction?(direction==="out"?"→ ":"← "):""}{transfer.heading}</span>
     {gemini&&<MovementCounterpartLogo league={item.league} name={transfer.otherClub}/>}
     <strong>{transfer.otherClub}</strong>
    </div>}
    {item.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.text} ↗</a>)}
   </div>
  </div>
 </article>;
}
