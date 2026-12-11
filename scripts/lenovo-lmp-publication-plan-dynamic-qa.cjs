"use strict";
// Build a non-authorized proposal for an explicitly selected identity-verified daily run.
// No network, no Git write, no historical archive or ledger mutation.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto"),{execFileSync}=require("node:child_process"),{DatabaseSync}=require("node:sqlite");
const {pathToFileURL}=require("node:url");
const BASE=path.join(os.homedir(),"servidor/diamante-mx"),FILE="data/lmp-movement-archive.json";
const valid40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const IDS=["aguilas","naranjeros","yaquis","caneros","tomateros","venados","jaguares","charros","mayos","algodoneros"];
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const gitAt=(lab,...args)=>execFileSync("git",["-C",lab,...args],{maxBuffer:4194304,timeout:10000});
const key=r=>r.date+"|"+r.description.normalize("NFC").replace(/\s+/g," ").trim();
const count=j=>IDS.reduce((n,id)=>n+j.clubs[id].length,0);
function privateDir(d){assert.equal(fs.realpathSync(d),d);const s=fs.statSync(d);assert.ok(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0);}
function read(d,n,max){const fd=fs.openSync(path.join(d,n),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max);const b=fs.readFileSync(fd);assert.ok(b.length<=max);return b;}finally{fs.closeSync(fd);}}
function write(d,n,b){const fd=fs.openSync(path.join(d,n),"wx",0o600);try{fs.writeFileSync(fd,b);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}const f=fs.openSync(d,"r");try{fs.fsyncSync(f);}finally{fs.closeSync(f);}}
function bindBaseline(row,ev,head,archiveBlob){
 assert.ok(row&&valid40(head)&&valid40(archiveBlob),"explicit baseline required");
 assert.ok(row.baseline_head===head&&row.baseline_blob===archiveBlob&&row.approved_head===head,"daily baseline policy mismatch");
 assert.deepEqual(ev.baseline,{head,blob:archiveBlob},"evidence baseline mismatch");
 assert.equal(ev.approvedHead,head);assert.equal(ev.sourceIdentity?.head,head);
 assert.equal(ev.sourceIdentity?.identityCheckedPerResponse,true);
}
function selfTest(){
 const h="a".repeat(40),b="b".repeat(40),next="c".repeat(40),nextBlob="d".repeat(40);
 const row=(head,blob)=>({baseline_head:head,baseline_blob:blob,approved_head:head});
 const evidence=(head,blob)=>({baseline:{head,blob},approvedHead:head,sourceIdentity:{head,identityCheckedPerResponse:true}});
 bindBaseline(row(h,b),evidence(h,b),h,b);bindBaseline(row(next,nextBlob),evidence(next,nextBlob),next,nextBlob);
 assert.throws(()=>bindBaseline(row(h,b),evidence(h,b),next,b));
 assert.throws(()=>bindBaseline(row(h,b),evidence(h,b),h,nextBlob));
 assert.throws(()=>bindBaseline(row(h,b),evidence(next,b),h,b));
 assert.throws(()=>bindBaseline({},evidence(h,b),h,b));
 assert.throws(()=>bindBaseline(row(h,b),{...evidence(h,b),baseline:undefined},h,b));
 console.log(JSON.stringify({mode:"dynamic-plan-baseline-fixture-qa",twoBaselinesAccepted:true,wrongHeadBlocked:true,wrongBlobBlocked:true,mixedEvidenceBlocked:true,missingPolicyBlocked:true,missingEvidenceBaselineBlocked:true,operational:false,publicationAllowed:false,networkQueries:0},null,2));
}
async function main(){
 process.umask(0o077);
 if(process.argv.length===3&&process.argv[2]==="--self-test"){selfTest();return;}
 const [qa,LAB,head,BLOB,DAY]=process.argv.slice(2);assert.equal(process.argv.length,7);assert.ok(valid40(head)&&valid40(BLOB));
 assert.equal(path.dirname(LAB),BASE);assert.match(path.basename(LAB),/^dynamic-lab-[A-Za-z0-9]+$/);privateDir(LAB);
 const git=(...args)=>gitAt(LAB,...args);assert.match(DAY,/^\d{4}-\d{2}-\d{2}$/);assert.equal(new Date(DAY+"T00:00:00Z").toISOString().slice(0,10),DAY);
 assert.equal(path.dirname(qa),BASE);assert.match(path.basename(qa),/^dynamic-publication-plan-qa-[A-Za-z0-9]+$/);privateDir(qa);
 assert.equal(git("rev-parse","HEAD").toString().trim(),head);
 assert.equal(git("status","--porcelain","--untracked-files=all","--ignored=matching").toString(),"");
 const original=git("show",head+":data/lmp-movement-archive.json");
 assert.equal(blob(original),BLOB,"capture archive base changed");assert.equal(blob(fs.readFileSync(path.join(LAB,FILE))),BLOB);
 for(const [name,expected] of [["scripts/lmp-resumable-readonly-pilot.cjs","ad93ab91efeeddd6d5e7943525045aa38f9484e1"],["lib/baseballSpanishTerms.ts","3f82227b10343277cb0a48f8041066284faf51dc"]]){const f=path.join(LAB,name);assert.equal(fs.realpathSync(f),f);assert.equal(blob(fs.readFileSync(f)),expected);assert.equal(git("rev-parse",head+":"+name).toString().trim(),expected);}
 const old=JSON.parse(original);assert.equal(old.version,1);assert.deepEqual(Object.keys(old.clubs).sort(),[...IDS].sort());const oldCount=count(old);
 for(const id of IDS)assert.equal(new Set(old.clubs[id].map(key)).size,old.clubs[id].length);
 const ledger=path.join(BASE,"daily-qa");privateDir(ledger);
 const db=new DatabaseSync(path.join(ledger,"daily.sqlite"),{readOnly:true});let row;
 try{assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type=\'table\' AND name=\'baseline_policy\'").get(),"dynamic baseline policy missing");row=db.prepare("SELECT r.day,r.token,r.state,l.run,l.evidence,l.digest,l.approved_head,l.source,s.host,b.head AS baseline_head,b.blob AS baseline_blob FROM runs r JOIN links l ON r.day=l.day AND r.token=l.token JOIN source_policy s ON s.day=r.day AND s.token=r.token JOIN baseline_policy b ON b.day=r.day AND b.token=r.token WHERE r.day=?").get(DAY);}finally{db.close();}
 assert.ok(row,"identity-verified daily record missing");assert.ok(["review-required","verified-qa"].includes(row.state));assert.equal(sha(row.evidence),row.digest);
 const ev=JSON.parse(row.evidence);bindBaseline(row,ev,head,BLOB);
 assert.equal(ev.day,DAY);assert.equal(ev.token,row.token);assert.equal(ev.run,row.run);assert.equal(ev.approvedHead,row.approved_head);assert.equal(ev.source,row.source);assert.equal(row.source,"https://diamante-mx.vercel.app/api/history/lmp/");assert.ok(ev.sourceIdentity?.identityCheckedPerResponse===true);
 assert.ok(ev.operational===false&&ev.publicationAllowed===false&&ev.dailyCaptureConfirmed===false);
 assert.match(row.run,/^diamante-lmp-shadow-[a-f0-9]{32}$/);
 const run=path.join(BASE,"runs",row.run);privateDir(run);
 const names=[["checkpoint.json",4194304],["report.json",131072],["status.json",131072],["SHA256SUMS",1024],["source-identity.jsonl",262144]];
 const files=Object.fromEntries(names.map(([n,m])=>[n,read(run,n,m)]));
 for(const [n,b] of Object.entries(files))assert.equal(sha(b),ev.files[n]);
 const cp=JSON.parse(files["checkpoint.json"]),report=JSON.parse(files["report.json"]);
 const guardName="lenovo-lmp-source-guard-qa.cjs",guardPath=path.join(BASE,"bin",guardName);
 assert.equal(blob(read(path.dirname(guardPath),guardName,131072)),"0fe3332853f53f02f7f5516efc435a5d2ca87fd9");
 const identity=require(guardPath).verify(path.join(run,"source-identity.jsonl"),cp,row.approved_head,row.host);
 assert.deepEqual(identity,ev.sourceIdentity);assert.equal(identity.verifiedClubs,10);assert.equal(identity.logDigest,ev.files["source-identity.jsonl"]);
 assert.equal(cp.identity.head,head);assert.equal(report.head,head);assert.equal(report.blob,BLOB);assert.equal(cp.identity.blob,BLOB);assert.equal(cp.identity.fixture,false);
 assert.equal(sha(cp.plan.body),cp.plan.digest);assert.equal(cp.plan.digest,ev.planDigest);assert.equal(report.planDigest,ev.planDigest);
 const p=JSON.parse(cp.plan.body);assert.deepEqual(p.identity,cp.identity);assert.equal(p.archiveCount,oldCount);
 assert.equal(p.coverage,10);assert.equal(p.total,10);assert.ok(Number.isInteger(p.received)&&p.received>0&&p.received<=500);assert.equal(p.ambiguous,0);assert.equal(p.duplicateSource,0);assert.ok(Number.isInteger(p.candidates)&&p.candidates>=0&&p.candidates<=p.received);assert.equal(p.decision,p.candidates===0?"no-change":"review-required");assert.equal(row.state,p.candidates===0?"verified-qa":"review-required");
 assert.deepEqual(p.clubs.map(c=>c.id),IDS);
 const {reconcile}=require(path.join(LAB,"scripts/lmp-resumable-readonly-pilot.cjs"));
 const {localizeBaseballMovementTerms:localize}=await import(pathToFileURL(path.join(LAB,"lib/baseballSpanishTerms.ts")).href);
 const next=JSON.parse(original),changes=[];let added=0,received=0;
 for(const id of IDS){
  const c=cp.clubs[id],plan=p.clubs.find(x=>x.id===id);
  assert.equal(c.state,"verified");assert.equal(sha(c.evidence),c.digest);assert.equal(plan.evidenceDigest,c.digest);
  const e=JSON.parse(c.evidence);assert.equal(e.club,id);assert.ok(Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=50);received+=e.rows.length;
  const stats=reconcile(e.rows,old.clubs[id],localize);
  for(const k of Object.keys(stats))assert.equal(stats[k],plan[k],id+" "+k);
  const exact=new Set(old.clubs[id].map(key)),loc=r=>key({...r,description:localize(r.description)}),local=new Set(old.clubs[id].map(loc));
  const additions=[...new Map(e.rows.map(r=>[key(r),r])).values()].filter(r=>!exact.has(key(r))&&!local.has(loc(r)));
  assert.deepEqual(additions,plan.reviewCandidates);assert.equal(additions.length,stats.candidates);added+=additions.length;
  assert.ok(additions.every(r=>typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&r.date<=DAY&&new Date(r.date+"T00:00:00Z").toISOString().slice(0,10)===r.date&&typeof r.description==="string"&&r.description.trim()));
  next.clubs[id]=[...additions,...old.clubs[id]];
  assert.deepEqual(next.clubs[id].slice(additions.length),old.clubs[id]);
  assert.equal(new Set(next.clubs[id].map(key)).size,next.clubs[id].length);
  const replay=reconcile(e.rows,next.clubs[id],localize);assert.equal(replay.candidates,0);assert.equal(replay.ambiguous,0);
  if(additions.length)changes.push({club:id,added:additions.length,before:old.clubs[id].length,after:next.clubs[id].length});
 }
 assert.equal(added,p.candidates);assert.equal(received,p.received);assert.equal(count(next),oldCount+added);
 const candidate=added?Buffer.from(JSON.stringify(next,null,2)+"\n"):original;
 const manifest={mode:"dynamic-publication-plan-qa",day:DAY,run:row.run,approvedRemoteBase:head,baseBlob:BLOB,candidateBlob:blob(candidate),baseDigest:sha(original),candidateDigest:sha(candidate),evidenceDigest:row.digest,planDigest:ev.planDigest,oldCount,newCount:oldCount+added,additions:added,changes,originalRowsPreserved:true,replayCandidates:0,sourceIdentityVerifiedPerResponse:true,sourceHead:row.approved_head,captureBaseline:{head,blob:BLOB},sourceHost:row.host,requiresEditorialReview:added>0,publicationAuthorized:false,operational:false,publicationAllowed:false,archiveWritten:false,networkQueries:0};
 assert.equal(git("rev-parse","HEAD").toString().trim(),head);assert.equal(git("status","--porcelain","--untracked-files=all","--ignored=matching").toString(),"");
 for(const [n,m] of names)assert.equal(sha(read(run,n,m)),ev.files[n]);
 write(qa,"candidate-lmp.json",candidate);write(qa,"manifest.json",JSON.stringify(manifest,null,2)+"\n");
 console.log(JSON.stringify(manifest,null,2));
}
main().catch(e=>{console.error("PUBLICATION PLAN BLOCKED: "+e.message);process.exitCode=1;});
