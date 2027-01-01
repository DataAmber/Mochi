# Development Reference Materials — Design Spec

**Status:** In Review

## 1. Intent

Add two reusable development reference materials to the Mochi repository:

1. An optional sample of ChatGPT Project Instructions for AI-assisted software development.
2. A practical Codespaces GUI guide with scripts to start and stop a browser-accessible desktop for running the Mochi Electron application.

These materials preserve useful development practices and environment setup knowledge. They are references, not new mandatory project policies or product features.

## 2. Goals

- Provide a copyable example of project-level instructions for AI-assisted development.
- Make the previously discussed and proposed Codespaces GUI/VNC setup repeatable across sessions and Codespaces; the setup has not yet been verified in a Codespaces environment.
- Keep the setup isolated from Mochi's product runtime and dependencies.
- Document installation, startup, shutdown, browser/mobile access, security, and troubleshooting.

## 3. Deliverables and Locations

### 3.1 AI Development Project Instructions Sample

Create `docs/examples/chatgpt-project-instructions.md`.

- Include the current Mochi Development Project instruction text as a reusable sample.
- Clearly label it as an example/reference that users may adapt, not a mandatory Mochi specification or repository policy.
- Do not link it from `AGENTS.md` as a required rule.
- Keep it separate from product documentation and engineering conventions.

### 3.2 Codespaces GUI Guide

Create `docs/development/codespaces-gui.md`.

Document the proposed GUI environment for the Mochi Electron app; this setup has not yet been verified in a Codespaces environment:

- Ubuntu 24.04 Codespaces environment.
- Xvfb for a virtual X display, using `DISPLAY=:1`.
- Openbox as the lightweight window manager.
- x11vnc as the VNC server.
- noVNC and websockify for browser access.
- Codespaces forwarded port `6080`, configured as **Private**.
- Starting the Mochi desktop app from the Codespaces terminal with `DISPLAY=:1 npm run dev --workspace @mochi/desktop` (or an equivalent explicit export followed by the command).

The guide must cover prerequisites and package installation, starting and stopping the environment, opening it in a browser including on mobile, port-forwarding configuration, security considerations, and common troubleshooting.

### 3.3 Startup and Shutdown Scripts

Create:

- `scripts/codespaces/start-gui.sh`
- `scripts/codespaces/stop-gui.sh`

The scripts must:

- Start and stop Xvfb, Openbox, x11vnc, and noVNC/websockify in the documented order.
- Be safe to run repeatedly; startup must detect an already-running managed instance rather than create duplicate services.
- Track only processes started/managed by these scripts. Shutdown must not terminate unrelated user processes.
- Report actionable errors when prerequisites are missing or startup fails.
- Clean up partially started services if startup fails.
- Avoid requiring changes to `package.json`, application code, or product dependencies.

## 4. Runtime and Security Constraints

- This is a Codespaces development convenience only; it is not part of the Mochi product.
- Do not add runtime or development dependencies to the application workspaces solely for this setup.
- Keep the VNC service local to the Codespace; browser access is provided through the noVNC endpoint on port `6080`.
- The forwarded port must be configured as **Private**. Do not document or recommend Public forwarding.
- Do not embed VNC passwords, access tokens, or other secrets in scripts or documentation.
- Do not weaken Codespaces/GitHub access controls or expose the VNC service directly to the public internet.

## 5. Non-goals

- No changes to Mochi product behavior, UI, Electron architecture, or application dependencies.
- No changes to root `AGENTS.md`, `docs/PROJECT_PLAN.md`, or existing engineering rules.
- No automatic launch of the Mochi application from the GUI startup script; users start the app separately from the terminal.
- No support promise for environments other than the documented Codespaces Ubuntu 24.04 environment.
- No CI workflow changes.

## 6. Approaches

### Selected: One documentation-focused Feature Spec with an isolated development helper

Keep the two reference documents and their related GUI scripts in one Feature Spec because they are independent reference materials but share the same purpose: preserving reusable AI-assisted development practices for this repository and future projects.

The scripts are limited to the Codespaces GUI guide and remain outside the application runtime. The Project Instructions sample is explicitly non-binding.

Separate Specs would add process overhead without creating independently valuable product capabilities. Putting either document into `AGENTS.md` would incorrectly turn optional reference material into mandatory repository policy.

## 7. Acceptance Criteria

### Project Instructions Sample

- [ ] The sample exists at `docs/examples/chatgpt-project-instructions.md`.
- [ ] It contains the agreed Mochi Development Project instruction example.
- [ ] It clearly states that it is optional reference material, not a mandatory project specification.
- [ ] It does not alter or duplicate the authoritative rules in `AGENTS.md`.

### Codespaces GUI Documentation

- [ ] The guide exists at `docs/development/codespaces-gui.md`.
- [ ] It documents the Ubuntu 24.04 / Xvfb / Openbox / x11vnc / noVNC setup and `DISPLAY=:1`.
- [ ] It documents port `6080` and explicitly requires Private forwarding.
- [ ] It explains installation, startup, shutdown, browser/mobile access, security, and troubleshooting.
- [ ] Its commands and paths match the delivered scripts.

### Scripts

- [ ] Both scripts exist at the specified paths and are executable.
- [ ] Both scripts pass `bash -n`.
- [ ] Startup is repeatable and does not create duplicate managed processes.
- [ ] Shutdown affects only processes started by these scripts.
- [ ] Startup failure cleans up processes already started by the script.
- [ ] A Codespaces smoke test confirms the desktop services start, the noVNC page is reachable through the Private forwarded port, and the Mochi Electron app can be displayed.
- [ ] No application package manifests, product source files, or CI workflows are changed.

## 8. Builder Decisions

The implementation may choose appropriate PID-file/runtime-state locations, process readiness checks, logging details, and exact package-install commands, provided the runtime, security, repeatability, and acceptance requirements above are met.

The guide and scripts must be reviewed together for consistency. If the actual Codespaces base image differs from Ubuntu 24.04, report the discrepancy rather than silently broadening support.

No implementation work is included in this Spec-only change. The documentation and scripts are delivered in the subsequent implementation of this approved Spec.
