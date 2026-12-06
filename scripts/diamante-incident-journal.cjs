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
 const state={runs:new Map(),active:new Map(),incidents:new Map(),outbox:new Map(),lastByTask:new Map(),results:new Map(),summaries:new Set(),attemptIds:new Set(),lastAt:null,head:null};
 function queue(key,type,incident,at){
  fail(!state.outbox.has(key),"duplicate notification");
  state.outbox.set(key,{key,type,incidentId:incident.id,task:incident.task,kind:incident.kind,createdAt:at,attempts:0,status:"pending",lastAttempt:null,deliveredAt:null,reservation:null});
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
    state.runs.set(task+"|"+r.runId,sha(enc(r)));state.results.set(task+"|"+slot,r);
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
  }else if(e.type==="summary"){
   const {day}=e.data;
   fail(!state.summaries.has(day),"summary already queued");
   const results=summaryResults(state,day,e.at);
   state.summaries.add(day);
   const key="diamante-mx|daily-summary|"+day;
   state.outbox.set(key,{key,type:"daily-summary",incidentId:null,task:"daily-summary",kind:"daily-success",createdAt:e.at,attempts:0,status:"pending",lastAttempt:null,deliveredAt:null,reservation:null,day,runs:results.map(r=>({task:r.task,runId:r.runId,added:r.records?.added??null,archiveTotal:r.records?.archiveTotal??null}))});
  }else if(e.type==="reserve"){
   const {key,attemptId}=e.data,notice=state.outbox.get(key);
   fail(notice&&safeId(attemptId)&&!state.attemptIds.has(attemptId),"reservation identity");
   fail(notice.status==="pending","notification not pending");
   fail(notice.attempts<3,"attempt limit");
   fail(notice.lastAttempt===null||at-time(notice.lastAttempt)>=60000,"retry cooldown");
   if(notice.incidentId!==null){
    const predecessors=[...state.outbox.values()].filter(n=>n.incidentId===notice.incidentId&&n.key!==key);
    const priority={opened:0,escalated:1,resolved:2};
    fail(predecessors.every(n=>priority[n.type]>=priority[notice.type]||n.status==="accepted"),"earlier transition not accepted");
   }
   state.attemptIds.add(attemptId);notice.status="reserved";notice.reservation=attemptId;notice.attempts++;notice.lastAttempt=e.at;
  }else if(e.type==="attempt"){
   const {key,result,attemptId}=e.data,notice=state.outbox.get(key);
   fail(notice&&safeId(attemptId)&&["accepted","rejected","uncertain"].includes(result),"attempt fields");
   fail(notice.status==="reserved"&&notice.reservation===attemptId,"reservation required");
   notice.reservation=null;
   if(result==="accepted"){notice.status="accepted";notice.deliveredAt=e.at;}
   else if(result==="uncertain")notice.status="uncertain";
   else notice.status=notice.attempts===3?"exhausted":"pending";
  }else throw Error("unknown event");
 }
 return state;
}
// Daily summary is deliberately strict: exactly the four scheduled slots for a
// Mexico City calendar day, complete results, matched deployments and no open incidents.
const SLOT_HOURS={"lmp-capture":"08:00","lmb-capture":"08:30","mlb-capture":"09:00",audit:"09:30"};
function localSlot(iso){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(iso));
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {day:p.year+"-"+p.month+"-"+p.day,hour:p.hour+":"+p.minute+":"+p.second};
}
function summaryResults(state,day,at){
 fail(typeof day==="string"&&/^\d{4}-\d\d-\d\d$/.test(day)&&localSlot(at).day===day,"summary day");
 fail(state.active.size===0,"open incidents");
 const rows=Object.entries(SLOT_HOURS).map(([task,hour])=>{
  const found=[...state.results.values()].filter(r=>r.task===task&&localSlot(r.scheduledAt).day===day&&localSlot(r.scheduledAt).hour===hour+":00");
  fail(found.length===1,"missing daily task "+task);
  const r=found[0];
  fail(r.outcome==="success"&&incidents(r).length===0&&r.deployment.state==="READY"&&(r.repository.writeCommit||r.repository.head)===r.deployment.commit,"daily task not verified "+task);
  fail(Date.parse(r.finishedAt)<=time(at),"future result");
  return r;
 });
 fail(Date.parse(rows[3].startedAt)>=Math.max(...rows.slice(0,3).map(r=>Date.parse(r.finishedAt))),"audit preceded capture completion");
 return rows;
}
function queueSummary(j,day,at){
 const s=derive(j);if(s.summaries.has(day))return copy(j);
 return append(j,"summary",{day},at);
}
function reserve(j,key,attemptId,at){
 // A successful durable CAS of this new event is required BEFORE any external send.
 // Replaying an existing reservation never grants permission to send again.
 return append(j,"reserve",{key,attemptId},at);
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
 j=reserve(j,key,"try-1",later(6,32));assert.throws(()=>reserve(j,key,"try-1",later(6,32)),/reservation identity/);j=recordAttempt(j,key,"rejected","try-1",later(6,32));assert.throws(()=>reserve(j,key,"too-fast",later(6,32)),/cooldown/);
 j=reserve(j,key,"try-2",later(6,33));j=recordAttempt(j,key,"accepted","try-2",later(6,33));assert.deepEqual(recordAttempt(j,key,"accepted","try-2",later(6,33)),j);
 assert.throws(()=>reserve(j,key,"duplicate",later(6,34)),/not pending/);const escalation=view(j).outbox.find(x=>x.type==="escalated");j=reserve(j,escalation.key,"esc-1",later(6,34));j=recordAttempt(j,escalation.key,"accepted","esc-1",later(6,34));
 j=recordResult(j,make(7),end(7));let v=view(j);assert.equal(v.incidents[0].resolvedAt,end(7));assert.equal(v.incidents[0].durationSeconds,172800);assert.equal(v.outbox.length,3);
 const recovery=v.outbox.find(x=>x.type==="resolved");j=reserve(j,recovery.key,"timeout",later(7,32));assert.throws(()=>reserve(j,recovery.key,"unsafe-retry",later(7,33)),/not pending/);j=recordAttempt(j,recovery.key,"uncertain","timeout",later(7,32));assert.throws(()=>reserve(j,recovery.key,"unsafe-retry",later(7,33)),/not pending/);
 assert.throws(()=>recordResult(j,{...make(5),runId:"late"},later(7,34)),/stale occurrence/);
 j=recordResult(j,make(8,"partial"),end(8));assert.equal(view(j).incidents.length,2);
 const next=make(9);next.deployment.state="ERROR";next.aliasDiagnostic.status="review";next.aliasDiagnostic.conflicts=1;
 j=recordResult(j,next,end(9));assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,2);
 j=recordMissing(j,"mlb-capture",t(10),end(10),30);assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,3);
 j=recordResult(j,make(11),end(11));assert.equal(view(j).incidents.filter(x=>!x.resolvedAt).length,0);
 // Additional delivery/order and daily consolidation QA.
 let q=empty();q=recordResult(q,make(5,"failed"),end(5));q=recordResult(q,make(6),end(6));
 const opening=view(q).outbox.find(n=>n.type==="opened"),closing=view(q).outbox.find(n=>n.type==="resolved");
 assert.throws(()=>reserve(q,closing.key,"bad-order",later(6,32)),/earlier transition/);
 assert.throws(()=>recordAttempt(q,opening.key,"accepted","no-reservation",later(6,32)),/reservation required/);
 q=reserve(q,opening.key,"crashed",later(6,32));const recovered=JSON.parse(enc(q));
 assert.equal(view(recovered).outbox[0].status,"reserved");
 assert.throws(()=>reserve(recovered,opening.key,"new-sender",later(6,33)),/not pending/);
 q=recordAttempt(recovered,opening.key,"uncertain","crashed",later(6,33));assert.equal(view(q).outbox[0].status,"uncertain");
 assert.throws(()=>reserve(q,closing.key,"bad-order-2",later(6,34)),/earlier transition/);
 let exhausted=recordResult(empty(),make(5,"failed"),end(5));const exhaustedKey=view(exhausted).outbox[0].key;
 for(let n=1;n<=3;n++){exhausted=reserve(exhausted,exhaustedKey,"reject-"+n,later(5,31+n));exhausted=recordAttempt(exhausted,exhaustedKey,"rejected","reject-"+n,later(5,31+n));}
 assert.equal(view(exhausted).outbox[0].status,"exhausted");
 assert.throws(()=>reserve(exhausted,exhaustedKey,"reject-4",later(5,35)),/not pending/);
 const day="2026-12-06",summaryAt=day+"T15:45:00.000Z";
 const daily=(task,h,m)=>{
  const start=day+"T"+h+":"+m+":00.000Z",finish=new Date(Date.parse(start)+60000).toISOString(),r={...make(6),task,runId:"daily-"+task,scheduledAt:start,startedAt:start,finishedAt:finish};
  if(task==="audit"){r.coverage=null;r.records=null;r.aliasDiagnostic=null;r.checks=["historical-integrity","deployment-match","capture-evidence"].map(name=>({name,status:"pass",evidence:"Fixture"}));}
  else{const roster=CATALOG[task];r.coverage={expected:roster.length,verified:roster.length,failed:0,pending:0,verifiedIds:[...roster],failedIds:[],pendingIds:[]};if(task!=="mlb-capture")r.aliasDiagnostic=null;}
  return r;
 };
 const slots=[daily("lmp-capture","14","00"),daily("lmb-capture","14","30"),daily("mlb-capture","15","00"),daily("audit","15","30")];let dayJournal=empty();
 for(const r of slots.slice(0,3))dayJournal=recordResult(dayJournal,r,r.finishedAt);
 assert.throws(()=>queueSummary(dayJournal,day,summaryAt),/missing daily task audit/);
 dayJournal=recordResult(dayJournal,slots[3],slots[3].finishedAt);dayJournal=queueSummary(dayJournal,day,summaryAt);
 assert.equal(view(dayJournal).outbox.length,1);assert.equal(view(dayJournal).outbox[0].runs.length,4);
 assert.deepEqual(queueSummary(dayJournal,day,summaryAt),dayJournal);
 const summaryKey=view(dayJournal).outbox[0].key;dayJournal=reserve(dayJournal,summaryKey,"daily-send",summaryAt);dayJournal=recordAttempt(dayJournal,summaryKey,"accepted","daily-send",summaryAt);
 assert.equal(view(dayJournal).outbox[0].status,"accepted");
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
 console.log("Diamante incident journal: lifecycle, reservation, delivery ordering, retry, crash quarantine, daily summary and isolated persistence OK");
}
module.exports={empty,recordResult,recordMissing,reserve,recordAttempt,queueSummary,view,read,commit};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("Isolated QA only: --self-test");process.exitCode=1;}}
