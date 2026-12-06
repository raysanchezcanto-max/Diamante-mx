"use strict";
// Isolated incident journal prototype. No network or production scheduler.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {validate,incidents,missingOccurrence,CATALOG}=require("./diamante-execution-status.cjs");
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const enc=v=>JSON.stringify(stable(v),null,2)+"\n";
const sha=v=>crypto.createHash("sha256").update(v).digest("hex");
const copy=v=>JSON.parse(JSON.stringify(v));
const time=v=>{fail(typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v,"UTC timestamp required");return Date.parse(v);};
const safeId=v=>typeof v==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(v);
const kinds=["execution","deployment","historical-integrity","alias"];
const family=k=>k.startsWith("execution-")?"execution":k.startsWith("deployment-")?"deployment":k.startsWith("alias-")||k==="unexpected-alias-activation"?"alias":k;
const empty=()=>({version:1,events:[]});
function derive(j){
 fail(j?.version===1&&Array.isArray(j.events),"journal schema");
 const state={runs:new Map(),active:new Map(),incidents:new Map(),outbox:new Map(),lastByTask:new Map(),lastAt:null,head:null};
 function queue(key,type,incident,at){
  fail(!state.outbox.has(key),"duplicate notification");
  state.outbox.set(key,{key,type,incidentId:incident.id,task:incident.task,kind:incident.kind,createdAt:at,attempts:0,status:"pending",lastAttempt:null,deliveredAt:null});
 }
 for(let i=0;i<j.events.length;i++){
  const e=j.events[i],{hash,...body}=e;
  fail(body.seq===i+1&&body.previousHash===state.head&&sha(enc(body))===hash,"journal integrity");
  const at=time(e.at);fail(state.lastAt===null||at>=time(state.lastAt),"journal time order");
  state.lastAt=e.at;state.head=hash;
  if(e.type==="result"||e.type==="missing"){
   const d=e.data,task=d.task,slot=d.scheduledAt,slotTime=time(slot);
   fail(slotTime<=at,"future occurrence");
   const last=state.lastByTask.get(task);
   fail(!last||slotTime>=time(last.slot),"stale occurrence");
   if(e.type==="result"){
    const r=validate(d.result);
    fail(r.source==="scheduled"&&r.task===task&&new Date(r.scheduledAt).toISOString()===slot&&r.finishedAt!==null&&Date.parse(r.finishedAt)<=at,"scheduled completed result required");
    fail(!state.runs.has(task+"|"+r.runId),"duplicate run");
    fail(!last||last.slot!==slot||last.type==="missing","occurrence already has result");
    state.runs.set(task+"|"+r.runId,sha(enc(r)));
   }else{
    fail(!last||last.slot!==slot,"occurrence already observed");
    fail(missingOccurrence({task,scheduledAt:slot,now:e.at,graceMinutes:d.graceMinutes,results:[]})!==null,"grace not elapsed");
   }
   state.lastByTask.set(task,{slot,type:e.type});
   const signals=e.type==="result"?incidents(d.result):[{kind:"execution-missing",severity:"warning"}];
   // A missing report may open an execution incident but cannot clear other failures.
   // A successful capture clears execution only; deployment, integrity and alias need explicit evidence.
   const grouped=new Map();
   for(const s of signals){const f=family(s.kind);fail(kinds.includes(f),"unknown incident family");const old=grouped.get(f);if(!old||s.severity==="critical"&&old.severity!=="critical")grouped.set(f,s);}
   const recover=new Set();
   if(e.type==="result"){
    const r=d.result,passed=n=>r.checks.some(c=>c.name===n&&c.status==="pass");
    if(r.outcome==="success")recover.add("execution");
    if(r.deployment.state==="READY"&&(r.repository.writeCommit||r.repository.head)&&r.deployment.commit===(r.repository.writeCommit||r.repository.head))recover.add("deployment");
    if(passed("historical-integrity"))recover.add("historical-integrity");
    if(r.aliasDiagnostic?.status==="verified")recover.add("alias");
   }
   for(const f of kinds){
    const activeKey=task+"|"+f,existing=state.active.get(activeKey),sig=grouped.get(f);
    if(sig){
     if(!existing){
      const incident={id:sha(activeKey+"|"+slot+"|"+e.seq),task,family:f,kind:sig.kind,severity:sig.severity,openedAt:e.at,lastSeenAt:e.at,resolvedAt:null,occurrences:1};
      state.incidents.set(incident.id,incident);state.active.set(activeKey,incident);queue(incident.id+"|opened","opened",incident,e.at);
     }else{
      existing.lastSeenAt=e.at;existing.occurrences++;existing.kind=sig.kind;
      if(sig.severity==="critical"&&existing.severity!=="critical"){existing.severity="critical";queue(existing.id+"|escalated","escalated",existing,e.at);}
     }
    }else if(existing&&recover.has(f)){
     existing.resolvedAt=e.at;state.active.delete(activeKey);queue(existing.id+"|resolved","resolved",existing,e.at);
    }
   }
  }else if(e.type==="attempt"){
   const {key,result,attemptId}=e.data,notice=state.outbox.get(key);
   fail(notice&&safeId(attemptId)&&["accepted","rejected","uncertain"].includes(result),"attempt fields");
   fail(notice.status==="pending","notification not pending");
   fail(notice.attempts<3,"attempt limit");
   fail(notice.lastAttempt===null||at-time(notice.lastAttempt)>=60000,"retry cooldown");
   notice.attempts++;notice.lastAttempt=e.at;
   // Explicit API rejection can retry; uncertain response might already have delivered.
   // Uncertain delivery is quarantined, never retried automatically.
   if(result==="accepted"){notice.status="accepted";notice.deliveredAt=e.at;}
   else if(result==="uncertain")notice.status="uncertain";
   else if(notice.attempts===3)notice.status="exhausted";
  }else throw Error("unknown event");
 }
 return state;
}
function append(j,type,data,at){
 const state=derive(j);time(at);
 const body={seq:j.events.length+1,previousHash:state.head,type,data:copy(data),at};
 const next={version:1,events:[...copy(j.events),{...body,hash:sha(enc(body))}]};
 derive(next);return next;
}
function recordResult(j,r,at){
 validate(r);fail(r.source==="scheduled","manual result cannot change scheduled incidents");
 fail(r.finishedAt!==null,"terminal result required");
 const s=derive(j),key=r.task+"|"+r.runId,old=s.runs.get(key);
 if(old){fail(old===sha(enc(r)),"run identity conflict");return copy(j);}
 return append(j,"result",{task:r.task,scheduledAt:new Date(r.scheduledAt).toISOString(),result:r},at);
}
function recordMissing(j,task,scheduledAt,at,graceMinutes){
 const slot=new Date(scheduledAt).toISOString(),s=derive(j),last=s.lastByTask.get(task);
 if(last&&last.slot===slot)return copy(j);
 if(!missingOccurrence({task,scheduledAt,now:at,graceMinutes,results:[]}))return copy(j);
 return append(j,"missing",{task,scheduledAt:slot,graceMinutes},at);
}
function recordAttempt(j,key,result,attemptId,at){
 const prev=j.events.find(e=>e.type==="attempt"&&e.data.attemptId===attemptId);
 if(prev){fail(prev.data.key===key&&prev.data.result===result,"attempt identity conflict");return copy(j);}
 return append(j,"attempt",{key,result,attemptId},at);
}
function view(j){const s=derive(j);return {head:s.head,incidents:[...s.incidents.values()].map(i=>({...i,durationSeconds:i.resolvedAt===null?null:(time(i.resolvedAt)-time(i.openedAt))/1000})),outbox:[...s.outbox.values()]};}
function atomic(file,bytes){
 const temp=file+"."+crypto.randomUUID()+".tmp";let fd;
 try{fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);}
 finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function read(file,expected){
 const b=fs.readFileSync(file),digest=sha(b);fail(digest===expected,"stale or damaged checkpoint");
 const journal=JSON.parse(b);derive(journal);return {journal,digest};
}
function commit(file,expected,fn){
 const lock=file+".lock",fd=fs.openSync(lock,"wx",0o600);
 try{const old=read(file,expected),next=fn(old.journal);derive(next);
  fail(next.events.length>=old.journal.events.length&&enc(next.events.slice(0,old.journal.events.length))===enc(old.journal.events),"append-only journal");
  const bytes=enc(next),digest=sha(bytes);if(digest!==expected)atomic(file,bytes);return read(file,digest);
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
function selfTest(){
 const t=n=>"2026-12-"+String(n).padStart(2,"0")+"T15:00:00.000Z",end=n=>"2026-12-"+String(n).padStart(2,"0")+"T15:31:00.000Z",later=(n,m)=>"2026-12-"+String(n).padStart(2,"0")+"T15:"+String(m).padStart(2,"0")+":00.000Z";
 const S="a".repeat(40),clubs=CATALOG["mlb-capture"];
 const make=(n,outcome="success")=>({schemaVersion:1,project:"diamante-mx",task:"mlb-capture",runId:"fixture-"+n,scheduledAt:t(n),startedAt:t(n),finishedAt:end(n),outcome,coverage:{expected:30,verified:outcome==="success"?30:0,failed:0,pending:outcome==="success"?0:30,verifiedIds:outcome==="success"?[...clubs]:[],failedIds:[],pendingIds:outcome==="success"?[]:[...clubs]},records:{added:0,archiveTotal:2770,persisted:null},repository:{head:S,writeCommit:null,archiveBlob:S},deployment:{commit:S,state:"READY",id:"fixture-deploy"},checks:[{name:"reconciliation",status:outcome==="success"?"pass":"unknown",evidence:"Fixture"}],issues:[],aliasDiagnostic:{status:"verified",proposed:18,approved:0,applied:0,conflicts:0},source:"scheduled"});
 let j=empty();j=recordMissing(j,"mlb-capture",t(5),end(5),30);assert.equal(view(j).incidents.length,1);
 assert.deepEqual(recordMissing(j,"mlb-capture",t(5),end(5),30),j);
 j=recordResult(j,make(5,"partial"),end(5));assert.equal(view(j).outbox.length,1);
 assert.deepEqual(recordResult(j,make(5,"partial"),end(5)),j);
 assert.throws(()=>recordResult(j,make(5),end(5)),/identity conflict/);
 assert.throws(()=>recordResult(j,{...make(6),source:"manual"},end(6)),/manual/);
 j=recordResult(j,make(6,"failed"),end(6));assert.equal(view(j).incidents.length,1);assert.equal(view(j).outbox.length,2);
 const key=view(j).outbox[0].key;
 j=recordAttempt(j,key,"rejected","try-1",later(6,32));assert.throws(()=>recordAttempt(j,key,"accepted","too-fast",later(6,32)),/cooldown/);
 j=recordAttempt(j,key,"accepted","try-2",later(6,33));assert.deepEqual(recordAttempt(j,key,"accepted","try-2",later(6,33)),j);
 assert.throws(()=>recordAttempt(j,key,"accepted","duplicate",later(6,34)),/not pending/);
 j=recordResult(j,make(7),end(7));let v=view(j);assert.equal(v.incidents[0].resolvedAt,end(7));assert.equal(v.incidents[0].durationSeconds,172800);assert.equal(v.outbox.length,3);
 const recovery=v.outbox.find(x=>x.type==="resolved");j=recordAttempt(j,recovery.key,"uncertain","timeout",later(7,32));assert.throws(()=>recordAttempt(j,recovery.key,"accepted","unsafe-retry",later(7,33)),/not pending/);
 assert.throws(()=>recordResult(j,{...make(5),runId:"late"},later(7,34)),/stale occurrence/);
 j=recordResult(j,make(8,"partial"),end(8));assert.equal(view(j).incidents.length,2);
 const next=make(9);next.deployment.state="ERROR";next.aliasDiagnostic.status="review";next.aliasDiagnostic.conflicts=1;
 j=recordResult(j,next,end(9));assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,2);
 j=recordMissing(j,"mlb-capture",t(10),end(10),30);assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,3);
 j=recordResult(j,make(11),end(11));assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,0);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-incident-qa-")),file=path.join(dir,"journal.json");
 try{
  atomic(file,enc(empty()));const initial=sha(enc(empty())),saved=commit(file,initial,()=>j);
  assert.deepEqual(read(file,saved.digest).journal,stable(j));
  assert.equal(commit(file,saved.digest,x=>x).digest,saved.digest);
  assert.throws(()=>commit(file,initial,x=>x),/checkpoint/);
  assert.throws(()=>commit(file,saved.digest,()=>empty()),/append-only/);
  fs.writeFileSync(file+".lock","busy",{flag:"wx"});assert.throws(()=>commit(file,saved.digest,x=>x),{code:"EEXIST"});fs.unlinkSync(file+".lock");
  const tamper=copy(j);tamper.events[0].data.graceMinutes=1;assert.throws(()=>derive(tamper),/integrity/);
  fs.writeFileSync(file,"{bad");assert.throws(()=>read(file,saved.digest),/checkpoint/);
  atomic(file,enc(j));assert.equal(read(file,saved.digest).digest,saved.digest);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 console.log("Diamante incident journal: lifecycle, dedup, escalation, recovery, uncertain delivery, retry and isolated persistence OK");
}
module.exports={empty,recordResult,recordMissing,recordAttempt,view,read,commit};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("Isolated QA only: --self-test");process.exitCode=1;}}
