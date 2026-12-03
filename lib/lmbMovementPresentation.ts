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

