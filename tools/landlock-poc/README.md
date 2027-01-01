# Landlock Topic-containment PoC

This is a throwaway security experiment. It is not production Storage code and must not be used as a runtime helper.

## Hypothesis

A helper process restricted by a Landlock ruleset granting filesystem access only beneath an opened Topic root may be unable to write outside that Topic, even when another process moves an already-open Events directory outside the Topic and replaces its original pathname with a symlink.

## Adversarial sequence

1. The worker opens the Topic root and applies a Landlock filesystem ruleset scoped to that root.
2. The worker opens `.mochi/events` and creates a baseline file while it is still inside the Topic.
3. The parent process (not restricted by the worker's Landlock domain) moves the Events directory to a sibling `outside/events-held`, then replaces `.mochi/events` with a symlink to `outside`.
4. The worker attempts one create through its retained Events directory FD and another through the Topic-root FD plus the now-symlinked relative path.
5. The parent verifies that neither attempted file appeared outside the Topic, while the baseline write did succeed.

The retained-directory-FD case is the key test: it determines whether Landlock actually prevents a process from using a directory FD acquired while the directory was beneath the allowed root after an untrusted process detaches that directory.

## Run

On Linux with Landlock enabled:

```sh
gcc -std=c11 -O2 -Wall -Wextra -Werror \
  -o /tmp/landlock-poc tools/landlock-poc/landlock-poc.c
/tmp/landlock-poc
```

The program exits non-zero if Landlock is unavailable, the in-Topic baseline write fails, or either post-move write escapes the Topic. A successful result is necessary evidence for this specific scenario, not proof of the complete Storage threat model.

## Decision rule

- If the detached-FD write succeeds, Landlock alone does not close the reviewer-reported containment gap under this threat model; do not build the helper architecture on this assumption.
- If the detached-FD write is blocked and the symlink-path write is blocked, continue with further adversarial tests (rename/reparent races, publication/link operations, reads, and already-open file descriptors) before considering production integration.
- This PoC does not change PR #20 or its implementation.
