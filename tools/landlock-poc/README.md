# Landlock Topic-containment PoC

These are throwaway security experiments. They are not production Storage code and must not be used as a runtime helper.

## Experiment 1: detached directory FD and symlink path

The first experiment asks whether a Landlock-restricted worker can create files outside a Topic after an untrusted parent process moves an already-open Events directory outside the Topic and replaces its original path with a symlink.

1. The worker opens the Topic root and applies a Landlock filesystem ruleset scoped to that root.
2. The worker opens `.mochi/events` and creates a baseline file while it is still inside the Topic.
3. The unsandboxed parent moves the Events directory to a sibling `outside/events-held`, then replaces `.mochi/events` with a symlink to `outside`.
4. The worker attempts one create through its retained Events directory FD and another through the Topic-root FD plus the now-symlinked relative path.
5. The parent verifies that neither attempted file appeared outside the Topic, while the baseline write did succeed.

The retained-directory-FD case determines whether Landlock checks the directory's current hierarchy when resolving a new child relative to an FD acquired before the move.

## Experiment 2: already-open regular-file FD

The second experiment tests a different boundary. The worker creates and opens a named temporary file while the Events directory is still inside the Topic. The unsandboxed parent then moves the directory outside the Topic. Only after the move does the worker write through the already-open regular-file FD.

This models the interval between a named temporary-file `open(O_CREAT)` and the subsequent `writeFile()/write()/fsync()` in an atomic publication sequence. If that write is permitted, a Landlock-only helper must not use a named temporary file with a write-after-open phase under this threat model.

## Run

On Linux with Landlock enabled:

```sh
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/landlock-poc tools/landlock-poc/landlock-poc.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/open-fd-bypass tools/landlock-poc/open-fd-bypass.c
/tmp/landlock-poc
/tmp/open-fd-bypass
```

Both programs fail if Landlock is unavailable. Experiment 1 exits non-zero if either post-move create escapes. Experiment 2 exits zero only when it reproduces the expected open-file-FD behavior and confirms the file is visible outside the Topic. Its success is a confirmed limitation, not a security pass.

## Interpretation

- If Experiment 1 blocks both writes, Landlock prevents new path-based creation through the detached directory FD and the symlink path in this tested sequence.
- If Experiment 2 allows the write through the pre-opened file FD, Landlock does not revoke access rights already granted to that file descriptor. A helper using named temporary files therefore remains vulnerable to a move between file open and file write.
- A production design would need a different publication primitive (for example, investigate anonymous `O_TMPFILE` creation and safe linking) and further tests for link/rename operations, read descriptors, and races. No such design is accepted or implemented here.
- This PoC does not change PR #20 or its implementation.
