#!/usr/bin/env node
"use strict";
// Read-only plan: no archive writes, no mutations to the existing capture jobs.
const normalize=s=>s.normalize("NFC").replace(/\s+/g," ").trim();
const metadata=["tradeDirection","tradeCounterpart","tradeConsiderations"];
const flags=["isConfirmedSigning","isConfirmedWaiverClaim","isConfirmedRelease"];
function officialKey(row){
 if(!row||typeof row.key!=="string"||typeof row.date!=="string"||typeof row.label!=="string"||typeof row.description!=="string"||!(row.player===null||typeof row.player==="string"))return null;
 const m=row.key.match(/^([1-9]\d*-\d{4}-\d{2}-\d{2})(?:\|(.+))?$/);
 if(!m||m[1].slice(-10)!==row.date)return null;
 if(m[2])try{
  const v=JSON.parse(m[2]);
  if(!Array.isArray(v)||v.length!==4||v[0]!==row.date||v[1]!==row.label||v[2]!==(row.player??"")||typeof v[3]!=="string"||normalize(v[3])!==normalize(row.description))return null;
 }catch{return null;}
 return m[1];
}
const identity=r=>{const key=officialKey(r);return key?JSON.stringify([key,r.date,r.label,r.player]):null;};
const textIdentity=r=>JSON.stringify([r.date,r.label,r.player,normalize(r.description)]);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function conflict(a,b){
 return metadata.some(k=>a[k]!=null&&b[k]!=null&&!equal(a[k],b[k]))||
 flags.some(k=>typeof a[k]==="boolean"&&typeof b[k]==="boolean"&&a[k]!==b[k]);
}
function auditClub(saved,live){
 if(!Array.isArray(saved)||!Array.isArray(live))throw Error("Invalid club arrays");
 const byIdentity=new Map(),byText=new Map(),liveIdentities=new Map(),matched=new Set();
 const push=(map,k,v)=>{if(k!==null){const list=map.get(k)??[];list.push(v);map.set(k,list);}};
 const invalidSaved=[],invalidLive=[];
 saved.forEach((r,index)=>{const k=identity(r);if(!k){invalidSaved.push(index);return;}push(byIdentity,k,{r,index});push(byText,textIdentity(r),{r,index});});
 live.forEach((r,index)=>{const k=identity(r);if(!k){invalidLive.push(index);return;}push(liveIdentities,k,index);});
 const result={saved:saved.length,live:live.length,exact:0,metadata:0,newCandidates:0,otherId:0,changedText:0,ambiguous:0,invalidSaved,invalidLive,unmatchedArchived:0,details:[]};
 for(const [index,r] of live.entries()){
  const key=identity(r);if(!key)continue;
  const m=byIdentity.get(key)??[];
  if(liveIdentities.get(key).length!==1||m.length>1||m.some(x=>conflict(r,x.r))){
   result.ambiguous++;result.details.push({kind:"ambiguous",index,key:r.key,player:r.player,archivedKeys:m.map(x=>x.r.key)});continue;
  }
  if(m.length===1){
   const prior=m[0];
   if(normalize(r.description)!==normalize(prior.r.description)){
    result.changedText++;result.details.push({kind:"changedText",index,key:r.key,player:r.player,archivedKey:prior.r.key});continue;
   }
   matched.add(prior.index);result.exact++;
   const fields=metadata.filter(k=>r[k]!=null&&prior.r[k]==null);
   if(fields.length){result.metadata++;result.details.push({kind:"metadata",index,key:r.key,player:r.player,archivedKey:prior.r.key,fields});}
   continue;
  }
  result.newCandidates++;
  const near=(byText.get(textIdentity(r))??[]).filter(x=>officialKey(x.r)!==officialKey(r));
  if(near.length){result.otherId++;result.details.push({kind:"otherId",index,key:r.key,player:r.player,archivedKeys:near.map(x=>x.r.key)});}
 }
 result.unmatchedArchived=saved.length-matched.size;
 return result;
}
module.exports={officialKey,auditClub};
async function main(){
 const archive=require("../data/mlb-movement-archive.json");
 const ids=[108,109,110,111,112,113,114,115,116,117,118,119,120,121,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,158];
 const results=[],errors=[];
 for(let i=0;i<ids.length;i+=5){
  const batch=await Promise.allSettled(ids.slice(i,i+5).map(async id=>{
   const response=await fetch("https://diamante-mx.vercel.app/api/history/mlb/"+id,{cache:"no-store",signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}});
   if(!response.ok)throw Error("HTTP "+response.status);
   const data=await response.json();
   if(data.clubId!==id||data.sourceStatus!=="connected"||!Array.isArray(data.items)||!Array.isArray(archive.clubs[String(id)]))throw Error("Incomplete source or archive");
   return {id,...auditClub(archive.clubs[String(id)],data.items)};
  }));
  batch.forEach((r,j)=>r.status==="fulfilled"?results.push(r.value):errors.push({id:ids[i+j],error:String(r.reason)}));
 }
 const totals=Object.fromEntries(["saved","live","exact","metadata","newCandidates","otherId","changedText","ambiguous","unmatchedArchived"].map(k=>[k,results.reduce((sum,r)=>sum+r[k],0)]));
 const invalid=results.reduce((sum,r)=>sum+r.invalidSaved.length+r.invalidLive.length,0);
 console.log(JSON.stringify({mode:"read-only",checkedAt:new Date().toISOString(),coverage:results.length,totals,invalid,errors,results},null,2));
 if(errors.length||invalid||totals.ambiguous||totals.changedText)process.exitCode=1;
}
if(require.main===module)main().catch(error=>{console.error(String(error));process.exitCode=1;});
