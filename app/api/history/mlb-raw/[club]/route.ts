import {getMlbClub} from "../../../../../lib/mlbClubDirectory";
import {validateMlbRawTransactions,type MlbRawValidationIssue,type MlbRawTransaction} from "../../../../../lib/mlbRawTransactions";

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
 const result=(sourceStatus:"connected"|"unavailable",records:MlbRawTransaction[]|null,upstreamStatus:number|null,validationIssue:MlbRawValidationIssue|null=null)=>
  Response.json({clubId:team.id,startDate,endDate,sourceStatus,upstreamStatus,recordCount:records?.length??0,records:records??[],validationIssue},{status:sourceStatus==="connected"?200:503,headers});
 try{
  const response=await fetch("https://statsapi.mlb.com/api/v1/transactions?teamId="+team.id+"&startDate="+startDate+"&endDate="+endDate,{cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!response.ok)return result("unavailable",null,response.status);
  const {records,issue}=validateMlbRawTransactions(await response.json());
  return result(records===null?"unavailable":"connected",records,response.status,issue);
 }catch{return result("unavailable",null,null);}
}
