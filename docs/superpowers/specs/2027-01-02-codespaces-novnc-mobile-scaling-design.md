# Codespaces noVNC Mobile Usability — Design

- **Status:** In Review
- **Related issue:** [#25 — Improve Codespaces noVNC usability on mobile screens](https://github.com/DataAmber/Mochi/issues/25)
- **Branch:** `feat/codespaces-novnc-mobile-scaling`
- **Base:** `main` at `2a7c7d02e07c2239c87b0260c6fdacdb4b87bde2`

## Intent

Provide a phone-first Codespaces development desktop for the primary maintainer, who uses a phone for almost all development and browsing. The phone workflow must be a single command that starts the remote desktop and the Mochi Electron app, with a portrait-sized workspace that is readable without shrinking a conventional desktop to phone width.

This is a Codespaces development-environment improvement only. It does not redesign Mochi's product UI or replace noVNC.

## Current behavior

- `scripts/codespaces/start-gui.sh` starts Xvfb at `1280x800x24`.
- Mochi Electron opens at `1000x700`.
- The app must be started separately with `npm run dev --workspace @mochi/desktop`.
- Ubuntu 24.04 supplies noVNC 1.3.0. Its UI reads the `resize` setting from URL/browser storage and does not support `defaults.json`.
- noVNC Local Scaling is not configured by the repository.

## Goals

1. Add a dedicated `start-gui-mobile.sh` entry point for the phone-first workflow.
2. Start the GUI services and Mochi Electron development app from that one command.
3. Use a portrait `480x900x24` Xvfb display and a `440x820` Electron window for the mobile profile.
4. Default noVNC to Local Scaling only when the browser has no saved scaling preference.
5. Keep the existing desktop entry point at `1280x800x24` with the normal `1000x700` Electron window.
6. Keep the stock noVNC toolbar/touch controls, and preserve the user's ability to change scaling.
7. Preserve loopback-only VNC/websockify binding, Private Codespaces port guidance, and safe process lifecycle behavior.
8. Keep the implementation small: share the existing GUI service lifecycle instead of duplicating it.

## Non-goals

- Replacing or forking the noVNC UI.
- Building a custom mobile toolbar or gesture system.
- Dynamically detecting arbitrary phone models or browser viewport sizes.
- Redesigning the Mochi product interface for all mobile devices.
- Changing the existing desktop workflow or adding application dependencies.

## Design

### Shared GUI service lifecycle

Keep `start-gui.sh` as the single implementation of Xvfb, Openbox, x11vnc, websockify, readiness checks, PID identity validation, and cleanup. Add a validated `MOCHI_GUI_SCREEN_GEOMETRY` override whose default remains `1280x800x24`. If an already-managed healthy display has a different geometry from the requested one, fail with an actionable instruction to close the app and stop the old GUI before switching profiles; do not silently reuse the wrong display size.

### Phone-first entry point

Add `start-gui-mobile.sh` as a small wrapper that:
- Sets `MOCHI_GUI_PROFILE=mobile`.
- Defaults `MOCHI_GUI_SCREEN_GEOMETRY=480x900x24`.
- Exports the same `DISPLAY` used by the shared GUI service script.
- Starts the shared GUI services.
- Runs `npm run dev --workspace @mochi/desktop` in the foreground.
- Stops the managed GUI services on normal exit, failure, or Ctrl+C.

The Electron main process uses a `440x820` BrowserWindow only when `MOCHI_GUI_PROFILE=mobile`; otherwise it retains `1000x700`. The app's Workspace view uses flexible padding, wrapping header controls, and breakable long paths so the narrow window does not create avoidable overflow.

### noVNC compatibility

Ubuntu 24.04 provides noVNC 1.3.0. Its UI reads the `resize` setting from the URL or saved browser preference; `defaults.json` support was introduced in 1.6.0. The private runtime webroot overlay therefore injects a guarded bootstrap into a copied `vnc.html` that sets `localStorage.resize = "scale"` only when unset. It links the installed `app/`, `core/`, and `vendor/` assets and never modifies package-managed files.

The same Local Scaling default applies to the desktop profile, while the mobile profile's smaller portrait framebuffer avoids reducing a 1280-pixel desktop to unreadable phone-sized content. A user preference saved by noVNC remains authoritative.

## Acceptance criteria

1. Running `./scripts/codespaces/start-gui-mobile.sh` starts the managed GUI and Mochi Electron without a second terminal command.
2. The mobile profile uses Xvfb `480x900x24` and an Electron window of `440x820`.
3. The Mochi Workspace view wraps controls and long paths within a narrow window.
4. noVNC defaults to Local Scaling only when no saved preference exists; a saved preference is preserved.
5. The existing `start-gui.sh` continues to use `1280x800x24` and Electron retains `1000x700` when no mobile profile is set.
6. The noVNC toolbar remains reachable and its standard touch controls remain available.
7. VNC and websockify remain loopback-only; Codespaces port `6080` remains Private.
8. The mobile wrapper stops the managed GUI services when its foreground Electron process exits.
9. The Codespaces GUI guide documents both workflows and the profile-switching requirement.

## Verification strategy

- Shell syntax checks for all GUI scripts.
- Fixture tests for the noVNC runtime overlay, including default preference and preservation of an existing preference.
- A mocked wrapper test proving mobile environment defaults, one-command Electron launch, and GUI cleanup.
- Electron main-process test for mobile versus desktop BrowserWindow dimensions.
- Renderer test for narrow-window wrapping styles.
- Full repository CI: tests, typecheck, and build on the configured OS matrix.
- Live Codespaces and real phone browser behavior are UAT checks; CI cannot establish actual touch/toolbar ergonomics or visual readability.

## References

- [Ubuntu 24.04 noVNC package](https://packages.ubuntu.com/noble/novnc)
- [noVNC 1.3.0 source](https://github.com/novnc/noVNC/tree/v1.3.0)
- [noVNC release notes](https://github.com/novnc/noVNC/releases)
