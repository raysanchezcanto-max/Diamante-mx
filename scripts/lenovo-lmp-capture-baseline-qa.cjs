"use strict";
// Offline integration of the actual capture engine with a changed archive.
// Replays stored rows into private fixture SQLite; no live capture or publication.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process"),{createHash}=require("node:crypto"),{DatabaseSync}=require("node:sqlite");
const BASE=path.join(os.homedir(),"servidor/diamante-mx"),LAB=path.join(BASE,"lab-yzhGt2");
const PIN="6a8b838c5438228e3920b392989e3c6f499ec3cd",FILE="data/lmp-movement-archive.json",OLD="52c83fc8f1648bdd92a6d76982c92b9896fa3075",NEW="d9133c4065de17a501a2f69ba48eba722d41b495",DIGEST="2ff64127506dd05778d42121cea5cf7974b94771f1aec0acb7ce95a56a7548b2";
const IDS=["aguilas","naranjeros","yaquis","caneros","tomateros","venados","jaguares","charros","mayos","algodoneros"];
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
function read(file,max=4194304){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,"unsafe evidence file");const b=fs.readFileSync(fd);assert.ok(b.length<=max);return b;}finally{fs.closeSync(fd);}
}
function git(dir,...a){return execFileSync("git",["-C",dir,"-c","core.hooksPath=/dev/null",...a],{timeout:15000,maxBuffer:4194304,stdio:["ignore","pipe","pipe"]});}
async function main(){
 process.umask(0o077);
 assert.equal(process.argv.length,3);
 const qa=process.argv[2],st=fs.lstatSync(qa);
 assert.equal(path.dirname(qa),BASE);assert.match(path.basename(qa),/^capture-baseline-qa-[A-Za-z0-9]+$/);
 assert.ok(st.isDirectory()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&fs.realpathSync(qa)===qa);
 assert.equal(git(LAB,"rev-parse","HEAD").toString().trim(),PIN);
 assert.equal(git(LAB,"status","--porcelain","--untracked-files=all","--ignored=matching").toString(),"");
 const before=git(LAB,"show",PIN+":"+FILE);assert.equal(blob(before),OLD);
 const next=read(path.join(BASE,"rebase-plan-qa-vfhApv","candidate-lmp.json"));assert.equal(blob(next),NEW);assert.equal(sha(next),DIGEST);
 const daily=path.join(BASE,"daily-qa/daily.sqlite"),db=new DatabaseSync(daily,{readOnly:true});let row;
 try{row=db.prepare("SELECT r.state,l.run,l.evidence,l.digest,l.approved_head,s.host FROM runs r JOIN links l ON r.day=l.day AND r.token=l.token JOIN source_policy s ON s.day=r.day AND s.token=r.token WHERE r.day=?").get("2026-12-09");}finally{db.close();}
 assert.ok(row&&row.state==="review-required");assert.equal(sha(row.evidence),row.digest);assert.match(row.run,/^diamante-lmp-shadow-[a-f0-9]{32}$/);
 const ev=JSON.parse(row.evidence),run=path.join(BASE,"runs",row.run);
 const cpRaw=read(path.join(run,"checkpoint.json"));assert.equal(sha(cpRaw),ev.files["checkpoint.json"]);
 const cp=JSON.parse(cpRaw);assert.equal(cp.identity.head,PIN);assert.equal(cp.identity.blob,OLD);
 const guard=path.join(BASE,"bin/lenovo-lmp-source-guard-qa.cjs");assert.equal(blob(read(guard,131072)),"0fe3332853f53f02f7f5516efc435a5d2ca87fd9");
 assert.deepEqual(require(guard).verify(path.join(run,"source-identity.jsonl"),cp,row.approved_head,row.host),ev.sourceIdentity);
 const rows=Object.fromEntries(IDS.map(id=>[id,JSON.parse(cp.clubs[id].evidence).rows]));
 assert.equal(Object.values(rows).flat().length,500);
 const dir=path.join(qa,"engine");fs.mkdirSync(dir,{mode:0o700});
 git(dir,"init","-q","--object-format=sha1");
 const paths=["scripts/diamante-execution-status.cjs","scripts/lmp-resumable-readonly-pilot.cjs","scripts/lmp-integrated-shadow.cjs","lib/baseballSpanishTerms.ts"];
 for(const name of paths){
  const b=git(LAB,"show",PIN+":"+name),target=path.join(dir,name);
  assert.equal(blob(b),git(LAB,"rev-parse",PIN+":"+name).toString().trim());
  fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});fs.writeFileSync(target,b,{mode:0o600,flag:"wx"});
 }
 fs.mkdirSync(path.join(dir,"data"),{mode:0o700});
 const file=path.join(dir,FILE);
 function commit(bytes,label){
  fs.writeFileSync(file,bytes,{mode:0o600});
  git(dir,"add","--",...paths,FILE);
  git(dir,"-c","user.name=Diamante QA","-c","user.email=qa@example.invalid","-c","commit.gpgSign=false","commit","-q","-m",label);
  assert.equal(git(dir,"status","--porcelain").toString(),"");
 }
 // Both states use the same, unchanged capture engine. No Git remote is configured.
 globalThis.fetch=async()=>{throw Error("network prohibited during replay");};
 process.env.TMPDIR=qa;
 commit(before,"QA baseline 576");
 const engine=require(path.join(dir,"scripts/lmp-integrated-shadow.cjs"));
 async function replay(expectedBlob,expectedCount,expectedCandidates){
  const b=engine.baseline();assert.equal(b.blob,expectedBlob);
  const state=path.join(fs.mkdtempSync(path.join(qa,"diamante-lmp-shadow-")),"state.sqlite");
  const x=engine.open(state,b,true,true);
  try{
   for(const id of IDS){const t=engine.reserve(x.db,id);engine.settle(x.db,id,t,{rows:rows[id]});}
   const p=await engine.makePlan(x.db,x.i,b);
   assert.equal(p.archiveCount,expectedCount);assert.equal(p.coverage,10);assert.equal(p.received,500);assert.equal(p.candidates,expectedCandidates);assert.equal(p.ambiguous,0);assert.equal(p.duplicateSource,0);assert.equal(p.decision,expectedCandidates?"review-required":"no-change");assert.equal(p.publicationAllowed,false);
   return {state,b,summary:{archiveCount:p.archiveCount,coverage:p.coverage,received:p.received,candidates:p.candidates,decision:p.decision,fixture:p.identity.fixture}};
  }finally{x.db.close();}
 }
 const initial=await replay(OLD,576,20);
 commit(next,"QA baseline 596");
 const updated=await replay(NEW,596,0);
 assert.throws(()=>engine.open(initial.state,updated.b,false,true),/identity drift/);
 const stable=fs.readFileSync(file);fs.appendFileSync(file,"\n");
 try{assert.throws(()=>engine.baseline(),/archive differs from HEAD/);}finally{fs.writeFileSync(file,stable);}
 assert.equal(engine.baseline().blob,NEW);
 assert.equal(git(dir,"remote").toString(),"");
 assert.equal(git(LAB,"status","--porcelain","--untracked-files=all","--ignored=matching").toString(),"");
 console.log(JSON.stringify({mode:"capture-engine-changed-baseline-replay-qa",initial:initial.summary,updated:updated.summary,oldCheckpointRejected:true,uncommittedArchiveRejected:true,networkQueries:0,operational:false,publicationAllowed:false},null,2));
}
main().catch(e=>{console.error("BASELINE QA BLOCKED:",e.message);process.exitCode=1;});
