---
name: b-commit
description: Create a Conventional Commit after Buck Workflow has saved durable session context. Use when the user asks to checkpoint completed, staged workflow work in git.
---

# B-Commit

Load the installed `git-commit` skill and follow it with the original arguments. In the Codex plugin it is at `../git-commit/SKILL.md` relative to this wrapper. For Antigravity, resolve the separately installed `git-commit` skill from the skills catalog. Before committing, confirm durable context has been recorded with `b-save` when that workflow applies.

Honor `force` only as the sole positional argument or `--force` as an explicit flag. Prose or an option value does not authorize committing to a protected branch.
