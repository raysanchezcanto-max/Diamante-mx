"use strict";
// Local shadow supervisor: reserve before starting a child. No publication transport.
// A surviving parent may release ONLY its own reservation after witnessing exact child SIGKILL.
// An interrupted parent or imported reservation remains quarantined. No timeout-based release.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {CATALOG}=require("./diamante-execution-status.cjs");
const {baseline,open,makePlan,compact,reserve,settle}=require("./lmp-integrated-shadow.cjs");
const {query}=require("./lmp-resumable-readonly-pilot.cjs");
const IDS=CATALOG["lmp-capture"],CLUBS={aguilas:673,naranjeros:677,yaquis:680,caneros:675,tomateros:678,venados:679,jaguares:6483,charros:674,mayos:676,algodoneros:5482};
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const get=(db,id)=>db.prepare("SELECT * FROM clubs WHERE id=?").get(id);
const output=x=>fs.writeSync(1,JSON.stringify(x)+"\n");
const fixtureFetch=b=>async u=>{const id=u.split("/").pop();return new Response(JSON.stringify({club:id,clubId:CLUBS[id],sourceStatus:"connected",upstreamStatus:200,records:[b.j.clubs[id][0]]}),{status:200,headers:{"content-type":"application/json"}});};
function releaseObserved(db,id,token,attempt,result){
 // The caller owns the exact spawn result and token; never a PID-only check.
 fail(result.signal==="SIGKILL"&&!result.error,"producer death not established");
 db.exec("BEGIN IMMEDIATE");
 try{
  const c=get(db,id);
  fail(c.state==="reserved"&&c.token===token&&c.attempts===attempt&&c.evidence===null&&c.digest===null,"reservation changed");
  const changed=db.prepare("UPDATE clubs SET state='failed',token=NULL,reason='interrupted-confirmed-offline' WHERE id=? AND token=? AND state='reserved' AND attempts=?").run(id,token,attempt);
  fail(changed.changes===1,"reservation transition");
  db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}
}
async function worker(file,id,token,run,fixture,phase){
 const b=baseline(),{db,i}=open(file,b,false,fixture);
 try{
  fail(IDS.includes(id)&&i.run===run&&get(db,id)?.token===token&&get(db,id).state==="reserved","worker identity");
  fail(fixture||phase==="normal","faults only in fixtures");
  if(phase==="before")process.kill(process.pid,"SIGKILL");
  const p=await query(id,fixture?fixtureFetch(b):fetch);
  if(phase==="received"){fail(p.rows?.length>0,"fixture response");process.kill(process.pid,"SIGKILL");}
  settle(db,id,token,p);
  if(phase==="after")process.kill(process.pid,"SIGKILL");
 }finally{db.close();}
}
function supervised(file,b,id,fixture=false,phase="normal"){
 let db,i,token,attempt;
 try{
  ({db,i}=open(file,b,false,fixture));token=reserve(db,id);attempt=get(db,id).attempts;
 }finally{if(db)db.close();}
 const result=spawnSync(process.execPath,[__filename,"--worker",file,id,token,i.run,fixture?"fixture":"live",phase],{encoding:"utf8",timeout:30000,maxBuffer:256*1024});
 ({db}=open(file,b,false,fixture));
 try{
  const c=get(db,id);
  fail(c.attempts===attempt,"attempt changed unexpectedly");
  let decision;
  if(c.state==="verified")decision="verified-no-requery";
  else if(c.state==="failed")decision="failed";
  else if(c.state==="reserved"&&c.token===token&&result.signal==="SIGKILL"&&!result.error){
   releaseObserved(db,id,token,attempt,result);decision="released-observed-death";
  }else{fail(c.state==="reserved"&&c.token===token,"unexpected state");decision="quarantined";}
  return {id,attempt,decision,signal:result.signal||null,exit:result.status,error:result.error?String(result.error.code||"spawn-error"):null};
 }finally{db.close();}
}
function state(file,b,fixture=false){
 const {db}=open(file,b,false,fixture);
 try{return IDS.map(id=>({...get(db,id)}));}finally{db.close();}
}
async function report(file,b,fixture=false){
 const {db,i}=open(file,b,false,fixture);
 try{return compact(await makePlan(db,i,b));}finally{db.close();}
}
const eligible=rows=>[...rows.filter(c=>c.state==="pending"),...rows.filter(c=>c.state==="failed"&&c.attempts<3)].map(c=>c.id);
async function selfTest(){
 const b=baseline(),d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-lmp-shadow-")),file=path.join(d,"state.sqlite");
 try{
  open(file,b,true,true).db.close();
  const first=supervised(file,b,"aguilas",true);assert.equal(first.decision,"verified-no-requery");
  const prior=state(file,b,true)[0],cases=[];
  for(const [id,phase] of [["naranjeros","before"],["yaquis","received"],["caneros","after"]]){
   const c=supervised(file,b,id,true,phase);
   assert.equal(c.signal,"SIGKILL");assert.equal(c.error,null);
   assert.equal(c.decision,phase==="after"?"verified-no-requery":"released-observed-death");cases.push(c);
   if(phase!=="after"){
    const r=state(file,b,true).find(x=>x.id===id);
    assert.equal(r.state,"failed");assert.equal(r.attempts,1);assert.equal(r.reason,"interrupted-confirmed-offline");
    const resumed=supervised(file,b,id,true);assert.equal(resumed.attempt,2);assert.equal(resumed.decision,"verified-no-requery");
   }
  }
  assert.deepEqual(state(file,b,true)[0],prior);
  for(let a=1;a<=3;a++){const x=supervised(file,b,"tomateros",true,"before");assert.equal(x.attempt,a);assert.equal(x.decision,"released-observed-death");}
  assert(!eligible(state(file,b,true)).includes("tomateros"));assert.throws(()=>supervised(file,b,"tomateros",true),/not eligible/);
  // Simulate a reservation whose parent no longer provides a trusted spawn result.
  const {db}=open(file,b,false,true);
  try{
   const t=reserve(db,"venados");assert.throws(()=>releaseObserved(db,"venados",t,1,{signal:"SIGKILL",error:{code:"ETIMEDOUT"}}),/death not established/);
   assert.throws(()=>releaseObserved(db,"venados","wrong-token",1,{signal:"SIGKILL"}),/reservation changed/);
  }finally{db.close();}
  assert(!eligible(state(file,b,true)).includes("venados"));assert.throws(()=>supervised(file,b,"venados",true),/not eligible/);
  const p=await report(file,b,true);assert.equal(p.coverage,4);assert.equal(p.decision,"blocked-incomplete");assert.equal(p.publicationAllowed,false);
  output({test:"LMP supervised orphan recovery QA",operational:false,networkQueries:0,coverage:p.coverage,approvedCases:cases,exhausted:"tomateros",quarantined:"venados",confirmedPreserved:true,timeoutReleaseBlocked:true,wrongTokenBlocked:true,publicationAllowed:false});
 }finally{fs.rmSync(d,{recursive:true,force:true});}
}
async function main(){
 const [mode,...args]=process.argv.slice(2);
 if(mode==="--self-test"&&!args.length)return selfTest();
 if(mode==="--worker"&&args.length===6&&["fixture","live"].includes(args[4])&&["normal","before","received","after"].includes(args[5]))return worker(args[0],args[1],args[2],args[3],args[4]==="fixture",args[5]);
 fail(["--start","--resume","--report"].includes(mode)&&args.length===(mode==="--report"?1:2),"QA CLI: --start/--resume FILE BATCH or --report FILE");
 const [file,n]=args,b=baseline();
 if(mode==="--start")open(file,b,true,false).db.close();
 const rows=state(file,b);
 const limit=Number(n);fail(mode==="--report"||Number.isInteger(limit)&&limit>=1&&limit<=5,"batch limit");
 const called=[];
 if(mode!=="--report")for(const id of eligible(rows).slice(0,limit))called.push(supervised(file,b,id));
 const p=await report(file,b),end=baseline();
 fail(end.head===b.head&&end.blob===b.blob,"baseline drift");
 output({...p,called,quarantined:state(file,b).filter(c=>c.state==="reserved").map(c=>c.id),exhausted:state(file,b).filter(c=>c.state==="failed"&&c.attempts===3).map(c=>c.id)});
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
