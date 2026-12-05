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
export type MlbRawValidationIssue={index:number|null;field:string};
export type MlbRawValidation={records:MlbRawTransaction[]|null;issue:MlbRawValidationIssue|null};
export function validateMlbRawTransactions(payload:unknown):MlbRawValidation{
 const invalid=(index:number|null,field:string):MlbRawValidation=>({records:null,issue:{index,field}});
 if(!object(payload)||!Array.isArray(payload.transactions))return invalid(null,"transactions");
 const rows:MlbRawTransaction[]=[];
 for(const [index,r] of payload.transactions.entries()){
  if(!object(r))return invalid(index,"record");
  if(!positiveId(r.id))return invalid(index,"id");
  if(typeof r.description!=="string"||!r.description.trim())return invalid(index,"description");
  if(!(r.date==null||dateValue(r.date)))return invalid(index,"date");
  if(!(r.effectiveDate==null||dateValue(r.effectiveDate)))return invalid(index,"effectiveDate");
  if(!optionalText(r.typeCode))return invalid(index,"typeCode");
  if(!optionalText(r.typeDesc))return invalid(index,"typeDesc");
  const date=r.effectiveDate??r.date;
  if(!dateValue(date))return invalid(index,"dateMissing");
  const person=entity(r.person,"fullName"),fromTeam=entity(r.fromTeam,"name"),toTeam=entity(r.toTeam,"name");
  if(person===undefined)return invalid(index,"person");
  if(fromTeam===undefined)return invalid(index,"fromTeam");
  if(toTeam===undefined)return invalid(index,"toTeam");
  rows.push({id:r.id,date,sourceDate:dateValue(r.date)?r.date:null,effectiveDate:dateValue(r.effectiveDate)?r.effectiveDate:null,description:r.description,typeCode:r.typeCode??null,typeDesc:r.typeDesc??null,person,fromTeam,toTeam});
 }
 return {records:rows,issue:null};
}
export function parseMlbRawTransactions(payload:unknown):MlbRawTransaction[]|null{
 return validateMlbRawTransactions(payload).records;
}
