---
name: b-pr
description: Create a pull request from the current feature branch. Resolve the code host and base, rebase, and draft the description from the implementation diff with planning artifacts as background. Verify the published head before creating.
---

# b-pr: Pull Request Agent

Read the branch, implementation diff and relevant planning artifacts to create a pull request. Outside preview, the preflight can fetch, rebase and write a local base cache; PR creation writes to the selected code host. Report the verified PR URL. `.context/**` is background, not implementation.

## Prerequisites

Use `git`, `bun`, and a [code host adapter](../_shared/connectors/code-host.md)
selected from the checkout's [connector config](../_shared/connectors/config-keys.md).
The built-in preflight selects it before fetch or rebase; stop on an invalid
configuration or an unsupported publication path. Do not substitute another host.

Resolve `skill_dir` once to the absolute directory containing this loaded
`SKILL.md`. Use it for both scripts below and keep the feature checkout as the
working directory so Git and connector config resolve there.

## Invocation

Plain `/b-pr` never pushes, with or without the Pi/OMP extension. It requires
the exact local HEAD to be published under the same branch name on `origin`.
Pi/OMP's deterministic extension can publish only with `--push`; the portable
skill does not execute a push, even if passed that flag. Follow the selected
code host adapter for base-repository overrides.

```
/b-pr              # resolve base, rebase, gather, verify published HEAD, create
/b-pr --base main  # override the cached base (re-caches 'main')
/b-pr --no-cache   # ignore the cached base and show candidates for a fresh selection
/b-pr --draft      # create as draft PR
/b-pr --dry-run    # preview with local refs only: no fetch, cache write, rebase, push, or remote tool
/b-pr --model <provider/id> # override the extension's conflict-resolution and description model
/b-pr --push       # extension only: publish to origin first; a rebase may require a lease
```

## Procedure

### Phase 1: Resolve the Base Branch

Run the preflight, forwarding any explicit `--base <branch>`, `--no-cache`, and `--dry-run`. It resolves the base in priority order: `--base` flag → **cached base** → candidate detection.

```bash
bun "$skill_dir/scripts/pr-preflight.ts"  # append the preflight options supplied by the user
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
  bun "$skill_dir/scripts/pr-preflight.ts" --base <pick>
  # Keep --dry-run on this and every subsequent preflight call when supplied.
  ```

  Then interpret that run's exit code per Phase 2.

Override the local base cache with `--base <name>` or ignore it with `--no-cache`. The origin cache is `.git/b-pr-base`; a configured upstream has a separate cache.

### Phase 2: Rebase + Gather

Outside preview, preflight verifies the connector target, fetches the selected base remote, and **rebases automatically** if behind. It never substitutes the fork's base or a local branch for the selected repository's branch. Dirty tracked files are stashed and restored. Preview reads only local refs and configuration; it does not contact the code host or touch the base cache. Act on the exit code:

| Exit | Meaning | Action |
|---|---|---|
| 0 | up to date, or clean rebase done | parse JSON, proceed to Phase 3 |
| 1 | error (not a repo, unverified connector target, fetch/rebase failure) | surface the safe `error` from the JSON, stop |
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
| `<<DIFF_STAT>>` | the `diff_stat` string from preflight. Empty → `(none)` |
| `<<PLANNING_CONTEXT>>` | one line per `context_artifacts[]` entry: `- [${type}] ${path}: ${title} — ${goal}`. Empty → `(none)` |

Send the filled prompt. The reply is the PR body: only that markdown, no preamble.

The prompt uses the [teach-me](../teach-me/SKILL.md) narrative structure and [shared tone guide](../_shared/tone-guide.md) (omit step 5's interactive quiz loop). Do not contradict its rules:
- Humans: why & 1000ft view (how many major changes) → zoom into each major change with one heading and a numbered "We did this by:" list naming real files, commands, and workflows → how it fits & key decisions (`## Some architectural decisions were:`) → concise reviewer/verification notes. Keep length proportionate to PR size — a small PR gets a crisp 1-screen summary, never an essay. When the diff includes them, omp support, container install testing, and the pull-request GitHub Actions workflow each get their own section.
- Zero unexplained jargon and zero dropped facts: explain unavoidable technical terms in one clause on first use, and preserve real caveats, numbers, and trade-offs.
- The example in the prompt is voice and shape only. Write about this pull request.
- Agents stay terse: `### Verification Steps`, `### Files Changed`, `### Technical Details`. Never list `.context/**` under Files Changed.

#### Optional UI Before/After Screenshots (`/b-walk-ui`)

When `implementation_files[]` touches user-facing UI (HTML, CSS, templates, frontend components, or rendered visual assets):
- If a fresh `/b-qa` or `/b-walk-ui` capture already exists for the current HEAD, reuse its verified before/after frames.
- Otherwise, when a browser provider is available (per `skills/_shared/ui/setup.md`), you may run [b-walk-ui](../b-walk-ui/SKILL.md) in compact mode (`/b-walk-ui --changes --light`) and include its `Before | After | Objective Notes` Markdown table inside the `<!-- For Humans -->` section.
- Skip cleanly for non-UI PRs, and never fabricate screenshots or block PR creation if browser capture is unavailable — simply note that visual capture was not run.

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
- Keep the teach-me narrative arc (why & 1000ft view → zoom into each major change → how it fits & architectural decisions → concise verification/reviewer notes) and shared tone guide (zero unexplained jargon, zero dropped facts, zero preamble) from description-prompt.md
- Keep length proportionate to PR size (a small PR gets a short 1-screen summary, not an essay)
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

If `--dry-run` was specified, stop after local preflight. Otherwise, the
[code host `pr-create` operation](../_shared/connectors/code-host.md)
verifies the published SHA and creates against that exact target. Log the
shape once:
```
Creating PR:
  Branch: <head> → <base>
  Commits: N   Files changed: N
```

**PR title**: first commit subject if descriptive, else synthesize a short title from the description's summary. Max 72 chars, Conventional Commits style if the commits use it.

Write the description to a temporary file. On the built-in path use:

```sh
bun "$skill_dir/scripts/pr-publication.ts" "$base" "$branch" "$head_sha" "$base_repo" "$head_repo" \
  --create "$title" "$body_file"
```

Use `chosen_base`, `current_branch`, `head_sha`, `pr_target.repo` and
`pr_target.headRepo` from preflight. Append `--draft` only when requested.
On failure, report the safe diagnostic and stop. For a missing or stale
published branch, the operator must publish the intended commit and retry.
On an ambiguous create, verify whether the PR exists before any retry.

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
