# Testing Conventions

This document is the single source of truth for repository-wide testing conventions and version-specific test-runner behavior. Keep detailed testing rules here; `AGENTS.md` only points contributors to this document.

## Vitest 5: mock history and module initialization

The repository uses Vitest 5 (`^5.1.2`). In Vitest 5, `clearMocks` defaults to `true`: Vitest clears mock call history before each test while preserving mock implementations.

Consequently, do not assert in a test body that a top-level module import called a mock. Static imports execute while the test module is being evaluated, before individual tests run; Vitest then clears that call history before the test assertion runs. This can make a correctly executed module appear not to have run.

For a module whose import performs the behavior under test (for example, the Electron Preload entry calling `contextBridge.exposeInMainWorld`), reset the module registry and dynamically import the entry in `beforeEach`, after Vitest has applied its per-test mock cleanup:

```ts
beforeEach(async () => {
  vi.resetModules();
  await import('./index.js');
});
```

Keep `vi.mock(...)` and `vi.hoisted(...)` at the test file's top level. In the test body, assert against the mock calls made by that test's fresh module import.

Do not set `clearMocks: false` globally merely to preserve import-time call history. That weakens test isolation and hides the lifecycle mismatch instead of making the test exercise the module independently.

### Preload test coverage

For an Electron Preload entry, tests should capture the object passed to `contextBridge.exposeInMainWorld` and verify:

- The exposed global name and exact public API shape.
- The method invokes the shared IPC channel with the required arguments (zero arguments for `app:ping`).
- The method returns the same promise produced by `ipcRenderer.invoke`.

Use the production Preload entry in the test; do not duplicate its implementation in a test-only helper.

### When this applies

This is a general Vitest 5 rule for tests observing mock calls caused during module initialization, not a special behavior of Electron. Apply the same reasoning to other top-level side effects and setup modules.