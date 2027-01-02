#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

STATE_DIR="${MOCHI_GUI_STATE_DIR:-${XDG_RUNTIME_DIR:-/tmp}/mochi-codespaces-gui-${UID}}"
SERVICES=(websockify x11vnc openbox xvfb)

fail() { printf 'stop-gui: ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf 'stop-gui: %s\n' "$*"; }

command -v realpath >/dev/null 2>&1 || fail "missing 'realpath'"
command -v stat >/dev/null 2>&1 || fail "missing 'stat'"
[[ ! -L "$STATE_DIR" ]] || fail "MOCHI_GUI_STATE_DIR must not be a symbolic link"
STATE_DIR="$(realpath -m -- "$STATE_DIR")"
[[ "$STATE_DIR" != / && "$STATE_DIR" != /tmp && "$STATE_DIR" != /var/tmp && "$STATE_DIR" != "${HOME:-}" && "$STATE_DIR" != "${XDG_RUNTIME_DIR:-}" ]] || fail "MOCHI_GUI_STATE_DIR must be a dedicated private directory, not a shared/system directory"
if [[ ! -d "$STATE_DIR" ]]; then
  log "no managed GUI state exists; nothing to stop"
  exit 0
fi
[[ "$(stat -c '%u' "$STATE_DIR")" == "$UID" && "$(stat -c '%a' "$STATE_DIR")" == 700 ]] || fail "MOCHI_GUI_STATE_DIR must be owned by the current user with permissions 700"

[[ ! -L "$STATE_DIR/lock" ]] || fail "the lock path must not be a symbolic link"
[[ ! -e "$STATE_DIR/lock" || -f "$STATE_DIR/lock" ]] || fail "the lock path must be a regular file"
if [[ -e "$STATE_DIR/lock" ]]; then
  [[ "$(stat -c '%u' "$STATE_DIR/lock")" == "$UID" && "$(stat -c '%h' "$STATE_DIR/lock")" == 1 ]] || fail "the lock file must be owned by the current user and have one hard link"
fi
exec 9>>"$STATE_DIR/lock"
flock -n 9 || fail "another GUI start/stop operation is in progress for $STATE_DIR"

pid_file() { printf '%s/%s.pid' "$STATE_DIR" "$1"; }
process_matches() {
  local pid="$1" identity="$2"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  [[ "$identity" == mochi-codespaces-gui-* ]] || return 1
  [[ -r "/proc/$pid/environ" && -r "/proc/$pid/stat" ]] || return 1
  local stat_line stat_tail process_state
  stat_line="$(<"/proc/$pid/stat")"
  stat_tail="${stat_line##*) }"
  process_state="${stat_tail%% *}"
  [[ "$process_state" != Z && "$process_state" != X ]] || return 1
  grep -zFxq -- "MOCHI_GUI_PROCESS_IDENTITY=$identity" "/proc/$pid/environ" 2>/dev/null
}
signal_managed_process() {
  local pid="$1" identity="$2" signal_number="$3"
  python3 - "$pid" "$identity" "$signal_number" <<'PY_SIGNAL'
import os, signal, sys
pid = int(sys.argv[1])
identity = f"MOCHI_GUI_PROCESS_IDENTITY={sys.argv[2]}".encode()
signal_number = int(sys.argv[3])
if not hasattr(os, "pidfd_open") or not hasattr(signal, "pidfd_send_signal"):
    sys.exit(2)
try:
    pidfd = os.pidfd_open(pid, 0)
except ProcessLookupError:
    sys.exit(1)
try:
    try:
        with open(f"/proc/{pid}/environ", "rb") as env_file:
            if identity not in env_file.read().split(b"\0"):
                sys.exit(1)
        signal.pidfd_send_signal(pidfd, signal_number)
    except ProcessLookupError:
        sys.exit(1)
    except OSError:
        sys.exit(2)
finally:
    os.close(pidfd)
PY_SIGNAL
}

command -v python3 >/dev/null 2>&1 || fail "missing 'python3'; cannot safely stop managed processes"
command -v flock >/dev/null 2>&1 || fail "missing 'flock'; install util-linux"
command -v grep >/dev/null 2>&1 || fail "missing 'grep'"
command -v sed >/dev/null 2>&1 || fail "missing 'sed'"
python3 - <<'PY_PIDFD' || fail "Python/kernel pidfd support is required for PID-reuse-safe shutdown"
import os, signal, sys
sys.exit(0 if hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal") else 1)
PY_PIDFD

for service in "${SERVICES[@]}"; do
  file="$(pid_file "$service")"
  [[ -f "$file" ]] || continue
  pid="$(sed -n '1p' "$file")"
  identity="$(sed -n '2p' "$file")"
  if [[ ! "$identity" == mochi-codespaces-gui-*-$service ]]; then
    log "ignoring malformed $service PID record; no process was signalled"
    rm -f "$file"
    continue
  fi
  if process_matches "$pid" "$identity"; then
    log "stopping managed $service (PID $pid)"
    if ! signal_managed_process "$pid" "$identity" 15 && process_matches "$pid" "$identity"; then
      fail "could not safely signal $service PID $pid; PID record preserved"
    fi
    for ((attempt=0; attempt<50; attempt++)); do
      process_matches "$pid" "$identity" || break
      sleep 0.1
    done
    if process_matches "$pid" "$identity"; then
      log "$service did not stop gracefully; sending SIGKILL to the still-matching process"
      if ! signal_managed_process "$pid" "$identity" 9 && process_matches "$pid" "$identity"; then
        fail "could not safely force-stop $service PID $pid; PID record preserved"
      fi
    fi
  else
    log "ignoring stale or mismatched $service PID $pid; no process was signalled"
  fi
  rm -f "$file"
done

log "managed GUI services stopped"
