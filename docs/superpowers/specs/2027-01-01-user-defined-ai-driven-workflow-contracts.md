# User-defined AI-driven Workflow Contracts

**Status:** Implemented — PR #17 CI verified

## Intent

Define versioned contracts for user-authored Workflows and the records that describe a Topic's AI-driven execution. Users define the process; AI evaluates the Topic's documents against each Step's completion criteria and advances through the ordered Steps automatically. Mochi preserves the definitions, run identity, evaluation evidence, and append-only history.

This feature establishes the persisted data boundary only. It does not implement AI invocation, document discovery, evaluation orchestration, event storage/replay, or UI.

## Approaches

- **Built-in product workflows:** rejected because SDLC, Research, Diagnosis, and similar processes must be authored by users rather than imposed by Mochi.
- **User-defined ordered Steps with document-driven evaluation (chosen):** the definition owns ordered Steps and their completion criteria; each evaluation records the completed prefix and the first incomplete or blocked Step. This supports automatic progression and re-evaluation without a general workflow engine.
- **General graph workflow engine:** rejected for this increment because branching, loops, parallel Steps, and arbitrary transitions add substantial semantics that are not required for the agreed first version.

## Goals

- Define strict, versioned Zod contracts and inferred TypeScript types for Workflow Definition, Workflow Run, and Workflow Evaluation.
- Allow users to define any Workflow name, description, and one or more ordered Steps, including a single-Step Workflow.
- Make Step order explicit through array order; each Step defines its goal and completion criteria.
- Bind each Run to an immutable Workflow Definition version.
- Record AI evaluation outcomes and the exact document Snapshots used as evidence.
- Represent automatic progression as an ordered prefix of completed Step assessments followed by at most one incomplete or blocked assessment.
- Extend the existing Event union with Topic-scoped Workflow start and evaluation events.
- Permit later evaluations to revise earlier conclusions when source documents change; evaluation history is append-only, conclusions are not irreversible facts.

## Non-goals

- Built-in SDLC, Research, Diagnosis, Review, or other Workflow templates.
- Branching, loops, parallel Steps, conditional transitions, or user-controlled Step advancement.
- AI provider integration, prompts, tool execution, orchestration, scheduling, or retries.
- Document discovery, reading, hashing, or Snapshot creation.
- Event persistence, replay/reduction, storage layout, migrations, UI, or CLI.
- Workflow Definition authoring UI or a general-purpose automation engine.

## Domain model

### Workflow Definition

A reusable, workspace-level, versioned template with:

- `schemaVersion: 1`
- `id`: stable ULID identifying the logical Workflow.
- `version`: positive integer. Each published revision increments this value; a version is immutable.
- `name`: non-empty, non-whitespace name.
- `description`: non-empty description of the Workflow's intent.
- `steps`: non-empty ordered array of Step Definitions.

Each Step Definition has:

- `id`: stable ULID unique within this definition version.
- `name`: non-empty display name.
- `goal`: non-empty statement of the outcome sought by this Step.
- `completionCriteria`: non-empty user-authored criteria AI must evaluate against Topic documents.
- `evaluationGuidance`: optional additional user-authored guidance for evaluation.

The array order is authoritative. A one-Step definition is valid. Step IDs must be unique within a definition. A new definition revision retains the logical Workflow ID and increments version; the schema validates shape, while persistence/application logic must enforce version immutability and monotonic publication.

### Workflow Run

A Topic-scoped execution record with:

- `schemaVersion: 1`
- `id`: ULID identifying this Run.
- `topicId`: owning Topic.
- `workflowId` and `workflowVersion`: exact immutable Definition revision selected when the Run starts.
- `startedAt`: canonical UTC timestamp.

A Topic may have more than one Run over time. This contract does not impose a single-active-Run constraint. A Run does not copy the Definition; consumers must retain and resolve the referenced immutable version.

Run status and current Step are derived from the latest valid Evaluation for that Run; they are not duplicated as mutable fields on the Run record.

### Workflow Evaluation

An immutable record of one AI assessment:

- `schemaVersion: 1`
- `id`: ULID identifying the Evaluation.
- `workflowRunId`, `workflowId`, `workflowVersion`, and `topicId`: identify the exact Run and Definition revision evaluated.
- `evaluatedAt`: canonical UTC timestamp.
- `documentSnapshots`: the Snapshot descriptors for the Topic document contents considered in this evaluation. At most one Snapshot per Document; an empty list is valid.
- `stepAssessments`: ordered assessments for the evaluated prefix of the Definition's Steps.

Each Step Assessment has:

- `stepId`: the assessed Step.
- `status`: `complete`, `incomplete`, or `blocked`.
- `rationale`: non-empty explanation of the decision.
- `evidence`: zero or more references to a Snapshot and Document, optionally with a quoted excerpt.

The assessments must form a prefix of the Definition's ordered Steps. Completed assessments may be followed by one `incomplete` or `blocked` assessment, but no assessment may follow that first non-complete assessment. If every Step is complete, the Workflow is complete. If the last assessment is incomplete or blocked, it identifies the current Step. If the list is empty, the first Step is current and has not yet been assessed. The consumer must validate Step IDs and exact prefix alignment against the referenced Definition version. A non-empty assessment list ending in `complete` is valid only when it covers every Step in that Definition; otherwise the next Step would have been skipped. An empty assessment list represents a Run that has not yet assessed its first Step. It must also verify that `workflowRunId` resolves to a Run with the same `topicId`, `workflowId`, and `workflowVersion`, and that the Run's immutable Definition revision exists.

Every evidence reference must identify a Snapshot included in `documentSnapshots`, and its Document ID must match that Snapshot. Every Snapshot must belong to the Evaluation's Topic. This ensures evidence is traceable to the exact content baseline used by the AI.

A later Evaluation may report a previously complete Step as incomplete or blocked, or may reach a different conclusion, when documents change. The earlier Evaluation remains in history.

## Event integration

Extend the existing strict version 1 Event union with:

| Event type | Payload |
|---|---|
| `workflow.started` | `{ run: WorkflowRun }` |
| `workflow.evaluated` | `{ evaluation: WorkflowEvaluation }` |

For both variants, the nested record's `topicId` must equal the Event envelope's `topicId`. Evaluation records are historical facts about an assessment attempt; they do not make the assessment conclusion irreversible. A completed Workflow is represented by an Evaluation whose assessments mark every Step complete; no separate mutable completion event is required.

Workflow Definitions are workspace-level reusable configuration and are not embedded in Topic Events in this version.

## Shared conventions and compatibility

- Reuse the existing Zod 4 dependency, ULID schema, UTC timestamp schema, and Snapshot schema; add no dependencies.
- All persisted objects are strict. Unknown fields and unsupported schema versions are rejected.
- Infer TypeScript types from Zod schemas; do not maintain parallel interfaces.
- Schemas validate records and do not generate IDs/timestamps, repair data, or mutate records.
- Version 1 is an explicit persisted format. Any incompatible shape change requires an explicit versioning decision.
- Existing Event variants retain their current payloads and semantics.

## Acceptance criteria

- [x] Workflow Definition accepts valid definitions with one or multiple ordered Steps.
- [ ] Workflow Definition rejects empty names/descriptions/Step fields, empty Step arrays, invalid IDs/versions, duplicate Step IDs, and unknown fields.
- [ ] Workflow Run validates its versioned identity and exact Definition version reference.
- [ ] Workflow Evaluation validates its versioned identity, Step assessment statuses, non-empty rationale, and ordered-prefix rule.
- [ ] Evaluation rejects duplicate Document Snapshots, cross-Topic Snapshots, evidence referencing absent Snapshots, and evidence whose Document ID does not match the referenced Snapshot.
- [ ] Empty Snapshot and assessment arrays are valid for a newly started Run before its first evaluation / a Topic with no Documents.
- [ ] A one-Step Workflow can be represented and completed.
- [ ] EventSchema accepts `workflow.started` and `workflow.evaluated`, and rejects Topic identity mismatches and unknown fields.
- [ ] All new schemas and inferred types are exported from `@mochi/contracts`.
- [ ] Focused tests, repository typecheck, full tests, and build pass.
- [ ] No AI integration, event persistence/replay, UI, branching, or workflow execution engine is introduced.
