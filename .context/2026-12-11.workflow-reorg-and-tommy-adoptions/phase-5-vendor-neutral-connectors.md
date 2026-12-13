---
status: pending
phase: 5
order: 5
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: hard
model_hint: strongest reasoning model
buck_hint: /b-build-hard
goal: "Build a vendor-neutral connector layer (code_host, issue_tracker, logs) under skills/_shared/connectors/ with OMP-first GitHub defaults and wire consuming skills."
files:
  - skills/_shared/connectors/
  - skills/_shared/scripts/config.ts
  - skills/_shared/scripts/config.test.ts
  - skills/b-pr/SKILL.md
  - skills/fix-pr/SKILL.md
  - skills/b-triage/SKILL.md
  - skills/b-backlog/SKILL.md
  - skills/manifest.json
  - plugins/buck-workflow/
  - docs/
from_plan_steps: [5]
depends_on: [4]
dependency_type: SOFT
acceptance_criteria:
  - "[ ] skills/_shared/scripts/config.ts resolves project config from .buck/config.json merged with gitignored .buck/config.local.json, with safe zero-config GitHub defaults and unit tests."
  - "[ ] skills/_shared/connectors/ defines thin adapter specs for code_host, issue_tracker, and logs (defaulting GitHub to OMP issue:///pr:// with gh CLI fallback; supporting non-GitHub backends via config)."
  - "[ ] b-pr, fix-pr, b-triage, and the merged backlog/issue skill resolve code_host and issue_tracker via the connector layer without duplicating vendor-specific CLI branches in SKILL.md."
  - "[ ] skills/manifest.json connector declarations match actual connector usage and scripts/manifest.test.ts + bun test + bun run guardrails:check pass."
completed_at: null
completed_by: null
---

# Phase 5: Vendor-Neutral Connector Layer

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

Today Buck hardcodes GitHub (`gh` CLI) directly inside `SKILL.md` files and has no abstraction for other trackers or service logs. Borrowing Tommy's `supporting/connectors/` + `config.py` pattern (implemented in TypeScript/Bun to match Buck's stack), this phase adds a thin, zero-config-friendly connector layer for `code_host`, `issue_tracker`, and `logs`.

## Implementation Details

1. **Config reader (`skills/_shared/scripts/config.ts` + tests):**
   - Read `.buck/config.json` (shared, committed) overlaid by `.buck/config.local.json` (personal/secret-free overrides, gitignored).
   - Provide CLI (`bun skills/_shared/scripts/config.ts get <dotted.key>`) and TS helper API with zero-config defaults (`code_host: github`, `issue_tracker: github`, `logs: null`).
2. **Connector adapter docs (`skills/_shared/connectors/`):**
   - `README.md` + `config-keys.md`: contract for auth check (presence-only, never print secrets), operations table, and fail-closed behavior on missing prerequisites.
   - `code-host.md`: operations (`pr-create`, `pr-view`, `pr-comments`, `pr-review`, `branch-diff`) with GitHub adapter (OMP `pr://` + `gh` CLI) and extensible slots (GitLab/Bitbucket).
   - `issue-tracker.md`: operations (`issue-list`, `issue-view`, `issue-create`, `issue-comment`, `issue-label`) with GitHub adapter (OMP `issue://` + `gh` CLI) and local `.context/backlog/` fallback + Linear/Jira adapter hooks.
   - `logs.md`: operations (`errors-since`, `tail`, `query`, `trace-request`) ready as the seam for `/b-logs` (Tommy #4 if approved later).
3. **Wire consuming skills & manifest:**
   - Update `b-pr`, `fix-pr`, `b-triage`, and the merged backlog/issue skill to reference `skills/_shared/connectors/`.
   - Update `skills/manifest.json` (`connectors.required` / `connectors.optional`) and sync `plugins/buck-workflow/`.

## Risks

- **Breaking zero-config GitHub workflows:** Default behavior when `.buck/config.json` does not exist MUST remain GitHub (`issue://`/`pr://` in OMP, `gh` CLI elsewhere) with zero extra setup prompts.
- **Leaking credentials:** Config and auth checks must test env-var presence only and never echo tokens or write secrets to `.buck/config.json`.

## Verification

- `bun test skills/_shared/scripts/config.test.ts scripts/manifest.test.ts scripts/codex-plugin.test.ts`
- `bun test` and `bun run guardrails:check`

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build-hard` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
