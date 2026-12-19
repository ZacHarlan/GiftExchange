#!/usr/bin/env bash
# Download the pinned Gitleaks release and verify its SHA-256 before use.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/scripts/security-scan/pins.env"

DEST="${1:-${RUNNER_TEMP:-/tmp}/gitleaks-bin}"
mkdir -p "$DEST"

arch="$(uname -m)"
case "$arch" in
  x86_64|amd64)
    asset="gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz"
    expect="$GITLEAKS_LINUX_X64_SHA256"
    ;;
  aarch64|arm64)
    asset="gitleaks_${GITLEAKS_VERSION}_linux_arm64.tar.gz"
    expect="$GITLEAKS_LINUX_ARM64_SHA256"
    ;;
  *)
    echo "Unsupported architecture for Gitleaks: $arch" >&2
    exit 1
    ;;
esac

url="https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/${asset}"
archive="$DEST/$asset"
curl -fsSL -o "$archive" "$url"
echo "${expect}  ${archive}" | sha256sum -c -
tar -xzf "$archive" -C "$DEST" gitleaks
chmod +x "$DEST/gitleaks"
"$DEST/gitleaks" version | grep -qx "$GITLEAKS_VERSION"
echo "$DEST/gitleaks"
