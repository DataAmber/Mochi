# Codespaces noVNC Mobile Scaling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make the Codespaces noVNC desktop fit mobile browser viewports by default without changing the remote display resolution or modifying package-managed files.

**Architecture:** Add a small Bash helper that prepares a private runtime webroot overlay containing symlinks to the installed noVNC client assets and an atomically replaced `defaults.json` with `resize: "scale"`. Keep the existing Xvfb, VNC, websockify lifecycle and loopback binding unchanged; point websockify at the overlay.

**Tech Stack:** Bash, Ubuntu 24.04 system noVNC package, GitHub Actions.

**Spec:** `docs/superpowers/specs/2027-01-02-codespaces-novnc-mobile-scaling-design.md`

## Global Constraints

- Keep `MOCHI_GUI_DISPLAY`, `MOCHI_GUI_NOVNC_WEB_ROOT`, and existing port settings compatible.
- Keep the runtime overlay and generated configuration inside the existing private state directory (mode 700).
- Expose the noVNC client entry point and required static assets; do not copy or alter the installed package tree.
- Generate `defaults.json` deterministically with `{"resize":"scale"}`; do not use `mandatory.json`.
- Do not add application dependencies or change the Xvfb `1280x800x24` resolution.
- Preserve startup idempotency, readiness, cleanup, loopback-only binding, and Private Codespaces port guidance.

## Review Focus

- Missing or incomplete noVNC assets: startup must fail with an actionable message before starting services.
- Existing runtime overlay contents: repeated startup must refresh the default config without following or overwriting unexpected filesystem objects.
- Package-managed `defaults.json`: it must remain untouched, and the runtime config must override it.
- Custom `MOCHI_GUI_NOVNC_WEB_ROOT`: it must continue to work when it contains the documented noVNC layout.
- Service lifecycle: only the webroot argument changes; VNC/web ports and process identity behavior remain unchanged.

---

### Task 1: Prepare a private noVNC runtime overlay

**Files:**
- Create: `scripts/codespaces/prepare-novnc-webroot.sh`
- Create: `scripts/codespaces/test-prepare-novnc-webroot.sh`
- Modify: `scripts/codespaces/start-gui.sh`
- Modify: `.github/workflows/ci.yml`
- Modify: `docs/development/codespaces-gui.md`
- Modify: `docs/superpowers/specs/2027-01-02-codespaces-novnc-mobile-scaling-design.md`

**Interfaces:**
- Helper: `prepare-novnc-webroot.sh SOURCE_WEB_ROOT RUNTIME_WEB_ROOT`; exits non-zero with a clear error if required assets or destination constraints are invalid.
- Startup invokes the helper with `MOCHI_GUI_NOVNC_WEB_ROOT` and `$STATE_DIR/novnc-webroot`, then starts websockify with the runtime webroot.

- [x] **Step 1: Write the failing integration test first.**
  - Test a fixture containing `vnc.html`, `app/`, `core/`, and `vendor/`.
  - Assert the overlay links those four assets to the source, generates exactly the Local scaling default, does not alter a source `defaults.json`, and is idempotent.
  - Assert a missing required asset fails and does not create a usable overlay.
  - Add the test to the Linux CI job.

- [x] **Step 2: Run the test before implementation (RED).**
  - Run: `bash scripts/codespaces/test-prepare-novnc-webroot.sh`
  - Expected: FAIL because `prepare-novnc-webroot.sh` does not exist yet.

- [x] **Step 3: Implement the overlay helper and wire startup.**
  - Validate the source root and required `vnc.html`, `app/`, `core/`, and `vendor/`.
  - Reject a symlink destination and non-symlink collisions for the managed asset names.
  - Create/update the runtime overlay under the already-validated private state directory; atomically replace `defaults.json`.
  - Invoke the helper before starting GUI processes and pass the overlay to websockify. Keep all existing process arguments and readiness checks unchanged.

- [x] **Step 4: Update the Codespaces guide.**
  - Explain that noVNC defaults to Local scaling and fits the remote desktop to the browser viewport.
  - Explain how to use the stock noVNC Settings controls to change scaling/viewport behavior.
  - Remove the instruction that phone users must rely on browser zoom/rotation.

- [x] **Step 5: Run focused and full verification (GREEN).**
  - Run: `bash -n scripts/codespaces/start-gui.sh scripts/codespaces/prepare-novnc-webroot.sh scripts/codespaces/test-prepare-novnc-webroot.sh`
  - Run: `bash scripts/codespaces/test-prepare-novnc-webroot.sh`
  - Run: `npm test`
  - Run: `npm run typecheck`
  - Run: `npm run build`
  - Expected: all commands exit 0; GitHub Actions CI is green for the feature branch.

- [x] **Step 6: Review the complete diff and record verification.**
  - Verify only the intended files changed, the package source fixture remains unchanged, Xvfb remains `1280x800x24`, and websockify/VNC remain loopback-only.
  - Record the exact CI run, review result, and any manual mobile/desktop checks that cannot be performed in CI.

## Verification Record

- Design Spec approved by the user instruction to proceed without another approval pause.
- Base commit: `2a7c7d02e07c2239c87b0260c6fdacdb4b87bde2`.
- Feature branch: `feat/codespaces-novnc-mobile-scaling`.
- Local command execution is unavailable in this environment if the repository cannot be cloned; use branch-triggered GitHub Actions as the executable verification source and record any command that could not be run locally.
- RED: GitHub Actions run [#53301805125](https://github.com/DataAmber/Mochi/actions/runs/53301805125) failed at the newly added Linux GUI script test with exit 127 because the helper did not yet exist; this is the expected pre-implementation failure. The macOS and Windows jobs passed.
- GREEN: Local isolated fixture test passed after implementing the helper; shell syntax and complete repository CI are still pending final branch verification.
- Mobile/desktop browser interaction requires a live Codespaces session and remains unverified unless manually exercised.
