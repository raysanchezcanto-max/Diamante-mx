"use strict";
// QA-only resumable capture batches. No feed, archive, GitHub or Telegram writes.
// Adapter results are synthetic; digest detects corruption, not producer authenticity.
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {CATALOG}=require("./diamante-execution-status.cjs");
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const hex=(s,n)=>typeof s==="string"&&s.length===n&&/^[a-f0-9]+$/.test(s);
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const clone=x=>JSON.parse(JSON.stringify(x));
const canon=x=>Array.isArray(x)?x.map(canon):x!==null&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const bytes=x=>JSON.stringify(canon(x));
const exact=(o,ks)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const MAX_ATTEMPTS=3,MAX_BATCH=5,MAX_BYTES=2*1024*1024;
function identity(i){
 fail(exact(i,["task","runId","baseHead","archiveBlob"]),"identity fields");
 fail(Object.hasOwn(CATALOG,i.task)&&typeof i.runId==="string"&&/^qa-[a-zA-Z0-9._-]{1,80}$/.test(i.runId)&&hex(i.baseHead,40)&&hex(i.archiveBlob,40),"QA identity");
}
function valid(c){
 fail(exact(c,["version","mode","identity","clubs"])&&c.version===1&&c.mode==="qa-only","QA checkpoint");
 identity(c.identity);
 const roster=CATALOG[c.identity.task];
 fail(exact(c.clubs,roster),"roster");
 for(const id of roster){
  const s=c.clubs[id];
  fail(exact(s,["attempts","state","rows","digest","error"]),"club fields");
  fail(Number.isInteger(s.attempts)&&s.attempts>=0&&s.attempts<=MAX_ATTEMPTS,"attempt count");
  if(s.state==="pending")fail(s.attempts===0&&s.rows===null&&s.digest===null&&s.error===null,"pending state");
  else if(s.state==="failed")fail(s.attempts>0&&s.rows===null&&s.digest===null&&["timeout","http","malformed","interrupted"].includes(s.error),"failed state");
  else if(s.state==="verified"){
   fail(s.attempts>0&&s.error===null&&Array.isArray(s.rows)&&s.rows.length<=1000,"verified rows");
   fail(s.rows.every(r=>exact(r,["fixtureId"])&&typeof r.fixtureId==="string"&&/^fixture-[A-Za-z0-9._-]{1,80}$/.test(r.fixtureId)),"synthetic rows only");
   fail(new Set(s.rows.map(r=>r.fixtureId)).size===s.rows.length&&s.digest===sha(bytes(s.rows)),"row integrity");
  }else throw Error("invalid state");
 }
 fail(Buffer.byteLength(bytes(c))<=MAX_BYTES,"checkpoint size");
 return c;
}
function start(i){identity(i);return valid({version:1,mode:"qa-only",identity:clone(i),clubs:Object.fromEntries(CATALOG[i.task].map(id=>[id,{attempts:0,state:"pending",rows:null,digest:null,error:null}]))});}
function resume(c,i){valid(c);identity(i);fail(bytes(c.identity)===bytes(i),"identity or archive changed; restart/reconcile explicitly");return c;}
function nextBatch(c,i,size=MAX_BATCH){
 resume(c,i);fail(Number.isInteger(size)&&size>=1&&size<=MAX_BATCH,"batch size");
 const entries=CATALOG[i.task];
 return [...entries.filter(id=>c.clubs[id].state==="pending"),...entries.filter(id=>c.clubs[id].state==="failed"&&c.clubs[id].attempts<MAX_ATTEMPTS)].slice(0,size);
}
function record(c,i,id,result){
 resume(c,i);
 fail(Object.hasOwn(c.clubs,id),"foreign club");
 const previous=c.clubs[id];
 fail(previous.state!=="verified"&&previous.attempts<MAX_ATTEMPTS,"already verified or exhausted");
 const copy=clone(c),attempts=previous.attempts+1;
 if(result?.ok===true){
  fail(exact(result,["ok","rows","http","source"])&&result.http===200&&result.source==="fixture-connected","missing QA source evidence");
  copy.clubs[id]={attempts,state:"verified",rows:clone(result.rows),digest:sha(bytes(result.rows)),error:null};
 }else{
  fail(exact(result,["ok","error"])&&result.ok===false,"failure shape");
  copy.clubs[id]={attempts,state:"failed",rows:null,digest:null,error:result.error};
 }
 return valid(copy);
}
function report(c){
 valid(c);const ids=CATALOG[c.identity.task],verified=ids.filter(id=>c.clubs[id].state==="verified"),failed=ids.filter(id=>c.clubs[id].state==="failed"),pending=ids.filter(id=>c.clubs[id].state==="pending");
 return {mode:c.mode,operational:false,expected:ids.length,verified,failed,pending,exhausted:failed.filter(id=>c.clubs[id].attempts===MAX_ATTEMPTS),allFixturesVerified:verified.length===ids.length,fixtureRows:verified.reduce((n,id)=>n+c.clubs[id].rows.length,0),archiveWritten:false};
}
// Local isolated checkpoint. External expected digest is mandatory on resume/update.
// Lock is local only; no distributed CAS. The QA caller must store its digest separately.
function load(file,expected,i){
 fail(hex(expected,64),"expected digest required");
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 let b;try{const st=fs.fstatSync(fd);fail(st.isFile()&&st.size<=MAX_BYTES,"file shape");b=fs.readFileSync(fd);}finally{fs.closeSync(fd);}
 fail(b.length<=MAX_BYTES&&sha(b)===expected,"checkpoint changed or corrupt");
 return resume(JSON.parse(b.toString("utf8")),i);
}
function save(file,c,expected){
 valid(c);const lock=file+".lock",temp=file+"."+crypto.randomUUID()+".tmp";
 const fd=fs.openSync(lock,"wx");
 try{
  if(expected===null)fail(!fs.existsSync(file),"checkpoint already exists");
  else{
   const prior=load(file,expected,c.identity);
   for(const id of CATALOG[c.identity.task]){
    const a=prior.clubs[id],b=c.clubs[id];
    fail(b.attempts>=a.attempts&&b.attempts<=a.attempts+1,"invalid transition");
    if(a.state==="verified"||b.attempts===a.attempts)fail(bytes(a)===bytes(b),"changed accepted evidence");
   }
  }
  const body=bytes(c),out=fs.openSync(temp,"wx",0o600);
  try{fs.writeFileSync(out,body);fs.fsyncSync(out);}finally{fs.closeSync(out);}
  fs.renameSync(temp,file);
  return sha(body);
 }finally{fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);fs.unlinkSync(lock);}
}
function selfTest(){
 const i={task:"lmp-capture",runId:"qa-resume",baseHead:"a".repeat(40),archiveBlob:"b".repeat(40)};
 const ok=id=>({ok:true,rows:[{fixtureId:"fixture-"+id}],http:200,source:"fixture-connected"});
 const d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-capture-qa-")),file=path.join(d,"checkpoint.json");
 try{
  let c=start(i),digest=save(file,c,null);
  const first=nextBatch(c,i);assert.equal(first.length,5);
  for(const id of first.slice(0,3)){c=record(c,i,id,ok(id));digest=save(file,c,digest);}
  c=load(file,digest,i);assert.equal(report(c).verified.length,3);assert(!nextBatch(c,i).includes(first[0]));
  assert.throws(()=>resume(c,{...i,archiveBlob:"c".repeat(40)}),/changed/);
  assert.throws(()=>resume(c,{...i,runId:"qa-other"}),/changed/);
  assert.throws(()=>record(c,i,first[0],ok(first[0])),/already verified/);
  assert.throws(()=>record(c,i,"108",ok("108")),/foreign/);
  assert.throws(()=>record(c,i,first[3],{...ok(first[3]),http:503}),/source evidence/);
  assert.throws(()=>record(c,i,first[3],{...ok(first[3]),rows:[{fixtureId:"real-record"}]}),/synthetic/);
  c=record(c,i,first[3],{ok:false,error:"timeout"});digest=save(file,c,digest);
  while(nextBatch(c,i).length){for(const id of nextBatch(c,i)){c=record(c,i,id,ok(id));digest=save(file,c,digest);}}
  assert.equal(report(c).verified.length,10);assert.equal(c.clubs[first[3]].attempts,2);
  assert.equal(report(c).archiveWritten,false);assert.equal(report(c).operational,false);
  assert.throws(()=>save(file,c,"0".repeat(64)),/changed or corrupt/);
  const corrupt=clone(c);corrupt.clubs[first[0]].rows[0].fixtureId="fixture-tampered";
  assert.throws(()=>valid(corrupt),/integrity/);
  fs.writeFileSync(file+".lock","busy");assert.throws(()=>save(file,c,digest),/EEXIST/);fs.unlinkSync(file+".lock");
  fs.appendFileSync(file," ");assert.throws(()=>load(file,digest,i),/corrupt/);
  for(const task of ["lmb-capture","mlb-capture"]){
   const other={...i,task},a=start(other);assert.equal(report(a).expected,CATALOG[task].length);
   let b=a,id=nextBatch(a,other)[0];for(let n=0;n<3;n++)b=record(b,other,id,{ok:false,error:"http"});
   assert(report(b).exhausted.includes(id));assert(!nextBatch(b,other).includes(id));
  }
  console.log("Diamante capture checkpoint QA: batches, restart, retry limit, evidence, archive drift and local persistence OK");
 }finally{fs.rmSync(d,{recursive:true,force:true});}
}
module.exports={start,resume,nextBatch,record,report,load,save};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("QA-only: --self-test");process.exitCode=1;}}
