#!/usr/bin/env bash
# Install the pinned open-source Semgrep CLI. No token, no platform login.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/scripts/security-scan/pins.env"

unset SEMGREP_APP_TOKEN || true
python3 -m pip install --disable-pip-version-check --user "semgrep==${SEMGREP_VERSION}"
export PATH="${HOME}/.local/bin:${PATH}"
semgrep --version | grep -qx "$SEMGREP_VERSION"
