"use strict";
// QA evidence replay only. No daily reservation, capture, or notification.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite"),{execFileSync}=require("node:child_process"),{createHash}=require("node:crypto");
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const BASE=path.join(os.homedir(),"servidor/diamante-mx");
function privateDir(dir){
  assert.equal(fs.realpathSync(dir),dir);
  const s=fs.statSync(dir);assert.ok(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0);
}
function read(dir,name,max){
  const fd=fs.openSync(path.join(dir,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max);const b=fs.readFileSync(fd);assert.ok(b.length<=max);return b;}finally{fs.closeSync(fd);}
}
function snapshot(run){
  return Object.fromEntries([["checkpoint.json",4194304],["report.json",131072],["status.json",131072],["SHA256SUMS",1024]].map(([n,max])=>[n,hash(read(run,n,max))]));
}
function open(file){
  const db=new DatabaseSync(file);
  db.exec("PRAGMA synchronous=FULL; PRAGMA journal_mode=DELETE; CREATE TABLE IF NOT EXISTS evidence(run TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, observation_day TEXT NOT NULL, body TEXT NOT NULL)");
  return db;
}
function main(){
  process.umask(0o077);assert.equal(process.argv.length,3);
  const qa=process.argv[2];assert.equal(path.dirname(qa),BASE);assert.match(path.basename(qa),/^evidence-link-qa-[A-Za-z0-9]+$/);privateDir(qa);
  const run=path.join(BASE,"runs/diamante-lmp-shadow-HjSI3z"),reader=path.join(BASE,"bin/lenovo-lmp-status-consumer-qa.cjs");
  privateDir(run);assert.equal(blob(read(path.dirname(reader),path.basename(reader),131072)),"8e94b983955d0903c012acefc610cb9738986921");
  const before=snapshot(run);
  const v=JSON.parse(execFileSync(process.execPath,[reader,"--inspect",run],{encoding:"utf8",timeout:15000,maxBuffer:131072}));
  assert.deepEqual(snapshot(run),before);
  assert.ok(v.status==="capture-verified-qa"&&v.freshCapture===true&&v.integrity==="verified-local"&&v.coverage===10&&v.total===10&&v.received===500&&v.decision==="no-change");
  assert.ok(v.operational===false&&v.publicationAllowed===false&&v.archiveWritten===false&&v.dailyCaptureConfirmed===false&&v.telegramSent===false);
  assert.equal(v.observedAt,"2026-12-08T02:17:40.690Z");
  const report=JSON.parse(read(run,"report.json",131072));
  assert.equal(report.planDigest,"1d2f371deafe37791c7576a28725b63d65a2eea76ed55a9a5f72df968b82086b");
  assert.deepEqual(snapshot(run),before);
  const dateParts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(v.observedAt)).map(x=>[x.type,x.value]));
  const day=[dateParts.year,dateParts.month,dateParts.day].join("-");assert.equal(day,"2026-12-07");
  const body=JSON.stringify({mode:"existing-evidence-replay-qa",run:path.basename(run),observationDay:day,observedAt:v.observedAt,planDigest:report.planDigest,coverage:v.coverage,total:v.total,received:v.received,files:before,replayed:true,operational:false,publicationAllowed:false,dailyCaptureConfirmed:false,telegramSent:false});
  const digest=hash(body),file=path.join(qa,"evidence.sqlite");
  assert.ok(!fs.existsSync(file),"use a new isolated QA directory");
  let db=open(file);
  try{
    const insert=()=>db.prepare("INSERT INTO evidence VALUES(?,?,?,?) ON CONFLICT(run) DO NOTHING").run(path.basename(run),digest,day,body).changes;
    assert.equal(insert(),1);
    db.close();db=null;db=open(file);
    assert.equal(insert(),0);
    const row=db.prepare("SELECT * FROM evidence").get();assert.equal(hash(row.body),digest);assert.equal(row.digest,digest);assert.equal(row.observation_day,day);
    assert.equal(db.prepare("SELECT count(*) n FROM evidence").get().n,1);
    assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name='runs'").get().n,0);
    assert.deepEqual(snapshot(run),before);
    console.log(JSON.stringify({mode:"existing-evidence-replay-qa",run:path.basename(run),observationDay:day,coverage:"10/10",received:500,evidenceRows:1,duplicateReplayBlocked:true,sourceFilesUnchanged:true,dailyReservations:0,dailyCaptureConfirmed:false,operational:false,publicationAllowed:false,telegramSent:false,networkQueries:0,evidenceDigest:digest},null,2));
  }finally{if(db)db.close();}
}
try{main();}catch(e){console.error("EVIDENCE LINK QA BLOCKED: "+e.message);process.exitCode=1;}
