#!/usr/bin/env bash
# Daily shadow QA candidate. No scheduler, publication or notification.
set -euo pipefail
umask 077
BASE="$HOME/servidor/diamante-mx"
NODE="$BASE/runtime/node-v24.23.0-linux-x64/bin/node"
PIN="6a8b838c5438228e3920b392989e3c6f499ec3cd"
BLOB="52c83fc8f1648bdd92a6d76982c92b9896fa3075"
[[ $# -ge 2 ]] || { echo "usage: $0 LAB --daily-preflight APPROVED_HEAD HOST | LAB --daily-capture APPROVED_HEAD HOST" >&2; exit 64; }
LAB="$1"; MODE="$2"; shift 2
case "$MODE" in
  --daily-capture|--daily-preflight) [[ $# -eq 2 && "$1" =~ ^[a-f0-9]{40}$ && "$2" =~ ^[a-z0-9-]+\.vercel\.app$ ]] || exit 64 ;;
  *) exit 64 ;;
esac
[[ -x "$NODE" && "$("$NODE" --version)" == "v24.23.0" ]] || exit 65
command -v flock >/dev/null
cd "$LAB"
[[ "$(git rev-parse HEAD)" == "$PIN" && -z "$(git status --porcelain)" ]] || { echo "Checkout not clean or not pinned" >&2; exit 65; }
[[ "$(git hash-object data/lmp-movement-archive.json)" == "$BLOB" ]] || exit 65
RUNROOT="$BASE/runs"
mkdir -p -m 700 "$RUNROOT"
[[ ! -L "$RUNROOT" && "$(realpath "$RUNROOT")" == "$RUNROOT" && "$(stat -c %a "$RUNROOT")" == 700 ]] || exit 65
exec 9>"$RUNROOT/.shadow.lock"
flock -n 9 || { echo "Another shadow run is active" >&2; exit 75; }
# Guard and capture share the existing lock. Recovery stays offline.
if [[ "$MODE" != --recover ]]; then
  APPROVED="$1"
  HOST="$2"
  block() { echo "GATE BLOCKED: $1" >&2; exit 65; }
  remote_url=$(git remote get-url origin) || block "origin unavailable"
  case "$remote_url" in
    https://github.com/raysanchezcanto-max/Diamante-mx|https://github.com/raysanchezcanto-max/Diamante-mx.git|git@github.com:raysanchezcanto-max/Diamante-mx.git|ssh://git@github.com/raysanchezcanto-max/Diamante-mx.git) ;;
    *) block "unexpected origin" ;;
  esac
  remote_line=$(GIT_TERMINAL_PROMPT=0 timeout 30s git ls-remote --exit-code origin refs/heads/main) || block "remote HEAD unavailable"
  [[ "$remote_line" == "$APPROVED"$'\t'refs/heads/main ]] || block "remote HEAD not approved"
  local_head=$(git rev-parse HEAD) || block "local HEAD unavailable"
  local_status=$(git status --porcelain --untracked-files=all --ignored=matching) || block "local status unavailable"
  [[ "$local_head" == "$PIN" && -z "$local_status" ]] || block "local checkout not clean or pinned"
  local_blob=$(git hash-object data/lmp-movement-archive.json) || block "archive hash unavailable"
  [[ "$local_blob" == "$BLOB" ]] || block "archive drift"
  reader="$BASE/bin/lenovo-lmp-status-consumer-qa.cjs"
  [[ -f "$reader" && ! -L "$reader" ]] || block "reader missing or symlink"
  reader_blob=$(git hash-object "$reader") || block "reader hash unavailable"
  [[ "$reader_blob" == "8e94b983955d0903c012acefc610cb9738986921" ]] || block "reader drift"
  echo "GATE APPROVED: $APPROVED"
  LINK="$BASE/bin/lenovo-lmp-daily-run-link-identity-qa.cjs"
  [[ -f "$LINK" && ! -L "$LINK" ]] || block "daily link missing"
  [[ "$(git hash-object "$LINK")" == "fbf16c5376ba013cb32e33ad76392c18e8b5d9ee" ]] || block "daily link drift"
  GUARD="$BASE/bin/lenovo-lmp-source-guard-qa.cjs"
  [[ -f "$GUARD" && ! -L "$GUARD" && "$(git hash-object "$GUARD")" == "0fe3332853f53f02f7f5516efc435a5d2ca87fd9" ]] || block "source guard drift"
  "$NODE" "$LINK" --preflight
  "$NODE" - "$APPROVED" "$HOST" <<'NODE'
const assert=require("node:assert/strict");
const [head,host]=process.argv.slice(2);
(async()=>{
 const r=await fetch("https://diamante-mx.vercel.app/api/history/lmp/aguilas",{method:"HEAD",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,200);
 assert.equal(r.headers.get("x-diamante-commit"),head);
 assert.equal(r.headers.get("x-diamante-deployment"),host);
 assert.equal(await r.text(),"");
 console.log("SOURCE PREFLIGHT: OK");
})().catch(e=>{console.error("SOURCE PREFLIGHT BLOCKED: "+e.message);process.exitCode=65;});
NODE
  if [[ "$MODE" == --daily-preflight ]]; then
    echo "DAILY PREFLIGHT ONLY: no capture, no reservation"
    exit 0
  fi
fi
export TMPDIR="$RUNROOT"
RESERVATION=$("$NODE" "$LINK" --reserve "$APPROVED" "$HOST")
read -r DAY TOKEN RUNNAME EXTRA <<< "$RESERVATION"
[[ "$DAY" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && "$TOKEN" =~ ^[a-f0-9-]{36}$ && "$RUNNAME" =~ ^diamante-lmp-shadow-[a-f0-9]{32}$ && -z "$EXTRA" ]] || exit 65
RUN="$RUNROOT/$RUNNAME"
mkdir -m 700 "$RUN"
LOG="$RUN/source-identity.jsonl"
(set -o noclobber; : > "$LOG")
MODE=--capture
# Reservation remains blocked if any later step fails or is interrupted.
echo "RUN: $RUN"
STATE="$RUN/state.sqlite"
PORTABLE=scripts/lmp-portable-checkpoint-qa.cjs
SUPERVISOR=scripts/lmp-shadow-supervised-qa.cjs
{
  # Explicit fresh QA only. Pinned historical baseline, not a live publication service.
  for i in $(seq 1 8); do
    action=--resume
    [[ "$i" != 1 ]] || action=--start
    DIAMANTE_SOURCE_GUARD=1 DIAMANTE_EXPECTED_HEAD="$APPROVED" DIAMANTE_EXPECTED_HOST="$HOST" DIAMANTE_SOURCE_LOG="$LOG" NODE_OPTIONS="--require=$GUARD" \
    "$NODE" "$SUPERVISOR" "$action" "$STATE" 4 >"$RUN/batch-$i.json" 2>"$RUN/batch-$i.log"
    if grep -q '"kind":"identity-rejected"' "$LOG"; then
      echo "SOURCE DRIFT: reservation remains blocked" >&2
      exit 65
    fi
    decision=$("$NODE" -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(x.coverage===x.total||x.called.length===0?"stop":"continue")' "$RUN/batch-$i.json")
    [[ "$decision" != stop ]] || break
  done
  "$NODE" "$PORTABLE" --export "$STATE" "$RUN/checkpoint.json" >"$RUN/export.json" 2>"$RUN/export.log"
}
"$NODE" "$PORTABLE" --report "$STATE" >"$RUN/report.json" 2>"$RUN/report.log"
[[ "$(git rev-parse HEAD)" == "$PIN" && "$(git hash-object data/lmp-movement-archive.json)" == "$BLOB" && -z "$(git status --porcelain)" ]] || exit 65
(cd "$RUN"; sha256sum checkpoint.json report.json > SHA256SUMS; sha256sum -c SHA256SUMS)
rc=0
"$NODE" - "$RUN" "$MODE" "$PIN" "$BLOB" <<'NODE' || rc=$?
const fs=require("fs"),path=require("path"),[dir,mode,head,blob]=process.argv.slice(2);
const report=JSON.parse(fs.readFileSync(path.join(dir,"report.json")));
if(report.head!==head||report.blob!==blob||report.operational!==false||report.publicationAllowed!==false||report.archiveWritten!==false||report.fixture!==false||report.replayOnly!==false||report.total!==10||report.coverage<0||report.coverage>10||!Number.isInteger(report.coverage)||!Array.isArray(report.attempts)||report.attempts.length!==10)throw Error("Unexpected report");
const batches=fs.readdirSync(dir).filter(n=>/^batch-\d+\.json$/.test(n)).map(n=>JSON.parse(fs.readFileSync(path.join(dir,n))));
const calls=batches.flatMap(b=>b.called);
const complete=report.coverage===10&&report.decision==="no-change";
const status={schema:1,mode:"shadow-qa",freshCapture:mode==="--capture",observedAt:new Date().toISOString(),status:complete?"verified-no-change":"review-required",operational:false,publicationAllowed:false,archiveWritten:false,coverage:report.coverage,total:10,received:report.received,decision:report.decision,head,blob,planDigest:report.planDigest,attempts:report.attempts,supervisedAttempts:calls.length};
const file=path.join(dir,"status.json");const fd=fs.openSync(file,"wx",0o600);try{fs.writeFileSync(fd,JSON.stringify(status,null,2)+"\n");fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
console.log(JSON.stringify(status));
if(!complete)process.exitCode=2;
NODE
[[ "$rc" == 0 || "$rc" == 2 ]] || exit "$rc"
# Detect main drift again before settling. This is not a remote lease.
remote_after=$(GIT_TERMINAL_PROMPT=0 timeout 30s git ls-remote --exit-code origin refs/heads/main)
[[ "$remote_after" == "$APPROVED"$'\t'refs/heads/main ]] || { echo "REMOTE DRIFT: reservation remains blocked" >&2; exit 65; }
"$NODE" "$LINK" --finish "$DAY" "$TOKEN" "$RUNNAME"
echo "=== DAILY SHADOW QA COMPLETADO ==="
