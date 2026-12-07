#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""Restore points for the agent.

The sandbox stops deletes but not a file overwritten with something else. So before each start, agent.sh
runs `snapshot`: for every git repository in the work folder (and its worktrees) with uncommitted work, a commit of the
work as it stands, tracked changes and untracked files alike (not ignored ones; untracked files over 5 MB are left
out and named), made through a separate index, so the repository's own index, files, branches and refs are
untouched. It is listed only in the log (outside the sandbox, so the agent can't change the list; it can't delete
git's stored commits either); like `git stash create`, no ref names it, so `git log --all` doesn't show it, and git
keeps it at least two weeks (gc prunes unreferenced commits older than gc.pruneExpire, 2 weeks by default). A
repository whose work hasn't changed since its last restore point gets no new one; one without uncommitted work
needs none: its last commit is the restore point.

    python3 -I agent-restore.py snapshot ROOT LOG [NAME]   (agent.sh, before each start; NAME,
                                                                     the agent's, starts its one line of output)
    python3 -I agent-restore.py list LOG [N]           the last N restore points (default 10)

Back from one, outside the agent: `git -C REPO diff --stat HEAD SHA` to see it, `git -C REPO checkout SHA -- PATH`
to take a file back. Standard library only.
"""

import os
import re
import subprocess
import sys
import tempfile
import time

SKIP_DIRS = {"node_modules", "__pycache__", ".venv", "venv", "vendor", ".pytest_cache", ".DS_Store"}
MAX_UNTRACKED = 5 * 1024 * 1024
DEPTH = 3
def who(name):
    """A restore point's author and committer: the agent, by the name agent.sh passes (AGENT_NAME)."""
    return {"GIT_AUTHOR_NAME": f"{name} restore point", "GIT_AUTHOR_EMAIL": f"{name}@localhost",
            "GIT_COMMITTER_NAME": f"{name} restore point", "GIT_COMMITTER_EMAIL": f"{name}@localhost"}


WHO = who("agent")


def repositories(root):
    """Every folder with a .git (a repository, or a worktree's .git file) down to DEPTH levels below root."""
    found, todo = [], [(root, 0)]
    while todo:
        folder, depth = todo.pop()
        try:
            entries = list(os.scandir(folder))
        except OSError:
            continue
        if any(e.name == ".git" for e in entries):
            found.append(folder)
        if depth < DEPTH:
            todo += [(e.path, depth + 1) for e in entries
                     if e.is_dir(follow_symlinks=False) and e.name not in SKIP_DIRS and not e.name.startswith(".")]
    return sorted(found)


def git(repo, *args, env=None, data=None):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, input=data,
                          env={**os.environ, **WHO, **(env or {})}, check=False)


def last_points(log):
    """The newest restore point logged for each repository."""
    last = {}
    try:
        with open(log) as f:
            for line in f:
                parts = line.rstrip("\n").split("  ")
                if len(parts) >= 3 and re.fullmatch(r"[0-9a-f]{40}", parts[2]):
                    last[parts[1]] = parts[2]
    except FileNotFoundError:
        pass
    return last


def snapshot_one(repo, stamp, previous=None):
    """(sha, n files, left out) for a repository with uncommitted work; None when there is none, it hasn't changed
    since `previous`, or the repository has no commit yet."""
    status = git(repo, "status", "--porcelain=v1", "-z", "--untracked-files=all")
    if status.returncode or not status.stdout:
        return None
    head = git(repo, "rev-parse", "--verify", "-q", "HEAD")
    if head.returncode:
        return None
    paths, left_out, fields, i = [], [], status.stdout.split(b"\0"), 0
    while i < len(fields):
        entry = fields[i]
        i += 1
        if len(entry) < 4:
            continue
        code, path = entry[:2], entry[3:]
        if b"R" in code or b"C" in code:
            paths.append(fields[i])            # a rename's or copy's other path
            i += 1
        if code == b"??":
            full = os.path.join(repo, os.fsdecode(path))
            if os.path.isfile(full) and os.path.getsize(full) > MAX_UNTRACKED:
                left_out.append(f"{os.fsdecode(path)} ({os.path.getsize(full) // 1048576} MB)")
                continue
        paths.append(path)
    if not paths:
        return None                            # everything uncommitted was left out
    with tempfile.TemporaryDirectory() as tmp:
        index = {"GIT_INDEX_FILE": os.path.join(tmp, "index"), "GIT_LITERAL_PATHSPECS": "1"}
        steps = [git(repo, "read-tree", "HEAD", env=index),
                 git(repo, "add", "-A", "--pathspec-from-file=-", "--pathspec-file-nul", env=index,
                     data=b"\0".join(paths) + b"\0")]
        tree = git(repo, "write-tree", env=index)
        if any(s.returncode for s in steps) or tree.returncode:
            err = next(s for s in [*steps, tree] if s.returncode).stderr.decode(errors="replace").strip()
            raise RuntimeError(err.splitlines()[-1] if err else "git failed")
    tree_id = tree.stdout.decode().strip()
    if tree_id == git(repo, "rev-parse", "HEAD^{tree}").stdout.decode().strip():
        return None                            # only left-out files differ
    if previous and tree_id == git(repo, "rev-parse", "-q", "--verify", f"{previous}^{{tree}}").stdout.decode().strip():
        return None                            # the same work as at the last restore point
    sha = git(repo, "commit-tree", tree_id, "-p", "HEAD",
              "-m", f"{WHO['GIT_AUTHOR_NAME']} {stamp}").stdout.decode().strip()
    return sha, len(paths), left_out


def snapshot(root, log, name="agent"):
    global WHO
    WHO = who(name)
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    lines, previous = [], last_points(log)
    for repo in repositories(root):
        try:
            made = snapshot_one(repo, stamp, previous.get(repo))
        except (RuntimeError, OSError) as e:
            lines.append(f"{stamp}  {repo}  FAILED: {e}")
            continue
        if made:
            sha, n, left_out = made
            lines.append(f"{stamp}  {repo}  {sha}  {n} paths" + (f"; left out: {', '.join(left_out)}" if left_out else ""))
    os.makedirs(os.path.dirname(log), exist_ok=True)
    with open(log, "a") as f:
        f.writelines(line + "\n" for line in lines)
    made = [line for line in lines if "FAILED" not in line]
    print(f"{name}: {len(made)} restore point(s) for uncommitted work"
          + (f", {len(lines) - len(made)} failed (see {log})" if len(lines) > len(made) else ""), file=sys.stderr)


def show(log, n):
    try:
        with open(log) as f:
            print("".join(f.readlines()[-n:]), end="")
    except FileNotFoundError:
        print("no restore points yet")


if __name__ == "__main__":
    if len(sys.argv) in (4, 5) and sys.argv[1] == "snapshot":
        snapshot(os.path.realpath(sys.argv[2]), sys.argv[3], *sys.argv[4:])
    elif len(sys.argv) in (3, 4) and sys.argv[1] == "list":
        show(sys.argv[2], int(sys.argv[3]) if len(sys.argv) == 4 else 10)
    else:
        sys.exit(__doc__)
