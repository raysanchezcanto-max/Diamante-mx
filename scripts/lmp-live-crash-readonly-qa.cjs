"use strict";
// Explicit opt-in live-data crash laboratory. Never writes an archive or runs a scheduler.
// Local temporary SQLite only; parent must witness child death before releasing reservations.
const {DatabaseSync}=require("node:sqlite");
const {spawnSync,execFileSync}=require("node:child_process");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {CATALOG}=require("./diamante-execution-status.cjs");
const {query,reconcile}=require("./lmp-resumable-readonly-pilot.cjs");
const IDS=CATALOG["lmp-capture"],ROOT=path.resolve(__dirname,".."),ARCHIVE="data/lmp-movement-archive.json";
const SOURCE="https://diamante-kv2f2rx3u-raysanchezcanto-max.vercel.app";
const ALIAS="https://diamante-mx.vercel.app";
const SOURCE_COMMIT="e2624b5551b9ebb474368ecc9dcea3342a1ec591";
const BLOB="52c83fc8f1648bdd92a6d76982c92b9896fa3075";
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const git=(...args)=>execFileSync("git",args,{cwd:ROOT,maxBuffer:4*1024*1024}).toString().trim();
function base(origin){
 fail([SOURCE,ALIAS].includes(origin),"source not allowlisted");
 const b=fs.readFileSync(path.join(ROOT,ARCHIVE)),blob=crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
 fail(blob===BLOB&&git("rev-parse","HEAD:"+ARCHIVE)===blob,"baseline drift");
 const j=JSON.parse(b);fail(j.version===1&&Object.keys(j.clubs).length===IDS.length&&IDS.every(id=>Array.isArray(j.clubs[id])),"archive catalog");
 return {head:git("rev-parse","HEAD"),blob,origin,sourceCommit:origin===SOURCE?SOURCE_COMMIT:null,j};
}
function tx(db,fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}
function open(file,i,create=false){
 const d=path.dirname(file);fail(path.isAbsolute(file)&&path.dirname(d)===os.tmpdir()&&path.basename(d).startsWith("diamante-live-crash-qa-")&&path.basename(file)==="state.sqlite"&&fs.realpathSync(d)===d,"isolated path");
 if(create){fs.closeSync(fs.openSync(file,"wx",0o600));}else fail(fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),"database file");
 const db=new DatabaseSync(file);
 try{
  db.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; PRAGMA foreign_keys=ON;");
  if(create)tx(db,()=>{
   db.exec("CREATE TABLE identity (body TEXT NOT NULL); CREATE TABLE clubs (club TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('pending','reserved','failed','verified')), attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3), token TEXT, evidence TEXT, digest TEXT); CREATE TABLE attempts (club TEXT NOT NULL REFERENCES clubs(club), number INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('reserved','failed','verified')), reason TEXT, PRIMARY KEY(club,number));");
   db.prepare("INSERT INTO identity VALUES (?)").run(JSON.stringify(i));
   for(const id of IDS)db.prepare("INSERT INTO clubs VALUES (?,'pending',0,NULL,NULL,NULL)").run(id);
  });
  fail(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","sqlite integrity");
  fail(db.prepare("SELECT body FROM identity").get()?.body===JSON.stringify(i),"baseline identity");
  fail(db.prepare("SELECT count(*) AS n FROM clubs").get().n===IDS.length&&IDS.every(id=>get(db,id)),"roster");
  return db;
 }catch(e){db.close();throw e;}
}
const get=(db,id)=>db.prepare("SELECT * FROM clubs WHERE club=?").get(id);
function reserve(db,id){
 return tx(db,()=>{
  const c=get(db,id);fail(c&&["pending","failed"].includes(c.state)&&c.attempts<3,"not eligible");
  const t=crypto.randomUUID(),n=c.attempts+1;
  db.prepare("UPDATE clubs SET state='reserved',attempts=?,token=? WHERE club=?").run(n,t,id);
  db.prepare("INSERT INTO attempts VALUES (?,?,?,'reserved',NULL)").run(id,n,t);
  return t;
 });
}
function settle(db,id,t,ev,reason=null,interrupt=()=>{}){
 return tx(db,()=>{
  const c=get(db,id);fail(c?.state==="reserved"&&c.token===t,"reservation mismatch");
  const n=c.attempts;
  if(ev){
   fail(reason===null&&ev.club===id&&ev.http===200&&ev.upstream===200&&Array.isArray(ev.rows)&&ev.rows.length>0&&ev.rows.length<=50,"evidence shape");
   const s=JSON.stringify(ev);
   db.prepare("UPDATE clubs SET state='verified',token=NULL,evidence=?,digest=? WHERE club=?").run(s,hash(s),id);
   db.prepare("UPDATE attempts SET state='verified' WHERE club=? AND number=? AND token=? AND state='reserved'").run(id,n,t);
  }else{
   fail(["http","timeout-or-network","invalid-response","interrupted-confirmed-offline"].includes(reason),"failure reason");
   db.prepare("UPDATE clubs SET state='failed',token=NULL,evidence=NULL,digest=NULL WHERE club=?").run(id);
   db.prepare("UPDATE attempts SET state='failed',reason=? WHERE club=? AND number=? AND token=? AND state='reserved'").run(reason,id,n,t);
  }
  interrupt();
 });
}
const stop=()=>process.kill(process.pid,"SIGKILL");
const log=o=>fs.writeSync(1,JSON.stringify(o)+"\n");
async function worker(file,i,id,phase){
 const db=open(file,i);
 try{
  const t=reserve(db,id);
  log({event:"reserved",id,attempt:get(db,id).attempts});
  if(phase==="before")stop();
  const p=await query(id,(u,options)=>{
   const v=new URL(u);
   fail(v.origin===ALIAS&&v.pathname==="/api/history/lmp/"+id,"unexpected adapter path");
   log({event:"query",id});return fetch(i.origin+v.pathname,options);
  });
  if(!p.rows){settle(db,id,t,null,p.reason);log({event:"failed",id,reason:p.reason});return;}
  const ev={club:id,http:200,upstream:200,at:new Date().toISOString(),rows:p.rows};
  log({event:"received",id,count:p.rows.length});
  settle(db,id,t,ev,null,phase==="during"?stop:undefined);
  log({event:"committed",id});
  if(phase==="after")stop();
 }finally{db.close();}
}
function readEvidence(c){
 fail(c.state==="verified"&&c.token===null&&typeof c.evidence==="string"&&hash(c.evidence)===c.digest,"evidence integrity");
 const ev=JSON.parse(c.evidence);
 fail(ev.club===c.club&&ev.http===200&&ev.upstream===200&&Array.isArray(ev.rows)&&ev.rows.length>0&&ev.rows.length<=50,"stored evidence");
 return ev;
}
async function main(origin){
 const b=base(origin),i={run:"qa-live-crash-"+crypto.randomUUID(),head:b.head,blob:b.blob,origin,sourceCommit:b.sourceCommit};
 const d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-live-crash-qa-")),file=path.join(d,"state.sqlite");
 let db=open(file,i,true);db.close();db=null;
 const events=[],faults=[];
 try{
  function run(id,phase){
   const p=spawnSync(process.execPath,[__filename,"--worker",file,JSON.stringify(i),id,phase],{encoding:"utf8",timeout:30000,maxBuffer:1024*1024});
   const e=p.stdout.trim().split("\n").filter(Boolean).map(JSON.parse);events.push(...e);
   if(phase==="normal")fail(p.status===0&&!p.signal,"normal child failed");
   else fail(p.signal==="SIGKILL"&&!p.error,"fault not observed: "+id+" "+JSON.stringify(e));
   db=open(file,i);const c=get(db,id);
   if(phase==="before"||phase==="during"){
    fail(c.state==="reserved"&&c.evidence===null&&c.attempts===1,"quarantine or rollback failed");
    assert.throws(()=>reserve(db,id),/not eligible/);
    if(phase==="before")fail(!e.some(x=>x.event==="query"),"unexpected query");
    else fail(e.some(x=>x.event==="received"&&x.count>0),"no real data before crash");
    faults.push({id,phase,signal:p.signal,state:c.state,received:e.find(x=>x.event==="received")?.count??0});
    // The parent has observed SIGKILL of this exact child. No automatic timeout release.
    settle(db,id,c.token,null,"interrupted-confirmed-offline");
   }else if(phase==="after"){
    readEvidence(c);assert.throws(()=>reserve(db,id),/not eligible/);
    faults.push({id,phase,signal:p.signal,state:c.state,received:readEvidence(c).rows.length});
   }else fail(c.state==="verified","source not verified: "+id+" "+JSON.stringify(e));
   db.close();db=null;
  }
  run("aguilas","normal");
  run("naranjeros","before");
  run("yaquis","during");
  run("caneros","after");
  // Restart through new processes, never requery verified clubs.
  db=open(file,i);const pending=IDS.filter(id=>["pending","failed"].includes(get(db,id).state));db.close();db=null;
  for(const id of pending)run(id,"normal");
  db=open(file,i);
  const {localizeBaseballMovementTerms:localize}=await import("../lib/baseballSpanishTerms.ts");
  const rows=IDS.map(id=>{const c=get(db,id),ev=readEvidence(c);return {club:id,attempts:c.attempts,...reconcile(ev.rows,b.j.clubs[id],localize)};});
  const counts=k=>rows.reduce((n,r)=>n+r[k],0);
  const calls=events.filter(e=>e.event==="query").map(e=>e.id);
  fail(calls.length===11&&calls.filter(id=>id==="yaquis").length===2&&IDS.filter(id=>id!=="yaquis").every(id=>calls.filter(x=>x===id).length===1),"query accounting");
  fail(db.prepare("SELECT count(*) AS n FROM attempts WHERE state='reserved'").get().n===0,"unresolved reservation");
  fail(db.prepare("SELECT count(*) AS n FROM attempts").get().n===12,"attempt accounting");
  const end=base(origin);fail(end.head===b.head&&end.blob===b.blob,"archive drift");
  log({mode:"live-crash-readonly-qa",operational:false,archiveWritten:false,source:origin,sourceCommit:i.sourceCommit,head:i.head,blob:i.blob,coverage:rows.length,queries:calls.length,reservations:12,verifiedRequeries:0,interruptedQueryRetries:1,faults,received:counts("received"),exact:counts("exact"),localized:counts("localized"),ambiguous:counts("ambiguous"),candidates:counts("candidates"),duplicateSource:counts("duplicateSource"),attempts:rows.map(r=>[r.club,r.attempts])});
 }finally{if(db)db.close();fs.rmSync(d,{recursive:true,force:true});}
}
if(require.main===module){
 const [mode,...args]=process.argv.slice(2);
 (async()=>{
  if(mode==="--live"&&args.length===1)return main(args[0]);
  if(mode==="--worker"&&args.length===4&&IDS.includes(args[2])&&["before","during","after","normal"].includes(args[3])){
   const i=JSON.parse(args[1]),b=base(i.origin);fail(i.head===b.head&&i.blob===b.blob&&i.sourceCommit===b.sourceCommit,"worker baseline");
   return worker(args[0],i,args[2],args[3]);
  }
  throw Error("Explicit live QA only: --live ALLOWLISTED_ORIGIN");
 })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
