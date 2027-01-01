# Landlock Topic-containment PoC

These are throwaway security experiments. They are not production Storage code and must not be used as a runtime helper.

## Experiment 1: detached directory FD and symlink path

The first experiment asks whether a Landlock-restricted worker can create files outside a Topic after an untrusted parent process moves an already-open Events directory outside the Topic and replaces its original path with a symlink.

1. The worker opens the Topic root and applies a Landlock filesystem ruleset scoped to that root.
2. The worker opens `.mochi/events` and creates a baseline file while it is still inside the Topic.
3. The unsandboxed parent moves the Events directory to a sibling `outside/events-held`, then replaces `.mochi/events` with a symlink to `outside`.
4. The worker attempts one create through its retained Events directory FD and another through the Topic-root FD plus the now-symlinked relative path.
5. The parent verifies that neither attempted file appeared outside the Topic, while the baseline write did succeed.

## Experiment 2: already-open regular-file write FD

The worker creates and opens a named temporary file while the Events directory is still inside the Topic. The parent then moves the directory outside the Topic. Only after the move does the worker write through the already-open regular-file FD.

This models the interval between a named temporary-file `open(O_CREAT)` and the subsequent write/fsync in an atomic publication sequence. If that write is permitted, a Landlock-only helper must not use a named temporary file with a write-after-open phase under this threat model.

## Experiment 3: anonymous O_TMPFILE and linkat

The worker creates two anonymous `O_TMPFILE` files in Events. It writes and publishes one with `linkat(AT_EMPTY_PATH)` before the move as a control. The second remains anonymous while the parent moves Events outside the Topic. After the move, the worker writes to the anonymous file and attempts to publish it through the retained directory FD.

The test distinguishes safe anonymous content writes from the security-sensitive publication step. It passes only if the in-Topic control publication succeeds, writing to the anonymous file remains possible, and Landlock blocks publication after the directory is detached.

## Experiment 4: already-open regular-file read FD

The worker opens an existing Event file for reading while it is inside the Topic. The parent moves the Events directory outside the Topic, modifies the same file through its new outside path, and then lets the worker read through the old file FD.

This tests whether Landlock revokes read access after the file's directory is detached, and whether a worker can observe content changed outside the Topic after its initial file validation/open.

## Run

On Linux with Landlock enabled:

```sh
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/landlock-poc tools/landlock-poc/landlock-poc.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/open-fd-bypass tools/landlock-poc/open-fd-bypass.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/otmpfile-linkat tools/landlock-poc/otmpfile-linkat.c
gcc -std=c11 -O2 -Wall -Wextra -Werror -o /tmp/open-fd-read tools/landlock-poc/open-fd-read.c
/tmp/landlock-poc
/tmp/open-fd-bypass
/tmp/otmpfile-linkat
/tmp/open-fd-read
```

All programs fail if Landlock is unavailable. Experiment 1 must block both post-move creates. Experiment 2 and Experiment 4 exit zero only when they reproduce the expected open-file-FD behavior; those are confirmed limitations, not security passes. Experiment 3 must prove the anonymous-file publication boundary.

## Interpretation

- Experiment 1 tests new child creation through detached directory FDs and symlink paths.
- Experiment 2 demonstrates that Landlock does not revoke write access already granted to an open regular-file FD. Named temporary files are therefore unsafe if an untrusted rename can occur between open and write.
- Experiment 3 tests whether anonymous `O_TMPFILE` content can be written without a pathname and whether `linkat` publication is denied after directory detachment.
- Experiment 4 tests whether read access and the bytes observed through an already-open file FD remain available after the file is moved outside the Topic and modified there.
- Even if Experiments 1 and 3 behave as expected, this is only evidence for these sequences. More tests are required for races around link publication, rename/reparent operations, reads through already-open file descriptors, and concurrent mutation.
- No production helper or Storage implementation is accepted or introduced here. PR #20 remains unchanged.


## Verified results

Ubuntu 24.04 GitHub Actions run: https://github.com/DataAmber/Mochi/actions/runs/53202835620

- Kernel Landlock ABI: 8.
- Experiment 1: baseline in-Topic write succeeded; both post-move new-file creates were denied with `EACCES` (through the retained directory FD and through the symlink path).
- Experiment 2: write through a named temporary file FD opened before the move succeeded after the directory was moved; the file was visible outside the Topic.
- Experiment 3: `O_TMPFILE` publication inside the Topic succeeded as a control; anonymous writes after the move succeeded, but `linkat(AT_EMPTY_PATH)` publication through the detached directory FD was denied with `EACCES`; no outside file appeared.
- Experiment 4: read through a regular-file FD opened before the move succeeded after the move. The parent modified the moved file outside the Topic first, and the worker read the modified bytes.

All four programs compiled with GCC 13.3.0 using `-Wall -Wextra -Werror`; all four experiment steps completed successfully in the dedicated workflow.

## Conclusion

**Landlock alone is not sufficient to guarantee that every Storage read and write remains inside the Topic under an untrusted concurrent rename/reparent threat model.**

It blocks new path-based operations after detachment and the tested `O_TMPFILE + linkat` publication after detachment. However, it does not revoke access rights already granted to regular-file descriptors: both writes and reads through pre-opened file FDs remain possible after the containing directory is moved outside the Topic.

Therefore, do not integrate a Landlock-only helper into PR #20 as a complete containment fix. The `O_TMPFILE` result is useful for a future write-path design, but it does not solve the read-FD boundary. A production design would need a stronger isolation/ownership boundary or an explicitly narrower threat model, followed by a separately approved design. No production code has been changed.
