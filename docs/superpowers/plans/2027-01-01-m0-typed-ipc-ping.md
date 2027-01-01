# M0 Task 3 — Typed IPC Ping Implementation Plan

> This plan translates the approved [Feature Spec](../specs/2027-01-01-m0-typed-ipc-ping.md)
> into a small, test-first implementation sequence. The Feature Spec defines
> scope and acceptance; this plan defines execution order and verification.

**Goal:** Deliver one secure Renderer-to-Main IPC vertical slice:
`window.mochi.app.ping(): Promise<AppPingResult>`.

**Starting point:** The Task 2 secure Electron + React shell is already on
`main`. The current Main process creates a BrowserWindow with context isolation,
sandboxing, disabled Node integration, restrictive CSP, navigation guards, and
window-open denial. There is not yet a Preload entry or IPC handler.

**Implementation branch:** Create a dedicated branch from the latest `main`
after this plan is approved. Do not implement on this planning branch.

## 1. Design decisions and constraints

### Shared contract

- Put the channel constant, Zod result schema, and inferred result type in
  `packages/contracts/src/ipc.ts`.
- Export them from `packages/contracts/src/index.ts`.
- Add Zod as a runtime dependency of `@mochi/contracts`; update the lockfile
  through npm, not by hand.
- Use the repository's existing Zod version if one is already resolved in the
  lockfile; otherwise install a compatible stable version through the workspace
  command and let npm update the lockfile.
- The result schema must reject extra or altered fields if the approved contract
  means the exact object `{ ok: true, message: "pong" }`. Confirm the chosen
  Zod object strictness explicitly in tests.
- Do not create a request schema or duplicate channel/result definitions.

### Main handler and window lifecycle

- Keep registration specific to `app:ping`; no generic IPC abstraction.
- Register `ipcMain.handle` exactly once during application startup.
- Do not register the handler every time a BrowserWindow is created. The
  existing macOS `activate` lifecycle can create a replacement window after
  the previous one closes.
- Give the handler a narrow way to read the currently expected
  `webContents` (for example, a zero-argument getter over the current
  `mainWindow` reference). The getter must return no expected sender when no
  application window exists.
- For each invocation, require `event.sender` to equal the currently expected
  `webContents`; then require `event.senderFrame` to exist and equal that
  sender's `mainFrame`. Reject failures with an explicit error.
- Keep the ping operation itself zero-argument. Do not add a request schema,
  payload parser, or payload validation layer.
- Validate the handler's result with the shared Zod schema before returning it.
  Keep any test seam narrowly scoped to this one handler; do not introduce a
  general dependency-injection or IPC framework.

### Preload and Renderer

- Use the electron-vite Preload entry convention supported by the installed
  electron-vite version. The entry source is
  `apps/desktop/src/preload/index.ts`.
- Configure the Preload build and attach its built file to the existing
  BrowserWindow's `webPreferences.preload`.
- Resolve the built Preload path in a way that works from the bundled Main
  output in both development and production. Do not assume a source-tree path
  will exist in production.
- Expose only `window.mochi.app.ping()` with
  `contextBridge.exposeInMainWorld`; call `ipcRenderer.invoke` with the shared
  channel and no arguments.
- Add the global Window type declaration under Renderer sources and import
  `AppPingResult` from `@mochi/contracts`.
- Preserve all Task 2 security options and protections.

### Testability

- Follow the repository's existing Vitest patterns and mock Electron APIs at
  the process boundary.
- Tests must call production functions or exercise production registrations;
  avoid copying channel names, schemas, or security logic into test-only
  constants.
- For the invalid-result handler test, introduce only the smallest seam needed
  to supply an invalid internal result to the production validation path. Do
  not expose this seam through the Renderer API or create a reusable framework.
- The Preload test should capture the object passed to
  `contextBridge.exposeInMainWorld` and assert its exact public shape and
  invocation behavior.
- The existing
  `apps/desktop/src/main/window-security.test.ts` currently asserts that no
  Preload is configured. That assertion must be revised to verify the actual
  configured Preload path. This is a necessary adjacent test update caused by
  adding Preload, not unrelated scope expansion.

## 2. File-level change plan

### Create

- `packages/contracts/src/ipc.ts`
  - Shared channel constant.
  - Strict Zod result schema.
  - Schema-inferred `AppPingResult` type.
- `packages/contracts/src/ipc.test.ts`
  - Valid result acceptance.
  - Invalid and extra-field result rejection.
  - Compile-time type usage that does not rely on broad assertions.
- `apps/desktop/src/main/ipc/register-handlers.ts`
  - One specific `app:ping` handler registration.
  - Expected sender and main-frame authorization.
  - Runtime result validation.
- `apps/desktop/src/main/ipc/register-handlers.test.ts`
  - Authorized call succeeds.
  - Unexpected sender rejected.
  - Missing/non-main sender frame rejected.
  - Invalid internal result rejected by the production validation path.
  - Handler registration is specific and performed once by its caller.
- `apps/desktop/src/preload/index.ts`
  - Narrow contextBridge API with only `app.ping()`.
- `apps/desktop/src/preload/index.test.ts`
  - Exact exposed API shape.
  - Exact channel and zero invocation arguments.
  - Invocation promise is returned.
  - No raw IPC or other capability is exposed.

### Modify

- `packages/contracts/package.json` — add Zod runtime dependency.
- `packages/contracts/src/index.ts` — export IPC contracts.
- `package-lock.json` — npm-generated dependency update.
- `apps/desktop/electron.vite.config.ts` — configure Preload build.
- `apps/desktop/tsconfig.node.json` — include Preload sources in Node-side
  type checking.
- `apps/desktop/src/main/index.ts` — set the BrowserWindow Preload path and
  register the IPC handler once while retaining dynamic current-window
  authorization.
- `apps/desktop/src/renderer/src/env.d.ts` — declare the narrow Window API.
- `apps/desktop/src/main/window-security.test.ts` — replace the existing
  no-Preload assertion with an assertion that the configured Preload path is
  the expected built local file; retain all existing security assertions.

No other files should change unless an implementation finding proves a
necessary in-scope adjustment. Any such adjustment must be explained in the
implementation report.

## 3. Execution sequence (test first)

### Step 1 — Establish the contracts test

1. Inspect the current contracts Vitest configuration and package conventions.
2. Create `packages/contracts/src/ipc.test.ts` first.
3. Cover the exact valid result, malformed values, and extra fields.
4. Include a compile-time usage of the inferred result type without bypassing
   strict TypeScript.
5. Run `npm test --workspace @mochi/contracts` and confirm the new test fails
   because the contract module does not yet exist.

**Expected state:** A focused red test demonstrating the contract requirement.

### Step 2 — Implement the shared IPC contract

1. Add Zod to `@mochi/contracts` as a runtime dependency using npm.
2. Create `packages/contracts/src/ipc.ts` with the shared channel, result
   schema, and inferred type.
3. Export the contract from `packages/contracts/src/index.ts`.
4. Run the contracts test and contracts typecheck.

**Expected state:** Contract tests pass; the contracts package remains strict.

### Step 3 — Establish Main handler tests

1. Create `apps/desktop/src/main/ipc/register-handlers.test.ts`.
2. Mock `ipcMain.handle` and construct minimal sender/frame objects using the
   actual Electron types where practical.
3. Capture the registered handler and invoke it with:
   - the currently expected `webContents` and its main frame;
   - a different `webContents`;
   - the expected sender with a different frame;
   - the expected sender with a missing frame.
4. Verify unauthorized calls reject explicitly.
5. Exercise the same production result-validation path with an invalid
   internal result and verify rejection.
6. Verify no request schema or generic IPC registration is required.

**Expected state:** Main handler tests fail before implementation for the
intended missing behavior.

### Step 4 — Implement Main IPC registration

1. Create the specific `app:ping` handler registration module.
2. Accept a narrow getter for the current expected `webContents`, so the
   registered handler remains correct if the application window is recreated.
3. Authorize sender identity and main-frame identity before computing a result.
4. Construct the ping result and validate it with the shared schema before
   returning it.
5. Reject unauthorized calls and invalid results with explicit errors.
6. Do not accept or validate a request payload; the handler operation has no
   request arguments.
7. Run the focused Main handler tests.

**Expected state:** Main authorization and result-validation tests pass.

### Step 5 — Establish Preload tests

1. Create `apps/desktop/src/preload/index.test.ts`.
2. Mock `contextBridge.exposeInMainWorld` and `ipcRenderer.invoke`.
3. Import and execute the production Preload entry.
4. Capture the exposed API and verify its exact nested shape contains only
   `mochi.app.ping`.
5. Call `ping()` and verify the invoke call receives the shared `app:ping`
   channel and no additional arguments.
6. Verify the method returns the same promise from `ipcRenderer.invoke`.

**Expected state:** Preload tests fail before the Preload implementation exists.

### Step 6 — Implement Preload and electron-vite configuration

1. Create the Preload entry with the narrow contextBridge API.
2. Configure electron-vite's Preload build using the installed version's
   supported configuration shape.
3. Ensure the output path matches the path Main will load.
4. Extend `tsconfig.node.json` to include `src/preload/**/*.ts`.
5. Run the Preload tests and Node-side typecheck.

**Expected state:** Preload tests and Main/Preload TypeScript checks pass.

### Step 7 — Wire Preload and IPC into the application lifecycle

1. Configure the BrowserWindow's `webPreferences.preload` to the built local
   Preload file.
2. Register the `app:ping` handler once during the ready/startup path, not once
   per BrowserWindow.
3. Supply the handler with a getter for the current `mainWindow`'s
   `webContents`; ensure the reference becomes unavailable after window
   closure and updates when a new window is created.
4. Preserve the existing BrowserWindow security settings, CSP, navigation
   guards, window-open denial, and development/production Renderer loading.
5. Add the Renderer global declaration that exposes only
   `window.mochi.app.ping()` and uses the shared `AppPingResult` type.
6. Update `window-security.test.ts` to assert the actual configured Preload
   path instead of asserting that no Preload exists.
7. Run the Main handler, Preload, and window security tests.

**Expected state:** The app lifecycle uses one IPC registration and every
current application window receives the same narrow Preload boundary.

### Step 8 — Full Task 3 verification

Run the following from the repository root:

```bash
npm install
npm test --workspace @mochi/contracts
npm test --workspace @mochi/desktop
npm run typecheck
npm run build
```

Also perform:

- Inspect the electron-vite build output and confirm the Preload artifact exists
  at the exact path configured in BrowserWindow.
- Start the development application with
  `npm run dev --workspace @mochi/desktop`; confirm the window opens and the
  Preload API is available.
- Invoke `window.mochi.app.ping()` through an appropriate development/test
  mechanism and verify the result is exactly
  `{ ok: true, message: "pong" }`. Do not add a product UI button.
- Confirm the production build includes the Preload artifact and the packaged
  Main path resolves to it.
- Re-run the existing window security tests and inspect the diff for accidental
  weakening of security settings or CSP.
- Run `git diff --check` and inspect the complete changed-file list.

Use `npm ci` for clean-install verification when the lockfile change is
committed and the branch is ready for CI. Do not claim a clean-install result
from `npm install`.

**Expected state:** All focused tests, typechecks, and build pass. Development
startup and direct ping invocation are separately reported with their actual
evidence. If the available execution environment cannot launch Electron, mark
that runtime check as not run rather than inferring success from a successful
build or mocked test.

### Step 9 — Review, commit, and PR

1. Review the complete diff against the Feature Spec and this plan.
2. Confirm only the listed files changed, with any justified exception
   explicitly documented.
3. Confirm no generic IPC, extra capabilities, product UI, or Task 4 CI work
   slipped into the branch.
4. Commit the implementation with:
   `feat: add validated typed ping IPC`.
5. Open a pull request targeting `main` only after implementation review and
   verification.
6. Report test, typecheck, build, development startup, and direct IPC runtime
   results separately. A commit or PR is not evidence that code ran.

## 4. Acceptance checklist

- [ ] Shared channel, strict Zod result schema, and inferred type exported from
      `@mochi/contracts`.
- [ ] Zod is a runtime dependency and the lockfile is npm-generated.
- [ ] Preload exposes exactly `window.mochi.app.ping()`.
- [ ] Preload invokes only `app:ping`, with zero arguments, and returns the
      invocation promise.
- [ ] Main handler is registered once and resolves the current expected window
      dynamically.
- [ ] Main validates both `event.sender` and `event.senderFrame` against the
      expected `webContents` and its main frame.
- [ ] Unauthorized calls and invalid results are rejected explicitly.
- [ ] Renderer Window declaration reuses `AppPingResult`.
- [ ] Preload artifact is built and loaded in development and production.
- [ ] Existing BrowserWindow security, CSP, navigation, and window-open
      protections remain intact.
- [ ] Contracts, Main, Preload, and desktop tests pass.
- [ ] Typecheck and production build pass.
- [ ] Development startup and direct ping invocation are verified or explicitly
      marked not run with the reason.
- [ ] Diff contains no unrelated changes or excluded functionality.

## 5. Stop conditions

Stop and report before broadening scope if any of the following occurs:

- The installed electron-vite version cannot build or resolve the Preload entry
  using the documented project configuration without a significant
  architecture change.
- The production Preload path cannot be resolved reliably from the bundled
  Main process.
- Electron's actual `senderFrame` or `mainFrame` API types/semantics differ
  from the assumptions in the Spec.
- A required change would weaken sandboxing, context isolation, Node
  integration, CSP, navigation restrictions, or window-open restrictions.
- The implementation appears to require a generic IPC abstraction, additional
  Renderer capabilities, or unrelated package changes.
- A test or runtime failure cannot be explained within this task's scope.

Do not work around a stop condition by weakening types, disabling security, or
silently reducing acceptance criteria. Report the evidence and propose a
Spec amendment for approval first.
