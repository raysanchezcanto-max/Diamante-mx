import lmp from "@/data/lmp-movement-archive.json";
import lmb from "@/data/lmb-movement-archive.json";
import mlb from "@/data/mlb-movement-archive.json";
type Snapshot={clubs:Record<string,readonly unknown[]>;lastSuccessfulCapture?:string|null};
export default function MovementHistoryStatus({league}:{league:"LMP"|"LMB"|"MLB"}){
 const archive:Snapshot=league==="LMP"?lmp:league==="LMB"?lmb:mlb;
 const count=Object.values(archive.clubs).reduce((n,rows)=>n+rows.length,0);
 const teams=Object.values(archive.clubs).filter(rows=>rows.length>0).length;
 const last=archive.lastSuccessfulCapture;
 const date=last&&Number.isFinite(Date.parse(last))?new Intl.DateTimeFormat("es-MX",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Merida"}).format(new Date(last)):null;
 return <aside className="clubDirectoryNotice" aria-label={"Historial acumulativo "+league} style={{margin:"12px 0",textAlign:"left"}}>
  <strong>Historial acumulativo · {league}</strong>
  <p>{count} registros archivados · {teams} equipos con archivo</p>
  <p>Última captura guardada: {date??"Sin fecha registrada"}. {league==="LMP"?"Captura diaria configurada; primera ejecución por verificar.":"Captura periódica pendiente."}</p>
  <small>Los registros visibles pueden incluir movimientos recientes todavía no archivados. La fecha de captura no equivale a la fecha de una transacción.</small>
 </aside>;
}
