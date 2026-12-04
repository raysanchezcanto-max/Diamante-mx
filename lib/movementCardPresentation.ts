// Display projection only: do not write these derived cards to the history archive.
export type League="MLB"|"LMB"|"LMP";
export type PersonRow={name:string;role:string;action:string;group:"Jugadores"|"Cuerpo técnico"};
export type StaffIdentity={name:string;role:string;action:string;source:"announcement"|"register";official:boolean};
export type CardData={key:string;league:League;club:string;date:string;label:string;title?:string|null;description:string;player?:string|null;people?:PersonRow[];partial?:boolean;officialRegister?:boolean;transferRows?:PersonRow[];detailRows?:PersonRow[];links:{url:string;text:string}[];transfer?:{direction?:"in"|"out"|"received"|"sent";otherClub?:string|null;heading:string;exchange?:boolean;draftSelection?:{label:string;detail?:string;direction:"in"|"out"}};staff?:StaffIdentity;registrationDate?:string;typeIds?:string[];badges?:string[];nameAliases?:string[]};
const norm=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const words=(s:string)=>norm(s).split(" ").filter(Boolean);
const unique=(xs:string[])=>[...new Set(xs.filter(Boolean))];
export const listNames=(xs:string[])=>xs.length<2?(xs[0]??""):xs.slice(0,-1).join(", ")+" y "+xs.at(-1);
export const shortNames=(xs:string[])=>xs.length>3?xs.slice(0,3).join(", ")+" y "+(xs.length-3)+" más":listNames(xs);
export function staffRole(text:string):string{
 const n=norm(text);
 const specific=n.match(/\b(?:coach|entrenador) de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca)\b/)?.[0];
 if(specific)return specific.replace(/^entrenador/,"coach");
 const roles=unique((n.match(/\b(?:manager|coach|entrenador|entrenadores|trainer|traductor|sabermetrico|batboy|clubby)\b/g)??[]).map(x=>/^entrenador/.test(x)?"coach":x));
 return roles.length===1?roles[0]:"";
}
export function staffAction(text:string):string{
 const n=norm(text);
 if(/\b(?:baja|despidio|destitu|renuncia|salida|cesa)/.test(n))return "departure";
 if(/\binterin/.test(n))return "interim";
 if(/\b(?:ratific|continuidad)/.test(n))return "ratification";
 if(/\b(?:alta|nombr|nuevo|design|incorpor|present|regreso)/.test(n))return "appointment";
 return "";
}
export function verifiedStaffAction(kind:string):string{
 if(["appointment","replacement","coach-addition"].includes(kind))return "appointment";
 if(["departure","dismissal","resignation","coach-departure"].includes(kind))return "departure";
 return kind;
}
export function sameStaffName(a:string,b:string):boolean{
 const x=words(a),y=words(b);if(x.length<2||y.length<2)return false;
 if(x.join(" ")===y.join(" "))return true;
 const [s,l]=x.length<=y.length?[x,y]:[y,x];
 if(s[0]!==l[0]&&!(s[0].length===1&&l[0].startsWith(s[0])))return false;
 if(s.at(-1)!==l.at(-1))return false;
 let i=0;for(const w of l)if(w===s[i]||(i===0&&s[i]?.length===1&&w.startsWith(s[i])))i++;
 return i===s.length;
}
function compatible(a:CardData,b:CardData):boolean{
 const x=a.staff,y=b.staff;
 return Boolean(x?.official&&y?.official&&a.league===b.league&&a.club===b.club&&x.role&&x.role===y.role&&x.action&&x.action===y.action&&Math.abs(Date.parse(a.date+"T12:00:00Z")-Date.parse(b.date+"T12:00:00Z"))<=7*86400000&&sameStaffName(x.name,y.name));
}
export function dedupeStaffCards(rows:CardData[]):CardData[]{
 const out:CardData[]=[],clusters:CardData[][]=[];
 for(const row of [...rows].sort((a,b)=>a.date.localeCompare(b.date))){
  if(!row.staff){out.push(row);continue;}
  if(!row.staff.official)continue;
  const matches=clusters.filter(g=>g.every(other=>compatible(other,row)));
  if(matches.length===1)matches[0].push(row);else clusters.push([row]);
 }
 for(const g of clusters){
  const first=g[0],announcement=g.find(x=>x.staff?.source==="announcement"),register=g.find(x=>x.staff?.source==="register");
  if(g.length===1){out.push(first);continue;}
  const chosen=announcement??first;
  const name=g.map(x=>x.staff!.name).sort((a,b)=>words(b).length-words(a).length||b.length-a.length)[0];
  const links=g.flatMap(x=>x.links).filter((link,i,all)=>all.findIndex(other=>other.url===link.url)===i);
  out.push({...chosen,key:first.key,date:first.date,title:name,staff:{...chosen.staff!,name},nameAliases:unique(g.map(x=>x.staff!.name)),links,registrationDate:announcement&&register?register.date:undefined});
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}

// Fixed vocabulary from the existing league archives and transaction classifiers.
export type MovementType={id:string;label:string};
const types=(entries:readonly (readonly [string,string])[]):MovementType[]=>entries.map(([id,label])=>({id,label}));
export const movementCatalog:Record<League,MovementType[]>={
 LMP:types([["activation","Activación"],["inactivation","Inactivación"],["signing","Contratación"],["trade","Traspaso o derechos"],["staff","Cuerpo técnico"],["roster-removal","Baja de plantilla"],["roster-update","Actualización de plantilla"]]),
 LMB:types([["list-add","Alta de lista"],["list-remove","Baja de lista"],["activation","Activación"],["inactivation","Inactivación"],["trade","Traspaso o derechos"],["staff","Cuerpo técnico"],["rookie-academy","Academia de novatos"],["injured-list","Lista de lesionados"],["official-operation","Operación oficial"],["player-return","Anuncio del club · Regreso de jugador"]]),
 MLB:types([["activation","Activación"],["reinstatement","Reincorporación"],["signing","Contratación"],["trade","Intercambio"],["free-agency","Agencia libre"],["contract-selection","Selección de contrato"],["recall","Llamado al equipo"],["outright","Asignación definitiva"],["minor-assignment","Asignación a ligas menores"],["assignment","Asignación"],["injured-list","Lista de lesionados"],["roster-update","Movimiento de plantilla"],["roster-removal","Baja de plantilla"],["release","Liberación registrada"],["dfa","Designación para asignación"],["transfer","Transferencia"],["status-change","Cambio de estatus"],["acquisition","Adquisición"],["incorporation","Incorporación"],["promotion","Ascenso"],["suspension","Suspensión"],["non-tender","Sin oferta de contrato"],["paternity","Permiso de paternidad"],["bereavement","Permiso por duelo"],["invitation","Invitación"]])
};
export function classifyMovementCard(row:CardData):MovementType[]{
 const catalog=movementCatalog[row.league], ids=new Set<string>();
 const add=(id:string)=>{if(catalog.some(x=>x.id===id))ids.add(id);};
 const original=norm(row.label);
 if(row.transfer){
  add("trade");
  // A verified LMB staff rights row is both a transfer and a coaching-staff operation.
  if(row.league==="LMB"&&original==="cuerpo tecnico"&&row.transferRows?.some(person=>person.group==="Cuerpo técnico"))add("staff");
  // A single rights bulletin may also explicitly activate a player.
  if(row.league!=="MLB"){
   const raw=norm(row.description);
   if(/\b(?:lo activa|los activa|la activa|las activa|activa a|activa al|activando a|activando al)\b/.test(raw))add("activation");
   // LMP reciprocal loan with explicit completed activation of both players.
   if(row.league==="LMP"&&row.transfer.exchange&&row.transferRows?.length===2&&row.transferRows.every(p=>/^(?:Cedido|Recibido) en préstamo$/.test(p.action))&&/\.\s*siendo activados ambos en (?:los|las) plantillas de los equipos\.?\s*$/i.test(row.description))add("activation");
   if(/\b(?:lo desactiva|lo inactiva|desactiva a|desactiva al|inactiva a|inactiva al|desactivando a|inactivando a)\b/.test(raw))add("inactivation");
   if(/\bda(?:n|mos)? de alta\b/.test(raw))add(row.league==="LMB"?"list-add":"activation");
   if(/\bda(?:n|mos)? de baja\b/.test(raw))add(row.league==="LMB"?"list-remove":"roster-removal");
  }
 }
 else if(row.staff||(row.league==="LMP"&&original==="cuerpo tecnico"&&row.officialRegister&&row.detailRows?.length&&row.detailRows.every(person=>person.group==="Cuerpo técnico"))){add("staff");}
 else if(row.league==="MLB"){
  const exact=catalog.find(x=>norm(x.label)===original);add(exact?.id??"roster-update");
 }else{
  const raw=row.description.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  const playerText=raw.replace(/\b(?:no (?:puede[n]?|podra[n]?) ser|podra[n]? ser|podria[n]? ser)\s+(?:des|in)?activad[oa]s?\b/g,"")
   .replace(/\bno\s+(?:constituye|implica|supone|es|equivale a)\s+(?:un[ao]?\s+)?(?:alta|baja|activacion|contratacion)[^.;]*/g,"");
  const staffPeople=(row.people??[]).filter(x=>x.group==="Cuerpo técnico");
  const playerPeople=(row.people??[]).filter(x=>x.group==="Jugadores");
  const mixedStaff=row.officialRegister===true&&(staffPeople.length>0||original.startsWith("movimientos mixtos")||/\b(?:alta|baja)\s+(?:del|de la|como|al)\s+(?:entrenador|coach|manager|trainer|batboy)\b/.test(raw));
  const roster=playerText.replace(/\b(?:da(?:n|mos)? de (?:alta|baja)|(?:informa la )?(?:alta|baja))\s+(?:(?:como|del|de la|al|a la)\s+)(?:manager|coach|entrenador|trainer|batboy)\b[^.;]*/g,"")
   .replace(/\bda(?:n|mos)? de (?:alta|baja)\s+[^.;]+?\s+como\s+(?:manager|coach|entrenador|trainer|batboy)\b[^.;]*/g,"");
  const active=/\bactiv(?:a|an|amos|ando|acion(?:es)?|ar)\b|\b(?:y lo activa|toma su lugar en la plantilla de activos)\b/.test(roster);
  const inactive=/\b(?:desactiv|inactiv)(?:a|an|amos|ando|acion(?:es)?|ar)\b/.test(roster);
  const alta=/\b(?:da(?:n|mos)? de alta|alta de lista|registra en lista)\b/.test(roster);
  const baja=/\b(?:da(?:n|mos)? de baja|dando de baja|baja de lista|baja de plantilla)\b/.test(roster);
  if(mixedStaff)add("staff");
  if(row.league==="LMB"){
   if(original==="alta y activacion"){add("list-add");add("activation");}
   else if(original==="bajas de lista")add("list-remove");
   else if(/^activacion en (?:la )?plantilla$/.test(original))add("activation");
   else if(/^desactivacion de plantilla$/.test(original))add("inactivation");
   else if(original==="cesion de derechos")add("trade");
   else {const exact=catalog.find(x=>norm(x.label)===original);if(exact)add(exact.id);}
   if(alta)add("list-add");if(baja)add("list-remove");
  }else{
   if(original==="contratacion")add("signing");
   if(original==="traspaso o derechos")add("trade");
   if(original==="activacion"&&!mixedStaff)add("activation");
   if(alta&&!mixedStaff)add("activation");
   if(baja&&!mixedStaff)add("roster-removal");
   if(original==="baja de plantilla"&&!inactive&&!mixedStaff)add("roster-removal");
  }
  if(active||playerPeople.some(x=>x.action==="Activación")&&row.league==="LMP")add("activation");
  if(inactive||playerPeople.some(x=>x.action==="Inactivación"))add("inactivation");
  if(playerPeople.some(x=>x.action==="Baja")&&!mixedStaff)add(row.league==="LMB"?"list-remove":"roster-removal");
  if(!ids.size)add(row.league==="LMB"?"official-operation":"roster-update");
 }
 return catalog.filter(x=>ids.has(x.id));
}
export function projectMovementCards(rows:CardData[]):CardData[]{
 return dedupeStaffCards(rows).map(row=>{
  const categories=classifyMovementCard(row);
  const badges=categories.map(x=>x.id==="staff"&&row.label==="Cuerpo técnico · Nombramiento oficial"?row.label:x.label);
  return {...row,typeIds:categories.map(x=>x.id),badges:badges.length?badges:[row.label]};
 });
}
// Exact match only. The original text is reconstructed without edits.
export function movementTextParts(description:string,names:readonly string[]):{text:string;bold:boolean}[]{
 const candidates=unique(names.map(x=>x.trim())).filter(x=>x.length>1&&description.includes(x)).sort((a,b)=>b.length-a.length);
 if(!candidates.length)return [{text:description,bold:false}];
 const escaped=candidates.map(x=>x.replace(/[.*+?^{}$()|[\]\\]/g,"\\$&"));
 const re=new RegExp("(?<![\\p{L}\\p{N}'’\\-])(?:"+escaped.join("|")+")(?![\\p{L}\\p{N}'’\\-])","gu");
 const parts:{text:string;bold:boolean}[]=[];let last=0;
 for(const m of description.matchAll(re)){const start=m.index!;if(start>last)parts.push({text:description.slice(last,start),bold:false});parts.push({text:m[0],bold:true});last=start+m[0].length;}
 if(last<description.length)parts.push({text:description.slice(last),bold:false});
 return parts;
}
export function movementNames(row:CardData):string[]{
 const names=[row.player??"",row.staff?.name??"",...(row.nameAliases??[]),...(row.people??[]).map(x=>x.name)];
 if(row.title&&/^[A-ZÁÉÍÓÚÜÑ][\p{L}.'’\-]*(?:\s+[A-ZÁÉÍÓÚÜÑ][\p{L}.'’\-]*){1,5}$/u.test(row.title)&&!/\b(?:Club|Equipo|Liga|Temporada|Plantilla|Roster|Derechos|Lista|Alta|Baja)\b/.test(row.title))names.push(row.title);
 return unique(names);
}
export function movementDescription(row:CardData):string{
 if(row.description.trim())return row.description;
 const names=movementNames(row);
 return row.club+" · "+(row.badges??[row.label]).join(" / ")+(names.length?": "+listNames(names):"")+".";
}
