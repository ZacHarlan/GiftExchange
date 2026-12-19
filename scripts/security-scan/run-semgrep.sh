#!/usr/bin/env bash
# Open-source Semgrep CLI. No SEMGREP_APP_TOKEN and no platform login.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

OUT_DIR="${OUT_DIR:-${RUNNER_TEMP:-/tmp}/security-scan}"
mkdir -p "$OUT_DIR"

RAW="$OUT_DIR/semgrep-raw.json"
REDUCED="$OUT_DIR/semgrep-reduced.json"

unset SEMGREP_APP_TOKEN || true
export PATH="${HOME}/.local/bin:${PATH}"

set +e
semgrep scan \
  --metrics=off \
  --error \
  --json \
  --output "$RAW" \
  --exclude node_modules \
  --exclude coverage \
  --exclude test-results \
  --exclude playwright-report \
  --exclude art/build \
  --config p/default \
  "$ROOT"
status=$?
set -e

if [[ ! -f "$RAW" ]]; then
  echo '{"results":[]}' > "$RAW"
fi

node "$ROOT/scripts/security-scan/reduce-findings.js" semgrep "$RAW" "$REDUCED"
rm -f "$RAW"

if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  node "$ROOT/scripts/security-scan/summarize.js" semgrep "$REDUCED" >> "$GITHUB_STEP_SUMMARY"
fi

count="$(node -e "console.log(require(process.argv[1]).count)" "$REDUCED")"
echo "Semgrep reduced findings: $count"
echo "SEMGREP_REDUCED=$REDUCED"

if (( status > 1 )); then
  exit "$status"
fi
if (( count > 0 )); then
  exit 1
fi
exit 0
