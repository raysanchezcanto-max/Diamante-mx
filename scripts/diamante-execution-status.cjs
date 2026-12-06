"use strict";
// Pure v1 validator and notification planner. No IO, no credentials, no real sends.
// Catalog is explicitly the 2026 season: update deliberately when leagues change.
const assert=require("node:assert/strict");
const CATALOG=Object.freeze({
 "lmp-capture":Object.freeze("aguilas naranjeros yaquis caneros tomateros venados jaguares charros mayos algodoneros".split(" ")),
 "lmb-capture":Object.freeze("algodoneros tecos acereros caliente charros rieleros saraperos sultanes toros diablos-rojos el-aguila guerreros leones pericos piratas tigres bravos olmecas dorados conspiradores".split(" ")),
 "mlb-capture":Object.freeze("108 109 110 111 112 113 114 115 116 117 118 119 120 121 133 134 135 136 137 138 139 140 141 142 143 144 145 146 147 158".split(" "))
});
const TASKS=Object.freeze([...Object.keys(CATALOG),"audit"]);
const fail=(x,m)=>{if(!x)throw Error(m);};
const plain=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const one=(v,allowed)=>allowed.includes(v);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const stamp=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x))&&validDate(x.slice(0,10))&&Number(x.slice(11,13))<24&&Number(x.slice(14,16))<60&&Number(x.slice(17,19))<60;
function validDate(x){return /^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;}
const exact=(o,keys,name)=>{fail(plain(o),name+" object");fail(Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)),name+" fields");};
const nullable=(x,p)=>x===null||p(x);
// Free text is deliberately bounded and never accepted as a URL, key or header.
// This is not a guarantee of secret detection; producers must sanitize before ingest.
const short=x=>typeof x==="string"&&x.length>0&&x.length<=240&&!/[\r\n\t]|https?:\/\/|bearer\s|(?:token|password|api[_-]?key|authorization)\s*[:=]|\b\d{6,}:[A-Za-z0-9_-]{20,}/i.test(x);
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length;
const checkPassed=(r,name)=>r.checks.some(c=>c.name===name&&c.status==="pass");
function validate(r){
 exact(r,["schemaVersion","project","task","runId","scheduledAt","startedAt","finishedAt","outcome","coverage","records","repository","deployment","checks","issues","aliasDiagnostic","source"],"result");
 fail(r.schemaVersion===1&&r.project==="diamante-mx"&&one(r.task,TASKS)&&id(r.runId),"result identity");
 fail(one(r.source,["scheduled","manual"])&&one(r.outcome,["success","partial","failed","blocked","unknown"]),"result status");
 fail(nullable(r.scheduledAt,stamp)&&nullable(r.startedAt,stamp)&&nullable(r.finishedAt,stamp),"timestamps");
 fail(r.source!=="scheduled"||stamp(r.scheduledAt),"scheduled occurrence required");
 fail(r.finishedAt===null||r.startedAt!==null&&Date.parse(r.finishedAt)>=Date.parse(r.startedAt),"timestamp order");
 fail(r.outcome!=="success"||stamp(r.startedAt)&&stamp(r.finishedAt),"success needs execution times");
 exact(r.repository,["head","writeCommit","archiveBlob"],"repository");
 fail(Object.values(r.repository).every(v=>nullable(v,sha)),"repository SHA");
 exact(r.deployment,["commit","state","id"],"deployment");
 fail(nullable(r.deployment.commit,sha)&&nullable(r.deployment.id,id)&&one(r.deployment.state,["READY","ERROR","BUILDING","QUEUED","unknown"]),"deployment fields");
 fail(r.deployment.state!=="READY"||sha(r.deployment.commit)&&id(r.deployment.id),"READY evidence");
 fail(Array.isArray(r.checks)&&r.checks.length<=40,"checks");
 for(const c of r.checks){exact(c,["name","status","evidence"],"check");fail(id(c.name)&&one(c.status,["pass","warn","fail","unknown"])&&nullable(c.evidence,short)&&(c.status!=="pass"||short(c.evidence)),"check evidence");}
 fail(unique(r.checks.map(c=>c.name)),"duplicate checks");
 fail(Array.isArray(r.issues)&&r.issues.length<=50,"issues");
 for(const i of r.issues){exact(i,["code","scope","explanation"],"issue");fail(id(i.code)&&id(i.scope)&&short(i.explanation),"issue fields");}
 if(r.task==="audit"){
  fail(r.coverage===null&&r.records===null&&r.aliasDiagnostic===null,"audit fields");
  if(r.outcome==="success")fail(["historical-integrity","deployment-match","capture-evidence"].every(n=>checkPassed(r,n)),"audit success lacks checks");
 }else{
  const roster=CATALOG[r.task],c=r.coverage;
  exact(c,["expected","verified","failed","pending","verifiedIds","failedIds","pendingIds"],"coverage");
  fail(c.expected===roster.length,"coverage expected");
  for(const k of ["verified","failed","pending"])fail(int(c[k])&&unique(c[k+"Ids"])&&c[k]===c[k+"Ids"].length,"coverage "+k);
  const all=[...c.verifiedIds,...c.failedIds,...c.pendingIds];
  fail(unique(all)&&all.length===roster.length&&all.every(v=>roster.includes(v)),"coverage roster partition");
  exact(r.records,["added","archiveTotal","persisted"],"records");
  fail(nullable(r.records.added,int)&&nullable(r.records.archiveTotal,int)&&nullable(r.records.persisted,v=>typeof v==="boolean"),"record fields");
  fail(r.records.added===null||r.records.archiveTotal===null||r.records.added<=r.records.archiveTotal,"record count");
  if(r.outcome==="success"){
   fail(c.verified===c.expected,"success needs full coverage");
   fail(checkPassed(r,"reconciliation"),"success needs reconciliation");
   fail(int(r.records.added)&&int(r.records.archiveTotal)&&sha(r.repository.head)&&sha(r.repository.archiveBlob),"success needs counts and archive evidence");
   if(r.records.added>0)fail(r.records.persisted===true&&sha(r.repository.writeCommit)&&checkPassed(r,"persistence"),"success needs persisted changes");
  }
  if(r.task==="mlb-capture"){
   const d=r.aliasDiagnostic;exact(d,["status","proposed","approved","applied","conflicts"],"alias");
   fail(one(d.status,["not-run","verified","review","blocked"])&&["proposed","approved","applied","conflicts"].every(k=>nullable(d[k],int)),"alias fields");
   if(d.status==="verified")fail(d.proposed===18&&d.approved===0&&d.applied===0&&d.conflicts===0,"pilot verification");
   if(d.status==="not-run")fail(["proposed","approved","applied","conflicts"].every(k=>d[k]===null),"not-run cannot claim counts");
  }else fail(r.aliasDiagnostic===null,"alias MLB only");
 }
 if(r.outcome==="success")fail(r.issues.length===0&&!r.checks.some(c=>c.status==="fail"),"success with failure");
 return r;
}
// Classification only; receipt/dedup persistence must be implemented by authenticated consumer.
function incidents(r){
 validate(r);const out=[];const push=(kind,severity)=>out.push({key:[r.project,r.task,r.runId,kind].join("|"),kind,severity,task:r.task,runId:r.runId,source:r.source});
 if(r.outcome!=="success")push("execution-"+r.outcome,r.outcome==="failed"?"critical":"warning");
 if(r.deployment.state==="ERROR")push("deployment-error","critical");
 if(r.deployment.state==="READY"&&(r.repository.writeCommit||r.repository.head)&&r.deployment.commit!==(r.repository.writeCommit||r.repository.head))push("deployment-mismatch","warning");
 if(r.checks.some(c=>c.name==="historical-integrity"&&c.status==="fail"))push("historical-integrity","critical");
 const a=r.aliasDiagnostic;
 if(a&&(a.approved>0||a.applied>0))push("unexpected-alias-activation","critical");
 if(a&&(a.status==="review"||a.status==="blocked"||a.conflicts>0))push("alias-review","warning");
 if(a&&a.status==="not-run")push("alias-unverified","warning");
 return out;
}
// Occurrence explicitly supplied by scheduler. A manual audit never satisfies this slot.
function missingOccurrence({task,scheduledAt,now,graceMinutes,results}){
 fail(one(task,TASKS)&&stamp(scheduledAt)&&stamp(now)&&int(graceMinutes)&&graceMinutes<=1440&&Array.isArray(results),"occurrence fields");
 const found=results.map(validate).some(r=>r.task===task&&r.source==="scheduled"&&Date.parse(r.scheduledAt)===Date.parse(scheduledAt)&&r.finishedAt!==null&&r.outcome!=="unknown");
 if(found||Date.parse(now)<Date.parse(scheduledAt)+graceMinutes*60000)return null;
 return {key:["diamante-mx",task,new Date(scheduledAt).toISOString(),"execution-missing"].join("|"),kind:"execution-missing",severity:"warning",task};
}
function selfTest(){
 const S="a".repeat(40),T="b".repeat(40),at="2026-12-05T09:00:00-06:00",end="2026-12-05T09:01:00-06:00";
 const make=task=>({schemaVersion:1,project:"diamante-mx",task,runId:"fixture-1",scheduledAt:at,startedAt:at,finishedAt:end,outcome:"success",coverage:{expected:CATALOG[task].length,verified:CATALOG[task].length,failed:0,pending:0,verifiedIds:[...CATALOG[task]],failedIds:[],pendingIds:[]},records:{added:0,archiveTotal:2770,persisted:null},repository:{head:S,writeCommit:null,archiveBlob:T},deployment:{commit:S,state:"READY",id:"fixture-deploy"},checks:[{name:"reconciliation",status:"pass",evidence:"All rows compared"}],issues:[],aliasDiagnostic:task==="mlb-capture"?{status:"verified",proposed:18,approved:0,applied:0,conflicts:0}:null,source:"scheduled"});
 for(const t of Object.keys(CATALOG))assert.deepEqual(incidents(make(t)),[]);
 const ok=make("mlb-capture"),edit=fn=>{const r=structuredClone(ok);fn(r);return r;},invalid=(fn,re)=>assert.throws(()=>validate(edit(fn)),re);
 const incomplete=edit(r=>{r.outcome="partial";r.coverage.verifiedIds=[];r.coverage.pendingIds=[...CATALOG[r.task]];r.coverage.verified=0;r.coverage.pending=30;r.records={added:null,archiveTotal:null,persisted:null};});
 assert.equal(incidents(incomplete)[0].kind,"execution-partial");
 assert.throws(()=>validate({...incomplete,outcome:"success"}),/full coverage/);
 invalid(r=>{r.coverage.verifiedIds[0]=r.coverage.verifiedIds[1]},/coverage/);
 invalid(r=>{r.coverage.verifiedIds[0]="999"},/roster/);
 invalid(r=>{r.coverage.verifiedIds[0]=108},/roster/);
 invalid(r=>{r.records.added=1},/persisted changes/);
 const written=edit(r=>{r.records.added=1;r.records.persisted=true;r.repository.writeCommit=T;r.deployment.commit=T;r.checks.push({name:"persistence",status:"pass",evidence:"Write confirmed"});});
 assert.deepEqual(incidents(written),[]);
 invalid(r=>{r.checks=[]},/reconciliation/);
 invalid(r=>{r.finishedAt="2026-12-05T08:00:00-06:00"},/timestamp order/);
 invalid(r=>{r.startedAt="2026-02-30T09:00:00-06:00"},/timestamps/);
 invalid(r=>{r.deployment.commit=null},/READY evidence/);
 invalid(r=>{r.aliasDiagnostic.applied=1},/pilot verification/);
 invalid(r=>{r.checks[0].evidence="token=example"},/check evidence/);
 invalid(r=>{r.extra="secret"},/result fields/);
 assert.equal(incidents(edit(r=>{r.deployment.commit=T}))[0].kind,"deployment-mismatch");
 assert.equal(incidents(edit(r=>{r.deployment.state="ERROR"}))[0].kind,"deployment-error");
 assert.equal(incidents(edit(r=>{r.aliasDiagnostic.status="review";r.aliasDiagnostic.conflicts=1}))[0].kind,"alias-review");
 assert.equal(incidents(edit(r=>{r.aliasDiagnostic={status:"not-run",proposed:null,approved:null,applied:null,conflicts:null}}))[0].kind,"alias-unverified");
 const o={task:"mlb-capture",scheduledAt:at,now:"2026-12-05T09:31:00-06:00",graceMinutes:30,results:[]};
 assert.equal(missingOccurrence(o).kind,"execution-missing");
 assert.equal(missingOccurrence({...o,now:end}),null);
 assert.equal(missingOccurrence({...o,results:[ok]}),null);
 assert.equal(missingOccurrence({...o,results:[incomplete]}),null);
 assert.equal(missingOccurrence({...o,results:[{...ok,source:"manual"}]}).kind,"execution-missing");
 assert.equal(missingOccurrence({...o,results:[{...ok,outcome:"unknown",startedAt:null,finishedAt:null}]}).kind,"execution-missing");
 assert.equal(missingOccurrence({...o,scheduledAt:"2026-12-05T15:00:00Z"}).key,missingOccurrence(o).key);
 assert.deepEqual(incidents(incomplete),incidents(incomplete));
 const audit={...ok,task:"audit",coverage:null,records:null,aliasDiagnostic:null,checks:["historical-integrity","deployment-match","capture-evidence"].map(name=>({name,status:"pass",evidence:"Fixture only"}))};
 assert.deepEqual(incidents(audit),[]);
 assert.throws(()=>validate({...audit,checks:[]}),/audit success/);
 console.log("Diamante status v1: roster, evidence, no-change success, missing run, manual isolation, deployment and alias alerts OK");
}
module.exports={validate,incidents,missingOccurrence,CATALOG};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("Pure module: --self-test only");process.exitCode=1;}}
