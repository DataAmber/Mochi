# Codespaces noVNC Mobile Usability — Implementation Plan

> Follow the Superpowers implementation and verification workflow. Keep this plan aligned with the actual branch and CI evidence.

**Goal:** Deliver a single-command, phone-first Codespaces GUI workflow while preserving the existing desktop workflow.

**Spec:** `docs/superpowers/specs/2027-01-02-codespaces-novnc-mobile-scaling-design.md`

## Implementation

- [x] Reuse the existing `start-gui.sh` service lifecycle and add a validated screen-geometry override that defaults to the existing desktop size.
- [x] Add `start-gui-mobile.sh` to select the mobile profile, start GUI services, launch Electron in the foreground, and stop services on exit.
- [x] Make Electron use the compact portrait window only when `MOCHI_GUI_PROFILE=mobile`; preserve desktop dimensions otherwise.
- [x] Make the Workspace view fit a narrow window by wrapping the header and long paths and using responsive padding.
- [x] Keep the noVNC 1.3.0 runtime overlay and preserve saved browser scaling preferences.
- [x] Add focused tests for the mobile wrapper and renderer layout; extend the existing Electron window-profile test.
- [x] Update CI to run shell syntax, noVNC overlay, and mobile-wrapper tests on Linux.
- [x] Update the Codespaces GUI guide with phone-first and desktop workflows.

## Verification

- [x] Feature-branch CI completes successfully on all configured OS jobs.
- [x] Review the complete branch diff against this Spec and Plan; no Critical or Important findings remain.
- [x] Record the live Codespaces startup and phone-browser UAT limitations; do not claim those checks passed before the user tests them.

## Verification Record

- Base commit: `2a7c7d02e07c2239c87b0260c6fdacdb4b87bde2`.
- Feature branch: `feat/codespaces-novnc-mobile-scaling`.
- Existing PR: [#26](https://github.com/DataAmber/Mochi/pull/26), linked to Issue #25.
- GitHub Actions run [#607](https://github.com/DataAmber/Mochi/actions/runs/53304598101), head `0f68de80916194fbe8554840ec44f50d3edc0bf1`: Ubuntu 24.04, macOS, and Windows jobs all completed successfully. Ubuntu passed shell syntax, noVNC overlay fixture, mobile launcher wrapper, `npm test`, `npm run typecheck`, and `npm run build`; macOS and Windows passed tests, typecheck, and build.
- The mobile launcher wrapper test was also run locally in an isolated fixture and passed.
- Read-only self-review of the complete PR diff against this Spec and Plan found no remaining Critical or Important findings. Review findings and outstanding UAT are summarized in PR #26.
- Live Codespaces startup, touch interaction, toolbar usability, reconnection behavior, and visual readability on the vivo X100s require user UAT and cannot be verified from CI.
