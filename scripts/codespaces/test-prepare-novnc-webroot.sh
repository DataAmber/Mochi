#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/prepare-novnc-webroot.sh"
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT

SOURCE_ROOT="$TEMP_DIR/source"
RUNTIME_ROOT="$TEMP_DIR/state/novnc-webroot"
mkdir -p "$SOURCE_ROOT"/{app,core,vendor} "$TEMP_DIR/state"
printf '<!doctype html>\n' > "$SOURCE_ROOT/vnc.html"
printf 'app asset\n' > "$SOURCE_ROOT/app/ui.js"
printf 'core asset\n' > "$SOURCE_ROOT/core/rfb.js"
printf 'vendor asset\n' > "$SOURCE_ROOT/vendor/library.js"
printf '{"resize":"off"}\n' > "$SOURCE_ROOT/defaults.json"

fail() {
  printf 'test-prepare-novnc-webroot: ERROR: %s\n' "$*" >&2
  exit 1
}

bash "$HELPER" "$SOURCE_ROOT" "$RUNTIME_ROOT"

for asset in vnc.html app core vendor; do
  [[ -L "$RUNTIME_ROOT/$asset" ]] || fail "$asset is not a symbolic link"
  [[ "$(readlink "$RUNTIME_ROOT/$asset")" == "$SOURCE_ROOT/$asset" ]] || fail "$asset does not point to the installed asset"
done

[[ "$(tr -d '[:space:]' < "$RUNTIME_ROOT/defaults.json")" == '{"resize":"scale"}' ]] || fail "runtime defaults.json does not select Local scaling"
[[ "$(cat "$SOURCE_ROOT/defaults.json")" == '{"resize":"off"}' ]] || fail "the package-managed defaults.json was modified"

printf '{"resize":"off"}\n' > "$RUNTIME_ROOT/defaults.json"
bash "$HELPER" "$SOURCE_ROOT" "$RUNTIME_ROOT"
[[ "$(tr -d '[:space:]' < "$RUNTIME_ROOT/defaults.json")" == '{"resize":"scale"}' ]] || fail "a repeated setup did not restore the deterministic default"

INCOMPLETE_ROOT="$TEMP_DIR/incomplete"
INCOMPLETE_OVERLAY="$TEMP_DIR/state/incomplete-overlay"
mkdir -p "$INCOMPLETE_ROOT"/{app,core}
printf '<!doctype html>\n' > "$INCOMPLETE_ROOT/vnc.html"
if bash "$HELPER" "$INCOMPLETE_ROOT" "$INCOMPLETE_OVERLAY" 2>/dev/null; then
  fail "missing vendor assets were accepted"
fi
[[ ! -e "$INCOMPLETE_OVERLAY" ]] || fail "an incomplete asset set created a usable overlay"

printf 'test-prepare-novnc-webroot: PASS\n'
