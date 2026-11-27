#!/usr/bin/env bash
# Makes both walkthrough videos. Safe to run again after ANY interruption:
# finished videos are skipped and a half-done recording resumes from its last saved frame.
#   bash video/tools/run.sh            (from the project root, in Git Bash)
set -euo pipefail
T="$(cd "$(dirname "$0")" && pwd -W)"
ROOT="$(cd "$T/../.." && pwd -W)"
cd "$T"
mkdir -p work

[ -d node_modules/playwright-core ] || npm i --no-audit --no-fund

# the site must be served locally (no-cache dev server) on port 5173
if ! curl -s -o /dev/null --max-time 3 http://localhost:5173/; then
  echo "starting local server on :5173"
  (cd "$ROOT" && nohup python serve.py 5173 > "$T/work/server.log" 2>&1 &)
  for i in $(seq 1 20); do curl -s -o /dev/null --max-time 1 http://localhost:5173/ && break; sleep 0.5; done
fi

make_one() { # $1 label, $2 VERTICAL (0/1), $3 work dir, $4 final file
  if [ -f "$4" ]; then echo "$1: done already ($4)"; return; fi
  echo "$1: recording"
  VERTICAL=$2 node record.mjs "$3" walk
  bash export.sh "$3/walk.mp4" "$4"
}

make_one "wide 16:9"     0 work/h "$ROOT/video/halcyon-walkthrough.mp4"
make_one "vertical 9:16" 1 work/v "$ROOT/video/halcyon-walkthrough-vertical.mp4"
echo "ALL DONE"
