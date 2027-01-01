# Development Reference Materials Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the approved optional AI-development instruction sample, Codespaces GUI guide, and safe repeatable GUI lifecycle scripts.

**Architecture:** Keep the instruction sample and GUI guide as standalone reference documents. Keep GUI process management in two Bash scripts under `scripts/codespaces/`, with private runtime state and PID ownership checks; do not add application dependencies or product code.

**Tech Stack:** Markdown, Bash, Ubuntu 24.04 Codespaces tools (Xvfb, Openbox, x11vnc, noVNC, websockify), standard shell utilities.

**Spec:** `docs/superpowers/specs/project-documentation/2027-01-01-development-reference-materials.md`

## Global Constraints

- This is a Codespaces development convenience only; it is not part of the Mochi product.
- The documented target is Ubuntu 24.04 Codespaces; if the actual base image differs, report it rather than silently broadening support.
- Use `DISPLAY=:1`.
- Keep x11vnc bound to localhost; expose browser access only through noVNC/websockify on port `6080`.
- Configure forwarded port `6080` as **Private**; never recommend Public forwarding.
- Do not embed VNC passwords, access tokens, or other secrets.
- Do not change `package.json`, application code, product dependencies, `AGENTS.md`, `docs/PROJECT_PLAN.md`, or CI workflows.
- Do not automatically launch the Electron application from the GUI startup script.
- Shutdown must affect only processes verifiably started and tracked by these scripts.

## Review Focus

- A stale PID file or reused PID must not cause an unrelated process to be terminated — test mismatched process identity and stale state.
- A pre-existing unmanaged X display or occupied port must cause a clear failure without being stopped — test conflicts before launch.
- A missing executable must fail with an actionable dependency message and no leaked processes — test each missing prerequisite class.
- A failure after one or more services start must clean up only the processes started in that attempt — inject startup failures at each service boundary.
- Repeated start/stop calls must remain safe — test start twice, stop twice, and start after stop.

---

## File-level Change Plan

### Create
- `docs/examples/chatgpt-project-instructions.md` — optional, adaptable sample based on the Mochi Development Project instructions supplied for this project.
- `docs/development/codespaces-gui.md` — installation, lifecycle, browser/mobile access, Private port forwarding, security, and troubleshooting.
- `scripts/codespaces/start-gui.sh` — prerequisite checks, managed service startup, readiness checks, PID/log state.
- `scripts/codespaces/stop-gui.sh` — ownership-checked shutdown and runtime-state cleanup.

### Modify
- `docs/superpowers/specs/project-documentation/2027-01-01-development-reference-materials.md` — correct the unsupported phrase “previously validated” to state that the configuration was previously discussed/proposed and remains subject to environment verification. Do not change the approved scope or acceptance criteria.

No other tracked files should change.

---

### Task 1: Correct the Spec's validation claim

**Files:**
- Modify: `docs/superpowers/specs/project-documentation/2027-01-01-development-reference-materials.md`

- [ ] Replace “previously validated” / “previously validated for the Mochi Electron app” with wording that accurately says the setup was previously discussed or proposed, not yet verified in Codespaces.
- [ ] Keep Ubuntu 24.04 as the Spec's target; explicitly preserve the existing requirement to report a different actual base image rather than silently broadening support.
- [ ] Re-read the complete Spec and confirm no other statement implies that scripts or the Codespaces GUI have already been implemented or tested.

**Verification:** Fetch the updated file from the feature branch and inspect the changed lines and full surrounding sections.

### Task 2: Add the optional Project Instructions sample

**Files:**
- Create: `docs/examples/chatgpt-project-instructions.md`

- [ ] Create the sample from the Mochi Development Project instructions supplied in this project context; do not copy hidden assistant instructions, conversation summaries, or unrelated personal context.
- [ ] Add a clear notice at the top that this is optional reference material, intended to be adapted, and is not mandatory Mochi policy.
- [ ] Preserve the practical sections on repository/spec authority, SDD, Superpowers workflow, implementation ownership, verification discipline, and Editor collaboration.
- [ ] Avoid duplicating or redefining repository rules beyond what the sample itself needs to demonstrate.

**Verification:** Review the sample against the source instructions and confirm the optional/non-binding notice is unambiguous.

### Task 3: Define and test the GUI process lifecycle scripts

**Files:**
- Create: `scripts/codespaces/start-gui.sh`
- Create: `scripts/codespaces/stop-gui.sh`
- Test: temporary shell test harness outside the repository (not committed)

**Interfaces:**
- `start-gui.sh` starts Xvfb, Openbox, x11vnc, then websockify/noVNC, in that order.
- `stop-gui.sh` stops only recorded processes whose current process identity still matches the expected managed command.
- Both scripts use the same private runtime-state directory and consistent PID/log naming.

- [ ] Write a temporary test harness that places controlled fake service executables first in `PATH`; have each fake record its arguments, stay alive, and support deterministic startup failure.
- [ ] Run the harness against the not-yet-created scripts and confirm the expected missing-script failure (test harness itself must run successfully).
- [ ] Implement startup with strict Bash error handling, prerequisite checks, a restrictive state-directory umask/permissions, per-service logs, PID recording, and bounded readiness checks.
- [ ] Before starting, detect an already-running fully managed instance and return success without creating duplicates.
- [ ] Detect unmanaged display/port conflicts and fail without killing or adopting those processes.
- [ ] On any startup failure, stop only services successfully started by that invocation, in reverse order, and remove only its own runtime state.
- [ ] Implement shutdown to validate each recorded PID against the expected command before signalling it; stale or mismatched PID records must never be signalled.
- [ ] Make repeated shutdown safe when no managed instance exists.
- [ ] Run the harness through successful startup, repeated startup, shutdown, repeated shutdown, restart, missing dependency, occupied port/display, stale PID, and injected partial-startup failure cases.
- [ ] Run `bash -n` on both scripts and `shellcheck` when available; record explicitly if ShellCheck is unavailable.
- [ ] Set executable mode on both scripts.

**Implementation decisions:** Keep the scripts dependency-light and foreground-process based (backgrounded by the scripts, not daemonized by service flags). Use configurable internal test seams only where needed to isolate state/display/ports; document any supported environment overrides. Never use broad `pkill`, `killall`, or process-name-only termination.

### Task 4: Write the Codespaces GUI guide

**Files:**
- Create: `docs/development/codespaces-gui.md`

- [ ] Document the target Ubuntu 24.04 environment and the exact apt package prerequisites for Xvfb, Openbox, x11vnc, noVNC, and websockify.
- [ ] Document script paths, executable invocation, startup output/log locations, shutdown, and safe repeat behavior.
- [ ] Document `DISPLAY=:1 npm run dev --workspace @mochi/desktop` as a separate user action after GUI startup; do not launch the app from the script.
- [ ] Explain how to forward port `6080` in Codespaces and explicitly set its visibility to **Private**.
- [ ] Explain browser and mobile access through the forwarded noVNC URL without suggesting public exposure or direct VNC access.
- [ ] Include security notes and troubleshooting for missing packages, display/port conflicts, startup readiness failures, blank browser view, and Electron display issues.
- [ ] Check every documented command, path, package name, port, and behavior against the actual scripts.

**Verification:** Manually cross-check the guide against both scripts; copy each command into a shell syntax/argument review and ensure no undocumented behavior is promised.

### Task 5: Environment and end-to-end verification

**Files:** No additional tracked files.

- [ ] Inspect the available execution environment and record its OS release; do not infer that it is a Codespaces Ubuntu 24.04 image.
- [ ] Run the temporary fake-service lifecycle harness and all script static checks.
- [ ] If an actual Codespaces environment is available, confirm its base image is Ubuntu 24.04 before running the smoke test.
- [ ] In Codespaces, install documented prerequisites, run startup, confirm all four managed services, open noVNC through forwarded port `6080` configured as Private, and display the Mochi Electron app using the documented separate command.
- [ ] If no Codespaces execution access is available, report the smoke test as **not run** and provide exact manual steps; do not describe local/fake-service tests as a Codespaces smoke test.
- [ ] Confirm no application manifests, product source, CI workflows, `AGENTS.md`, or `docs/PROJECT_PLAN.md` changed.
- [ ] Run `git diff --check`, inspect executable file modes, and review the complete diff against the Spec.

### Task 6: Review and prepare the implementation PR

- [ ] Re-read the approved Spec and this plan; check every acceptance criterion individually.
- [ ] Review the scripts for PID reuse safety, cleanup scope, failure handling, quoting, and secret exposure.
- [ ] Review documentation consistency and ensure the Project Instructions sample remains explicitly optional.
- [ ] Request an independent code review if an available review agent/tool exists; otherwise perform and record a fresh-context-style review.
- [ ] Commit the feature and open a PR targeting `main` only after all available verification is complete.
- [ ] Report static checks, lifecycle tests, local runtime checks, and actual Codespaces smoke-test status separately.

## Acceptance Checklist

- [ ] Optional Project Instructions sample exists and is clearly non-binding.
- [ ] Codespaces GUI guide exists and matches the delivered scripts.
- [ ] Both scripts are executable and pass `bash -n`.
- [ ] Startup is repeatable and does not create duplicate managed services.
- [ ] Shutdown affects only processes started by these scripts and verified by identity.
- [ ] Partial startup failures clean up only processes started by that attempt.
- [ ] Port `6080` is documented as Private only.
- [ ] Actual Codespaces smoke test passes, or is explicitly reported as not run with the blocker and manual verification steps.
- [ ] No excluded product, dependency, policy, or CI files changed.

## Stop Conditions

Stop and report before broadening scope if:
- The available Codespaces image is not Ubuntu 24.04.
- Required packages or service command-line options differ from the documented assumptions.
- Safe ownership verification cannot be implemented without risking unrelated processes.
- A required behavior would require product/package/CI changes excluded by the Spec.
- Actual Codespaces GUI verification is inaccessible; report the precise limitation rather than claiming completion.
