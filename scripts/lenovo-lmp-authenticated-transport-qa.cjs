"use strict";
// QA only: local commit and Git dry-run. Never publishes, never persists a token.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const crypto=require("node:crypto"),{execFileSync}=require("node:child_process");
const APP=6128514,INSTALL=190740870,REPO="raysanchezcanto-max/Diamante-mx",URL="https://github.com/"+REPO+".git";
const BASE=path.join(os.homedir(),"servidor/diamante-mx"),FILE="data/lmp-movement-archive.json";
const BASE_BLOB="52c83fc8f1648bdd92a6d76982c92b9896fa3075",CANDIDATE_BLOB="7607e75abc5032f9680ab44fc25faf7a2a3ed29e";
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
function privateDir(dir){const s=fs.lstatSync(dir);assert.ok(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&fs.realpathSync(dir)===dir,"unsafe private directory");}
function readPrivate(file,max){const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);try{const s=fs.fstatSync(fd);assert.ok(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,"unsafe private file");return fs.readFileSync(fd);}finally{fs.closeSync(fd);}}
async function api(route,token,method="GET",body){
 const r=await fetch("https://api.github.com"+route,{method,redirect:"error",headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2026-03-10","User-Agent":"Diamante-MX-Lenovo","Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("GitHub API "+method+" HTTP "+r.status);
 return r.status===204?null:r.json();
}
function classify(e){
 const s=String(e.stderr??"")+" "+String(e.stdout??"");
 if(/authentication|could not read username|invalid credentials|terminal prompts disabled/i.test(s))return "authentication";
 if(/permission denied|403|write access|not authorized/i.test(s))return "permissions";
 if(/shallow|unshallow/i.test(s))return "shallow";
 if(/non-fast-forward|fetch first|stale info/i.test(s))return "remote-drift";
 if(/protected branch|repository rule|GH006|GH013/i.test(s))return "branch-rules";
 if(/timed out|could not resolve|failed to connect|SSL/i.test(s)||e.code==="ETIMEDOUT")return "network";
 return "other";
}
async function main(){
 process.umask(0o077);
 assert.equal(process.argv.length,3);const head=process.argv[2];assert.match(head,/^[a-f0-9]{40}$/);
 const matches=[];
 for(const d of fs.readdirSync(BASE,{withFileTypes:true})){
  if(!d.isDirectory()||!/^publication-plan-qa-[A-Za-z0-9]+$/.test(d.name))continue;
  const file=path.join(BASE,d.name,"candidate-lmp.json");
  if(!fs.existsSync(file))continue;
  const bytes=readPrivate(file,4194304);if(blob(bytes)===CANDIDATE_BLOB)matches.push(bytes);
 }
 assert.equal(matches.length,1,"expected exactly one verified proposal");
 console.log("PROPUESTA ORIGINAL: VERIFICADA");
 const keyfile=path.join(os.homedir(),".config/diamante-mx/github-app/private-key.pem");
 privateDir(path.dirname(keyfile));const key=crypto.createPrivateKey(readPrivate(keyfile,16384));assert.equal(key.asymmetricKeyType,"rsa");
 const now=Math.floor(Date.now()/1000),encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 const msg=encode({alg:"RS256",typ:"JWT"})+"."+encode({iat:now-60,exp:now+540,iss:String(APP)});
 const jwt=msg+"."+crypto.sign("RSA-SHA256",Buffer.from(msg),key).toString("base64url");
 const dir=fs.mkdtempSync(path.join(BASE,"auth-transport-qa-"));privateDir(dir);
 const helper=path.join(dir,"askpass.sh");
 fs.writeFileSync(helper,'#!/bin/sh\ncase "$1" in\n "Username for "*github.com*) printf "%s\\n" x-access-token ;;\n "Password for "*github.com*) printf "%s\\n" "$DIAMANTE_QA_TOKEN" ;;\n *) exit 1 ;;\nesac\n',{mode:0o700,flag:"wx"});
 let token,revoked=false;
 try{
  const t=await api("/app/installations/"+INSTALL+"/access_tokens",jwt,"POST",{repositories:["Diamante-mx"],permissions:{contents:"write",metadata:"read"}});
  token=t.token;assert.ok(typeof token==="string"&&token.length>0);assert.equal(t.permissions.contents,"write");assert.equal(t.permissions.metadata,"read");
  const env={PATH:process.env.PATH||"/usr/bin:/bin",HOME:dir,LC_ALL:"C",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_TERMINAL_PROMPT:"0",GIT_ASKPASS:helper,DIAMANTE_QA_TOKEN:token};
  const git=(args,timeout=30000,input)=>{try{return execFileSync("git",["-C",dir,"-c","credential.helper=","-c","http.followRedirects=false","-c","core.hooksPath=/dev/null",...args],{env,timeout,input,maxBuffer:4194304,stdio:["pipe","pipe","pipe"]}).toString().trim();}catch(e){throw Error("Git "+args[0]+" blocked: "+classify(e)+" (exit "+String(e.status??e.code??"unknown")+")");}};
  const remote=()=>git(["ls-remote","--exit-code",URL,"refs/heads/main"]).split(/\s+/)[0];
  assert.equal(remote(),head,"remote HEAD changed before test");
  git(["init","-q","--object-format=sha1"]);
  console.log("OBTENIENDO BASE DIRECTA DE GITHUB");
  git(["fetch","--no-tags","--no-recurse-submodules",URL,"refs/heads/main"],180000);
  assert.equal(git(["rev-parse","FETCH_HEAD"]),head,"remote HEAD drift during fetch");
  assert.equal(git(["rev-parse","--is-shallow-repository"]),"false");
  assert.equal(git(["rev-parse",head+":"+FILE]),BASE_BLOB,"archive changed");
  git(["read-tree",head]);
  const candidate=git(["hash-object","-w","--stdin"],30000,matches[0]);assert.equal(candidate,CANDIDATE_BLOB);
  git(["update-index","--cacheinfo","100644,"+candidate+","+FILE]);
  const tree=git(["write-tree"]);
  const next=git(["-c","user.name=Diamante QA","-c","user.email=qa@example.invalid","-c","commit.gpgSign=false","commit-tree",tree,"-p",head,"-m","QA ONLY - simulated publication"]);
  assert.equal(git(["rev-parse",next+"^"]),head);
  assert.equal(git(["diff-tree","--no-commit-id","--name-only","-r",head,next]),FILE);
  console.log("BASE COMPLETA Y COMMIT LOCAL: OK");
  console.log("ARCHIVOS MODIFICADOS: 1");
  assert.equal(remote(),head,"remote HEAD changed before dry-run");
  let failure;
  try{
   git(["push","--dry-run","--porcelain","--no-verify","--no-follow-tags","--recurse-submodules=no",URL,next+":refs/heads/main"],60000);
   console.log("DRY RUN AUTENTICADO: OK");
  }catch(e){failure=e;}
  assert.equal(remote(),head,"remote HEAD changed during test; review required");
  console.log("GITHUB MAIN: INTACTO");
  if(failure)throw failure;
 }finally{
  try{
   if(token){await api("/installation/token",token,"DELETE");revoked=true;console.log("TOKEN DE PRUEBA: REVOCADO");}
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
 }
 assert.ok(revoked);
 console.log("PUBLICACION REAL: NO");
 console.log("=== FIN TRANSPORTE AUTENTICADO QA ===");
}
main().catch(e=>{console.error("TRANSPORTE QA BLOQUEADO:",e.message);process.exitCode=1;});
