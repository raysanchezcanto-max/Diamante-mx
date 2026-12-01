/** Presentación editorial de un registro oficial; nunca altera los hechos de la fuente. */
export function describeLmpMovement(description: string): {title:string;type:string} {
  const active = /\bactiv(?:a|an|ado|ados|aci[oó]n|aciones|ando|ar|aci[oó]n de|aci[oó]n a)\b/i.test(description)
    || /\b(?:da(?:n)? de alta|alta de|altas de|incorpora(?:n|ci[oó]n)?)\b/i.test(description);
  const inactive = /\b(?:desactiv(?:a|an|ado|ados|ando|ar|aci[oó]n)|inactiv(?:a|an|ando|aci[oó]n)|bajas? de|da(?:n)? de baja)\b/i.test(description);
  const transfer = /\b(?:traspas(?:a|o|ado)|ced(?:e[n]?|i[oó]|idos?)|derechos|intercambio|pr[eé]stamo)\b/i.test(description);
  const signed = /\b(?:contrat(?:a|aci[oó]n)|firma(?:n|do)?|agente libre)\b/i.test(description);

  // Exigir una operación explícita cerca del cargo: una simple mención al
  // mánager en un movimiento de jugador no constituye un cambio técnico.
  const staffAction = /\b(?:da(?:n|mos)? de (?:alta|baja)|designa(?:n|mos)?|nombra(?:n|mos)?|ratifica(?:n|mos)?|contrata(?:n|mos)?|destituye(?:n)?|releva(?:n)?|cesa(?:n)?)\s+(?:(?:como|al|a la|el|la|a|nuevo|nueva)\s+){0,4}(?:m[aá]nager|manager|coach|entrenador(?:a)?|cuerpo t[eé]cnico)\b/i;
  const clauses = description.split(/[;.!?]+/).map(s=>s.trim()).filter(Boolean);
  const staff = clauses.some(s=>staffAction.test(s));
  const playerOperation = clauses.some(s=>/\b(?:activ\w*|inactiv\w*|desactiv\w*|da(?:n|mos)? de (?:alta|baja)|ced\w*|traspas\w*|contrat\w*)\b/i.test(s) &&
    /\b(?:lanzador(?:es|a|as)?|jugador(?:es|a|as)?|receptor(?:es)?|jardinero(?:s)?|pelotero(?:s)?|plantilla de activos|roster activo)\b/i.test(s) &&
    !staffAction.test(s));
  const mixed = staff && playerOperation;
  let type = "Actualización de plantilla";
  if(active && inactive) type="Altas y bajas";
  else if(active) type="Activación";
  else if(inactive) type="Baja de plantilla";
  else if(transfer) type="Traspaso o derechos";
  else if(signed) type="Contratación";

  if (mixed) type = "Movimientos mixtos · Jugadores y cuerpo técnico";
  else if (staff) type = "Cuerpo técnico";

  // Primer nombre o grupo mencionado, sin recortar la descripción oficial.
  // En bajas expresas, rescatar el nombre sin convertir la descripción en un título genérico.
  // Ejemplo: «da de baja al lanzador derecho Jorge Pérez de su reserva extranjera».
  const explicitDeparture=description.match(
    /\b(?:da(?:n)? de baja|desactiv(?:a|an)|inactiv(?:a|an))\s+(?:al?|a la)\s+(?:(?:lanzador(?:a)?|jardinero|receptor|jugador(?:a)? de cuadro)\s+)?(?:(?:derecho|zurdo|derecha|zurda)\s+)?(.+?)(?=\s+de su\b|\s+de la\b|[.;,]|$)/i
  )?.[1]?.trim();
  const departureName=explicitDeparture&&/^[A-ZÁÉÍÓÚÑ][\p{L}.'-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]+){1,3}$/u.test(explicitDeparture)
    ?explicitDeparture:null;

  const actor = description.match(/\b(?:activaci[oó]n de|activ(?:a|an|ando)\s+(?:a|al|en su lugar a)|desactiv(?:a|an|ando)\s+(?:a|al)|inactiv(?:a|an|ando)\s+(?:a|al)|alta de|baja de)\s+([^.;]+)/i)?.[1]
    ?.split(/,\s*desactivando|,\s*inactivando|\s+desactivando|\s+inactivando|\s+para\s+/i)[0]
    ?.trim();
  const actorNames=actor?.replace(/^(?:los|las|el|la)\s+(?:lanzadores?|jugadores? de cuadro|receptores?|jardineros?)\s+/i,"").trim();
  const shortNames=actorNames && actorNames.length>75
    ? actorNames.split(/,\s*/)[0]?.trim() + " y otros"
    : actorNames;
  const names = shortNames && !/\b(?:plantilla|jugadores|lanzadores|receptores)\b/i.test(shortNames) ? shortNames : null;
  // La categoría ya aparece en la píldora superior; el título no debe repetirla.
  // Si la fuente no permite extraer nombres sin ambigüedad, se omite el título.
  const title = names ?? departureName ?? "";
  return {title: staff ? "" : title,type};
}
