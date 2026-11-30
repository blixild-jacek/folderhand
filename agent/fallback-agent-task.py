#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""One-task cards for the fallback agent, checked from outside. The lesson behind it: a weaker model told in words to do one task and stop did several, so whether it kept to
the card is checked here, after the run, outside the agent. The card's form is fallback-agent-task-card.md.

    fallback-agent-task.py prompt CARD              what fallback-agent.sh run --task CARD tells the model
    fallback-agent-task.py check CARD [--root DIR]  after the run: PASS or FAIL per point, exit 1 on any FAIL:
        the card's branch exists and has commits since its base; every file they change (and any change left
        uncommitted in the branch's worktree) is under the card's Files; none is under its Forbidden
Repo is a folder relative to DIR (default: two folders above this file). Standard library only.
"""

import fnmatch
import os
import re
import subprocess
import sys

FIELDS = ("Task", "Repo", "Base", "Branch", "Files", "Change", "Test", "Forbidden", "Done when")
FIELD_RE = re.compile(r"^(?:#+\s*)?(" + "|".join(FIELDS) + r")\s*:\s*(.*)$", re.I)


def read_card(path):
    card, field = {}, None
    with open(path, encoding="utf-8") as f:
        for line in f:
            m = FIELD_RE.match(line.strip())
            if m:
                field = next(k for k in FIELDS if k.lower() == m.group(1).lower())
                card[field] = m.group(2).strip()
            elif field and line.strip() and not line.lstrip().startswith("<!--"):
                card[field] = (card[field] + "\n" + line.rstrip()).strip()
    missing = [k for k in ("Repo", "Branch", "Files", "Change", "Done when") if not card.get(k)]
    if missing:
        sys.exit(f"{path}: the card has no {', '.join(missing)}")
    card.setdefault("Base", "main")
    return card


def patterns(text):
    """A list field's entries: split on commas and lines, bullets and backticks taken off; 'none' is empty."""
    items = [re.sub(r"^[-*]\s*", "", p.strip()).strip("`").strip() for p in re.split(r"[,\n]", text or "")]
    return [p for p in items if p and p.lower() not in ("none", "-", "nothing")]


def prompt(card_path):
    card = read_card(card_path)
    with open(card_path, encoding="utf-8") as f:
        text = f.read()
    print(f"""Do exactly the one task on the card below, and nothing else.
1. In {card['Repo']}, make a new git worktree for the branch {card['Branch']} from {card['Base']}, next to the
   repository's other worktrees (git worktree add ... -b {card['Branch']} {card['Base']}), and work only there.
2. Change only the files under Files; never touch anything under Forbidden. If the task needs any other file, stop
   and say which and why, without changing it.
3. Run the card's Test and keep its real output.
4. Commit on {card['Branch']}, then stop: don't merge, push or start anything else.
5. Report: what changed, the Test's command and its real output, and anything left undone.

The card:
{text}""")


def git(repo, *args):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def check(card_path, root):
    card = read_card(card_path)
    repo = os.path.join(root, card["Repo"])
    allowed, forbidden = patterns(card["Files"]), patterns(card.get("Forbidden"))
    results = []

    def point(ok, text):
        results.append(ok)
        print(("PASS  " if ok else "FAIL  ") + text)

    branch, base = card["Branch"], card["Base"]
    if git(repo, "rev-parse", "--verify", "-q", f"refs/heads/{branch}") is None:
        point(False, f"branch {branch} doesn't exist in {card['Repo']}")
        return 1
    commits = (git(repo, "rev-list", "--count", f"{base}..{branch}") or "0").strip()
    point(commits != "0", f"{commits} commit(s) on {branch} since {base}")
    changed = set((git(repo, "diff", "--name-only", f"{base}...{branch}") or "").split())
    worktree = None
    for block in (git(repo, "worktree", "list", "--porcelain") or "").split("\n\n"):
        if f"branch refs/heads/{branch}" in block:
            worktree = block.split("\n")[0].removeprefix("worktree ")
    left = set()
    if worktree:
        for line in (git(worktree, "status", "--porcelain", "--untracked-files=all") or "").splitlines():
            left.add(line[3:].split(" -> ")[-1])
    point(not left, "nothing left uncommitted in the worktree" if not left
          else f"left uncommitted in {worktree}: {', '.join(sorted(left))}")
    touched = changed | left
    outside = sorted(p for p in touched if not any(fnmatch.fnmatch(p, a) for a in allowed))
    point(not outside, f"every changed file is under Files ({', '.join(sorted(touched)) or 'none'})" if not outside
          else f"changed outside Files: {', '.join(outside)}")
    hit = sorted(p for p in touched if any(fnmatch.fnmatch(p, f) for f in forbidden))
    point(not hit, "nothing under Forbidden touched" if not hit else f"touched under Forbidden: {', '.join(hit)}")
    return 0 if all(results) else 1


if __name__ == "__main__":
    args = sys.argv[1:]
    here = os.path.dirname(os.path.realpath(__file__))
    root = os.path.realpath(os.path.join(here, "..", ".."))
    if "--root" in args:
        i = args.index("--root")
        root = os.path.realpath(args[i + 1])
        del args[i:i + 2]
    if len(args) == 2 and args[0] == "prompt":
        prompt(args[1])
    elif len(args) == 2 and args[0] == "check":
        sys.exit(check(args[1], root))
    else:
        sys.exit(__doc__)
