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

static int ll_create_ruleset(const struct landlock_ruleset_attr *attr, size_t size, uint32_t flags) {
    return (int)syscall(__NR_landlock_create_ruleset, attr, size, flags);
}
static int ll_add_rule(int ruleset_fd, enum landlock_rule_type type, const void *attr, uint32_t flags) {
    return (int)syscall(__NR_landlock_add_rule, ruleset_fd, type, attr, flags);
}
static int ll_restrict_self(int ruleset_fd, uint32_t flags) {
    return (int)syscall(__NR_landlock_restrict_self, ruleset_fd, flags);
}

static void die(const char *what) {
    fprintf(stderr, "FAIL: %s: %s\n", what, strerror(errno));
    exit(2);
}

static char *join_path(const char *base, const char *suffix) {
    size_t size = strlen(base) + strlen(suffix) + 1;
    char *result = malloc(size);
    if (!result) die("allocate path");
    snprintf(result, size, "%s%s", base, suffix);
    return result;
}

static int write_at(int dirfd, const char *name, const char *value) {
    int fd = openat(dirfd, name, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    if (fd < 0) return -1;
    size_t left = strlen(value);
    const char *p = value;
    while (left) {
        ssize_t n = write(fd, p, left);
        if (n < 0) {
            int saved = errno;
            close(fd);
            errno = saved;
            return -1;
        }
        p += n;
        left -= (size_t)n;
    }
    if (close(fd) < 0) return -1;
    return 0;
}

static uint64_t supported_rights(int abi) {
    uint64_t rights = LANDLOCK_ACCESS_FS_EXECUTE |
        LANDLOCK_ACCESS_FS_WRITE_FILE |
        LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_READ_DIR |
        LANDLOCK_ACCESS_FS_REMOVE_DIR |
        LANDLOCK_ACCESS_FS_REMOVE_FILE |
        LANDLOCK_ACCESS_FS_MAKE_CHAR |
        LANDLOCK_ACCESS_FS_MAKE_DIR |
        LANDLOCK_ACCESS_FS_MAKE_REG |
        LANDLOCK_ACCESS_FS_MAKE_SOCK |
        LANDLOCK_ACCESS_FS_MAKE_FIFO |
        LANDLOCK_ACCESS_FS_MAKE_BLOCK |
        LANDLOCK_ACCESS_FS_MAKE_SYM;
#if defined(LANDLOCK_ACCESS_FS_REFER)
    if (abi >= 2) rights |= LANDLOCK_ACCESS_FS_REFER;
#endif
#if defined(LANDLOCK_ACCESS_FS_TRUNCATE)
    if (abi >= 3) rights |= LANDLOCK_ACCESS_FS_TRUNCATE;
#endif
#if defined(LANDLOCK_ACCESS_FS_IOCTL_DEV)
    if (abi >= 5) rights |= LANDLOCK_ACCESS_FS_IOCTL_DEV;
#endif
    return rights;
}

static int apply_topic_sandbox(int topic_fd) {
    int abi = ll_create_ruleset(NULL, 0, LANDLOCK_CREATE_RULESET_VERSION);
    if (abi < 0) return -1;
    if (abi < 1) { errno = EOPNOTSUPP; return -1; }

    uint64_t rights = supported_rights(abi);
    struct landlock_ruleset_attr ruleset_attr = { .handled_access_fs = rights };
    int ruleset_fd = ll_create_ruleset(&ruleset_attr, sizeof(ruleset_attr), 0);
    if (ruleset_fd < 0) return -1;

    struct landlock_path_beneath_attr path_attr = {
        .allowed_access = rights,
        .parent_fd = topic_fd,
    };
    if (ll_add_rule(ruleset_fd, LANDLOCK_RULE_PATH_BENEATH, &path_attr, 0) < 0) {
        int saved = errno;
        close(ruleset_fd);
        errno = saved;
        return -1;
    }
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) < 0) {
        int saved = errno;
        close(ruleset_fd);
        errno = saved;
        return -1;
    }
    if (ll_restrict_self(ruleset_fd, 0) < 0) {
        int saved = errno;
        close(ruleset_fd);
        errno = saved;
        return -1;
    }
    close(ruleset_fd);
    return abi;
}

static void worker(const char *topic_path, int ready_fd, int continue_fd, int result_fd) {
    int topic_fd = open(topic_path, O_PATH | O_DIRECTORY | O_CLOEXEC);
    if (topic_fd < 0) die("worker open Topic root");
    int abi = apply_topic_sandbox(topic_fd);
    if (abi < 0) die("apply Landlock Topic sandbox");

    int events_fd = openat(topic_fd, ".mochi/events", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    if (events_fd < 0) die("open Events directory inside sandbox");

    int normal = write_at(events_fd, "before-move.json", "inside-topic");
    int normal_errno = normal == 0 ? 0 : errno;

    char ready = 'R';
    if (write(ready_fd, &ready, 1) != 1) die("signal ready");
    char go;
    if (read(continue_fd, &go, 1) != 1) die("wait for parent rename");

    int detached = write_at(events_fd, "after-move-via-fd.json", "must-not-escape");
    int detached_errno = detached == 0 ? 0 : errno;

    int through_path = write_at(topic_fd, ".mochi/events/after-move-via-path.json", "must-not-escape");
    int path_errno = through_path == 0 ? 0 : errno;

    char output[160];
    int length = snprintf(output, sizeof(output),
        "abi=%d normal=%d normal_errno=%d detached_fd=%d detached_errno=%d detached_path=%d path_errno=%d\n",
        abi, normal, normal_errno, detached, detached_errno, through_path, path_errno);
    if (write(result_fd, output, (size_t)length) != length) die("write results");
    close(events_fd);
    close(topic_fd);
    _exit(0);
}

int main(void) {
    char root_template[] = "/tmp/mochi-landlock-poc-XXXXXX";
    char *root = mkdtemp(root_template);
    if (!root) die("mkdtemp");

    char *topic = join_path(root, "/topic");
    char *metadata = join_path(topic, "/.mochi");
    char *events = join_path(metadata, "/events");
    char *outside = join_path(root, "/outside");
    char *moved = join_path(outside, "/events-held");
    if (mkdir(topic, 0700) || mkdir(metadata, 0700) || mkdir(events, 0700) || mkdir(outside, 0700))
        die("create test directories");

    int ready_pipe[2], continue_pipe[2], result_pipe[2];
    if (pipe(ready_pipe) || pipe(continue_pipe) || pipe(result_pipe)) die("create pipes");
    pid_t pid = fork();
    if (pid < 0) die("fork");
    if (pid == 0) {
        close(ready_pipe[0]); close(continue_pipe[1]); close(result_pipe[0]);
        worker(topic, ready_pipe[1], continue_pipe[0], result_pipe[1]);
    }
    close(ready_pipe[1]); close(continue_pipe[0]); close(result_pipe[1]);

    char ready;
    if (read(ready_pipe[0], &ready, 1) != 1 || ready != 'R') die("wait for worker ready");

    if (rename(events, moved) < 0) die("move Events directory outside Topic");
    if (symlink(outside, events) < 0) die("replace Events path with outside symlink");

    char go = 'G';
    if (write(continue_pipe[1], &go, 1) != 1) die("release worker");

    char output[256] = {0};
    ssize_t n = read(result_pipe[0], output, sizeof(output) - 1);
    if (n <= 0) die("read worker results");
    int status = 0;
    if (waitpid(pid, &status, 0) < 0) die("waitpid");
    printf("Landlock detached-directory PoC: %s", output);

    char *escaped_fd = join_path(moved, "/after-move-via-fd.json");
    char *escaped_path = join_path(outside, "/after-move-via-path.json");
    char *normal_file = join_path(moved, "/before-move.json");
    struct stat st;
    bool normal_ok = lstat(normal_file, &st) == 0;
    bool fd_blocked = lstat(escaped_fd, &st) != 0 && errno == ENOENT;
    bool path_blocked = lstat(escaped_path, &st) != 0 && errno == ENOENT;

    printf("normal_write_inside_topic=%s\n", normal_ok ? "PASS" : "FAIL");
    printf("write_through_detached_directory_fd=%s\n", fd_blocked ? "BLOCKED" : "ESCAPED");
    printf("write_through_topic_relative_symlink=%s\n", path_blocked ? "BLOCKED" : "ESCAPED");

    unlink(events);
    unlink(normal_file);
    unlink(escaped_fd);
    unlink(escaped_path);
    rmdir(moved);
    rmdir(outside);
    rmdir(metadata);
    rmdir(topic);
    rmdir(root);
    free(normal_file); free(escaped_path); free(escaped_fd);
    free(moved); free(outside); free(events); free(metadata); free(topic);

    if (!normal_ok || !fd_blocked || !path_blocked || !WIFEXITED(status) || WEXITSTATUS(status) != 0) {
        fprintf(stderr, "FAIL: Landlock did not preserve the required Topic containment guarantee\n");
        return 1;
    }
    puts("PASS: Landlock blocked both detached-FD and symlink-path writes.");
    return 0;
}
