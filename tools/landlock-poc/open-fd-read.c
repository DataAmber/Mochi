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
    size_t n = strlen(base) + strlen(suffix) + 1; char *p = malloc(n);
    if (!p) die("allocate path");
    snprintf(p, n, "%s%s", base, suffix);
    return p;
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
    int rsfd = ll_create_ruleset(&rs, sizeof(rs), 0);
    if (rsfd < 0) die("create ruleset");
    struct landlock_path_beneath_attr rule = { .allowed_access = rights, .parent_fd = topic_fd };
    if (ll_add_rule(rsfd, LANDLOCK_RULE_PATH_BENEATH, &rule, 0) < 0) die("add Topic rule");
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) < 0) die("set no_new_privs");
    if (ll_restrict_self(rsfd, 0) < 0) die("restrict self");
    close(rsfd);
}
static void worker(const char *topic, int ready_fd, int go_fd, int result_fd) {
    int topic_fd = open(topic, O_PATH | O_DIRECTORY | O_CLOEXEC);
    if (topic_fd < 0) die("open Topic root");
    sandbox(topic_fd);
    int events_fd = openat(topic_fd, ".mochi/events", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    if (events_fd < 0) die("open Events directory");
    int file_fd = openat(events_fd, "record.json", O_RDONLY | O_CLOEXEC);
    if (file_fd < 0) die("open Event file before move");
    char ready = 'R';
    if (write(ready_fd, &ready, 1) != 1) die("signal ready");
    char go;
    if (read(go_fd, &go, 1) != 1) die("wait for directory move");
    char content[128] = {0};
    ssize_t n = read(file_fd, content, sizeof(content) - 1);
    int read_errno = n < 0 ? errno : 0;
    char report[192];
    int len = snprintf(report, sizeof(report), "read_after_move=%s errno=%d bytes=%zd content=%s\n",
        n >= 0 ? "ALLOWED" : "BLOCKED", read_errno, n, content);
    if (write(result_fd, report, (size_t)len) != len) die("report read result");
    close(file_fd); close(events_fd); close(topic_fd); _exit(0);
}
int main(void) {
    char template[] = "/tmp/mochi-landlock-read-XXXXXX";
    char *root = mkdtemp(template);
    if (!root) die("mkdtemp");
    char *topic = join_path(root, "/topic"), *metadata = join_path(topic, "/.mochi"),
         *events = join_path(metadata, "/events"), *outside = join_path(root, "/outside"),
         *moved = join_path(outside, "/events-held"), *file = join_path(events, "/record.json"),
         *moved_file = join_path(moved, "/record.json");
    if (mkdir(topic, 0700) || mkdir(metadata, 0700) || mkdir(events, 0700) || mkdir(outside, 0700))
        die("create fixture");
    int initial = open(file, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    if (initial < 0) die("create fixture file");
    if (write(initial, "original-topic-data", 19) != 19 || close(initial) < 0) die("write fixture file");
    int ready_pipe[2], go_pipe[2], result_pipe[2];
    if (pipe(ready_pipe) || pipe(go_pipe) || pipe(result_pipe)) die("create pipes");
    pid_t pid = fork();
    if (pid < 0) die("fork");
    if (pid == 0) {
        close(ready_pipe[0]); close(go_pipe[1]); close(result_pipe[0]);
        worker(topic, ready_pipe[1], go_pipe[0], result_pipe[1]);
    }
    close(ready_pipe[1]); close(go_pipe[0]); close(result_pipe[1]);
    char ready;
    if (read(ready_pipe[0], &ready, 1) != 1 || ready != 'R') die("wait for open read FD");
    if (rename(events, moved) < 0) die("move Events outside Topic");
    if (symlink(outside, events) < 0) die("replace path with symlink");
    int replacement = open(moved_file, O_WRONLY | O_TRUNC | O_CLOEXEC);
    if (replacement < 0) die("modify moved file from outside sandbox");
    if (write(replacement, "outside-modified-data", 21) != 21 || close(replacement) < 0)
        die("modify moved file contents");
    char go = 'G';
    if (write(go_pipe[1], &go, 1) != 1) die("release worker");
    char report[256] = {0};
    if (read(result_pipe[0], report, sizeof(report) - 1) <= 0) die("read worker report");
    int status;
    if (waitpid(pid, &status, 0) < 0) die("waitpid");
    printf("Landlock open-read-FD experiment: %s", report);
    bool observed = strstr(report, "read_after_move=ALLOWED") != NULL &&
        strstr(report, "outside-modified-data") != NULL;
    unlink(events); unlink(moved_file); rmdir(moved); rmdir(outside); rmdir(metadata); rmdir(topic); rmdir(root);
    free(moved_file); free(file); free(moved); free(outside); free(events); free(metadata); free(topic);
    if (!WIFEXITED(status) || WEXITSTATUS(status) != 0 || !observed) {
        fprintf(stderr, "FAIL: expected to reproduce read access through an open FD after move\n");
        return 1;
    }
    puts("CONFIRMED: Landlock does not revoke read access through an already-open file FD after an external rename.");
    return 0;
}
