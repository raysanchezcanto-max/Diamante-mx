"use strict";
// Isolated offline race test; no production database or capture.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {createHash}=require("node:crypto");
const AT="2099-01-02T06:00:00.000Z",DAY="2099-01-02";
function hash(file){const b=fs.readFileSync(file);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");}
async function main(){
  assert.equal(process.argv.length,3);
  const ledger=path.resolve(process.argv[2]);
  assert.equal(hash(ledger),"4f73a715187ef67707fd97d7d3381e11ae5d021b");
  const q=require(ledger);
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-ledger-race-qa-"));
  const file=path.join(root,"ledger.sqlite"),children=[];
  let db;
  try{
    db=q.open(file);db.close();db=null;
    const worker='const q=require(process.argv[1]),db=q.open(process.argv[2]);process.send({ready:true});process.once("message",()=>{try{const token=q.reserve(db,process.argv[3],process.argv[4]);db.close();process.send({won:token!==null},()=>process.disconnect());}catch(e){console.error(e.message);process.exit(1);}});';
    const jobs=Array.from({length:2},()=>{
      const child=spawn(process.execPath,["-e",worker,ledger,file,DAY,AT],{stdio:["ignore","ignore","inherit","ipc"]});
      children.push(child);
      let readyResolve,readyReject,doneResolve,doneReject,result;
      const ready=new Promise((r,j)=>{readyResolve=r;readyReject=j;});
      const done=new Promise((r,j)=>{doneResolve=r;doneReject=j;});
      // Handle early rejection even while waiting at the barrier.
      ready.catch(()=>{});done.catch(()=>{});
      child.on("message",m=>{if(m.ready===true)readyResolve();else if(typeof m.won==="boolean")result=m.won;});
      child.on("error",e=>{readyReject(e);doneReject(e);});
      child.on("exit",(code,signal)=>{readyReject(Error("worker exited before barrier"));if(code===0&&typeof result==="boolean")doneResolve(result);else doneReject(Error("worker failed "+code+"/"+signal));});
      return {child,ready,done};
    });
    let timeout;
    try{
      await Promise.race([ (async()=>{
        await Promise.all(jobs.map(j=>j.ready));
        for(const j of jobs)j.child.send("go");
        const results=await Promise.all(jobs.map(j=>j.done));
        assert.equal(results.filter(Boolean).length,1);
        db=q.open(file);
        assert.equal(db.prepare("SELECT count(*) AS n FROM runs").get().n,1);
        assert.equal(q.get(db,DAY).state,"reserved");
        assert.equal(q.reserve(db,DAY,AT),null);
        console.log(JSON.stringify({mode:"ledger-race-fixture-qa",workers:2,accepted:1,blocked:1,persistedRows:1,duplicateAfterReopenBlocked:true,operational:false,publicationAllowed:false,networkQueries:0},null,2));
      })(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("race timeout")),20000);})]);
    }finally{clearTimeout(timeout);}
  }finally{
    if(db)db.close();
    await Promise.all(children.map(c=>c.exitCode!==null||c.signalCode!==null?Promise.resolve():new Promise(r=>{c.once("close",r);c.kill("SIGKILL");})));
    fs.rmSync(root,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error("RACE QA BLOCKED: "+e.message);process.exitCode=1;});
