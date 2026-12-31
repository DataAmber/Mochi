# M0 — Project Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Establish a secure, testable Electron desktop application foundation with minimal typed IPC.

**Architecture:** npm workspaces containing contracts, domain, storage, and desktop packages. Electron Main communicates with React Renderer through a narrow Preload API and validated IPC contracts.

**Tech Stack:** TypeScript strict, npm workspaces, Electron, electron-vite, React, Zod, Vitest, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-31-m0-project-foundation-design.md`

## Global Constraints

- Use npm workspaces; do not introduce a heavyweight monorepo orchestrator.
- Use TypeScript strict mode.
- Keep Renderer isolated from Node.js.
- Keep Preload API narrow and explicitly typed.
- Validate IPC sender and runtime data in Main.
- Do not implement product business functionality.
- Do not introduce Playwright in M0.
- Do not add dependencies without a concrete requirement.

## Review Focus

- Unauthorized IPC sender: reject calls not originating from the expected application window and main frame.
- Invalid IPC result: reject results that do not satisfy the runtime contract.
- Zero-argument ping: do not define or validate a request payload.
- Preload API expansion: ensure generic IPC or Node capabilities are not exposed.
- Development versus packaged loading: ensure security checks work in both modes.
- BrowserWindow security options, unexpected navigation, and external windows: test and block them explicitly.

---

### Task 1: Establish npm workspace and package boundaries

**Files:**
- Create: `package.json`
- Create: `package-lock.json`
- Create: `tsconfig.base.json`
- Create: `packages/contracts/package.json`
- Create: `packages/contracts/tsconfig.json`
- Create: `packages/contracts/src/index.ts`
- Create: `packages/domain/package.json`
- Create: `packages/domain/tsconfig.json`
- Create: `packages/storage/package.json`
- Create: `packages/storage/tsconfig.json`

**Interfaces:**
- Workspace package names: `@mochi/contracts`, `@mochi/domain`, `@mochi/storage`.
- Contracts will later export IPC schemas and types.
- Domain and storage remain empty implementation boundaries in M0.

- [ ] **Step 1: Define root workspace configuration**

Configure npm workspaces for `apps/*` and `packages/*`, root scripts for type checking, tests, and build.

- [ ] **Step 2: Define package manifests**

Create private workspace packages with explicit names and TypeScript configuration.

Configure `packages/contracts/package.json` with `"test": "vitest run"`. Use the root `devDependencies` installation of Vitest; `npm test --workspace @mochi/contracts` must invoke the workspace script and run the contracts test files.

Do not add dummy business exports or placeholder implementations.

- [ ] **Step 3: Configure shared TypeScript strict settings**

Create a shared base configuration and ensure package configurations inherit it.

- [ ] **Step 4: Install and verify workspace dependencies**

Run: `npm install`

Expected: lockfile is generated and all workspace packages are recognized.

- [ ] **Step 5: Verify workspace structure**

Run: `npm ls --workspaces`

Expected: all declared workspaces are recognized without missing dependencies.

- [ ] **Step 6: Commit**

`chore: establish npm workspace foundation`

---

### Task 2: Create the minimal secure desktop application

**Files:**
- Create: `apps/desktop/package.json`
- Create: `apps/desktop/electron.vite.config.ts`
- Create: `apps/desktop/tsconfig.json`
- Create: `apps/desktop/src/main/index.ts`
- Create: `apps/desktop/src/preload/index.ts`
- Create: `apps/desktop/src/renderer/index.html`
- Create: `apps/desktop/src/renderer/src/main.tsx`
- Create: `apps/desktop/src/renderer/src/App.tsx`
- Create: `apps/desktop/src/renderer/src/env.d.ts`
- Create: `apps/desktop/src/main/window-security.test.ts`

**Interfaces:**
- Main creates and manages the application BrowserWindow.
- Preload exposes the future `window.mochi` API.
- Renderer displays only a minimal Mochi foundation page.

- [ ] **Step 1: Configure Electron and React entry points**

Set up electron-vite with separate Main, Preload, and Renderer entry points.

- [ ] **Step 2: Write BrowserWindow security tests**

Use Vitest and Electron mocks to verify:
- BrowserWindow receives `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.
- The Renderer is not given direct Node.js access, and the Preload surface remains limited to the intended API.
- Unexpected navigation is prevented.
- Unexpected external-window creation is denied.
- The CSP does not allow remote resources by default.
- The development CSP permits only the configured local electron-vite Renderer/HMR connections, while the packaged CSP is limited to local application resources.
- Development loads the configured electron-vite URL and packaged mode loads the local application file.

Do not introduce Playwright or browser-based E2E infrastructure.

- [ ] **Step 3: Run BrowserWindow security tests**

Run the focused `window-security.test.ts` test through Vitest.

Expected: the tests exercise the security configuration, navigation restrictions, window-open restrictions, CSP, and development/packaged loading behavior using mocks.

- [ ] **Step 4: Configure secure BrowserWindow defaults**

Set `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.

- [ ] **Step 5: Implement the minimal static Renderer**

Display the Mochi application name and a short foundation label.

Do not add product navigation or mock data.

- [ ] **Step 6: Add navigation and window-open restrictions**

Block unexpected navigation and external-window creation.

- [ ] **Step 7: Configure Content Security Policy and explicit loading**

Use a restrictive policy compatible with development and packaged builds. Do not enable remote resources by default. Load the configured electron-vite development URL in development and the local application file when packaged; allow only the local development Renderer/HMR connections needed by electron-vite.

- [ ] **Step 8: Verify desktop build**

Run: `npm run build`

Expected: Electron Main, Preload, and Renderer build successfully.

- [ ] **Step 9: Commit**

`feat: add minimal secure desktop shell`

---

### Task 3: Implement the typed IPC ping vertical slice

**Files:**
- Create: `packages/contracts/src/ipc.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `packages/contracts/src/ipc.test.ts`
- Create: `apps/desktop/src/main/ipc/register-handlers.ts`
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/desktop/src/preload/index.ts`
- Modify: `apps/desktop/src/renderer/src/env.d.ts`
- Create: `apps/desktop/src/main/ipc/register-handlers.test.ts`
- Create: `apps/desktop/src/preload/index.test.ts`

**Interfaces:**

Contracts:

- Channel: `app:ping`
- Result schema: `{ ok: true, message: "pong" }`
- Result type inferred from the Zod schema.
- The operation accepts no arguments; do not define a request payload or request schema.

Preload API:

`window.mochi.app.ping(): Promise<AppPingResult>` (zero arguments)

Main:

- Register the `app:ping` handler.
- Accept only the expected BrowserWindow webContents and main frame.
- Validate the returned result against the shared contract; no request payload validation is needed.

- [ ] **Step 1: Write contract tests**

Create `packages/contracts/src/ipc.test.ts` and test that the result schema accepts `{ ok: true, message: "pong" }` and rejects invalid results.

- [ ] **Step 2: Run contract tests**

Run: `npm test --workspace @mochi/contracts`

Expected: the contracts workspace `test` script invokes Vitest and discovers `src/ipc.test.ts`; tests fail until the schemas are implemented.

- [ ] **Step 3: Implement IPC schemas and types**

Define the channel and Zod result schema in contracts.

- [ ] **Step 4: Run contract tests**

Expected: valid result passes and invalid result fails validation.

- [ ] **Step 5: Write Main handler tests**

Cover:
- Authorized sender returns the expected result.
- Unauthorized webContents is rejected.
- Non-main-frame sender is rejected.
- Invalid result is rejected.
- The ping handler accepts no request arguments; do not add an invalid-payload test.

- [ ] **Step 6: Implement Main IPC registration**

Register the handler and validate sender identity and frame before returning the result.

Do not expose generic IPC registration or filesystem operations to Renderer.

- [ ] **Step 7: Run Main handler tests**

Expected: all authorization and result-validation cases pass.

- [ ] **Step 8: Write Preload API tests**

Verify that:
- The exposed API contains only `app.ping`.
- `ping()` accepts no arguments and invokes `ipcRenderer.invoke` with only the expected `app:ping` channel.
- No raw ipcRenderer object is exposed.

- [ ] **Step 9: Implement the narrow Preload API**

Expose `window.mochi.app.ping()` through contextBridge.

- [ ] **Step 10: Run Preload tests**

Expected: only the intended API is exposed and invocation is forwarded correctly.

- [ ] **Step 11: Commit**

`feat: add validated typed ping IPC`

---

### Task 4: Establish CI and complete M0 verification

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: root `package.json` if required by CI scripts.
- Modify: relevant test configuration files if required.

**Interfaces:**
- CI executes the root scripts for type checking, tests, and build.
- CI must use the committed lockfile for clean dependency installation.

- [ ] **Step 1: Verify local clean installation**

Run: `npm ci`

Expected: dependencies install successfully from the lockfile.

- [ ] **Step 2: Verify type checking**

Run: `npm run typecheck`

Expected: all workspace and desktop TypeScript checks pass.

- [ ] **Step 3: Verify automated tests**

Run: `npm test`

Expected: all contracts, Main IPC, and Preload tests pass.

- [ ] **Step 4: Verify desktop build**

Run: `npm run build`

Expected: desktop application build succeeds.

- [ ] **Step 5: Configure GitHub Actions**

Add a workflow triggered by pull requests and pushes to `main`.

Execute clean installation, type checking, tests, and build.

- [ ] **Step 6: Perform local startup smoke test**

Start the application using the documented development command.

Verify that the Mochi window opens and displays the minimal foundation page.

Verify the ping API through an appropriate development/test invocation without adding product UI.

- [ ] **Step 7: Commit**

`ci: add project foundation verification workflow`

---

### Final Review

- [ ] Confirm every acceptance criterion in the Design document is covered.
- [ ] Confirm no product business functionality has been added.
- [ ] Confirm no unnecessary dependencies or abstractions have been introduced.
- [ ] Review Electron security configuration and IPC authorization.
- [ ] Run all CI checks successfully.
- [ ] Perform code review.
- [ ] Open a PR targeting `main` after verification.
