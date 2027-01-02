# Codespaces noVNC Mobile Scaling — Design

- **Status:** In Progress
- **Related issue:** [#25 — Improve Codespaces noVNC usability on mobile screens](https://github.com/DataAmber/Mochi/issues/25)
- **Branch:** `feat/codespaces-novnc-mobile-scaling`
- **Base:** `main` at `2a7c7d02e07c2239c87b0260c6fdacdb4b87bde2`

## Intent

Make the complete Mochi Electron desktop visible by default in a phone browser when opened through the Codespaces-forwarded noVNC page. Preserve practical touch access to the noVNC toolbar and allow users to change scaling/viewport behavior when they need closer inspection.

This is a Codespaces development-environment improvement only. It does not change Mochi application behavior.

## Current behavior

- `scripts/codespaces/start-gui.sh` starts Xvfb at a fixed `1280x800x24` resolution.
- websockify serves the installed noVNC directory directly from `MOCHI_GUI_NOVNC_WEB_ROOT` (default `/usr/share/novnc`).
- The documentation tells phone users to use browser zoom/rotation; noVNC's default scaling is not configured by the repository.

## Goals

1. Default noVNC to **Local scaling** (`resize: "scale"`) so the remote desktop fits the browser viewport without changing the remote Xvfb resolution.
2. Keep the stock noVNC UI, including its mobile touch controls and toolbar.
3. Preserve the user's ability to change noVNC scaling and viewport settings through its Settings/toolbar controls.
4. Avoid modifying files owned by the Ubuntu `novnc` package.
5. Keep existing Codespaces port visibility, loopback binding, VNC, and process-lifecycle security behavior unchanged.
6. Document the effective mobile and desktop behavior and how to switch modes.

## Non-goals

- Dynamically changing Xvfb resolution based on the connecting browser.
- Replacing or forking the noVNC UI.
- Adding custom mobile gestures, a new toolbar, or application-side responsive behavior.
- Changing the default desktop resolution, Electron window, VNC port, or Codespaces port visibility.
- Supporting non-Ubuntu-24.04 environments beyond the existing documented support.

## Approaches considered

### A. Configure noVNC Local scaling by default — selected

Use noVNC's supported `defaults.json` setting `{"resize":"scale"}`. noVNC documents `resize` values `off`, `scale`, and `remote`; `scale` is client-side local scaling. The remote Xvfb display remains `1280x800`.

The startup script will serve a private runtime overlay under its existing mode-700 state directory. The overlay will expose the installed noVNC client entry point (`vnc.html`) and its required `app/`, `core/`, and `vendor/` asset directories through symbolic links, while providing a generated `defaults.json`. This avoids writing into the package-managed `/usr/share/novnc` tree. websockify will serve this overlay instead of the package directory.

The stock noVNC toolbar remains responsible for user-controlled settings. Users can change scaling/viewport settings when they need to inspect a smaller region; mobile touch controls remain those provided by noVNC.

**Trade-off:** A small amount of startup setup is required to construct the overlay. In return, the behavior is deterministic, package files remain untouched, and no new dependency or custom frontend is introduced.

### B. Change Xvfb to a phone-sized resolution

Rejected because it would reduce the usable desktop area for desktop users and would change the remote session for every client, not just the phone browser.

### C. Maintain a custom noVNC page

Rejected because the stock noVNC application already supports scaling, touch interaction, and toolbar controls. A custom page would duplicate upstream behavior and create an ongoing maintenance burden.

## Implementation constraints

- Keep `MOCHI_GUI_DISPLAY`, `MOCHI_GUI_NOVNC_WEB_ROOT`, and existing port settings compatible.
- Keep the runtime overlay and generated configuration inside the existing private state directory.
- Expose only `vnc.html`, `app/`, `core/`, and `vendor/` from the installed noVNC client; do not copy or alter the installed package tree.
- Generate configuration deterministically and fail with an actionable error if required noVNC assets are missing or the overlay cannot be prepared.
- Do not use `mandatory.json`: users must remain able to change settings.
- Do not add application dependencies.
- Keep startup idempotency, service readiness, cleanup, and security guarantees intact.

## Acceptance criteria

1. On a phone browser, the default noVNC session locally scales the complete `1280x800` remote desktop to the available browser viewport, avoiding horizontal/vertical hunting.
2. The noVNC toolbar remains reachable and operable with touch; its standard keyboard and touch controls remain available.
3. Users can change noVNC scaling/viewport settings to inspect content more closely and return to the default fit-to-window behavior.
4. Desktop browsers continue to use the unchanged `1280x800` remote desktop and can use the full browser window.
5. The startup script serves a runtime `defaults.json` containing the Local scaling default without modifying the installed noVNC package directory.
6. Existing loopback-only VNC/websockify binding, Private Codespaces port guidance, and process lifecycle behavior remain unchanged.
7. The Codespaces GUI guide accurately describes the default scaling behavior and how to change it.

## Verification strategy

- Validate shell syntax and the generated runtime overlay/configuration.
- Exercise startup against the documented Ubuntu 24.04 noVNC layout, confirming websockify serves the overlay and noVNC can load its assets.
- Verify that the installed noVNC directory is unchanged.
- Manually verify phone and desktop browser behavior, including toolbar/touch interaction and user-controlled scaling/viewport changes.
- Run the repository CI workflow for the feature branch and record the exact run and remaining manual checks in the implementation Plan.

## References

- [noVNC deployment documentation](https://novnc.com/noVNC/docs/EMBEDDING.html): `defaults.json` and the supported `resize` values.
- [noVNC project](https://novnc.com/noVNC/): mobile browser support, scaling, clipping, and touch gestures.
