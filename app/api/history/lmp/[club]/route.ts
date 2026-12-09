import {getLmpDirectoryClub} from "../../../../../lib/lmpClubDirectory";
import {parseLmpCaptureRecords} from "../../../../../lib/lmpCaptureRecords";

export const dynamic="force-dynamic";

function deploymentHeaders(){
 const headers=new Headers({"Cache-Control":"no-store"});
 const sha=process.env.VERCEL_GIT_COMMIT_SHA??"";
 const host=process.env.VERCEL_URL??"";
 if(/^[a-f0-9]{40}$/.test(sha)&&/^[a-z0-9-]+\.vercel\.app$/.test(host)){
  headers.set("X-Diamante-Commit",sha);
  headers.set("X-Diamante-Deployment",host);
 }
 return headers;
}

// Identity probe only: never calls the league API or returns movement data.
export async function HEAD(_request:Request,context:{params:Promise<{club:string}>}){
 const {club}=await context.params;
 const id=club==="algodoneros"?5482:getLmpDirectoryClub(club)?.id;
 const headers=deploymentHeaders();
 return new Response(null,{status:!id?404:headers.has("X-Diamante-Commit")?200:503,headers});
}

// Read only, ten allowlisted clubs, fixed public upstream, no history merge or localization.
export async function GET(_request:Request,context:{params:Promise<{club:string}>}){
 const {club}=await context.params;
 const id=club==="algodoneros"?5482:getLmpDirectoryClub(club)?.id;
 const headers=deploymentHeaders();
 if(!id)return Response.json({error:"Unknown LMP club"},{status:404,headers});
 const result=(sourceStatus:"connected"|"unavailable",records:ReturnType<typeof parseLmpCaptureRecords>,upstreamStatus:number|null)=>
  Response.json({club,clubId:id,sourceStatus,upstreamStatus,records:records??[]},{status:sourceStatus==="connected"?200:503,headers});
 try{
  const response=await fetch("https://api.lmp.mx/3.0.0/teams/"+id+"/movements?limit=50",{cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!response.ok)return result("unavailable",null,response.status);
  const records=parseLmpCaptureRecords(await response.json());
  return result(records?"connected":"unavailable",records,response.status);
 }catch{return result("unavailable",null,null);}
}
