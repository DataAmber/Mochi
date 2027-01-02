# Source Adapter and Observation Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a minimal read-only source integration boundary and a GitHub adapter that emits provenance-preserving observations.

**Architecture:** Add `@mochi/integrations` as a provider-neutral package. Its adapter contracts and observation envelope remain separate from Project/Work domain identity; the GitHub implementation uses an injected fetch-compatible transport and exposes only GET operations. The Project/Work mapping seam is reconciled with Issue #29 after its accepted contracts are available.

**Tech Stack:** TypeScript, Zod 4, Vitest 5, Node.js 22 built-in fetch types, npm workspaces.

**Spec:** `docs/superpowers/specs/2027-01-02-source-adapter-observation-boundary.md`

## Global Constraints

- Read-only only: all provider HTTP operations are GET; no write-back methods are exposed.
- Provider record identity is the tuple provider key + record kind + external identifier; never use provider IDs as Mochi domain IDs.
- Every successful observation preserves retrieval time, provenance, availability, and source revision when available; missing revisions remain unknown.
- Credentials are injected at the transport boundary and are never persisted, logged, or copied into observations.
- Cursors are opaque; a failed page never advances its cursor or reports complete success.
- Duplicate delivery is expected; deduplication uses source reference and revision.
- Use the existing TypeScript, Zod 4, Vitest 5, and npm workspace conventions; add no runtime dependency without evidence.
- Do not define or shadow Project/Work schemas, identity, field authority, or conflict-resolution rules owned by Issue #29.

## Review Focus

- GitHub pagination links that are malformed, cross-origin, or point outside the configured repository/API origin must not cause token leakage or unbounded requests.
- A 403/429 rate-limit response must preserve retry metadata and must not advance the cursor.
- A resource that becomes inaccessible or is deleted between listing and retrieval must remain an explicit unavailable result, not a successful empty payload.
- Duplicate records across overlapping pages or repeated change cursors must remain deterministic and safe for downstream deduplication.
- Missing/unknown revision metadata must remain absent/unknown rather than being synthesized from retrieval time or display fields.

---

### Task 1: Provider-neutral source and observation contracts

**Files:**
- Create: `packages/integrations/package.json`
- Create: `packages/integrations/tsconfig.json`
- Create: `packages/integrations/src/contracts.ts`
- Create: `packages/integrations/src/contracts.test.ts`
- Create: `packages/integrations/src/index.ts`
- Modify: `package-lock.json` only if npm workspace metadata requires it.

**Interfaces:**
- Produces `SourceProviderSchema`, `SourceConnectionSchema`, `SourceRecordReferenceSchema`, `SourceObservationSchema`, `SourceAvailabilitySchema`, `SourceReadResultSchema`, and `SourcePageSchema`.
- `SourceRecordReference` contains `providerId`, `recordKind`, `externalId`, and optional `url`.
- `SourceObservation<T>` contains `reference`, optional `sourceRevision`, `retrievedAt`, `provenance`, `availability`, and `payload`.
- `SourcePage<T>` contains `observations`, `failures`, optional opaque `nextCursor`, and `complete`.

- [x] **Step 1: Write contract tests first**
  - Test valid provider/connection metadata.
  - Test source-reference identity fields are required and provider-scoped.
  - Test observation requires UTC retrieval time and provenance.
  - Test absent source revision remains valid and absent.
  - Test unavailable/deleted/access-denied states cannot be represented as successful observations.
  - Test page cursor is opaque; partial item failures can coexist with successful observations but must prevent cursor advancement.
  - Test a fully processed page may return an opaque next cursor.

- [x] **Step 2: Run focused tests and verify failure**
  - Run: `npm run test --workspace @mochi/integrations`
  - Expected: FAIL because the package/contracts do not yet exist.

- [x] **Step 3: Implement schemas and exported types**
  - Use strict Zod objects and discriminated result unions.
  - Keep payload generic/unknown at the provider-neutral boundary; do not introduce Project/Work domain fields.

- [x] **Step 4: Run focused tests and typecheck**
  - Run: `npm run test --workspace @mochi/integrations`
  - Run: `npm run typecheck --workspace @mochi/integrations`
  - Expected: PASS. (First implementation run 53337384649: typecheck passed; 24/25 tests passed. The remaining assertion expected a path without its actual query parameters; update the test to assert the full provenance endpoint.)

- [x] **Step 5: Commit**
  - `feat(integrations): define source observation contracts`

### Task 2: Adapter interface, pagination and failure semantics

**Files:**
- Create: `packages/integrations/src/adapter.ts`
- Create: `packages/integrations/src/adapter.test.ts`
- Create: `packages/integrations/src/errors.ts`
- Modify: `packages/integrations/src/index.ts`

**Interfaces:**
- Produces `SourceAdapter` with `getRecord(reference)`, `listRecords(request)`, and `listChanges(request)`.
- Produces typed `SourceAdapterError` with category, retryability, and optional retry-after metadata.
- List/change operations return `SourcePage<T>`; cursors are opaque strings.

- [x] **Step 1: Write tests first**
  - Verify duplicate observations are preserved for downstream deduplication (adapter does not silently drop records).
  - Verify partial item failures can coexist with observations.
  - Verify a page with item-level failures is not complete and does not return a next cursor.
  - Verify a fully processed page can return an opaque next cursor.
  - Verify transient and permanent failures are distinguishable.
  - Verify no adapter write operation exists in the public interface.

- [x] **Step 2: Run focused tests and verify failure**
  - Run: `npm run typecheck` (CI run 53336313246, Ubuntu 24.04)
  - Expected/observed: FAIL with TS2307 for the missing `adapter.js` and `errors.js` modules. This confirmed the test-first boundary.

- [x] **Step 3: Implement adapter and error contracts**
  - Keep provider-independent semantics in this module; do not import GitHub types.

- [x] **Step 4: Run focused tests and typecheck**
  - Run: `npm run test --workspace @mochi/integrations`
  - Run: `npm run typecheck --workspace @mochi/integrations`
  - Expected: PASS.

- [x] **Step 5: Commit**
  - `feat(integrations): define read-only source adapter interface`

### Task 3: GitHub transport and safe pagination

**Files:**
- Create: `packages/integrations/src/github/client.ts`
- Create: `packages/integrations/src/github/client.test.ts`
- Create: `packages/integrations/src/github/errors.ts`
- Modify: `packages/integrations/src/index.ts`

**Interfaces:**
- Produces `createGitHubClient(options)` with injected `fetch`, optional token callback, API base URL, and API version.
- Client exposes only `get(pathOrUrl)`; callers cannot issue arbitrary HTTP methods.
- Pagination returns parsed items and an opaque next URL cursor after validating that it remains on the configured GitHub API origin.

- [x] **Step 1: Write transport tests first**
  - Verify all requests use GET.
  - Verify optional authorization is injected only into requests to the configured API origin.
  - Verify token values are not included in thrown errors.
  - Verify Link-header next-page parsing.
  - Verify cross-origin/malformed pagination links are rejected before credentials are sent.
  - Verify 403/429 responses preserve retry-after/rate-limit reset metadata.
  - Verify 404 and 401/403 permission cases map to explicit error categories.

- [x] **Step 2: Run focused tests and verify failure**
  - Run: `npm run typecheck` (CI run 53336625675, Ubuntu 24.04)
  - Expected/observed: FAIL with TS2307 for the missing GitHub client and TS2493/TS2339 for the untyped fetch mock call arguments. The mock typing is corrected in the implementation step.

- [x] **Step 3: Implement GET-only client and error mapping**
  - Use the injected fetch-compatible function; do not add an HTTP dependency.
  - Never include request headers or token values in error messages.

- [x] **Step 4: Run focused tests and typecheck**
  - Run: `npm run test --workspace @mochi/integrations`
  - Run: `npm run typecheck --workspace @mochi/integrations`
  - Expected: PASS.

- [x] **Step 5: Commit**
  - `feat(integrations): add read-only GitHub REST client`

### Task 4: GitHub repository, issue, pull request and commit observations

**Files:**
- Create: `packages/integrations/src/github/adapter.ts`
- Create: `packages/integrations/src/github/adapter.test.ts`
- Create: `packages/integrations/src/github/schemas.ts`
- Modify: `packages/integrations/src/index.ts`

**Interfaces:**
- Produces `createGitHubSourceAdapter(options)` implementing `SourceAdapter`.
- Supports source record kinds `repository`, `issue`, `pull_request`, and `commit`.
- Maps provider payloads into observations with source references, revision metadata where supplied, retrieval time, provenance, and explicit availability.
- Uses repository-scoped REST endpoints and opaque pagination cursors.

- [x] **Step 1: Write adapter tests first**
  - Verify repository, issue, pull request, and commit references use GitHub-scoped external identifiers.
  - Verify issues and pull requests remain distinct record kinds while preserving GitHub API's shared issue resource behavior.
  - Verify updated timestamps/SHAs are used only when supplied as source revision metadata; never synthesize revisions.
  - Verify retrieval timestamp and endpoint provenance are attached to every observation.
  - Verify deleted/not-found and inaccessible records are explicit unavailable results.
  - Verify repeated page data remains observable and stable.

- [x] **Step 2: Run focused tests and verify failure**
  - Run: `npm run typecheck` (CI run 53337173552, macOS)
  - Expected/observed: FAIL with TS2307 for the missing GitHub adapter; implicit-any diagnostics were a consequence of the missing exported adapter type and are expected to resolve when the implementation is added.

- [x] **Step 3: Implement GitHub record normalization**
  - Keep normalized envelope provider-neutral; provider-specific payload remains explicitly typed under the GitHub namespace.
  - Do not map GitHub repository/issue IDs to Project/Work IDs.

- [x] **Step 4: Run focused tests and typecheck**
  - Run: `npm run test --workspace @mochi/integrations`
  - Run: `npm run typecheck --workspace @mochi/integrations`
  - Expected: PASS.

- [x] **Step 5: Commit**
  - `feat(integrations): observe GitHub repositories and work records`

### Task 5: Incremental changes and verification observations

**Files:**
- Create: `packages/integrations/src/github/changes.test.ts`
- Modify: `packages/integrations/src/github/adapter.ts`
- Modify: `packages/integrations/src/github/schemas.ts`
- Modify: `packages/integrations/src/index.ts`

**Interfaces:**
- Implements `listChanges(request)` for the supported GitHub record kinds using opaque page cursors and provider-supported update/since parameters.
- Exposes check/workflow verification metadata only where the GitHub API returns it; no assessment conclusion is derived in the adapter.

- [x] **Step 1: Write change-feed tests first**
  - Verify initial enumeration and subsequent cursor continuation.
  - Verify duplicate delivery across overlapping pages.
  - Verify cursor is not advanced after transport, rate-limit, or page-parse failure.
  - Verify a partial page preserves both successful observations and item-level failures.
  - Verify check/workflow records retain exact commit SHA when supplied and do not imply acceptance/satisfaction.

- [x] **Step 2: Run focused tests and verify failure**
  - Run: `npm run test --workspace @mochi/integrations`
  - Expected: FAIL because incremental change enumeration is incomplete.

- [x] **Step 3: Implement incremental retrieval and verification observation mapping**
  - Use provider cursors as opaque values; do not infer missing changes from page ordering.
  - Do not invent a durable cursor store or background scheduler.

- [x] **Step 4: Run focused tests and typecheck**
  - Run: `npm run test --workspace @mochi/integrations`
  - Run: `npm run typecheck --workspace @mochi/integrations`
  - Expected: PASS.

- [x] **Step 5: Commit**
  - `feat(integrations): add incremental GitHub observations`

### Task 6: Reconcile Issue #29 contracts and verify the feature

**Files:**
- Modify only the minimal integration mapping seam required by the accepted Issue #29 contracts.
- Modify: `docs/superpowers/specs/2027-01-02-source-adapter-observation-boundary.md`
- Modify: `docs/superpowers/plans/2027-01-02-source-adapter-observation-boundary.md`

**Interfaces:**
- Consumes only the merged/approved Project/Work contract API from Issue #29.
- Produces an explicit mapping boundary; no duplicate Project/Work schemas or source-authority rules.

- [ ] **Step 1: Inspect Issue #29 merged contract API and tests**
  - Confirm exact exported names, identity semantics, authority metadata, and normalization behavior from its merged code/spec.
  - If #29 is not merged, keep the mapping seam deferred and record it as a blocker to final acceptance; do not guess the interface.

- [ ] **Step 2: Write mapping tests first**
  - Verify GitHub observations map through the accepted Project/Work contract without leaking provider identity into domain identity.
  - Verify conflicting or incomplete source data follows #29 semantics without being overwritten by the adapter.

- [ ] **Step 3: Implement the narrow mapping seam, if required**
  - If the accepted #29 API does not require code changes in this package, document the verified compatibility instead of adding an unnecessary abstraction.

- [ ] **Step 4: Run full repository verification**
  - Run: `npm run typecheck`
  - Run: `npm test`
  - Run: `npm run build`
  - Expected: all commands exit 0.

- [ ] **Step 5: Commit**
  - `test(integrations): verify source adapter domain compatibility`

## Execution Rulings

- Ruling: Start #30 in parallel under the user's explicit instruction, but stack the integration branch on #29's contract branch and consume its `SourceRecordIdentitySchema`; keep all product changes isolated to `packages/integrations` and defer Project/Work mapping until #29 is merged — this avoids idle time without duplicating or modifying #29's contracts — cost if wrong: the stacked branch must be refreshed if #29 changes before merge.
- Task 2 connection test-first verification: CI run 53339257756 exposed missing connection arguments in two direct test factory calls and a restricted-capability fixture inferred as `string[]`; all fixtures now use the validated `SourceConnectionSchema` and pass the connection explicitly.

## Verification Record

- Task 1 RED: CI run [53335794861](https://github.com/DataAmber/Mochi/actions/runs/53335794861), typecheck failed on the intentionally missing contracts module. GREEN: [53336072313](https://github.com/DataAmber/Mochi/actions/runs/53336072313), Ubuntu/macOS/Windows all passed typecheck, tests, and build.
- Task 2 RED: CI run [53336313246](https://github.com/DataAmber/Mochi/actions/runs/53336313246), typecheck failed on the intentionally missing adapter/error modules. GREEN: [53336428368](https://github.com/DataAmber/Mochi/actions/runs/53336428368), all three OS jobs passed.
- Task 3 RED: CI run [53336796032](https://github.com/DataAmber/Mochi/actions/runs/53336796032), typecheck exposed the missing GitHub client and a test mock typing defect. GREEN: [53336884669](https://github.com/DataAmber/Mochi/actions/runs/53336884669), all three OS jobs passed.
- Task 4/5: initial implementation CI [53337384649](https://github.com/DataAmber/Mochi/actions/runs/53337384649) passed typecheck but exposed one incorrect provenance endpoint expectation (24/25 integration tests passed). The test was corrected to include query parameters. CI [53337812605](https://github.com/DataAmber/Mochi/actions/runs/53337812605) then passed all three OS jobs, including typecheck, all tests, and desktop build. Additional cursor/rate-limit/security regression tests are being verified in the current run.
- Latest hardening run [53338687079](https://github.com/DataAmber/Mochi/actions/runs/53338687079) exposed a check-run ID regex escaping defect (32/34 tests passed); fixed the regex and corrected the check-run API fixture to match the direct get-by-ID response. The permission-error provenance assertion is also strengthened.
- Follow-up review tests in [53340924008](https://github.com/DataAmber/Mochi/actions/runs/53340924008) exposed three edge cases: commit/workflow IDs were not validated before requests, repository-list permission state was flattened to not-found, and API base URL credentials were not rejected. These are corrected in the next implementation commit.
- Local execution is not available in this session; test and build evidence is from the repository's GitHub Actions runners. No local test run is claimed.
- Issue #29 mapping remains deferred until its contracts are merged and can be consumed without duplication.
- Independent whole-branch review and final acceptance verification remain outstanding.

Do not mark the Spec Done until Issue #29 reconciliation, independent review, required CI, and all applicable Acceptance Criteria are verified.
