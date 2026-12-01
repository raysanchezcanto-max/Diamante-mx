import {movementPeople} from "@/lib/movementPeople";
import MovementGeminiDetails from "./MovementGeminiDetails";
type Props=Parameters<typeof movementPeople>[1]&{description:string;gemini?:boolean};
export default function MovementPeopleDetails({description,gemini=false,...options}:Props){
 const rows=movementPeople(description,options);
 if(!rows.length)return gemini?<MovementGeminiDetails text={description}/>:<p>{description}</p>;
 return <div className="movementPeopleDetails">
 {(["Jugadores","Cuerpo técnico"] as const).map(group=>{
  const rank=(action:string)=>/^(Baja|Inactivación|Derechos cedidos|Cedido)/.test(action)?0:/^(Activación|Derechos recibidos|Recibido)/.test(action)?1:2;
  const members=rows.filter(row=>row.group===group).sort((a,b)=>rank(a.action)-rank(b.action)||a.action.localeCompare(b.action,"es"));return members.length?<section key={group} aria-label={group} style={{margin:"8px 0 12px"}}>
  <div style={{fontSize:10,fontWeight:800,letterSpacing:".06em",color:"var(--muted)",textTransform:"uppercase",marginBottom:5}}>{group}</div>
  {members.map(row=><div key={row.name+row.action} style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:8,padding:"5px 0",flexWrap:"wrap",borderBottom:"1px solid var(--line)"}}>
   <span><strong>{row.name}</strong>{row.role&&<small style={{display:"block",color:"var(--muted)"}}>{row.role}</small>}</span>
   <small style={{fontWeight:700,color:/^(Baja|Inactivación|Derechos cedidos|Cedido)/.test(row.action)?"var(--danger)":/^(Activación|Derechos recibidos|Recibido)/.test(row.action)?"var(--accent)":"var(--muted)"}}>{row.action}</small>
  </div>)}</section>:null;
 })}
 <details><summary style={{cursor:"pointer",fontSize:12,color:"var(--muted)"}}>Ver comunicado completo</summary><p>{description}</p></details>
 </div>;
}
