#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

DISPLAY_VALUE="${MOCHI_GUI_DISPLAY:-:1}"
VNC_PORT="${MOCHI_GUI_VNC_PORT:-5901}"
WEB_PORT="${MOCHI_GUI_WEB_PORT:-6080}"
SCREEN_GEOMETRY="${MOCHI_GUI_SCREEN_GEOMETRY:-1280x800x24}"
READY_TIMEOUT="${MOCHI_GUI_READY_TIMEOUT:-15}"
STATE_DIR="${MOCHI_GUI_STATE_DIR:-${XDG_RUNTIME_DIR:-/tmp}/mochi-codespaces-gui-${UID}}"
NOVNC_WEB_ROOT="${MOCHI_GUI_NOVNC_WEB_ROOT:-/usr/share/novnc}"
SERVICES=(xvfb openbox x11vnc websockify)
STARTED=()
STARTUP_SUCCESS=0
CLEANUP_FAILED=0
INSTANCE="${UID}-$$-${RANDOM}-${RANDOM}"
export DISPLAY="$DISPLAY_VALUE"

fail() { printf 'start-gui: ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf 'start-gui: %s\n' "$*"; }

pid_file() { printf '%s/%s.pid' "$STATE_DIR" "$1"; }
log_file() { printf '%s/logs/%s.log' "$STATE_DIR" "$1"; }

[[ "$DISPLAY_VALUE" =~ ^:[0-9]+$ ]] || fail "MOCHI_GUI_DISPLAY must use the form :N (received: $DISPLAY_VALUE)"
[[ "$VNC_PORT" =~ ^[0-9]+$ ]] && (( VNC_PORT >= 1 && VNC_PORT <= 65535 )) || fail "invalid VNC port: $VNC_PORT"
[[ "$WEB_PORT" =~ ^[0-9]+$ ]] && (( WEB_PORT >= 1 && WEB_PORT <= 65535 )) || fail "invalid web port: $WEB_PORT"
[[ "$VNC_PORT" != "$WEB_PORT" ]] || fail "VNC and web ports must be different"
[[ "$SCREEN_GEOMETRY" =~ ^[1-9][0-9]*x[1-9][0-9]*x24$ ]] || fail "MOCHI_GUI_SCREEN_GEOMETRY must use WIDTHxHEIGHTx24 (received: $SCREEN_GEOMETRY)"
[[ "$READY_TIMEOUT" =~ ^[1-9][0-9]*$ ]] || fail "MOCHI_GUI_READY_TIMEOUT must be a positive integer"

command -v realpath >/dev/null 2>&1 || fail "missing 'realpath'"
command -v stat >/dev/null 2>&1 || fail "missing 'stat'"
[[ ! -L "$STATE_DIR" ]] || fail "MOCHI_GUI_STATE_DIR must not be a symbolic link"
STATE_DIR="$(realpath -m -- "$STATE_DIR")"
[[ "$STATE_DIR" != / && "$STATE_DIR" != /tmp && "$STATE_DIR" != /var/tmp && "$STATE_DIR" != "${HOME:-}" && "$STATE_DIR" != "${XDG_RUNTIME_DIR:-}" ]] || fail "MOCHI_GUI_STATE_DIR must be a dedicated private directory, not a shared/system directory"
if [[ ! -e "$STATE_DIR" ]]; then
  mkdir -p "$STATE_DIR"
  chmod 700 "$STATE_DIR"
fi
[[ -d "$STATE_DIR" ]] || fail "MOCHI_GUI_STATE_DIR is not a directory: $STATE_DIR"
[[ "$(stat -c '%u' "$STATE_DIR")" == "$UID" ]] || fail "MOCHI_GUI_STATE_DIR must be owned by the current user"
[[ "$(stat -c '%a' "$STATE_DIR")" == 700 ]] || fail "existing MOCHI_GUI_STATE_DIR must have permissions 700"
if [[ -L "$STATE_DIR/logs" ]]; then fail "the logs path must not be a symbolic link"; fi
if [[ ! -e "$STATE_DIR/logs" ]]; then
  mkdir "$STATE_DIR/logs"
  chmod 700 "$STATE_DIR/logs"
fi
[[ -d "$STATE_DIR/logs" ]] || fail "the logs path is not a directory"
[[ "$(stat -c '%u' "$STATE_DIR/logs")" == "$UID" && "$(stat -c '%a' "$STATE_DIR/logs")" == 700 ]] || fail "the logs directory must be owned by the current user with permissions 700"
[[ ! -L "$STATE_DIR/lock" ]] || fail "the lock path must not be a symbolic link"
[[ ! -e "$STATE_DIR/lock" || -f "$STATE_DIR/lock" ]] || fail "the lock path must be a regular file"
if [[ -e "$STATE_DIR/lock" ]]; then
  [[ "$(stat -c '%u' "$STATE_DIR/lock")" == "$UID" && "$(stat -c '%h' "$STATE_DIR/lock")" == 1 ]] || fail "the lock file must be owned by the current user and have one hard link"
fi
for service in "${SERVICES[@]}"; do
  log_path="$(log_file "$service")"
  [[ ! -L "$log_path" ]] || fail "service log path must not be a symbolic link: $log_path"
  [[ ! -e "$log_path" || -f "$log_path" ]] || fail "service log path must be a regular file: $log_path"
  if [[ -e "$log_path" ]]; then
    [[ "$(stat -c '%u' "$log_path")" == "$UID" && "$(stat -c '%h' "$log_path")" == 1 ]] || fail "service log file must be owned by the current user and have one hard link: $log_path"
    chmod 600 "$log_path"
  fi
done
exec 9>>"$STATE_DIR/lock"
flock -n 9 || fail "another GUI start/stop operation is in progress for $STATE_DIR"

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

read_record() {
  local name="$1" file
  file="$(pid_file "$name")"
  [[ -f "$file" ]] || return 1
  IFS= read -r RECORD_PID < "$file" || return 1
  RECORD_IDENTITY="$(sed -n '2p' "$file")"
  [[ "$RECORD_PID" =~ ^[1-9][0-9]*$ ]] || return 1
  [[ "$RECORD_IDENTITY" == mochi-codespaces-gui-*-$name ]]
}

terminate_record() {
  local name="$1" pid="$2" identity="$3" attempt
  if process_matches "$pid" "$identity"; then
    if ! signal_managed_process "$pid" "$identity" 15 && process_matches "$pid" "$identity"; then
      log "cannot safely signal managed $name (PID $pid); preserving its PID record"
      return 1
    fi
    for ((attempt=0; attempt<50; attempt++)); do
      process_matches "$pid" "$identity" || break
      sleep 0.1
    done
    if process_matches "$pid" "$identity"; then
      if ! signal_managed_process "$pid" "$identity" 9 && process_matches "$pid" "$identity"; then
        log "cannot safely force-stop managed $name (PID $pid); preserving its PID record"
        return 1
      fi
    fi
  fi
  rm -f "$(pid_file "$name")"
}

cleanup_started() {
  local i name
  for ((i=${#STARTED[@]}-1; i>=0; i--)); do
    name="${STARTED[$i]}"
    if read_record "$name"; then
      if ! terminate_record "$name" "$RECORD_PID" "$RECORD_IDENTITY"; then
        CLEANUP_FAILED=1
      fi
    else
      rm -f "$(pid_file "$name")"
    fi
  done
}

on_exit() {
  local status="$1"
  if (( status != 0 )) && (( STARTUP_SUCCESS == 0 )); then
    log "startup failed; cleaning up services started by this attempt"
    cleanup_started
    if (( CLEANUP_FAILED != 0 )); then
      log "one or more processes could not be safely stopped; retained PID records in $STATE_DIR"
    fi
  fi
}
trap 'on_exit $?' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

command -v python3 >/dev/null 2>&1 || fail "missing 'python3'; it is required for port checks and PID-reuse-safe shutdown"
command -v flock >/dev/null 2>&1 || fail "missing 'flock'; install util-linux"
command -v grep >/dev/null 2>&1 || fail "missing 'grep'"
command -v sed >/dev/null 2>&1 || fail "missing 'sed'"
command -v mktemp >/dev/null 2>&1 || fail "missing 'mktemp'"
command -v mv >/dev/null 2>&1 || fail "missing 'mv'"
python3 - <<'PY_PIDFD' || fail "Python/kernel pidfd support is required for PID-reuse-safe shutdown"
import os, signal, sys
sys.exit(0 if hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal") else 1)
PY_PIDFD

display_is_ready() {
  xdpyinfo -display "$DISPLAY_VALUE" >/dev/null 2>&1
}

port_is_listening() {
  local endpoint="$1"
  python3 - "$endpoint" <<'PY' >/dev/null 2>&1
import socket, sys
host, port = sys.argv[1].rsplit(":", 1)
sock = socket.create_connection((host, int(port)), timeout=0.2)
sock.close()
PY
}

all_managed_running() {
  local name
  for name in "${SERVICES[@]}"; do
    read_record "$name" || return 1
    process_matches "$RECORD_PID" "$RECORD_IDENTITY" || return 1
  done
  display_is_ready || return 1
  port_is_listening "127.0.0.1:$VNC_PORT" || return 1
  port_is_listening "127.0.0.1:$WEB_PORT" || return 1
}

if all_managed_running; then
  if ! xdpyinfo -display "$DISPLAY_VALUE" 2>/dev/null | grep -Eq "dimensions:[[:space:]]+${SCREEN_GEOMETRY%x24}[[:space:]]+pixels"; then
    fail "managed GUI is already running with a different screen size; close its Electron app, run scripts/codespaces/stop-gui.sh, then retry"
  fi
  log "all managed GUI services are already running; nothing to do"
  STARTUP_SUCCESS=1
  exit 0
fi

# A partial or stale state is not adopted. Stop only entries whose PID and
# private environment marker still match; mismatched/reused PIDs are never signalled.
for ((i=${#SERVICES[@]}-1; i>=0; i--)); do
  service="${SERVICES[$i]}"
  if read_record "$service"; then
    terminate_record "$service" "$RECORD_PID" "$RECORD_IDENTITY"
  else
    rm -f "$(pid_file "$service")"
  fi
done

for binary in Xvfb openbox x11vnc websockify python3 flock xdpyinfo; do
  command -v "$binary" >/dev/null 2>&1 || fail "missing '$binary'. Install the documented Codespaces GUI prerequisites first."
done
[[ -d "$NOVNC_WEB_ROOT" ]] || fail "noVNC web root not found at $NOVNC_WEB_ROOT; install the novnc package or set MOCHI_GUI_NOVNC_WEB_ROOT"
[[ -f "$NOVNC_WEB_ROOT/vnc.html" ]] || fail "noVNC client file not found at $NOVNC_WEB_ROOT/vnc.html"

check_port_available() {
  local port="$1"
  python3 - "$port" <<'PY'
import socket, sys
port = int(sys.argv[1])
sock = socket.socket()
try:
    sock.bind(("127.0.0.1", port))
except OSError:
    sys.exit(1)
finally:
    sock.close()
PY
}
check_port_available "$VNC_PORT" || fail "127.0.0.1:$VNC_PORT is already in use; stop the unmanaged listener or choose another port"
check_port_available "$WEB_PORT" || fail "127.0.0.1:$WEB_PORT is already in use; stop the unmanaged listener or choose another port"

DISPLAY_NUMBER="${DISPLAY_VALUE#:}"
X_SOCKET="/tmp/.X11-unix/X${DISPLAY_NUMBER}"
X_LOCK="/tmp/.X${DISPLAY_NUMBER}-lock"
if [[ -e "$X_SOCKET" || -e "$X_LOCK" ]]; then
  fail "X display $DISPLAY_VALUE already has a socket or lock ($X_SOCKET / $X_LOCK); refusing to interfere with it"
fi

wait_ready() {
  local name="$1" kind="$2" target="$3" attempt
  for ((attempt=0; attempt<READY_TIMEOUT*10; attempt++)); do
    if ! read_record "$name" || ! process_matches "$RECORD_PID" "$RECORD_IDENTITY"; then
      fail "$name exited during startup; inspect $(log_file "$name")"
    fi
    case "$kind" in
      display) display_is_ready && return 0 ;;
      port) port_is_listening "$target" && return 0 ;;
      process)
        # Keep the initial process check, then verify the same recorded PID
        # and identity again after the startup grace period.
        sleep 0.1
        if read_record "$name" && process_matches "$RECORD_PID" "$RECORD_IDENTITY"; then
          return 0
        fi
        ;;
    esac
    sleep 0.1
  done
  fail "$name did not become ready within ${READY_TIMEOUT}s; inspect $(log_file "$name")"
}

start_service() {
  local name="$1" binary="$2" readiness="$3" target="$4" identity pid temp_file
  shift 4
  identity="mochi-codespaces-gui-${INSTANCE}-${name}"
  temp_file="$(mktemp "$STATE_DIR/.${name}.pid.XXXXXX")" || fail "cannot create PID record for $name"
  log "starting $name"
  ( exec 9>&-; export MOCHI_GUI_PROCESS_IDENTITY="$identity"; exec -a "$identity" "$binary" "$@" ) >"$(log_file "$name")" 2>&1 &
  pid=$!
  if ! printf '%s\n%s\n' "$pid" "$identity" >"$temp_file"; then
    signal_managed_process "$pid" "$identity" 15 || true
    rm -f "$temp_file"
    fail "cannot write PID record for $name; attempted to stop the just-started process"
  fi
  if ! mv -f -- "$temp_file" "$(pid_file "$name")"; then
    signal_managed_process "$pid" "$identity" 15 || true
    rm -f "$temp_file"
    fail "cannot install PID record for $name; attempted to stop the just-started process"
  fi
  STARTED+=("$name")
  wait_ready "$name" "$readiness" "$target"
}

XVFB_BIN="$(command -v Xvfb)"
OPENBOX_BIN="$(command -v openbox)"
X11VNC_BIN="$(command -v x11vnc)"
WEBSOCKIFY_BIN="$(command -v websockify)"

NOVNC_RUNTIME_WEB_ROOT="$STATE_DIR/novnc-webroot"
SCRIPT_DIR="$(dirname -- "$(realpath -e -- "${BASH_SOURCE[0]}")")"
bash "$SCRIPT_DIR/prepare-novnc-webroot.sh" "$NOVNC_WEB_ROOT" "$NOVNC_RUNTIME_WEB_ROOT"

start_service xvfb "$XVFB_BIN" display "$X_SOCKET" "$DISPLAY_VALUE" -screen 0 "$SCREEN_GEOMETRY" -nolisten tcp -noreset -ac
start_service openbox "$OPENBOX_BIN" process "" --sm-disable
start_service x11vnc "$X11VNC_BIN" port "127.0.0.1:$VNC_PORT" -display "$DISPLAY_VALUE" -auth /dev/null -localhost -rfbport "$VNC_PORT" -forever -shared -nopw -noxdamage
start_service websockify "$WEBSOCKIFY_BIN" port "127.0.0.1:$WEB_PORT" --web="$NOVNC_RUNTIME_WEB_ROOT" "127.0.0.1:$WEB_PORT" "127.0.0.1:$VNC_PORT"

STARTUP_SUCCESS=1
log "GUI services are ready. noVNC listens on http://127.0.0.1:$WEB_PORT (forward this Codespaces port as Private)."
log "Start Mochi separately with: DISPLAY=$DISPLAY_VALUE npm run dev --workspace @mochi/desktop"
