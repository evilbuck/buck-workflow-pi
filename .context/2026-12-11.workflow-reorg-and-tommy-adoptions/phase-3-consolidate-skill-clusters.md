---
status: completed
phase: 3
order: 3
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: hard
model_hint: strongest reasoning model
buck_hint: /b-build-hard
goal: "Consolidate overlapping code review, PR feedback, planning, and backlog/issue skills without losing existing invariants or test coverage."
files:
  - skills/code-review/
  - skills/code-review-universal/
  - skills/adversarial-review/
  - skills/fix-pr/
  - skills/b-pr-review-2-issues/
  - skills/b-plan/
  - skills/b-plan-update/
  - skills/b-grill/
  - skills/b-backlog/
  - skills/b-issue-create/
  - skills/_shared/
  - prompts/
  - commands/
  - plugins/buck-workflow/
  - scripts/codex-plugin.test.ts
  - AGENTS.md
  - README.md
  - docs/
  - GLOBAL_OR_PROJECT-AGENTS.md
  - agent-install_instructions.md
  - extensions/code-review-iteration/index.ts
  - extensions/code-review-iteration/__tests__/wire.test.ts
  - extensions/fix-pr-feedback/__tests__/index.test.ts
  - skills/b-eval-upstream-prs/
  - skills/b-full-orchestration/
  - skills/b-init-tracker/
  - skills/b-review/
  - skills/b-triage/
from_plan_steps: [3]
depends_on: [1]
dependency_type: HARD
acceptance_criteria:
  - "[x] skills/code-review/ is a unified bucketed PR review composite supporting universal (23-stack), adversarial, and release lenses (plus a clean slot for simplicity in Phase 6); standalone code-review-universal and adversarial-review skills/prompts are removed."
  - "[x] skills/fix-pr/ supports --plan-only (absorbing b-pr-review-2-issues) alongside --issues-only; standalone b-pr-review-2-issues is removed."
  - "[x] skills/b-plan/ auto-detects and updates an existing plan in place (absorbing b-plan-update); shared boilerplate from b-plan and b-grill is extracted to skills/_shared/; standalone b-plan-update is removed."
  - "[x] b-backlog and b-issue-create are merged into one unified skill handling both local .context/backlog/ items and external tracker issues; b-brainstorm and b-arch-qa remain distinct and intact."
  - "[x] plugins/buck-workflow/ is synced, and bun run test + bun run guardrails:check + scripts/codex-plugin.test.ts pass."
completed_at: 2026-12-11
completed_by: b-full-orchestration
---

# Phase 3: Consolidate Overlapping Skill Clusters

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

This phase eliminates the biggest source of skill-selection friction: four overlapping code-review skills, duplicate PR-feedback handlers, separate plan vs plan-update skills, and split backlog/issue creation.

## Implementation Details

1. **Code Review (4 → 2):**
   - Keep `skills/b-review/` strictly as the post-build workflow gate (`b-build` → `b-review` → `b-save`).
   - Refactor `skills/code-review/` into a bucketed PR-review composite with selectable lenses/modes:
     - `--mode=universal` (migrates 23-stack reference guides & atomic inline review from `skills/code-review-universal/`)
     - `--mode=adversarial` (migrates prove-it-fails hostile review protocol from `skills/adversarial-review/`)
     - `--mode=release` (existing release PR fan-out + `extensions/code-review-iteration` loop)
     - Reserve `--mode=simplicity` slot for Phase 6 (`review-simplicity`).
   - Remove standalone `skills/code-review-universal/`, `skills/adversarial-review/`, and their `prompts/`/`commands/` wrappers.
2. **PR Feedback (`fix-pr` + `b-pr-review-2-issues`):**
   - Add `--plan-only` mode to `skills/fix-pr/SKILL.md` that classifies and groups PR comments into a Buck plan artifact (preserving `b-pr-review-2-issues` behavior without mutating the branch).
   - Remove `skills/b-pr-review-2-issues/`, `prompts/b-pr-review-2-issues.md`, and `commands/b-pr-review-2-issues.md`.
3. **Planning (`b-plan` + `b-plan-update`, trim `b-plan` & `b-grill`):**
   - Fold `b-plan-update`'s in-place revision, implicit-removal warning, and revision-log rules into `skills/b-plan/SKILL.md` (triggered when an active `plan-*.md` already exists in the subject).
   - Extract shared boilerplate (e.g., capability probe, installation/repair handoff table) from `b-plan` and `b-grill` into `skills/_shared/` partials to reduce prompt bloat.
   - Remove `skills/b-plan-update/`, `prompts/b-plan-update.md`, and `commands/b-plan-update.md`.
4. **Intake & Backlog (`b-backlog` + `b-issue-create`):**
   - Keep `skills/b-brainstorm/` and `skills/b-arch-qa/` untouched and clearly bounded.
   - Merge `skills/b-backlog/` and `skills/b-issue-create/` into one unified skill (`skills/b-issue/` or `skills/b-backlog/` with `--local` / `--issue` targets) supporting both `.context/backlog/` registration and AFK external issue creation (designed to plug into Phase 5's `issue_tracker` connector).
5. **Sync mirror, prompts, commands, docs & tests:**
   - Update `plugins/buck-workflow/`, `scripts/codex-plugin.test.ts`, `AGENTS.md`, `README.md`, and `docs/buck-workflow.md`.

## Risks

- **Losing tested scripts or language reference files during merges:** Move reference directories (e.g., `code-review-universal`'s language guides and scripts) intact under `skills/code-review/references/` and update all relative paths before deleting old folders.
- **Breaking downstream skill references (`b-full-orchestration`, `b-review`, `b-triage`):** Run an `rg` sweep for every retired skill name before concluding the phase.

## Verification

- `rg` sweep confirming zero dangling references to `code-review-universal`, `adversarial-review`, `b-pr-review-2-issues`, `b-plan-update`, and the retired backlog/issue name.
- `bun run test` (including `scripts/codex-plugin.test.ts` and all skill script tests).
- `bun run guardrails:check`.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build-hard` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.


## Acceptance evidence

- Native Jev revision `71ad60fd-8002-4a25-96f1-f8d33e8bfe47` recorded all five scores at or above 0.70.
- Final review `6cfe7e79-eb42-402d-836a-e2307f611abc` independently verified all current source bytes at `869f9107a9668760ee95af419daba63944a59d8272de5c5792f24c3e43d1671c`.
