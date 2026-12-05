#!/usr/bin/env node
"use strict";
// Phase 4B.2: deterministic proposal only. No archive or ledger writes.
const {officialKey,auditClub}=require("./audit-mlb-history-reconciliation.cjs");
const CLUBS=[108,109,110,111,112,113,114,115,116,117,118,119,120,121,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,158];
const META=["tradeDirection","tradeCounterpart","tradeConsiderations"];
const FLAGS=["isConfirmedSigning","isConfirmedWaiverClaim","isConfirmedRelease"];
const norm=s=>s.normalize("NFC").replace(/\s+/g," ").trim();
const nonempty=s=>typeof s==="string"&&s.trim().length>0;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const idOf=r=>{const key=officialKey(r);if(!key)return null;const n=Number(key.split("-")[0]);return positive(n)?n:null;};
const validTeam=t=>t===null||(t&&positive(t.id)&&nonempty(t.name));
function completeEvidence(clubId,raw){
 return raw&&raw.clubId===clubId&&raw.sourceStatus==="connected"&&raw.coverage==="complete"&&raw.upstreamStatus===200&&Array.isArray(raw.records)&&raw.rejectedCount===0&&raw.recordCount===raw.records.length&&raw.receivedCount===raw.records.length;
}
function fingerprint(row,clubId,player,date){
 if(!row||!positive(row.id)||!row.person||!positive(row.person.id)||row.person.name!==player||!nonempty(player)||!validDate(date)||row.date!==date||!validDate(row.sourceDate)||!validDate(row.effectiveDate)||!nonempty(row.typeCode)||!nonempty(row.typeDesc)||!nonempty(row.description)||!validTeam(row.fromTeam)||!validTeam(row.toTeam))return null;
 if(row.fromTeam?.id!==clubId&&row.toTeam?.id!==clubId)return null;
 return {date:row.date,sourceDate:row.sourceDate,effectiveDate:row.effectiveDate,typeCode:row.typeCode,typeDesc:row.typeDesc,description:row.description,person:{id:row.person.id,name:row.person.name},fromTeam:row.fromTeam===null?null:{id:row.fromTeam.id,name:row.fromTeam.name},toTeam:row.toTeam===null?null:{id:row.toTeam.id,name:row.toTeam.name}};
}
function planClub(clubId,saved,live,raw){
 if(!CLUBS.includes(clubId)||!Array.isArray(saved)||!Array.isArray(live))throw Error("Invalid club input");
 const audit=auditClub(saved,live);
 const near=audit.details.filter(d=>d.kind==="otherId");
 const decisions=[],proposals=[];
 const block=(d,reason)=>decisions.push({kind:"review",reason,liveKey:d.key,archivedKeys:d.archivedKeys});
 const candidateRows=new Map();
 for(const d of near){
  if(d.archivedKeys.length===1){const k=d.archivedKeys[0];candidateRows.set(k,(candidateRows.get(k)||0)+1);}
 }
 const bySavedId=new Map(),byLiveId=new Map();
 for(const [rows,map] of [[saved,bySavedId],[live,byLiveId]])for(const row of rows){const id=idOf(row);if(id!==null)map.set(id,(map.get(id)||0)+1);}
 const rawById=new Map();
 if(Array.isArray(raw?.records))for(const row of raw.records){if(!positive(row?.id))continue;const values=rawById.get(row.id)||[];values.push(row);rawById.set(row.id,values);}
 const rawComplete=completeEvidence(clubId,raw);
 for(const d of near){
  if(!rawComplete){block(d,"incomplete-raw-coverage");continue;}
  if(audit.invalidSaved.length||audit.invalidLive.length||audit.ambiguous||audit.changedText){block(d,"unresolved-club-identity");continue;}
  if(d.archivedKeys.length!==1){block(d,"multiple-canonical-candidates");continue;}
  const canonicalKey=d.archivedKeys[0];
  if(candidateRows.get(canonicalKey)!==1){block(d,"multiple-alternate-candidates");continue;}
  const originalRows=saved.filter(r=>r.key===canonicalKey),alternateRows=live.filter(r=>r.key===d.key);
  if(originalRows.length!==1||alternateRows.length!==1){block(d,"key-collision");continue;}
  const a=originalRows[0],b=alternateRows[0],aId=idOf(a),bId=idOf(b);
  if(!aId||!bId||aId===bId||!nonempty(a.player)||a.player!==b.player||a.date!==b.date||a.label!==b.label||norm(a.description)!==norm(b.description)){block(d,"identity-mismatch");continue;}
  if(bySavedId.get(aId)!==1||byLiveId.get(bId)!==1||bySavedId.has(bId)||(byLiveId.get(aId)||0)>1){block(d,"operation-id-collision");continue;}
  if(META.some(k=>a[k]!=null&&b[k]!=null&&!equal(a[k],b[k]))||FLAGS.some(k=>typeof a[k]!=="boolean"||typeof b[k]!=="boolean"||a[k]!==b[k])){block(d,"metadata-conflict");continue;}
  const old=rawById.get(aId)||[],recent=rawById.get(bId)||[];
  if(old.length!==1||recent.length!==1){block(d,"missing-or-ambiguous-raw-id");continue;}
  const first=fingerprint(old[0],clubId,a.player,a.date),second=fingerprint(recent[0],clubId,b.player,b.date);
  if(!first||!second||!equal(first,second)){block(d,"raw-evidence-mismatch");continue;}
  const patch={};
  for(const field of META)if(a[field]==null&&b[field]!=null)patch[field]=structuredClone(b[field]);
  proposals.push({kind:"proposed-alias",clubId,canonicalKey:a.key,alternateKey:b.key,canonicalId:aId,alternateId:bId,player:a.player,date:a.date,label:a.label,evidence:first,metadataPatch:patch});
 }
 // Reject every member of a potential chain, not just the later member.
 const usage=new Map();
 for(const p of proposals)for(const id of [p.canonicalId,p.alternateId])usage.set(id,(usage.get(id)||0)+1);
 for(const p of proposals){if(usage.get(p.canonicalId)!==1||usage.get(p.alternateId)!==1)decisions.push({kind:"review",reason:"alias-chain-or-collision",liveKey:p.alternateKey,archivedKeys:[p.canonicalKey]});else decisions.push(p);}
 return {clubId,mode:"dry-run",savedCount:saved.length,liveCount:live.length,candidates:near.length,proposed:decisions.filter(d=>d.kind==="proposed-alias").length,review:decisions.filter(d=>d.kind==="review").length,decisions};
}
async function get(path,allowPartial=false){
 const response=await fetch("https://diamante-mx.vercel.app/api/history/"+path,{cache:"no-store",signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}});
 if(!response.ok&&!(allowPartial&&response.status===503))throw Error("HTTP "+response.status);
 const data=await response.json();
 if(!response.ok&&data.coverage==="complete")throw Error("Inconsistent HTTP evidence status");
 return data;
}
async function main(){
 const archive=require("../data/mlb-movement-archive.json");
 const results=[],errors=[];
 for(let i=0;i<CLUBS.length;i+=5){
  const batch=await Promise.allSettled(CLUBS.slice(i,i+5).map(async clubId=>{
   const saved=archive.clubs[String(clubId)],live=await get("mlb/"+clubId);
   if(live.clubId!==clubId||live.sourceStatus!=="connected"||!Array.isArray(live.items)||!Array.isArray(saved))throw Error("Incomplete capture or archive");
   const audit=auditClub(saved,live.items);
   const raw=audit.otherId?await get("mlb-raw/"+clubId,true):null;
   return planClub(clubId,saved,live.items,raw);
  }));
  batch.forEach((v,j)=>v.status==="fulfilled"?results.push(v.value):errors.push({clubId:CLUBS[i+j],error:String(v.reason)}));
 }
 const totals=Object.fromEntries(["savedCount","liveCount","candidates","proposed","review"].map(k=>[k,results.reduce((sum,r)=>sum+r[k],0)]));
 console.log(JSON.stringify({mode:"dry-run",coverage:results.length,totals,errors,results},null,2));
 if(errors.length||totals.review)process.exitCode=1;
}
function selfTest(){
 const assert=require("node:assert/strict"),club=109,date="2026-09-08",player="Ryne Nelson";
 const row=(id,extra={})=>({key:id+"-"+date,date,label:"Contratación",description:"Arizona asignó a Ryne Nelson a Reno Aces.",player,isConfirmedSigning:false,isConfirmedWaiverClaim:false,isConfirmedRelease:false,tradeDirection:null,tradeCounterpart:null,...extra});
 const rawRow=(id,extra={})=>({id,date,sourceDate:date,effectiveDate:date,description:"Arizona Diamondbacks sent RHP Ryne Nelson on a rehab assignment to Reno Aces.",typeCode:"ASG",typeDesc:"Assigned",person:{id:669194,name:player},fromTeam:{id:109,name:"Arizona Diamondbacks"},toTeam:{id:2310,name:"Reno Aces"},...extra});
 const raw=(records,extra={})=>({clubId:club,sourceStatus:"connected",coverage:"complete",upstreamStatus:200,receivedCount:records.length,recordCount:records.length,rejectedCount:0,records,...extra});
 const a=row(941730),b=row(942998),e=raw([rawRow(941730),rawRow(942998)]);
 const before=JSON.stringify([a,b,e]),good=planClub(club,[a],[b],e);
 assert.equal(good.proposed,1);assert.equal(good.review,0);
 assert.equal(good.decisions[0].canonicalKey,a.key);assert.equal(good.decisions[0].alternateKey,b.key);
 assert.deepEqual(planClub(club,[a],[b],e),good);assert.equal(JSON.stringify([a,b,e]),before);
 const added=planClub(club,[a],[{...b,tradeDirection:"received"}],e);assert.deepEqual(added.decisions[0].metadataPatch,{tradeDirection:"received"});
 const reject=(saved,live,ev,reason)=>{const p=planClub(club,saved,live,ev);assert.equal(p.proposed,0);assert.ok(p.decisions.some(d=>d.reason===reason),JSON.stringify(p));};
 reject([a],[b],{...e,coverage:"partial"},"incomplete-raw-coverage");
 reject([a],[b],{...e,receivedCount:3},"incomplete-raw-coverage");
 reject([a],[b],{...e,clubId:108},"incomplete-raw-coverage");
 reject([a],[b],raw([rawRow(941730)]),"missing-or-ambiguous-raw-id");
 reject([a],[b],raw([rawRow(941730),rawRow(942998),rawRow(942998)]),"missing-or-ambiguous-raw-id");
 for(const extra of [{effectiveDate:"2026-09-09"},{sourceDate:"2026-09-09"},{typeCode:"SFA"},{typeDesc:"Signed"},{person:{id:99,name:player}},{person:null},{toTeam:{id:123,name:"Other"}},{description:"Different original"},{fromTeam:undefined}]){
  reject([a],[b],raw([rawRow(941730),rawRow(942998,extra)]),"raw-evidence-mismatch");
 }
 reject([{...a,tradeDirection:"received"}],[{...b,tradeDirection:"ceded"}],e,"metadata-conflict");
 reject([a],[{...b,isConfirmedSigning:true}],e,"metadata-conflict");
 reject([a,row(100000)],[b],e,"multiple-canonical-candidates");
 reject([a],[b,row(100001)],e,"multiple-alternate-candidates");
 reject([a,row(942998,{player:"Other",description:"Other"})],[b],e,"operation-id-collision");
 const genericA=row(950973,{player:null,description:"Cambio de número"}),genericB=row(950971,{player:null,description:"Cambio de número"});
 reject([genericA],[genericB],e,"identity-mismatch");
 const empty=planClub(club,[a],[a],null);assert.equal(empty.proposed,0);assert.equal(empty.candidates,0);
 const unrelated=planClub(club,[a,row(123456,{description:"Otro",player:"Otro"})],[b],e);assert.equal(unrelated.savedCount,2);assert.equal(unrelated.proposed,1);
 console.log("MLB dry-run semantic alias planner: OK");
}
module.exports={planClub};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else if(process.argv.length===2)main().catch(e=>{console.error(String(e));process.exitCode=1;});else{console.error("Only read-only simulation or --self-test supported");process.exitCode=1;}}
