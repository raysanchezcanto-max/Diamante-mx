export type MovementGroup = "players" | "staff" | "unknown";
export type MovementFilterItem = { date:string; label:string; typeIds?:string[]; search:string; groups:MovementGroup[] };
export type MovementFilter = {query:string; year:string; label:string; group:string; order:"recent"|"oldest"};
export const defaultMovementFilter:MovementFilter = {query:"",year:"",label:"",group:"",order:"recent"};

export function normalizeMovementSearch(value:string):string {
 return value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]+/gu," ").trim();
}

export function movementFilterGroups(league:"MLB"|"LMB"|"LMP",label:string,staff=false,player?:string|null):MovementGroup[] {
 const category=normalizeMovementSearch(label);
 if(staff)return ["staff"];
 if(category.startsWith("movimientos mixtos"))return ["players","staff"];
 if(category.startsWith("cuerpo tecnico"))return ["staff"];
 if(player?.trim())return ["players"];
 // Use only existing displayed classifications, never infer a person or a transaction.
 if(/^(?:altas y bajas|activacion|inactivacion|alta de lista|alta y activacion|baja de lista|baja de plantilla|desactivacion de plantilla|lista de lesionados|academia de novatos|traspaso o derechos|contratacion|intercambio|agencia libre|seleccion de contrato|llamado al equipo|asignacion definitiva|liberacion registrada|incorporacion|anuncio del club regreso de jugador)(?:$| )/.test(category))return ["players"];
 return ["unknown"];
}
export function filterMovementRows<T extends MovementFilterItem>(items:readonly T[],filter:MovementFilter):T[] {
 const tokens=normalizeMovementSearch(filter.query).split(" ").filter(Boolean);
 const matches=items.filter(item=>{
  if(filter.year&&item.date.slice(0,4)!==filter.year)return false;
  if(filter.label&&!(item.typeIds??[item.label]).includes(filter.label))return false;
  if(filter.group&&!item.groups.some(group=>group===filter.group))return false;
  const haystack=normalizeMovementSearch(item.search+" "+item.label+" "+item.date);
  return tokens.every(token=>haystack.includes(token));
 });
 // Preserve order within a date; never mutate source arrays or drop duplicates by ID.
 return matches.sort((a,b)=>filter.order==="oldest"?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
}

/** Explicit LMB coaching-staff rights are not a mixed player/staff bulletin. */
export function movementCardFilterGroups(item:{league:"MLB"|"LMB"|"LMP";label:string;typeIds?:string[];staff?:unknown;player?:string|null;transferRows?:readonly {group:string}[]}):MovementGroup[]{
 if(item.league==="LMB"&&item.typeIds?.includes("trade")&&item.typeIds.includes("staff")&&item.transferRows?.length&&item.transferRows.every(row=>row.group==="Cuerpo técnico"))return ["staff"];
 if(item.typeIds?.includes("staff")&&item.typeIds.length>1)return ["players","staff"];
 return movementFilterGroups(item.league,item.label,Boolean(item.staff)||item.typeIds?.includes("staff"),item.player);
}
