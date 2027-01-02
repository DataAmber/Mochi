#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(realpath -e -- "$SCRIPT_DIR/../..")"

fail() {
  printf 'start-gui-mobile: ERROR: %s\\n' "$*" >&2
  exit 1
}

command -v realpath >/dev/null 2>&1 || fail "missing 'realpath'"
command -v npm >/dev/null 2>&1 || fail "missing 'npm'; install Node.js dependencies first"
[[ -f "$PROJECT_ROOT/package.json" ]] || fail "repository root package.json not found at $PROJECT_ROOT"

export MOCHI_GUI_PROFILE=mobile
export MOCHI_GUI_SCREEN_GEOMETRY="${MOCHI_GUI_SCREEN_GEOMETRY:-480x900x24}"
export DISPLAY="${MOCHI_GUI_DISPLAY:-:1}"

bash "$SCRIPT_DIR/start-gui.sh"

cleanup() {
  local status=$?
  trap - EXIT
  if ! bash "$SCRIPT_DIR/stop-gui.sh"; then
    printf 'start-gui-mobile: ERROR: failed to stop managed GUI services\\n' >&2
    (( status != 0 )) || status=1
  fi
  exit "$status"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

cd "$PROJECT_ROOT"
printf 'start-gui-mobile: starting Mochi with the mobile Electron window profile on %s\\n' "$DISPLAY"
printf 'start-gui-mobile: keep this terminal running; Ctrl+C stops Mochi and the managed GUI services\\n'
npm run dev --workspace @mochi/desktop
