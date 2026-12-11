"use strict";
// Local, read-only Control Center adapter QA. No network or alert delivery.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const IDS=["aguilas","naranjeros","yaquis","caneros","tomateros","venados","jaguares","charros","mayos","algodoneros"];
const valid40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const fail=(x,m)=>{if(!x)throw Error(m)};
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
function validate(s,r,c,now,HEAD,BLOB){
 fail(valid40(HEAD)&&valid40(BLOB),"explicit baseline required");
 fail(s.schema===1&&s.mode==="shadow-qa"&&typeof s.freshCapture==="boolean"&&s.operational===false&&s.publicationAllowed===false&&s.archiveWritten===false,"status safety");
 fail(r.mode==="shadow-only"&&r.fixture===false&&r.replayOnly===false&&r.operational===false&&r.publicationAllowed===false&&r.archiveWritten===false&&r.networkQueries===0,"report safety");
 fail(c.version===1&&c.mode==="shadow-portable-qa"&&c.operational===false&&c.publicationAllowed===false&&c.identity?.mode==="shadow-only"&&c.identity.fixture===false&&c.identity.head===HEAD&&c.identity.blob===BLOB&&!c.identity.replayOnly,"checkpoint identity");
 for(const k of ["head","blob","coverage","total","received","decision","planDigest","attempts"])fail(JSON.stringify(s[k])===JSON.stringify(r[k]),"status/report mismatch "+k);
 fail(s.head===HEAD&&s.blob===BLOB&&s.total===10&&Number.isInteger(s.coverage)&&s.coverage>=0&&s.coverage<=10&&Array.isArray(s.attempts)&&s.attempts.length===10,"status identity");
 fail(c.clubs&&Object.keys(c.clubs).length===10,"checkpoint catalog");
 let received=0,verified=0;
 for(let i=0;i<IDS.length;i++){
  const id=IDS[i],a=s.attempts[i],x=c.clubs[id];
  fail(Array.isArray(a)&&a.length===3&&a[0]===id&&x?.id===id&&x.state===a[1]&&x.attempts===a[2]&&Number.isInteger(a[2])&&a[2]>=0&&a[2]<=3,"club evidence");
  if(x.state==="verified"){
   fail(a[2]>0&&x.token===null&&x.reason===null&&typeof x.evidence==="string"&&hash(x.evidence)===x.digest,"evidence hash");
   const e=JSON.parse(x.evidence);fail(e.club===id&&e.http===200&&e.upstream===200&&Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=50&&e.rows.every(y=>typeof y.date==="string"&&typeof y.description==="string"&&y.description.trim()),"evidence shape");received+=e.rows.length;verified++;
  }else fail(["pending","reserved","failed"].includes(x.state)&&x.evidence===null&&x.digest===null,"unverified club");
 }
 fail(verified===s.coverage&&received===s.received,"coverage accounting");
 fail(["exact","localized","duplicateSource","ambiguous","candidates"].every(k=>Number.isInteger(r[k])&&r[k]>=0)&&r.exact+r.localized+r.duplicateSource+r.ambiguous+r.candidates===received,"reconciliation accounting");
 const decision=verified!==10?"blocked-incomplete":r.ambiguous?"blocked-ambiguity":r.candidates?"review-required":"no-change";
 fail(s.decision===decision&&s.status===(decision==="no-change"?"verified-no-change":"review-required"),"decision mismatch");
 if(verified===10){
  fail(hex(s.planDigest)&&c.plan?.id===1&&c.plan.digest===s.planDigest&&typeof c.plan.body==="string"&&hash(c.plan.body)===s.planDigest,"plan integrity");
  const p=JSON.parse(c.plan.body);
  fail(p.operational===false&&p.publicationAllowed===false&&p.archiveWritten===false&&JSON.stringify(p.identity)===JSON.stringify(c.identity)&&p.coverage===verified&&p.received===received&&p.decision===decision,"plan mismatch");
  for(const k of ["exact","localized","duplicateSource","ambiguous","candidates"])fail(p[k]===r[k],"plan totals");
 }else fail(c.plan===null&&s.planDigest===null,"incomplete plan");
 const at=Date.parse(s.observedAt);fail(Number.isFinite(at)&&new Date(at).toISOString()===s.observedAt&&at<=now+60000,"observation time");
 fail(Number.isInteger(s.supervisedAttempts)&&s.supervisedAttempts>=0&&s.supervisedAttempts<=30&&(!s.freshCapture?s.supervisedAttempts===0:s.supervisedAttempts===s.attempts.reduce((n,a)=>n+a[2],0)),"attempt accounting");
 return {schema:1,project:"diamante-mx",league:"LMP",mode:"shadow-qa",status:s.freshCapture?(decision==="no-change"?"capture-verified-qa":"review-required"):(decision==="no-change"?"recovery-verified":"review-required"),freshCapture:s.freshCapture,observedAt:s.observedAt,coverage:verified,total:10,received,decision,operational:false,publicationAllowed:false,archiveWritten:false,dailyCaptureConfirmed:false,telegramSent:false,integrity:"verified-local",ageSeconds:Math.max(0,Math.floor((now-at)/1000))};
}
function readPrivate(dir,name,max){
 const fd=fs.openSync(path.join(dir,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);fail(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,"unsafe file "+name);const b=fs.readFileSync(fd);fail(b.length<=max,"size "+name);return b;}finally{fs.closeSync(fd);}
}
function inspect(dir,head,blob){
 const root=path.join(os.homedir(),"servidor/diamante-mx/runs");
 fail(path.isAbsolute(dir)&&path.dirname(dir)===root&&/^diamante-lmp-shadow-[A-Za-z0-9]+$/.test(path.basename(dir))&&fs.realpathSync(dir)===dir,"run path");
 const d=fs.statSync(dir);fail(d.isDirectory()&&d.uid===process.getuid()&&(d.mode&0o077)===0,"private directory");
 const manifest=readPrivate(dir,"SHA256SUMS",1024).toString().trim().split("\n"),checkpoint=readPrivate(dir,"checkpoint.json",4*1024*1024),report=readPrivate(dir,"report.json",128*1024);
 fail(manifest.length===2&&manifest.includes(hash(checkpoint)+"  checkpoint.json")&&manifest.includes(hash(report)+"  report.json"),"manifest mismatch");
 return validate(JSON.parse(readPrivate(dir,"status.json",128*1024)),JSON.parse(report),JSON.parse(checkpoint),Date.now(),head,blob);
}
function selfTest(){
 const HEAD="a".repeat(40),BLOB="b".repeat(40);
 const identity={mode:"shadow-only",fixture:false,head:HEAD,blob:BLOB},clubs={},attempts=IDS.map(id=>[id,"verified",1]);
 for(const id of IDS){const e=JSON.stringify({club:id,http:200,upstream:200,rows:[{date:"2099-01-01",description:"QA fixture"}]});clubs[id]={id,state:"verified",attempts:1,token:null,reason:null,evidence:e,digest:hash(e)};}
 const common={operational:false,publicationAllowed:false,archiveWritten:false,coverage:10,received:10,decision:"no-change"},p={...common,identity,exact:10,localized:0,duplicateSource:0,ambiguous:0,candidates:0},body=JSON.stringify(p),planDigest=hash(body);
 const r={...common,mode:"shadow-only",fixture:false,replayOnly:false,networkQueries:0,head:HEAD,blob:BLOB,total:10,attempts,planDigest,exact:10,localized:0,duplicateSource:0,ambiguous:0,candidates:0},s={...common,schema:1,mode:"shadow-qa",freshCapture:false,observedAt:"2026-12-07T23:54:07.369Z",status:"verified-no-change",total:10,head:HEAD,blob:BLOB,attempts,planDigest,supervisedAttempts:0},c={version:1,mode:"shadow-portable-qa",operational:false,publicationAllowed:false,identity,clubs,plan:{id:1,body,digest:planDigest}},now=Date.parse(s.observedAt);
 const q=validate(s,r,c,now,HEAD,BLOB);assert.equal(q.status,"recovery-verified");assert.equal(q.dailyCaptureConfirmed,false);assert.equal(q.telegramSent,false);
 assert.equal(validate({...s,freshCapture:true,supervisedAttempts:10},r,c,now,HEAD,BLOB).status,"capture-verified-qa");
 assert.throws(()=>validate({...s,coverage:9},r,c,now,HEAD,BLOB),/mismatch/);
 assert.throws(()=>validate({...s,publicationAllowed:true},r,c,now,HEAD,BLOB),/safety/);
 assert.throws(()=>validate(s,r,{...c,plan:{...c.plan,body:body+" "}},now,HEAD,BLOB),/integrity/);
 assert.throws(()=>validate({...s,freshCapture:true},r,c,now,HEAD,BLOB),/attempt accounting/);
 assert.throws(()=>validate(s,r,c,now,"c".repeat(40),BLOB),/checkpoint identity/);
 assert.throws(()=>validate(s,r,c,now,HEAD,"d".repeat(40)),/checkpoint identity/);
 console.log("DYNAMIC READER: explicit baseline accepted; mismatched head/blob blocked");
 console.log("Lenovo status consumer QA: recovery vs fresh QA, fail-closed safety, coverage, plan and attempts OK");
}
if(require.main===module){try{const [mode,dir,head,blob]=process.argv.slice(2);if(mode==="--self-test"&&process.argv.length===3)selfTest();else if(mode==="--inspect"&&process.argv.length===6)console.log(JSON.stringify(inspect(dir,head,blob),null,2));else throw Error("QA only: --self-test or --inspect RUN_DIRECTORY HEAD BLOB");}catch(e){console.error("STATUS BLOCKED: "+e.message);process.exitCode=1;}}
