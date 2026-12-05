import type { MlbClubTransaction } from "./mlbClubContent";
import { MLB_CLUBS } from "./mlbClubDirectory.ts";
import { mlbConsiderationNotes } from "./mlbTradeConsiderations.ts";
type Projected = MlbClubTransaction & {verifiedTradeSource?:string};
type Deal={key:string;origin:string;destination:string;sent:readonly string[];received:readonly string[];source:string};
// Official club statements and transaction logs corroborate each named participant.
// Scope is exact transaction ID/date, club, player and existing description; no fuzzy matching.
const deals:readonly Deal[]=[
 {key:"951271-2026-11-27",origin:"Arizona Diamondbacks",destination:"Pittsburgh Pirates",sent:["Tim Tawa"],received:["Henry Davis"],source:"https://www.mlb.com/press-release/pirates-acquire-infielder-outfielder-tim-tawa-from-arizona"},
 {key:"950804-2026-11-20",origin:"Arizona Diamondbacks",destination:"Boston Red Sox",sent:["Luke Dotson"],received:["Johan Oviedo"],source:"https://www.mlb.com/press-release/red-sox-announce-roster-moves-112026"},
 {key:"950463-2026-11-17",origin:"Baltimore Orioles",destination:"Athletics",sent:["Yaqui Rivera"],received:["Josiah Romeo"],source:"https://www.mlb.com/orioles/roster/transactions/2026/11"},
 {key:"951608-2026-12-01",origin:"Boston Red Sox",destination:"San Diego Padres",sent:["Jarren Duran"],received:["Ryan Lynch","Kannon Kemp","Alex Conover"],source:"https://www.mlb.com/amp/press-release/red-sox-trade-of-jarren-duran-to-san-diego-padres.html"},
 {key:"950612-2026-11-18",origin:"Tampa Bay Rays",destination:"Boston Red Sox",sent:["Nick Fortes"],received:["Angel Roa"],source:"https://www.mlb.com/redsox/press-release/red-sox-acquire-c-nick-fortes-from-tampa-bay-rays"},
 {key:"950348-2026-11-17",origin:"Boston Red Sox",destination:"Athletics",sent:["Raymond Burgos"],received:["Kenya Huggins"],source:"https://www.mlb.com/redsox/news/red-sox-athletics-kenya-huggins-trade"},
 {key:"950357-2026-11-17",origin:"Boston Red Sox",destination:"Kansas City Royals",sent:["Angel Bastardo"],received:["Jack Pineda"],source:"https://www.mlb.com/transactions/2026/11/17/redsox"},
 {key:"947930-2026-11-03",origin:"Boston Red Sox",destination:"St. Louis Cardinals",sent:["Eduardo Rivera"],received:["Juan García"],source:"https://www.mlb.com/press-release/red-sox-trade-lhp-eduardo-rivera-to-st-louis-cardinals"},
 {key:"947273-2026-10-29",origin:"Athletics",destination:"Boston Red Sox",sent:["Jareth Rayo"],received:["Nate Eaton"],source:"https://www.mlb.com/redsox/press-release/red-sox-trade-of-nate-eaton-to-athletics"},
 {"key":"951537-2026-12-01","origin":"Colorado Rockies","destination":"Chicago White Sox","sent":["Garrett Brewer"],"received":["Rikuu Nishida"],"source":"https://www.mlb.com/press-release/colorado-rockies-acquire-infielder-outfielder-rikuu-nishida-from-chicago-white-sox-in-exchange-for-minor-league-left-handed-pitcher-garrett-brewer"},
 {"key":"950779-2026-11-20","origin":"Chicago White Sox","destination":"Philadelphia Phillies","sent":["Jordan Leasure"],"received":["Christian Coppola"],"source":"https://www.mlb.com/whitesox/roster/transactions/2026/11"},
 {"key":"950733-2026-11-19","origin":"Chicago White Sox","destination":"Colorado Rockies","sent":["Luis Castillo","Davis Martin"],"received":["Sean Sullivan","Douglas Veliz"],"source":"https://www.mlb.com/press-release/colorado-rockies-acquire-right-handed-pitchers-luis-castillo-and-davis-martin-from-the-chicago-white-sox-in-exchange-for-left-handed-pitcher-sean-sullivan-and-minor-league-catcher-douglas-veliz"},
 {"key":"951611-2026-12-01","origin":"Colorado Rockies","destination":"Houston Astros","sent":["Jeff Criswell"],"received":["Charlie Weber"],"source":"https://www.mlb.com/astros/news/astros-jeff-criswell-trade"},
 {"key":"951634-2026-12-01","origin":"Milwaukee Brewers","destination":"Houston Astros","sent":["Garrett Stallings"],"received":["Luis De Leon"],"source":"https://www.mlb.com/transactions/2026/12/01/p-2"},
 {"key":"951525-2026-12-01","origin":"Pittsburgh Pirates","destination":"Kansas City Royals","sent":["Jack Brannigan"],"received":["Nolan Hoffman"],"source":"https://www.mlb.com/royals/news/royals-jack-brannigan-trade-with-pirates"},
 {"key":"950608-2026-11-18","origin":"Seattle Mariners","destination":"Kansas City Royals","sent":["Bryce Miller","Logan Evans","José A. Ferrer"],"received":["Maikel Garcia","L.P. Langevin","James McArthur"],"source":"https://www.mlb.com/mariners/press-release/mariners-acquire-3b-maikel-garcia-rhp-james-mcarthur-and-minor-league-rhp-l-p-langevin-from-kansas-city"},
 {"key":"950798-2026-11-20","origin":"Minnesota Twins","destination":"Los Angeles Dodgers","sent":["Royce Lewis"],"received":["Bobby Miller","Francisco Espinoza"],"source":"https://www.mlb.com/press-release/twins-acquire-bobby-miller-and-francisco-espinoza-from-los-angeles-dodgers-for-royce-lewis"},
 {"key":"950283-2026-11-15","origin":"San Francisco Giants","destination":"Milwaukee Brewers","sent":["Ryan Walker"],"received":["Blake Holub","Gavin Perry"],"source":"https://www.mlb.com/brewers/press-release/press-release-brewers-acquire-right-handed-reliever-ryan-walker-from-giants"},
 {"key":"951468-2026-11-30","origin":"New York Yankees","destination":"Seattle Mariners","sent":["José Caballero"],"received":["Michael Rucker","Nathan Taylor"],"source":"https://www.mlb.com/transactions/2026/11/30"},
 {"key":"951607-2026-12-01","origin":"San Francisco Giants","destination":"Toronto Blue Jays","sent":["Carson Seymour"],"received":["Brendan Cellucci"],"source":"https://www.mlb.com/giants/news/giants-trade-carson-seymour-for-brendan-cellucci"},
 {"key":"950791-2026-11-20","origin":"San Francisco Giants","destination":"Tampa Bay Rays","sent":["Christian Koss"],"received":["Cole Stokes"],"source":"https://www.mlb.com/transactions/2026/11/20/p-2"},
 {"key":"949789-2026-11-06","origin":"Washington Nationals","destination":"San Francisco Giants","sent":["Robert Cranz"],"received":["Reiver Sanmartin"],"source":"https://www.mlb.com/transactions/2026/11/06"},
 {"key":"947637-2026-11-01","origin":"San Francisco Giants","destination":"Washington Nationals","sent":["Nate Furman"],"received":["Tony Neubeck"],"source":"https://www.mlb.com/nationals/roster/transactions/2026/11"}
];
const norm=(s:string)=>s.normalize("NFC").replace(/\s+/g," ").trim();
function sameKey(row:MlbClubTransaction,key:string):boolean{
 if(row.date!==key.slice(-10)||row.label!=="Intercambio")return false;
 if(row.key===key)return true;
 // Historical capture used a composite JSON suffix; require all four fields to agree.
 if(!row.key.startsWith(key+"|"))return false;
 try{const suffix=JSON.parse(row.key.slice(key.length+1));return Array.isArray(suffix)&&suffix.length===4&&suffix[0]===row.date&&suffix[1]===row.label&&suffix[2]===(row.player??"")&&typeof suffix[3]==="string"&&norm(suffix[3])===norm(row.description);}catch{return false;}
}
function exactDescription(row:MlbClubTransaction,club:string,player:string):boolean{
 const prefix=club+" registró un intercambio relacionado con "+player;
 const d=norm(row.description);
 return d===prefix+"."||(d.startsWith(prefix+" (")&&/^ \([\p{L} ]+\)\.$/u.test(d.slice(prefix.length)));
}
function verified(row:MlbClubTransaction,club:string):Projected{
 if(!row.player||!exactDescription(row,club,row.player))return row;
 const deal=deals.find(x=>sameKey(row,x.key)&&(club===x.origin||club===x.destination));
 if(!deal)return row;
 const sent=deal.sent.includes(row.player),received=deal.received.includes(row.player);
 if(sent===received)return row;
 const direction=(sent===(club===deal.origin))?"sent":"received";
 const counterpart=club===deal.origin?deal.destination:deal.origin;
 // A conflict is not silently overridden.
 if((row.tradeDirection&&row.tradeDirection!==direction)||(row.tradeCounterpart&&row.tradeCounterpart!==counterpart))return row;
 return {...row,tradeDirection:direction,tradeCounterpart:counterpart,verifiedTradeSource:deal.source};
}
function projectLegacyVerifiedMlbTrades(rows:readonly MlbClubTransaction[],club:string):Projected[]{
 const projected=rows.map(row=>verified(row,club));
 const key="950804-2026-11-20";
 const generic=(r:MlbClubTransaction)=>sameKey(r,key)&&r.player===null&&norm(r.description)===club+" registró un intercambio relacionado con Luke Dotson and Future Considerations (lanzador zurdo).";
 // Do not remove a generic record unless both named participants are present and corroborated.
 const luke=projected.find(r=>sameKey(r,key)&&r.player==="Luke Dotson"&&r.verifiedTradeSource);
 const johan=projected.find(r=>sameKey(r,key)&&r.player==="Johan Oviedo"&&r.verifiedTradeSource);
 if(!luke||!johan||!projected.some(generic))return projected;
 const note=club==="Arizona Diamondbacks"?" Arizona también cede a Boston un jugador por designar posteriormente o una compensación económica.":" Boston también recibe de Arizona un jugador por designar posteriormente o una compensación económica.";
 return projected.filter(r=>!generic(r)).map(r=>r===luke?{...r,description:r.description+note}:r);
}

export function projectVerifiedMlbTrades(rows:readonly MlbClubTransaction[],club:string):Projected[]{
 const clubId=MLB_CLUBS.find(c=>c.name===club)?.id;
 const projected=projectLegacyVerifiedMlbTrades(rows,club);
 const legacyFuture=projected.some(row=>sameKey(row,"950804-2026-11-20")&&row.description.includes("un jugador por designar posteriormente o una compensación económica"));
 return projected.map(row=>{
  if(!clubId||row.label!=="Intercambio"||!row.tradeConsiderations)return row;
  const notes=mlbConsiderationNotes(row.tradeConsiderations,MLB_CLUBS,clubId);
  if(!notes.length)return row;
  // Existing confirmed cash descriptions and the independently verified
  // Dotson/Oviedo historical note must not be repeated or weakened.
  if(row.player){
   const extra=notes.filter(note=>!(note.startsWith("Compensación económica:")&&/a cambio de dinero/i.test(row.description))&&!(note.startsWith("Contraprestaciones futuras:")&&(legacyFuture&&sameKey(row,"950804-2026-11-20")||row.description.includes("un jugador por designar posteriormente o una compensación económica"))));
   return extra.length?{...row,description:row.description+" "+extra.join(" ")}:row;
  }
  // A standalone non-person record remains visible until safely reconciled,
  // but its text must not masquerade as a player.
  return {...row,description:club+" registró una contraprestación en un intercambio. "+notes.join(" ")};
 });
}
