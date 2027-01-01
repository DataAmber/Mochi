# M0 Task 3 — Typed IPC Ping

**Status:** In Review

## Objective

Implement the first narrow, typed, runtime-validated communication path from the
sandboxed React Renderer to Electron Main.

This task adds one infrastructure-level operation, `app.ping`, to establish the
contracts, Preload, and Main-process IPC boundaries. It does not add product
behavior or user-facing UI.

This specification defines Task 3 in the
[M0 project foundation implementation plan](../plans/2026-12-31-m0-project-foundation.md).
Task 2's [secure Electron + React desktop specification](2026-12-31-m0-electron-react-desktop-design.md)
defines the existing application shell and BrowserWindow security baseline.
The [project plan](../../PROJECT_PLAN.md) remains authoritative for shared
architecture and project-wide security principles.

## Scope

### 1. Shared IPC contract

Use `@mochi/contracts` as the single source of truth for the IPC channel,
runtime result schema, and inferred TypeScript result type.

- Add Zod as a runtime dependency of `@mochi/contracts`.
- Define the channel constant `app:ping`.
- Define a Zod result schema accepting exactly the successful ping result:
  `{ ok: true, message: "pong" }`.
- Export the result type inferred from that schema.
- Export the new IPC contract through the existing contracts package entry point.
- The operation accepts zero arguments. Do not define a request payload, request
  schema, or duplicate the result type in the desktop application.

The shared contract must be imported by both Main and Preload; do not recreate
channel names or result validation rules in either process.

### 2. Narrow Preload API

Add a Preload entry point and configure electron-vite to build and load it in
both development and production.

Expose exactly this Renderer API:

```ts
window.mochi.app.ping(): Promise<AppPingResult>
```

- Use `contextBridge.exposeInMainWorld`.
- Implement the method using `ipcRenderer.invoke` with the shared
  `app:ping` channel and zero arguments.
- Return the invocation promise to the Renderer.
- Expose no raw `ipcRenderer`, generic channel invocation, Node.js APIs,
  filesystem access, shell access, or other capabilities.
- Keep the exposed surface limited to the single ping method.

### 3. Main-process handler and authorization

Register one `ipcMain.handle` handler for `app:ping`.

Before executing the operation, authorize the IPC event against the expected
application window:

- The event's `sender` must be the expected BrowserWindow's `webContents`.
- The event's `senderFrame` must exist and be that `webContents`'s main
  frame.
- Reject unauthorized senders and non-main-frame calls explicitly; do not
  silently return a success-shaped value.

The handler must return a value validated by the shared Zod result schema.
Reject an invalid result rather than sending it to the Renderer.

The operation has no request arguments. Do not introduce a request schema or
request-payload validation mechanism.

Keep registration specific to this operation. Do not introduce a generic IPC
registration framework, channel router, or generic capability bridge.

### 4. Renderer typing

Add the global Window declaration for the exposed API in the Renderer TypeScript
environment declaration:

- `window.mochi.app.ping()` is available to Renderer TypeScript.
- Its return type reuses the inferred `AppPingResult` from
  `@mochi/contracts`.
- Do not duplicate the API or result interfaces.
- Preserve strict TypeScript checking; do not weaken compiler settings or use
  broad `any` types to bypass the boundary.

## Security requirements

Preserve Task 2's BrowserWindow security settings:

- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`
- `webSecurity: true`

Additionally:

- Renderer can access only the explicitly exposed ping method.
- Main verifies both the expected `webContents` and its main frame.
- Main validates the returned value against the shared runtime schema.
- Unauthorized IPC calls and invalid results fail explicitly.
- Existing CSP, local-resource loading, navigation restrictions, and
  window-open restrictions remain intact.
- Preload must load correctly in both development and production builds.
- No generic filesystem, shell, Node.js, or unrestricted IPC capability is
  exposed to Renderer.

## Tests

Use the repository's existing Vitest setup. Tests must exercise production
contract/handler/Preload behavior rather than duplicate implementation rules
inside test-only constants.

### Contracts tests

- The result schema accepts `{ ok: true, message: "pong" }`.
- The result schema rejects invalid result values.
- The exported TypeScript result type is inferred from the schema.

### Main handler tests

- An authorized call from the expected `webContents` and main frame returns
  the valid ping result.
- A call from an unexpected `webContents` is rejected.
- A call from a non-main frame is rejected.
- A result that fails the shared schema validation is rejected.
- The ping operation is zero-argument; do not add a request schema or an
  invalid-payload test.

### Preload tests

- The exposed API contains only `window.mochi.app.ping`.
- Calling `ping()` invokes `ipcRenderer.invoke` with the exact `app:ping`
  channel and zero arguments.
- The method returns the invocation promise/result.
- Raw `ipcRenderer` and other capabilities are not exposed.

### TypeScript and build checks

- Main and Preload sources are included in the Node TypeScript project.
- Renderer declarations compile in the DOM/Renderer TypeScript project.
- The contracts package and desktop code retain strict TypeScript checking.
- The Preload entry is configured for development and production builds.

## Explicit exclusions

Do not implement:

- Product/domain behavior, workspace discovery, or product data.
- Filesystem or storage operations.
- Additional IPC channels or Renderer capabilities.
- Generic IPC abstractions, routers, or channel registries.
- Generic filesystem, shell, or Node.js bridges.
- A ping button or other product UI.
- CLI, MCP, or external-tool integration.
- Playwright or browser-based E2E infrastructure.
- Task 4 CI workflow changes.
- Unrelated package, architecture, or documentation changes.

## Expected file changes

Create:

- `packages/contracts/src/ipc.ts`
- `packages/contracts/src/ipc.test.ts`
- `apps/desktop/src/preload/index.ts`
- `apps/desktop/src/preload/index.test.ts`
- `apps/desktop/src/main/ipc/register-handlers.ts`
- `apps/desktop/src/main/ipc/register-handlers.test.ts`

Modify:

- `packages/contracts/src/index.ts`
- `packages/contracts/package.json`
- `apps/desktop/electron.vite.config.ts`
- `apps/desktop/tsconfig.node.json`
- `apps/desktop/src/main/index.ts`
- `apps/desktop/src/renderer/src/env.d.ts`
- `package-lock.json`

Do not modify unrelated files. If implementation reveals a necessary additional
file change, document the reason in the implementation report and keep the
change within this Spec's scope.

## Acceptance criteria

- [ ] The shared contracts package exports the `app:ping` channel, Zod result
      schema, and schema-inferred result type.
- [ ] The contracts package declares Zod as a runtime dependency.
- [ ] The Renderer type declaration exposes only the typed
      `window.mochi.app.ping()` API and reuses the shared result type.
- [ ] Preload exposes exactly the narrow ping API through
      `contextBridge.exposeInMainWorld`.
- [ ] Preload invokes only `app:ping`, with zero arguments, and returns the
      invocation promise.
- [ ] Main registers the ping handler and authorizes both the expected
      `webContents` and its main frame.
- [ ] Unauthorized senders and non-main-frame calls are explicitly rejected.
- [ ] Main validates the result with the shared Zod schema and rejects invalid
      results.
- [ ] Contract, Main handler, and Preload tests cover the cases specified above.
- [ ] Main, Preload, Renderer, and contracts TypeScript checks pass without
      weakening strict settings.
- [ ] Development and production builds include and load the Preload entry.
- [ ] Task 2's BrowserWindow security settings and existing CSP/navigation/
      window-open protections remain intact.
- [ ] No excluded functionality or unrelated changes are introduced.

## Verification and completion boundary

Implementation must report actual results for:

1. Focused contracts, Main handler, and Preload tests.
2. Desktop and workspace TypeScript checks.
3. Development startup with the Preload entry loaded.
4. Production build with the Preload entry included.
5. A direct invocation of `window.mochi.app.ping()` returning the contract
   result, performed through an appropriate development/test mechanism without
   adding product UI.

A successful GitHub write, commit, or pull request does not establish that
tests, type checks, application startup, or runtime IPC invocation succeeded.
Report each verification item as passed, failed, or not run, with the evidence
available.

## Relationship to adjacent work

- Task 2 establishes the secure Electron Main/Renderer shell; this Spec adds
  the narrow Preload and IPC boundary.
- Task 3 is limited to the single ping vertical slice.
- Task 4 owns CI integration and final M0 verification.
- The M0 project foundation design and `docs/PROJECT_PLAN.md` remain the
  authorities for project-wide architecture and security principles.
