"use strict";
// Integrated LMP shadow runner. GET only. Private temporary SQLite; no publication transport.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process"),{DatabaseSync}=require("node:sqlite");
const {CATALOG}=require("./diamante-execution-status.cjs");
const {query,reconcile}=require("./lmp-resumable-readonly-pilot.cjs");
const IDS=CATALOG["lmp-capture"],ROOT=path.resolve(__dirname,".."),ARCHIVE="data/lmp-movement-archive.json",SOURCE="https://diamante-mx.vercel.app/api/history/lmp/";
const fail=(v,m)=>{if(!v)throw Error(m)};
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const git=(...a)=>execFileSync("git",a,{cwd:ROOT,maxBuffer:4*1024*1024}).toString().trim();
const key=r=>r.date+"|"+r.description.normalize("NFC").replace(/\s+/g," ").trim();
function baseline(){
 const b=fs.readFileSync(path.join(ROOT,ARCHIVE)),blob=crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),head=git("rev-parse","HEAD");
 fail(git("rev-parse","HEAD:"+ARCHIVE)===blob,"archive differs from HEAD");
 const j=JSON.parse(b);fail(j.version===1&&Object.keys(j.clubs).length===IDS.length&&IDS.every(id=>Array.isArray(j.clubs[id])&&j.clubs[id].length&&new Set(j.clubs[id].map(key)).size===j.clubs[id].length),"archive schema");
 return {head,blob,j};
}
function tx(db,f){db.exec("BEGIN IMMEDIATE");try{const x=f();db.exec("COMMIT");return x;}catch(e){db.exec("ROLLBACK");throw e;}}
function open(file,b,create=false,fixture=false){
 const d=path.dirname(file);fail(path.isAbsolute(file)&&path.dirname(d)===os.tmpdir()&&path.basename(d).startsWith("diamante-lmp-shadow-")&&path.basename(file)==="state.sqlite"&&fs.realpathSync(d)===d&&(fs.statSync(d).mode&0o077)===0,"private temporary path");
 if(create)fs.closeSync(fs.openSync(file,"wx",0o600));else fail(fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),"state file");
 const db=new DatabaseSync(file);
 try{
  db.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA;");
  if(create)tx(db,()=>{
   db.exec("CREATE TABLE identity (body TEXT NOT NULL,digest TEXT NOT NULL); CREATE TABLE clubs (id TEXT PRIMARY KEY,state TEXT NOT NULL CHECK(state IN ('pending','reserved','failed','verified')),attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3),token TEXT,evidence TEXT,digest TEXT,reason TEXT); CREATE TABLE plan (id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL,digest TEXT NOT NULL);");
   const s=JSON.stringify({mode:"shadow-only",fixture,run:crypto.randomUUID(),head:b.head,blob:b.blob,source:SOURCE});
   db.prepare("INSERT INTO identity VALUES (?,?)").run(s,hash(s));
   for(const id of IDS)db.prepare("INSERT INTO clubs VALUES (?,'pending',0,NULL,NULL,NULL,NULL)").run(id);
  });
  fail(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","database integrity");
  const x=db.prepare("SELECT * FROM identity").get(),i=JSON.parse(x.body);
  fail(hash(x.body)===x.digest&&i.mode==="shadow-only"&&i.fixture===fixture&&i.head===b.head&&i.blob===b.blob&&i.source===SOURCE,"identity drift");
  fail(db.prepare("SELECT count(*) AS n FROM clubs").get().n===IDS.length&&IDS.every(id=>get(db,id)),"club catalog");
  return {db,i};
 }catch(e){db.close();throw e;}
}
const get=(db,id)=>db.prepare("SELECT * FROM clubs WHERE id=?").get(id);
function reserve(db,id){
 return tx(db,()=>{
  const c=get(db,id);fail(c&&["pending","failed"].includes(c.state)&&c.attempts<3,"not eligible");
  const t=crypto.randomUUID();db.prepare("UPDATE clubs SET state='reserved',attempts=attempts+1,token=?,reason=NULL WHERE id=?").run(t,id);return t;
 });
}
function settle(db,id,t,result){
 return tx(db,()=>{
  const c=get(db,id);fail(c.state==="reserved"&&c.token===t,"reservation mismatch");
  if(result.rows){
   const e=JSON.stringify({club:id,http:200,upstream:200,at:new Date().toISOString(),rows:result.rows});
   db.prepare("UPDATE clubs SET state='verified',token=NULL,evidence=?,digest=?,reason=NULL WHERE id=?").run(e,hash(e),id);
  }else{
   fail(["http","timeout-or-network","invalid-response"].includes(result.reason),"failure reason");
   db.prepare("UPDATE clubs SET state='failed',token=NULL,evidence=NULL,digest=NULL,reason=? WHERE id=?").run(result.reason,id);
  }
 });
}
async function batch(db,n,fetcher=fetch){
 fail(Number.isInteger(n)&&n>=1&&n<=5,"batch limit");
 const eligible=[...IDS.filter(id=>get(db,id).state==="pending"),...IDS.filter(id=>{const c=get(db,id);return c.state==="failed"&&c.attempts<3;})].slice(0,n);
 for(const id of eligible){const t=reserve(db,id);settle(db,id,t,await query(id,fetcher));}
 return eligible;
}
async function makePlan(db,i,b){
 const {localizeBaseballMovementTerms:localize}=await import("../lib/baseballSpanishTerms.ts");
 const clubs=IDS.map(id=>{
  const c=get(db,id);
  if(c.state!=="verified")return {id,state:c.state,attempts:c.attempts,reason:c.reason};
  fail(c.token===null&&hash(c.evidence)===c.digest,"evidence integrity");
  const e=JSON.parse(c.evidence);fail(e.club===id&&e.http===200&&e.upstream===200&&Array.isArray(e.rows)&&e.rows.length>=1&&e.rows.length<=50,"evidence shape");
  const s=reconcile(e.rows,b.j.clubs[id],localize);
  const old=new Set(b.j.clubs[id].map(key)),localized=r=>key({...r,description:localize(r.description)}),oldLocal=new Set(b.j.clubs[id].map(localized));
  // Conservative candidate list. When ambiguity exists, no candidate is eligible.
  const candidates=s.ambiguous?[]:[...new Map(e.rows.map(r=>[key(r),r])).values()].filter(r=>!old.has(key(r))&&!oldLocal.has(localized(r)));
  if(!s.ambiguous)fail(candidates.length===s.candidates,"candidate mismatch");
  return {id,state:c.state,attempts:c.attempts,evidenceDigest:c.digest,...s,reviewCandidates:candidates};
 });
 const sum=k=>clubs.reduce((n,c)=>n+(c[k]||0),0),coverage=clubs.filter(c=>c.state==="verified").length;
 const decision=coverage!==IDS.length?"blocked-incomplete":sum("ambiguous")?"blocked-ambiguity":sum("candidates")?"review-required":"no-change";
 const p={version:1,mode:"shadow-only",operational:false,publicationAllowed:false,archiveWritten:false,identity:i,coverage,total:IDS.length,archiveCount:Object.values(b.j.clubs).flat().length,received:sum("received"),exact:sum("exact"),localized:sum("localized"),duplicateSource:sum("duplicateSource"),ambiguous:sum("ambiguous"),candidates:sum("candidates"),decision,clubs};
 if(coverage===IDS.length){
  const body=JSON.stringify(p),digest=hash(body);
  tx(db,()=>{const old=db.prepare("SELECT * FROM plan WHERE id=1").get();if(old)fail(old.digest===digest&&old.body===body,"persisted plan mismatch");else db.prepare("INSERT INTO plan VALUES (1,?,?)").run(body,digest);});
 }
 return p;
}
const compact=p=>({mode:p.mode,operational:p.operational,publicationAllowed:p.publicationAllowed,archiveWritten:p.archiveWritten,head:p.identity.head,blob:p.identity.blob,fixture:p.identity.fixture,coverage:p.coverage,total:p.total,archiveCount:p.archiveCount,received:p.received,exact:p.exact,localized:p.localized,duplicateSource:p.duplicateSource,ambiguous:p.ambiguous,candidates:p.candidates,decision:p.decision,attempts:p.clubs.map(c=>[c.id,c.state,c.attempts]),planDigest:p.coverage===p.total?hash(JSON.stringify(p)):null});
async function selfTest(){
 const b=baseline(),d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-lmp-shadow-")),file=path.join(d,"state.sqlite");
 let db;try{
  let x=open(file,b,true,true);db=x.db;const ids={aguilas:673,naranjeros:677,yaquis:680,caneros:675,tomateros:678,venados:679,jaguares:6483,charros:674,mayos:676,algodoneros:5482};
  let calls=0;const fixture=async u=>{const id=u.split("/").pop();calls++;const rows=[b.j.clubs[id][0]];if(id==="aguilas")rows.push({date:"2099-12-31",description:"[QA ONLY] shadow candidate"});return new Response(JSON.stringify({club:id,clubId:ids[id],sourceStatus:"connected",upstreamStatus:200,records:rows}),{status:200,headers:{"content-type":"application/json"}});};
  await batch(db,3,fixture);let p=await makePlan(db,x.i,b);assert.equal(p.decision,"blocked-incomplete");db.close();db=null;
  x=open(file,b,false,true);db=x.db;await batch(db,5,fixture);await batch(db,5,fixture);p=await makePlan(db,x.i,b);assert.equal(p.coverage,10);assert.equal(p.decision,"review-required");assert.equal(p.candidates,1);assert.equal(p.publicationAllowed,false);assert.equal(calls,10);
  assert.deepEqual(await batch(db,5,fixture),[]);assert.equal(calls,10);assert.deepEqual(await makePlan(db,x.i,b),p);
  assert.throws(()=>open(file,{...b,blob:"0".repeat(40)},false,true),/identity drift/);
  db.prepare("UPDATE clubs SET evidence='{}' WHERE id='aguilas'").run();await assert.rejects(()=>makePlan(db,x.i,b),/evidence integrity/);
  console.log("LMP integrated shadow QA: partial blocked, resume, candidate review only, plan replay, evidence and base drift OK");
 }finally{if(db)db.close();fs.rmSync(d,{recursive:true,force:true});}
}
async function main(){
 const [mode,file,n]=process.argv.slice(2);
 if(mode==="--self-test"&&process.argv.length===3)return selfTest();
 fail(["--start","--resume","--report"].includes(mode)&&file,"shadow CLI");
 const b=baseline(),{db,i}=open(file,b,mode==="--start");
 try{
  const called=mode==="--report"?[]:await batch(db,Number(n));
  const p=await makePlan(db,i,b),end=baseline();fail(end.head===b.head&&end.blob===b.blob,"baseline changed");
  console.log(JSON.stringify({...compact(p),called}));
 }finally{db.close();}
}
module.exports={baseline,open,makePlan,compact,batch,reserve,settle};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
