"use strict";
// Isolated persistence QA. Never writes the repository archive, never queries feeds.
// Synthetic additions allowed only inside a private temporary copy.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {CATALOG}=require("./diamante-execution-status.cjs");
const {reconcile}=require("./lmp-resumable-readonly-pilot.cjs");
const IDS=CATALOG["lmp-capture"],ROOT=path.resolve(__dirname,".."),SOURCE=path.join(ROOT,"data/lmp-movement-archive.json"),MAX=4*1024*1024;
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const norm=s=>s.normalize("NFC").replace(/\s+/g," ").trim();
const key=r=>r.date+"|"+norm(r.description);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const row=r=>exact(r,["date","description"])&&typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date+"T12:00:00Z"))&&new Date(r.date+"T12:00:00Z").toISOString().slice(0,10)===r.date&&typeof r.description==="string"&&r.description.trim()&&r.description.length<=12000;
const synthetic=Object.freeze({date:"2099-12-31",description:"[QA ONLY] synthetic movement fixture"});
const aliasFixture=Object.freeze({date:"2099-12-30",description:"[QA ONLY] roster alias fixture"});
const aliasLocalized=Object.freeze({...aliasFixture,description:"[QA ONLY] plantilla alias fixture"});
function parse(b){
 fail(Buffer.isBuffer(b)&&b.length<=MAX,"archive size");
 const j=JSON.parse(b.toString("utf8"));
 fail(exact(j,["version","clubs"])&&j.version===1&&exact(j.clubs,IDS),"archive schema");
 for(const id of IDS){
  const a=j.clubs[id];fail(Array.isArray(a)&&a.every(row),"record schema "+id);
  fail(new Set(a.map(key)).size===a.length,"duplicate stored record "+id);
 }
 return j;
}
const bytes=j=>Buffer.from(JSON.stringify(j,null,2)+"\n");
const count=j=>IDS.reduce((n,id)=>n+j.clubs[id].length,0);
function plan(original,feeds,approved,localize){
 const old=parse(original),out=JSON.parse(original.toString("utf8"));
 fail(exact(feeds,IDS),"incomplete coverage");
 fail(Array.isArray(approved)&&approved.every(a=>exact(a,["club","row"])&&a.club==="aguilas"&&key(a.row)===key(synthetic)),"synthetic approval only");
 const approvals=new Set(approved.map(a=>a.club+"|"+key(a.row)));
 fail(approvals.size===approved.length,"duplicate approval");
 let added=0,localized=0,sourceDuplicates=0;
 const used=new Set();
 for(const id of IDS){
  const f=feeds[id];fail(Array.isArray(f)&&f.length>0&&f.every(row),"feed shape "+id);
  const current=old.clubs[id],stats=reconcile(f,current,localize);
  fail(stats.ambiguous===0,"ambiguous candidate "+id);
  localized+=stats.localized;sourceDuplicates+=stats.duplicateSource;
  const known=new Set(current.map(key)),localizedKeys=new Set(current.map(x=>key({...x,description:localize(x.description)})));
  const additions=[];
  for(const x of new Map(f.map(x=>[key(x),x])).values()){
   if(known.has(key(x))||localizedKeys.has(key({...x,description:localize(x.description)})))continue;
   const approval=id+"|"+key(x);
   fail(approvals.has(approval),"unapproved candidate "+id);
   additions.push(x);used.add(approval);
  }
  fail(additions.length===stats.candidates,"reconciliation disagreement");
  if(additions.length)out.clubs[id]=[...additions.sort((a,b)=>b.date.localeCompare(a.date)),...current];
  added+=additions.length;
 }
 // An already persisted approval may be replayed; it must still exist in the same club.
 for(const a of approved)fail(used.has(a.club+"|"+key(a.row))||old.clubs[a.club].some(x=>key(x)===key(a.row)),"unused approval");
 fail(count(out)===count(old)+added,"count mismatch");
 for(const id of IDS)fail(old.clubs[id].every(x=>out.clubs[id].some(y=>JSON.stringify(x)===JSON.stringify(y))),"lost original record");
 const output=added?bytes(out):original;
 parse(output);
 return {mode:"qa-only",baseHash:hash(original),nextHash:hash(output),added,localized,sourceDuplicates,output:output.toString("utf8")};
}
function safe(file){
 const d=path.dirname(file);
 fail(path.isAbsolute(file)&&path.dirname(d)===os.tmpdir()&&path.basename(d).startsWith("diamante-persistence-qa-")&&path.basename(file)==="archive.json"&&fs.realpathSync(d)===d,"isolated path");
 fail(fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),"archive copy");
 return d;
}
function apply(file,p,phase="normal"){
 const d=safe(file);
 fail(p.mode==="qa-only"&&typeof p.output==="string"&&hash(Buffer.from(p.output))===p.nextHash,"plan digest");
 const lock=file+".lock",temp=file+".staged",fd=fs.openSync(lock,"wx",0o600);
 try{
  const current=fs.readFileSync(file),digest=hash(current);
  if(digest===p.nextHash)return "already-applied";
  fail(digest===p.baseHash,"base conflict");
  const old=parse(current),next=parse(Buffer.from(p.output));
  fail(count(next)===count(old)+p.added&&p.added===1,"QA addition count");
  for(const id of IDS){
   const expected=id==="aguilas"?[synthetic,...old.clubs[id]]:old.clubs[id];
   fail(JSON.stringify(next.clubs[id])===JSON.stringify(expected),"unapproved output "+id);
  }
  const out=fs.openSync(temp,"wx",0o600);
  try{fs.writeFileSync(out,p.output);fs.fsyncSync(out);}finally{fs.closeSync(out);}
  fail(hash(fs.readFileSync(file))===p.baseHash,"base changed during staging");
  if(phase==="before-rename")process.kill(process.pid,"SIGKILL");
  fs.renameSync(temp,file);
  const dir=fs.openSync(d,"r");try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
  if(phase==="after-rename")process.kill(process.pid,"SIGKILL");
  fail(hash(fs.readFileSync(file))===p.nextHash,"post-write digest");
  return "applied";
 }finally{fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);fs.unlinkSync(lock);}
}
async function selfTest(){
 const {localizeBaseballMovementTerms:localize}=await import("../lib/baseballSpanishTerms.ts");
 const original=fs.readFileSync(SOURCE),old=parse(original),n=count(old);
 const d=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-persistence-qa-")),file=path.join(d,"archive.json"),planFile=path.join(d,"plan.json");
 try{
  const feeds=Object.fromEntries(IDS.map(id=>[id,old.clubs[id].slice(0,Math.min(50,old.clubs[id].length))]));
  const noChange=plan(original,feeds,[],localize);
  assert.equal(noChange.added,0);assert.equal(noChange.baseHash,noChange.nextHash);assert.equal(noChange.output,original.toString("utf8"));
  const nextFeeds={...feeds,aguilas:[...feeds.aguilas,synthetic,synthetic]},approval=[{club:"aguilas",row:synthetic}],p=plan(original,nextFeeds,approval,localize);
  assert.equal(p.added,1);assert.equal(p.sourceDuplicates,1);assert.equal(count(parse(Buffer.from(p.output))),n+1);
  assert.throws(()=>plan(original,nextFeeds,[],localize),/unapproved/);
  const incomplete={...feeds};delete incomplete.yaquis;assert.throws(()=>plan(original,incomplete,[],localize),/coverage/);
  assert.throws(()=>plan(original,{...feeds,aguilas:[...feeds.aguilas,aliasFixture,aliasLocalized]},[],localize),/ambiguous/);
  const aliasBase=JSON.parse(original.toString("utf8"));aliasBase.clubs.aguilas.unshift(aliasLocalized);
  const aliasPlan=plan(bytes(aliasBase),{...feeds,aguilas:[...feeds.aguilas,aliasFixture]},[],localize);
  assert.equal(aliasPlan.added,0);assert.equal(aliasPlan.localized,1);
  fs.writeFileSync(file,original,{flag:"wx",mode:0o600});fs.writeFileSync(planFile,JSON.stringify(p),{flag:"wx",mode:0o600});
  const cases=[];
  for(const phase of ["before-rename","after-rename"]){
   const child=spawnSync(process.execPath,[__filename,"--fault-child",file,planFile,phase],{encoding:"utf8",timeout:10000});
   assert.equal(child.signal,"SIGKILL",child.stderr);
   const observed=hash(fs.readFileSync(file));
   assert.equal(observed,phase==="before-rename"?p.baseHash:p.nextHash);
   assert.throws(()=>apply(file,p),/EEXIST/);
   // Only the QA parent that witnessed child death releases the abandoned lock.
   if(fs.existsSync(file+".staged"))fs.unlinkSync(file+".staged");
   fs.unlinkSync(file+".lock");
   cases.push({phase,signal:child.signal,retained:count(parse(fs.readFileSync(file))),lockBlocked:true});
   if(phase==="before-rename"){
    assert.equal(apply(file,p),"applied");
    assert.equal(apply(file,p),"already-applied");
    fs.writeFileSync(file,original);
   }else assert.equal(apply(file,p),"already-applied");
  }
  const final=fs.readFileSync(file);
  assert.equal(count(parse(final)),n+1);
  assert.equal(hash(final),p.nextHash);
  const again=plan(final,nextFeeds,approval,localize);assert.equal(again.added,0);assert.equal(again.baseHash,again.nextHash);
  const conflict=Buffer.concat([original,Buffer.from(" ")]);
  fs.writeFileSync(file,conflict);assert.throws(()=>apply(file,p),/base conflict/);assert.equal(hash(fs.readFileSync(file)),hash(conflict));
  assert.throws(()=>apply(file,{...p,output:p.output+" "}),/digest/);
  assert.equal(hash(fs.readFileSync(SOURCE)),hash(original));
  console.log("LMP persistence QA: "+JSON.stringify({sourceCount:n,copyCount:n+1,originalPreserved:n,added:p.added,sourceDuplicates:p.sourceDuplicates,localizedAlias:aliasPlan.localized,noChange:true,replay:true,conflictBlocked:true,incompleteBlocked:true,unapprovedBlocked:true,ambiguousBlocked:true,cases,archiveUnchanged:true,operational:false}));
 }finally{fs.rmSync(d,{recursive:true,force:true});}
}
if(require.main===module){
 const [mode,...args]=process.argv.slice(2);
 (async()=>{
  if(mode==="--self-test"&&!args.length)return selfTest();
  if(mode==="--fault-child"&&args.length===3&&["before-rename","after-rename"].includes(args[2])){
   safe(args[0]);fail(args[1]===path.join(path.dirname(args[0]),"plan.json"),"plan path");
   return apply(args[0],JSON.parse(fs.readFileSync(args[1],"utf8")),args[2]);
  }
  throw Error("QA only: --self-test");
 })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
