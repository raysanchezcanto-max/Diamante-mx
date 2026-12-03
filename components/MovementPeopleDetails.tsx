import {movementPeople,hasUnparsedRosterClauses} from "@/lib/movementPeople";
import styles from "./MovementPeopleDetails.module.css";
type Props=Parameters<typeof movementPeople>[1]&{description:string;gemini?:boolean;title?:string|null;explicitRows?:ReturnType<typeof movementPeople>;transferView?:boolean;draftSelection?:{label:string;detail?:string;direction:"in"|"out"}};
export default function MovementPeopleDetails({description,title,explicitRows,transferView=false,draftSelection,...options}:Props){
 const rows=explicitRows??movementPeople(description,options);
 const partial=!transferView&&hasUnparsedRosterClauses(description,options);
 // The shared card owns the visible statement for transfers; do not repeat it here.
 if(transferView&&!rows.length)return null;
 return <div className={"movementPeopleDetails "+styles.content}>
 {!rows.length?<>{title&&title.trim()!==description.trim()&&<h3>{title}</h3>}<p>{description}</p></>:<>
 {(["Jugadores","Cuerpo técnico"] as const).map(group=>{
  const rank=(action:string)=>/^(Baja|Inactivación|Derechos cedidos|Derechos de preferencia cedidos|Cedido|Devuelto|LIBERACIÓN REGISTRADA)/.test(action)?0:/^(Activación|Derechos recibidos|Derechos de preferencia recibidos|Recibido)/.test(action)?1:2;
  const members=rows.filter(row=>row.group===group).sort((a,b)=>rank(a.action)-rank(b.action)||a.action.localeCompare(b.action,"es"));return members.length?<section key={group} aria-label={group} className={styles.group}>
  <div className={styles.heading}>{group}</div>
  {members.map(row=><div key={row.name+row.action} className={styles.row} data-movement-person={row.name} data-movement-action={row.action}>
   <span className={styles.person}><strong>{row.name}</strong>{row.role&&<small>{row.role}</small>}</span>
   <small className={styles.action} data-tone={rank(row.action)===0?"out":rank(row.action)===1?"in":"neutral"}>{row.action}</small>
  </div>)}</section>:null;
 })}
 {transferView&&draftSelection&&<section aria-label="Selección del Draft" className={styles.group}>
  <div className={styles.heading}>Selección del Draft</div>
  <div className={styles.row} data-movement-draft-selection={draftSelection.label}>
   <span className={styles.person}><strong>{draftSelection.label}</strong>{draftSelection.detail&&<small>{draftSelection.detail}</small>}</span>
   <small className={styles.action} data-tone={draftSelection.direction}>{draftSelection.direction==="out"?"Selección cedida":"Selección recibida"}</small>
  </div>
 </section>}
 {!transferView&&(partial?<div className={styles.original}><small>Comunicado completo · desglose parcial</small><p>{description}</p></div>:<details className={styles.original}><summary>Ver comunicado completo</summary><p>{description}</p></details>)}
 </>}
 </div>;
}
