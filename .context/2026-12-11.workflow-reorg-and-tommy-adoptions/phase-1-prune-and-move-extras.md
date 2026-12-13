---
status: completed
phase: 1
order: 1
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: medium
model_hint: capable general model
buck_hint: /b-build
goal: "Remove dead/superseded skills, prompts, and extensions, move opt-in utilities to extras/, and clean all dangling references while preserving sql-memory and turn-memory."
files:
  - extensions/index.ts
  - extensions/index.test.ts
  - extensions/interactive-model-switch.ts
  - extensions/git-exec.ts
  - extensions/extension-activity.test.ts
  - extensions/zai-discount-banner.ts
  - extensions/zai-discount-banner.test.ts
  - extensions/b-kamal-release/
  - extensions/buck-loop/
  - prompts/
  - commands/
  - skills/
  - extras/
  - plugins/buck-workflow/
  - scripts/codex-plugin.test.ts
  - AGENTS.md
  - GLOBAL_OR_PROJECT-AGENTS.md
  - README.md
  - docs/
  - .github/workflows/test.yml
  - ANTHROPIC_DENOISE_SYSTEM_PROMPT.md
  - CONTEXT.md
  - agent-install_instructions.md
  - extensions/sql-save-adapters.test.ts
  - extensions/sql-save-guards.test.ts
  - extensions/sql-save-store.test.ts
  - extensions/sql-save.test.ts
  - extensions/sql-save.ts
  - extensions/state_machine/examples/transmission.ts
  - extensions/workflow-state/confined-fs.test.ts
  - mise.toml
  - scripts/serve-presentations.ts
  - site/index.html
from_plan_steps: [1]
depends_on: []
dependency_type: NONE
acceptance_criteria:
  - "[x] All 12 targeted items (b-kickoff, zai-discount-banner, b-grill-with-docs, git-clean-orphans, rails-app, b-kamal-release, llm-wiki-vault, run-in-idle-pane, pi-rpc, anthropic-svn, b-present, b-loop + extensions/buck-loop/) are removed with zero dangling references in active skills, prompts, commands, extensions, docs, or plugins/buck-workflow/."
  - "[x] manage-herdr-panes and product-tour are moved to extras/skills/ (and extras/prompts/product-tour.md) and removed from default skills/, prompts/, commands/, and plugins/buck-workflow/."
  - "[x] extensions/sql-memory/ and extensions/turn-memory/ remain intact with zero broken imports and all their unit tests pass."
  - "[x] bun run test, bun run guardrails:check, and scripts/codex-plugin.test.ts pass on the latest stable Bun."
completed_at: 2026-12-11
completed_by: b-full-orchestration
---

# Phase 1: Prune Dead Weight & Move Extras

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

This phase establishes a clean baseline by deleting dead/superseded artifacts, moving opt-in personal utilities into `extras/`, and scrubbing every dangling reference so subsequent consolidation and adoption phases work against an uncluttered repo.

## Implementation Details

1. **Delete dead/superseded prompts & command symlinks:**
   - `prompts/b-kickoff.md` + `commands/b-kickoff.md`
   - `prompts/b-grill-with-docs.md` + `commands/b-grill-with-docs.md`
   - `prompts/git-clean-orphans.md` + `commands/git-clean-orphans.md`
   - `prompts/b-kamal-release.md` + `commands/b-kamal-release.md`
   - `prompts/b-present.md` + `commands/b-present.md`
   - `prompts/b-loop.md` + `commands/b-loop.md`
2. **Delete dead/superseded skills:**
   - `skills/rails-app/`
   - `skills/llm-wiki-vault/`
   - `skills/run-in-idle-pane/`
   - `skills/pi-rpc/`
   - `skills/anthropic-svn/` (also check `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md` if orphaned)
   - `skills/b-present/` (and `scripts/serve-presentations.ts` if exclusively used by `b-present`)
   - `skills/b-loop/`
3. **Delete dead/superseded extensions & unwire from `extensions/index.ts`:**
   - `extensions/zai-discount-banner.ts` + `extensions/zai-discount-banner.test.ts` (unwire `wireZaiDiscountBanner` from `extensions/index.ts`)
   - `extensions/b-kamal-release/` (unwire `wireKamalRelease` from `extensions/index.ts`; remove `b-kamal-release` refs from `extensions/git-exec.ts` and `extensions/extension-activity.test.ts`)
   - `extensions/buck-loop/` (verify `extensions/sql-memory/`, `extensions/turn-memory/`, `extensions/state_machine/`, and `extensions/typed-output/` have zero broken imports!)
4. **Move opt-in utilities to `extras/`:**
   - Move `skills/manage-herdr-panes/` → `extras/skills/manage-herdr-panes/`
   - Move `skills/product-tour/` → `extras/skills/product-tour/` and `prompts/product-tour.md` → `extras/prompts/product-tour.md` (remove `commands/product-tour.md`)
5. **Update all references across repo & plugin mirror:**
   - Replace `b-grill-with-docs` references with `b-grill` / `/b-grill-me` in `docs/`, `skills/`, `extensions/interactive-model-switch.ts`, and tests.
   - Remove references to deleted/moved items from `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `docs/buck-workflow.md`, `docs/oh-my-pi.md`, `docs/extension-loading.md`, `extensions/interactive-model-switch.ts`, `extensions/index.test.ts`, and `scripts/codex-plugin.test.ts`.
   - Sync `plugins/buck-workflow/` to remove the deleted/moved skills.

## Risks

- **Breaking `extensions/sql-memory/` or shared helpers when removing `extensions/buck-loop/`:** Audit all imports before deleting `extensions/buck-loop/` and run `bun --bun vitest run extensions/sql-memory/ extensions/turn-memory/`.
- **Codex plugin mirror drift:** `scripts/codex-plugin.test.ts` will fail if `plugins/buck-workflow/` still lists removed skills; update both in the same phase.

## Verification

- `rg` sweep across `skills/`, `prompts/`, `commands/`, `extensions/`, `docs/`, `AGENTS.md`, `plugins/buck-workflow/` for all 12 removed names (historical `.context/` archives excluded).
- `bun --bun vitest run extensions/sql-memory/ extensions/turn-memory/ extensions/index.test.ts scripts/codex-plugin.test.ts`
- `bun run test`
- `bun run guardrails:check`

## Acceptance evidence

- Removal: current-path and case-insensitive reference sweeps found no removed surfaces or dangling active references. Historical records, reserved compatibility strings and protected tests remain.
- Extras: both skill destinations and the product-tour prompt verified; former default paths absent. Isolated installer verification passed (347 links; neither extra installed).
- Protected memory extensions: byte-identical to the baseline. Focused Vitest returned 183 passes with one optional PostgreSQL integration test skipped.
- Bun 1.4.5 from mise, including subprocesses: full test dispatcher passed (1,622 Vitest, 62 bundled, 102 Bun; SQLite smoke); required guardrails passed (85.5% vs unchanged 84%); Codex parity 7/7 after the final docs edits.

Native TypeSafe Jev 1.14.0 P(yes), in criterion order: 0.87, 0.96, 0.96, 0.97 (threshold 0.70; evidence revision `437c8665-0784-48e0-9c39-7deb37fe6b07`). Current review: `5d872eea-afd2-43b4-af27-cd81e469284f`; source fingerprint: `bba81944a64bdb41de36ac39ec69320382c4cf9d797da482a74e7d4a09b2cdaa`.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
