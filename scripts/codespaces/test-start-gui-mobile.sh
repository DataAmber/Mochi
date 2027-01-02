#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT

MOCK_BIN="$TEMP_DIR/bin"
MOCK_LOG="$TEMP_DIR/calls.log"
mkdir -p "$MOCK_BIN"

cat > "$MOCK_BIN/bash" <<'MOCK_BASH'
#!/usr/bin/env bash
printf 'bash|%s|%s|%s|%s\\n' "$*" "${MOCHI_GUI_SCREEN_GEOMETRY:-}" "${MOCHI_GUI_PROFILE:-}" "${DISPLAY:-}" >> "$MOCHI_MOBILE_TEST_LOG"
MOCK_BASH

cat > "$MOCK_BIN/npm" <<'MOCK_NPM'
#!/usr/bin/env bash
printf 'npm|%s|%s|%s|%s\\n' "$*" "${MOCHI_GUI_SCREEN_GEOMETRY:-}" "${MOCHI_GUI_PROFILE:-}" "${DISPLAY:-}" >> "$MOCHI_MOBILE_TEST_LOG"
MOCK_NPM

chmod +x "$MOCK_BIN/bash" "$MOCK_BIN/npm"

env -u MOCHI_GUI_SCREEN_GEOMETRY -u MOCHI_GUI_PROFILE \
  PATH="$MOCK_BIN:$PATH" \
  MOCHI_MOBILE_TEST_LOG="$MOCK_LOG" \
  /bin/bash "$SCRIPT_DIR/start-gui-mobile.sh"

grep -Fqx 'bash|'"$SCRIPT_DIR"'/start-gui.sh|480x900x24|mobile|:1' "$MOCK_LOG" || {
  printf 'test-start-gui-mobile: ERROR: mobile GUI startup defaults were not passed\\n' >&2
  exit 1
}
grep -Fqx 'npm|run dev --workspace @mochi/desktop|480x900x24|mobile|:1' "$MOCK_LOG" || {
  printf 'test-start-gui-mobile: ERROR: Electron was not launched with the mobile profile\\n' >&2
  exit 1
}
grep -Fqx 'bash|'"$SCRIPT_DIR"'/stop-gui.sh|480x900x24|mobile|:1' "$MOCK_LOG" || {
  printf 'test-start-gui-mobile: ERROR: GUI cleanup was not registered and executed\\n' >&2
  exit 1
}

printf 'test-start-gui-mobile: PASS\\n'
