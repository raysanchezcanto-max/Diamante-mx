"use strict";
// Read-only shadow audit. Never authorizes aliases, never writes archive, never runs scheduled tasks.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {auditClub}=require("./audit-mlb-history-reconciliation.cjs");
const {planClub}=require("./plan-mlb-history-aliases.cjs");
const {emptyLedger,append,replay,approvedAliases}=require("./mlb-alias-ledger.cjs");
const CLUBS=[108,109,110,111,112,113,114,115,116,117,118,119,120,121,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,158];
const PIN={sourceCommit:"1d902ac0e6c9bbfb5d23936adaba0f350db19ddf",archiveBlob:"4d38150e7e22deeae6ec71607653626d434c436b",snapshotBlob:"0a0c69252e3fd0b5240213e3c3a3a4380259930b",reportSHA256:"f2351380f51c66cf2f91979583229166dfcfd956a9273c6cad0775546bce5f02",observedAt:"2026-12-05T08:58:23.070Z"};
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const key=p=>JSON.stringify([p.clubId,p.canonicalKey,p.alternateKey,p.evidence.person.id]);
function load(){
 const root=path.join(__dirname,".."),qaPath="docs/audits/mlb-alias-qa-2026-12-05.json",file=path.join(root,"data/mlb-movement-archive.json");
 const bytes=fs.readFileSync(file),q=fs.readFileSync(path.join(root,qaPath));
 check(blob(bytes)===PIN.archiveBlob&&blob(q)===PIN.snapshotBlob,"Pinned shadow base changed; stop, do not silently rebase evidence");
 const archive=JSON.parse(bytes),qa=JSON.parse(q);
 check(qa.sourceCommit===PIN.sourceCommit&&qa.archiveBlob===PIN.archiveBlob&&qa.sourceReportSHA256===PIN.reportSHA256&&qa.coverage===30&&qa.errors.length===0&&qa.proposals.length===18,"Invalid QA source");
 const origin={sourceCommit:PIN.sourceCommit,archiveBlob:PIN.archiveBlob,reportSHA256:PIN.reportSHA256,reference:qaPath+"@"+PIN.snapshotBlob,observedAt:PIN.observedAt,coverage:"complete"};
 let ledger=emptyLedger();
 for(const p of qa.proposals){
  check(p.clubId!==108&&p.canonicalId!==941367,"Excluded candidate");
  ledger=append(ledger,archive,{type:"propose",actionId:"qa-20261205:"+p.clubId+":"+p.canonicalId+":"+p.alternateId,actor:"qa-import-simulation",at:PIN.observedAt,reason:"Pinned QA proposal; no operational approval",proposal:p,origin});
 }
 const state=replay(ledger,archive);
 check(state.entries.length===18&&state.entries.every(e=>e.status==="proposed")&&approvedAliases(ledger,archive).length===0,"Unexpected ledger status");
 return {archive,ledger,entries:state.entries,file,bytes};
}
function compare(clubId,saved,live,raw,entries){
 const audit=auditClub(saved,live),plan=planClub(clubId,saved,live,raw);
 const known=entries.filter(e=>e.proposal.clubId===clubId),used=new Set(),decisions=[];
 for(const d of plan.decisions){
  if(d.kind!=="proposed-alias"){decisions.push({kind:"source-review",reason:d.reason,liveKey:d.liveKey,archivedKeys:d.archivedKeys});continue;}
  const found=known.find(e=>key(e.proposal)===key(d));
  if(!found){
   const overlaps=known.some(e=>[e.proposal.canonicalId,e.proposal.alternateId].some(id=>id===d.canonicalId||id===d.alternateId));
   decisions.push({kind:overlaps?"ledger-conflict":"new-proposal",canonicalId:d.canonicalId,alternateId:d.alternateId,player:d.player});continue;
  }
  used.add(found.entryId);
  decisions.push({kind:equal(found.proposal,d)?"known-proposal":"evidence-changed",canonicalId:d.canonicalId,alternateId:d.alternateId,player:d.player,status:found.status});
 }
 for(const e of known)if(!used.has(e.entryId))decisions.push({kind:"not-reconfirmed",canonicalId:e.proposal.canonicalId,alternateId:e.proposal.alternateId,player:e.proposal.player,status:e.status});
 return {clubId,saved:saved.length,live:live.length,exact:audit.exact,metadata:audit.metadata,newCandidates:audit.newCandidates,otherId:audit.otherId,ambiguous:audit.ambiguous,changedText:audit.changedText,invalid:audit.invalidSaved.length+audit.invalidLive.length,rawCoverage:raw?.coverage??"not-needed",decisions,applied:0};
}
async function get(path,partial=false){
 const response=await fetch("https://diamante-mx.vercel.app/api/history/"+path,{cache:"no-store",signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}});
 if(!response.ok&&!(partial&&response.status===503))throw Error("HTTP "+response.status);
 const data=await response.json();
 if(!response.ok&&data.coverage==="complete")throw Error("Inconsistent raw status");
 return data;
}
async function main(){
 const {archive,ledger,entries,file,bytes}=load(),before=JSON.stringify(ledger),results=[],errors=[];
 for(let i=0;i<CLUBS.length;i+=5){
  const batch=await Promise.allSettled(CLUBS.slice(i,i+5).map(async clubId=>{
   const saved=archive.clubs[String(clubId)],capture=await get("mlb/"+clubId);
   check(capture.clubId===clubId&&capture.sourceStatus==="connected"&&Array.isArray(capture.items)&&Array.isArray(saved),"Capture incomplete");
   const audit=auditClub(saved,capture.items);
   const raw=audit.otherId?await get("mlb-raw/"+clubId,true):null;
   const output=compare(clubId,saved,capture.items,raw,entries);
   check(equal(output,compare(clubId,saved,capture.items,raw,entries)),"Non-deterministic comparison");
   return output;
  }));
  batch.forEach((x,j)=>x.status==="fulfilled"?results.push(x.value):errors.push({clubId:CLUBS[i+j],error:String(x.reason)}));
 }
 const totals=Object.fromEntries(["saved","live","exact","metadata","newCandidates","otherId","ambiguous","changedText","invalid","applied"].map(k=>[k,results.reduce((n,r)=>n+r[k],0)]));
 const decisions=results.flatMap(r=>r.decisions.map(d=>({clubId:r.clubId,...d}))),counts={};
 for(const d of decisions)counts[d.kind]=(counts[d.kind]||0)+1;
 check(JSON.stringify(ledger)===before&&approvedAliases(ledger,archive).length===0&&sha(fs.readFileSync(file))===sha(bytes),"Shadow mutated state");
 console.log(JSON.stringify({mode:"shadow-read-only",coverage:results.length,totals,counts,ledgerProposed:entries.length,ledgerApproved:0,errors,decisions},null,2));
 if(errors.length||totals.invalid||totals.ambiguous||totals.changedText||decisions.some(d=>d.kind!=="known-proposal"))process.exitCode=1;
}
function selfTest(){
 const {archive,ledger,entries}=load();assert.equal(entries.length,18);
 // Deterministic shadow classification only; production feed is not used in build.
 const e=entries[0],p=e.proposal,rows=archive.clubs[String(p.clubId)],a=rows.find(r=>r.key===p.canonicalKey);
 const b={...a,key:p.alternateKey},ev={...p.evidence};
 const raw={clubId:p.clubId,sourceStatus:"connected",coverage:"complete",upstreamStatus:200,receivedCount:2,recordCount:2,rejectedCount:0,records:[{id:p.canonicalId,...ev},{id:p.alternateId,...ev}]};
 const only=[e],result=compare(p.clubId,rows,[b],raw,only);
 assert.equal(result.decisions[0].kind,"known-proposal");assert.equal(result.applied,0);
 assert.equal(compare(p.clubId,rows,[b],raw,[]).decisions[0].kind,"new-proposal");
 const altered={...raw,records:raw.records.map(r=>({...r,description:"different official text"}))};
 assert.equal(compare(p.clubId,rows,[b],altered,only).decisions[0].kind,"evidence-changed");
 const partial=compare(p.clubId,rows,[b],{...raw,coverage:"partial"},only);
 assert.deepEqual(partial.decisions.map(d=>d.kind),["source-review","not-reconfirmed"]);
 assert.equal(compare(p.clubId,rows,[],null,only).decisions[0].kind,"not-reconfirmed");
 const copy=structuredClone(archive);copy.clubs[String(p.clubId)].push(b);
 assert.throws(()=>replay(ledger,copy),/Alternate already exists/);
 assert.equal(approvedAliases(ledger,archive).length,0);
 console.log("MLB shadow QA: proposal identity, evidence drift, partial source, expired feed, existing alternate and zero activation OK");
}
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();
 else if(process.argv.length===2)main().catch(e=>{console.error(String(e));process.exitCode=1;});
 else{console.error("Read-only audit or --self-test only");process.exitCode=1;}
}
