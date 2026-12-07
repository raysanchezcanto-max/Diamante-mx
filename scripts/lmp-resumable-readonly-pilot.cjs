"use strict";
// LMP real-data pilot, read-only regarding all archives and external systems.
// Only a temporary local QA checkpoint may be written. No publication or scheduler.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict"),os=require("node:os");
const {execFileSync}=require("node:child_process");
const {CATALOG}=require("./diamante-execution-status.cjs");
const CLUBS=Object.freeze({aguilas:673,naranjeros:677,yaquis:680,caneros:675,tomateros:678,venados:679,jaguares:6483,charros:674,mayos:676,algodoneros:5482});
const BASE="https://diamante-mx.vercel.app/api/history/lmp/",ROOT=path.resolve(__dirname,".."),ARCHIVE="data/lmp-movement-archive.json",MAX=2*1024*1024;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=(v,n)=>typeof v==="string"&&v.length===n&&/^[0-9a-f]+$/.test(v);
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const norm=s=>s.normalize("NFC").replace(/\s+/g," ").trim();
const key=r=>r.date+"|"+norm(r.description);
const validRow=r=>exact(r,["date","description"])&&typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date+"T12:00:00Z"))&&new Date(r.date+"T12:00:00Z").toISOString().slice(0,10)===r.date&&typeof r.description==="string"&&r.description.trim().length>0&&r.description.length<=12000;
const goodTime=s=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const bytes=o=>Buffer.from(JSON.stringify(o),"utf8");
const git=(...args)=>execFileSync("git",args,{cwd:ROOT,maxBuffer:4*1024*1024}).toString().trim();
function baseline(){
 const b=fs.readFileSync(path.join(ROOT,ARCHIVE)),j=JSON.parse(b);
 const i={head:git("rev-parse","HEAD"),blob:blob(b),source:BASE};
 fail(git("rev-parse","HEAD:"+ARCHIVE)===i.blob,"archive differs from checkout");
 fail(j.version===1&&exact(j.clubs,Object.keys(CLUBS))&&Object.values(j.clubs).every(a=>Array.isArray(a)&&a.every(validRow)),"archive schema");
 fail(JSON.stringify(Object.keys(CLUBS))===JSON.stringify(CATALOG["lmp-capture"]),"catalog mismatch");
 return {i,j};
}
function init(i){return {version:1,mode:"lmp-read-only-pilot",identity:i,clubs:{}};}
function validate(c,i){
 fail(exact(c,["version","mode","identity","clubs"])&&c.version===1&&c.mode==="lmp-read-only-pilot","checkpoint schema");
 fail(exact(c.identity,["head","blob","source"])&&hex(c.identity.head,40)&&hex(c.identity.blob,40)&&JSON.stringify(c.identity)===JSON.stringify(i),"baseline changed");
 fail(c.clubs&&typeof c.clubs==="object"&&!Array.isArray(c.clubs),"club map");
 for(const [id,s] of Object.entries(c.clubs)){
  fail(Object.hasOwn(CLUBS,id)&&exact(s,["attempts","state","at","rows","digest","reason"])&&Number.isInteger(s.attempts)&&s.attempts>=1&&s.attempts<=3&&goodTime(s.at),"club evidence");
  if(s.state==="verified")fail(s.reason===null&&Array.isArray(s.rows)&&s.rows.length>=1&&s.rows.length<=50&&s.rows.every(validRow)&&hash(bytes(s.rows))===s.digest,"row integrity");
  else fail(s.state==="failed"&&s.rows===null&&s.digest===null&&["http","timeout-or-network","invalid-response"].includes(s.reason),"failure evidence");
 }
 fail(bytes(c).length<=MAX,"checkpoint size");
 return c;
}
function next(c,i,n){validate(c,i);fail(Number.isInteger(n)&&n>=1&&n<=5,"batch size");const ids=Object.keys(CLUBS);return [...ids.filter(id=>!c.clubs[id]),...ids.filter(id=>c.clubs[id]?.state==="failed"&&c.clubs[id].attempts<3)].slice(0,n);}
function read(file,digest,i){
 fail(hex(digest,64),"expected digest required");const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 let b;try{const s=fs.fstatSync(fd);fail(s.isFile()&&s.size<=MAX,"checkpoint file");b=fs.readFileSync(fd);}finally{fs.closeSync(fd);}
 fail(b.length<=MAX&&hash(b)===digest,"checkpoint corruption or stale digest");
 return validate(JSON.parse(b.toString("utf8")),i);
}
function save(file,c,i,expected){
 validate(c,i);const lock=file+".lock",temp=file+"."+crypto.randomUUID()+".tmp",fd=fs.openSync(lock,"wx",0o600);
 try{
  if(expected===null)fail(!fs.existsSync(file),"checkpoint exists");
  else{
   const old=read(file,expected,i);
   for(const [id,a] of Object.entries(old.clubs)){
    const b=c.clubs[id];fail(b&&b.attempts>=a.attempts&&b.attempts<=a.attempts+1,"invalid transition");
    if(a.state==="verified"||a.attempts===b.attempts)fail(JSON.stringify(a)===JSON.stringify(b),"changed accepted evidence");
   }
  }
  const b=bytes(c),out=fs.openSync(temp,"wx",0o600);
  try{fs.writeFileSync(out,b);fs.fsyncSync(out);}finally{fs.closeSync(out);}
  fs.renameSync(temp,file);const dir=fs.openSync(path.dirname(file),"r");try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
  return hash(b);
 }finally{fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);fs.unlinkSync(lock);}
}
async function query(id,fetcher){
 let r;try{r=await fetcher(BASE+id,{headers:{Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(18000)});}catch{return {reason:"timeout-or-network"};}
 if(r.status!==200)return {reason:"http"};
 try{
  fail((r.headers.get("content-type")||"").includes("application/json"),"content type");
  const b=await r.text();fail(Buffer.byteLength(b)<=MAX,"response size");const j=JSON.parse(b);
  fail(j.club===id&&j.clubId===CLUBS[id]&&j.sourceStatus==="connected"&&j.upstreamStatus===200&&Array.isArray(j.records)&&j.records.length>=1&&j.records.length<=50&&j.records.every(validRow),"source identity/evidence");
  return {rows:j.records};
 }catch{return {reason:"invalid-response"};}
}
async function batch(file,c,i,digest,n,fetcher=fetch){
 const called=next(c,i,n);
 for(const id of called){
  const attempts=(c.clubs[id]?.attempts||0)+1,p=await query(id,fetcher),at=new Date().toISOString();
  c.clubs[id]=p.rows?{attempts,state:"verified",at,rows:p.rows,digest:hash(bytes(p.rows)),reason:null}:{attempts,state:"failed",at,rows:null,digest:null,reason:p.reason};
  digest=save(file,c,i,digest);
 }
 return {c,digest,called};
}
function reconcile(incoming,old,localize){
 const exactSet=new Set(old.map(key)),localized=r=>key({...r,description:localize(r.description)}),index=new Map();
 for(const row of old){const k=localized(row);if(!index.has(k))index.set(k,new Set());index.get(k).add(key(row));}
 const unique=new Map(incoming.map(r=>[key(r),r])),group=new Map();
 for(const [k,r] of unique){const l=localized(r);if(!group.has(l))group.set(l,new Set());group.get(l).add(k);}
 const result={received:incoming.length,duplicateSource:incoming.length-unique.size,exact:0,localized:0,ambiguous:0,candidates:0};
 for(const [k,r] of unique){
  if(exactSet.has(k)){result.exact++;continue;}
  const l=localized(r),matches=index.get(l);
  if(group.get(l).size>1||matches?.size>1)result.ambiguous++;
  else if(matches?.size===1)result.localized++;
  else result.candidates++;
 }
 fail(Object.values(result).slice(1).reduce((a,b)=>a+b,0)===result.received,"reconciliation count");
 return result;
}
async function summary(c,b,called,digest){
 const {localizeBaseballMovementTerms:localize}=await import("../lib/baseballSpanishTerms.ts");
 const rows=Object.keys(CLUBS).map(id=>{const s=c.clubs[id];return {club:id,state:s?.state||"pending",attempts:s?.attempts||0,...(s?.state==="verified"?{http:200,upstream:200,...reconcile(s.rows,b.j.clubs[id],localize)}:s?{reason:s.reason}:{})};});
 const sum=k=>rows.reduce((n,r)=>n+(r[k]||0),0);
 return {mode:c.mode,operational:false,archiveWritten:false,identity:c.identity,digest,called,coverage:rows.filter(r=>r.state==="verified").length,received:sum("received"),duplicateSource:sum("duplicateSource"),exact:sum("exact"),localized:sum("localized"),ambiguous:sum("ambiguous"),candidates:sum("candidates"),rows};
}
async function selfTest(){
 const i={head:"a".repeat(40),blob:"b".repeat(40),source:BASE},d=fs.mkdtempSync(path.join(os.tmpdir(),"lmp-readonly-test-")),file=path.join(d,"state.json"),row={date:"2026-12-01",description:"fixture roster"};
 try{
  const ok=async u=>{const id=u.split("/").pop();return new Response(JSON.stringify({club:id,clubId:CLUBS[id],sourceStatus:"connected",upstreamStatus:200,records:[row]}),{status:200,headers:{"content-type":"application/json"}});};
  let c=init(i),digest=save(file,c,i,null),a=await batch(file,c,i,digest,3,ok);
  c=read(file,a.digest,i);assert.equal(Object.keys(c.clubs).length,3);assert(!next(c,i,5).some(id=>a.called.includes(id)));
  assert.throws(()=>read(file,"0".repeat(64),i),/stale/);
  assert.throws(()=>read(file,a.digest,{...i,blob:"c".repeat(40)}),/baseline/);
  const bad=async()=>new Response(JSON.stringify({club:"wrong",records:[row]}),{status:200,headers:{"content-type":"application/json"}});
  assert.equal((await query("aguilas",bad)).reason,"invalid-response");
  const localize=s=>s.replace("roster","plantilla");
  assert.deepEqual(reconcile([row,row],[{...row,description:"fixture plantilla"}],localize),{received:2,duplicateSource:1,exact:0,localized:1,ambiguous:0,candidates:0});
  assert.equal(reconcile([row,{...row,description:"fixture plantilla"}],[],localize).ambiguous,2);
  console.log("LMP read-only pilot: source identity, checkpoint reload, reconciliation and ambiguity OK");
 }finally{fs.rmSync(d,{recursive:true,force:true});}
}
async function main(){
 const [mode,file,value,n]=process.argv.slice(2);
 if(mode==="--self-test"&&process.argv.length===3)return selfTest();
 fail(mode==="--start"||mode==="--resume","read-only pilot: --start FILE BATCH or --resume FILE DIGEST BATCH");
 fail(file&&path.isAbsolute(file)&&path.dirname(file).startsWith(os.tmpdir()+path.sep+"diamante-lmp-qa-")&&path.basename(file)==="checkpoint.json","isolated temporary directory required");
 fail(fs.realpathSync(path.dirname(file))===path.dirname(file),"directory symlink");
 const b=baseline(),i=b.i;let c,digest,count;
 if(mode==="--start"){fail(process.argv.length===5,"start args");c=init(i);digest=save(file,c,i,null);count=Number(value);}
 else{fail(process.argv.length===6,"resume args");digest=value;c=read(file,digest,i);count=Number(n);}
 const result=await batch(file,c,i,digest,count);
 fail(baseline().i.blob===i.blob&&baseline().i.head===i.head,"checkout drift");
 console.log(JSON.stringify(await summary(result.c,b,result.called,result.digest)));
}
module.exports={query,reconcile,validate,next,read,save,batch};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
