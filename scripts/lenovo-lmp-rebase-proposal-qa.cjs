"use strict";
// Reconcile a previously validated identity-bound proposal against an explicitly
// approved changed archive. QA only: no publication or mutation of ledger/archive.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto"),{execFileSync}=require("node:child_process"),{DatabaseSync}=require("node:sqlite"),{pathToFileURL}=require("node:url");
const BASE=path.join(os.homedir(),"servidor/diamante-mx"),LAB=path.join(BASE,"lab-yzhGt2"),FILE="data/lmp-movement-archive.json";
const PIN="6a8b838c5438228e3920b392989e3c6f499ec3cd";
const IDS=["aguilas","naranjeros","yaquis","caneros","tomateros","venados","jaguares","charros","mayos","algodoneros"];
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const git=(...a)=>execFileSync("git",["-C",LAB,...a],{timeout:15000,maxBuffer:4194304});
const key=r=>r.date+"|"+r.description.normalize("NFC").replace(/\s+/g," ").trim();
const count=j=>IDS.reduce((n,id)=>n+j.clubs[id].length,0);
function read(dir,name,max=4194304){
 const d=fs.lstatSync(dir);assert.ok(d.isDirectory()&&d.uid===process.getuid()&&(d.mode&0o077)===0&&fs.realpathSync(dir)===dir);
 const fd=fs.openSync(path.join(dir,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max);const b=fs.readFileSync(fd);assert.ok(b.length<=max);return b;}finally{fs.closeSync(fd);}
}
function shape(j){
 assert.equal(j.version,1);assert.deepEqual(Object.keys(j.clubs).sort(),[...IDS].sort());
 for(const id of IDS){
  assert.ok(Array.isArray(j.clubs[id]));
  for(const r of j.clubs[id]){
   assert.ok(typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&new Date(r.date+"T00:00:00Z").toISOString().slice(0,10)===r.date&&typeof r.description==="string"&&r.description.trim());
  }
  assert.equal(new Set(j.clubs[id].map(key)).size,j.clubs[id].length,"duplicate in archive: "+id);
 }
}
function preserves(before,after){
 for(const id of IDS){
  const index=new Map(after.clubs[id].map(r=>[key(r),r]));
  for(const r of before.clubs[id])assert.deepEqual(index.get(key(r)),r,"historical row removed or changed: "+id);
 }
}
function merge(base,approved,localize,reconcile){
 shape(base);const out=structuredClone(base),changes=[];let added=0,already=0;
 for(const id of IDS){
  const incoming=approved[id],old=base.clubs[id],stats=reconcile(incoming,old,localize);
  assert.equal(stats.ambiguous,0,"ambiguous reconciliation: "+id);
  assert.equal(stats.duplicateSource,0,"duplicate source: "+id);
  const loc=r=>key({...r,description:localize(r.description)});
  const exact=new Map(old.map(r=>[key(r),r])),localized=new Set(old.map(loc));
  for(const r of incoming)if(exact.has(key(r)))assert.deepEqual(exact.get(key(r)),r,"exact key but changed contents: "+id);
  const additions=incoming.filter(r=>!exact.has(key(r))&&!localized.has(loc(r)));
  assert.equal(additions.length,stats.candidates);
  out.clubs[id]=[...additions,...old];
  assert.deepEqual(out.clubs[id].slice(additions.length),old);
  const replay=reconcile(incoming,out.clubs[id],localize);
  assert.equal(replay.candidates,0);assert.equal(replay.ambiguous,0);
  added+=additions.length;already+=stats.exact+stats.localized;
  if(incoming.length)changes.push({club:id,added:additions.length,alreadyPresent:stats.exact+stats.localized});
 }
 shape(out);preserves(base,out);assert.equal(count(out),count(base)+added);
 return {out,added,already,changes};
}
function proposal(day){
 const list=[];
 for(const d of fs.readdirSync(BASE,{withFileTypes:true})){
  if(!d.isDirectory()||!/^publication-plan-qa-[A-Za-z0-9]+$/.test(d.name))continue;
  const dir=path.join(BASE,d.name);if(!fs.existsSync(path.join(dir,"manifest.json")))continue;
  const m=JSON.parse(read(dir,"manifest.json",131072));if(m.day===day)list.push({dir,m});
 }
 assert.equal(list.length,1,"expected one proposal for "+day);
 const {dir,m}=list[0],raw=read(dir,"candidate-lmp.json");
 assert.equal(sha(raw),m.candidateDigest);assert.equal(blob(raw),m.candidateBlob);
 const j=JSON.parse(raw);shape(j);assert.equal(count(j),m.newCount);
 assert.equal(m.publicationAllowed,false);assert.equal(m.publicationAuthorized,false);assert.equal(m.originalRowsPreserved,true);
 return {m,j,raw};
}
async function main(){
 process.umask(0o077);
 const [day,head,expectedBlob,outdir]=process.argv.slice(2);assert.equal(process.argv.length,6);
 assert.match(day,/^\d{4}-\d{2}-\d{2}$/);assert.match(head,/^[a-f0-9]{40}$/);assert.match(expectedBlob,/^[a-f0-9]{40}$/);
 assert.equal(path.dirname(outdir),BASE);assert.match(path.basename(outdir),/^rebase-plan-qa-[A-Za-z0-9]+$/);
 const dst=fs.lstatSync(outdir);assert.ok(dst.isDirectory()&&dst.uid===process.getuid()&&(dst.mode&0o077)===0&&fs.realpathSync(outdir)===outdir);
 assert.equal(git("rev-parse","HEAD").toString().trim(),PIN);assert.equal(git("status","--porcelain","--untracked-files=all","--ignored=matching").toString(),"");
 assert.equal(git("rev-parse","refs/remotes/origin/main").toString().trim(),head,"reviewed main not fetched");
 const currentRaw=git("show",head+":"+FILE);assert.equal(blob(currentRaw),expectedBlob);
 const current=JSON.parse(currentRaw);shape(current);
 const {m,j}=proposal(day);assert.equal(m.sourceIdentityVerifiedPerResponse,true);
 assert.match(m.approvedRemoteBase,/^[a-f0-9]{40}$/);
 const baselineRaw=git("show",m.approvedRemoteBase+":"+FILE);assert.equal(blob(baselineRaw),m.baseBlob);assert.equal(sha(baselineRaw),m.baseDigest);
 const baseline=JSON.parse(baselineRaw);shape(baseline);assert.equal(count(baseline),m.oldCount);preserves(baseline,current);
 const db=new DatabaseSync(path.join(BASE,"daily-qa/daily.sqlite"),{readOnly:true});let row;
 try{row=db.prepare("SELECT r.state,l.run,l.evidence,l.digest,l.approved_head,s.host FROM runs r JOIN links l ON r.day=l.day AND r.token=l.token JOIN source_policy s ON s.day=r.day AND s.token=r.token WHERE r.day=?").get(day);}finally{db.close();}
 assert.ok(row&&["review-required","verified-qa"].includes(row.state));assert.equal(row.run,m.run);assert.equal(sha(row.evidence),row.digest);assert.equal(row.digest,m.evidenceDigest);
 const ev=JSON.parse(row.evidence);assert.equal(ev.day,day);assert.equal(ev.planDigest,m.planDigest);assert.equal(ev.sourceIdentity?.identityCheckedPerResponse,true);assert.equal(ev.sourceIdentity.verifiedClubs,10);assert.equal(row.approved_head,m.sourceHead);assert.equal(row.host,m.sourceHost);
 assert.match(row.run,/^diamante-lmp-shadow-[a-f0-9]{32}$/);
 const cpRaw=read(path.join(BASE,"runs",row.run),"checkpoint.json");assert.equal(sha(cpRaw),ev.files["checkpoint.json"]);
 const cp=JSON.parse(cpRaw);assert.equal(sha(cp.plan.body),ev.planDigest);
 const p=JSON.parse(cp.plan.body);assert.equal(p.coverage,10);assert.equal(p.ambiguous,0);assert.equal(p.duplicateSource,0);assert.equal(p.candidates,m.additions);assert.deepEqual(p.clubs.map(c=>c.id),IDS);
 const approved=Object.fromEntries(p.clubs.map(c=>[c.id,c.reviewCandidates??[]]));
 for(const id of IDS)assert.deepEqual(j.clubs[id],[...approved[id],...baseline.clubs[id]]);
 const {reconcile}=require(path.join(LAB,"scripts/lmp-resumable-readonly-pilot.cjs"));
 const {localizeBaseballMovementTerms:localize}=await import(pathToFileURL(path.join(LAB,"lib/baseballSpanishTerms.ts")).href);
 const real=merge(current,approved,localize,reconcile);
 const replay=merge(real.out,approved,localize,reconcile);assert.equal(replay.added,0);assert.deepEqual(replay.out,real.out);
 const broken=structuredClone(baseline);const victim=IDS.find(id=>broken.clubs[id].length);assert.ok(victim);broken.clubs[victim].pop();assert.throws(()=>preserves(baseline,broken));
 const result={mode:"dynamic-publication-plan-qa",day,baseHead:head,baseBlob:expectedBlob,evidenceDigest:row.digest,sourceCandidates:m.additions,oldCount:count(current),newCount:count(real.out),additions:real.added,alreadyPresent:real.already,changes:real.changes,replayAdditions:0,historicalRemovalBlocked:true,publicationAuthorized:false,publicationAllowed:false,operational:false};
 // One real-data regression for the previous five-record proposal, never published.
 if(day==="2026-12-09"){
  const prev=proposal("2026-12-08");assert.equal(prev.m.candidateBlob,"7607e75abc5032f9680ab44fc25faf7a2a3ed29e");assert.equal(prev.m.baseBlob,m.baseBlob);preserves(baseline,prev.j);
  const fixture=merge(prev.j,approved,localize,reconcile);
  assert.equal(fixture.already,5);assert.equal(fixture.added,15);assert.equal(count(fixture.out),596);
  preserves(j,fixture.out);preserves(fixture.out,j);
  result.changedBaseTest={before:581,alreadyPresent:fixture.already,additions:fixture.added,after:count(fixture.out),sameRecordsAsFullProposal:true};
 }
 const bytes=real.added?Buffer.from(JSON.stringify(real.out,null,2)+"\n"):currentRaw;
 result.candidateBlob=blob(bytes);result.candidateDigest=sha(bytes);
 for(const [n,b] of [["candidate-lmp.json",bytes],["manifest.json",JSON.stringify(result,null,2)+"\n"]]){
  const fd=fs.openSync(path.join(outdir,n),"wx",0o600);try{fs.writeFileSync(fd,b);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 }
 const fd=fs.openSync(outdir,"r");try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error("DYNAMIC PLAN BLOCKED:",e.message);process.exitCode=1;});
