#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

fail() {
  printf 'prepare-novnc-webroot: ERROR: %s\n' "$*" >&2
  exit 1
}

[[ $# -eq 2 ]] || fail "usage: $0 SOURCE_WEB_ROOT RUNTIME_WEB_ROOT"

SOURCE_WEB_ROOT="$1"
RUNTIME_WEB_ROOT="$2"

command -v realpath >/dev/null 2>&1 || fail "missing 'realpath'"
command -v stat >/dev/null 2>&1 || fail "missing 'stat'"
command -v python3 >/dev/null 2>&1 || fail "missing 'python3'"
command -v grep >/dev/null 2>&1 || fail "missing 'grep'"
command -v mktemp >/dev/null 2>&1 || fail "missing 'mktemp'"
command -v mv >/dev/null 2>&1 || fail "missing 'mv'"
[[ -d "$SOURCE_WEB_ROOT" ]] || fail "noVNC web root is not a directory: $SOURCE_WEB_ROOT"
SOURCE_WEB_ROOT="$(realpath -e -- "$SOURCE_WEB_ROOT")"

for asset in app core vendor; do
  [[ -d "$SOURCE_WEB_ROOT/$asset" ]] || fail "required noVNC asset directory not found: $SOURCE_WEB_ROOT/$asset"
done
[[ -f "$SOURCE_WEB_ROOT/vnc.html" ]] || fail "required noVNC entry point not found: $SOURCE_WEB_ROOT/vnc.html"

[[ ! -L "$RUNTIME_WEB_ROOT" ]] || fail "runtime web root must not be a symbolic link: $RUNTIME_WEB_ROOT"
if [[ -e "$RUNTIME_WEB_ROOT" ]]; then
  [[ -d "$RUNTIME_WEB_ROOT" ]] || fail "runtime web root is not a directory: $RUNTIME_WEB_ROOT"
  [[ "$(stat -c '%u' "$RUNTIME_WEB_ROOT")" == "$UID" ]] || fail "runtime web root must be owned by the current user"
  [[ "$(stat -c '%a' "$RUNTIME_WEB_ROOT")" == 700 ]] || fail "runtime web root must have permissions 700"
else
  mkdir -m 700 -- "$RUNTIME_WEB_ROOT" || fail "cannot create runtime web root: $RUNTIME_WEB_ROOT"
fi

runtime_vnc="$RUNTIME_WEB_ROOT/vnc.html"
if [[ -L "$runtime_vnc" ]]; then
  rm -f -- "$runtime_vnc"
elif [[ -e "$runtime_vnc" ]]; then
  [[ -f "$runtime_vnc" ]] || fail "runtime vnc.html is not a regular file"
  grep -Fq 'data-mochi-default-scaling' "$runtime_vnc" || fail "refusing to replace unexpected runtime vnc.html: $runtime_vnc"
fi

temp_vnc="$(mktemp "$RUNTIME_WEB_ROOT/.vnc.html.XXXXXX")" || fail "cannot create runtime vnc.html"
if ! python3 - "$SOURCE_WEB_ROOT/vnc.html" "$temp_vnc" <<'PY_PATCH'
from pathlib import Path
import sys

source = Path(sys.argv[1]).read_text(encoding="utf-8")
target = Path(sys.argv[2])
marker = "data-mochi-default-scaling"
needle = '<script type="module" crossorigin="anonymous" src="app/ui.js"></script>'
if marker in source:
    raise SystemExit("source vnc.html already contains the Mochi scaling bootstrap")
if source.count(needle) != 1:
    raise SystemExit("unsupported noVNC vnc.html: expected exactly one app/ui.js module script")
bootstrap = '''    <script data-mochi-default-scaling>
(() => {
    try {
        if (window.localStorage.getItem("resize") === null) {
            window.localStorage.setItem("resize", "scale");
        }
    } catch (error) {
        console.warn("Mochi: unable to seed noVNC Local Scaling preference", error);
    }
})();
    </script>
'''
target.write_text(source.replace(needle, bootstrap + needle), encoding="utf-8")
PY_PATCH
then
  rm -f -- "$temp_vnc"
  fail "cannot prepare noVNC entry point for default Local Scaling"
fi
mv -f -- "$temp_vnc" "$runtime_vnc" || {
  rm -f -- "$temp_vnc"
  fail "cannot install runtime noVNC entry point"
}

for asset in app core vendor; do
  target="$RUNTIME_WEB_ROOT/$asset"
  if [[ -L "$target" ]]; then
    rm -f -- "$target"
  elif [[ -e "$target" ]]; then
    fail "refusing to replace unexpected runtime asset: $target"
  fi
  ln -s -- "$SOURCE_WEB_ROOT/$asset" "$target" || fail "cannot link noVNC asset: $asset"
done

legacy_defaults="$RUNTIME_WEB_ROOT/defaults.json"
if [[ -L "$legacy_defaults" ]]; then
  fail "runtime defaults.json must not be a symbolic link"
elif [[ -e "$legacy_defaults" ]]; then
  [[ -f "$legacy_defaults" ]] || fail "runtime defaults.json is not a regular file"
  [[ "$(tr -d '[:space:]' < "$legacy_defaults")" == '{"resize":"scale"}' ]] || fail "refusing to remove unexpected runtime defaults.json"
  rm -f -- "$legacy_defaults" || fail "cannot remove obsolete runtime defaults.json"
fi
