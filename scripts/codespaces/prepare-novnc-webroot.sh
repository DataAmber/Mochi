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
[[ -d "$SOURCE_WEB_ROOT" ]] || fail "noVNC web root is not a directory: $SOURCE_WEB_ROOT"
SOURCE_WEB_ROOT="$(realpath -e -- "$SOURCE_WEB_ROOT")"

for asset in vnc.html app core vendor; do
  if [[ "$asset" == vnc.html ]]; then
    [[ -f "$SOURCE_WEB_ROOT/$asset" ]] || fail "required noVNC asset not found: $SOURCE_WEB_ROOT/$asset"
  else
    [[ -d "$SOURCE_WEB_ROOT/$asset" ]] || fail "required noVNC asset directory not found: $SOURCE_WEB_ROOT/$asset"
  fi
done

[[ ! -L "$RUNTIME_WEB_ROOT" ]] || fail "runtime web root must not be a symbolic link: $RUNTIME_WEB_ROOT"
if [[ -e "$RUNTIME_WEB_ROOT" ]]; then
  [[ -d "$RUNTIME_WEB_ROOT" ]] || fail "runtime web root is not a directory: $RUNTIME_WEB_ROOT"
  [[ "$(stat -c '%u' "$RUNTIME_WEB_ROOT")" == "$UID" ]] || fail "runtime web root must be owned by the current user"
  [[ "$(stat -c '%a' "$RUNTIME_WEB_ROOT")" == 700 ]] || fail "runtime web root must have permissions 700"
else
  mkdir -m 700 -- "$RUNTIME_WEB_ROOT" || fail "cannot create runtime web root: $RUNTIME_WEB_ROOT"
fi

for asset in vnc.html app core vendor; do
  target="$RUNTIME_WEB_ROOT/$asset"
  if [[ -L "$target" ]]; then
    rm -f -- "$target"
  elif [[ -e "$target" ]]; then
    fail "refusing to replace unexpected runtime asset: $target"
  fi
  ln -s -- "$SOURCE_WEB_ROOT/$asset" "$target" || fail "cannot link noVNC asset: $asset"
done

config_path="$RUNTIME_WEB_ROOT/defaults.json"
[[ ! -L "$config_path" ]] || fail "runtime defaults.json must not be a symbolic link"
[[ ! -e "$config_path" || -f "$config_path" ]] || fail "runtime defaults.json is not a regular file"
temp_config="$(mktemp "$RUNTIME_WEB_ROOT/.defaults.json.XXXXXX")" || fail "cannot create runtime defaults.json"
if ! printf '{"resize":"scale"}\n' > "$temp_config"; then
  rm -f -- "$temp_config"
  fail "cannot write runtime defaults.json"
fi
mv -f -- "$temp_config" "$config_path" || {
  rm -f -- "$temp_config"
  fail "cannot install runtime defaults.json"
}
