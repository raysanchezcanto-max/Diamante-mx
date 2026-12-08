"use strict";
// Offline QA only: no capture, scheduler, publication, or notification.
const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {randomUUID}=require("node:crypto"),{spawnSync}=require("node:child_process"),assert=require("node:assert/strict");
const TZ="America/Mexico_City";
function dayAt(at){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(at).map(x=>[x.type,x.value]));
  return [p.year,p.month,p.day].join("-");
}
function open(file){
  const db=new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS runs(day TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('reserved','verified-qa','review-required')), started TEXT NOT NULL, finished TEXT)");
  return db;
}
function reserve(db,day,at){
  assert.equal(day,dayAt(new Date(at)));
  const token=randomUUID();
  const r=db.prepare("INSERT INTO runs(day,token,state,started) VALUES(?,?,'reserved',?) ON CONFLICT(day) DO NOTHING").run(day,token,at);
  return r.changes===1?token:null;
}
function settle(db,day,token,state,at){
  assert.ok(["verified-qa","review-required"].includes(state));
  return db.prepare("UPDATE runs SET state=?, finished=? WHERE day=? AND token=? AND state='reserved' AND started<=?").run(state,at,day,token,at).changes===1;
}
function get(db,day){return db.prepare("SELECT * FROM runs WHERE day=?").get(day);}
function selfTest(){
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-daily-ledger-qa-"));
  const file=path.join(root,"ledger.sqlite"),a="2099-01-02T05:59:59.000Z",b="2099-01-02T06:00:00.000Z",d1=dayAt(new Date(a)),d2=dayAt(new Date(b));
  let db;
  try{
    assert.equal(d1,"2099-01-01");assert.equal(d2,"2099-01-02");
    db=open(file);const token=reserve(db,d1,a);assert.ok(token);db.close();db=null;
    // Independent process tries the same day and reserves another day before abrupt exit.
    const child=spawnSync(process.execPath,["-e",'const q=require(process.argv[1]),db=q.open(process.argv[2]);if(q.reserve(db,process.argv[3],process.argv[4])!==null)process.exit(71);if(!q.reserve(db,process.argv[5],process.argv[6]))process.exit(72);process.kill(process.pid,"SIGKILL");',__filename,file,d1,a,d2,b],{encoding:"utf8",timeout:10000});
    assert.equal(child.signal,"SIGKILL");
    db=open(file);
    assert.equal(reserve(db,d1,a),null);assert.equal(reserve(db,d2,b),null);
    assert.equal(get(db,d2).state,"reserved");
    assert.equal(settle(db,d1,"wrong-token","verified-qa",b),false);
    assert.equal(settle(db,d1,token,"verified-qa",b),true);
    assert.equal(settle(db,d1,token,"review-required",b),false);
    db.close();db=null;db=open(file);
    assert.equal(get(db,d1).state,"verified-qa");assert.equal(get(db,d2).state,"reserved");
    assert.equal(reserve(db,d1,a),null);assert.equal(reserve(db,d2,b),null);
    console.log(JSON.stringify({mode:"daily-ledger-fixture-qa",timezone:TZ,dateBoundary:true,duplicateBlocked:true,processDeathQuarantined:true,wrongTokenBlocked:true,terminalStateImmutable:true,persistedAfterReopen:true,operational:false,publicationAllowed:false,dailyCaptureConfirmed:false,networkQueries:0},null,2));
  }finally{if(db)db.close();fs.rmSync(root,{recursive:true,force:true});}
}
module.exports={dayAt,open,reserve,settle,get};
if(require.main===module){try{assert.deepEqual(process.argv.slice(2),["--self-test"]);selfTest();}catch(e){console.error("LEDGER QA BLOCKED: "+e.message);process.exitCode=1;}}
