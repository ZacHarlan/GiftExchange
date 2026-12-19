#!/usr/bin/env bash
# Scan commits added by the pull request or push. Raw reports stay off the artifact list.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

GITLEAKS_BIN="${GITLEAKS_BIN:?GITLEAKS_BIN is required}"
OUT_DIR="${OUT_DIR:-${RUNNER_TEMP:-/tmp}/security-scan}"
mkdir -p "$OUT_DIR"

RAW="$OUT_DIR/gitleaks-raw.json"
REDUCED="$OUT_DIR/gitleaks-reduced.json"
CONFIG_DIR="$OUT_DIR/gitleaks-config"
mkdir -p "$CONFIG_DIR"

EVENT_NAME="${EVENT_NAME:-${GITHUB_EVENT_NAME:-local}}"
BASE_SHA="${BASE_SHA:-}"
HEAD_SHA="${HEAD_SHA:-HEAD}"
BEFORE_SHA="${BEFORE_SHA:-}"

zero="0000000000000000000000000000000000000000"

config_args=()
ignore_args=()

use_base_config() {
  local rev="$1"
  if [[ -n "$rev" && "$rev" != "$zero" ]] && git cat-file -e "${rev}:.gitleaks.toml" 2>/dev/null; then
    git show "${rev}:.gitleaks.toml" > "$CONFIG_DIR/.gitleaks.toml"
    config_args=(--config "$CONFIG_DIR/.gitleaks.toml")
  elif [[ -f "$ROOT/.gitleaks.toml" && "$EVENT_NAME" != "pull_request" ]]; then
    config_args=(--config "$ROOT/.gitleaks.toml")
  fi
  if [[ -n "$rev" && "$rev" != "$zero" ]] && git cat-file -e "${rev}:.gitleaksignore" 2>/dev/null; then
    git show "${rev}:.gitleaksignore" > "$CONFIG_DIR/.gitleaksignore"
    ignore_args=(--gitleaks-ignore-path "$CONFIG_DIR/.gitleaksignore")
  elif [[ -f "$ROOT/.gitleaksignore" && "$EVENT_NAME" != "pull_request" ]]; then
    ignore_args=(--gitleaks-ignore-path "$ROOT/.gitleaksignore")
  fi
}

log_opts=""
config_rev=""

case "$EVENT_NAME" in
  pull_request)
    if [[ -z "$BASE_SHA" ]]; then
      echo "BASE_SHA is required for pull_request scans" >&2
      exit 1
    fi
    git cat-file -e "${BASE_SHA}^{commit}"
    git cat-file -e "${HEAD_SHA}^{commit}"
    log_opts="--remerge-diff ${BASE_SHA}..${HEAD_SHA}"
    config_rev="$BASE_SHA"
    ;;
  push)
    if [[ -z "$BEFORE_SHA" || "$BEFORE_SHA" == "$zero" ]]; then
      log_opts="--remerge-diff ${HEAD_SHA}"
      config_rev=""
    else
      git cat-file -e "${BEFORE_SHA}^{commit}" || git fetch --no-tags origin "$BEFORE_SHA"
      log_opts="--remerge-diff ${BEFORE_SHA}..${HEAD_SHA}"
      config_rev="$BEFORE_SHA"
    fi
    ;;
  *)
    # Manual runs audit the whole history of the checked-out revision.
    log_opts="--remerge-diff"
    config_rev=""
    if [[ -f "$ROOT/.gitleaks.toml" ]]; then
      config_args=(--config "$ROOT/.gitleaks.toml")
    fi
    if [[ -f "$ROOT/.gitleaksignore" ]]; then
      ignore_args=(--gitleaks-ignore-path "$ROOT/.gitleaksignore")
    fi
    ;;
esac

if [[ "$EVENT_NAME" == "pull_request" || "$EVENT_NAME" == "push" ]]; then
  use_base_config "$config_rev"
fi

set +e
"$GITLEAKS_BIN" git \
  --redact \
  --no-banner \
  --report-format json \
  --report-path "$RAW" \
  --log-opts="$log_opts" \
  "${config_args[@]}" \
  "${ignore_args[@]}" \
  "$ROOT"
status=$?
set -e

if [[ ! -f "$RAW" ]]; then
  echo '[]' > "$RAW"
fi

node "$ROOT/scripts/security-scan/reduce-findings.js" gitleaks "$RAW" "$REDUCED"
rm -f "$RAW"

if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  node "$ROOT/scripts/security-scan/summarize.js" gitleaks "$REDUCED" >> "$GITHUB_STEP_SUMMARY"
fi

count="$(node -e "console.log(require(process.argv[1]).count)" "$REDUCED")"
echo "Gitleaks reduced findings: $count"
echo "GITLEAKS_REDUCED=$REDUCED"

# Gitleaks exits 1 when it finds leaks. Other non-zero codes are scanner errors.
if (( status > 1 )); then
  exit "$status"
fi
if (( count > 0 )); then
  exit 1
fi
exit 0
