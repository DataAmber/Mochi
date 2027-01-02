# Codespaces GUI for the Mochi Electron App

This guide describes a browser-accessible Linux desktop for development in a **Ubuntu 24.04 Codespace**. It is a developer convenience, not part of the Mochi application.

The setup uses Xvfb (`:1`), Openbox, x11vnc, and noVNC through websockify. The VNC server and web proxy bind to loopback only. In GitHub Codespaces, forward **port 6080 as Private** to access the desktop in a browser.

> Do not use this guide unchanged on a different base image. Check the image first; if it is not Ubuntu 24.04, treat that as an environment difference and verify package paths and command-line behavior before adapting the setup.

## 1. Check the Codespaces image

From the Codespaces terminal:

```bash
. /etc/os-release
printf '%s %s\n' "$NAME" "$VERSION_ID"
```

Continue only when the image reports Ubuntu `24.04`. The scripts intentionally do not claim support for other distributions or releases.

## 2. Install prerequisites

Install the Ubuntu packages for the virtual display, window manager, VNC server, browser client, and process-management utilities:

```bash
sudo apt-get update
sudo apt-get install -y \
  xvfb \
  openbox \
  x11vnc \
  novnc \
  websockify \
  x11-utils \
  python3 \
  util-linux
```

The `novnc` package is in Ubuntu's `universe` component and depends on `websockify`. If `apt` cannot locate either package, check that `universe` is enabled for the image's Ubuntu repositories.

Verify the required commands and noVNC web assets:

```bash
command -v Xvfb openbox x11vnc websockify xdpyinfo python3 flock
test -d /usr/share/novnc
test -f /usr/share/novnc/vnc.html
test -d /usr/share/novnc/app
test -d /usr/share/novnc/core
test -d /usr/share/novnc/vendor
```

The scripts also require the standard Ubuntu `grep`, `sed`, and `/proc` process information interfaces. Python's `pidfd_open` and `pidfd_send_signal` support is checked before starting services; it is used to avoid signalling a different process if a PID is reused.

## 3. Start the phone-first GUI and Mochi (recommended)

From the repository root, run one command:

```bash
./scripts/codespaces/start-gui-mobile.sh
```

This dedicated mobile entry point starts the managed GUI services and then launches the Mochi Electron development app in the same terminal. It uses a `480x900x24` Xvfb display and sets `MOCHI_GUI_PROFILE=mobile`, which opens Mochi in a `440x820` window. The noVNC runtime page defaults to Local Scaling, so the portrait desktop fits the phone browser viewport. The script remains in the foreground; keep the terminal running. Press `Ctrl+C` to stop Mochi and the managed GUI services.

If a desktop-profile GUI is already running, close its Electron app and run `./scripts/codespaces/stop-gui.sh` before switching to the mobile profile. The startup script refuses to silently reuse a managed display with a different resolution.

The script starts these services in order:

1. Xvfb on `DISPLAY=:1`, with a `480x900x24` virtual screen for the mobile profile.
2. Openbox as the window manager.
3. x11vnc on `127.0.0.1:5901`.
4. websockify/noVNC on `127.0.0.1:6080`, serving the stock noVNC client assets through a private runtime overlay.

The GUI launcher waits until the X11 display accepts a real client connection (using `xdpyinfo`) and until both listening ports are ready. It then records process identities and PIDs and writes one log per service. The mobile entry point launches Electron only after the GUI is ready and stops the managed GUI services when the app exits.

### Runtime state and logs

By default, the script stores its private runtime state under:

- `$XDG_RUNTIME_DIR/mochi-codespaces-gui-$UID`, when `XDG_RUNTIME_DIR` is set;
- otherwise `/tmp/mochi-codespaces-gui-$UID`.

Service logs are in the `logs/` subdirectory. The generated noVNC webroot overlay is in `novnc-webroot/`; it contains a runtime copy of `vnc.html` with a small default-preference bootstrap and links the installed `app/`, `core/`, and `vendor/` assets. The installed package tree is not modified. The state, overlay, and log directories are restricted to the current user (mode `700`). A custom `MOCHI_GUI_STATE_DIR` must be a dedicated directory owned by the current user; shared/system directories, symlink paths, and existing directories with broader permissions are rejected rather than chmodded. PID records are checked against a unique process identity before any signal is sent. Stale or mismatched records are ignored; unrelated processes are not adopted or terminated.

## 4. Open noVNC in a browser

1. In the Codespaces **Ports** panel, locate port `6080`.
2. Set its visibility to **Private**. Do not set it to Public.
3. Open the forwarded URL shown by Codespaces, adding `/vnc.html` if the browser does not open the noVNC client automatically.
4. The browser connects to the noVNC client, which proxies the VNC connection inside the Codespace.

On phones and tablets, the mobile entry point provides a portrait `480x900` remote desktop with a `440x820` Mochi window. The first noVNC page load sets **Local Scaling** as the default only when that browser has no saved scaling preference. This fits the complete portrait desktop into the available browser viewport. To inspect a smaller region, open the noVNC **Settings** panel and change **Scaling Mode**. noVNC saves that choice in browser storage, and the startup page preserves it on later visits; choose **Local Scaling** again to restore the fit-to-window behavior. The stock noVNC toolbar and touch controls remain available.

Do not forward port `5901`. It is the loopback-only VNC endpoint used internally by websockify. Only port `6080` is intended for Codespaces forwarding.

## 5. Start the desktop profile (optional)

For a conventional desktop-sized remote session, use the original GUI script and launch Mochi separately:

```bash
./scripts/codespaces/start-gui.sh
DISPLAY=:1 npm run dev --workspace @mochi/desktop
```

The desktop profile keeps the `1280x800x24` Xvfb display and the default `1000x700` Electron window. The original `start-gui.sh` remains available and does not launch the application.

## 6. Stop the GUI services

The mobile launcher stops the managed GUI services automatically when Mochi exits or the terminal receives `Ctrl+C`. For the desktop profile, or if you need to stop the services independently, run this from the repository root:

```bash
./scripts/codespaces/stop-gui.sh
```

Shutdown runs in reverse service order. It signals only PIDs whose current process identity still matches the recorded identity, using Linux pidfds to avoid PID-reuse races. Re-running the stop script is safe; if no managed instance exists, it reports that there is nothing to stop.

If the script reports that it could not safely signal a process, it preserves that process's PID record. Do not delete the record or kill the PID manually until you have checked the process identity and logs.

## 7. Configuration overrides

The defaults are intended for the documented Codespaces setup. Advanced users may override these values for a specific environment:

| Variable | Default | Purpose |
|---|---:|---|
| `MOCHI_GUI_DISPLAY` | `:1` | X display number; use the same value when launching Electron. |
| `MOCHI_GUI_VNC_PORT` | `5901` | Loopback-only VNC port. |
| `MOCHI_GUI_WEB_PORT` | `6080` | Loopback-only noVNC/websockify port; forward this port as Private. |
| `MOCHI_GUI_SCREEN_GEOMETRY` | `1280x800x24` | Xvfb screen geometry for the generic GUI script; the mobile entry point defaults to `480x900x24`. |
| `MOCHI_GUI_READY_TIMEOUT` | `15` | Maximum readiness wait in seconds for each service. |
| `MOCHI_GUI_STATE_DIR` | XDG runtime directory or `/tmp` | Dedicated private directory for PID records, lock, and logs; it must be owned by the current user and mode `700`. |
| `MOCHI_GUI_NOVNC_WEB_ROOT` | `/usr/share/novnc` | Directory containing `vnc.html` and the noVNC web assets. |

For example, to use another display, set it for both startup and the Electron command:

```bash
MOCHI_GUI_DISPLAY=:2 ./scripts/codespaces/start-gui.sh
DISPLAY=:2 npm run dev --workspace @mochi/desktop
```

The selected display and ports must be free. If a display socket, display lock, or port is already in use, the script fails rather than stopping or adopting the existing process.

## 8. Security notes

- Keep Codespaces port `6080` **Private**. Never expose the noVNC endpoint publicly.
- Do not forward port `5901`; it is intended only for loopback communication inside the Codespace.
- x11vnc is configured with `-localhost`; websockify listens on `127.0.0.1`.
- Xvfb uses `-nolisten tcp -ac`: it does not open a TCP X11 listener, but it allows local Unix-socket clients without an Xauthority cookie. Do not run untrusted processes in the same Codespace while this desktop is active.
- The VNC server is configured without a VNC password because it is loopback-only and browser access is expected to pass through GitHub's authenticated Private port forwarding. This is not a safe configuration for a publicly reachable VNC service.
- Do not share the forwarded URL with people who do not already have authorized Codespaces access.
- Do not add passwords, access tokens, or other secrets to these scripts or to shell history.

## 9. Troubleshooting

### A prerequisite is missing

Re-run the package installation command in section 2. Confirm `Xvfb`, `openbox`, `x11vnc`, `websockify`, `python3`, and `flock` are on `PATH`, and that `/usr/share/novnc/vnc.html` exists.

### A display or port is already in use

The script reports the conflicting display or port and exits without terminating the existing process. Inspect the Codespace's running processes and listening sockets before deciding what to stop. Do not use broad `pkill` or `killall` commands.

### A service does not become ready

Inspect the corresponding file under the runtime state's `logs/` directory. The script reports the log path when a process exits or a readiness timeout occurs. Correct the underlying package, display, or port issue, then run the start script again.

### The browser shows a blank page or cannot connect

- Confirm port `6080` is forwarded and marked **Private**.
- Open `/vnc.html` on the forwarded URL.
- Confirm the websockify and x11vnc logs do not show startup errors.
- If startup reports missing noVNC assets, confirm the configured web root contains `vnc.html` and the `app/`, `core/`, and `vendor/` directories.
- Do not try to connect the browser directly to port `5901`.

### The browser desktop opens, but Electron does not appear

- For the mobile profile, run `./scripts/codespaces/start-gui-mobile.sh`; for the desktop profile, run `DISPLAY=:1 npm run dev --workspace @mochi/desktop` after `start-gui.sh`.
- Confirm that the display value matches `MOCHI_GUI_DISPLAY` used at startup.
- Check the Electron terminal output and the Xvfb/Openbox logs.
- If the GUI services were stopped, start them again before launching Electron.

## References

- [Ubuntu 24.04 `novnc` package](https://packages.ubuntu.com/noble/novnc)
- [Ubuntu 24.04 `websockify` package](https://packages.ubuntu.com/noble/websockify)
