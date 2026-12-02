// Extract only explicit, bounded person/action phrases. Never create transactions.
export type MovementPerson={name:string;role:string;action:string;group:"Jugadores"|"Cuerpo técnico"};
type League="LMP"|"LMB"|"MLB";
type Options={league:League;player?:string|null;label?:string;direction?:"in"|"out"|"received"|"sent"|string|null;staff?:boolean};
const NAME=String.raw`([A-ZÁÉÍÓÚÜÑ][\p{L}'’-]+(?:\s+(?:(?:de|del|la|los)\s+)?[A-ZÁÉÍÓÚÜÑ][\p{L}'’-]+){1,3})`;
const ROLE=String.raw`(lanzador(?: derecho| zurdo)?|receptor|jardinero|jugador de cuadro|pitcher|catcher|infielder|outfielder)`;
const END=String.raw`(?=\s+(?:quien|de su|de la|del club|al club|a cambio|y toma|en la|para la|por decisión)\b|[.,;()]|$)`;
const validName=(s:string)=>new RegExp("^"+NAME+"$","u").test(s)&&!/\b(?:Club|Equipo|Liga|Temporada|Plantilla|Roster|Derechos)\b/.test(s);
// One explicit roster clause can name several people, with or without positions.
const LIST_ROLE=String.raw`(lanzador(?:es)?(?: derecho[s]?| zurdo[s]?)?|receptor(?:es)?|jardinero(?:s)?|jugador(?:es)? de cuadro|pitcher(?:s)?|catcher(?:s)?|infielder(?:s)?|outfielder(?:s)?)`;
const LIST_NAME=String.raw`([A-ZÁÉÍÓÚÜÑ][\p{L}'’-]*(?:\.[A-ZÁÉÍÓÚÜÑ]\.?|\.)?(?:\s+(?:(?:de|del|la|las|los|y)\s+)*[A-ZÁÉÍÓÚÜÑ][\p{L}'’-]*(?:\.[A-ZÁÉÍÓÚÜÑ]\.?|\.)?){1,4})`;
const listNameValid=(name:string)=>new RegExp("^"+LIST_NAME+"$","u").test(name)&&!/\b(?:Club|Equipo|Liga|Temporada|Plantilla|Roster|Derechos|Sr|Sra)\b/.test(name);
function singularRole(role:string){
 return role.replace(/^lanzadores/,"lanzador").replace(/^receptores/,"receptor").replace(/^jardineros/,"jardinero").replace(/^jugadores/,"jugador").replace(/\bderechos$/,"derecho").replace(/\bzurdos$/,"zurdo").replace(/^(pitcher|catcher|infielder|outfielder)s$/,"$1");
}
function rosterClauses(description:string):{rows:MovementPerson[];unparsed:boolean}{
 // Exact action words only: no hypothetical "podrá ser activado" or incidental staff mentions.
 const markers=[...description.matchAll(/\b(?:(?:des|in)?activ(?:aci[oó]n(?:es)?\s+de(?:l)?|a(?:n|mos)?|ando)|para(?: de igual forma)?\s+(?:des|in)?activar|da(?:n|mos)? de (?:alta|baja)|toma su lugar en la plantilla de activos)\s+(?:(?:en su lugar|de su plantilla|del roster|de la plantilla)\s+)*(?:a(?:l| la| los| las)?\s+|(?:el|la|los|las)\s+)?/gi)];
 const rows:MovementPerson[]=[];
 let unparsed=false;
 for(let i=0;i<markers.length;i++){
  const marker=markers[i], start=marker.index!+marker[0].length,end=markers[i+1]?.index??description.length;
  let segment=description.slice(start,end).trim();
  // Staff appointments are classified separately; do not turn coaches into players.
  if(/^(?:como\s+|(?:nuevo\s+)?(?:m[aá]nager|manager|coach|entrenador|trainer|batboy)\b)/i.test(segment))continue;
  segment=segment.split(/(?:[;!?]|\.\s+(?=(?:A partir|El club|En esta fecha|Con fecha|Por su parte|En su lugar)\b))/i)[0]
   .replace(/\s+(?:quien(?:es)?\b|de su (?:reserva|plantilla)\b|de la (?:lista|reserva|plantilla)\b|del club\b|al club\b|a cambio\b|en la (?:lista|plantilla)\b|para la (?:lista|temporada)\b|por decisi[oó]n\b)[\s\S]*$/i,"")
   .replace(/(?:[,.;]\s*|\s+y\s*)+$/i,"").trim();
  const action=/\b(?:desactiv|inactiv)/i.test(marker[0])?"Inactivación":/\bde baja\b/i.test(marker[0])?"Baja":"Activación";
  const parts=segment.split(/\s*,\s*|\s+y\s+(?=(?:(?:al|a la|el|la|los|las)\s+)?(?:[A-ZÁÉÍÓÚÜÑ]|lanzador|receptor|jardinero|jugador|pitcher|catcher|infielder|outfielder))/u);
  // A plural position explicitly introduces a group; never infer a role from a singular position.
  let groupRole="";
  const parsed:MovementPerson[]=[];
  for(const part of parts){
   const clean=part.trim().replace(/^(?:al|a la|a los|a las|a|el|la|los|las)\s+/i,"");
   const m=clean.match(new RegExp("^(?:"+LIST_ROLE+"\\s+)?"+LIST_NAME+"$","u"));
   if(!m||!listNameValid(m[2])){unparsed=true;continue;}
   const role=m[1]??"";
   if(role&&/^(?:lanzadores|receptores|jardineros|jugadores|pitchers|catchers|infielders|outfielders)\b/.test(role))groupRole=singularRole(role);
   else if(role)groupRole="";
   parsed.push({name:m[2].trim(),role:role?singularRole(role):groupRole,action,group:"Jugadores"});
  }
  // An ambiguous list is not silently presented as complete (e.g. "y otros jugadores").
  if(parsed.length!==parts.length){unparsed=true;continue;}
  rows.push(...parsed);
 }
 return {rows,unparsed};
}
export function hasUnparsedRosterClauses(description:string,options:Options):boolean{
 return options.league!=="MLB"&&!options.staff&&(rosterClauses(description).unparsed||/(?:…|\.\.\.)\s*$/.test(description));
}

export function movementPeople(description:string,options:Options):MovementPerson[]{
 const rows:MovementPerson[]=[];
 const add=(name:string,role:string,action:string,group:MovementPerson["group"])=>{
  name=name.trim();if(!name||!action||(options.league!=="MLB"&&!validName(name)&&!listNameValid(name)))return;
  if(!rows.some(r=>r.name===name&&r.action===action&&r.group===group))rows.push({name,role,action,group});
 };
 if(options.staff)return rows; // Existing verified individual staff event already has its own heading.
 const scan=(prefix:string,action:string,group:MovementPerson["group"],rolePattern:string)=>{
  const re=new RegExp("(?:"+prefix+")\\s+"+rolePattern+"\\s+"+NAME+END,"gu");
  for(const m of description.matchAll(re))add(m[2],m[1],action,group);
 };
 if(options.league!=="MLB"){
  for(const row of rosterClauses(description).rows)add(row.name,row.role,row.action,row.group);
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
