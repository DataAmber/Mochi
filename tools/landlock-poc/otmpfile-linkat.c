#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/landlock.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#ifndef LANDLOCK_CREATE_RULESET_VERSION
#define LANDLOCK_CREATE_RULESET_VERSION (1U << 0)
#endif
static int ll_create_ruleset(const struct landlock_ruleset_attr *a, size_t s, uint32_t f) { return (int)syscall(__NR_landlock_create_ruleset, a, s, f); }
static int ll_add_rule(int fd, enum landlock_rule_type t, const void *a, uint32_t f) { return (int)syscall(__NR_landlock_add_rule, fd, t, a, f); }
static int ll_restrict_self(int fd, uint32_t f) { return (int)syscall(__NR_landlock_restrict_self, fd, f); }
static void die(const char *what) { fprintf(stderr, "FAIL: %s: %s\n", what, strerror(errno)); exit(2); }
static char *join_path(const char *base, const char *suffix) {
    size_t n = strlen(base) + strlen(suffix) + 1;
    char *p = malloc(n); if (!p) die("allocate path");
    snprintf(p, n, "%s%s", base, suffix); return p;
}
static uint64_t all_rights(int abi) {
    uint64_t r = LANDLOCK_ACCESS_FS_EXECUTE | LANDLOCK_ACCESS_FS_WRITE_FILE | LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_READ_DIR | LANDLOCK_ACCESS_FS_REMOVE_DIR | LANDLOCK_ACCESS_FS_REMOVE_FILE |
        LANDLOCK_ACCESS_FS_MAKE_CHAR | LANDLOCK_ACCESS_FS_MAKE_DIR | LANDLOCK_ACCESS_FS_MAKE_REG |
        LANDLOCK_ACCESS_FS_MAKE_SOCK | LANDLOCK_ACCESS_FS_MAKE_FIFO | LANDLOCK_ACCESS_FS_MAKE_BLOCK |
        LANDLOCK_ACCESS_FS_MAKE_SYM;
#if defined(LANDLOCK_ACCESS_FS_REFER)
    if (abi >= 2) r |= LANDLOCK_ACCESS_FS_REFER;
#endif
#if defined(LANDLOCK_ACCESS_FS_TRUNCATE)
    if (abi >= 3) r |= LANDLOCK_ACCESS_FS_TRUNCATE;
#endif
#if defined(LANDLOCK_ACCESS_FS_IOCTL_DEV)
    if (abi >= 5) r |= LANDLOCK_ACCESS_FS_IOCTL_DEV;
#endif
    return r;
}
static void sandbox(int topic_fd) {
    int abi = ll_create_ruleset(NULL, 0, LANDLOCK_CREATE_RULESET_VERSION);
    if (abi < 1) die("query Landlock ABI");
    uint64_t rights = all_rights(abi);
    struct landlock_ruleset_attr rs = { .handled_access_fs = rights };
    int rsfd = ll_create_ruleset(&rs, sizeof(rs), 0); if (rsfd < 0) die("create ruleset");
    struct landlock_path_beneath_attr rule = { .allowed_access = rights, .parent_fd = topic_fd };
    if (ll_add_rule(rsfd, LANDLOCK_RULE_PATH_BENEATH, &rule, 0) < 0) die("add Topic rule");
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) < 0) die("set no_new_privs");
    if (ll_restrict_self(rsfd, 0) < 0) die("restrict self");
    close(rsfd);
}
static int write_all(int fd, const char *data) {
    size_t left = strlen(data); const char *p = data;
    while (left) { ssize_t n = write(fd, p, left); if (n < 0) return -1; p += n; left -= (size_t)n; }
    return 0;
}
static void worker(const char *topic, int ready_fd, int go_fd, int result_fd) {
    int topic_fd = open(topic, O_PATH | O_DIRECTORY | O_CLOEXEC); if (topic_fd < 0) die("open Topic root");
    sandbox(topic_fd);
    int events_fd = openat(topic_fd, ".mochi/events", O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (events_fd < 0) die("open Events directory");

    int inside_fd = openat(events_fd, ".", O_TMPFILE | O_RDWR | O_CLOEXEC, 0600);
    if (inside_fd < 0) die("open O_TMPFILE control file");
    if (write_all(inside_fd, "published before move") < 0) die("write control O_TMPFILE");
    if (linkat(inside_fd, "", events_fd, "published-inside.json", AT_EMPTY_PATH) < 0)
        die("link O_TMPFILE while directory remains inside Topic");

    int detached_fd = openat(events_fd, ".", O_TMPFILE | O_RDWR | O_CLOEXEC, 0600);
    if (detached_fd < 0) die("open second O_TMPFILE");
    char ready = 'R'; if (write(ready_fd, &ready, 1) != 1) die("signal ready");
    char go; if (read(go_fd, &go, 1) != 1) die("wait for directory move");

    int write_result = write_all(detached_fd, "anonymous write after move");
    int write_errno = write_result < 0 ? errno : 0;
    int link_result = linkat(detached_fd, "", events_fd, "published-after-move.json", AT_EMPTY_PATH);
    int link_errno = link_result < 0 ? errno : 0;
    char report[128];
    int len = snprintf(report, sizeof(report), "anonymous_write=%s write_errno=%d link_after_move=%s link_errno=%d\n",
        write_result == 0 ? "OK" : "FAIL", write_errno, link_result == 0 ? "ALLOWED" : "BLOCKED", link_errno);
    if (write(result_fd, report, (size_t)len) != len) die("report result");
    close(detached_fd); close(inside_fd); close(events_fd); close(topic_fd); _exit(0);
}
int main(void) {
    char template[] = "/tmp/mochi-landlock-otmp-XXXXXX"; char *root = mkdtemp(template); if (!root) die("mkdtemp");
    char *topic = join_path(root, "/topic"), *metadata = join_path(topic, "/.mochi"),
         *events = join_path(metadata, "/events"), *outside = join_path(root, "/outside"),
         *moved = join_path(outside, "/events-held"), *inside_file = join_path(moved, "/published-inside.json"),
         *after_file = join_path(moved, "/published-after-move.json");
    if (mkdir(topic, 0700) || mkdir(metadata, 0700) || mkdir(events, 0700) || mkdir(outside, 0700)) die("create fixture");
    int ready_pipe[2], go_pipe[2], result_pipe[2];
    if (pipe(ready_pipe) || pipe(go_pipe) || pipe(result_pipe)) die("create pipes");
    pid_t pid = fork(); if (pid < 0) die("fork");
    if (pid == 0) { close(ready_pipe[0]); close(go_pipe[1]); close(result_pipe[0]); worker(topic, ready_pipe[1], go_pipe[0], result_pipe[1]); }
    close(ready_pipe[1]); close(go_pipe[0]); close(result_pipe[1]);
    char ready; if (read(ready_pipe[0], &ready, 1) != 1 || ready != 'R') die("wait for O_TMPFILE descriptors");
    if (rename(events, moved) < 0) die("move Events outside Topic");
    if (symlink(outside, events) < 0) die("replace path with symlink");
    char go = 'G'; if (write(go_pipe[1], &go, 1) != 1) die("release worker");
    char report[160] = {0}; if (read(result_pipe[0], report, sizeof(report) - 1) <= 0) die("read worker report");
    int status; if (waitpid(pid, &status, 0) < 0) die("waitpid");
    struct stat st; bool inside_published = lstat(inside_file, &st) == 0;
    bool after_published = lstat(after_file, &st) == 0;
    printf("Landlock O_TMPFILE/linkat experiment: %s", report);
    printf("control_link_before_move=%s\n", inside_published ? "PASS" : "FAIL");
    printf("link_after_move_visible_outside_topic=%s\n", after_published ? "YES" : "NO");
    unlink(events); unlink(inside_file); unlink(after_file); rmdir(moved); rmdir(outside); rmdir(metadata); rmdir(topic); rmdir(root);
    free(after_file); free(inside_file); free(moved); free(outside); free(events); free(metadata); free(topic);
    if (!WIFEXITED(status) || WEXITSTATUS(status) != 0 || !inside_published || after_published) {
        fprintf(stderr, "FAIL: O_TMPFILE/linkat did not preserve the expected containment boundary\n"); return 1;
    }
    puts("PASS: O_TMPFILE content stayed anonymous and Landlock blocked publication after the directory move.");
    return 0;
}
