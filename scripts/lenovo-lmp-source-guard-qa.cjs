"use strict";
// Fail closed on deployment identity drift. Local QA, no publication transport.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const BASE="https://diamante-mx.vercel.app/api/history/lmp/";
const IDS=["aguilas","naranjeros","yaquis","caneros","tomateros","venados","jaguares","charros","mayos","algodoneros"];
const sha=b=>createHash("sha256").update(b).digest("hex");
function identity(head,host){
 assert.match(head,/^[a-f0-9]{40}$/);assert.match(host,/^[a-z0-9-]+\.vercel\.app$/);
 return {head,host};
}
function guard(fetcher,expected,audit,blocked){
 return async function(url,options){
  assert.ok(typeof url==="string"&&url.startsWith(BASE)&&IDS.includes(url.slice(BASE.length)),"unexpected capture URL");
  assert.ok(!options?.method||options.method==="GET","unexpected capture method");
  assert.ok(!blocked(),"previous source drift");
  const club=url.slice(BASE.length);
  let r;
  try{r=await fetcher(url,{...options,redirect:"error"});}catch(e){audit({club,kind:"network"});throw e;}
  const head=r.headers.get("x-diamante-commit"),host=r.headers.get("x-diamante-deployment");
  if(head!==expected.head||host!==expected.host){
   audit({club,kind:"identity-rejected",head,host});throw Error("source deployment drift");
  }
  let rowsDigest=null;
  if(r.status===200){
   try{const data=await r.clone().json();if(Array.isArray(data.records))rowsDigest=sha(JSON.stringify(data.records));}catch{}
  }
  audit({club,kind:"response",head,host,status:r.status,rowsDigest});
  return r;
 };
}
function privateFile(file,max=262144){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max);return fs.readFileSync(fd);}finally{fs.closeSync(fd);}
}
function events(file){return privateFile(file).toString("utf8").split("\n").filter(Boolean).map(s=>JSON.parse(s));}
function append(file,event){
 const fd=fs.openSync(file,fs.constants.O_WRONLY|fs.constants.O_APPEND|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=262144);fs.writeFileSync(fd,JSON.stringify(event)+"\n");fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function verify(log,checkpoint,head,host){
 const expected=identity(head,host),ev=events(log);
 assert.ok(ev.length>0&&ev.length<=30,"source attempt count");
 assert.ok(ev.every(e=>IDS.includes(e.club)&&["network","response"].includes(e.kind)),"source identity rejected");
 assert.ok(ev.filter(e=>e.kind==="response").every(e=>e.head===expected.head&&e.host===expected.host),"source mismatch");
 assert.deepEqual(Object.keys(checkpoint.clubs).sort(),[...IDS].sort());
 for(const id of IDS){
  const c=checkpoint.clubs[id],rows=ev.filter(e=>e.club===id);
  // Missing events may be a killed worker; never certify the missing attempt.
  assert.equal(rows.length,c.attempts,"source attempt evidence missing: "+id);
  if(c.state==="verified"){
   assert.equal(sha(c.evidence),c.digest);
   const digest=sha(JSON.stringify(JSON.parse(c.evidence).rows));
   const last=rows.at(-1);
   assert.ok(last?.kind==="response"&&last.status===200&&last.rowsDigest===digest,"source rows not linked: "+id);
  }
 }
 return {mode:"source-identity-qa",head,host,alias:BASE,attempts:ev.length,verifiedClubs:IDS.filter(id=>checkpoint.clubs[id].state==="verified").length,logDigest:sha(privateFile(log)),sourceDeploymentPinned:false,identityCheckedPerResponse:true,operational:false,publicationAllowed:false};
}
function preload(){
 const expected=identity(process.env.DIAMANTE_EXPECTED_HEAD,process.env.DIAMANTE_EXPECTED_HOST);
 const file=process.env.DIAMANTE_SOURCE_LOG;
 assert.ok(path.isAbsolute(file)&&path.basename(file)==="source-identity.jsonl");
 assert.equal(fs.realpathSync(file),file);
 const read=()=>events(file);
 globalThis.fetch=guard(globalThis.fetch.bind(globalThis),expected,e=>append(file,e),()=>read().some(e=>e.kind==="identity-rejected"));
}
async function selfTest(){
 process.umask(0o077);
 const head="a".repeat(40),host="fixture.vercel.app",expected=identity(head,host),dir=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-source-guard-qa-")),log=path.join(dir,"source-identity.jsonl");
 const rows=[{date:"2099-01-01",description:"fixture"}];
 const response=(h=head,d=host)=>new Response(JSON.stringify({records:rows}),{headers:{"x-diamante-commit":h,"x-diamante-deployment":d}});
 const audit=e=>append(log,e),blocked=()=>events(log).some(e=>e.kind==="identity-rejected");
 let calls=0;
 try{
  fs.writeFileSync(log,"",{mode:0o600,flag:"wx"});
  const good=guard(async()=>{calls++;return response();},expected,audit,blocked);
  const checkpoint={clubs:{}};
  for(const club of IDS){
   await good(BASE+club,{});
   const evidence=JSON.stringify({rows});
   checkpoint.clubs[club]={state:"verified",attempts:1,evidence,digest:sha(evidence)};
  }
  assert.equal(verify(log,checkpoint,head,host).verifiedClubs,10);
  const wrong=guard(async()=>{calls++;return response("b".repeat(40));},expected,audit,blocked);
  await assert.rejects(()=>wrong(BASE+"aguilas",{}),/drift/);
  await assert.rejects(()=>good(BASE+"mayos",{}),/previous/);
  assert.equal(calls,11);
  assert.throws(()=>verify(log,checkpoint,head,host),/identity rejected/);
  for(const [h,d] of [[head,"other.vercel.app"],["",host]]){
   const rejected=[];
   const g=guard(async()=>response(h,d),expected,e=>rejected.push(e),()=>false);
   await assert.rejects(()=>g(BASE+"aguilas",{}),/drift/);
   assert.equal(rejected[0].kind,"identity-rejected");
  }
  assert.throws(()=>verify(log,checkpoint,"b".repeat(40),host));
  console.log(JSON.stringify({mode:"source-guard-fixture-qa",verifiedClubs:10,commitDriftBlocked:true,hostDriftBlocked:true,missingIdentityBlocked:true,subsequentQueryBlocked:true,mixedEvidenceRejected:true,operational:false,publicationAllowed:false,networkQueries:0},null,2));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={verify,guard};
if(require.main===module){assert.deepEqual(process.argv.slice(2),["--self-test"]);selfTest().catch(e=>{console.error(e.message);process.exitCode=1;});}
else if(process.env.DIAMANTE_SOURCE_GUARD==="1")preload();
