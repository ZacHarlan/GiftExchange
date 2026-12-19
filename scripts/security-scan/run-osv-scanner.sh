#!/usr/bin/env bash
# Scan the committed package-lock.json only. node_modules is tracked in git but
# gitignored, and a recursive walk would either skip it or drown the lockfile.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

OSV_BIN="${OSV_BIN:?OSV_BIN is required}"
OUT_DIR="${OUT_DIR:-${RUNNER_TEMP:-/tmp}/security-scan}"
mkdir -p "$OUT_DIR"

RAW="$OUT_DIR/osv-raw.json"
REDUCED="$OUT_DIR/osv-reduced.json"
LOCKFILE="$ROOT/package-lock.json"
CONFIG="$ROOT/osv-scanner.toml"

if [[ ! -f "$LOCKFILE" ]]; then
  echo "package-lock.json is missing" >&2
  exit 1
fi

tracked_modules="$(git ls-files node_modules | wc -l | tr -d ' ')"
echo "Tracked node_modules files: $tracked_modules (scan still uses package-lock.json only)"

args=(scan source -L "$LOCKFILE" --format json --output-file "$RAW")
if [[ -f "$CONFIG" ]]; then
  args+=(--config "$CONFIG")
fi

set +e
"$OSV_BIN" "${args[@]}"
status=$?
set -e

if [[ ! -f "$RAW" ]]; then
  echo '{"results":[]}' > "$RAW"
fi

node "$ROOT/scripts/security-scan/reduce-findings.js" osv "$RAW" "$REDUCED"
rm -f "$RAW"

if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  node "$ROOT/scripts/security-scan/summarize.js" osv "$REDUCED" >> "$GITHUB_STEP_SUMMARY"
fi

count="$(node -e "console.log(require(process.argv[1]).count)" "$REDUCED")"
echo "OSV-Scanner reduced findings: $count"
echo "OSV_REDUCED=$REDUCED"

if (( status > 1 )); then
  exit "$status"
fi
if (( count > 0 )); then
  exit 1
fi
exit 0
