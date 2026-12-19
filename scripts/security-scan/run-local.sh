#!/usr/bin/env bash
# Run all three scanners locally with the same pins and reducers as CI.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

OUT_DIR="${OUT_DIR:-$ROOT/.cache/security-scan}"
mkdir -p "$OUT_DIR"
export OUT_DIR

GITLEAKS_BIN="$(bash "$ROOT/scripts/security-scan/install-gitleaks.sh" "$OUT_DIR/gitleaks-bin" | tail -1)"
OSV_BIN="$(bash "$ROOT/scripts/security-scan/install-osv-scanner.sh" "$OUT_DIR/osv-bin" | tail -1)"
bash "$ROOT/scripts/security-scan/install-semgrep.sh"
export GITLEAKS_BIN OSV_BIN

gitleaks_status=0
osv_status=0
semgrep_status=0

EVENT_NAME=local HEAD_SHA=HEAD bash "$ROOT/scripts/security-scan/run-gitleaks.sh" || gitleaks_status=$?
bash "$ROOT/scripts/security-scan/run-osv-scanner.sh" || osv_status=$?
bash "$ROOT/scripts/security-scan/run-semgrep.sh" || semgrep_status=$?

echo
echo "Gitleaks exit: $gitleaks_status"
echo "OSV-Scanner exit: $osv_status"
echo "Semgrep exit: $semgrep_status"

if (( gitleaks_status != 0 || osv_status != 0 || semgrep_status != 0 )); then
  exit 1
fi
