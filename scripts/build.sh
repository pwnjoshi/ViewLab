#!/usr/bin/env bash
# Builds framework/ for WebAssembly and copies the JS+Wasm bundle into web/dist.
# Run inside WSL (Ubuntu). Builds in the Linux filesystem because SwiftPM on /mnt/c is slow.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WEBUI_BUILD_DIR:-$HOME/webui-build}"
CONFIG="${CONFIG:-release}"
SDK="${SWIFT_SDK_ID:-$(swift sdk list | grep -i wasm | grep -vi embedded | head -n1)}"

if [ -z "$SDK" ]; then
  echo "No Swift SDK for WebAssembly installed. See README.md (Setup)." >&2
  exit 1
fi

echo "==> Swift SDK: $SDK  config: $CONFIG  workdir: $WORK"
mkdir -p "$WORK"
find "$WORK" -mindepth 1 -maxdepth 1 ! -name .build -exec rm -rf {} +
tar -C "$ROOT/framework" --exclude=.build -cf - . | tar -C "$WORK" -xf -
cd "$WORK"

swift package --swift-sdk "$SDK" js -c "$CONFIG" --product Demo

OUT=".build/plugins/PackageToJS/outputs/Package"
rm -rf "$ROOT/web/dist"
cp -r "$OUT" "$ROOT/web/dist"

if command -v wasm-opt >/dev/null 2>&1 || [ -n "${WASM_OPT:-}" ]; then
  echo "==> Optimizing with wasm-opt"
  node "$ROOT/scripts/optimize.mjs"
else
  echo "==> wasm-opt not found: skipping size optimization (see README)"
fi

echo "==> Bundle sizes"
find "$ROOT/web/dist" -name '*.wasm' | while read -r f; do
  raw=$(stat -c %s "$f")
  gz=$(gzip -9 -c "$f" | wc -c)
  printf '  %s  raw %d KB  gzip %d KB\n' "$(basename "$f")" $((raw / 1024)) $((gz / 1024))
done
echo "==> Done. Serve with: node web/serve.mjs"
