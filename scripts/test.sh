#!/usr/bin/env bash
# Runs the WebUICore unit tests natively (no browser, no Wasm). Run inside WSL.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WEBUI_BUILD_DIR:-$HOME/webui-build}"

mkdir -p "$WORK"
find "$WORK" -mindepth 1 -maxdepth 1 ! -name .build -exec rm -rf {} +
tar -C "$ROOT/framework" --exclude=.build -cf - . | tar -C "$WORK" -xf -
cd "$WORK"
swift test "$@"
