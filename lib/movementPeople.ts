// Extract only explicit, bounded person/action phrases. Never create transactions.
export type MovementPerson={name:string;role:string;action:string;group:"Jugadores"|"Cuerpo técnico"};
type League="LMP"|"LMB"|"MLB";
type Options={league:League;player?:string|null;label?:string;direction?:"in"|"out"|"received"|"sent"|string|null;staff?:boolean};
const NAME=String.raw`([A-ZÁÉÍÓÚÜÑ][\p{L}'’-]+(?:\s+(?:(?:de|del|la|los)\s+)?[A-ZÁÉÍÓÚÜÑ][\p{L}'’-]+){1,3})`;
const ROLE=String.raw`(lanzador(?: derecho| zurdo)?|receptor|jardinero|jugador de cuadro|pitcher|catcher|infielder|outfielder)`;
const END=String.raw`(?=\s+(?:quien|de su|de la|del club|al club|a cambio|y toma|en la|para la|por decisión)\b|[.,;()]|$)`;
const validName=(s:string)=>new RegExp("^"+NAME+"$","u").test(s)&&!/\b(?:Club|Equipo|Liga|Temporada|Plantilla|Roster|Derechos)\b/.test(s);
export function movementPeople(description:string,options:Options):MovementPerson[]{
 const rows:MovementPerson[]=[];
 const add=(name:string,role:string,action:string,group:MovementPerson["group"])=>{
  name=name.trim();if(!validName(name)||!action)return;
  if(!rows.some(r=>r.name===name&&r.action===action&&r.group===group))rows.push({name,role,action,group});
 };
 if(options.staff)return rows; // Existing verified individual staff event already has its own heading.
 const scan=(prefix:string,action:string,group:MovementPerson["group"],rolePattern:string)=>{
  const re=new RegExp("(?:"+prefix+")\\s+"+rolePattern+"\\s+"+NAME+END,"gu");
  for(const m of description.matchAll(re))add(m[2],m[1],action,group);
 };
 if(options.league!=="MLB"){
  scan(String.raw`\b(?:inactivamos|inactiva(?:n)?|desactiva(?:n|mos)?)\s+(?:al|a la)`,"Inactivación","Jugadores",ROLE);
  scan(String.raw`\b(?:activa(?:n|mos)?|da(?:n|mos)? de alta)\s+(?:al|a la)|\btoma su lugar en la plantilla de activos el`,"Activación","Jugadores",ROLE);
  scan(String.raw`\bda(?:n|mos)? de baja\s+(?:al|a la)`,"Baja","Jugadores",ROLE);
  const staffRole=String.raw`(manager|mánager|coach|entrenador)`;
  scan(String.raw`\bda(?:n|mos)? de baja como`,"Baja","Cuerpo técnico",staffRole.replace(")",String.raw`)(?:\s+al Sr\.)?`));
  // A replacement is only attributed to the explicit role in this same sentence.
  const replacement=new RegExp(String.raw`\bda(?:n|mos)? de baja como (manager|mánager)\s+al Sr\.\s+`+NAME+String.raw`\s+y ocupa su lugar de manera interina,\s*(?:el Sr\.\s*)?`+NAME+END,"gu");
  for(const m of description.matchAll(replacement)){add(m[2],"Mánager","Baja","Cuerpo técnico");add(m[3],"Mánager","Interino","Cuerpo técnico");}
  // Explicit rights clause; direction is supplied by the already validated league parser.
  if(options.direction==="in"||options.direction==="out"){
   const re=new RegExp(String.raw`\bderechos\s+de\s+`+NAME+String.raw`(?=\s*\(|\s+al club\b)`,"gu");
   // Do not assign one direction to multiple reciprocal rights clauses.
   if([...description.matchAll(/\bderechos\s+de\b/gi)].length===1)
    for(const m of description.matchAll(re))add(m[1],"",options.direction==="in"?"Derechos recibidos":"Derechos cedidos","Jugadores");
  }
 }else if(options.player&&options.label){
  // MLB structured player and transaction label; no inference of other players' direction.
  add(options.player,"",options.direction==="received"?"Recibido en intercambio":options.direction==="sent"?"Cedido en intercambio":options.label,"Jugadores");
 }
 return rows;
}
