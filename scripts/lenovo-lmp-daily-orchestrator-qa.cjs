"use strict";
// Offline integration fixture only. Never launches the real capture executor.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const sha=b=>createHash("sha256").update(b).digest("hex");
function gitBlob(b){return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");}
function durableWrite(dir,name,body){
  const fd=fs.openSync(path.join(dir,name),"wx",0o600);
  try{fs.writeFileSync(fd,body);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const d=fs.openSync(dir,"r");try{fs.fsyncSync(d);}finally{fs.closeSync(d);}
}
function runFixture(q,root,at,fixture){
  const day=q.dayAt(new Date(at)),db=q.open(path.join(root,"ledger.sqlite"));
  try{
    const token=q.reserve(db,day,at);
    if(!token)return {day,state:"duplicate-blocked",started:false};
    const before=q.get(db,day);
    assert.equal(before.state,"reserved");assert.equal(before.token,token);
    let result,decision;
    try{
      result=fixture({day,token});
      assert.ok(result&&result.day===day&&result.token===token&&result.operational===false&&result.publicationAllowed===false&&result.archiveWritten===false&&result.networkQueries===0);
      assert.equal(result.total,10);
      assert.ok(Number.isInteger(result.coverage)&&result.coverage>=0&&result.coverage<=10);
      assert.ok(["no-change","review-required"].includes(result.decision));
      decision=result.coverage===10&&result.decision==="no-change"?"verified-qa":"review-required";
    }catch{
      result={day,token,decision:"fixture-invalid",operational:false,publicationAllowed:false,archiveWritten:false,networkQueries:0};
      decision="review-required";
    }
    const body=JSON.stringify({mode:"orchestrator-fixture-qa",day,token,decision,result},null,2)+"\n";
    const name=day+"-"+token+".json";
    durableWrite(root,name,body);
    assert.equal(sha(fs.readFileSync(path.join(root,name))),sha(body));
    assert.equal(q.settle(db,day,token,decision,at),true);
    return {day,state:decision,started:true,evidence:name,digest:sha(body)};
  }finally{db.close();}
}
function main(){
  assert.equal(process.argv.length,3);
  const ledger=path.resolve(process.argv[2]);
  assert.equal(gitBlob(fs.readFileSync(ledger)),"4f73a715187ef67707fd97d7d3381e11ae5d021b");
  const q=require(ledger);
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-orchestrator-qa-"));
  let calls=0,db;
  const fixture=(ctx,coverage=10,decision="no-change")=>{
    calls++;
    const observer=q.open(path.join(root,"ledger.sqlite"));
    try{assert.equal(q.get(observer,ctx.day).token,ctx.token);assert.equal(q.get(observer,ctx.day).state,"reserved");}
    finally{observer.close();}
    return {...ctx,coverage,total:10,decision,operational:false,publicationAllowed:false,archiveWritten:false,networkQueries:0};
  };
  try{
    const a=runFixture(q,root,"2099-01-02T15:00:00.000Z",fixture);
    assert.equal(a.state,"verified-qa");
    const duplicate=runFixture(q,root,"2099-01-02T16:00:00.000Z",fixture);
    assert.equal(duplicate.started,false);assert.equal(duplicate.state,"duplicate-blocked");
    const b=runFixture(q,root,"2099-01-03T15:00:00.000Z",c=>fixture(c,8));
    assert.equal(b.state,"review-required");
    const c=runFixture(q,root,"2099-01-04T15:00:00.000Z",x=>({...fixture(x),token:"wrong-token"}));
    assert.equal(c.state,"review-required");
    const d=runFixture(q,root,"2099-01-05T15:00:00.000Z",x=>fixture(x,10,"review-required"));
    assert.equal(d.state,"review-required");
    assert.equal(calls,4);
    db=q.open(path.join(root,"ledger.sqlite"));
    for(const r of [a,b,c,d]){
      const row=q.get(db,r.day),data=fs.readFileSync(path.join(root,r.evidence));
      const e=JSON.parse(data);
      assert.equal(row.state,r.state);assert.equal(e.day,row.day);assert.equal(e.token,row.token);assert.equal(e.decision,row.state);assert.equal(sha(data),r.digest);
    }
    assert.equal(db.prepare("SELECT count(*) AS n FROM runs").get().n,4);
    console.log(JSON.stringify({mode:"daily-orchestrator-fixture-qa",reservationBeforeWork:true,duplicateSkipped:true,verifiedQA:1,reviewRequired:3,evidenceLinked:4,fixtureCalls:calls,operational:false,publicationAllowed:false,dailyCaptureConfirmed:false,networkQueries:0},null,2));
  }finally{if(db)db.close();fs.rmSync(root,{recursive:true,force:true});}
}
try{main();}catch(e){console.error("ORCHESTRATOR QA BLOCKED: "+e.message);process.exitCode=1;}
