/** Non-person consideration evidence is separate from the player's direction and history identity. */
export type MlbConsiderationKind="cash"|"future"|"ptbnl"|"ptbnl_or_cash"|"named_later";
export type MlbConsiderationTerm={kind:MlbConsiderationKind;fromTeamId:number;toTeamId:number};
export type MlbConsiderationEvidence={sourceDescription:string;terms:MlbConsiderationTerm[]};
type Club={id:number;name:string};
type RawTrade={typeCode?:string;typeDesc?:string;description?:string;person?:{id?:number;fullName?:string}|null;fromTeam?:{id?:number;name?:string}|null;toTeam?:{id?:number;name?:string}|null};
const normalize=(s:string)=>s.normalize("NFC").replace(/\s+/g," ").trim();
const phraseKinds:readonly [RegExp,MlbConsiderationKind][]=[
 [/^(?:a )?player to be named later or cash(?: considerations)?$/i,"ptbnl_or_cash"],
 [/^cash(?: considerations)? or (?:a )?player to be named later$/i,"ptbnl_or_cash"],
 [/^cash(?: considerations)?$/i,"cash"],
 [/^future considerations$/i,"future"],
 [/^(?:a )?player to be named later$/i,"ptbnl"],
];
function termAtEnd(segment:string):MlbConsiderationKind|null{
 const s=segment.trim().replace(/\.$/,"").trim();
 const candidates=[s];
 const and=s.toLowerCase().lastIndexOf(" and "),comma=s.lastIndexOf(",");
 if(and>=0)candidates.push(s.slice(and+5).trim());
 if(comma>=0)candidates.push(s.slice(comma+1).trim());
 for(const candidate of candidates){
  for(const [pattern,kind] of phraseKinds)if(pattern.test(candidate))return kind;
 }
 return null;
}
export function classifyMlbConsiderations(row:RawTrade,clubId:number,clubs:readonly Club[],confirmedPlayer:boolean):MlbConsiderationEvidence|undefined{
 if(row.typeCode!=="TR"||row.typeDesc?.trim().toLowerCase()!=="trade"||typeof row.description!=="string")return;
 const from=clubs.find(c=>c.id===row.fromTeam?.id),to=clubs.find(c=>c.id===row.toTeam?.id);
 if(!from||!to||from.id===to.id||![from.id,to.id].includes(clubId))return;
 if((row.fromTeam?.name&&normalize(row.fromTeam.name)!==from.name)||(row.toTeam?.name&&normalize(row.toTeam.name)!==to.name))return;
 const named=!!row.person?.fullName?.trim();
 if(named&&!confirmedPlayer)return;
 if(!named&&row.person!=null)return;
 const desc=normalize(row.description),matches:Array<{origin:Club;destination:Club;sent:string;tail:string}>=[];
 for(const [origin,destination] of [[from,to],[to,from]]){
  const prefix=origin.name+" traded ",marker=" to "+destination.name;
  if(!desc.toLowerCase().startsWith(prefix.toLowerCase()))continue;
  const rest=desc.slice(prefix.length),at=rest.toLowerCase().indexOf(marker.toLowerCase());
  if(at<0)continue;
  const tail=rest.slice(at+marker.length);
  if(tail&&!/^(?:\s+(?:for|in exchange for)\b|\.)/i.test(tail))continue;
  matches.push({origin,destination,sent:rest.slice(0,at),tail});
 }
 if(matches.length!==1)return;
 const {origin,destination,sent,tail}=matches[0],terms:MlbConsiderationTerm[]=[];
 const first=termAtEnd(sent),reciprocal=tail.match(/^\s+(?:for|in exchange for)\s+(.+)$/i);
 const second=reciprocal?termAtEnd(reciprocal[1]):null;
 if(first)terms.push({kind:first,fromTeamId:origin.id,toTeamId:destination.id});
 if(second)terms.push({kind:second,fromTeamId:destination.id,toTeamId:origin.id});
 // A subsequent confirmation is a real named player's move, not a new placeholder.
 if(named&&confirmedPlayer&&from.id===origin.id&&to.id===destination.id&&/^\.\s+Player named later in the [\p{L}\p{M} .'-]+ trade\.$/iu.test(tail)){
  terms.push({kind:"named_later",fromTeamId:origin.id,toTeamId:destination.id});
 }
 if(!named&&!terms.some(t=>t.kind!=="named_later"&&t.fromTeamId===from.id&&t.toTeamId===to.id))return;
 return terms.length?{sourceDescription:row.description,terms}:undefined;
}
const labels:Record<MlbConsiderationKind,string>={cash:"Compensación económica",future:"Contraprestaciones futuras",ptbnl:"Jugador por designar posteriormente",ptbnl_or_cash:"Jugador por designar posteriormente o compensación económica",named_later:"Jugador designado posteriormente"};
export function mlbConsiderationNotes(evidence:MlbConsiderationEvidence|undefined,clubs:readonly Club[],clubId:number):string[]{
 if(!evidence||typeof evidence.sourceDescription!=="string"||!Array.isArray(evidence.terms))return [];
 const result:string[]=[];
 for(const term of evidence.terms){
  if(!term||!Object.prototype.hasOwnProperty.call(labels,term.kind)||term.fromTeamId===term.toTeamId||![term.fromTeamId,term.toTeamId].includes(clubId))continue;
  const from=clubs.find(c=>c.id===term.fromTeamId),to=clubs.find(c=>c.id===term.toTeamId);
  if(!from||!to)continue;
  const note=term.kind==="named_later"?"La fuente identifica al jugador como designado posteriormente en un intercambio anterior.":labels[term.kind]+": "+from.name+" → "+to.name+".";
  if(!result.includes(note))result.push(note);
 }
 return result;
}
