"use strict";
// Read-only operator gate. No network, writes, approval, merging or capture invocation.
// Requires a Git checkout with the pinned pilot commit fetched explicitly.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{execFileSync}=require("node:child_process"),assert=require("node:assert/strict");
const {officialKey}=require("./audit-mlb-history-reconciliation.cjs");
const {replay,approvedAliases}=require("./mlb-alias-ledger.cjs");
const PIN={commit:"e9aaadc3e0f1c8712949f4444fd799b2c3f52a95",ledgerBlob:"f7c616113099d27b0e33770e81ef042193bc8eb3",checkpointBlob:"2c93cfbe191e65905968399725b3515750c5a016",archiveBlob:"4d38150e7e22deeae6ec71607653626d434c436b",snapshotBlob:"0a0c69252e3fd0b5240213e3c3a3a4380259930b",digest:"dbeefb0a74157b588271febe99fdd36882e0133ba73eb1330ee91746b6ffd900",head:"13371fc637d461ea9aa3402fd2d3662bb728bb667c282088359f2b51848e5a5f"};
const root=path.join(__dirname,".."),archivePath="data/mlb-movement-archive.json";
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const id=r=>{const k=typeof r?.key==="string"?r.key.match(/^([1-9]\d*)-/):null;return k?Number(k[1]):null;};
function load(){
 const gitFile=p=>execFileSync("git",["show",PIN.commit+":"+p],{cwd:root,maxBuffer:16*1024*1024});
 const b=gitFile("docs/pilots/mlb-alias-ledger.json"),m=gitFile("docs/pilots/mlb-alias-checkpoint.json"),a=gitFile(archivePath),q=gitFile("docs/audits/mlb-alias-qa-2026-12-05.json");
 check(blob(b)===PIN.ledgerBlob&&blob(m)===PIN.checkpointBlob&&blob(a)===PIN.archiveBlob&&blob(q)===PIN.snapshotBlob,"Pinned pilot Git object mismatch");
 const ledger=JSON.parse(b),manifest=JSON.parse(m),base=JSON.parse(a),qa=JSON.parse(q),state=replay(ledger,base);
 check(manifest.operational===false&&manifest.proposed===18&&manifest.approved===0&&manifest.ledgerBlob===PIN.ledgerBlob&&manifest.archiveBlob===PIN.archiveBlob&&manifest.qaSnapshotBlob===PIN.snapshotBlob,"Unexpected pilot manifest");
 check(sha(b)===PIN.digest&&manifest.checkpoint.digest===PIN.digest&&state.headHash===PIN.head&&manifest.checkpoint.head===PIN.head&&manifest.checkpoint.events===18&&ledger.events.length===18,"Pilot checkpoint mismatch");
 check(state.entries.length===18&&state.entries.every(e=>e.status==="proposed")&&approvedAliases(ledger,base).length===0,"Pilot contains activation");
 check(qa.proposals.length===18&&state.entries.every(e=>qa.proposals.some(p=>same(p,e.proposal))),"Pilot differs from QA proposals");
 return {base,entries:state.entries};
}
function assess(base,current,entries){
 check(current&&current.clubs&&typeof current.clubs==="object"&&!Array.isArray(current.clubs),"Invalid archive");
 const ids=Object.keys(base.clubs).sort(),actual=Object.keys(current.clubs).sort();
 check(same(ids,actual)&&ids.length===30,"Archive club coverage changed");
 for(const k of ids)check(Array.isArray(current.clubs[k])&&current.clubs[k].every(r=>officialKey(r)),"Invalid current identity in club "+k);
 const decisions=entries.map(e=>{
  const p=e.proposal,old=base.clubs[p.clubId].find(r=>r.key===p.canonicalKey),rows=current.clubs[p.clubId];
  const canon=rows.filter(r=>id(r)===p.canonicalId),alt=rows.filter(r=>id(r)===p.alternateId);
  let status="canonical-unchanged";
  if(alt.length)status="alternate-already-archived";
  else if(canon.length!==1||canon[0].key!==p.canonicalKey)status="canonical-missing-or-ambiguous";
  else if(!same(old,canon[0]))status="canonical-changed";
  return {clubId:p.clubId,canonicalId:p.canonicalId,alternateId:p.alternateId,player:p.player,status,alternateRows:alt.length};
 });
 const counts={};for(const d of decisions)counts[d.status]=(counts[d.status]||0)+1;
 return {mode:"read-only",coverage:ids.length,archiveRows:ids.reduce((n,k)=>n+current.clubs[k].length,0),counts,decisions,proposed:entries.length,approved:0,applied:0,requiresReview:decisions.some(d=>d.status!=="canonical-unchanged"),activationAuthorized:false};
}
function selfTest(){
 const {base,entries}=load(),before=JSON.stringify(base),p=entries[0].proposal,row=base.clubs[p.clubId].find(r=>r.key===p.canonicalKey);
 assert.equal(assess(base,base,entries).counts["canonical-unchanged"],18);
 const modified=structuredClone(base);modified.clubs[p.clubId].push({...row,key:p.alternateKey});
 const snapshot=JSON.stringify(modified),result=assess(base,modified,entries);
 assert.equal(result.counts["alternate-already-archived"],1);assert.equal(result.applied,0);assert.equal(JSON.stringify(modified),snapshot);
 const missing=structuredClone(base);missing.clubs[p.clubId]=missing.clubs[p.clubId].filter(r=>r.key!==p.canonicalKey);
 assert.equal(assess(base,missing,entries).counts["canonical-missing-or-ambiguous"],1);
 const changed=structuredClone(base);changed.clubs[p.clubId].find(r=>r.key===p.canonicalKey).isConfirmedRelease=!row.isConfirmedRelease;
 assert.equal(assess(base,changed,entries).counts["canonical-changed"],1);
 const unrelated=structuredClone(base);const k=Object.keys(unrelated.clubs).find(k=>Number(k)!==p.clubId);
 const r=unrelated.clubs[k][0];unrelated.clubs[k].push({...r,key:"999999999-"+r.date});
 assert.equal(assess(base,unrelated,entries).counts["canonical-unchanged"],18);
 assert.equal(JSON.stringify(base),before);assert.equal(result.activationAuthorized,false);
 console.log("MLB pilot read gate: pinned integrity, archive drift, missing canonical, alternate collision, no mutation OK");
}
if(require.main===module){
 try{
  if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();
  else if(process.argv.length===2){
   const {base,entries}=load(),file=path.join(root,archivePath),bytes=fs.readFileSync(file),report=assess(base,JSON.parse(bytes),entries);
   check(sha(fs.readFileSync(file))===sha(bytes),"Archive changed while reading");
   console.log(JSON.stringify({...report,archiveBlob:blob(bytes),pilotCommit:PIN.commit,baseChanged:blob(bytes)!==PIN.archiveBlob},null,2));
   if(report.requiresReview)process.exitCode=1;
  }else throw Error("Read-only audit or --self-test only");
 }catch(e){console.error(String(e));process.exitCode=2;}
}
