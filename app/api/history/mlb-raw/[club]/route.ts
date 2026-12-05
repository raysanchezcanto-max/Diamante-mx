import {getMlbClub} from "../../../../../lib/mlbClubDirectory";
import {inspectMlbRawTransactions,type MlbRawInspection} from "../../../../../lib/mlbRawTransactions";

export const dynamic="force-dynamic";
const mxDate=(date:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);

// Separate diagnostic endpoint: fixed official upstream, 30 allowlisted clubs, 90-day window.
export async function GET(_request:Request,context:{params:Promise<{club:string}>}){
 const {club}=await context.params;
 const team=/^\d{3}$/.test(club)?getMlbClub(Number(club)):null;
 const headers={"Cache-Control":"no-store"};
 if(!team)return Response.json({error:"Unknown MLB club"},{status:404,headers});
 const end=new Date(),start=new Date(end);start.setUTCDate(start.getUTCDate()-90);
 const startDate=mxDate(start),endDate=mxDate(end);
 const result=(inspection:MlbRawInspection|null,upstreamStatus:number|null)=>{
  const coverage=inspection?.coverage??"unavailable";
  const sourceStatus=coverage==="complete"?"connected":coverage==="partial"?"partial":"unavailable";
  return Response.json({clubId:team.id,startDate,endDate,sourceStatus,coverage,upstreamStatus,receivedCount:inspection?.receivedCount??null,recordCount:inspection?.records.length??0,rejectedCount:inspection?.rejectedRecords.length??0,records:inspection?.records??[],rejectedRecords:inspection?.rejectedRecords??[],validationIssue:inspection?.issue??null},{status:coverage==="complete"?200:503,headers});
 };
 try{
  const response=await fetch("https://statsapi.mlb.com/api/v1/transactions?teamId="+team.id+"&startDate="+startDate+"&endDate="+endDate,{cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!response.ok)return result(null,response.status);
  const inspection=inspectMlbRawTransactions(await response.json());
  return result(inspection,response.status);
 }catch{return result(null,null);}
}
