"use strict";
// QA only: a Git mailbox is a proposed transport, not an authorization source.
// No GitHub credentials, network requests, scheduler or Telegram calls.
const {createHash}=require("node:crypto"),assert=require("node:assert/strict");
const {validate,CATALOG}=require("./diamante-execution-status.cjs");
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const encode=v=>JSON.stringify(stable(v),null,2)+"\n";
const hash=(alg,b)=>createHash(alg).update(b).digest("hex");
const blob=b=>{const bytes=Buffer.from(b);return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");};
const ROUTE=Object.freeze({repository:"raysanchezcanto-max/Rymcora-Company",branch:"diamante-alert-transport-qa",prefix:"monitoring/diamante/qa/v1/"});
function pack(result){
 validate(result);
 check(result.source==="scheduled"&&result.finishedAt!==null,"terminal scheduled report required");
 check(result.runId.startsWith("fixture-"),"QA fixture only; live transport disabled");
 const slot=new Date(result.scheduledAt).toISOString();
 const key=hash("sha256",encode([result.project,result.task,slot,result.runId]));
 const envelope={version:1,mode:"qa-only",key,resultDigest:hash("sha256",encode(result)),result};
 const bytes=encode(envelope);
 return {path:ROUTE.prefix+result.task+"/"+key+".json",bytes,blob:blob(bytes)};
}
// Caller must supply bytes read through an authenticated private-repository client,
// and independently observed repository, branch, commit and blob metadata.
// These parameters do not prove authentication; production ingest stays disabled.
function unpack({repository,branch,commit,path,blob:observedBlob,bytes}){
 check(repository===ROUTE.repository&&branch===ROUTE.branch,"wrong mailbox");
 check(typeof commit==="string"&&/^[a-f0-9]{40}$/.test(commit),"pinned commit required");
 check(typeof bytes==="string"&&Buffer.byteLength(bytes)<=65536,"mailbox byte limit");
 check(blob(bytes)===observedBlob,"Git blob mismatch");
 const envelope=JSON.parse(bytes),expected=pack(envelope.result);
 check(path===expected.path&&expected.bytes===bytes&&expected.blob===observedBlob,"envelope/path mismatch");
 return {mode:"qa-only",transportIntegrity:true,producerAuthenticated:false,operational:false,result:envelope.result,commit};
}
function fixture(){
 const roster=[...CATALOG["mlb-capture"]];
 return {schemaVersion:1,project:"diamante-mx",task:"mlb-capture",runId:"fixture-transport-20261206",scheduledAt:"2026-12-06T15:00:00.000Z",startedAt:"2026-12-06T15:00:00.000Z",finishedAt:"2026-12-06T15:01:00.000Z",outcome:"partial",coverage:{expected:30,verified:0,failed:0,pending:30,verifiedIds:[],failedIds:[],pendingIds:roster},records:{added:null,archiveTotal:null,persisted:null},repository:{head:null,writeCommit:null,archiveBlob:null},deployment:{commit:null,state:"unknown",id:null},checks:[],issues:[{code:"fixture-only",scope:"transport",explanation:"Synthetic QA report; never an operational result"}],aliasDiagnostic:{status:"not-run",proposed:null,approved:null,applied:null,conflicts:null},source:"scheduled"};
}
function selfTest(){
 const f=fixture(),p=pack(f),m={...ROUTE,commit:"a".repeat(40),...p};
 assert.deepEqual(pack(f),p);
 assert.deepEqual(unpack(m).result,JSON.parse(encode(f)));
 assert.equal(unpack(m).operational,false);
 assert.equal(unpack(m).producerAuthenticated,false);
 assert.throws(()=>pack({...f,runId:"real-run"}),/QA fixture only/);
 assert.throws(()=>pack({...f,source:"manual"}),/terminal scheduled/);
 assert.throws(()=>unpack({...m,repository:"raysanchezcanto-max/Diamante-mx"}),/wrong mailbox/);
 assert.throws(()=>unpack({...m,branch:"main"}),/wrong mailbox/);
 assert.throws(()=>unpack({...m,commit:"main"}),/pinned commit/);
 assert.throws(()=>unpack({...m,bytes:m.bytes+" "}),/Git blob/);
 assert.throws(()=>unpack({...m,path:"../main.json"}),/envelope\/path/);
 const modified=JSON.parse(m.bytes);modified.result.issues[0].explanation="Altered";
 const b=encode(modified);assert.throws(()=>unpack({...m,bytes:b,blob:blob(b)}),/envelope\/path/);
 assert.notEqual(pack({...f,runId:"fixture-other"}).path,p.path);
 console.log("Diamante mailbox QA: private route, deterministic identity, Git blob, content integrity and live gate OK");
 console.log(JSON.stringify({fixturePath:p.path,fixtureBlob:p.blob}));
}
module.exports={ROUTE,pack,unpack,fixture};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("QA only");process.exitCode=1;}}
