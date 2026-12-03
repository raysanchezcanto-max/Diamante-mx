/** El tipo de operación vive en la etiqueta de la tarjeta, como en MLB. */
export function lmbMovementPlayerTitle(title:string):string {
  const cleaned=title.trim();
  // Los titulares creados a partir de boletines suelen ser «Operación: Jugador».
  const colon=cleaned.indexOf(": ");
  if(colon>=0){
    const after=cleaned.slice(colon+2).trim();
    if(after)return after;
  }
  // Archivo editorial histórico: «Alta de Jesús…», «Bajas de Gregorius y Martínez».
  const archive=cleaned.match(/^(?:altas?|bajas?|activaci[oó]n|desactivaci[oó]n) de (.+)$/i);
  if(archive)return archive[1];
  // Los comunicados antiguos pueden usar una oración entera como titular.
  // Solo acortarla si el nombre está identificado explícitamente.
  const staff=cleaned.match(/\b(?:al entrenador|a la entrenadora)\s+([A-ZÁÉÍÓÚÑ][\p{L}.'-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]+){1,3})\.?$/u);
  if(staff)return staff[1];
  const rights=cleaned.match(/\b(?:derechos de|contrata a|activa a|desactiva a)\s+([A-ZÁÉÍÓÚÑ][\p{L}.'-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]+){1,3})(?=\s*\(|\s+(?:al club|a los|de su)|[.;]|$)/u);
  if(rights)return rights[1];
  // No adivinar nombres cuando un boletín resume colectivos u otras acciones.
  return cleaned;
}

/** Conservative display-only recovery of a single, explicit definitive player-rights clause.
 * Existing structured metadata, multi-person clauses, staff and loans are left untouched.
 */
export function recoverLmbDefinitiveRights(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.direction||item.otherClub||item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const match=item.description.trim().match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+cede de manera definitiva los derechos de\s+([^,;()]+?)\s*(?:#\d+\s*)?\(([^()]+)\)\s+al club\s+([^,.;()]+?)(?:,\s+equipo que lo activa en la plantilla)?\.?$/iu);
  if(!match)return undefined;
  const [,fromText,nameText,details,toText]=match;
  const name=nameText.trim().replace(/\s+#\d+$/u,"");
  // Require a single full name and an explicit playing position. Do not interpret staff as players.
  if(!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name))return undefined;
  const role=details.split(",").map(x=>x.trim()).find(x=>/^(?:jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(x));
  if(!role)return undefined;
  const from=resolveClub(fromText.trim()),to=resolveClub(toText.trim());
  if(!from||!to||from.slug===to.slug||(slug!==from.slug&&slug!==to.slug))return undefined;
  const direction=slug===from.slug?"out" as const:"in" as const;
  return {
    transfer:{direction,otherClub:direction==="out"?toText.trim():fromText.trim(),heading:direction==="out"?"DERECHOS CEDIDOS A":"DERECHOS RECIBIDOS DE"},
    rows:[{name,role,action:direction==="out"?"Derechos cedidos":"Derechos recibidos",group:"Jugadores" as const}],
  };
}

/** Display-only recovery for explicit lists of two or more people in a definitive rights bulletin.
 * The receiver-first format has no positions: leave them blank. For the sender-first
 * format, every individual must have a recognized playing position in parentheses.
 * Existing metadata must agree with the explicit origin/destination, and exchanges are excluded.
 */
export function recoverLmbMultipleRights(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const raw=item.description.trim();
  const receiver=raw.match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+recibe los derechos de manera definitiva de\s+([^();.]+?)\s+procedentes del club\s+([^,.;()]+?)\.?$/iu);
  const sender=receiver?null:raw.match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+cede (?:los derechos )?de manera definitiva los derechos de\s+(.+?)\s+al club\s+([^,.;()]+?)\.?$/iu);
  if(!receiver&&!sender)return undefined;
  const fromText=(receiver?receiver[3]:sender![1]).trim(),toText=(receiver?receiver[1]:sender![3]).trim();
  const from=resolveClub(fromText),to=resolveClub(toText);
  if(!from||!to||from.slug===to.slug||(slug!==from.slug&&slug!==to.slug))return undefined;
  const direction=slug===from.slug?"out" as const:"in" as const;
  const otherClub=direction==="out"?toText:fromText;
  if(item.direction&&item.direction!==direction)return undefined;
  if(item.otherClub&&resolveClub(item.otherClub)?.slug!==(direction==="out"?to.slug:from.slug))return undefined;
  const list=(receiver?receiver[2]:sender![2]).trim();
  const names:{name:string;role:string}[]=[];
  const validName=(name:string)=>/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name);
  if(receiver){
    // No roles or team names are inferred from the receiver-first list.
    for(const name of list.split(/\s*,\s*|\s+y\s+/u).map(x=>x.trim())){
      if(!validName(name))return undefined;
      names.push({name,role:""});
    }
  }else{
    // Consume every entry including its parenthetical metadata. Commas inside details are not separators.
    const segments=[...list.matchAll(/(?:^|,\s*(?:y\s+)?|\s+y\s+)([^,;()]+?)\s*(?:#\d+\s*)?\(([^()]+)\)/gu)];
    let offset=0;
    for(const m of segments){
      if(m.index!==offset)return undefined;
      offset=m.index!+m[0].length;
      const name=m[1].trim().replace(/\s+#\d+$/u,"");
      const role=m[2].split(",")[1]?.trim()??"";
      if(!validName(name)||!/^(?:P|C|IF|OF|OF-IF|IF-OF|jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(role))return undefined;
      names.push({name,role});
    }
    if(offset!==list.length)return undefined;
  }
  if(names.length<2||new Set(names.map(x=>x.name)).size!==names.length)return undefined;
  return {
    transfer:{direction,otherClub,heading:direction==="out"?"DERECHOS CEDIDOS A":"DERECHOS RECIBIDOS DE"},
    rows:names.map(person=>({...person,action:direction==="out"?"Derechos cedidos":"Derechos recibidos",group:"Jugadores" as const})),
  };
}

/** A shortened bulletin may omit the sender. Only recover rows when the archived
 * outgoing direction and destination already agree with the exact stated destination.
 * This is a display projection, not a new transfer or reciprocal archive record.
 */
export function recoverLmbAbbreviatedRights(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
  resolveSlug:(slug:string)=>{slug:string}|undefined,
) {
  if(item.direction!=="out"||!item.otherClub||item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const match=item.description.trim().match(/^Se cedieron definitivamente a\s+([^,.;()]+?)\s+los derechos de\s+([^();.]+?)\.?$/iu);
  if(!match)return undefined;
  const destination=resolveClub(match[1].trim()),archived=resolveClub(item.otherClub);
  if(!resolveSlug(slug)||!destination||!archived||destination.slug!==archived.slug||destination.slug===slug)return undefined;
  const names=match[2].split(/\s*,\s*|\s+y\s+/u).map(x=>x.trim());
  if(names.length<2||new Set(names.map(x=>x.normalize("NFC").toLowerCase())).size!==names.length||
    names.some(name=>!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)||
      /\b(?:Club|Equipo|Liga|Entrenador|Coach|Manager|Mánager|Derechos|Jugadores|Otros)\b/iu.test(name)||
      Boolean(resolveClub(name))))return undefined;
  return {
    transfer:{direction:"out" as const,otherClub:item.otherClub,heading:"DERECHOS CEDIDOS A"},
    rows:names.map(name=>({name,role:"",action:"Derechos cedidos",group:"Jugadores" as const})),
  };
}

/** Explicit single-player season loan; the authorizing club is not a counterparty.
 * Preserve the broad trade filter, but use loan-specific row and counterpart labels.
 */
export function recoverLmbSeasonLoan(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const match=item.description.trim().match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+(?:asigna en|coloca a)\s+préstamo por la temporada\s+(\d{4})\s+a\s+([^,;()]+?)\s*(?:#\d+\s*)?\(([^()]+)\)\s+(?:al|con el) club\s+([^,.;()]+?)(?:,\s+con autorización del club\s+([^,.;()]+?))?\.?$/iu);
  if(!match)return undefined;
  const [,fromText,,nameText,details,toText,authorization]=match;
  const from=resolveClub(fromText.trim()),to=resolveClub(toText.trim());
  if(!from||!to||from.slug===to.slug||(slug!==from.slug&&slug!==to.slug))return undefined;
  if(authorization&&!resolveClub(authorization.trim()))return undefined;
  const direction=slug===from.slug?"out" as const:"in" as const;
  const otherClub=direction==="out"?toText.trim():fromText.trim();
  if(item.direction&&item.direction!==direction)return undefined;
  if(item.otherClub&&resolveClub(item.otherClub)?.slug!==(direction==="out"?to.slug:from.slug))return undefined;
  const name=nameText.trim().replace(/\s+#\d+$/u,"");
  const role=details.split(",")[1]?.trim()??"";
  if(!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)||
    /\b(?:Club|Equipo|Liga|Entrenador|Coach|Manager|Mánager|Derechos|Jugadores|Otros)\b/iu.test(name)||
    resolveClub(name)||!/^(?:P|C|IF|OF|OF-IF|IF-OF|jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(role))return undefined;
  return {
    transfer:{direction,otherClub,heading:direction==="out"?"CEDIDO EN PRÉSTAMO A":"RECIBIDO EN PRÉSTAMO DE"},
    rows:[{name,role,action:direction==="out"?"Cedido en préstamo":"Recibido en préstamo",group:"Jugadores" as const}],
  };
}

/** Explicit recall of a loaned player. Movement direction is the player's return,
 * not a permanent transfer of rights. Require both named clubs and full clause.
 */
export function recoverLmbLoanRecall(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const match=item.description.trim().match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+hace válido el rellamado de\s+([1-9]\d{0,2})\s+horas por el jugador\s+([^,;()]+?)\s*(?:#\d+\s*)?\(([^()]+)\)\s+que estaba (?:en )?préstamo con el club\s+([^,.;()]+?)\.?$/iu);
  if(!match)return undefined;
  const [,returnText,,nameText,details,loanText]=match;
  const returning=resolveClub(returnText.trim()),loan=resolveClub(loanText.trim());
  if(!returning||!loan||returning.slug===loan.slug||(slug!==returning.slug&&slug!==loan.slug))return undefined;
  const direction=slug===returning.slug?"in" as const:"out" as const;
  const otherClub=direction==="in"?loanText.trim():returnText.trim();
  if(item.direction&&item.direction!==direction)return undefined;
  if(item.otherClub&&resolveClub(item.otherClub)?.slug!==(direction==="in"?loan.slug:returning.slug))return undefined;
  const name=nameText.trim().replace(/\s+#\d+$/u,"");
  const role=details.split(",")[1]?.trim()??"";
  if(!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)||
    /\b(?:Club|Equipo|Liga|Entrenador|Coach|Manager|Mánager|Derechos|Jugadores|Otros)\b/iu.test(name)||
    resolveClub(name)||!/^(?:P|C|IF|OF|OF-IF|IF-OF|jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(role))return undefined;
  return {
    transfer:{direction,otherClub,heading:direction==="out"?"RELLAMADO POR":"RELLAMADO DESDE"},
    rows:[{name,role,action:direction==="out"?"Cedido de vuelta por rellamado":"Recibido por rellamado",group:"Jugadores" as const}],
  };
}

/** A bulletin containing one explicit loan and one explicit definitive transfer.
 * Both clauses must resolve independently to the same counterpart and direction.
 * A malformed archived counterpart is recoverable only when it is the exact
 * greedy-capture fragment of this statement, never an unrelated valid club.
 */
export function recoverLmbMixedLoanRights(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const statement=item.description.trim();
  const clauses=statement.split(/\.\s+(?=(?:(?:Asimismo|Además),\s+)?El club\s)/iu);
  if(clauses.length!==2)return undefined;
  const clean={type:item.type,url:item.url};
  const parts=clauses.map(description=>{
    const record={...clean,description};
    const loan=recoverLmbSeasonLoan(record,slug,resolveClub);
    if(loan)return {kind:"loan" as const,...loan};
    // Definitive parser accepts explicit positions; exclude activation suffix
    // in this bounded two-operation format to avoid merging additional actions.
    if(/,\s+equipo que lo activa en la plantilla/i.test(description))return undefined;
    const rights=recoverLmbDefinitiveRights(record,slug,resolveClub);
    return rights?{kind:"rights" as const,...rights}:undefined;
  });
  const [first,second]=parts;
  if(!first||!second||first.kind===second.kind||
    first.transfer.direction!==second.transfer.direction||
    resolveClub(first.transfer.otherClub)?.slug!==resolveClub(second.transfer.otherClub)?.slug)return undefined;
  const direction=first.transfer.direction;
  const otherClub=first.transfer.otherClub;
  if(item.direction&&item.direction!==direction)return undefined;
  if(item.otherClub){
    const stored=resolveClub(item.otherClub);
    if(stored){
      if(stored.slug!==resolveClub(otherClub)?.slug)return undefined;
    }else{
      // Known parser artifact: from the initial "El club" to the subject
      // immediately preceding "cede de manera definitiva los derechos de".
      const artifact=statement.match(/^(?:(?:Asimismo|Además),\s+)?El club\s+(.+?)\s+cede de manera definitiva los derechos de\s/iu)?.[1];
      if(first.kind!=="loan"||second.kind!=="rights"||!artifact||
        item.otherClub.trim()!==artifact.trim())return undefined;
    }
  }
  const rows=[...first.rows,...second.rows];
  if(rows.length!==2||new Set(rows.map(row=>row.name.normalize("NFC").toLowerCase())).size!==2)return undefined;
  return {transfer:{direction,otherClub,heading:direction==="in"?"MOVIMIENTOS RECIBIDOS DE":"MOVIMIENTOS CEDIDOS A"},rows};
}

/** Explicit definitive rights over a member of the coaching staff.
 * This is a transfer, not an appointment or a player roster transaction.
 */
export function recoverLmbStaffRights(
  item:{type:string;description:string;url:string;direction?: "in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos|Cuerpo técnico)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const match=item.description.trim().match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+cede de manera definitiva los derechos (?:del|de la)\s+(entrenador(?:a)?|coach|m[aá]nager)\s+([^,;().]+?)\s+al club\s+([^,.;()]+?)\.?$/iu);
  if(!match)return undefined;
  const [,fromText,role,nameText,toText]=match;
  const from=resolveClub(fromText.trim()),to=resolveClub(toText.trim());
  if(!from||!to||from.slug===to.slug||(slug!==from.slug&&slug!==to.slug))return undefined;
  const direction=slug===from.slug?"out" as const:"in" as const;
  const otherClub=direction==="out"?toText.trim():fromText.trim();
  if(item.direction&&item.direction!==direction)return undefined;
  if(item.otherClub&&resolveClub(item.otherClub)?.slug!==(direction==="out"?to.slug:from.slug))return undefined;
  const name=nameText.trim();
  if(!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)||
    /\b(?:Club|Equipo|Liga|Entrenador|Coach|Manager|Mánager|Derechos|Jugadores|Otros)\b/iu.test(name)||resolveClub(name))return undefined;
  return {
    transfer:{direction,otherClub,heading:direction==="out"?"DERECHOS CEDIDOS A":"DERECHOS RECIBIDOS DE"},
    rows:[{name,role:role.toLowerCase(),action:direction==="out"?"Derechos cedidos":"Derechos recibidos",group:"Cuerpo técnico" as const}],
  };
}

/** Match full transaction words, never "procedente"/"procedencia". */
export function hasLmbTransferSignal(text:string):boolean {
  return /(?<![\p{L}\p{M}\p{N}_])(?:ced(?:e|en|er|er[aá]n?|i[oó]|ieron|ido|ida|idos|idas|iendo)|cesi[oó]n|derechos|pr[eé]stamos?)(?![\p{L}\p{M}\p{N}_])/iu.test(text);
}

/** Correct only the proven historical false-positive pattern in presentation.
 * Do not reinterpret genuine transfers, mixed bulletins or structured metadata.
 */
export function recoverLmbInjuredListLabel(item:{
  type:string;description:string;url:string;direction?:"in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string;
}):string|undefined {
  if(item.direction||item.otherClub||item.exchange||item.sourceKind||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url)||
    hasLmbTransferSignal(item.description))return undefined;
  // This is an internal list move, optionally followed by explicit activation.
  const match=item.description.trim().match(/^Coloca a\s+([^,;().]+?)\s*(?:#\d+\s*)?\(([^()]+)\)\s+en su lista de jugadores (?:no )?nacidos en México(?:,\s+procedente de su lista de (?:jugadores )?lesionados(?: de)? \d+ días|\s+\(procedente de su lista de (?:jugadores )?lesionados(?: de)? \d+ días\))(?:\s+y lo activa en (?:la plantilla|roster))?\.?$/iu);
  if(!match)return undefined;
  const name=match[1].trim().replace(/\s+#\d+$/u,"");
  const role=match[2].split(",")[1]?.trim()??"";
  if(!/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)||
    !/^(?:P|C|IF|OF|OF-IF|IF-OF|jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(role))return undefined;
  return "Lista de lesionados";
}

/** Close explicit structured rights variants that still lack player rows.
 * Every clause must name a valid player, position and both clubs.
 * Preference rights and reciprocal directions must retain their individual meaning.
 */
export function recoverLmbRemainingRights(
  item:{type:string;description:string;url:string;direction?:"in"|"out";otherClub?:string;exchange?:boolean;sourceKind?:string},
  slug:string,
  resolveClub:(name:string)=>{slug:string}|undefined,
) {
  if(item.sourceKind||!item.otherClub||
    !/^(?:Traspaso o derechos|Cesión de derechos)$/i.test(item.type)||
    !/^https:\/\/lmb\.com\.mx\/noticias\/lmb-movimientos-en-listas-de-reserva-[a-z0-9-]+\/?$/i.test(item.url))return undefined;
  const archived=resolveClub(item.otherClub);
  if(!archived||archived.slug===slug)return undefined;
  const validName=(name:string)=>/^\p{Lu}[\p{L}'’\-]*(?:\s+(?:(?:de|del|la|los)\s+)*\p{Lu}[\p{L}'’\-]*){1,4}$/u.test(name)&&
    !/\b(?:Club|Equipo|Liga|Entrenador|Coach|Manager|Mánager|Derechos|Jugadores|Otros)\b/iu.test(name)&&!resolveClub(name);
  const validRole=(role:string)=>/^(?:P|C|IF|OF|OF-IF|IF-OF|jugador de cuadro|jardinero|receptor|lanzador(?: derecho| zurdo)?)$/i.test(role);
  const parse=(clause:string)=>{
    const full=clause.match(/^(?:(?:Asimismo|Además),\s+)?El club\s+([^,.;()]+?)\s+cede de manera definitiva los derechos (de preferencia de|de)\s+([^,;()]+?)\s*(?:#\d+\s*)?\(([^()]+)\)\s+al club\s+([^,.;()]+?)\.?$/iu);
    const short=full?null:clause.match(/^([^,.;()]+?)\s+cedió definitivamente los derechos del\s+(jardinero|receptor|jugador de cuadro|lanzador(?: derecho| zurdo)?)\s+([^,;().]+?)\s+a\s+([^,.;()]+?)\.?$/iu);
    if(!full&&!short)return undefined;
    const fromText=(full?full[1]:short![1]).trim(),toText=(full?full[5]:short![4]).trim();
    const from=resolveClub(fromText),to=resolveClub(toText);
    if(!from||!to||from.slug===to.slug||(slug!==from.slug&&slug!==to.slug))return undefined;
    const direction=slug===from.slug?"out" as const:"in" as const;
    if(archived.slug!==(direction==="out"?to.slug:from.slug))return undefined;
    const name=(full?full[3]:short![3]).trim().replace(/\s+#\d+$/u,"");
    const role=full?(full[4].split(",")[1]?.trim()??""):short![2];
    if(!validName(name)||!validRole(role))return undefined;
    const preference=Boolean(full&&/^de preferencia de$/i.test(full[2]));
    const action=preference?(direction==="out"?"Derechos de preferencia cedidos":"Derechos de preferencia recibidos"):(direction==="out"?"Derechos cedidos":"Derechos recibidos");
    return {direction,otherClub:direction==="out"?toText:fromText,preference,short:Boolean(short),row:{name,role,action,group:"Jugadores" as const}};
  };
  const clauses=item.description.trim().split(/\.\s+(?=(?:(?:Asimismo|Además),\s+)?El club\s)/iu);
  const first=parse(clauses[0]);
  if(!first)return undefined;
  if(item.exchange){
    // The live parser records the first clause direction even for an exchange.
    // Validate that hint, then discard it as a card-wide direction.
    if((item.direction&&item.direction!==first.direction)||clauses.length!==2||first.preference||first.short)return undefined;
    const second=parse(clauses[1]);
    if(!second||second.preference||second.short||first.direction===second.direction||
      first.row.name.normalize("NFC").toLowerCase()===second.row.name.normalize("NFC").toLowerCase())return undefined;
    return {transfer:{direction:undefined,otherClub:item.otherClub,heading:"INTERCAMBIO DE DERECHOS CON",exchange:true},rows:[first.row,second.row]};
  }
  if(clauses.length!==1||!item.direction||item.direction!==first.direction)return undefined;
  return {transfer:{direction:first.direction,otherClub:item.otherClub,heading:first.preference?
    (first.direction==="out"?"DERECHOS DE PREFERENCIA CEDIDOS A":"DERECHOS DE PREFERENCIA RECIBIDOS DE"):
    (first.direction==="out"?"DERECHOS CEDIDOS A":"DERECHOS RECIBIDOS DE")},rows:[first.row]};
}

