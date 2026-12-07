"use strict";
// Local Git-only coordinator crash QA. No network, remote credentials or real archive writes.
// Tests exact lease with a bare repository and durable intent before a publication effect.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {DatabaseSync}=require("node:sqlite");
const REF="refs/heads/qa-publication",FILE="fixture.json";
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const hex=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
function scope(d){
 fail(path.isAbsolute(d)&&path.dirname(d)===os.tmpdir()&&path.basename(d).startsWith("diamante-coordinator-qa-")&&fs.realpathSync(d)===d,"isolated QA path");
 return {work:path.join(d,"work"),remote:path.join(d,"remote.git"),db:path.join(d,"intent.sqlite")};
}
function git(cwd,args,allowFailure=false){
 const e={PATH:process.env.PATH,HOME:cwd,LANG:"C",LC_ALL:"C",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_CONFIG_SYSTEM:"/dev/null",GIT_TERMINAL_PROMPT:"0",GIT_ALLOW_PROTOCOL:"file"};
 const r=spawnSync("git",["-c","core.hooksPath=/dev/null","-c","commit.gpgSign=false","-c","protocol.file.allow=always",...args],{cwd,env:e,encoding:"utf8",timeout:10000,maxBuffer:1024*1024});
 fail(!r.error&&!r.signal,"git command interrupted");
 if(!allowFailure)fail(r.status===0,"git "+args[0]+": "+r.stderr);
 return {status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim()};
}
const rev=(cwd,ref)=>git(cwd,["rev-parse","--verify",ref]).stdout;
const blob=(cwd,commit)=>rev(cwd,commit+":"+FILE);
function tx(db,fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}
function open(d,create=false){
 const p=scope(d);
 if(create)fs.closeSync(fs.openSync(p.db,"wx",0o600));
 else fail(fs.lstatSync(p.db).isFile()&&!fs.lstatSync(p.db).isSymbolicLink(),"intent file");
 const db=new DatabaseSync(p.db);
 try{
  db.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA;");
  if(create)db.exec("CREATE TABLE intent (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL, digest TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('prepared','inflight','confirmed','blocked')), reason TEXT); CREATE TABLE events (seq INTEGER PRIMARY KEY, kind TEXT NOT NULL, observed TEXT);");
  fail(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","journal integrity");
  return db;
 }catch(e){db.close();throw e;}
}
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
function prepare(db,i){
 fail(i.mode==="QA_ONLY"&&[i.base,i.candidate,i.baseBlob,i.candidateBlob].every(hex),"fixture intent");
 const body=JSON.stringify(i);
 tx(db,()=>{db.prepare("INSERT INTO intent VALUES (1,?,?,'prepared',NULL)").run(body,hash(body));db.prepare("INSERT INTO events(kind,observed) VALUES ('prepared',?)").run(i.base);});
}
function load(db){
 const x=db.prepare("SELECT * FROM intent WHERE id=1").get();
 fail(x&&hash(x.body)===x.digest,"intent integrity");
 const i=JSON.parse(x.body);
 fail(i.mode==="QA_ONLY"&&[i.base,i.candidate,i.baseBlob,i.candidateBlob].every(hex),"intent shape");
 return {i,state:x.state,reason:x.reason};
}
function change(db,from,to,reason,observed){
 return tx(db,()=>{
  fail(load(db).state===from,"state changed");
  const x=db.prepare("UPDATE intent SET state=?,reason=? WHERE id=1 AND state=?").run(to,reason,from);
  fail(x.changes===1,"state transition");
  db.prepare("INSERT INTO events(kind,observed) VALUES (?,?)").run(to,observed);
 });
}
function observe(p,i){
 const h=rev(p.remote,REF),b=blob(p.remote,h);
 if(h===i.base&&b===i.baseBlob)return {kind:"base",h,b};
 if(b===i.candidateBlob&&(h===i.candidate||git(p.remote,["merge-base","--is-ancestor",i.candidate,h],true).status===0))return {kind:"published",h,b};
 return {kind:"conflict",h,b};
}
function publish(p,i){
 fail(git(p.work,["merge-base","--is-ancestor",i.base,i.candidate],true).status===0,"candidate not fast-forward");
 fail(blob(p.work,i.base)===i.baseBlob&&blob(p.work,i.candidate)===i.candidateBlob,"candidate integrity");
 // Explicit exact expected old SHA. Local bare target only, no network.
 return git(p.work,["push","--porcelain","--force-with-lease="+REF+":"+i.base,p.remote,i.candidate+":"+REF],true);
}
function execute(d,phase="normal"){
 const p=scope(d),db=open(d);
 try{
  const {i,state}=load(db);
  fail(state==="prepared","only prepared intent can start");
  const before=observe(p,i);
  if(before.kind!=="base"){change(db,state,"blocked","baseline drift",before.h);return;}
  change(db,state,"inflight",null,before.h);
  if(phase==="before-push")process.kill(process.pid,"SIGKILL");
  const result=publish(p,i);
  if(phase==="after-push"){fail(result.status===0,"test publication failed");process.kill(process.pid,"SIGKILL");}
  const after=observe(p,i);
  if(after.kind==="published")change(db,"inflight","confirmed",null,after.h);
  else change(db,"inflight","blocked",result.status===0?"unexpected readback":"push not confirmed",after.h);
 }finally{db.close();}
}
function recover(d,deathObserved){
 const p=scope(d),db=open(d);
 try{
  const {i,state}=load(db);
  fail(state==="inflight"&&deathObserved===true,"coordinator death not established");
  const before=observe(p,i);
  if(before.kind==="published"){change(db,state,"confirmed",null,before.h);return "confirmed-no-write";}
  if(before.kind==="base"){
   // Valid only in this synchronous local laboratory after the parent observes child death.
   change(db,state,"prepared","local effect absent; retry permitted",before.h);return "retry-prepared";
  }
  change(db,state,"blocked","unresolved competing publication",before.h);return "blocked";
 }finally{db.close();}
}
function setup(){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-coordinator-qa-")),p=scope(d);
 try{
  fs.mkdirSync(p.work);fs.mkdirSync(p.remote);
  git(p.remote,["init","--bare","--object-format=sha1"]);
  git(p.work,["init","--object-format=sha1"]);
  git(p.work,["config","user.name","Diamante QA"]);
  git(p.work,["config","user.email","qa@example.invalid"]);
  const commit=(name,body)=>{fs.writeFileSync(path.join(p.work,FILE),JSON.stringify(body)+"\n");git(p.work,["add",FILE]);git(p.work,["commit","-m",name]);return rev(p.work,"HEAD");};
  const base=commit("QA base",{mode:"QA_ONLY",rows:["original"]});
  const candidate=commit("QA candidate",{mode:"QA_ONLY",rows:["original","synthetic"]});
  fs.writeFileSync(path.join(p.work,"parallel.json"),"QA ONLY\n");git(p.work,["add","parallel.json"]);git(p.work,["commit","-m","QA descendant metadata"]);const descendant=rev(p.work,"HEAD");
  const changed=commit("QA changed fixture",{mode:"QA_ONLY",rows:["original","synthetic","parallel"]});
  git(p.work,["checkout","--detach",base]);
  const competing=commit("QA competing sibling",{mode:"QA_ONLY",rows:["original","other"]});
  git(p.work,["push",p.remote,base+":"+REF]);
  const i={mode:"QA_ONLY",base,candidate,baseBlob:blob(p.work,base),candidateBlob:blob(p.work,candidate)};
  const db=open(d,true);try{prepare(db,i);}finally{db.close();}
  return {d,p,i,descendant,changed,competing};
 }catch(e){fs.rmSync(d,{recursive:true,force:true});throw e;}
}
function child(d,phase){
 const x=spawnSync(process.execPath,[__filename,"--fault-child",d,phase],{encoding:"utf8",timeout:15000});
 assert.equal(x.signal,"SIGKILL",x.stderr);assert(!x.error);
}
function state(d){const db=open(d);try{return load(db).state;}finally{db.close();}}
function advance(p,from,to){const r=git(p.work,["push","--porcelain","--force-with-lease="+REF+":"+from,p.remote,to+":"+REF]);assert.equal(r.status,0);}
function selfTest(){
 const results=[];
 for(const mode of ["before-push","after-push","descendant","conflicting-descendant","competing","stale-lease"]){
  const {d,p,i,descendant,changed,competing}=setup();
  try{
   if(mode==="stale-lease"){
    advance(p,i.base,i.candidate);
    // The requested descendant IS a fast-forward of current remote head. A stale lease must still reject it.
    const r=git(p.work,["push","--porcelain","--force-with-lease="+REF+":"+i.base,p.remote,descendant+":"+REF],true);
    assert.notEqual(r.status,0);assert.match(r.stdout+"\n"+r.stderr,/stale info/i);assert.equal(rev(p.remote,REF),i.candidate);
    advance(p,i.candidate,descendant);assert.equal(rev(p.remote,REF),descendant);
    results.push({mode,staleFastForwardRejected:true,freshAccepted:true});continue;
   }
   const phase=["before-push","competing"].includes(mode)?"before-push":"after-push";
   child(d,phase);assert.equal(state(d),"inflight");
   assert.throws(()=>recover(d,false),/death not established/);
   if(mode==="before-push"){
    assert.equal(rev(p.remote,REF),i.base);assert.equal(recover(d,true),"retry-prepared");execute(d);assert.equal(state(d),"confirmed");assert.equal(rev(p.remote,REF),i.candidate);
   }else if(mode==="competing"){
    advance(p,i.base,competing);assert.equal(recover(d,true),"blocked");assert.equal(rev(p.remote,REF),competing);
   }else{
    assert.equal(rev(p.remote,REF),i.candidate);
    if(mode==="descendant")advance(p,i.candidate,descendant);
    if(mode==="conflicting-descendant")advance(p,i.candidate,changed);
    const before=rev(p.remote,REF),decision=recover(d,true);
    assert.equal(decision,mode==="conflicting-descendant"?"blocked":"confirmed-no-write");
    assert.equal(rev(p.remote,REF),before);
   }
   results.push({mode,signal:"SIGKILL",state:state(d)});
  }finally{fs.rmSync(d,{recursive:true,force:true});}
 }
 console.log("Coordinator publication QA: "+JSON.stringify({results,operational:false,network:false,archiveWritten:false}));
}
if(require.main===module){
 const [mode,...args]=process.argv.slice(2);
 try{
  if(mode==="--self-test"&&!args.length)selfTest();
  else if(mode==="--fault-child"&&args.length===2&&["before-push","after-push"].includes(args[1]))execute(args[0],args[1]);
  else throw Error("QA only: --self-test");
 }catch(e){console.error(e.message);process.exitCode=1;}
}
