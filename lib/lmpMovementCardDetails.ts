// Presentation of already captured official LMP text. No source requests or writes.
import type {PersonRow} from "./movementCardPresentation";
const NAME=/^[A-ZÁÉÍÓÚÜÑ][\p{L}.'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)?[A-ZÁÉÍÓÚÜÑ][\p{L}.'’\-]*){1,5}$/u;
const ROLE=/^(?:lanzador(?:es)?(?:\s+(?:derecho[s]?|zurdo[s]?))?|jugador(?:es)?(?: de cuadro)?|jardinero(?:s)?|receptor(?:es)?|pitcher|catcher|infielder|outfielder)\s+/i;
function explicitName(text:string):string{
 const s=text.trim().replace(/^(?:al|a la|a los|a las|a|el|la|los|las)\s+/i,"").replace(/^(?:Sr\.|Sra\.)\s*/,"").replace(ROLE,"").replace(/\s*\([^)]*\)\s*/g," ").replace(/\s+#\d+\s*$/,"").replace(/[,.;]\s*$/,"").trim();
 return NAME.test(s)&&!/\b(?:Club|Equipo|Liga|Temporada|Plantilla|Roster|Derechos|Otros)\b/.test(s)?s:"";
}
function rosterNames(text:string):string[]{
 const parts=text.replace(/\([^)]*\)/g,"").replace(/\s+#\d+\b/g,"").split(/\s*,\s*|\s+y\s+/);
 const names=parts.map(explicitName);
 return names.length&&names.every(Boolean)?names:[];
}
export function explicitLmpStaff(text:string):{rows:PersonRow[];hasStaff:boolean;complete:boolean}{
 const rows:PersonRow[]=[];
 let hasStaff=false,complete=true;
 const add=(name:string,role:string,action:string)=>{
  const n=explicitName(name);if(!n){complete=false;return;}
  if(!rows.some(x=>x.name===n&&x.action===action&&x.role===role))rows.push({name:n,role,action,group:"Cuerpo técnico"});
 };
 const before=/\b(?:da|dan|damos) de (alta|baja)\s+(?:como\s+|en su cuerpo técnico al\s+)(m[aá]nager|coach(?: de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca))?|entrenador(?: de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca))?)\s+(?:al\s+|a la\s+)?(?:Sr\.\s*)?(.+?)(?=,?\s+(?:y\s+ocupa|ocupando|así como)|[.;](?:\s|$)|$)/gi;
 for(const m of text.matchAll(before)){
  hasStaff=true;add(m[3],m[2],m[1].toLowerCase()==="baja"?"Baja":"Nombramiento");
  const tail=text.slice(m.index!+m[0].length);
  const replacement=tail.match(/^\s*,?\s*(?:y ocupa|ocupando) su lugar(?: de manera (interina))?,?\s*(?:el\s+)?(?:Sr\.\s*)?(.+?)(?=[.;](?:\s|$)|$)/i);
  if(replacement)add(replacement[2],m[2],replacement[1]?"Interino":"Nombramiento");
 }
 const after=/\b(?:da|dan|damos) de (alta|baja)\s+a(?:l)?\s+([^.;]+?)\s+como\s+(m[aá]nager|coach(?: de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca))?|entrenador(?: de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca))?)\b/gi;
 for(const m of text.matchAll(after)){hasStaff=true;add(m[2],m[3],m[1].toLowerCase()==="baja"?"Baja":"Nombramiento");}
 const staffOperations=[...text.matchAll(/\b(?:da|dan|damos) de (?:alta|baja)\s+(?:como\s+|en su cuerpo técnico al\s+)(?:m[aá]nager|coach|entrenador)\b/gi)].length;
 if(staffOperations>0){hasStaff=true;if(rows.length<staffOperations)complete=false;}
 return {rows,hasStaff,complete:complete&&(!hasStaff||rows.length>0)};
}
export function explicitLmpRights(text:string,viewingClub?:string):{rows:PersonRow[];otherClub:string;direction:"in"|"out";exchange:boolean}|null{
 const outgoing=text.match(/\b(?:cede[n]?|cedi[oó]|informa la cesión de)\s+(?:los\s+)?derechos(?:\s+definitivos)?\s+(?:del|de)\s+(.+?)\s+(?:al club(?: de b[eé]isbol)?|a los|a las|a)\s+(.+?)(?=,?\s*recibiendo\b|,\s*a cambio|[.]?$)/i);
 const loan=text.match(/\botorga\s+en\s+pr[eé]stamo(?:,?\s*(?:exclusiv[oa](?:mente)?\s+)?para las? temporadas? \d{4}-\d{2}(?: y \d{4}-\d{2})?,?)?\s+a(?:l)?\s+(.+?)\s+(?:al club(?: de b[eé]isbol)?|a los|a las|a)\s+(.+?)(?=,?\s*recibiendo\b|[.]?$)/i);
 const draft=text.match(/\bcede[n]?\s+(el derecho de seleccionar .+?)\s+(?:al club|a los|a las|a)\s+(.+?)(?=,?\s*recibiendo\b|[.]?$)/i);
 const incoming=text.match(/\brecibe[n]?\s+los derechos(?:\s+definitivos)?\s+(?:del|de)\s+(.+?)\s+en calidad de préstamo.*?cedido por\s+(?:los\s+|las\s+)?(.+?)(?=[.]?$)/i);
 const m=outgoing??loan??draft??incoming;if(!m)return null;
 const otherClub=canonicalLmpClub(m[2].trim().replace(/[.]$/,""));
 if(!otherClub)return null;
 const direction=outgoing||loan||draft?"out":"in";
 const rows:PersonRow[]=rosterNames(m[1]).map(name=>({name,role:"",action:direction==="out"?"Derechos cedidos":"Derechos recibidos",group:"Jugadores"}));
 const received=direction==="out"?text.slice(m.index!+m[0].length).match(/,?\s*recibiendo (?:a|en) cambio\s+(?:por el mismo periodo\s+)?(?:los derechos de\s+|al\s+|a la\s+|a\s+)?(.+?)(?=[.]?$)/i):null;
 if(received&&!/^el derecho\b/i.test(received[1]))for(const name of rosterNames(received[1]))rows.push({name,role:"",action:"Derechos recibidos",group:"Jugadores"});
 const exchange=rows.some(x=>x.action==="Derechos cedidos")&&rows.some(x=>x.action==="Derechos recibidos");
 const sourceClub=canonicalLmpClub(text.slice(0,m.index!).trim().replace(/\s+informa la$/i,""));
 const viewer=viewingClub?canonicalLmpClub(viewingClub):null;
 if(viewer&&viewer===otherClub&&sourceClub&&sourceClub!==viewer)return {rows:rows.map(x=>({...x,action:x.action==="Derechos cedidos"?"Derechos recibidos":"Derechos cedidos"})),otherClub:sourceClub,direction:direction==="out"?"in":"out",exchange};
 if(viewer&&sourceClub!==viewer)return null;
 return {rows,otherClub,direction,exchange};
}

// Normalization is applied only to a temporary string for presentation parsing.
// The official description, dates and archive are kept unchanged.
export function prepareLmpRosterText(text:string):string{
 return text
  .replace(/\b(?:desactivando|inactivando)\s+para\s+(?:hacer la activaci[oó]n|realizar la activaci[oó]n|hacerlas efectivas|su alta)\s+a\b/gi,"inactivando a")
  .replace(/\b(?:desactivaci[oó]n|inactivaci[oó]n)\s+de la plantilla\s+a\b/gi,"inactivación de")
  .replace(/\ben su plantilla\b/gi,"")
  .replace(/\bpara en su lugar activar\b/gi,"para activar en su lugar")
  .replace(/,\s*en su lugar\s+(?=activ(?:a|an|ando)\b)/gi,", ")
  .replace(/,\s*e\s+(?=inactiv(?:a|an|ando)\b)/gi,", ")
  .replace(/\s+e\s+(?=[A-ZÁÉÍÓÚÜÑ])/gu," y ")
  .replace(/,\s*así como\s+(?=al?\s)/gi," y ")
  .replace(/\s+y\s+a\s+(?=[A-ZÁÉÍÓÚÜÑ])/gu," y ")
  .replace(/\b(?:lanzador|lanzadores)\s+novato[s]?\b/gi,m=>/^lanzadores/i.test(m)?"lanzadores":"lanzador")
  .replace(/\bdiestros\b/gi,"derechos").replace(/\bdiestro\b/gi,"derecho")
  .replace(/,\s*(?:lanzador(?: derecho| zurdo| novato)?|receptor|jardinero|jugador de cuadro)(?=\s*[,.;]|\s*$)/gi,"")
  .replace(/\s*\((?:C|IF|OF|P|PD|PZ|D\/D|Z\/Z|Z\/D|D\/Z)\)\s*/g," ")
  .replace(/\s+#\d+\b/g,"")
  .replace(/\bpara el segundo juego del día\b/gi,"")
  .replace(/\bdando de (alta|baja)\b/gi,"da de $1")
  .replace(/\binforma la baja de\s+(?=[A-ZÁÉÍÓÚÜÑ])/gu,"da de baja a ")
  .replace(/\bademás de activar\b/gi,"para activar")
  .replace(/(?:^|[.;]\s*)Retroactivo a la fecha \d{1,2} de [a-záéíóú]+\s*,\s*/gi,". ")
  .replace(/\s+/g," ").replace(/\s+([,.;])/g,"$1").trim();
}
const LMP_NAMES=[
 ["Águilas de Mexicali","Águilas"],
 ["Naranjeros de Hermosillo","Naranjeros"],
 ["Yaquis de Obregón","Yaquis de Cd. Obregón","Yaquis de Ciudad Obregón","Yaquis"],
 ["Cañeros de Los Mochis","Cañeros"],["Tomateros de Culiacán","Tomateros"],
 ["Venados de Mazatlán","Venados"],["Jaguares de Nayarit","Jaguares"],
 ["Charros de Jalisco","Charros"],["Mayos de Navojoa","Mayos"],
 ["Algodoneros de Guasave","Algodoneros"]
];
const clubKey=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\./g,"").replace(/\s+/g," ").trim().replace(/^(?:el\s+)?(?:club(?: de beisbol)?|equipo)\s+/,"").replace(/^(?:los|las)\s+/,"");
export function canonicalLmpClub(name:string):string|null{
 const key=clubKey(name);
 return LMP_NAMES.find(aliases=>aliases.some(alias=>clubKey(alias)===key))?.[0]??null;
}

/** Explicit season loans. Keep the actual temporary operation distinct from
 * definitive rights, require both clubs and never infer a missing player direction.
 */
export function explicitLmpLoan(text:string,viewingClub:string):{rows:PersonRow[];otherClub:string;direction?:"in"|"out";exchange:boolean;heading:string}|null{
 const viewer=canonicalLmpClub(viewingClub);
 if(!viewer)return null;
 const statement=text.trim();
 const outgoing=statement.match(/^(.+?)\s+otorga\s+en\s+préstamo,?\s+(?:exclusiv[oa](?:mente)?\s+)?para las? temporadas?\s+(\d{4}-(?:\d{4}|\d{2})(?:\s+y\s+\d{4}-(?:\d{4}|\d{2}))?),?\s+a(?:l)?\s+(.+?)\s+(?:al club(?: de b[eé]isbol)?|a los|a las|a)\s+([^,;]+?)(?:,\s*recibiendo a cambio por el mismo periodo a\s+([^,;]+?))?\.?$/iu);
 const incoming=outgoing?null:statement.match(/^(.+?)\s+recibe los derechos del jugador\s+(.+?)\s+en calidad de préstamo por la temporada\s+(\d{4}-(?:\d{4}|\d{2})),\s+cedido por\s+(?:los\s+|las\s+)?([^,;]+?)\.?$/iu);
 if(!outgoing&&!incoming)return null;
 const from=canonicalLmpClub(outgoing?outgoing[1]:incoming![4]);
 const to=canonicalLmpClub(outgoing?outgoing[4]:incoming![1]);
 if(!from||!to||from===to||(viewer!==from&&viewer!==to))return null;
 const parse=(raw:string)=>{
  const s=raw.trim();
  const role=s.match(ROLE)?.[0].trim()??s.match(/\s+\((C|IF|OF|P|PD|PZ)\)$/i)?.[1]??"";
  const name=explicitName(s);
  if(!name||canonicalLmpClub(name)||/\b(?:entrenador|coach|mánager|manager|draft|derechos|selección|otros)\b/i.test(s))return null;
  // A single explicit name with at most one supported position.
  const clean=s.replace(ROLE,"").replace(/\s+\((?:C|IF|OF|P|PD|PZ)\)$/i,"").trim();
  if(clean!==name||/\s+y\s+/i.test(name))return null;
  return {name,role};
 };
 const first=parse(outgoing?outgoing[3]:incoming![2]);
 if(!first)return null;
 const second=outgoing?.[5]?parse(outgoing[5]):null;
 if(outgoing?.[5]&&(!second||first.name.toLocaleLowerCase("es")===second.name.toLocaleLowerCase("es")))return null;
 const direction=viewer===from?"out":"in";
 const action=(dir:"out"|"in")=>dir==="out"?"Cedido en préstamo":"Recibido en préstamo";
 const rows:PersonRow[]=[{...first,action:action(direction),group:"Jugadores"}];
 if(second)rows.push({...second,action:action(direction==="out"?"in":"out"),group:"Jugadores"});
 return {rows,otherClub:viewer===from?to:from,direction:second?undefined:direction,exchange:Boolean(second),heading:second?"INTERCAMBIO EN PRÉSTAMO CON":direction==="out"?"CEDIDO EN PRÉSTAMO A":"RECIBIDO EN PRÉSTAMO DE"};
}

/** Corroborated exceptions: official roster bulletins name the participants
 * but not their individual direction. Only exact dated statements qualify.
 * The two institutional sources per record independently establish direction.
 */
const VERIFIED_LMP_LOAN_EXCHANGES=[
  {
    "date": "2026-11-05",
    "description": "Charros de Jalisco y Jaguares de Nayarit informan el intercambio en vía préstamo de Antonio Alemao Hernández y Omar Sainz.",
    "from": "Charros de Jalisco",
    "to": "Jaguares de Nayarit",
    "sent": "Antonio Alemao Hernández",
    "received": "Omar Sainz",
    "sentRole": "lanzador zurdo",
    "receivedRole": "lanzador zurdo",
    "sources": [
      "https://www.charrosjalisco.com/noticias/untitled-26",
      "https://jaguaresdenayarit.com/noticias/alemao-hernandez-llega-a-jaguares/"
    ]
  },
  {
    "date": "2026-10-24",
    "description": "Algodoneros de Guasave y Venados de Mazatlán informan el intercambio en préstamo por el resto de la temporada de Orlando Piña y Juan Mora.",
    "from": "Algodoneros de Guasave",
    "to": "Venados de Mazatlán",
    "sent": "Orlando Piña",
    "received": "Juan Mora",
    "sentRole": "jugador de cuadro",
    "receivedRole": "jugador de cuadro",
    "sources": [
      "https://losalgodoneros.com/juan-mora-es-nuevo-algodonero-al-llegar-en-cambio-desde-venados/",
      "https://www.venados.com/venados-da-la-bienvenida-a-orlando-pina-y-anuncia-movimientos-en-su-cuerpo-tecnico/"
    ]
  },
  {
    "date": "2026-11-04",
    "description": "Tomateros de Culiacán y Yaquis de Obregón intercambian vía préstamo a Edgar Torres y Fernando Flores, respectivamente. Siendo activados ambos en los plantillas de los equipos.",
    "from": "Tomateros de Culiacán",
    "to": "Yaquis de Obregón",
    "sent": "Edgar Torres",
    "received": "Fernando Flores",
    "sentRole": "lanzador zurdo",
    "receivedRole": "receptor",
    "sources": [
      "https://editor.lmp.mx/explotan-maderos-yaquis/",
      "https://tomateros.com.mx/es/noticias/con-gran-remontada-culiacan-vence-en-entradas-extras-a-nayarit"
    ]
  }
] as const;
export function verifiedLmpLoanExchange(text:string,date:string,viewingClub:string):{rows:PersonRow[];otherClub:string;direction?: "in"|"out";exchange:boolean;heading:string;sources:readonly string[]}|null{
 const viewer=canonicalLmpClub(viewingClub);
 const normalize=(s:string)=>s.normalize("NFC").replace(/\s+/g," ").trim();
 const match=VERIFIED_LMP_LOAN_EXCHANGES.find(x=>x.date===date&&normalize(x.description)===normalize(text));
 if(!match||(viewer!==match.from&&viewer!==match.to))return null;
 const forward=viewer===match.from;
 return {rows:[
  {name:match.sent,role:match.sentRole,action:forward?"Cedido en préstamo":"Recibido en préstamo",group:"Jugadores"},
  {name:match.received,role:match.receivedRole,action:forward?"Recibido en préstamo":"Cedido en préstamo",group:"Jugadores"}
 ],otherClub:forward?match.to:match.from,exchange:true,heading:"INTERCAMBIO EN PRÉSTAMO CON",sources:match.sources};
}

/** Explicit exchange of one player and one draft selection.
 * A selection is a non-person asset, never a player row. No whole-card direction.
 */
export function explicitLmpDraftExchange(text:string,viewingClub:string):{rows:PersonRow[];otherClub:string;direction?: "in"|"out";exchange:true;heading:string;draftSelection:{label:string;detail?:string;direction:"in"|"out"}}|null{
 const viewer=canonicalLmpClub(viewingClub);
 if(!viewer)return null;
 const raw=text.trim();
 const pickOut=raw.match(/^(.+?)\s+cede[n]?\s+el derecho de seleccionar en la (primera|segunda|tercera|cuarta|quinta|sexta|séptima|octava|novena|décima) ronda del draft (\d{4})( de jugadores nacionales)?\s+a\s+([^,;]+?),\s*recibiendo a cambio al\s+([^,;]+?)\.?$/iu);
 const playerOut=pickOut?null:raw.match(/^(.+?)\s+(?:cede[n]?\s+los derechos(?: definitivos)?|informa la cesión de los derechos(?: definitivos)?)\s+(?:del|de)\s+([^,;]+?)\s+(?:al club(?: de b[eé]isbol)?|a)\s+([^,;]+?)(?:,\s*|\s+)recibiendo (?:a|en) cambio (?:el derecho de seleccionar en la |la )(primera|segunda|tercera|cuarta|quinta|sexta|séptima|octava|novena|décima) ronda del draft (\d{4})( de jugadores nacionales)?(?: que había otorgado ([^,;.]+?) en el boletín \d+\/\d{4})?\.?$/iu);
 if(!pickOut&&!playerOut)return null;
 const from=canonicalLmpClub(pickOut?pickOut[1]:playerOut![1]),to=canonicalLmpClub(pickOut?pickOut[5]:playerOut![3]);
 if(!from||!to||from===to||(viewer!==from&&viewer!==to))return null;
 if(playerOut?.[7]&&canonicalLmpClub(playerOut[7])!==from)return null;
 const player=(pickOut?pickOut[6]:playerOut![2]).trim();
 const role=player.match(ROLE)?.[0].trim()??player.match(/\s+\((C|IF|OF|P|PD|PZ)\)$/i)?.[1]??"";
 const name=explicitName(player);
 if(!name||canonicalLmpClub(name)||/\b(?:entrenador|coach|mánager|manager|draft|derechos|selección|otros)\b/i.test(player)||/\s+y\s+/i.test(name))return null;
 if(player.replace(ROLE,"").replace(/\s+\((?:C|IF|OF|P|PD|PZ)\)$/i,"").trim()!==name)return null;
 const round=(pickOut?pickOut[2]:playerOut![4]).toLowerCase();
 const year=pickOut?pickOut[3]:playerOut![5];
 const national=Boolean(pickOut?pickOut[4]:playerOut![6]);
 const forward=viewer===from;
 const draftDirection=(Boolean(pickOut)===forward)?"out":"in";
 return {
  rows:[{name,role,action:draftDirection==="out"?"Derechos recibidos":"Derechos cedidos",group:"Jugadores"}],
  otherClub:forward?to:from,exchange:true,heading:"INTERCAMBIO DE DERECHOS Y SELECCIÓN CON",
  draftSelection:{label:round.charAt(0).toUpperCase()+round.slice(1)+" ronda · Draft "+year,detail:national?"Jugadores nacionales":undefined,direction:draftDirection}
 };
}

/** A return is not a definitive rights assignment. Club and league pool are
 * separate destinations; only the documented prior loan qualifies as a loan return.
 */
export function explicitLmpReturn(text:string,date:string,viewingClub:string):{rows:PersonRow[];otherClub?:string;direction:"in"|"out";heading:string;priorLoan?:boolean;pool:boolean}|null{
 const viewer=canonicalLmpClub(viewingClub);
 if(!viewer)return null;
 const raw=text.trim();
 const pool=raw.match(/^(.+?)\s+devuelve a la bolsa de la liga a\s+([^,;]+?)\.?$/iu);
 const club=pool?null:raw.match(/^(.+?)\s+devuelve al\s+((?:lanzador(?: derecho| zurdo)?|jugador de cuadro|jardinero|receptor)\s+.+?)\s+a\s+([^,;]+?)\.?$/iu);
 if(!pool&&!club)return null;
 const from=canonicalLmpClub(pool?pool[1]:club![1]),to=club?canonicalLmpClub(club[3]):null;
 if(!from||(pool?viewer!==from:!to||from===to||(viewer!==from&&viewer!==to)))return null;
 const person=(pool?pool[2]:club![2]).trim();
 const role=person.match(ROLE)?.[0].trim()??person.match(/\s+\((C|IF|OF|P|PD|PZ)\)$/i)?.[1]??"";
 const name=explicitName(person);
 if(!name||canonicalLmpClub(name)||/\b(?:entrenador|coach|mánager|manager|draft|derechos|selección|otros|bolsa)\b/i.test(person)||/\s+y\s+/i.test(name))return null;
 if(person.replace(ROLE,"").replace(/\s+\((?:C|IF|OF|P|PD|PZ)\)$/i,"").trim()!==name)return null;
 // Exact historical return backed by Águilas' archived 2025-12-11 loan bulletin.
 const priorLoan=date==="2026-08-31"&&raw.normalize("NFC")==="Jaguares de Nayarit devuelve al jugador de cuadro Luis Santos a Águilas de Mexicali";
 const direction=viewer===from?"out":"in";
 const action=pool?"Devuelto a la Bolsa de la Liga":priorLoan?(direction==="out"?"Devuelto tras préstamo":"Recibido de vuelta tras préstamo"):(direction==="out"?"Devuelto a otro club":"Recibido por devolución");
 return {rows:[{name,role,action,group:"Jugadores"}],otherClub:pool?undefined:(direction==="out"?to!:from),direction,heading:pool?"":priorLoan?(direction==="out"?"DEVUELTO TRAS PRÉSTAMO A":"RECIBIDO DE VUELTA DE"):(direction==="out"?"DEVUELTO A":"RECIBIDO POR DEVOLUCIÓN DE"),priorLoan,pool:Boolean(pool)};
}

/** Complete, role-explicit technical bulletins. Keep unqualified departures in
 * the statement; never assign a player or coaching role to an unnamed position.
 */
export function explicitLmpTechnicalNotice(text:string,viewingClub:string):{rows:PersonRow[];unclassifiedNames:string[]}|null{
 const viewer=canonicalLmpClub(viewingClub);
 if(!viewer)return null;
 const raw=text.trim();
 const change=raw.match(/^(.+?)\s+informa la activación de\s+([^,;.!?]+?)\s+como\s+(m[aá]nager);\s+regresando como (entrenador de banca|coach de banca)\s+([^,;.!?]+?)\.?$/iu);
 const group=change?null:raw.match(/^(.+?)\s+informa la baja del (m[aá]nager)\s+([^,;.!?]+?)\s+y de\s+([^,;.!?]+?)\.\s*Activando en su lugar,\s*como (m[aá]nager) a\s+([^,;.!?]+?),\s*como (entrenador de tercera base|coach de tercera base) a\s+([^,;.!?]+?),\s*y como (entrenador de primera base|coach de primera base) a\s+([^,;.!?]+?)\.?$/iu);
 const appointment=raw.match(/^(.+?)\s+informa la alta como (m[aá]nager) de\s+([^,;.!?]+?);\s+de igual forma,\s+([^,;.!?]+?)\s+pasa a ser (entrenador de banca|coach de banca) de nueva cuenta\.?$/iu);
 const appointments=raw.match(/^(.+?)\s+informa la alta como (m[aá]nager) a\s+([^,;.!?]+?);\s+además del (entrenador de pitcheo|coach de pitcheo)\s+([^,;.!?]+?)\.\s+De igual forma,\s+([^,;.!?]+?)\s+pasa a ser (entrenador de banca|coach de banca)\s+y\s+([^,;.!?]+?),\s+(entrenador de catcheo|coach de catcheo)\.?$/iu);
 if(!change&&!group&&!appointment&&!appointments)return null;
 if(canonicalLmpClub((change??group??appointment??appointments!)[1])!==viewer)return null;
 const valid=(s:string)=>explicitName(s)===s.trim()&&!canonicalLmpClub(s)&&!/\b(?:jugadores?|entrenadores?|coach|manager|mánager|otros|plantilla|equipo)\b/i.test(s)&&!/\s+y\s+/i.test(s);
 const make=(name:string,role:string,action:string):PersonRow=>({name:name.trim(),role:role.toLowerCase().replace(/^manager$/,"mánager"),action,group:"Cuerpo técnico"});
 if(change){
  if(![change[2],change[5]].every(valid)||change[2]===change[5])return null;
  return {rows:[make(change[2],change[3],"Nombramiento"),make(change[5],change[4],"Regreso")],unclassifiedNames:[]};
 }
 if(appointment||appointments){
  const names=appointment?[appointment[3],appointment[4]]:[appointments![3],appointments![5],appointments![6],appointments![8]];
  if(!names.every(valid)||new Set(names.map(s=>s.trim().toLocaleLowerCase("es"))).size!==names.length)return null;
  if(appointment)return {rows:[make(appointment[3],appointment[2],"Nombramiento"),make(appointment[4],appointment[5],"Regreso")],unclassifiedNames:[]};
  const p=appointments!;
  return {rows:[make(p[3],p[2],"Nombramiento"),make(p[5],p[4],"Nombramiento"),make(p[6],p[7],"Reasignación"),make(p[8],p[9],"Reasignación")],unclassifiedNames:[]};
 }
 const g=group!;
 const names=[g[3],g[4],g[6],g[8],g[10]];
 if(!names.every(valid)||new Set(names.map(s=>s.trim().toLocaleLowerCase("es"))).size!==names.length)return null;
 return {rows:[make(g[3],g[2],"Baja"),make(g[6],g[5],"Nombramiento"),make(g[8],g[7],"Nombramiento"),make(g[10],g[9],"Nombramiento")],unclassifiedNames:[g[4].trim()]};
}

