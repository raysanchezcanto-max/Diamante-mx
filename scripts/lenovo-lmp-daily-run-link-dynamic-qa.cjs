"use strict";
// Local shadow QA only. Never publishes or sends notifications.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {randomUUID,createHash}=require("node:crypto"),{execFileSync}=require("node:child_process");
const BASE=path.join(os.homedir(),"servidor/diamante-mx"),ROOT=path.join(BASE,"daily-qa"),RUNS=path.join(BASE,"runs");
const SOURCE="https://diamante-mx.vercel.app/api/history/lmp/";
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
function privateDir(d){assert.equal(fs.realpathSync(d),d);const s=fs.statSync(d);assert.ok(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0,"unsafe directory");}
function read(d,n,max){const fd=fs.openSync(path.join(d,n),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max);const b=fs.readFileSync(fd);assert.ok(b.length<=max);return b;}finally{fs.closeSync(fd);}}
function main(){
 process.umask(0o077);
 const [mode,...args]=process.argv.slice(2),bin=path.join(BASE,"bin");
 const ledger=path.join(bin,"lenovo-lmp-daily-ledger-qa.cjs"),reader=path.join(bin,"lenovo-lmp-status-consumer-dynamic-qa.cjs");
 assert.equal(blob(read(bin,path.basename(ledger),65536)),"4f73a715187ef67707fd97d7d3381e11ae5d021b");
 assert.equal(blob(read(bin,path.basename(reader),131072)),"9e4932daa1ccca9ff6e9790fd0d31f17853aa859");
 const guardFile=path.join(bin,"lenovo-lmp-source-guard-qa.cjs");
 assert.equal(blob(read(bin,path.basename(guardFile),131072)),"0fe3332853f53f02f7f5516efc435a5d2ca87fd9");
 const guard=require(guardFile);
 const q=require(ledger);
 if(mode==="--preflight"){assert.equal(args.length,0);console.log("DAILY LINK PREFLIGHT OK; no reservation");return;}
 assert.ok(mode==="--reserve"||mode==="--finish");
 fs.mkdirSync(ROOT,{mode:0o700,recursive:true});privateDir(ROOT);privateDir(RUNS);
 const file=path.join(ROOT,"daily.sqlite");
 if(fs.existsSync(file)){const st=fs.lstatSync(file);assert.ok(st.isFile()&&st.uid===process.getuid()&&(st.mode&0o077)===0);}
 const db=q.open(file);
 try{
  db.exec("CREATE TABLE IF NOT EXISTS links(day TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, run TEXT NOT NULL UNIQUE, approved_head TEXT NOT NULL, source TEXT NOT NULL, evidence TEXT, digest TEXT)");
  db.exec("CREATE TABLE IF NOT EXISTS source_policy(day TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, host TEXT NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS baseline_policy(day TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, head TEXT NOT NULL, blob TEXT NOT NULL)");
  if(mode==="--reserve"){
   assert.equal(args.length,3);const [head,host,archiveBlob]=args;assert.match(archiveBlob,/^[a-f0-9]{40}$/);assert.match(head,/^[a-f0-9]{40}$/);assert.match(host,/^[a-z0-9-]+\.vercel\.app$/);
   const at=new Date().toISOString(),day=q.dayAt(new Date(at)),run="diamante-lmp-shadow-"+randomUUID().replace(/-/g,"");
   db.exec("BEGIN IMMEDIATE");
   const token=q.reserve(db,day,at);
   if(!token){db.exec("ROLLBACK");console.error("DAILY DUPLICATE BLOCKED: "+day);process.exitCode=76;return;}
   db.prepare("INSERT INTO links(day,token,run,approved_head,source) VALUES(?,?,?,?,?)").run(day,token,run,head,SOURCE);
   db.prepare("INSERT INTO source_policy VALUES(?,?,?)").run(day,token,host);
   db.prepare("INSERT INTO baseline_policy VALUES(?,?,?,?)").run(day,token,head,archiveBlob);
   db.exec("COMMIT");
   console.log(day+" "+token+" "+run);
  }else{
   assert.equal(args.length,3);const [day,token,run]=args;
   assert.match(run,/^diamante-lmp-shadow-[a-f0-9]{32}$/);
   const row=q.get(db,day),link=db.prepare("SELECT * FROM links WHERE day=?").get(day);
   assert.ok(row&&link&&row.state==="reserved"&&row.token===token&&link.token===token&&link.run===run&&link.evidence===null);
   const policy=db.prepare("SELECT * FROM source_policy WHERE day=? AND token=?").get(day,token);assert.ok(policy,"source policy missing");
   const baseline=db.prepare("SELECT * FROM baseline_policy WHERE day=? AND token=?").get(day,token);assert.ok(baseline&&baseline.head===link.approved_head,"baseline policy missing");
   const dir=path.join(RUNS,run);privateDir(dir);
   const names=[["checkpoint.json",4194304],["report.json",131072],["status.json",131072],["SHA256SUMS",1024],["source-identity.jsonl",262144]];
   const snapshot=()=>Object.fromEntries(names.map(([n,m])=>[n,hash(read(dir,n,m))]));
   const files=snapshot();
   const result=JSON.parse(execFileSync(process.execPath,[reader,"--inspect",dir,baseline.head,baseline.blob],{encoding:"utf8",timeout:15000,maxBuffer:131072}));
   const checkpoint=JSON.parse(read(dir,"checkpoint.json",4194304));
   const report=JSON.parse(read(dir,"report.json",131072));
   const sourceIdentity=guard.verify(path.join(dir,"source-identity.jsonl"),checkpoint,link.approved_head,policy.host);
   assert.equal(sourceIdentity.verifiedClubs,result.coverage);
   assert.equal(sourceIdentity.logDigest,files["source-identity.jsonl"]);
   assert.deepEqual(snapshot(),files);
   assert.equal(checkpoint.identity.source,link.source);
   assert.ok(result.freshCapture===true&&result.operational===false&&result.publicationAllowed===false&&result.archiveWritten===false&&result.dailyCaptureConfirmed===false&&result.telegramSent===false);
   assert.ok(result.observedAt>=row.started);
   const state=result.status==="capture-verified-qa"&&result.coverage===10&&result.decision==="no-change"?"verified-qa":"review-required";
   const body=JSON.stringify({mode:"daily-shadow-qa",day,token,run,started:row.started,approvedHead:link.approved_head,source:link.source,sourceDeploymentPinned:false,baseline:{head:baseline.head,blob:baseline.blob},sourceIdentity,result,planDigest:report.planDigest,files,operational:false,publicationAllowed:false,dailyCaptureConfirmed:false});
   db.exec("BEGIN IMMEDIATE");
   assert.equal(q.settle(db,day,token,state,new Date().toISOString()),true);
   assert.equal(db.prepare("UPDATE links SET evidence=?,digest=? WHERE day=? AND token=? AND evidence IS NULL").run(body,hash(body),day,token).changes,1);
   db.exec("COMMIT");
   console.log(JSON.stringify({day,run,state,coverage:result.coverage,received:result.received,evidenceDigest:hash(body),operational:false,publicationAllowed:false,dailyCaptureConfirmed:false}));
   if(state!=="verified-qa")process.exitCode=2;
  }
 }finally{if(db.isTransaction)db.exec("ROLLBACK");db.close();}
}
try{main();}catch(e){console.error("DAILY LINK BLOCKED: "+e.message);process.exitCode=1;}
