# M0 — Project Foundation Implementation Plan

> ChatGPT coordinates the Superpowers development workflow. The implementation environment follows the explicit task steps, constraints, and acceptance criteria in this plan. Each task must be verified with actual results before being reported complete. Steps use checkbox syntax for tracking.

**Goal:** Establish a secure, testable Electron desktop application foundation with minimal typed IPC.

**Architecture:** npm workspaces containing contracts, domain, storage, and desktop packages. Task 2 establishes a secure Electron Main and React Renderer shell; Task 3 adds the narrow Preload API and validated IPC path.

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

**Spec:** [M0 Task 2 — Electron + React Secure Desktop](../specs/2026-12-31-m0-electron-react-desktop-design.md)

**Files:**
- Create: `apps/desktop/package.json`
- Create: `apps/desktop/electron.vite.config.ts`
- Create: `apps/desktop/tsconfig.json`
- Create: `apps/desktop/tsconfig.node.json`
- Create: `apps/desktop/tsconfig.web.json`
- Create: `apps/desktop/src/main/index.ts`
- Create: `apps/desktop/src/main/window-security.test.ts`
- Create: `apps/desktop/src/renderer/index.html`
- Create: `apps/desktop/src/renderer/src/main.tsx`
- Create: `apps/desktop/src/renderer/src/App.tsx`
- Update: `package-lock.json`

**Interfaces:**
- Main creates and manages the application BrowserWindow and Electron app lifecycle.
- electron-vite builds only the Main process and React Renderer.
- Renderer displays only a minimal static Mochi foundation page.

**Dependencies:**
- Add Electron, electron-vite, Vite, `@vitejs/plugin-react`, and the required Node/React type packages as desktop development dependencies.
- Add React and React DOM as desktop runtime dependencies.
- Reuse root TypeScript and Vitest installations. Do not add another test framework, UI framework, or monorepo orchestrator.

- [ ] **Step 1: Configure the desktop workspace and TypeScript**

Add the desktop package scripts for development, build, and type checking. Configure Node/Main and DOM/Renderer TypeScript projects that extend the strict root base configuration.

- [ ] **Step 2: Configure electron-vite Main and Renderer**

Configure only the Main and Renderer entry points. Use the electron-vite development Renderer URL in development and built local application files in production.

- [ ] **Step 3: Write focused security tests against application behavior**

Use Vitest and Electron mocks. Import and exercise the production application startup/window setup rather than copying security values into test-only constants. Verify:
- The actual BrowserWindow constructor receives `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, and `webSecurity: true`.
- The actual navigation handler prevents unexpected destinations.
- The actual window-open handler denies unexpected windows.
- The CSP response hook used by the application permits only configured local Renderer/HMR connections in development and only local application resources in production.
- Development loads the configured electron-vite URL and production loads the local application file.
- No remote resources are permitted by the production policy.

Do not introduce Playwright or browser-based E2E infrastructure.

- [ ] **Step 4: Implement Main lifecycle and security**

Create and manage the BrowserWindow through the normal Electron lifecycle. Configure the required security options explicitly, apply the restrictive environment-specific CSP, prevent unexpected navigation, and deny unexpected window creation.

- [ ] **Step 5: Implement the minimal React Renderer**

Mount a static Mochi foundation page. Do not add product navigation, mock data, or business behavior.

- [ ] **Step 6: Run focused security tests**

Run the `window-security.test.ts` tests. Confirm they exercise the production BrowserWindow options and the actual navigation, window-open, CSP, and loading behavior.

- [ ] **Step 7: Verify the desktop shell**

Run `npm ci`, `npm run dev --workspace @mochi/desktop`, `npm run build`, and `npm run typecheck`. Confirm the development window opens and React mounts; confirm production build and security checks pass.

- [ ] **Step 8: Commit**

`feat: add minimal secure desktop shell`

---

### Task 3: Implement the typed IPC ping vertical slice

Task 3 owns the Preload entry point and the narrow Renderer-to-Main IPC path. It builds on the secure Main/Renderer shell from Task 2 without expanding the exposed API.

**Files:**
- Create: `packages/contracts/src/ipc.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/package.json`
- Create: `packages/contracts/src/ipc.test.ts`
- Modify: `apps/desktop/electron.vite.config.ts` (add the Preload entry)
- Modify: `apps/desktop/tsconfig.node.json` (include Preload sources if needed)
- Create: `apps/desktop/src/preload/index.ts`
- Modify: `apps/desktop/src/main/index.ts`
- Create: `apps/desktop/src/main/ipc/register-handlers.ts`
- Modify: `apps/desktop/src/renderer/src/env.d.ts`
- Create: `apps/desktop/src/main/ipc/register-handlers.test.ts`
- Create: `apps/desktop/src/preload/index.test.ts`
- Update: `package-lock.json` for the contracts runtime dependency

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

- [ ] **Step 1: Add the contracts dependency and write contract tests**

Add Zod as a runtime dependency of `@mochi/contracts`. Test that the result schema accepts `{ ok: true, message: "pong" }` and rejects invalid results.

- [ ] **Step 2: Implement and verify IPC schemas and types**

Define the channel and Zod result schema in contracts, then run `npm test --workspace @mochi/contracts`.

- [ ] **Step 3: Write Main handler tests**

Cover authorized sender success, unauthorized webContents rejection, non-main-frame rejection, and invalid result rejection. The ping handler accepts no request arguments; do not add an invalid-payload test.

- [ ] **Step 4: Implement Main IPC registration**

Register the handler and validate sender identity and frame before returning the result. Do not expose generic IPC registration or filesystem operations to Renderer.

- [ ] **Step 5: Configure and implement Preload**

Add the Preload build entry to electron-vite. Expose only the explicit ping method through `contextBridge`; do not expose raw `ipcRenderer` or Node APIs.

- [ ] **Step 6: Write and run Preload API tests**

Verify the exposed API contains only the ping method, invokes only the expected channel with zero arguments, and does not expose raw `ipcRenderer`.

- [ ] **Step 7: Run Task 3 tests and type checks**

Run the contracts, Main handler, and Preload tests plus `npm run typecheck`.

- [ ] **Step 8: Commit**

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
