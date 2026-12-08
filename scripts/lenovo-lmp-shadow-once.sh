#!/usr/bin/env bash
# Explicit one-shot Lenovo shadow laboratory. Never installs services or publishes data.
set -euo pipefail
umask 077
BASE="$HOME/servidor/diamante-mx"
NODE="$BASE/runtime/node-v24.23.0-linux-x64/bin/node"
PIN="6a8b838c5438228e3920b392989e3c6f499ec3cd"
BLOB="52c83fc8f1648bdd92a6d76982c92b9896fa3075"
[[ $# -ge 2 ]] || { echo "usage: $0 LAB --recover BACKUP SHA256 | LAB --capture APPROVED_HEAD | LAB --gate-check APPROVED_HEAD" >&2; exit 64; }
LAB="$1"; MODE="$2"; shift 2
case "$MODE" in
  --recover) [[ $# -eq 2 && "$2" =~ ^[a-f0-9]{64}$ ]] || exit 64 ;;
  --capture|--gate-check) [[ $# -eq 1 && "$1" =~ ^[a-f0-9]{40}$ ]] || exit 64 ;;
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
# The guard and any subsequent capture share this existing lock. Recovery stays offline.
if [[ "$MODE" != --recover ]]; then
  APPROVED="$1"
  block() { echo "GATE BLOCKED: $1" >&2; exit 65; }
  remote_url=$(git remote get-url origin) || block "origin unavailable"
  case "$remote_url" in
    https://github.com/raysanchezcanto-max/Diamante-mx|https://github.com/raysanchezcanto-max/Diamante-mx.git|git@github.com:raysanchezcanto-max/Diamante-mx.git|ssh://git@github.com/raysanchezcanto-max/Diamante-mx.git) ;;
    *) block "unexpected origin" ;;
  esac
  remote_line=$(GIT_TERMINAL_PROMPT=0 timeout 30s git ls-remote --exit-code origin refs/heads/main) || block "remote HEAD unavailable"
  [[ "$remote_line" == "$APPROVED""$RUNROOT"
RUN=$(mktemp -d "$RUNROOT/diamante-lmp-shadow-XXXXXX")
echo "RUN: $RUN"
STATE="$RUN/state.sqlite"
PORTABLE=scripts/lmp-portable-checkpoint-qa.cjs
SUPERVISOR=scripts/lmp-shadow-supervised-qa.cjs
if [[ "$MODE" == --recover ]]; then
  BACKUP="$1"; DIGEST="$2"
  [[ -f "$BACKUP/checkpoint.json" && ! -L "$BACKUP/checkpoint.json" ]] || exit 65
  install -m 600 "$BACKUP/checkpoint.json" "$RUN/checkpoint.json"
  [[ "$(sha256sum "$RUN/checkpoint.json" | cut -d' ' -f1)" == "$DIGEST" ]] || exit 65
  "$NODE" "$PORTABLE" --import "$STATE" "$RUN/checkpoint.json" "$DIGEST" >"$RUN/import.json" 2>"$RUN/import.log"
else
  # Explicit fresh QA only. Pinned historical baseline, not a live publication service.
  for i in $(seq 1 8); do
    action=--resume
    [[ "$i" != 1 ]] || action=--start
    "$NODE" "$SUPERVISOR" "$action" "$STATE" 4 >"$RUN/batch-$i.json" 2>"$RUN/batch-$i.log"
    decision=$("$NODE" -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(x.coverage===x.total||x.called.length===0?"stop":"continue")' "$RUN/batch-$i.json")
    [[ "$decision" != stop ]] || break
  done
  "$NODE" "$PORTABLE" --export "$STATE" "$RUN/checkpoint.json" >"$RUN/export.json" 2>"$RUN/export.log"
fi
"$NODE" "$PORTABLE" --report "$STATE" >"$RUN/report.json" 2>"$RUN/report.log"
[[ "$(git rev-parse HEAD)" == "$PIN" && "$(git hash-object data/lmp-movement-archive.json)" == "$BLOB" && -z "$(git status --porcelain)" ]] || exit 65
(cd "$RUN"; sha256sum checkpoint.json report.json > SHA256SUMS; sha256sum -c SHA256SUMS)
"$NODE" - "$RUN" "$MODE" "$PIN" "$BLOB" <<'NODE'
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
echo "=== SHADOW QA COMPLETADO ==="
\t'refs/heads/main ]] || block "remote HEAD not approved"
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
  if [[ "$MODE" == --gate-check ]]; then
    echo "GATE QA ONLY: no capture, no archive write, no publication"
    exit 0
  fi
fi
export TMPDIR="$RUNROOT"
RUN=$(mktemp -d "$RUNROOT/diamante-lmp-shadow-XXXXXX")
echo "RUN: $RUN"
STATE="$RUN/state.sqlite"
PORTABLE=scripts/lmp-portable-checkpoint-qa.cjs
SUPERVISOR=scripts/lmp-shadow-supervised-qa.cjs
if [[ "$MODE" == --recover ]]; then
  BACKUP="$1"; DIGEST="$2"
  [[ -f "$BACKUP/checkpoint.json" && ! -L "$BACKUP/checkpoint.json" ]] || exit 65
  install -m 600 "$BACKUP/checkpoint.json" "$RUN/checkpoint.json"
  [[ "$(sha256sum "$RUN/checkpoint.json" | cut -d' ' -f1)" == "$DIGEST" ]] || exit 65
  "$NODE" "$PORTABLE" --import "$STATE" "$RUN/checkpoint.json" "$DIGEST" >"$RUN/import.json" 2>"$RUN/import.log"
else
  # Explicit fresh QA only. Pinned historical baseline, not a live publication service.
  for i in $(seq 1 8); do
    action=--resume
    [[ "$i" != 1 ]] || action=--start
    "$NODE" "$SUPERVISOR" "$action" "$STATE" 4 >"$RUN/batch-$i.json" 2>"$RUN/batch-$i.log"
    decision=$("$NODE" -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(x.coverage===x.total||x.called.length===0?"stop":"continue")' "$RUN/batch-$i.json")
    [[ "$decision" != stop ]] || break
  done
  "$NODE" "$PORTABLE" --export "$STATE" "$RUN/checkpoint.json" >"$RUN/export.json" 2>"$RUN/export.log"
fi
"$NODE" "$PORTABLE" --report "$STATE" >"$RUN/report.json" 2>"$RUN/report.log"
[[ "$(git rev-parse HEAD)" == "$PIN" && "$(git hash-object data/lmp-movement-archive.json)" == "$BLOB" && -z "$(git status --porcelain)" ]] || exit 65
(cd "$RUN"; sha256sum checkpoint.json report.json > SHA256SUMS; sha256sum -c SHA256SUMS)
"$NODE" - "$RUN" "$MODE" "$PIN" "$BLOB" <<'NODE'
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
echo "=== SHADOW QA COMPLETADO ==="
