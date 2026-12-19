#!/usr/bin/env bash
# Download the pinned OSV-Scanner release and verify its SHA-256 before use.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/scripts/security-scan/pins.env"

DEST="${1:-${RUNNER_TEMP:-/tmp}/osv-scanner-bin}"
mkdir -p "$DEST"

arch="$(uname -m)"
case "$arch" in
  x86_64|amd64)
    asset="osv-scanner_linux_amd64"
    expect="$OSV_SCANNER_LINUX_AMD64_SHA256"
    ;;
  aarch64|arm64)
    asset="osv-scanner_linux_arm64"
    expect="$OSV_SCANNER_LINUX_ARM64_SHA256"
    ;;
  *)
    echo "Unsupported architecture for OSV-Scanner: $arch" >&2
    exit 1
    ;;
esac

url="https://github.com/google/osv-scanner/releases/download/v${OSV_SCANNER_VERSION}/${asset}"
bin="$DEST/osv-scanner"
curl -fsSL -o "$bin" "$url"
echo "${expect}  ${bin}" | sha256sum -c -
chmod +x "$bin"
"$bin" --version | grep -q "$OSV_SCANNER_VERSION"
echo "$bin"
