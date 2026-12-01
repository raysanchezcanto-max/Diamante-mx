#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const file=path.join(root,"data/lmp-movement-archive.json");
const key=r=>r.date+"|"+r.description.normalize("NFC").replace(/\s+/g," ").trim();
function parseRecord(item){
 const date=typeof item?.transactionDate==="string"?item.transactionDate.trim():"";
 const description=typeof item?.description==="string"?item.description.trim():"";
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!description)return null;
 const parsed=new Date(date+"T12:00:00Z");
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
 return {date,description};
}
function mergeRecords(existing,incoming){
 const rows=new Map(existing.map(r=>[key(r),r]));
 for(const row of incoming)if(!rows.has(key(row)))rows.set(key(row),row);
 return [...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)||key(a).localeCompare(key(b),"es"));
}
async function capture({write=false,fetcher=fetch}={}){
 const directory=fs.readFileSync(path.join(root,"lib/lmpClubDirectory.ts"),"utf8");
 const clubs=[...directory.matchAll(/slug:"([a-z]+)",id:(\d+)/g)].map(([,slug,id])=>({slug,id:Number(id)}));
 clubs.push({slug:"algodoneros",id:5482});
 if(clubs.length!==10||new Set(clubs.map(c=>c.slug)).size!==10||new Set(clubs.map(c=>c.id)).size!==10)throw Error("Expected ten unique clubs");
 const original=fs.readFileSync(file,"utf8");
 const archive=JSON.parse(original);
 if(archive.version!==1||!archive.clubs||Array.isArray(archive.clubs)||typeof archive.clubs!=="object")throw Error("Invalid archive");
 const report=[];
 for(const {slug,id} of clubs){
  const existing=archive.clubs[slug]??[];
  if(!Array.isArray(existing)||existing.some(r=>!parseRecord({transactionDate:r.date,description:r.description})))throw Error("Invalid stored records: "+slug);
  try{
   const response=await fetcher("https://api.lmp.mx/3.0.0/teams/"+id+"/movements?limit=50",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error("HTTP "+response.status);
   const payload=await response.json();
   const records=payload?.response?.movements;
   if(!Array.isArray(records)||!records.length)throw Error("Empty or invalid feed");
   const parsed=records.map(parseRecord);
   if(parsed.some(r=>!r))throw Error("Malformed record; existing archive retained");
   const merged=mergeRecords(existing,parsed);
   archive.clubs[slug]=merged;
   report.push({club:slug,received:parsed.length,added:merged.length-existing.length,total:merged.length,status:"OK"});
  }catch(error){report.push({club:slug,received:0,added:0,total:existing.length,status:String(error.message)});}
 }
 const changed=report.some(r=>r.added>0);
 if(write&&changed){
  if(fs.readFileSync(file,"utf8")!==original)throw Error("Archive changed concurrently; retry");
  const temporary=file+"."+process.pid+".tmp";
  try{fs.writeFileSync(temporary,JSON.stringify(archive,null,2)+"\n",{flag:"wx"});fs.renameSync(temporary,file);}
  finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
 }
 return {report,changed,write,failed:report.filter(r=>r.status!=="OK").length};
}
module.exports={parseRecord,mergeRecords,capture};
if(require.main===module){
 if(process.argv.slice(2).some(a=>a!=="--write"))throw Error("Only --write is supported");
 capture({write:process.argv.includes("--write")}).then(result=>{
  console.table(result.report);
  console.log(result.write?"Write mode":"Dry run; no files changed",result.changed?"New records available":"No new records", "Failed clubs:",result.failed);
  if(result.failed)process.exitCode=1;
 }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
