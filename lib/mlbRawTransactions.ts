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

// Keep the strict parser for callers requiring complete coverage. Diagnostic readers
// may inspect valid rows in a partial batch; rejected rows are never classified.
export type MlbRawRejectedRecord={
 index:number;field:string;reason:string;id:number|null;date:string|null;typeCode:string|null;typeDesc:string|null;person:EntityRef|null;fromTeam:EntityRef|null;toTeam:EntityRef|null;
};
export type MlbRawInspection={records:MlbRawTransaction[];receivedCount:number|null;rejectedRecords:MlbRawRejectedRecord[];issue:MlbRawValidationIssue|null;coverage:"complete"|"partial"|"unavailable"};
function rejectionReason(row:JsonObject|null,field:string):string{
 if(!row)return "invalid_record";
 if(field!=="description")return "invalid_field";
 if(!Object.prototype.hasOwnProperty.call(row,"description"))return "missing";
 if(row.description===null)return "null";
 if(typeof row.description!=="string")return "invalid_type";
 return "blank";
}
export function inspectMlbRawTransactions(payload:unknown):MlbRawInspection{
 if(!object(payload)||!Array.isArray(payload.transactions))return {records:[],receivedCount:null,rejectedRecords:[],issue:{index:null,field:"transactions"},coverage:"unavailable"};
 const records:MlbRawTransaction[]=[],rejectedRecords:MlbRawRejectedRecord[]=[];
 for(const [index,value] of payload.transactions.entries()){
  const checked=validateMlbRawTransactions({transactions:[value]});
  if(checked.records){records.push(...checked.records);continue;}
  const row=object(value)?value:null,field=checked.issue?.field??"record";
  const date=dateValue(row?.effectiveDate)?row.effectiveDate:dateValue(row?.date)?row.date:null;
  rejectedRecords.push({index,field,reason:rejectionReason(row,field),id:positiveId(row?.id)?row.id:null,date,typeCode:typeof row?.typeCode==="string"?row.typeCode:null,typeDesc:typeof row?.typeDesc==="string"?row.typeDesc:null,person:entity(row?.person,"fullName")??null,fromTeam:entity(row?.fromTeam,"name")??null,toTeam:entity(row?.toTeam,"name")??null});
 }
 const first=rejectedRecords[0];
 return {records,receivedCount:payload.transactions.length,rejectedRecords,issue:first?{index:first.index,field:first.field}:null,coverage:rejectedRecords.length?(records.length?"partial":"unavailable"):"complete"};
}
