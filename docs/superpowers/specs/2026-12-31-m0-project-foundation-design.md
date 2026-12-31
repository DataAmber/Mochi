# M0 — Project Foundation Design

**Status:** Approved by product owner

## 1. Objective

Establish the smallest viable technical foundation for Mochi.

M0 must prove that the desktop application architecture, package boundaries, Electron security defaults, typed IPC conventions, testing setup, and CI pipeline work together.

M0 is infrastructure work, not a product feature release.

## 2. Goals

- Establish npm workspaces.
- Establish an Electron + electron-vite + React desktop application.
- Configure TypeScript strict mode.
- Establish contracts, domain, and storage package boundaries.
- Establish a minimal typed IPC communication path.
- Apply Electron security defaults.
- Establish baseline tests and GitHub Actions CI.
- Ensure a clean installation can build and start the desktop application.

## 3. Non-goals

M0 must not implement:

- Topic, Document, Comment, or Event business functionality.
- Topic lists, dashboards, review boards, or navigation UI.
- Database, event persistence, snapshot storage, or workspace discovery.
- CLI, MCP, Agent, or external-tool integration.
- Automatic updates or native installer packaging.
- General-purpose abstractions for future requirements.
- Playwright or browser-based E2E infrastructure.

## 4. Technology Direction

Follow `docs/PROJECT_PLAN.md`:

- npm workspaces.
- TypeScript strict mode.
- Electron and electron-vite.
- React and Vite.
- Zod for runtime validation.
- Vitest for tests.
- GitHub Actions for CI.

Do not introduce a heavyweight monorepo orchestrator.

Do not introduce additional dependencies without a concrete M0 requirement.

## 5. Architecture

The intended communication path is:

```text
React Renderer
    -> Preload API
    -> Typed IPC
    -> Electron Main
    -> Contracts
```

The Renderer must not access Node.js directly.

The Preload layer exposes a narrow API. It must not expose generic ipcRenderer, filesystem, or shell capabilities.

Electron Main is responsible for validating the IPC sender and runtime input/output contracts.

### Package responsibilities

**contracts**
- Shared IPC types.
- Runtime schemas for IPC payloads and results.
- No Electron, filesystem, or UI dependencies.

**domain**
- Pure business-rule boundary.
- No Electron, UI, filesystem, or storage implementation.
- No placeholder business functionality in M0.

**storage**
- Persistence boundary for future features.
- No UI or Electron Renderer dependencies.
- No database or persistence implementation in M0.

**apps/desktop**
- Electron Main.
- Preload.
- React Renderer.
- Application composition and IPC registration.

### Dependency principles

- Domain remains independent of Electron and storage.
- Contracts remain independent of application layers.
- Storage does not depend on the desktop application.
- Main coordinates application-level dependencies.
- Do not create artificial dependencies merely to connect every package.

## 6. Minimal UI

The initial window displays only:

- Application name: Mochi.
- A minimal static foundation page.

No sidebar, Topic list, dashboard, buttons, mock business data, or product navigation.

## 7. Minimal IPC Vertical Slice

Implement one IPC operation:

`app.ping()`

Renderer-facing API:

`window.mochi.app.ping()`

Expected result:

```ts
{
  ok: true,
  message: "pong"
}
```

The operation has no business meaning. It exists only to validate the architecture.

Requirements:

- Preload exposes only the explicit ping method.
- Main validates the expected sender and main frame.
- Runtime schemas validate the result and any request payload if introduced.
- Invalid or unauthorized calls are rejected explicitly.
- Renderer cannot access Node.js directly.
- Do not expose generic IPC or filesystem operations.

## 8. Electron Security Defaults

Configure:

- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`

Additionally:

- Keep the Preload API minimal.
- Validate IPC sender identity and frame.
- Apply a restrictive Content Security Policy.
- Block unexpected navigation.
- Block unexpected external-window creation.
- Do not load remote resources by default.
- Do not expose generic filesystem or shell APIs.

Development and packaged application URL handling must be explicit and compatible with the electron-vite setup.

## 9. Testing and CI

Use Vitest for baseline tests.

Test at minimum:

- Contracts accept valid data and reject invalid data.
- IPC handler returns the expected ping result.
- Unauthorized senders are rejected.
- Invalid payloads or results are rejected.
- Preload exposes only the intended API.
- Preload forwards the ping invocation through the expected IPC channel.

Use mocks where appropriate. These tests do not claim to replace a full Electron E2E test.

Do not introduce Playwright in M0.

GitHub Actions must run:

1. Clean dependency installation.
2. TypeScript type checking.
3. Automated tests.
4. Desktop application build.

A developer must also perform an actual local startup smoke test before M0 is accepted.

## 10. Acceptance Criteria

- [ ] Clean checkout and dependency installation succeed.
- [ ] Electron application starts successfully.
- [ ] Minimal Mochi window renders.
- [ ] Renderer has no direct Node.js access.
- [ ] Preload exposes only the intended typed API.
- [ ] Main validates IPC sender and runtime contracts.
- [ ] Ping behavior and rejection paths are tested.
- [ ] Package boundaries match this design.
- [ ] TypeScript strict checks pass.
- [ ] GitHub Actions CI passes.
- [ ] Local startup smoke test succeeds.
- [ ] Code review finds no unresolved high-priority issue.

## 11. Implementation Discretion

The implementation may choose concrete dependency versions, file organization, TypeScript configuration, Vitest configuration, and internal IPC implementation details.

Such choices must follow the repository's existing conventions and must not weaken the architecture or security constraints in this design.

Do not expand M0 scope without an explicit design change.

## 12. Relationship to Project Plan

This design implements the M0 — Project Foundation milestone in `docs/PROJECT_PLAN.md`.

M1 and later milestones remain separate feature specifications.
