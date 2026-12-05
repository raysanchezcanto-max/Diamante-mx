/** Read-only official MLB evidence. Never translate, merge, deduplicate or infer participants here. */
type JsonObject=Record<string,unknown>;
type EntityRef={id:number|null;name:string|null};
export type MlbRawTransaction={id:number;date:string;sourceDate:string|null;effectiveDate:string|null;description:string;typeCode:string|null;typeDesc:string|null;person:EntityRef|null;fromTeam:EntityRef|null;toTeam:EntityRef|null};
const object=(v:unknown):v is JsonObject=>!!v&&typeof v==="object"&&!Array.isArray(v);
const positiveId=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
function dateValue(v:unknown):v is string{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+"T12:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
const optionalText=(v:unknown):v is string|null|undefined=>v==null||typeof v==="string";
function entity(v:unknown,nameKey:string):EntityRef|null|undefined{
 if(v==null)return null;
 if(!object(v)||!(v.id==null||positiveId(v.id))||!optionalText(v[nameKey]))return undefined;
 return {id:positiveId(v.id)?v.id:null,name:typeof v[nameKey]==="string"?v[nameKey] as string:null};
}
export function parseMlbRawTransactions(payload:unknown):MlbRawTransaction[]|null{
 if(!object(payload)||!Array.isArray(payload.transactions))return null;
 const rows:MlbRawTransaction[]=[];
 for(const r of payload.transactions){
  if(!object(r)||!positiveId(r.id)||typeof r.description!=="string"||!r.description.trim()||
   !(r.date==null||dateValue(r.date))||!(r.effectiveDate==null||dateValue(r.effectiveDate))||
   !optionalText(r.typeCode)||!optionalText(r.typeDesc))return null;
  const date=r.effectiveDate??r.date;
  if(!dateValue(date))return null;
  const person=entity(r.person,"fullName"),fromTeam=entity(r.fromTeam,"name"),toTeam=entity(r.toTeam,"name");
  if(person===undefined||fromTeam===undefined||toTeam===undefined)return null;
  rows.push({id:r.id,date,sourceDate:dateValue(r.date)?r.date:null,effectiveDate:dateValue(r.effectiveDate)?r.effectiveDate:null,description:r.description,typeCode:r.typeCode??null,typeDesc:r.typeDesc??null,person,fromTeam,toTeam});
 }
 // A valid empty response is explicit, not evidence of historical completeness.
 return rows;
}
