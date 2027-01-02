#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/prepare-novnc-webroot.sh"
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT

SOURCE_ROOT="$TEMP_DIR/source"
RUNTIME_ROOT="$TEMP_DIR/state/novnc-webroot"
mkdir -p "$SOURCE_ROOT"/{app,core,vendor} "$TEMP_DIR/state"
printf '<!doctype html>\n<script type="module" crossorigin="anonymous" src="app/ui.js"></script>\n' > "$SOURCE_ROOT/vnc.html"
printf 'app asset\n' > "$SOURCE_ROOT/app/ui.js"
printf 'core asset\n' > "$SOURCE_ROOT/core/rfb.js"
printf 'vendor asset\n' > "$SOURCE_ROOT/vendor/library.js"
printf '{"version":"1.3.0"}\n' > "$SOURCE_ROOT/package.json"

fail() {
  printf 'test-prepare-novnc-webroot: ERROR: %s\n' "$*" >&2
  exit 1
}

SOURCE_VNC_BEFORE="$(sha256sum "$SOURCE_ROOT/vnc.html")"
bash "$HELPER" "$SOURCE_ROOT" "$RUNTIME_ROOT"

[[ -f "$RUNTIME_ROOT/vnc.html" && ! -L "$RUNTIME_ROOT/vnc.html" ]] || fail "runtime vnc.html must be a patched regular file"
[[ "$(grep -o 'data-mochi-default-scaling' "$RUNTIME_ROOT/vnc.html" | wc -l)" -eq 1 ]] || fail "runtime vnc.html does not contain exactly one scaling bootstrap"
for asset in app core vendor package.json; do
  [[ -L "$RUNTIME_ROOT/$asset" ]] || fail "$asset is not a symbolic link"
  [[ "$(readlink "$RUNTIME_ROOT/$asset")" == "$SOURCE_ROOT/$asset" ]] || fail "$asset does not point to the installed asset"
done
[[ "$(sha256sum "$SOURCE_ROOT/vnc.html")" == "$SOURCE_VNC_BEFORE" ]] || fail "the package-managed vnc.html was modified"

node - "$RUNTIME_ROOT/vnc.html" <<'NODE'
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const match = html.match(/<script data-mochi-default-scaling>([\s\S]*?)<\/script>/);
if (!match) throw new Error('scaling bootstrap script not found');
const values = new Map();
const localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); },
};
vm.runInNewContext(match[1], { window: { localStorage }, console });
if (values.get('resize') !== 'scale') throw new Error('missing preference was not initialized to Local Scaling');
values.set('resize', 'off');
vm.runInNewContext(match[1], { window: { localStorage }, console });
if (values.get('resize') !== 'off') throw new Error('an existing user preference was overwritten');
NODE

bash "$HELPER" "$SOURCE_ROOT" "$RUNTIME_ROOT"
[[ "$(grep -o 'data-mochi-default-scaling' "$RUNTIME_ROOT/vnc.html" | wc -l)" -eq 1 ]] || fail "a repeated setup duplicated the scaling bootstrap"

INCOMPLETE_ROOT="$TEMP_DIR/incomplete"
INCOMPLETE_OVERLAY="$TEMP_DIR/state/incomplete-overlay"
mkdir -p "$INCOMPLETE_ROOT"/{app,core}
printf '<!doctype html>\n<script type="module" crossorigin="anonymous" src="app/ui.js"></script>\n' > "$INCOMPLETE_ROOT/vnc.html"
printf '{"version":"1.3.0"}\n' > "$INCOMPLETE_ROOT/package.json"
if bash "$HELPER" "$INCOMPLETE_ROOT" "$INCOMPLETE_OVERLAY" 2>/dev/null; then
  fail "missing vendor assets were accepted"
fi
[[ ! -e "$INCOMPLETE_OVERLAY" ]] || fail "an incomplete asset set created a usable overlay"

printf 'test-prepare-novnc-webroot: PASS\n'
