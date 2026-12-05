"use strict";
// QA only: temporary isolated filesystem, never write repository data or activate real aliases.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {emptyLedger,append,replay,approvedAliases}=require("./mlb-alias-ledger.cjs");
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const gitBlob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const canonical=v=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const encode=l=>Buffer.from(JSON.stringify(canonical(l),null,2)+"\n");
const checkpoint=(bytes,ledger,archive)=>({digest:sha(bytes),head:replay(ledger,archive).headHash,events:ledger.events.length});
const same=(a,b)=>a.digest===b.digest&&a.head===b.head&&a.events===b.events;
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
function saveAtomic(file,bytes){
 const tmp=file+"."+crypto.randomUUID()+".tmp";
 let fd;
 try{fd=fs.openSync(tmp,"wx",0o600);fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);}
 finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
function openStore(dir,archive){
 const file=path.join(dir,"ledger.json"),lock=file+".lock";
 function read(expected){
  const bytes=fs.readFileSync(file),ledger=JSON.parse(bytes.toString("utf8")),current=checkpoint(bytes,ledger,archive);
  fail(expected&&same(current,expected),"Checkpoint mismatch (stale or damaged ledger)");
  return {ledger,checkpoint:current};
 }
 function commit(expected,actions){
  // Same-directory exclusive lock; fail closed on abandoned lock. No auto-break.
  const fd=fs.openSync(lock,"wx",0o600);
  try{
   const current=read(expected);
   let next=current.ledger;
   for(const action of actions)next=append(next,archive,action);
   const bytes=encode(next),nextCheckpoint=checkpoint(bytes,next,archive);
   if(!same(nextCheckpoint,current.checkpoint))saveAtomic(file,bytes);
   return read(nextCheckpoint);
  }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
 }
 return {file,lock,read,commit};
}
function withStore(archive,fn){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"diamante-alias-qa-"));
 try{
  const store=openStore(dir,archive),ledger=emptyLedger(),bytes=encode(ledger),start=checkpoint(bytes,ledger,archive);
  saveAtomic(store.file,bytes);
  return fn(store,start,dir);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function checks(store,start,dir,archive,actions){
 const first=store.commit(start,actions);
 const restarted=openStore(dir,archive).read(first.checkpoint);
 assert.deepEqual(restarted,first);
 assert.equal(replay(restarted.ledger,archive).entries.length,actions.length);
 assert.equal(approvedAliases(restarted.ledger,archive).length,0);
 const repeated=store.commit(first.checkpoint,actions);
 assert.deepEqual(repeated,first);
 assert.throws(()=>store.commit(start,actions),/Checkpoint mismatch/);
 fs.writeFileSync(store.lock,"another writer",{flag:"wx"});
 try{assert.throws(()=>store.commit(first.checkpoint,actions),{code:"EEXIST"});}
 finally{fs.unlinkSync(store.lock);}
 assert.deepEqual(store.read(first.checkpoint),first);
 // Batch rollback: the second action is invalid; no partial batch reaches disk.
 assert.throws(()=>store.commit(first.checkpoint,[actions[0],{...actions[0],actionId:"bad",proposal:{...actions[0].proposal,player:"invalid"}}]),/identity/);
 assert.deepEqual(store.read(first.checkpoint),first);
 const goodBytes=fs.readFileSync(store.file);
 try{
  fs.writeFileSync(store.file,"{broken");
  assert.throws(()=>store.read(first.checkpoint),SyntaxError);
  fs.writeFileSync(store.file,encode(emptyLedger()));
  assert.throws(()=>store.read(first.checkpoint),/Checkpoint mismatch/);
  const changed=JSON.parse(goodBytes);changed.events[0].action.reason="altered";
  fs.writeFileSync(store.file,encode(changed));
  assert.throws(()=>store.read(first.checkpoint),/integrity/);
 }finally{saveAtomic(store.file,goodBytes);}
 assert.deepEqual(store.read(first.checkpoint),first);
 return first;
}
function fixture(){
 const d="2026-09-08",name="Fixture Player",at="2026-12-05T12:00:00.000Z",archive={clubs:{"109":[{key:"1-"+d,date:d,label:"Asignación",description:"Movimiento de prueba",player:name}]}};
 const proposal={kind:"proposed-alias",clubId:109,canonicalKey:"1-"+d,alternateKey:"2-"+d,canonicalId:1,alternateId:2,player:name,date:d,label:"Asignación",evidence:{date:d,sourceDate:d,effectiveDate:d,typeCode:"ASG",typeDesc:"Assigned",description:"Fixture assignment",person:{id:123,name},fromTeam:{id:109,name:"Arizona"},toTeam:{id:2310,name:"Reno"}},metadataPatch:{}};
 const origin={sourceCommit:"a".repeat(40),archiveBlob:"b".repeat(40),reportSHA256:"c".repeat(64),reference:"fixture/qa",observedAt:at,coverage:"complete"};
 const action={type:"propose",actionId:"fixture-p",actor:"fixture",at,reason:"Fixture only",proposal,origin};
 const original=JSON.stringify(archive);
 withStore(archive,(store,start,dir)=>{
  const first=checks(store,start,dir,archive,[action]),entry=replay(first.ledger,archive).entries[0];
  const approve={type:"approve",actionId:"fixture-a",actor:"fixture-reviewer",at,reason:"Synthetic approval only",entryId:entry.entryId,evidenceHash:entry.evidenceHash};
  const active=store.commit(first.checkpoint,[approve]);assert.equal(approvedAliases(active.ledger,archive).length,1);
  const revoked=store.commit(active.checkpoint,[{...approve,type:"revoke",actionId:"fixture-r",reason:"Synthetic revocation"}]);
  assert.equal(approvedAliases(revoked.ledger,archive).length,0);
  assert.equal(replay(revoked.ledger,archive).entries[0].evidenceHash,entry.evidenceHash);
  assert.equal(openStore(dir,archive).read(revoked.checkpoint).ledger.events.length,3);
  assert.throws(()=>store.commit(active.checkpoint,[approve]),/Checkpoint mismatch/);
 });
 assert.equal(JSON.stringify(archive),original);
 console.log("MLB alias persistence QA: synthetic restart, CAS, lock, rollback, corruption, revoke OK");
}
const PIN={sourceCommit:"1d902ac0e6c9bbfb5d23936adaba0f350db19ddf",archiveBlob:"4d38150e7e22deeae6ec71607653626d434c436b",snapshotBlob:"0a0c69252e3fd0b5240213e3c3a3a4380259930b",reportSHA256:"f2351380f51c66cf2f91979583229166dfcfd956a9273c6cad0775546bce5f02",observedAt:"2026-12-05T08:58:23.070Z"};
function real(){
 // Explicit QA command only. Pinned archive + snapshot must match byte-for-byte.
 const root=path.join(__dirname,".."),qaPath="docs/audits/mlb-alias-qa-2026-12-05.json",archivePath="data/mlb-movement-archive.json";
 const bytes=fs.readFileSync(path.join(root,archivePath)),snap=fs.readFileSync(path.join(root,qaPath));
 fail(gitBlob(bytes)===PIN.archiveBlob,"Archive differs from pinned QA base; do not import");
 fail(gitBlob(snap)===PIN.snapshotBlob,"QA snapshot differs from trusted blob");
 const archive=JSON.parse(bytes),qa=JSON.parse(snap);
 fail(qa.sourceCommit===PIN.sourceCommit&&qa.archiveBlob===PIN.archiveBlob&&qa.sourceReportSHA256===PIN.reportSHA256,"Unexpected QA provenance");
 fail(qa.coverage===30&&qa.errors.length===0&&qa.totals.proposed===18&&qa.totals.review===1&&qa.proposals.length===18&&qa.review.length===1&&qa.review[0].clubId===108&&qa.review[0].reason==="incomplete-raw-coverage","Unexpected QA coverage");
 fail(Object.values(archive.clubs).reduce((n,v)=>n+v.length,0)===2770,"Unexpected archive count");
 fail(qa.proposals.every(p=>p.kind==="proposed-alias"&&p.clubId!==108&&p.canonicalId!==941367&&Object.keys(p.metadataPatch).length===0),"Unexpected candidate");
 const origin={sourceCommit:PIN.sourceCommit,archiveBlob:PIN.archiveBlob,reportSHA256:PIN.reportSHA256,reference:qaPath+"@"+PIN.snapshotBlob,observedAt:PIN.observedAt,coverage:"complete"};
 const actions=qa.proposals.map(p=>({type:"propose",actionId:"qa-20261205:"+p.clubId+":"+p.canonicalId+":"+p.alternateId,actor:"qa-import-simulation",at:PIN.observedAt,reason:"Pinned QA proposal; no operational approval",proposal:p,origin}));
 const original=JSON.stringify(archive);
 const result=withStore(archive,(store,start,dir)=>{
  const first=checks(store,start,dir,archive,actions),entries=replay(first.ledger,archive).entries;
  assert.equal(entries.length,18);assert.ok(entries.every(e=>e.status==="proposed"));
  // Explicit fail-closed policy if later capture has already inserted alternate ID.
  const conflict=JSON.parse(original),p=actions[0].proposal,rows=conflict.clubs[p.clubId],canonical=rows.find(r=>r.key===p.canonicalKey);
  rows.push({...canonical,key:p.alternateKey});
  assert.throws(()=>openStore(dir,conflict).read(first.checkpoint),/Alternate already exists/);
  assert.deepEqual(store.read(first.checkpoint),first);
  return {proposed:entries.length,approved:0,events:first.ledger.events.length,duplicateEvents:0,checkpoint:first.checkpoint,archiveBlob:PIN.archiveBlob,snapshotBlob:PIN.snapshotBlob,reviewExcluded:1,expiredExcluded:1,mode:"temporary QA only"};
 });
 assert.equal(JSON.stringify(archive),original);assert.equal(gitBlob(fs.readFileSync(path.join(root,archivePath))),PIN.archiveBlob);
 console.log(JSON.stringify(result));
}
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==="--self-test")fixture();
 else if(process.argv.length===3&&process.argv[2]==="--qa-pinned")real();
 else{console.error("QA only: --self-test or --qa-pinned");process.exitCode=1;}
}
