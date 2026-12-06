"use strict";
// Read-only pinned fixture consumer. No Git fetch, credentials, database, timer or Telegram.
// Never copy this simulated journal to an operational location.
const fs=require("node:fs"),assert=require("node:assert/strict");
const {ROUTE,pack,unpack,fixture}=require("./diamante-alert-mailbox-qa.cjs");
const {empty,recordResult,view}=require("./diamante-incident-journal.cjs");
const PIN=Object.freeze({
 commit:"9ee58951257d49479d707b6ccd5a223bdbc6804b",
 path:ROUTE.prefix+"mlb-capture/26079dd8b158bd327cf2fd830485c08508b5a7f5f05d677aa37d719048885c8d.json",
 blob:"dcf2a8d7fa77d0cbf4cdf1bd4f7f8515896ba101"
});
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
function consume(bytes,journal=empty()){
 check(typeof bytes==="string"&&Buffer.byteLength(bytes)<=65536,"fixture byte limit");
 const received=unpack({...ROUTE,...PIN,bytes});
 check(received.mode==="qa-only"&&received.operational===false&&received.producerAuthenticated===false,"live gate closed");
 const result=received.result;
 // Use the fixture's own time only, never claim a real observation at this time.
 const at=new Date(result.finishedAt).toISOString();
 const next=recordResult(journal,result,at),snapshot=view(next);
 check(snapshot.outbox.every(n=>n.status==="pending"&&n.attempts===0),"unexpected delivery state");
 return {journal:next,report:{mode:"qa-only",project:"diamante-mx",task:result.task,runId:result.runId,synthetic:true,transportIntegrity:true,producerAuthenticated:false,operational:false,deliveryEnabled:false,coverage:{verified:result.coverage.verified,expected:result.coverage.expected},outcome:result.outcome,incidentCount:snapshot.incidents.length,previewNotifications:snapshot.outbox.map(n=>({type:n.type,kind:n.kind,status:n.status})),sent:0}};
}
function readFixture(file){
 // Non-symlink regular file, read at most 64 KiB; no write or network access.
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const stat=fs.fstatSync(fd);
  check(stat.isFile()&&stat.size>0&&stat.size<=65536,"invalid fixture file");
  const b=Buffer.alloc(65537);let total=0;
  while(total<b.length){const n=fs.readSync(fd,b,total,b.length-total,null);if(n===0)break;total+=n;}
  check(total<=65536&&total===stat.size,"fixture size changed");
  const bytes=b.subarray(0,total).toString("utf8");
  check(Buffer.from(bytes).equals(b.subarray(0,total)),"invalid UTF-8");
  return bytes;
 }finally{fs.closeSync(fd);}
}
function selfTest(){
 const f=pack(fixture());assert.equal(f.path,PIN.path);assert.equal(f.blob,PIN.blob);
 const first=consume(f.bytes);assert.equal(first.report.incidentCount,2);
 assert.deepEqual(first.report.previewNotifications.map(n=>n.kind).sort(),["alias-unverified","execution-partial"]);
 assert.equal(first.report.sent,0);assert.equal(first.report.operational,false);
 const duplicate=consume(f.bytes,JSON.parse(JSON.stringify(first.journal)));
 assert.deepEqual(duplicate.journal,first.journal);assert.deepEqual(duplicate.report,first.report);
 assert.throws(()=>consume(f.bytes+" "),/Git blob mismatch/);
 assert.throws(()=>consume(pack({...fixture(),runId:"fixture-other"}).bytes),/Git blob mismatch/);
 assert.throws(()=>consume("x".repeat(65537)),/byte limit/);
 console.log("Diamante pinned consumer QA: integrity, preview, duplicate replay, live gate and zero sends OK");
}
if(require.main===module){
 try{
  if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();
  else if(process.argv.length===4&&process.argv[2]==="--fixture-file"){
   const bytes=readFixture(process.argv[3]),first=consume(bytes),second=consume(bytes,first.journal);
   assert.deepEqual(second,first);
   console.log(JSON.stringify({...first.report,duplicateReplayIdentical:true},null,2));
  }else throw Error("Use --self-test or --fixture-file <pinned fixture>");
 }catch(e){console.error("Consumer QA rejected:",e.message);process.exitCode=2;}
}
module.exports={PIN,consume,readFixture};
