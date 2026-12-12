# Buck-Workflow for agents

A loose collection of skills, prompts, and extensions for agentic development workflows.

## Targets
The targets for this are pi-coding-agent, oh-my-pi (omp), claude, codex, antigravity (agy), goose.
 
 ## Cross-Platform Agent Reference
 
 Detailed docs for each agent's context files, skills, and customization:
 
 | Agent | Context File(s) | Skills Location | Skills Standard | Extensions | Doc |
 |---|---|---|---|---|---|
 | **Pi** | `AGENTS.md`, `SYSTEM.md`, `APPEND_SYSTEM.md` | `~/.pi/agent/skills/`, `.pi/skills/`, `~/.agents/skills/` | [Agent Skills](https://agentskills.io) | TypeScript (`~/.pi/agent/extensions/`) | [docs/pi.md](docs/pi.md) |
 | **Oh My Pi (omp)** | `AGENTS.md`, `CLAUDE.md`, `SYSTEM.md` | `~/.omp/agent/skills/`, `.omp/skills/` + Pi paths | [Agent Skills](https://agentskills.io) | TypeScript (`~/.omp/agent/extensions/`) | [docs/oh-my-pi.md](docs/oh-my-pi.md) |
 | **Claude Code** | `CLAUDE.md` (root + subdirs) | `~/.claude/skills/`, `.claude/skills/` | [Agent Skills](https://agentskills.io) | Plugins, hooks, subagents | [docs/claude-code.md](docs/claude-code.md) |
 | **Codex** | `AGENTS.md`, `AGENTS.override.md` (walk root→cwd) | `$HOME/.agents/skills/`, `.agents/skills/` | [Agent Skills](https://agentskills.io) | Plugins (`.codex/plugins/`) | [docs/codex.md](docs/codex.md) |
 | **Antigravity (`agy`)** | `AGENTS.md`, `GEMINI.md` (`~/.gemini/config/`, walk root→cwd) | `~/.gemini/config/skills/`, `.agents/skills/` | [Agent Skills](https://agentskills.io) | Plugins, hooks, subagents, MCP | [agent-install_instructions.md](agent-install_instructions.md) |
 | **Goose** | `.goosehints`, `AGENTS.md` | Via Summon extension | Skills via Summon | MCP servers (all extensions are MCP) | [docs/goose.md](docs/goose.md) |

### Bootstrap vs Project `AGENTS.md`

- `GLOBAL_OR_PROJECT-AGENTS.md` is the **installable bootstrap source** for agent-global `AGENTS.md` files (for example `~/.omp/agent/AGENTS.md`, `~/.pi/agent/AGENTS.md`, or other harness bootstrap targets).
- This repository's root `AGENTS.md` is the **project-specific directive** for work inside `buck-workflow-pi`.
- They are intentionally different:
  - `GLOBAL_OR_PROJECT-AGENTS.md` stays generic and installable across projects.
  - `AGENTS.md` carries repository-specific workflow, architecture, and packaging guidance.
- When updating bootstrap policy, update `GLOBAL_OR_PROJECT-AGENTS.md` and any docs describing install/sync behavior.
- When updating repository-local guidance, update this `AGENTS.md`.

### Shared Skill Directories
 
 The `~/.agents/skills/` and `.agents/skills/` paths are the cross-tool standard. Pi, OMP, and Codex all scan these. Claude Code uses `.claude/skills/` but Pi/OMP can be configured to load from it too:
 
 ```json
 // ~/.pi/agent/settings.json or ~/.omp/agent/settings.json
 { "skills": ["~/.claude/skills"] }
 ```
 
 ### Context File Conventions
 
 | Convention | Used by | File |
 |---|---|---|
 | `AGENTS.md` at project root | Pi, OMP, Codex, Goose | Standard cross-tool context |
 | `CLAUDE.md` at project root + subdirs | Claude Code, OMP (reads on first launch) | Claude-specific context |
 | `.goosehints` per directory | Goose | Goose-specific hints |
 | `SYSTEM.md` / `APPEND_SYSTEM.md` | Pi, OMP | System prompt customization |
 
 ### Agent Documentation Links
 
 **Skills:**
 - [pi](https://pi.dev/docs/latest/skills) · [claude](https://code.claude.com/docs/en/skills) · [codex](https://developers.openai.com/codex/skills) · [goose](https://goose-docs.ai/docs/getting-started/using-extensions/)
 
 **Prompts / Commands:**
 - [pi — Prompt Templates](https://pi.dev/docs/latest/prompt-templates) · [claude — Commands](https://code.claude.com/docs/en/commands) · [codex — Slash Commands](https://developers.openai.com/codex/guides/slash-commands/)
 
 **Extensions / Plugins:**
 - [pi — Extensions](https://pi.dev/docs/latest/extensions) · [claude — Plugins](https://code.claude.com/docs/en/plugins) · [codex — Plugins](https://developers.openai.com/codex/plugins)


## Architecture

Buck workflow uses a **three-layer model** for portability across agents (Pi, Claude Code, OpenCode, Codex):

1. **Skills** (`skills/`) — Canonical, portable workflow logic. These are the reusable instruction sets that define *how* each workflow behaves. They are agent-neutral and the source of truth.
2. **Commands / Prompts** (`prompts/`) — Agent-native thin wrappers that invoke skills. Pi uses prompt templates (`/b-*`). Claude Code, OpenCode, and Codex use their own command/skill mechanisms to load the same canonical skill.
3. **Extensions / Plugins** (`extensions/`) — Runtime automation that needs event hooks, session state, and persistence. Not portable as static instructions; stays agent-specific.

For the full rationale and migration details, see `.context/2026-05-12.prompt-to-skill-portability/plan-prompt-to-skill-portability.md`.

**Note on agent-specific syntax in skills:** Skills may reference Pi-specific syntax (e.g. `/skill:b-phase`, `/b-save`) when describing workflow handoffs. This is intentional — each agent's wrapper layer adapts these to native equivalents. The skill body remains the canonical logic; only the invocation surface varies per agent.

## Project Structure

```
skills/          # Canonical portable skills (b-brainstorm, b-research, b-plan, b-build, b-iterate, b-review, b-docs, b-howto, b-save, b-memory-import, b-phase, fix-pr, git-cleanup, git-commit, b-grill, …); opt-in personal utilities under extras/skills/
extensions/      # Pi extensions for runtime automation (b-*-improved, buck-models, workflow-state, …)
prompts/         # Pi prompt templates — thin wrappers that invoke skills (including b-commit wrapping git-commit skill)
docs/            # Documentation
presentations/   # Output from generated HTML deliverables (b-blueprint)
```

## Setup

### OMP skill loading

OMP scans `.omp/skills/` (native provider, priority 100). The canonical skills live in `skills/`. Link them once:

```bash
mkdir -p .omp && ln -s ../skills .omp/skills
```

This makes all project skills load automatically on next OMP start. Pi does not need this — it scans `skills/` directly.

## Session memory and SQL mode

- `/b-save` normally writes git-portable `.context/memory` plus backlog/index. In a configured SQL memory save (SQL memory backend with a verified store receipt), SQL is the source of new reusable memory bodies: save writes a subject-scoped metadata receipt only, not a new Markdown body or index entry. Historical Markdown memories remain readable and are not migrated.
- Outside a verified SQL save, SQL-backed portable saving requires a callable `sql_memory` tool; an environment variable alone is not proof of availability. Without the tool, preserve file-based behavior and report shared-store unavailability.
- `b-memory-import` defaults to scanning only the legacy `.context/memory/` directory. It must not ingest subject-scoped SQL receipts; historical Markdown records are read-only in SQL mode.

# Buck Workflow Steps

Buck workflow commands follow a discoverable `/b-` prefix. The completion sequence is: review → (fix issues / sync docs) → save → commit:

```
/b-build → /b-review → recorded repair workflow (if in-plan issues) → /b-docs (if doc impact) → /b-save → /b-commit
```

Choose `/b-full-orchestration` for a linear Buck subject through `b-commit` (one run per phase), or `/b-graph` for a dependency graph of parallel, evidence-gated work. `/skill:b-auto-fix` wraps the build/review pipeline for one ready issue; it is not a general orchestrator.

**Out-of-plan review findings** (issues beyond the plan's scope) do **not** iterate — they spawn a separate `/b-plan` → `/b-build` cycle, after the accepted work is closed via `/b-save` → `/b-commit`. `/b-iterate` is reserved for in-plan defects.

Run `/b-save` before `/b-commit` so durable context is recorded. Pi/OMP use the deterministic runtime for `/b-save`, `/b-commit`, and `/b-pr` when loaded; otherwise the commands load `b-save`, `git-commit`, and `b-pr`, respectively.
`/b-docs` is a conditional step: when `/b-review` flags documentation impact (new conventions, architecture decisions, or domain language), run it to update the project's living docs before `/b-save`. See `skills/b-docs/SKILL.md` for the canonical doc locations.
`/b-howto` is a conditional step: when `/b-review` flags how-to impact (a new or changed user-facing action with no how-to), run it to write `docs/howto/` before `/b-save`. See `skills/b-howto/SKILL.md`. Distinct from `/b-docs` (how vs why). If both are flagged, run `/b-docs` first — it will load and follow `b-howto`. Either skill may follow the other once in the same session; they do not write each other's files.

**PR review**: `b-review` gates Buck implementation. For authoring feedback, use `/skill:code-review --mode=<universal|adversarial|release|simplicity>`; the wired `/code-review` remains the local Reviewer/Fixer loop. For feedback already left, `/skill:fix-pr <pr>` fixes valid findings, `--issues-only` files issues, and `--plan-only` retains a grouped plan without touching Git or GitHub. Route deferred work to `/b-backlog --local`, approved tracker handoffs to `/b-backlog --issue`.

# Intention

The skills, prompts, and extensions are designed to have a loose coupling. Each can build off the other, but it's not 100% required for most skills to be used in a dogmatic workflow that encopasses an entire development pass. For example, if `b-plan` is run, but there wasn't a `b-brainstorm` step, that's ok. `b-plan` will fill in the gaps as much as possible. It won't be as thorough, and that's ok for some tasks.

# OMP integration

<!-- BEGIN b-docs:omp-integration -->
buck-workflow plans and phase files are omp-aware — see [docs/buck-workflow.md § OMP Autonomous Loops](docs/buck-workflow.md#omp-autonomous-loops) for the full description. Three primitives (`/goal set`, the `orchestrate` keyword, the `workflow` keyword) are user-toggled; the workflow only *recommends* them via the `omp_execution` phase field, the `eval-<topic>.py` template for `workflow` plans, and the `b-review` 6-step completion-audit. That documentation contains each native OMP contract and the full completion-audit protocol; Buck supplies no extra slash-command stubs for them. Background: `.context/2026-06-06.omp-integration-buck-workflow/`. The b-flow deprecation (`.context/2026-06-01.deprecate-b-flow/`) is the lesson: no new extension-based orchestration, prompt-level / skill-level only.
<!-- END b-docs:omp-integration -->

## Native judgment (OMP 18.3.0+)

When building or changing skills, extensions, or commands/prompts, check whether a decision is a bounded judgment. If it is, use OMP native judgment. Do not prompt a chat model to imitate it.

Native judgment is the `judge` model role (TypeSafe Jev), not a built-in agent tool. Candidates include `typesafe/jev-latest` and `openrouter/~typesafe/jev-latest`. Calls are usage-accounted, including error stop reasons and messages. A failed native judge stays on native candidates; do not fall back to a prompted chat model, `smol`, or a fake verdict.

Use it for closed decisions: yes/no, a choice from a fixed label set, or a score on an ordered scale. Examples already in this repo: loop continuation choice, typed-output semantic checks, unexpected-stop and staging judgments. Do not use it for open-ended writing, design, or explanation.

Layer rules:

- **Extensions** own the runtime call. Use the judge role / TypeSafe judgment API. Do not wrap Jev in a chat completion session. Missing judge or `TYPESAFE_API_KEY` fails closed.
- **Skills** stay harness-neutral. Name the closed question and the legal answers. On OMP, point the decision at an eval-kernel `judge()` / `judge_batch()` or an extension that already calls native judgment. Do not embed an OMP-only API call in the skill body.
- **Prompts / commands** stay thin wrappers. They may say when the skill's closed decision should be judged natively; they do not reimplement the judge.

Spelling in code and docs is `judgment` / `judge`, matching OMP.

**Memory layers:**
1. **`.context/memory`** — git-portable historical/session record in file mode. Verified SQL saves create no new memory body or index entry; existing Markdown remains readable and unmigrated.
2. **SQL memory** — a verified SQL save is authoritative for new reusable memory bodies; subject receipts contain metadata only. Otherwise, require a callable `sql_memory` tool before choosing SQL; an environment variable alone is insufficient. Without the tool, preserve file mode.
3. **Harness LTM (OMP only)** — when `memory.backend` is `hindsight` or `mnemopi`, use `retain` / `recall` / `reflect` (and optional `learn`) when available; do not call Hindsight HTTP from skills except `b-memory-import`.
4. **Memory skill (non-OMP)** — optional local search/index tool for non-OMP agents.

Prior-work search is conditional:
- **If OMP**: use native memory tools (`recall`/`reflect`) when available.
- **Else**: use the configured memory skill.
- **Fallback**: read `.context/memory/index.md`; never treat absent SQL tooling as proof that the store has zero matches.

## Memory Search Tool

For non-OMP agents, use: `~/.agents/skills/qmd/SKILL.md`


<!-- BEGIN b-init-guardrails -->
# Quality Guardrails (managed block)

This block is managed by `b-init-guardrails`. Do not edit manually; re-run the skill to refresh.

## When to Run Guardrails Checks

The **mainline agent** owns dispatch. Run a guardrails check **at coherent points** — after a completed edit batch, never per-file. Examples:
- After finishing a feature or bug fix
- Before committing
- When the mainline agent is about to yield

If the session touched code, the check is **blocking** for completion. A session is docs-only when every changed path is `.md`, `.mdx`, `.txt`, `LICENSE`, or under `.context/`, `docs/`, or `presentations/` — those skip the gate with one line of explanation. Any other change (source, `package.json`, lockfiles, CI YAML) makes the session code-touching and the gate mandatory.

Do **not** run mid-edit; the working tree may be in an inconsistent state and yield false failures. `b-guardrails-check` only measures — it never dispatches itself and never edits.

## Deterministic Runner

The verdict is computed by one executable: `skills/b-guardrails-check/scripts/check.ts`, invoked as `bun run guardrails:check`. `b-guardrails-check` and pull-request CI both call this runner; neither re-implements gate logic. It emits the verdict JSON on stdout and exits nonzero **only when a `required` gate fails** (exit 2 = no `guardrails.json`; exit 1 = malformed contract or required-gate failure).

## Enforcement States

Every gate carries an explicit state in `guardrails.json.enforcement` — `required` (failure blocks completion, exit 1), `advisory` (failure is reported, never blocks), `disabled` (not run). When the field is absent, the runner uses `DEFAULT_ENFORCEMENT` in `check.ts`: unit/functional/patch/ratchet/complexity `required`, lint `advisory`. Promotion is explicit and monotonic (`disabled` → `advisory` → `required`): promote only after the runner is green in a clean CI environment; demotion or baseline weakening requires recorded user approval.

## How to Read a Verdict

`/b-guardrails-check` resolves its contract via `skills/b-guardrails-check/docs/contract-resolution.md` and returns the runner's structured verdict:

```json
{
  "status": "pass",
  "contract": "durable",
  "contract_version": 2,
  "tests": {
    "unit_gate": "pass",
    "unit_exit_code": 0,
    "functional_gate": "skipped",
    "functional_exit_code": null
  },
  "lint": {
    "lint_gate": "pass",
    "mode": "diff-scoped",
    "files_linted": 3,
    "exit_code": 0
  },
  "coverage": {
    "current": 45.2,
    "baseline": 42.5,
    "target": 75,
    "patch": 92.0,
    "patch_threshold": 90,
    "patch_gate": "pass"
  },
  "complexity": {
    "hotspots_remaining": 10,
    "baseline_size": 12,
    "new_violations": [],
    "hard_ceiling_violations": [],
    "complexity_gate": "pass"
  },
  "gates": {
    "unit_test_gate": "pass",
    "functional_test_gate": "skipped",
    "lint_gate": "pass",
    "patch_gate": "pass",
    "global_ratchet": "pass",
    "complexity_gate": "pass"
  },
  "ratchet_update": {
    "baseline_coverage_rewrites": true,
    "new_baseline_coverage": 45.2,
    "complexity_inventory_rewrites": true,
    "new_complexity_baseline_size": 10,
    "complexity_baseline_file": null
  }
}
```

- `status: pass` — all gates passed. Continue.
- `status: fail` — one or more gates failed. The verdict shows which gate failed and by how much.
- `contract` — one of `durable`, `ephemeral`, `suggested`, `none`. A `none` or `suggested` result means the repo needs `/b-init-guardrails` to record a real contract.
- `ratchet_update` — a proposed update only. The check skill is read-only; the mainline agent or `/b-init-guardrails` refresh applies approved baseline raises and complexity-inventory shrinkage at a coherent point.

## What to Do on Failure

**Unit / functional test failure** (gate `fail`):
- Fix the test or the code under test before committing.
- Never delete the test, never record `null` to silence the gate, never widen ignores.

**Lint gate failure** (gate `fail`, mode `diff-scoped` or `whole-repo-enforced`):
- Fix the reported lint errors in the files you changed.
- Never widen the lint ignore config to silence the gate. If a lint_cmd is genuinely wrong, re-run `/b-init-guardrails` to refresh.

**Patch gate below threshold** (changed lines < 90% covered):
- If enforcement is `required`, add tests for the changed lines before committing.
- If enforcement is `advisory`, report it and track follow-up work. Do not lower the threshold to make the verdict green.

**Global ratchet failure** (coverage regressed below baseline):
- Add tests to bring coverage back to or above the baseline.
- Do not re-baseline unless explicitly approved by the user (re-baseline is a manual opt-in, not automatic).

**Complexity violation** (new function > 10 cyclomatic):
- Refactor the function before committing.
- If the function is legitimately complex, document the exception and add it to the baseline via explicit re-baseline (manual opt-in).

**v1 contract detected** (`contract_version: 1`):
- Run `/b-init-guardrails` to upgrade to v2 and add lint and functional-test gates.

## Contract Resolution

`/b-guardrails-check` resolves the check contract in this order, first hit wins. **Resolution never writes a file.**

1. `guardrails.json` at repo root → authoritative. Run all gates. Verdict `contract: "durable"`.
2. Managed block present but `guardrails.json` missing → warn the contract is broken, continue to step 3.
3. `b-init-guardrails`' `scripts/detect-stack.ts` reports ≥ 1 ecosystem → ephemeral contract; run lint and test gates only. Verdict `contract: "ephemeral"`.
4. No ecosystem detected → surface any `README.md` testing/development command block as unverified suggestions. Do not execute them. Verdict `contract: "suggested"`.
5. Nothing found → warn and offer `/b-init-guardrails`. Verdict `contract: "none"`.

Full chain: `skills/b-guardrails-check/docs/contract-resolution.md`.

## Dispatch Modes

**Caller owns the mode.** Choose by harness; do not assume a bare slash command is non-blocking.

**OMP (async):** fire a background `task` that runs the measurement procedure, then keep working until the verdict auto-delivers:
```typescript
task({
  tasks: [{
    task: "Run b-guardrails-check in the current repo and return the structured verdict JSON",
    agent: "task"
  }]
})
```
Equivalent: load `skills/b-guardrails-check/SKILL.md` (or `skill://b-guardrails-check`) inside that background task. A foreground `/b-guardrails-check` is still a normal blocking skill run.

**Portable (blocking):** at a coherent checkpoint, run `/b-guardrails-check` (or load the skill) synchronously and wait for the verdict before proceeding.

## Coherent-Point Dispatch Rule

The mainline agent must dispatch checks **at coherent points** — after a completed edit batch, never per-file. This avoids false failures from tree contention (the check reading a half-written tree).

If a check fails, re-verify before escalating:
1. Ensure the working tree is in a consistent state (no mid-edit files).
2. Re-run the check.
3. If it fails again, treat it as a real failure and act on the verdict.

<!-- END b-init-guardrails -->
<!-- BEGIN b-init-tracker -->
## Agent Skills: Issue Tracker

Managed by `b-init-tracker`. Do not edit manually; re-run the skill to refresh.

### Issue tracker

GitHub Issues on `evilbuck/buck-workflow-pi`, addressed via the `gh` CLI and `issue://<N>` internal references. See `docs/agents/issue-tracker.md`.

### Triage labels

`ready-for-agent` and `needs-triage` state labels plus a `bug`/`enhancement`/`documentation` category axis; neither state label is guaranteed to exist in the tracker yet (`gh label list` first). See `docs/agents/triage-labels.md`.
<!-- END b-init-tracker -->
<!-- BEGIN b-docs:conventions -->
### Conventions

- Keep skill discovery flat at `skills/<name>/SKILL.md`. When adding, moving, or removing a skill, update [`skills/manifest.json`](skills/manifest.json) (`composite` orchestrates stages, `atomic` does one job, `supporting` is internal) and maintain prompt/command and curated Codex parity. Follow the [skill catalog maintenance rules](docs/buck-workflow.md#skill-catalog).
- Keep opt-in skills and prompts under `extras/`. They ship in the package but stay out of default discovery; use the [extras installer guide](docs/howto/install-optional-skills.md) for supported targets and verification.
- Runtime schema checks in extensions go through `checkSchema` in `extensions/typebox-check.ts`. Do not call `Value.Check` from `@sinclair/typebox/value` in extension runtime code. OMP rewrites `@sinclair/typebox` and leaves the `/value` subpath on real typebox, so a direct `Value.Check` throws `Unknown type` on shim schemas.
- The `code-review-iteration` extension owns the full bounded Reviewer → Fixer → fresh-Reviewer loop. It lives at `extensions/code-review-iteration/`; `wire()` is registered in `extensions/index.ts` alongside the other wires.
- The Reviewer runs in a **detached disposable worktree per pass** with `REVIEWER_TOOLS = [read, grep, find, ls, review_exec]` (`extensions/code-review-iteration/index.ts`). The Fixer runs in the review checkout with `FIXER_TOOLS = [read, edit, grep, find, ls]`. These are the only tools either role receives. No `bash`, no `write` for the Reviewer.
- Reproduction evidence flows through a **single trust boundary** (`review_exec` in `extensions/code-review-iteration/policy.ts`, allowlist in `extensions/code-review-iteration/review-exec-policy.md`): allowlisted command id + full argv + repo-relative cwd. No shell. Sanitized env. Denials are records, never exceptions.
- Pass artifacts (`review.json`, `review.md`, `fixer.json`, `fixer.md`, `commands.jsonl`) are immutable on the configured workflow adapter in checkout/run-private scope; `state.json` advances by retained revisions. `<git-common-dir>/code-review-iteration/<branch-key>/<run-id>/` contains optional exports, never resume authority. Await state/evidence/report retention before acknowledging durable success. See `extensions/code-review-iteration/run-state.ts` and `docs/oh-my-pi.md`.
- Buck-owned memory and save metadata use the configured workflow adapter. `.context/memory/` is the repo-files narrative projection, not a fallback for another adapter. Harness LTM mirrors may contain only knowledge whose exact revision is proven published; unmerged private facts stay withheld.
- Metadata rewrites preserve the retained artifact's typed kind/subject/logical name, revision CAS and links; filenames do not reclassify existing artifacts. `save-preflight.ts`'s `contextPathOf` mapping is shared with `save-apply.ts`. Non-repo transforms use an in-memory view, not source/provisional narrative copies in `.context/`.
- Long-running commands stream normalized activity through `createActivity()` and its shared eight-row default (`extensions/extension-activity.ts`); display-only Jev scores never select a continuation. OMP `eval` runners surface their own `phase()`/`log()` milestones.
- Subject lifecycle in `.context/<subject>/index.md` is owned exclusively by `skills/_shared/scripts/subject-lifecycle.ts`. Callers use `initialize`, `activate`, `close-verified`, `reopen`, or `inspect`; direct lifecycle-field writes are prohibited and checked by `npm run subject-lifecycle:check`. Plan/phase/spec/iterate statuses remain separate artifact contracts.
- User-facing how-tos live in `docs/howto/`: one action per file, numbered steps ending in **Eat** (the observable success check). Keep procedures out of ADRs and PRDs; link the how-to index instead. Follow the `b-howto` skill format.
- A commit checkpoint stages `.context/` plus the active phase's declared `files:` (exact paths, or directory prefixes that end in `/`). Paths outside that scope still refuse. A save stage succeeds when the SQL receipt verifies; pool teardown does not override that. See `docs/adr/0003-checkpoint-trusts-durable-artifacts.md`.
- Model-facing durable access is native `workflow_state` or `bun skills/_shared/scripts/workflow-state-cli.ts`. Address artifacts by token or subject/kind/logical name. Do not pass project or visibility scope, construct SQL, or call `sql_memory`. With SQL memory configured, `SQL_MEMORY_URL` is only the save-mode gate. Migration is CLI-only. See `docs/adr/0004-workflow-state-trusted-access.md`.
- Publication is a versioned integration view, not a merge flag. Enable it only with the project's full `integration_ref`. Do not treat creation HEAD, branch absence, patch-id, a code revert, or a clean tracked checkout as publication or deletion of knowledge. Squash/rebase stay private until `map-checkpoint` attests the full exact revision set. Cross-branch supersession follows artifact correction ancestry. Recovery exports or rebinds only an explicit `scopeToken`. See `docs/adr/0005-versioned-integration-view.md`.
- Backend cutover is an offline verified switch, not dual-write and not `SQL_MEMORY_URL` adoption. `doctor` and `migration-*` are operator CLI commands, never model `workflow_state` operations or a storage fallback. Private exports, journals, quarantine, rescue snapshots, and database/WAL/SHM files stay outside Git, `.context/`, and dotfile-manager source trees. See `docs/adr/0006-offline-verified-storage-cutover.md`.
<!-- END b-docs:conventions -->

