# M0 Task 2 — Electron + React Secure Desktop

**Status:** In Review

## Objective

Establish the smallest runnable, secure Electron + React desktop shell in the
existing npm workspace. This task establishes the desktop application boundary
without implementing IPC or product functionality.

This specification defines Task 2 in the
[M0 project foundation implementation plan](../plans/2026-12-31-m0-project-foundation.md).
The [M0 project foundation design](2026-12-31-m0-project-foundation-design.md)
and [`docs/PROJECT_PLAN.md`](../../PROJECT_PLAN.md) remain authoritative for
shared architecture and project-wide security principles.

## Scope

### Electron and React foundation

- Add the desktop application to the existing `apps/*` npm workspace.
- Configure electron-vite for Electron Main and React Renderer in development
  and production.
- Create and manage a `BrowserWindow` through the normal Electron application
  lifecycle.
- Mount a minimal static React view identifying Mochi. Do not add product
  navigation, mock domain data, or business behavior.

### Security requirements

Set these `BrowserWindow.webPreferences` explicitly:

- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`
- `webSecurity: true`

Additionally:

- Apply a restrictive Content Security Policy (CSP). Production may load only
  local application resources. Development may allow only the configured local
  electron-vite Renderer and the connections required for development reload.
- Do not expose Node.js APIs or unrestricted capabilities to the Renderer.
- Prevent navigation away from the expected local application page.
- Deny unexpected window creation, including external destinations.
- Do not load remote resources by default.

### TypeScript and workspace boundaries

- Preserve strict TypeScript checking by extending the root
  `tsconfig.base.json`.
- Configure Electron/Main and browser/Renderer code for their respective Node
  and DOM environments without weakening strict checks.
- Keep Electron-specific code in the desktop workspace; do not add Electron or
  Renderer dependencies to `contracts`, `domain`, or `storage`.
- Use npm workspaces only; do not add a monorepo orchestrator.

## Explicit exclusions

Do not implement:

- A Preload entry point or API.
- IPC channels, handlers, or typed IPC contracts.
- Zod IPC validation.
- Business domain logic, storage, or workspace discovery.
- Product UI beyond a static foundation view.
- CI workflows, expanded baseline testing, or installer packaging.

## Acceptance criteria

- [ ] `npm ci` succeeds from the committed lockfile.
- [ ] `npm run dev --workspace @mochi/desktop` starts the application and opens
      its window.
- [ ] The React Renderer mounts and displays the minimal Mochi foundation view.
- [ ] `npm run build` produces a successful production desktop build.
- [ ] `npm run typecheck` succeeds for Main, Renderer, and the desktop workspace
      configuration.
- [ ] Renderer code cannot directly access Node.js APIs.
- [ ] The application explicitly configures all four required BrowserWindow
      security settings.
- [ ] CSP, local-resource loading, navigation restrictions, and window-open
      restrictions meet the requirements.
- [ ] Focused security tests exercise the actual application configuration and
      its development/production behavior.
- [ ] No Preload, IPC, product functionality, CI workflow, or unrelated package
      change is introduced.
