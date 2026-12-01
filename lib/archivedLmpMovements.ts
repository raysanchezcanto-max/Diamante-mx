import captured from "../data/lmp-movement-archive.json" with { type: "json" };
/** Explicit snapshots recovered from previously rendered official LMP records.
 * Not an exhaustive archive, and not a statement of current roster status.
 */
export type ArchivedLmpMovement={date:string;description:string};
const ARCHIVE:Readonly<Record<string,readonly ArchivedLmpMovement[]>>={
 caneros:[{
  date:"2025-12-18",
  description:"El club de beisbol Cañeros de Los Mochis realiza los siguientes movimientos: a partir de esta fecha inactivamos al lanzador derecho Yahir Gámez quien consentimos podrá ser activado a partir del día 19 de diciembre, y toma su lugar en la plantilla de activos el lanzador zurdo Juan Pablo López. A partir de esta fecha, damos de baja como manager al Sr. Félix Fermín y ocupa su lugar de manera interina, el Sr. Chris Coste.",
 }],
};
export function archivedLmpMovements(slug:string|undefined):readonly ArchivedLmpMovement[]{
 const saved:Readonly<Record<string,readonly ArchivedLmpMovement[]>>=captured.clubs;
 return slug?mergeLmpRosterHistory(saved[slug]??[],ARCHIVE[slug]??[]):[];
}
export function mergeLmpRosterHistory<T extends ArchivedLmpMovement>(recent:readonly T[],archived:readonly T[]):T[]{
 const seen=new Set<string>();
 return [...recent,...archived].filter(item=>{
  const key=item.date+"|"+item.description.normalize("NFC").replace(/\s+/g," ").trim();
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).sort((a,b)=>b.date.localeCompare(a.date));
}
