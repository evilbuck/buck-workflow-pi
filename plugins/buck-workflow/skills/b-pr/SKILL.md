---
name: b-pr
description: Create a GitHub pull request from the current feature branch. Resolves and caches the base branch, auto-rebases against it (resolving conflicts in-line), generates a description from the implementation diff — using `.context/**` artifacts only as the research that informed the work (never as part of it) — optionally polishes via a parallel subagent, then creates the PR via `gh` with no confirmation gate.
---

# b-pr: Pull Request Agent

Create a GitHub pull request from the current feature branch with a well-crafted description built from the **implementation** diff (code, config, docs). `.context/**` artifacts (plans, specs, brainstorms, research) are treated strictly as the research and planning that **informed** the work — referenced as background, never listed as part of the implementation.

## Prerequisites

| Tool | Purpose |
|---|---|
| `git` | branch detection, diff, rebase verification |
| `gh` | PR creation, auth check |
| `bun` | runs the preflight script (no compile, native TS) |


## Invocation

Plain `/b-pr` never pushes, with or without the Pi/OMP extension. It requires
the exact local HEAD to be published under the same branch name on GitHub
`origin`. Pi/OMP's deterministic extension can publish only with `--push`;
the portable skill does not execute a push, even if passed that flag.

The base defaults to `origin`'s repository. To target an upstream, set
`GH_REPO=OWNER/REPO` or select a single default Git remote with `gh repo
set-default`. `GH_REPO` wins when set. GitHub must identify the chosen upstream
as the fork's parent or source before preflight fetches or rebases.

```
/b-pr              # resolve base, rebase, gather, verify published HEAD, create
/b-pr --base main  # override the cached base (re-caches 'main')
/b-pr --no-cache   # ignore the cached base and show candidates for a fresh selection
/b-pr --draft      # create as draft PR
/b-pr --dry-run    # preview with local refs only: no fetch, cache write, rebase, push, or gh
/b-pr --model <provider/id> # override the extension's conflict-resolution and description model
/b-pr --push       # extension only: publish to origin first; a rebase may require a lease
```

## Procedure

### Phase 1: Resolve the Base Branch

Run the preflight, forwarding any explicit `--base <branch>`, `--no-cache`, and `--dry-run`. It resolves the base in priority order: `--base` flag → **cached base** → candidate detection.

```bash
bun skills/b-pr/scripts/pr-preflight.ts  # append the preflight options supplied by the user
```

Branch on the output's `base_source`:

- **`"cache"`** (output has `chosen_base`): a prior run remembered the pick for this base repository. **Use it directly — do not re-ask.** This run validated, rebased, and gathered — interpret its exit code per Phase 2 (on exit 0, proceed to Phase 3).
- **`"candidates"`** (output has only `base_candidates`, no `chosen_base`): cache miss. Present the candidates and ask the user **once**:

  ```
  Current branch: feature/my-thing

  Detected base branches:
  1. main (origin/main)

  Which is the target base for this PR?
  ```

  The user may type a branch not in the list. Re-run with their pick and preserve the original invocation options. The script validates the base and caches it unless previewing:

  ```bash
  bun skills/b-pr/scripts/pr-preflight.ts --base <pick>
  # Keep --dry-run on this and every subsequent preflight call when supplied.
  ```

  Then interpret that run's exit code per Phase 2.

Override the local base cache with `--base <name>` or ignore it with `--no-cache`. The origin cache is `.git/b-pr-base`; a configured upstream has a separate cache.

### Phase 2: Rebase + Gather

Outside preview, preflight verifies the GitHub target, fetches the selected base remote, and **rebases automatically** if behind. It never substitutes the fork's base or a local branch for the selected repository's branch. Dirty tracked files are stashed and restored. Preview reads only local refs and configuration; it does not contact GitHub or touch the base cache. Act on the exit code:

| Exit | Meaning | Action |
|---|---|---|
| 0 | up to date, or clean rebase done | parse JSON, proceed to Phase 3 |
| 1 | error (not a repo, unverified GitHub target, fetch/rebase failure) | surface the safe `error` from the JSON, stop |
| 2 | behind, but `--dry-run` was passed | report, stop |
| 3 | **rebase conflict** | resolve (below), then re-run this phase |

**Exit 3 — conflict resolution (you are the model):** the JSON carries `rebase_conflict: true` and `conflicted_files[]`.

1. For each path in `conflicted_files[]`, read the file, reconcile both sides, strip the `<<<<<<<` / `=======` / `>>>>>>>` markers, and write the correct merged content.
2. Stage: `git add <each resolved file>`.
3. Continue, accepting default messages: `GIT_EDITOR=true git rebase --continue`.
4. If it reports more conflicts, repeat from step 1. Loop until it prints `Successfully rebased`.
5. Re-run the preflight. The branch is now up to date (`behind_count: 0`); the script proceeds to gather.

**Never `git rebase --skip` a real conflict** — that drops work. If a conflict is genuinely unresolvable, stop and report it.

**Exit 0:** the JSON has `commits[]`, `implementation_files[]`, `context_files[]`, `context_artifacts[]`, `diff_stat`. With `--dry-run`, report them and stop; otherwise proceed to Phase 3.

### Phase 3: Description Synthesis

You have these inputs from the preflight JSON:

| Field | What it tells you |
|---|---|
| `commits[]` | commit subjects, authors, dates — the narrative arc |
| `implementation_files[]` | the **implementation**: code, config, docs that changed — everything **except** `.context/**`. This is what the PR delivers. |
| `context_files[]` | **every** changed `.context/**` file (artifacts, memory, index, backlog, …). Research/development context that **informed** the work — **not** implementation. |
| `diff_stat` | summary string for the **implementation** diff only (`.context/**` excluded) |
| `context_artifacts[]` | the **parsed subset** of changed `.context/**` files named `plan-`/`spec-`/`brainstorm-`/`research-`/`phase-*.md`, with title/goal/status extracted. Not every `context_files[]` entry appears here (memory/index/backlog files are excluded). |
**Read `.context/**` as the research that informed the work — never as the work itself.** `context_artifacts[]` and `context_files[]` capture the planning, specs, and research that **guided** the implementation; they are **not** deliverables. Use them to explain *why* the implementation looks the way it does, and to cross-check that `implementation_files[]` actually delivers what was planned. For each artifact in `context_artifacts[]`, read the file at `path` when you need more than the extracted title and goal:
- The `## User Goal` or `goal:` field (what the user wanted → drives the human "what we now do")
- The `scope` or `affected files` (what was planned → compare against `implementation_files[]`)
- The `verification` criteria (how success was defined → drives "Verification Steps")
- Any risks or constraints noted (mention them under architectural decisions, or in the agent section when they change how to verify)

**The description prompt is `description-prompt.md` in this skill directory.** That file is the only wording. Read it and fill these slots from the preflight JSON. Do not rewrite, shorten, or paraphrase the prompt.

| Slot | Fill with |
|---|---|
| `<<IMPLEMENTATION_FILES>>` | one line per `implementation_files[]` entry: `- ${path} (+${additions}/-${deletions})`. Empty → `(none)` |
| `<<COMMITS>>` | one line per `commits[]` entry: `- ${subject} (${author})`. Empty → `(none)` |
| `<<PLANNING_CONTEXT>>` | one line per `context_artifacts[]` entry: `- [${type}] ${path}: ${title} — ${goal}`. Empty → `(none)` |

Send the filled prompt. The reply is the PR body: only that markdown, no preamble.

The prompt already states the writing rules. Do not contradict them:
- Humans: plain English a junior engineer can follow. Open with how many major changes, then one heading per change and a numbered "We did this by:" list that names real files, commands, and workflows. When the diff includes them, omp support, container install testing, and the pull-request GitHub Actions workflow each get their own section. Then architectural decisions, then anything else pertinent.
- The example in the prompt is voice and shape only. Write about this pull request.
- Agents stay terse: `### Verification Steps`, `### Files Changed`, `### Technical Details`. Never list `.context/**` under Files Changed.

### Phase 4: Workflowz (Parallel Polish)

If the harness supports **parallel subagents** (omp `task`, pi subagents, codex parallel, claude sub-agents, opencode tasks, etc.), spawn one to polish the description:

**Polish prompt** (send to subagent):

```
You are a PR description polisher. You will receive:
1. A draft PR description with two sections (Humans at top, Agents at bottom)
2. The preflight JSON (commits, `implementation_files[]`, `context_files[]`, `context_artifacts[]`)
3. The description prompt in description-prompt.md

Your job:
HUMANS section:
- Keep the plain-English junior-engineer voice from description-prompt.md
- One heading per real major change, with a numbered "We did this by:" list naming real files, commands, and workflows
- Do not collapse it back into What & Why / Impact / High-Level Changes
- Do not invent omp support, container testing, or GitHub Actions if they are not in the diff

AGENTS section:
- Verify the Verification Steps commands are correct and copy-pasteable
- Verify Files Changed lists only `implementation_files[]` (never `.context/**`)
- Ensure technical details reflect what is actually in the diff
- If context artifacts contain verification criteria, make sure they are referenced; `.context/**` is research context, not a deliverable
- Keep `### Verification Steps`, `### Files Changed`, and `### Technical Details`

Do NOT merge the two sections. The human/agent boundary must stay clear.
Return ONLY the polished markdown description. No preamble, no explanation.
```

**If no parallel subagent is available**, skip this phase — the description from Phase 3 is used directly. Do not block on this.

### Phase 5: Create the PR

Immediately before creating, verify the exact `head_sha` in the GitHub API of
the origin head repository, independently of Git transport.

```sh
bun skills/b-pr/scripts/pr-publication.ts "$base" "$branch" "$head_sha" "$base_repo" "$head_repo"
```

Set `base`, `branch`, and `head_sha` from `chosen_base`, `current_branch`, and
`head_sha`; set `base_repo` and `head_repo` from `pr_target.repo` and
`pr_target.headRepo`. On failure, stop. When the API reports a missing or stale
branch, tell the operator to publish the intended commit and retry. Do not push
for them, even after a rebase.

Use the returned `repo` and `head` verbatim (`owner:branch` for a verified
fork-to-upstream PR). Log the shape once:

```
Creating PR:
  Branch: <head> → <base>
  Commits: N   Files changed: N
```

**PR title**: first commit subject if descriptive, else synthesize a short title from the description's summary. Max 72 chars, Conventional Commits style if the commits use it.

**Body**: write the description to a temp file and pass via `--body-file` to avoid shell quoting:

```sh
if ! pr_url=$(GH_PROMPT_DISABLED=1 gh pr create --repo "$repo" --head "$head" --base "$base" --title "$title" --body-file "$body_file" 2>/dev/null); then
  printf '%s\n' 'gh pr create failed. Check authentication, repository access, and whether a PR already exists.' >&2
  exit 1
fi
if ! printf '%s\n' "$pr_url" | awk -v prefix="https://$repo/pull/" '
  NR == 1 && index(tolower($0), prefix) == 1 && substr($0, length(prefix) + 1) ~ /^[0-9]+$/ { valid = 1 }
  END { exit !(NR == 1 && valid) }'; then
  printf '%s\n' 'gh did not return a verified PR URL. Check whether the PR exists before retrying.' >&2
  exit 1
fi
printf '%s\n' "$pr_url"
```

Set `body_file` to the temporary description path. Add `--draft` only when
requested. Never omit `--head` or `--repo`: `gh` must not try to push or fork.

If `--dry-run` was specified, stop after local preflight. Never pass `--dry-run` to `gh pr create`; it can still push.

**If `gh pr create` fails**, report the safe diagnostic, not raw subprocess output. Common issues:
- No commits between base and head → branch already merged or empty
- Publication required → report the missing/mismatched ref; the operator handles publication
- Auth issue → `gh auth login`

### Phase 6: Report

After successful creation, report:

```
✅ PR #<N> created: <url>
  Title: <title>
  Base: <base>
  Head: <branch>
  Draft: yes/no
```


## Behavior Rules

- **The base branch is resolved once per base repository, then cached.** First run detects candidates and asks the user. Override with `--base <name>` or refresh the choice with `--no-cache`.
- **There is no PR-creation confirmation gate.** The base is resolved in Phase 1 and the branch is rebased + current after Phase 2; Phase 5 creates directly. `--dry-run` is the preview escape hatch.
- **The script rebases automatically** with `--autostash`. Do not hand the user `git fetch && git rebase` or ask them to stash first — the preflight does both. Only exit 3 (conflict) needs you.
- **Resolve rebase conflicts yourself, in full.** Never `git rebase --skip` to dodge one. Loop resolve → `git add` → `git rebase --continue` until `Successfully rebased`, then re-run the preflight.
- **Never auto-push.** The portable procedure always requires publication first. Only the deterministic extension can publish with explicit `--push`; it lease-force-updates only after rebasing.
- **Never create a PR against a protected branch** the user did not choose. The first-run prompt is the confirmation; cached bases were confirmed on first use.
- **Do not pad the description.** A short, accurate description beats a long one full of filler.
- **The script is the source of truth** for branch names, commit counts, and the `implementation_files[]` / `context_files[]` split. Do not re-derive these from memory, and do not move `.context/**` files into "Files Changed".
- **`--dry-run` uses only local refs**, even with `--push`.

## `.context/**` Is Research, Not Implementation

The preflight script surfaces `.context/**` changes in two fields, both framed as research/development context that **informed and guided** the implementation:

- `context_files[]` — **every** changed `.context/**` file (artifacts, memory, index, backlog, …).
- `context_artifacts[]` — the **parsed subset** whose names mark them as research artifacts:
  - `plan-*.md` → goal, scope, verification, risks
  - `spec-*.md` → requirements and user goal
  - `brainstorm-*.md` → motivation and approach
  - `research-*.md` → technical decisions
  - `phase-*.md` → current phase scope

These **guided** the implementation; they are **not** part of it. Only `.context/**` files that **changed** in this diff are surfaced — stale, unrelated plans never leak in. If no `.context/**` files changed, both fields are empty and the description is generated from `implementation_files[]` alone, which is correct for ad-hoc work.

If artifacts exist but the implementation doesn't match them (e.g., the plan mentioned files that weren't changed), note the discrepancy in the description's Risks section rather than silently ignoring it.

## Cross-References

- `skills/code-review/` — the sibling skill for reviewing PRs after they're created
- `skills/b-review/` — reviews implementation against a plan before PR creation
- `skills/b-save/` — records session state; typically run before `/b-pr` to ensure `.context/` is up to date
- `skills/git-commit/` — commits changes; typically run before `/b-pr`
- **Recommended flow**: `/b-build` → `/b-review` → `/b-docs` → `/b-save` → `/b-commit` → `/b-pr`
