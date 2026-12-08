"use strict";
// Read-only retention inventory. No deletion, migration, or capture.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const BASE=path.join(os.homedir(),"servidor/diamante-mx");
const ROOT=path.join(BASE,"runs"),DAILY=path.join(BASE,"daily-qa");
const DAYS=30,MIN_KEEP=10;
function privateDir(d){assert.equal(fs.realpathSync(d),d);const s=fs.statSync(d);assert.ok(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0,"unsafe directory");}
function exists(d){try{fs.lstatSync(d);return true;}catch(e){if(e.code==="ENOENT")return false;throw e;}}
function main(){
 assert.equal(process.argv.length,2);
 privateDir(ROOT);
 const file=path.join(DAILY,"daily.sqlite");
 let links=[],ledgerPresent=false;
 if(exists(DAILY)){
  privateDir(DAILY);
  if(exists(file)){
   const s=fs.lstatSync(file);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0);
   const db=new DatabaseSync(file,{readOnly:true});
   try{links=db.prepare("SELECT l.run,l.day,l.digest,r.state,r.finished FROM links l LEFT JOIN runs r ON r.day=l.day AND r.token=l.token").all();ledgerPresent=true;}finally{db.close();}
  }
 }
 const byRun=new Map(links.map(r=>[r.run,r]));
 const dirs=fs.readdirSync(ROOT,{withFileTypes:true}).filter(e=>e.name.startsWith("diamante-lmp-shadow-"));
 const inventory=dirs.map(e=>{
  const d=path.join(ROOT,e.name),link=byRun.get(e.name);
  if(!e.isDirectory()||e.isSymbolicLink())return {run:e.name,state:"unsafe",action:"keep"};
  privateDir(d);
  if(!link)return {run:e.name,state:"legacy-or-unlinked",action:"keep"};
  if(link.state!=="verified-qa"||!link.digest||!Number.isFinite(Date.parse(link.finished)))return {run:e.name,state:link.state??"unresolved",action:"keep"};
  return {run:e.name,state:link.state,finished:link.finished,action:"keep"};
 });
 const verified=inventory.filter(x=>x.state==="verified-qa"&&x.finished).sort((a,b)=>b.finished.localeCompare(a.finished));
 const threshold=Date.now()-DAYS*86400000;
 for(const x of verified.slice(MIN_KEEP))if(Date.parse(x.finished)<threshold)x.action="review-for-archival";
 const missing=links.filter(l=>!inventory.some(x=>x.run===l.run)).map(l=>({run:l.run,state:l.state??"unresolved"}));
 console.log(JSON.stringify({mode:"retention-plan-qa",policy:{days:DAYS,minVerifiedRuns:MIN_KEEP,legacyAndUnresolved:"keep",checkpoints:"keep",ledger:"keep",automaticDeletion:false},ledgerPresent,totalRuns:inventory.length,kept:inventory.filter(x=>x.action==="keep").length,reviewForArchival:inventory.filter(x=>x.action==="review-for-archival").length,missingLinkedRuns:missing,inventory,filesDeleted:0,operational:false,publicationAllowed:false,networkQueries:0},null,2));
}
try{main();}catch(e){console.error("RETENTION PLAN BLOCKED: "+e.message);process.exitCode=1;}
