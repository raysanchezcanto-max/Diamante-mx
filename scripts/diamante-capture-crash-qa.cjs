"use strict";
// Local crash-recovery QA only. No real feed, archive, scheduled task or external writes.
// Node SQLite transactions reserve an attempt before work and commit evidence atomically.
// A reservation left by a crash is quarantined, not automatically retried.
const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const assert=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {CATALOG}=require("./diamante-execution-status.cjs");
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixtureIdentity={task:"lmp-capture",run:"qa-crash-20261206",head:"a".repeat(40),blob:"b".repeat(40)};
const MAX=3;
function open(file,i,create=false){
 fail(i&&Object.hasOwn(CATALOG,i.task)&&/^qa-[a-z0-9-]+$/.test(i.run)&&/^[0-9a-f]{40}$/.test(i.head)&&/^[0-9a-f]{40}$/.test(i.blob),"QA identity");
 const dir=path.dirname(file);fail(path.isAbsolute(file)&&path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith("diamante-crash-qa-")&&path.basename(file)==="state.sqlite"&&fs.realpathSync(dir)===dir,"isolated directory");
 if(create){const fd=fs.openSync(file,"wx",0o600);fs.closeSync(fd);}
 else fail(fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),"state file");
 const db=new DatabaseSync(file);
 try{
  db.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; PRAGMA foreign_keys=ON;");
  if(create){
   db.exec("BEGIN IMMEDIATE; CREATE TABLE identity (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL); CREATE TABLE clubs (club TEXT PRIMARY KEY, attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3), state TEXT NOT NULL CHECK(state IN ('pending','reserved','failed','verified')), token TEXT, evidence TEXT, digest TEXT, reason TEXT);");
   db.prepare("INSERT INTO identity VALUES (1,?)").run(JSON.stringify(i));
   const insert=db.prepare("INSERT INTO clubs VALUES (?,0,'pending',NULL,NULL,NULL,NULL)");
   for(const c of CATALOG[i.task])insert.run(c);
   db.exec("COMMIT");
  }
  fail(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","SQLite integrity");
  fail(db.prepare("SELECT body FROM identity WHERE id=1").get()?.body===JSON.stringify(i),"baseline or run changed");
  const roster=db.prepare("SELECT club FROM clubs").all().map(x=>x.club);
  fail(roster.length===CATALOG[i.task].length&&CATALOG[i.task].every(c=>roster.includes(c)),"roster");
  return db;
 }catch(e){db.close();throw e;}
}
function tx(db,fn){db.exec("BEGIN IMMEDIATE");try{const result=fn();db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}}
const get=(db,id)=>db.prepare("SELECT * FROM clubs WHERE club=?").get(id);
function reserve(db,id){
 return tx(db,()=>{
  const c=get(db,id);fail(c&&["pending","failed"].includes(c.state)&&c.attempts<MAX,"not eligible: verified, reserved or exhausted");
  const token=crypto.randomUUID();
  db.prepare("UPDATE clubs SET attempts=attempts+1,state='reserved',token=?,evidence=NULL,digest=NULL,reason=NULL WHERE club=?").run(token,id);
  return token;
 });
}
function finish(db,id,token,rows,beforeCommit=()=>{}){
 return tx(db,()=>{
  const c=get(db,id);fail(c?.state==="reserved"&&c.token===token,"reservation mismatch");
  fail(Array.isArray(rows)&&rows.length<=50&&rows.every(r=>r&&Object.keys(r).length===1&&typeof r.fixtureId==="string"&&/^fixture-[a-z0-9-]+$/.test(r.fixtureId)),"synthetic evidence only");
  fail(new Set(rows.map(r=>r.fixtureId)).size===rows.length,"duplicate fixture");
  const evidence=JSON.stringify(rows);
  db.prepare("UPDATE clubs SET state='verified',token=NULL,evidence=?,digest=?,reason=NULL WHERE club=?").run(evidence,hash(evidence),id);
  beforeCommit();
 });
}
function failAttempt(db,id,token,reason){
 fail(["http","network","interrupted-confirmed-offline"].includes(reason),"reason");
 return tx(db,()=>{
  const c=get(db,id);fail(c?.state==="reserved"&&c.token===token,"reservation mismatch");
  db.prepare("UPDATE clubs SET state='failed',token=NULL,evidence=NULL,digest=NULL,reason=? WHERE club=?").run(reason,id);
 });
}
function report(db,i){
 const rows=CATALOG[i.task].map(id=>get(db,id));
 for(const c of rows){
  fail(c&&Number.isInteger(c.attempts)&&c.attempts>=0&&c.attempts<=MAX,"attempt integrity");
  if(c.state==="verified")fail(c.attempts>0&&c.token===null&&c.reason===null&&typeof c.evidence==="string"&&hash(c.evidence)===c.digest,"evidence integrity");
  else fail(c.evidence===null&&c.digest===null,"unverified evidence");
  if(c.state==="reserved")fail(c.attempts>0&&typeof c.token==="string"&&c.reason===null,"reservation integrity");
  if(c.state==="pending")fail(c.attempts===0&&c.token===null&&c.reason===null,"pending integrity");
  if(c.state==="failed")fail(c.attempts>0&&c.token===null&&typeof c.reason==="string","failure integrity");
 }
 return {mode:"crash-recovery-qa",operational:false,archiveWritten:false,verified:rows.filter(x=>x.state==="verified").map(x=>x.club),quarantined:rows.filter(x=>x.state==="reserved").map(x=>x.club),eligible:[...rows.filter(x=>x.state==="pending"),...rows.filter(x=>x.state==="failed"&&x.attempts<MAX)].map(x=>x.club),exhausted:rows.filter(x=>x.state==="failed"&&x.attempts===MAX).map(x=>x.club)};
}
const kill=()=>process.kill(process.pid,"SIGKILL");
function child(file,phase,id){
 const db=open(file,fixtureIdentity);
 const token=reserve(db,id);
 if(phase==="reserved")kill();
 if(phase==="uncommitted")finish(db,id,token,[{fixtureId:"fixture-"+id}],kill);
 if(phase==="committed"){finish(db,id,token,[{fixtureId:"fixture-"+id}]);kill();}
 throw Error("unknown fault injection");
}
function selfTest(){
 const i=fixtureIdentity,d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-crash-qa-")),file=path.join(d,"state.sqlite");
 let db;
 try{
  db=open(file,i,true);let t=reserve(db,"aguilas");finish(db,"aguilas",t,[{fixtureId:"fixture-aguilas"}]);db.close();db=null;
  const cases=[["reserved","naranjeros"],["uncommitted","yaquis"],["committed","caneros"]];
  for(const [phase,id] of cases){
   const childResult=spawnSync(process.execPath,[__filename,"--fault-child",file,phase,id],{encoding:"utf8",timeout:10000});
   assert.equal(childResult.signal,"SIGKILL",childResult.stderr);
   db=open(file,i);const c=get(db,id),r=report(db,i);
   assert(r.verified.includes("aguilas"));assert(!r.eligible.includes("aguilas"));
   if(phase==="committed"){assert.equal(c.state,"verified");assert(r.verified.includes(id));assert(!r.eligible.includes(id));}
   else{
    assert.equal(c.state,"reserved");assert.equal(c.evidence,null);assert(r.quarantined.includes(id));assert(!r.eligible.includes(id));
    assert.throws(()=>reserve(db,id),/not eligible/);
    assert.throws(()=>failAttempt(db,id,"wrong","interrupted-confirmed-offline"),/mismatch/);
    // Parent observed child termination; only now release the quarantined reservation.
    failAttempt(db,id,c.token,"interrupted-confirmed-offline");
    t=reserve(db,id);assert.equal(get(db,id).attempts,2);finish(db,id,t,[{fixtureId:"fixture-"+id}]);
   }
   db.close();db=null;
  }
  db=open(file,i);assert.equal(report(db,i).verified.length,4);
  for(let n=0;n<MAX;n++){t=reserve(db,"tomateros");failAttempt(db,"tomateros",t,"network");}
  assert(report(db,i).exhausted.includes("tomateros"));assert.throws(()=>reserve(db,"tomateros"),/not eligible/);
  const other=open(file,i);
  try{t=reserve(db,"venados");assert.throws(()=>reserve(other,"venados"),/not eligible/);assert.throws(()=>finish(other,"venados","wrong",[]),/mismatch/);finish(db,"venados",t,[{fixtureId:"fixture-venados"}]);}finally{other.close();}
  assert.throws(()=>open(file,{...i,blob:"c".repeat(40)}),/baseline/);
  assert.throws(()=>open(file,{...i,run:"qa-different"}),/baseline/);
  assert.equal(report(db,i).archiveWritten,false);
  db.prepare("UPDATE clubs SET evidence='[]' WHERE club='aguilas'").run();assert.throws(()=>report(db,i),/evidence integrity/);
  console.log("Capture crash recovery QA: SIGKILL before query, during uncommitted result, after commit; quarantine, bounded attempts, competing connection, baseline and evidence integrity OK");
 }finally{if(db)db.close();fs.rmSync(d,{recursive:true,force:true});}
}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==="--self-test")selfTest();
 else if(args.length===4&&args[0]==="--fault-child"&&["reserved","uncommitted","committed"].includes(args[2]))child(args[1],args[2],args[3]);
 else{console.error("QA only: --self-test");process.exitCode=1;}
}
