# Landlock Topic-containment PoC

These are throwaway security experiments. They are not production Storage code and must not be used as a runtime helper.

## Experiment 1: detached directory FD and symlink path

The first experiment asks whether a Landlock-restricted worker can create files outside a Topic after an untrusted parent process moves an already-open Events directory outside the Topic and replaces its original path with a symlink.

1. The worker opens the Topic root and applies a Landlock filesystem ruleset scoped to that root.
2. The worker opens `.mochi/events` and creates a baseline file while it is still inside the Topic.
3. The unsandboxed parent moves the Events directory to a sibling `outside/events-held`, then replaces `.mochi/events` with a symlink to `outside`.
4. The worker attempts one create through its retained Events directory FD and another through the Topic-root FD plus the now-symlinked relative path.
5. The parent verifies that neither attempted file appeared outside the Topic, while the baseline write did succeed.

## Experiment 2: already-open regular-file FD

The worker creates and opens a named temporary file while the Events directory is still inside the Topic. The parent then moves the directory outside the Topic. Only after the move does the worker write through the already-open regular-file FD.

This models the interval between a named temporary-file `open(O_CREAT)` and the subsequent write/fsync in an atomic publication sequence. If that write is permitted, a Landlock-only helper must not use a named temporary file with a write-after-open phase under this threat model.

## Experiment 3: anonymous O_TMPFILE and linkat

The worker creates two anonymous `O_TMPFILE` files in Events. It writes and publishes one with `linkat(AT_EMPTY_PATH)` before the move as a control. The second remains anonymous while the parent moves Events outside the Topic. After the move, the worker writes to the anonymous file and attempts to publish it through the retained directory FD.

The test distinguishes safe anonymous content writes from the security-sensitive publication step. It passes only if the in-Topic control publication succeeds, writing to the anonymous file remains possible, and Landlock blocks publication after the directory is detached.

## Run

On Linux with Landlock enabled:

```sh
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/landlock-poc tools/landlock-poc/landlock-poc.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/open-fd-bypass tools/landlock-poc/open-fd-bypass.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/otmpfile-linkat tools/landlock-poc/otmpfile-linkat.c
/tmp/landlock-poc
/tmp/open-fd-bypass
/tmp/otmpfile-linkat
```

All programs fail if Landlock is unavailable. Experiment 1 must block both post-move creates. Experiment 2 exits zero only when it reproduces the already-open file-FD behavior and confirms the file is visible outside the Topic; that is a confirmed limitation, not a security pass. Experiment 3 must prove the anonymous-file publication boundary.

## Interpretation

- Experiment 1 tests new child creation through detached directory FDs and symlink paths.
- Experiment 2 demonstrates that Landlock does not revoke write access already granted to an open regular-file FD. Named temporary files are therefore unsafe if an untrusted rename can occur between open and write.
- Experiment 3 tests whether anonymous `O_TMPFILE` content can be written without a pathname and whether `linkat` publication is denied after directory detachment.
- Even if all three experiments behave as expected, this is only evidence for these sequences. More tests are required for races around link publication, rename/reparent operations, reads through already-open file descriptors, and concurrent mutation.
- No production helper or Storage implementation is accepted or introduced here. PR #20 remains unchanged.
