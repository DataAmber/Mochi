Mochi — Project Plan

«Product plan for Mochi's second phase. This document defines the product direction, scope, roadmap, architecture boundaries, and delivery principles. Feature specifications will be designed separately.»

1. Product Vision

Mochi is a local-first workspace for human-in-the-loop collaboration, organized around Topics and centered on reviewing document and file changes.

Mochi has two equally important core product pillars:

1. **Topic Management:** Organize independent work Topics and manage their review progress through a centralized review board.
2. **Document and File Change Review:** Help users understand changes, discuss specific content in context, and provide actionable feedback.

Human-in-the-loop collaboration connects these pillars through an iterative review and feedback process in which humans and external tools can participate. People and external tools are equal participants in the same review record; authorship records provenance, not an authentication boundary. Mochi does not manage external agents, CLIs, or their sessions.

Longer-term product direction may also include **user-defined, AI-driven Workflows**: users define reusable processes and ordered Steps, while AI evaluates Topic documents against the user's completion criteria and derives progress. This is a separate capability from the initial Markdown review workflow; it does not make Mochi an external-agent or session manager.

2. Product Scope

Initial Product Scope

- Topic-based organization and Topic review progress through a centralized review board.
- Document and file change review as the central workflow.
- Markdown rendering and structured Markdown diff.
- Review views: rendered document, changes, and side-by-side comparison.
- Selection-based comments anchored to Markdown source.
- Snapshot-based review baselines by default.
- Optional Git commit as a review baseline when the workspace is a Git repository.
- A small CLI interface for listing comments and adding replies.
- Copyable handoff context for external tools.

Markdown is the first supported content format, and the initial implementation focuses on Markdown review. Support for Python, JavaScript, or other text-based formats may be considered as a future extension if real usage demonstrates a need; this is not a commitment to scope or delivery timing.

Explicitly Out of Scope for the Initial Release

- User-defined AI-driven Workflow authoring and execution. This is a future, separately specified capability, not part of M0–M5 or the first usable release.

- Agent or session management.
- Automatically launching external CLIs or providing an embedded terminal.
- Login, cloud sync, credential management, or remote services.
- A general-purpose code editor.
- Native installers; development and use start from the Git repository with npm.
- Code-file diff, Git worktree management, persistent multi-pane review, and MCP integration.

Code-file diff is outside the initial release, but is not permanently outside the product direction. Any additional text-based formats or code-file review may be considered later only when real usage demonstrates a need.

3. Product Principles

- Local-first: project data stays in the user's working directory.
- Git optional: core review workflows must work in directories that are not Git repositories.
- Review-centered: optimize first for understanding changes and discussing them, not for editing documents.
- Participant-neutral: a human or an external tool can add a comment or reply; the author is source metadata, not an authentication boundary.
- Small surface area: prefer a few clear concepts and mature libraries over framework-heavy infrastructure or custom abstractions.
- Data safety: never silently discard malformed or conflicting user data; make failures visible and actionable.
- Conservative anchoring: when a comment cannot be mapped confidently after edits, mark it unresolved rather than attaching it to the wrong text.

4. Core Concepts

The initial domain consists of four core concepts:

- Topic: a unit of work and review progress.
- Document: content belonging to a topic; Markdown is the first supported format.
- Comment thread: an anchored comment and its replies.
- Event: an append-only record describing a domain change.

A snapshot is a checkpoint of document content used as a review baseline. It is storage/review infrastructure rather than an additional user-facing domain concept.

Avoid adding fields such as assignee, priority, or due date until actual workflows require them.

5. Review Model

- Markdown is the first supported format for the review workflow.
- For non-Git workspaces, the default baseline is the snapshot captured when the user marks a review as complete. The next review compares the current document with that snapshot.
- In Git workspaces, users may optionally choose a commit as the baseline.
- Markdown diff should align structural blocks such as paragraphs and code blocks, then show word-level changes within changed blocks.
- Review modes are rendered document, changes-only, and side-by-side.
- Comments anchor to Markdown source positions and retain quote plus surrounding context (prefix/suffix).
- Comments on deleted or no-longer-identifiable text remain in the discussion history and are marked unresolved. Ambiguous matches must not be silently auto-attached.

6. Architecture and Technology Direction

High-level Dependency Flow

Renderer (React) -> typed IPC -> Electron Main -> storage
CLI (later) ---------------------> domain -> storage
Electron Main ------------------> domain
storage -------------------------> working directory

The desktop application and CLI must share the same contracts, domain rules, and storage implementation. Do not duplicate validation or persistence logic in the CLI.

Initial Package Boundaries

- contracts: Zod schemas and persisted file-format contracts.
- domain: pure business rules and state derivation.
- storage: filesystem access, snapshots, event persistence, and safe writes.
- apps/desktop: Electron Main, preload, and React Renderer.

Use npm workspaces. The initial repository does not need a heavyweight monorepo orchestrator.

Technology Stack

- TypeScript with strict mode.
- Electron and electron-vite.
- React with Vite.
- Tailwind CSS and shadcn/ui.
- remark/rehype for Markdown parsing and rendering, with sanitization (for example, rehype-sanitize).
- jsdiff for established text/line/word diff algorithms; Mochi owns Markdown structural alignment and mapping, not a bespoke Myers implementation.
- Zod for runtime validation.
- ULID for event identifiers, with explicit timestamps and deterministic tie-breaking rules where needed.
- Node.js fs/promises and crypto for filesystem operations and content hashes.
- Vitest and Playwright for unit/integration and end-to-end testing.

Add remark-gfm if GitHub-flavored Markdown features such as tables and task lists are required. Avoid adding databases, Agent SDKs, ACP, MCP, or other infrastructure before a demonstrated requirement.

7. Data and Persistence Direction

A topic's data lives alongside its working content, for example:

work/<topic>/
├── spec.md
└── .mochi/
    ├── topic.json
    ├── documents/<document-id>.json
    ├── events/<ULID>.json
    └── snapshots/<content-hash>

- `topic.json` stores the versioned Topic metadata record.
- `documents/<document-id>.json` stores each versioned Document metadata record; its `path` references the Markdown file, which remains the sole source of truth for document content.
- A Workspace is a user-selected directory containing Topic directories; no Workspace-level database or index is required.
- Events are append-only; current state is derived by replaying or reducing events.
- Snapshots are content-addressed where practical, enabling deduplication.
- Persisted formats are versioned and documented as public project formats.
- Writes must be safe against partial writes and concurrent updates.
- Corrupt or invalid records must be reported; do not silently skip data in a way that changes the apparent state.
- ULID ordering is not a guarantee of causal ordering across processes. Store timestamps and define tie-breaking/conflict behavior explicitly.

Detailed schemas and migration behavior belong in feature specifications.

8. External Tool Interface

The initial external interface is intentionally small:

mochi comments list <topic> --json
mochi reply <comment-id> --author codex --body-file reply.md

The UI can provide a "Copy handoff" action that includes pending comments and the relevant CLI usage. It generates text; it does not launch or manage an external tool.

The CLI must call the same domain and storage packages as the desktop app. Its working directory must be explicit or predictably configurable (for example, "--workdir" with an environment-variable default).

The "author" field records provenance; it is not authentication. Any process with write access to the data can potentially claim any author, so human-only actions are conventions rather than a security guarantee.

9. Security and Reliability Baseline

- Electron Renderer runs sandboxed, with context isolation and no direct Node.js access.
- Preload exposes only narrow, typed IPC operations.
- Validate IPC arguments and sender/origin; do not expose generic filesystem or shell execution.
- Enforce canonical realpath boundaries for all workspace paths; account for symlinks.
- Use atomic persistence patterns and explicit concurrency control.
- Treat Markdown and comments as untrusted input; sanitize rendered HTML, apply a restrictive CSP, and do not load remote resources by default.
- Block unexpected navigation and external-window creation.
- Report malformed events, failed writes, and conflicts clearly.
- Pin and audit dependencies; check licenses and security advisories.

Security details and threat-model tests should be specified alongside the features that introduce each boundary.

10. Roadmap

M0 — Project Foundation

- Establish npm workspaces and the desktop application skeleton.
- Configure Electron, React, Vite, and TypeScript strict mode.
- Create contracts, domain, and storage package boundaries.
- Set up CI and baseline tests.
- Establish Electron security defaults and typed IPC conventions.

Exit Criteria: a clean install starts the desktop application; CI passes; Renderer has no Node access; IPC surface is narrow and validated.

M1 — Local Data Foundation

- Define versioned contracts for topics, documents, events, and snapshots.
- Discover and load topics/documents from a working directory.
- Integrate one persistently configured Workspace in the desktop app and restore it automatically on startup.
- Show available Topics and Documents in the desktop Workspace overview.
- Implement append-only event persistence and snapshot storage.
- Implement path boundary checks, atomic writes, and concurrency handling.
- Make corruption and persistence errors visible.

Exit Criteria: state can be reconstructed from persisted data; concurrent/interrupted writes do not silently lose updates; corruption is actionable.

M2 — Markdown Review

The first implementation of the broader document and file change review workflow, focused on Markdown.

- Render Markdown safely.
- Implement snapshot-based baselines without requiring Git.
- Add optional Git commit baselines.
- Implement structural Markdown diff with block-level and inline word-level changes.
- Provide rendered, changes-only, and side-by-side review modes.

Exit Criteria: users can review changes in a non-Git directory; diff output is correct for supported Markdown structures and safe to render.

M3 — Anchored Comments and Discussion

- Select text and create anchored comments.
- Support replies and discussion history.
- Store quote and surrounding context for anchors.
- Reconcile anchors after document edits.
- Represent unresolved and ambiguous anchors explicitly.

Exit Criteria: comments remain attached when matching is reliable and never silently jump to unrelated text.

M4 — Topic Review Board

- Deliver the core Topic Management capability by listing topics and their review state.
- Derive status from domain events and review baselines.
- Navigate from the board directly to pending changes.

Exit Criteria: users can identify what needs review and open the relevant document without manually searching folders.

M5 — CLI and External Handoff

- Implement comment listing and reply commands.
- Define explicit working-directory behavior and JSON output.
- Add copyable handoff context in the desktop UI.
- Reuse the same contracts, domain, and storage packages.

Exit Criteria: an external tool can read pending comments and add replies through the documented interface; inputs are validated and author metadata is treated as provenance, not authentication.

Future Capability — User-defined AI-driven Workflows (separate feature; sequencing TBD)

- Allow users to create and version reusable Workflow Definitions with their own ordered Steps, goals, and completion criteria; Mochi must not prescribe business workflows such as SDLC, Research, or Diagnosis.
- Associate a Topic with a Workflow Run pinned to a specific Definition version.
- Have AI evaluate the Topic's documents against the user-defined criteria, infer the current Step, and advance automatically when criteria are met.
- Preserve each evaluation, its rationale, and the document Snapshot evidence used. A later evaluation may revise earlier conclusions when documents change; evaluation history remains append-only.
- Keep the first Workflow capability linear and user-defined. Branches, loops, parallel Steps, and a general-purpose workflow engine are not implied.
- Treat the Workflow contracts introduced by PR #17 as data-contract groundwork only. They do not deliver AI invocation, evaluation orchestration, runtime state derivation, persistence/replay, or UI.
- Define the implementation sequence in separate feature specifications after the initial product roadmap is assessed; this capability does not replace or silently reorder M2–M5.

Later, Only When Justified

- Code-file diff.
- Git worktree integration.
- Temporary multi-pane comparison.
- MCP adapter or other external-tool integrations.

11. Delivery and Engineering Workflow

- Build in small increments that can be reviewed completely.
- Every feature has a separate specification with scope, behavior, edge cases, and acceptance criteria.
- Use tests to define expected behavior, including failure paths and security boundaries.
- Record significant architectural decisions in short ADRs.
- Prefer mature dependencies for commodity algorithms; keep custom code focused on Mochi's differentiating domain logic: Markdown structural diff, reliable comment anchoring, and event/snapshot review state.
- AI may implement changes, but each change must remain small enough for a human to inspect and verify.

12. First Usable Release

The initial release is focused on Topic-based review management and a working Markdown review workflow.

The first usable release is reached when a user can:

1. Open a local working directory in the desktop application.
2. See topics and their review status.
3. Open a Markdown document and understand changes against its previous review snapshot.
4. Switch between rendered, changes-only, and side-by-side views.
5. Add comments to selected text and discuss them through replies.
6. Revisit comments after document edits without incorrect automatic re-anchoring.
7. Mark a review complete and establish the next snapshot baseline.

The CLI and external handoff complete the initial integration milestone, but the core review workflow should be useful before that milestone.
