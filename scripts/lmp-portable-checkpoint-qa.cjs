"use strict";
// Portable shadow checkpoint QA. Local files only; no GitHub credentials or publication.
// Legacy evidence can be replayed offline but never resumed against a different source.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const {CATALOG}=require("./diamante-execution-status.cjs");
const {baseline,open,makePlan,compact,batch}=require("./lmp-integrated-shadow.cjs");
const IDS=CATALOG["lmp-capture"],CLUBS={aguilas:673,naranjeros:677,yaquis:680,caneros:675,tomateros:678,venados:679,jaguares:6483,charros:674,mayos:676,algodoneros:5482};
const SOURCE="https://diamante-mx.vercel.app/api/history/lmp/";
const LEGACY={head:"691286d4a5c74569fb66f3a5a1f338791262289d",blob:"52c83fc8f1648bdd92a6d76982c92b9896fa3075",source:"https://diamante-rg3hius2c-raysanchezcanto-max.vercel.app/api/history/lmp/",checkpointBlob:"7e976d58b678d09b33e49a4279b707e2971ec52c",checkpointHead:"00a455bb407b1e2aab818bfd041b53c39d2b4ff7"};
const fail=(v,m)=>{if(!v)throw Error(m)};
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const row=r=>exact(r,["date","description"])&&typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date+"T12:00:00Z"))&&new Date(r.date+"T12:00:00Z").toISOString().slice(0,10)===r.date&&typeof r.description==="string"&&r.description.trim()&&r.description.length<=12000;
const iso=s=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const max=4*1024*1024;
function guard(file,name){
 const d=path.dirname(file);
 fail(path.isAbsolute(file)&&path.dirname(d)===os.tmpdir()&&path.basename(d).startsWith("diamante-lmp-shadow-")&&path.basename(file)===name&&fs.realpathSync(d)===d&&(fs.statSync(d).mode&0o077)===0,"private temporary path");
}
function read(file,name){
 guard(file,name);const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const st=fs.fstatSync(fd);fail(st.isFile()&&st.size<=max&&(st.mode&0o077)===0,"private input size/mode");const b=fs.readFileSync(fd);fail(b.length<=max,"input size");return b;}finally{fs.closeSync(fd);}
}
function write(file,name,b){
 guard(file,name);fail(Buffer.byteLength(b)<=max,"output size");
 const fd=fs.openSync(file,"wx",0o600);try{fs.writeFileSync(fd,b);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const d=fs.openSync(path.dirname(file),"r");try{fs.fsyncSync(d);}finally{fs.closeSync(d);}
}
function validate(s,b,fixture=false){
 fail(exact(s,["version","mode","operational","publicationAllowed","identity","clubs","plan"])&&s.version===1&&s.mode==="shadow-portable-qa"&&s.operational===false&&s.publicationAllowed===false,"bundle schema");
 const i=s.identity,replay=i?.replayOnly===true;
 fail(i?.mode==="shadow-only"&&i.fixture===fixture&&i.blob===b.blob,"identity or base blob");
 if(replay)fail(!fixture&&exact(i,["mode","fixture","run","head","blob","source","replayOnly","provenance"])&&i.run==="qa-lmp-shadow-transfer-20261206"&&i.head===LEGACY.head&&i.blob===LEGACY.blob&&i.source===LEGACY.source&&exact(i.provenance,["checkpointHead","checkpointBlob"])&&i.provenance.checkpointHead===LEGACY.checkpointHead&&i.provenance.checkpointBlob===LEGACY.checkpointBlob,"legacy provenance");
 else fail(exact(i,["mode","fixture","run","head","blob","source"])&&uuid(i.run)&&i.head===b.head&&i.source===SOURCE,"native identity");
 fail(exact(s.clubs,IDS),"club catalog");
 for(const id of IDS){
  const c=s.clubs[id];fail(exact(c,["id","state","attempts","token","evidence","digest","reason"])&&c.id===id&&Number.isInteger(c.attempts)&&c.attempts>=0&&c.attempts<=3,"club state");
  if(c.state==="verified"){
   fail(c.attempts>0&&c.token===null&&c.reason===null&&typeof c.evidence==="string"&&hash(c.evidence)===c.digest,"evidence digest");
   const e=JSON.parse(c.evidence);
   fail(exact(e,["club","http","upstream","at","rows"])&&e.club===id&&e.http===200&&e.upstream===200&&(replay?e.at===null:iso(e.at))&&Array.isArray(e.rows)&&e.rows.length>=1&&e.rows.length<=50&&e.rows.every(row),"evidence rows");
  }else{
   fail(!replay&&c.evidence===null&&c.digest===null,"unverified evidence");
   if(c.state==="pending")fail(c.attempts===0&&c.token===null&&c.reason===null,"pending state");
   else if(c.state==="reserved")fail(c.attempts>0&&uuid(c.token)&&c.reason===null,"quarantine state");
   else fail(c.state==="failed"&&c.attempts>0&&c.token===null&&["http","timeout-or-network","invalid-response","interrupted-confirmed-offline"].includes(c.reason),"failure state");
  }
 }
 if(s.plan!==null)fail(exact(s.plan,["id","body","digest"])&&s.plan.id===1&&typeof s.plan.body==="string"&&hash(s.plan.body)===s.plan.digest&&Object.values(s.clubs).every(c=>c.state==="verified"),"plan integrity");
 return s;
}
function snapshot(db,b,fixture=false){
 const x=db.prepare("SELECT * FROM identity").get();fail(x&&hash(x.body)===x.digest,"identity digest");
 const s={version:1,mode:"shadow-portable-qa",operational:false,publicationAllowed:false,identity:JSON.parse(x.body),clubs:Object.fromEntries(IDS.map(id=>[id,{...db.prepare("SELECT * FROM clubs WHERE id=?").get(id)}])),plan:null};
 const stored=db.prepare("SELECT * FROM plan WHERE id=1").get();if(stored)s.plan={...stored};
 return validate(s,b,fixture);
}
function inspect(file,b,fixture=false){
 guard(file,"state.sqlite");const st=fs.lstatSync(file);fail(st.isFile()&&!st.isSymbolicLink()&&(st.mode&0o077)===0,"private database");
 const db=new DatabaseSync(file);
 try{db.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA;");fail(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","sqlite integrity");snapshot(db,b,fixture);return db;}catch(e){db.close();throw e;}
}
async function importBundle(file,s,b,fixture=false){
 validate(s,b,fixture);const {db}=open(file,b,true,fixture);
 try{
  db.exec("BEGIN IMMEDIATE");
  try{
   const body=JSON.stringify(s.identity);db.prepare("UPDATE identity SET body=?,digest=?").run(body,hash(body));
   for(const c of Object.values(s.clubs))db.prepare("UPDATE clubs SET state=?,attempts=?,token=?,evidence=?,digest=?,reason=? WHERE id=?").run(c.state,c.attempts,c.token,c.evidence,c.digest,c.reason,c.id);
   if(s.plan)db.prepare("INSERT INTO plan VALUES (?,?,?)").run(s.plan.id,s.plan.body,s.plan.digest);
   db.exec("COMMIT");
  }catch(e){db.exec("ROLLBACK");throw e;}
  const restored=snapshot(db,b,fixture);
  assert.deepEqual(restored,s);
  return await makePlan(db,s.identity,b);
 }finally{db.close();}
}
function adaptLegacy(raw,b){
 fail(blob(raw)===LEGACY.checkpointBlob&&b.blob===LEGACY.blob,"legacy blob or base mismatch");
 const s=JSON.parse(raw),p=s.plan;
 fail(s.version===1&&s.mode==="QA_ONLY_NEVER_MERGE"&&s.operational===false&&s.publicationAllowed===false&&s.runId==="qa-lmp-shadow-transfer-20261206"&&s.identity.head===LEGACY.head&&s.identity.blob===LEGACY.blob&&s.identity.source===LEGACY.source&&exact(s.clubs,IDS)&&p?.coverage===10&&p.publicationAllowed===false&&p.archiveWritten===false,"legacy checkpoint shape");
 const clubs={};
 for(const id of IDS){const c=s.clubs[id];fail(c.state==="verified"&&c.attempts===1&&c.http===200&&c.upstream===200&&c.clubId===CLUBS[id]&&Array.isArray(c.rows)&&c.rows.length===50&&c.rows.every(row),"legacy evidence");const e=JSON.stringify({club:id,http:200,upstream:200,at:null,rows:c.rows});clubs[id]={id,state:"verified",attempts:1,token:null,evidence:e,digest:hash(e),reason:null};}
 return {bundle:{version:1,mode:"shadow-portable-qa",operational:false,publicationAllowed:false,identity:{mode:"shadow-only",fixture:false,run:s.runId,head:LEGACY.head,blob:LEGACY.blob,source:LEGACY.source,replayOnly:true,provenance:{checkpointHead:LEGACY.checkpointHead,checkpointBlob:LEGACY.checkpointBlob}},clubs,plan:null},expected:p};
}
function compareLegacy(p,expected){
 for(const k of ["coverage","archiveCount","received","exact","localized","duplicateSource","ambiguous","candidates","decision"])fail(p[k]===expected[k],"legacy plan differs: "+k);
 for(const c of p.clubs)for(const k of ["received","exact","localized","duplicateSource","ambiguous","candidates","reviewCandidates"])fail(JSON.stringify(c[k])===JSON.stringify(expected.clubs[c.id][k]),"legacy club plan differs");
}
async function selfTest(){
 const b=baseline(),ds=Array.from({length:2},()=>fs.mkdtempSync(path.join(os.tmpdir(),"diamante-lmp-shadow-"))),f=ds.map(d=>path.join(d,"state.sqlite"));let db;
 try{
  const x=open(f[0],b,true,true);db=x.db;let calls=0;
  const fetcher=async u=>{const id=u.split("/").pop();calls++;return new Response(JSON.stringify({club:id,clubId:CLUBS[id],sourceStatus:"connected",upstreamStatus:200,records:[b.j.clubs[id][0]]}),{status:200,headers:{"content-type":"application/json"}});};
  await batch(db,3,fetcher);const s=snapshot(db,b,true);db.close();db=null;
  assert.equal((await importBundle(f[1],JSON.parse(JSON.stringify(s)),b,true)).decision,"blocked-incomplete");
  const y=open(f[1],b,false,true);db=y.db;await batch(db,5,fetcher);await batch(db,5,fetcher);const p=await makePlan(db,y.i,b);assert.equal(p.coverage,10);assert.equal(calls,10);
  assert.equal(p.decision,"no-change");assert.equal(p.publicationAllowed,false);
  const final=snapshot(db,b,true);assert.equal(final.plan.digest,hash(final.plan.body));assert.deepEqual(final.clubs.aguilas,s.clubs.aguilas);
  assert.throws(()=>validate({...s,identity:{...s.identity,blob:"0".repeat(40)}},b,true),/base blob/);
  const bad=JSON.parse(JSON.stringify(s));bad.clubs.aguilas.evidence+=" ";assert.throws(()=>validate(bad,b,true),/digest/);
  const q=JSON.parse(JSON.stringify(s));q.clubs.caneros={...q.clubs.caneros,state:"reserved",attempts:1,token:crypto.randomUUID()};validate(q,b,true);assert.equal(q.clubs.caneros.state,"reserved");
  console.log("LMP portable checkpoint QA: partial roundtrip, verified evidence retained, no requery, digest/base rejection and reserved quarantine schema OK");
 }finally{if(db)db.close();for(const d of ds)fs.rmSync(d,{recursive:true,force:true});}
}
async function main(){
 const [mode,file,other,digest]=process.argv.slice(2);if(mode==="--self-test"&&process.argv.length===3)return selfTest();
 const b=baseline();let p;
 if(mode==="--import-legacy"){
  const {bundle,expected}=adaptLegacy(read(other,"legacy.json"),b);p=await importBundle(file,bundle,b);compareLegacy(p,expected);
 }else if(mode==="--import"){
  const raw=read(other,"checkpoint.json");fail(typeof digest==="string"&&hash(raw)===digest,"external bundle digest");p=await importBundle(file,JSON.parse(raw),b);
 }else if(mode==="--export"||mode==="--report"){
  const db=inspect(file,b);try{const s=snapshot(db,b);p=await makePlan(db,s.identity,b);if(mode==="--export"){const raw=Buffer.from(JSON.stringify(snapshot(db,b))+"\n");write(other,"checkpoint.json",raw);console.log(JSON.stringify({exportDigest:hash(raw),bytes:raw.length}));}}finally{db.close();}
 }else throw Error("QA only: --import-legacy, --import, --export, --report or --self-test");
 const end=baseline();fail(end.head===b.head&&end.blob===b.blob,"checkout drift");
 console.log(JSON.stringify({...compact(p),replayOnly:p.identity.replayOnly===true,networkQueries:0}));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
