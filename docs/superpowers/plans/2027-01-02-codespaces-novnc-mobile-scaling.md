# Codespaces noVNC Mobile Scaling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make the Codespaces noVNC desktop fit mobile browser viewports by default without changing the remote display resolution or modifying package-managed files.

**Architecture:** Add a small Bash helper that prepares a private runtime webroot overlay. It copies `vnc.html` and injects a bootstrap that seeds `localStorage.resize = "scale"` only when no user preference exists; it symlinks the installed `app/`, `core/`, and `vendor/` assets. Keep the existing Xvfb, VNC, websockify lifecycle and loopback binding unchanged; point websockify at the overlay.

**Tech Stack:** Bash, Ubuntu 24.04 system noVNC package, GitHub Actions.

**Spec:** `docs/superpowers/specs/2027-01-02-codespaces-novnc-mobile-scaling-design.md`

## Global Constraints

- Keep `MOCHI_GUI_DISPLAY`, `MOCHI_GUI_NOVNC_WEB_ROOT`, and existing port settings compatible.
- Keep the runtime overlay and patched entry page inside the existing private state directory (mode 700).
- Copy only the `vnc.html` entry point into the overlay and symlink `app/`, `core/`, and `vendor/`; do not copy or alter the installed package tree.
- Seed `localStorage.resize` to `scale` only when unset; do not use `defaults.json` or `mandatory.json` with the supported noVNC 1.3.0 package.
- Do not add application dependencies or change the Xvfb `1280x800x24` resolution.
- Preserve startup idempotency, readiness, cleanup, loopback-only binding, and Private Codespaces port guidance.

## Review Focus

- Missing or incomplete noVNC assets: startup must fail with an actionable message before starting services.
- Existing runtime overlay contents: repeated startup must regenerate the runtime entry page without following or overwriting unexpected filesystem objects.
- Package-managed `vnc.html`: it must remain untouched; only the private runtime copy receives the bootstrap.
- User preference: a saved `resize` value must never be overwritten by the bootstrap.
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
- Helper: `prepare-novnc-webroot.sh SOURCE_WEB_ROOT RUNTIME_WEB_ROOT`; exits non-zero with a clear error if required assets, the noVNC 1.3.0 entry-point marker, or destination constraints are invalid.
- Startup invokes the helper through Bash with `MOCHI_GUI_NOVNC_WEB_ROOT` and `$STATE_DIR/novnc-webroot`, then starts websockify with the runtime webroot.

- [x] **Step 1: Write the failing integration test first.**
  - Test a fixture containing `vnc.html`, `app/`, `core/`, and `vendor/`.
  - Assert the overlay contains a patched runtime `vnc.html`, links `app/`, `core/`, and `vendor/` to the source, leaves the package-managed `vnc.html` unchanged, and is idempotent.
  - Execute the injected bootstrap with a mocked `localStorage`; verify it seeds `resize=scale` only when no user preference exists and preserves a saved value such as `off`.
  - Assert a missing required asset fails and does not create a usable overlay.
  - Add the test to the Linux CI job.

- [x] **Step 2: Run the test before implementation (RED).**
  - Run: `bash scripts/codespaces/test-prepare-novnc-webroot.sh`
  - Expected: FAIL because `prepare-novnc-webroot.sh` does not exist yet.

- [x] **Step 3: Implement the overlay helper and wire startup.**
  - Validate the source root and required `vnc.html`, `app/`, `core/`, and `vendor/`.
  - Reject a symlink destination and unexpected collisions for the managed runtime entry/assets.
  - Generate a runtime copy of `vnc.html` with a guarded localStorage bootstrap inserted before the stock `app/ui.js` module script; atomically replace the runtime entry page.
  - Symlink the installed `app/`, `core/`, and `vendor/` assets; do not generate `defaults.json` because Ubuntu 24.04's noVNC 1.3.0 does not support it.
  - Invoke the helper before starting GUI processes and pass the overlay to websockify. Keep all existing process arguments and readiness checks unchanged.

- [x] **Step 4: Update the Codespaces guide.**
  - Explain that noVNC defaults to Local scaling only when no browser preference exists.
  - Explain that the stock noVNC Settings controls save user-selected scaling/viewport behavior.
  - Remove the instruction that phone users must rely on browser zoom/rotation.

- [ ] **Step 5: Run focused and full verification (GREEN).**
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
- The repository could not be cloned into the local execution environment. The helper and fixture test were mirrored into an isolated temporary directory for focused local execution; repository-wide commands are verified through GitHub Actions.
- RED: GitHub Actions run [#53301805125](https://github.com/DataAmber/Mochi/actions/runs/53301805125) failed at the newly added Linux GUI script test with exit 127 because the helper did not yet exist; this is the expected pre-implementation failure. The macOS and Windows jobs passed.
- noVNC compatibility correction: Ubuntu 24.04 provides noVNC 1.3.0; upstream release notes identify `defaults.json` support as a 1.6.0 feature. The 1.3.0 UI reads URL and saved browser settings, so the design now seeds `localStorage.resize` only when absent.
- RED (corrected behavior): the updated local fixture test failed against the earlier helper because it symlinked `vnc.html` instead of generating the patched runtime copy. The new implementation passes the fixture test locally with the helper at mode 100644, invoked through Bash.
- Local integration: the fixture overlay was served through the installed websockify process; HTTP requests for the patched `vnc.html` and symlinked `app/`, `core/`, and `vendor/` assets all succeeded.
- Static self-review: the diff contains only the seven planned files, has no trailing whitespace, preserves Xvfb `1280x800x24`, preserves x11vnc loopback binding, and points websockify only at the private runtime overlay. No remaining Critical or Important findings.
- CI run [#53302584729](https://github.com/DataAmber/Mochi/actions/runs/53302584729): Ubuntu 24.04 and Windows jobs passed; macOS job was queued when PR #26 was opened. Step 5 remains open until the matrix completes.
- Live Codespaces startup and real phone/desktop browser interaction remain unverified and are explicitly called out in PR #26.
- Mobile/desktop browser interaction requires a live Codespaces session and remains unverified unless manually exercised.
