/**
 * Registro editorial de eventos del cuerpo técnico con fuente primaria.
 * No es un catálogo de técnicos actuales: conserva el evento histórico y su fecha.
 * No se crean eventos desde rumores o menciones incidentales.
 */
export type VerifiedStaffKind =
  | "appointment" | "ratification" | "replacement"
  | "interim" | "departure" | "dismissal" | "resignation"
  | "coach-addition" | "coach-departure" | "role-change";

export type VerifiedPersonnelEvent = {
  league: "LMB" | "LMP";
  clubSlug: string;
  date: string;
  person: string;
  role: string;
  kind: VerifiedStaffKind;
  effectiveSeason: string;
  url: string;
  description: string;
  replaces?: string;
  relatedArticleUrls?: readonly string[];
};

const EVENTS: readonly VerifiedPersonnelEvent[] = [
  {
    league:"LMP",clubSlug:"caneros",date:"2026-06-24",person:"Chris Coste",role:"Mánager",
    kind:"ratification",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/caneros-ratifica-a-chris-coste/",
    description:"Cañeros de Los Mochis confirmó la continuidad de Chris Coste como mánager para 2026–27, tras relevar a Félix Fermín al cierre de la temporada anterior. No es una nueva contratación.",
  },
  {
    league:"LMB",clubSlug:"pericos",date:"2026-11-06",person:"Sergio Omar Gastélum",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/sergio-omar-gastelum-regresa-al-timon-de-los-pericos-de-puebla",
    relatedArticleUrls:["https://lmb.com.mx/noticias/sergio-omar-gastelum-se-perfila-para-repetir-con-pericos-la-hazana-del-2023"],
    description:"Pericos anunció el regreso de Sergio Omar Gastélum como mánager para 2027. La entrevista posterior del 23 de noviembre confirma el mismo nombramiento, no un segundo evento.",
  },
  {
    league:"LMP",clubSlug:"charros",date:"2026-09-14",person:"Benjamín Gil",role:"Mánager",
    kind:"ratification",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/presenta-charros-de-jalisco-su-proyecto-para-la-temporada-2026-27-de-la-lmp/",
    description:"Charros confirmó la continuidad de Benjamín Gil al frente del equipo para 2026–27 durante la presentación oficial de su proyecto. No es una nueva contratación.",
  },
  {
    league:"LMB",clubSlug:"leones",date:"2026-11-23",person:"Yadier Molina",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/el-historico-ex-receptor-yadier-molina-es-el-nuevo-manager-de-los-leones-de-yucatan",
    description:"Leones de Yucatán anunció a Yadier Molina como nuevo mánager para 2027. Es un nombramiento de cuerpo técnico, no un alta de jugador.",
  },
  {
    league:"LMB",clubSlug:"saraperos",date:"2026-11-11",person:"Lloyd McClendon",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/lloyd-mcclendon-experiencia-de-grandes-ligas-al-frente-de-saraperos",
    description:"Saraperos de Saltillo anunció a Lloyd McClendon como mánager para 2027, mediante comunicado oficial.",
  },
  {
    league:"LMB",clubSlug:"guerreros",date:"2026-10-20",person:"Asdrúbal Cabrera",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/asdrubal-cabrera-nuevo-manager-de-los-guerreros-de-oaxaca",
    description:"Guerreros de Oaxaca anunció a Asdrúbal Cabrera como su nuevo mánager para la temporada 2027.",
  },
  {
    league:"LMB",clubSlug:"diablos-rojos",date:"2026-10-15",person:"Benjamín Gil",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/benjamin-gil-llega-al-infierno-es-el-nuevo-manager-de-los-diablos-rojos",
    description:"Diablos Rojos del México anunció oficialmente a Benjamín Gil como nuevo mánager para 2027; una presentación posterior no crea un segundo nombramiento.",
  },
  {
    league:"LMB",clubSlug:"dorados",date:"2026-09-03",person:"Tony DeFrancesco",role:"Mánager",
    kind:"appointment",effectiveSeason:"2027",
    url:"https://lmb.com.mx/noticias/tony-defrancesco-sera-el-nuevo-manager-de-los-dorados-de-chihuahua",
    description:"Dorados de Chihuahua anunció la incorporación de Tony DeFrancesco como mánager para la temporada 2027.",
  },
  {
    league:"LMP",clubSlug:"jaguares",date:"2026-11-05",person:"Erik Rodríguez",role:"Mánager",
    kind:"replacement",effectiveSeason:"2026–27",replaces:"Luis Carlos Rivera",
    url:"https://editor.lmp.mx/erik-rodriguez-nuevo-manager-de-jaguares/",
    description:"Jaguares de Nayarit nombró a Erik Rodríguez como nuevo mánager en sustitución de Luis Carlos Rivera. La fuente no atribuye una causa específica a la salida.",
  },
  {
    league:"LMP",clubSlug:"yaquis",date:"2026-06-29",person:"José Mosquera",role:"Mánager",
    kind:"appointment",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/jose-mosquera-sera-el-manager-de-yaquis/",
    description:"Yaquis de Obregón anunció a José Mosquera como nuevo mánager para la temporada 2026–27.",
  },
  {
    league:"LMP",clubSlug:"mayos",date:"2026-05-21",person:"Miguel Tejada",role:"Mánager",
    kind:"appointment",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/miguel-tejada-sera-el-nuevo-manager-de-los-mayos-de-navojoa/",
    description:"Mayos de Navojoa anunció a Miguel Tejada como nuevo mánager para la temporada 2026–27.",
  },
  {
    league:"LMP",clubSlug:"naranjeros",date:"2026-07-23",person:"Gil Velázquez",role:"Coach de banca",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/definido-el-cuerpo-tecnico-de-naranjeros/",
    description:"Naranjeros de Hermosillo anunció la incorporación de Gil Velázquez como coach de banca para 2026–27. Es parte del cuerpo técnico y no un movimiento de jugador.",
  },
  {
    league:"LMP",clubSlug:"naranjeros",date:"2026-07-23",person:"Giovanni Carrara",role:"Coach de pitcheo",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/definido-el-cuerpo-tecnico-de-naranjeros/",
    description:"Naranjeros anunció a Giovanni Carrara como nuevo encargado del cuerpo de lanzadores para 2026–27; anuncio de personal técnico, no movimiento de roster.",
  },
  {
    league:"LMP",clubSlug:"naranjeros",date:"2026-07-23",person:"Mike Jacobs",role:"Coach de bateo",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/definido-el-cuerpo-tecnico-de-naranjeros/",
    description:"Naranjeros presentó a Mike Jacobs como nuevo coach de bateo para la temporada 2026–27; no equivale a alta como jugador.",
  },
  {
    league:"LMP",clubSlug:"naranjeros",date:"2026-07-23",person:"Ever Magallanes",role:"Coach de primera base",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/definido-el-cuerpo-tecnico-de-naranjeros/",
    description:"Naranjeros anunció que Ever Magallanes se sumaría como coach de primera base para 2026–27; no supone un movimiento de roster.",
  },
  {
    league:"LMP",clubSlug:"aguilas",date:"2026-08-18",person:"Adulfo Camacho",role:"Coach de tercera base",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/aguilas-de-mexicali-presenta-su-staff-de-coaches/",
    description:"Águilas de Mexicali anunció la llegada de Adulfo Camacho como coach de tercera base para 2026–27. El nombramiento no implica alta de pelotero.",
  },
  {
    league:"LMP",clubSlug:"naranjeros",date:"2026-05-08",person:"José “Cheo” Moreno",role:"Mánager",
    kind:"appointment",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/naranjeros-anuncia-a-jose-cheo-moreno-como-su-nuevo-manager/",
    description:"Naranjeros de Hermosillo anunció a José “Cheo” Moreno como nuevo mánager para la temporada 2026–27.",
  },
  {
    league:"LMP",clubSlug:"aguilas",date:"2026-03-02",person:"Roberto “Chapo” Vizcarra",role:"Mánager",
    kind:"ratification",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/chapo-vizcarra-es-ratificado-como-manager-de-aguilas-de-mexicali/",
    description:"Águilas de Mexicali ratificó a Roberto “Chapo” Vizcarra como mánager para la temporada 2026–27; no se trata de un nuevo nombramiento.",
  },
  {
    league:"LMP",clubSlug:"venados",date:"2026-02-21",person:"Chris Roberson",role:"Mánager",
    kind:"appointment",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/chris-roberson-toma-el-mando-de-los-venados-de-mazatlan/",
    description:"Venados de Mazatlán presentó oficialmente a Chris Roberson como nuevo mánager para la temporada 2026–27.",
  },
  {
    league:"LMP",clubSlug:"tomateros",date:"2026-08-22",person:"Robinson Cancel",role:"Coach de banca",
    kind:"role-change",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/tomateros-presenta-su-cuerpo-tecnico-para-la-temporada-2026-2027/",
    description:"Tomateros anunció el cambio de Robinson Cancel de coach de bateo a coach de banca; no es una nueva incorporación.",
  },
  {
    league:"LMP",clubSlug:"tomateros",date:"2026-08-22",person:"Gabriel Luckert",role:"Coach de pitcheo",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/tomateros-presenta-su-cuerpo-tecnico-para-la-temporada-2026-2027/",
    description:"Tomateros de Culiacán anunció la incorporación de Gabriel Luckert como coach de pitcheo para 2026–27. Es un anuncio de cuerpo técnico, no un alta de jugador.",
  },
  {
    league:"LMP",clubSlug:"tomateros",date:"2026-08-22",person:"Luis Vázquez",role:"Coach de bullpen",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/tomateros-presenta-su-cuerpo-tecnico-para-la-temporada-2026-2027/",
    description:"Tomateros de Culiacán anunció la incorporación de Luis Vázquez como coach de bullpen para 2026–27. Es un anuncio de cuerpo técnico, no un alta de jugador.",
  },
  {
    league:"LMP",clubSlug:"tomateros",date:"2026-08-22",person:"José Macías",role:"Coach de bateo",
    kind:"coach-addition",effectiveSeason:"2026–27",
    url:"https://editor.lmp.mx/tomateros-presenta-su-cuerpo-tecnico-para-la-temporada-2026-2027/",
    description:"Tomateros de Culiacán anunció la incorporación de José Macías como coach de bateo para 2026–27. Es un anuncio de cuerpo técnico, no un alta de jugador.",
  },
];

export function verifiedPersonnelEventsForClub(
  league: "LMB" | "LMP", clubSlug: string,
): VerifiedPersonnelEvent[] {
  if (!/^[a-z0-9-]+$/.test(clubSlug)) return [];
  return EVENTS.filter(e => e.league === league && e.clubSlug === clubSlug)
    .sort((a,b) => b.date.localeCompare(a.date))
    .map(e => ({...e}));
}

export function staffEventLabel(kind: VerifiedStaffKind): string {
  const labels: Record<VerifiedStaffKind,string> = {
    appointment:"Nombramiento oficial",
    ratification:"Ratificación oficial",
    replacement:"Cambio de mánager confirmado",
    interim:"Designación interina",
    departure:"Salida anunciada",
    dismissal:"Destitución confirmada",
    resignation:"Renuncia confirmada",
    "coach-addition":"Incorporación al cuerpo técnico",
    "coach-departure":"Salida del cuerpo técnico",
    "role-change":"Cambio de cargo dentro del cuerpo técnico",
  };
  return labels[kind];
}
