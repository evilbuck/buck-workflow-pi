---
status: completed
phase: 2
order: 2
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: medium
model_hint: capable general model
buck_hint: /b-build
goal: "Unify /b-commit, /b-pr, and /b-save so each verb has one command that transparently runs its deterministic extension when loaded, and document the 2-orchestrator surface."
files:
  - extensions/b-commit-improved/
  - extensions/b-pr-improved/
  - extensions/b-save/
  - extensions/index.ts
  - extensions/index.test.ts
  - prompts/b-commit.md
  - prompts/b-commit-improved.md
  - prompts/b-pr.md
  - prompts/b-pr-improved.md
  - prompts/b-save.md
  - prompts/b-save-improved.md
  - commands/
  - skills/git-commit/
  - skills/b-pr/
  - skills/b-save/
  - AGENTS.md
  - README.md
  - docs/
from_plan_steps: [2]
depends_on: [1]
dependency_type: HARD
acceptance_criteria:
  - "[x] Under Pi/OMP with extensions loaded, /b-commit runs the deterministic commit extension and /b-pr runs the deterministic PR extension directly (matching /b-save)."
  - "[x] On harnesses without extensions (Claude Code, Codex, Antigravity), /b-commit and /b-pr fall back cleanly to skills/git-commit/SKILL.md and skills/b-pr/SKILL.md."
  - "[x] prompts/b-save-improved.md, prompts/b-commit-improved.md, prompts/b-pr-improved.md and their commands/ symlinks are removed with all docs/tests updated."
  - "[x] Orchestrator documentation reflects the 2-orchestrator model (b-full-orchestration, b-graph) + b-auto-fix issue wrapper."
  - "[x] bun run test and bun run guardrails:check pass."
completed_at: "2026-12-11"
completed_by: b-full-orchestration
iterations: [iterate-phase-2-unify-improved-commands.md]
---
# Phase 2: Unify `-improved` Commands & Orchestrators

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

Today `/b-save` already intercepts the deterministic extension transparently, whereas `/b-commit` vs `/b-commit-improved` and `/b-pr` vs `/b-pr-improved` force users to carry two commands per verb. This phase unifies all three under single canonical commands.

## Implementation Details

1. **Register `/b-commit` and `/b-pr` directly in their extensions:**
   - Update `extensions/b-commit-improved/index.ts` so it registers `/b-commit` (matching how `extensions/b-save/index.ts` registers `/b-save`).
   - Update `extensions/b-pr-improved/index.ts` so it registers `/b-pr`.
   - Verify no command-name collision with prompt loading in Pi/OMP (`extensions/index.test.ts`).
2. **Retire duplicate `-improved` prompts & command symlinks:**
   - Remove `prompts/b-save-improved.md`, `prompts/b-commit-improved.md`, `prompts/b-pr-improved.md` and their `commands/` symlinks.
   - Update `prompts/b-commit.md`, `prompts/b-pr.md`, and `prompts/b-save.md` to clearly note: runs deterministic extension on Pi/OMP when loaded; falls back to the portable skill otherwise.
3. **Update docs & orchestrator overview:**
   - Update `AGENTS.md`, `README.md`, `docs/buck-workflow.md`, `docs/oh-my-pi.md`, `docs/extension-loading.md`, and `skills/git-commit/SKILL.md` / `skills/b-pr/SKILL.md` / `skills/b-save/SKILL.md` to reference `/b-commit`, `/b-pr`, `/b-save`.
   - Document the clean orchestrator roster: `b-full-orchestration` (linear plan/phase driver), `b-graph` (parallel DAG), and `b-auto-fix` (single-issue AFK wrapper).

## Risks

- **OMP command precedence / muscle memory:** Verify that OMP dispatches `/b-commit` and `/b-pr` to the extension handler (not the markdown prompt) when extensions are loaded, matching `/b-save`'s existing tested behavior.

## Verification

- `bun --bun vitest run extensions/b-commit-improved/ extensions/b-pr-improved/ extensions/b-save/ extensions/index.test.ts`
- `bun run test`
- `bun run guardrails:check`

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
