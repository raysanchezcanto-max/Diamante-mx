"use strict";
// Pure, versioned alias ledger. No filesystem, network, capture or rendering integration.
// An explicit approval event is not authentication; caller authorization is a future boundary.
const {createHash}=require("node:crypto");
const {officialKey}=require("./audit-mlb-history-reconciliation.cjs");
const CLUBS=new Set([108,109,110,111,112,113,114,115,116,117,118,119,120,121,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,158]);
const META=["tradeDirection","tradeCounterpart","tradeConsiderations"];
const text=v=>typeof v==="string"&&v.trim().length>0;
const pos=v=>Number.isSafeInteger(v)&&v>0;
const hex=(v,n)=>typeof v==="string"&&v.length===n&&/^[0-9a-f]+$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const stamp=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const check=(condition,message)=>{if(!condition)throw Error(message);};
function plain(v){return v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;}
function stable(v){
 if(v===null||typeof v==="string"||typeof v==="boolean"||(typeof v==="number"&&Number.isFinite(v)))return v;
 if(Array.isArray(v))return v.map(stable);
 check(plain(v),"Non-JSON ledger value");
 return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));
}
const json=v=>JSON.stringify(stable(v));
const hash=v=>createHash("sha256").update(json(v)).digest("hex");
const copy=v=>JSON.parse(json(v));
const equal=(a,b)=>json(a)===json(b);
const emptyLedger=()=>({version:1,events:[]});
function keyId(key){const m=typeof key==="string"&&key.match(/^([1-9]\d*)-(\d{4}-\d{2}-\d{2})(?:\|.+)?$/);return m&&pos(Number(m[1]))&&date(m[2])?Number(m[1]):null;}
function core(row){check(officialKey(row)&&text(row.player)&&text(row.description)&&text(row.label)&&date(row.date),"Invalid archive identity");return {key:row.key,date:row.date,label:row.label,description:row.description,player:row.player};}
function validTeam(t){return t===null||(plain(t)&&pos(t.id)&&text(t.name));}
function validateProposal(p,archive){
 check(plain(p)&&p.kind==="proposed-alias"&&CLUBS.has(p.clubId),"Invalid proposal club or kind");
 check(pos(p.canonicalId)&&pos(p.alternateId)&&p.canonicalId!==p.alternateId&&keyId(p.canonicalKey)===p.canonicalId&&keyId(p.alternateKey)===p.alternateId,"Invalid alias keys");
 check(text(p.player)&&text(p.label)&&date(p.date),"Invalid named identity");
 const rows=archive?.clubs?.[String(p.clubId)];
 check(Array.isArray(rows),"Missing canonical club archive");
 const old=rows.filter(r=>r.key===p.canonicalKey);
 check(old.length===1&&rows.filter(r=>keyId(r.key)===p.canonicalId).length===1,"Missing or ambiguous canonical row");
 check(!rows.some(r=>keyId(r.key)===p.alternateId),"Alternate already exists in archive");
 const c=core(old[0]);
 check(c.date===p.date&&c.player===p.player&&c.label===p.label,"Canonical identity mismatch");
 const alt={...c,key:p.alternateKey};
 check(officialKey(alt)&&keyId(alt.key)===p.alternateId,"Alternate key identity mismatch");
 const e=p.evidence;
 check(plain(e)&&e.date===p.date&&date(e.sourceDate)&&date(e.effectiveDate)&&text(e.typeCode)&&text(e.typeDesc)&&text(e.description)&&plain(e.person)&&pos(e.person.id)&&e.person.name===p.player&&validTeam(e.fromTeam)&&validTeam(e.toTeam)&&(e.fromTeam?.id===p.clubId||e.toTeam?.id===p.clubId),"Invalid raw evidence");
 check(plain(p.metadataPatch)&&Object.keys(p.metadataPatch).every(k=>META.includes(k)&&p.metadataPatch[k]!=null),"Invalid metadata patch");
 // A proposal may retain a previously missing metadata value; never overwrite a conflict.
 for(const k of Object.keys(p.metadataPatch))check(old[0][k]==null||equal(old[0][k],p.metadataPatch[k]),"Metadata conflict");
 return hash(c);
}
function validateOrigin(o){
 check(plain(o)&&hex(o.sourceCommit,40)&&hex(o.archiveBlob,40)&&hex(o.reportSHA256,64)&&text(o.reference)&&stamp(o.observedAt)&&o.coverage==="complete","Invalid or incomplete evidence provenance");
}
function replay(ledger,archive){
 check(plain(ledger)&&ledger.version===1&&Array.isArray(ledger.events),"Invalid ledger schema");
 const entries=new Map(),actions=new Set(),reserved=new Map();let previous=null;
 for(const [index,event] of ledger.events.entries()){
  check(plain(event)&&event.seq===index+1&&event.previousHash===previous&&hex(event.hash,64),"Broken ledger sequence");
  const {hash:stored,...body}=event;check(hash(body)===stored,"Ledger integrity mismatch");
  const a=event.action;check(plain(a)&&text(a.actionId)&&text(a.actor)&&stamp(a.at)&&text(a.reason)&&!actions.has(a.actionId),"Invalid or duplicate action");
  actions.add(a.actionId);
  if(a.type==="propose"){
   const p=a.proposal;validateOrigin(a.origin);check(a.origin.observedAt<=a.at,"Evidence observed after proposal");
   const canonicalHash=validateProposal(p,archive);
   check(event.canonicalHash===canonicalHash,"Canonical archive identity changed");
   const key=p.clubId+":"+p.canonicalKey+":"+p.alternateKey+":"+p.evidence.person.id;
   check(event.entryId===hash(key)&&!entries.has(event.entryId),"Duplicate proposal identity");
   for(const id of [p.canonicalId,p.alternateId]){
    const k=p.clubId+":"+id;check(!reserved.has(k),"Alias collision or chain");reserved.set(k,event.entryId);
   }
   entries.set(event.entryId,{entryId:event.entryId,status:"proposed",proposal:copy(p),origin:copy(a.origin),canonicalHash,evidenceHash:hash(p.evidence),lastAt:a.at,events:[stored]});
  }else if(a.type==="approve"||a.type==="revoke"){
   const e=entries.get(a.entryId);check(e&&event.entryId===a.entryId&&event.canonicalHash===e.canonicalHash,"Unknown transition identity");
   check(a.at>=e.lastAt&&a.evidenceHash===e.evidenceHash,"Transition evidence or chronology mismatch");
   check(a.type==="approve"?e.status==="proposed":e.status==="approved","Invalid status transition");
   e.status=a.type==="approve"?"approved":"revoked";e.lastAt=a.at;e.events.push(stored);
  }else throw Error("Unknown action type");
  previous=stored;
 }
 return {entries:Array.from(entries.values()),headHash:previous};
}
function append(ledger,archive,action){
 const state=replay(ledger,archive);check(plain(action)&&text(action.actionId)&&text(action.actor)&&stamp(action.at)&&text(action.reason),"Invalid action");
 const prior=ledger.events.find(e=>e.action.actionId===action.actionId);
 if(prior){check(equal(prior.action,action),"Action ID reused with different payload");return copy(ledger);}
 let entryId,canonicalHash;
 if(action.type==="propose"){
  const p=action.proposal;validateOrigin(action.origin);canonicalHash=validateProposal(p,archive);
  entryId=hash(p.clubId+":"+p.canonicalKey+":"+p.alternateKey+":"+p.evidence.person.id);
 }else if(action.type==="approve"||action.type==="revoke"){
  const e=state.entries.find(e=>e.entryId===action.entryId);check(e,"Unknown alias entry");entryId=e.entryId;canonicalHash=e.canonicalHash;
 }else throw Error("Unknown action type");
 const body={seq:ledger.events.length+1,previousHash:state.headHash,entryId,canonicalHash,action:copy(action)};
 const next={version:1,events:[...copy(ledger.events),{...body,hash:hash(body)}]};
 replay(next,archive);return next;
}
function approvedAliases(ledger,archive){
 return replay(ledger,archive).entries.filter(e=>e.status==="approved").map(e=>({clubId:e.proposal.clubId,canonicalKey:e.proposal.canonicalKey,alternateKey:e.proposal.alternateKey,personId:e.proposal.evidence.person.id,evidenceHash:e.evidenceHash}));
}
function selfTest(){
 const assert=require("node:assert/strict"),d="2026-09-08",name="Fixture Player",at="2026-12-05T12:00:00.000Z";
 const row=(id,extra={})=>({key:id+"-"+d,date:d,label:"Asignación",description:"Movimiento de prueba",player:name,...extra});
 const p={kind:"proposed-alias",clubId:109,canonicalKey:"1-"+d,alternateKey:"2-"+d,canonicalId:1,alternateId:2,player:name,date:d,label:"Asignación",evidence:{date:d,sourceDate:d,effectiveDate:d,typeCode:"ASG",typeDesc:"Assigned",description:"Fixture assignment",person:{id:123,name},fromTeam:{id:109,name:"Arizona"},toTeam:{id:2310,name:"Reno"}},metadataPatch:{}};
 const archive={clubs:{"109":[row(1),row(3)],"110":[row(1)]}};
 const origin={sourceCommit:"a".repeat(40),archiveBlob:"b".repeat(40),reportSHA256:"c".repeat(64),reference:"fixture/qa",observedAt:at,coverage:"complete"};
 const a={type:"propose",actionId:"p1",actor:"fixture",at,reason:"Synthetic evidence",proposal:p,origin};
 const before=json(archive),start=emptyLedger(),l1=append(start,archive,a),e=replay(l1,archive).entries[0];
 assert.equal(e.status,"proposed");assert.equal(approvedAliases(l1,archive).length,0);assert.deepEqual(append(l1,archive,a),l1);
 assert.deepEqual(append(start,archive,a),l1);assert.equal(start.events.length,0);
 const approve={type:"approve",actionId:"a1",actor:"reviewer",at,reason:"Explicit fixture approval",entryId:e.entryId,evidenceHash:e.evidenceHash};
 const l2=append(l1,archive,approve);assert.equal(approvedAliases(l2,archive).length,1);assert.deepEqual(append(l2,archive,approve),l2);
 const revoke={...approve,type:"revoke",actionId:"r1",reason:"Fixture reversal"};
 const l3=append(l2,archive,revoke);assert.equal(approvedAliases(l3,archive).length,0);assert.equal(replay(l3,archive).entries[0].status,"revoked");assert.equal(l3.events.length,3);assert.deepEqual(append(l3,archive,revoke),l3);
 assert.equal(json(archive),before);assert.equal(replay(l3,archive).entries[0].evidenceHash,e.evidenceHash);
 assert.deepEqual(append(emptyLedger(),archive,JSON.parse(JSON.stringify(a))),l1);
 assert.throws(()=>append(l1,archive,{...a,reason:"different"}),/reused/);
 assert.throws(()=>append(l3,archive,{...approve,actionId:"a2"}),/Invalid status/);
 assert.throws(()=>append(l1,archive,revoke),/Invalid status/);
 assert.throws(()=>append(l1,archive,{...approve,evidenceHash:"d".repeat(64)}),/evidence/);
 assert.throws(()=>append(l1,archive,{...approve,at:"2026-12-04T12:00:00.000Z"}),/chronology/);
 assert.throws(()=>append(start,archive,{...a,origin:{...origin,coverage:"partial"}}),/provenance/);
 assert.throws(()=>append(start,archive,{...a,proposal:{...p,player:"Different"}}),/identity/);
 assert.throws(()=>append(start,archive,{...a,proposal:{...p,alternateKey:"2-2026-09-09"}}),/identity/);
 assert.throws(()=>append(start,archive,{...a,proposal:{...p,evidence:{...p.evidence,person:null}}}),/evidence/);
 assert.throws(()=>append(start,{clubs:{"109":[row(1),row(2)]}},a),/already exists/);
 assert.throws(()=>append(start,{clubs:{"109":[]}},a),/canonical/);
 assert.throws(()=>append(start,{clubs:{"109":[row(1),row(1)]}},a),/ambiguous/);
 assert.throws(()=>append(l1,archive,{...a,actionId:"p2",proposal:{...p,canonicalKey:"3-"+d,canonicalId:3}}),/collision/);
 assert.throws(()=>append(l1,archive,{...a,actionId:"p3",proposal:{...p,alternateKey:"4-"+d,alternateId:4}}),/collision/);
 assert.throws(()=>append(l3,archive,{...a,actionId:"p4"}),/Duplicate/);
 const other={...p,clubId:110,evidence:{...p.evidence,fromTeam:{id:110,name:"Baltimore"}}};
 assert.equal(replay(append(l1,archive,{...a,actionId:"p5",proposal:other}),archive).entries.length,2);
 const tamper=copy(l2);tamper.events[0].action.proposal.evidence.description="tampered";assert.throws(()=>replay(tamper,archive),/integrity/);
 assert.throws(()=>replay(l2,{clubs:{"109":[row(1,{description:"changed"}),row(3)]}}),/identity changed/);
 // Evidence remains available after the external API window disappears: replay needs no live feed.
 assert.equal(approvedAliases(JSON.parse(JSON.stringify(l2)),archive).length,1);
 assert.equal(replay(l3,archive).entries[0].proposal.evidence.description,"Fixture assignment");
 console.log("MLB versioned alias ledger transitions and integrity: OK");
}
module.exports={emptyLedger,append,replay,approvedAliases};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();else{console.error("Pure module; only --self-test is executable");process.exitCode=1;}}
