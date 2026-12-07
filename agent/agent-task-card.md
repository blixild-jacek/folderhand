# Task card for the agent

<!-- Copy this file next to the work (for example into its notes folder), fill it in, and run
       zsh start run --task CARD.md   (in the folder the agent sits in)
     The agent gets this card and an instruction to do this one task only: a new worktree for Branch from Base,
     only the files under Files, the Test run, one or more commits, then stop. Afterwards agent-task.py
     checks from outside what the branch really changed and prints PASS or FAIL per point.
     Lines in these comment marks are not part of the card. Files and Forbidden take paths relative to Repo,
     comma- or line-separated, * and ? allowed (src/*.py). -->

Task: one line: what to do
Repo: my-project
Base: main
Branch: task/short-name
Files: src/example.sh, tests/example-test.sh
Change: what to change, in a few sentences: the behaviour before and after.
Test: the command to run, and what it must print.
Forbidden: deploy.sh, secrets/*
Done when: the Test passes and the change is committed on Branch.
