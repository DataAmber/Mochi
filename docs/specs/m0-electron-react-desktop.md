# M0 Task 2 — Electron + React Secure Desktop

**Status:** Proposed

## Objective

Create the smallest runnable, secure Electron + React desktop shell in the
existing npm workspace. This task establishes the desktop application boundary;
it does not implement the IPC vertical slice or product functionality.

This specification refines Task 2 of the
[M0 project foundation plan](../superpowers/plans/2026-12-31-m0-project-foundation.md).
The [M0 project foundation design](../superpowers/specs/2026-12-31-m0-project-foundation-design.md)
and [`docs/PROJECT_PLAN.md`](../PROJECT_PLAN.md) remain authoritative for shared
architecture and project-wide security principles. The existing plan includes
later IPC work; Task 2 stops before that work begins.

## Scope

### Electron and React foundation

- Add `apps/desktop` as an npm workspace using the existing `apps/*` workspace
  pattern.
- Configure electron-vite with separate Electron Main and React Renderer
  entry points, using its development server in development and built local
  assets in production.
- Create and manage a `BrowserWindow` from Electron Main and close the window
  cleanly with the normal Electron application lifecycle.
- Mount a minimal static React view that identifies Mochi. Do not add product
  navigation, mock domain data, or business behavior.

### Security defaults

Set these `webPreferences` explicitly for the application window:

- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`
- `webSecurity: true`

Additionally:

- Apply a restrictive Content Security Policy. Production may load only local
  application resources; development may allow only the local electron-vite
  Renderer and the connections required for its development reload.
- Do not expose Node.js APIs or unrestricted capabilities to the Renderer.
  This task has no Preload bridge or Renderer-to-Main IPC surface.
- Prevent navigation away from the expected local application page.
- Deny creation of unexpected windows, including external destinations.
- Do not load remote scripts, styles, fonts, images, or other resources by
  default.

### TypeScript and workspace boundaries

- Keep strict type checking enabled by extending the existing root
  `tsconfig.base.json`.
- Configure Electron/Main and browser/Renderer compilation for their respective
  Node and DOM environments without weakening strict checks.
- Keep Electron-specific code in `apps/desktop`; do not add dependencies from
  Electron or the Renderer to `contracts`, `domain`, or `storage`.
- Add desktop workspace scripts for development, production build, and
  type-checking. Existing root workspace scripts must include the desktop
  workspace without adding a monorepo orchestrator.

## Explicit exclusions

Do not implement:

- `app.ping()` or any other IPC functionality or channel.
- Typed IPC contracts or Zod IPC validation.
- A Preload API or unrestricted Node.js access from the Renderer.
- Business domain logic, storage, or workspace discovery.
- Product UI beyond a static foundation view.
- CI workflows or expanded baseline testing.
- Installer packaging or other M0 tasks.

## Acceptance criteria

- [ ] `npm ci` succeeds from the committed lockfile.
- [ ] `npm run dev --workspace @mochi/desktop` starts the application and opens
      its window.
- [ ] The React Renderer mounts and displays the minimal Mochi foundation view.
- [ ] `npm run build` produces a successful production desktop build.
- [ ] `npm run typecheck` succeeds for Main, Renderer, and the desktop workspace
      configuration.
- [ ] Renderer code cannot directly access Node.js APIs.
- [ ] The BrowserWindow explicitly sets `nodeIntegration: false`,
      `contextIsolation: true`, `sandbox: true`, and `webSecurity: true`.
- [ ] The CSP, local-resource policy, navigation guard, and window-open handler
      restrict the application as specified.
- [ ] No IPC, product functionality, CI workflow, or unrelated package change
      is introduced.

## Implementation plan

1. Add the `apps/desktop` workspace manifest and scripts; add only the
   dependencies listed below.
2. Configure electron-vite entry points and strict TypeScript configurations
   that extend the root base while separating Node and DOM compilation.
3. Implement the Main-process lifecycle and minimal BrowserWindow with all
   security options explicit. Load the development Renderer URL only in
   development and the built local HTML file in production.
4. Add restrictive CSP and guards for navigation and new-window requests. Add
   a minimal React entry point and static Mochi view; do not add a Preload
   bridge.
5. Add only focused security-configuration checks needed for this boundary;
   do not establish a broader test baseline or CI.
6. Verify clean install, development launch and Renderer mount, production
   build, TypeScript checks, and the security checks below. Run
   `git diff --check`.

### Proposed implementation files

- Create `apps/desktop/package.json`
- Create `apps/desktop/electron.vite.config.ts`
- Create `apps/desktop/tsconfig.json`
- Create `apps/desktop/tsconfig.node.json`
- Create `apps/desktop/tsconfig.web.json`
- Create `apps/desktop/src/main/index.ts`
- Create `apps/desktop/src/main/window-security.test.ts`
- Create `apps/desktop/src/renderer/index.html`
- Create `apps/desktop/src/renderer/src/main.tsx`
- Create `apps/desktop/src/renderer/src/App.tsx`
- Update `package-lock.json` for the new workspace and dependencies

No root TypeScript configuration change is anticipated: the desktop configs
should extend the existing strict base. Do not create a Preload file unless a
later specification introduces a narrowly scoped bridge.

### Dependency rationale

- **Electron** supplies the desktop runtime and Main-process APIs.
- **electron-vite** coordinates Electron Main and Vite Renderer development
  and production builds.
- **React** and **React DOM** are required to implement and mount the Renderer.
- **Vite** and **@vitejs/plugin-react** provide the Vite React transformation
  and development reload used by the Renderer configuration.
- **@types/node**, **@types/react**, and **@types/react-dom** provide the
  environment types for Electron/Node and React. Reuse the root TypeScript and
  Vitest installations; do not add workspace-local copies.

Place Electron, electron-vite, Vite, the React plugin, and type packages in the
desktop workspace's `devDependencies`; place React and React DOM in its
`dependencies`. Confirm peer/version compatibility when implementing.

Use compatible versions and update the existing npm lockfile. Do not add a
monorepo orchestrator, UI framework, IPC library, or test framework for this
task. Reuse the root Vitest installation for the focused security checks.

### Security risks and verification

| Risk | Required control | Verification |
| --- | --- | --- |
| Renderer gains Node.js access | Explicitly disable Node integration; enable context isolation and sandbox; do not expose a bridge | Inspect BrowserWindow options and confirm Node globals/`require` are unavailable in the running Renderer |
| Renderer loads untrusted or remote content | Explicit `webSecurity`; restrictive CSP; local application resources only | Inspect effective CSP and loaded resource URLs in development and production |
| Compromised content navigates to another origin | Block unexpected navigation | Focused test invokes the navigation guard with an unexpected URL and verifies it is prevented |
| Content opens a new external window | Deny window-open requests | Focused test invokes the window-open handler and verifies denial |
| Development allowances weaken production | Scope local development/HMR allowances to development only | Verify the production CSP contains no development or remote origins |
| Main and Renderer use incompatible compiler assumptions | Separate Node and DOM configs, both extending the root strict base | Run the desktop type-check script and root `npm run typecheck` |

The development smoke test must confirm the window opens and React mounts. The
production build and focused checks must confirm the production resource and
security configuration; no browser E2E or CI infrastructure is part of this
task.
