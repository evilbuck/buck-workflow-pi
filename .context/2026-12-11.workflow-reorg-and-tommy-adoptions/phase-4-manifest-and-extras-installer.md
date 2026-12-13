---
status: completed
phase: 4
order: 4
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: medium
model_hint: capable general model
buck_hint: /b-build
goal: "Introduce Tommy's two-tier (composite/atomic/supporting) manifest.json with automated parity tests and add opt-in --extras support to scripts/install.ts."
files:
  - skills/manifest.json
  - scripts/manifest.test.ts
  - scripts/install.ts
  - scripts/install.test.ts
  - scripts/codex-plugin.test.ts
  - package.json
  - tsconfig.json
  - plugins/buck-workflow/skills/skill-explainer/scripts/render.py
  - AGENTS.md
  - README.md
  - docs/
from_plan_steps: [4]
depends_on: [2, 3]
dependency_type: HARD
acceptance_criteria:
  - "[x] skills/manifest.json classifies every directory under skills/ as composite, atomic, or supporting, with stage, uses edges, prompt/command surface, and required/optional connectors."
  - "[x] scripts/manifest.test.ts fails if any skill is unregistered, any uses edge points to a missing skill, any prompt/command points to a missing skill, or plugins/buck-workflow/ is out of sync."
  - "[x] scripts/install.ts supports an opt-in --extras flag that links extras/skills/ (and leaves extras/ excluded on default install); --verify passes."
  - "[x] bun run test and bun run guardrails:check pass."
completed_at: 2026-12-11
completed_by: b-full-orchestration
---

# Phase 4: Two-Tier Manifest & Installer `--extras`

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

Harnesses (OMP, Pi, Claude Code, Codex, Antigravity) discover skills at flat depth `skills/<name>/SKILL.md`, so nested directories would break discovery. This phase adopts Tommy's two-tier Composites/Atomics/Supporting model via a verified `skills/manifest.json` while keeping flat discovery paths and adding opt-in `--extras` support to the installer.

## Implementation Details

1. **Create `skills/manifest.json`:**
   - Schema per entry: `id`, `kind` (`composite` | `atomic` | `supporting`), `stage` (`intake` | `plan` | `build` | `verify` | `git` | `docs` | `ops` | `voice`), `uses: string[]`, `has_prompt: boolean`, `connectors: { required: string[], optional: string[] }`.
   - Register every remaining skill in `skills/` (including `_shared` as `supporting`) and list `extras/skills/` under a separate `extras` array.
2. **Add `scripts/manifest.test.ts`:**
   - Assert 1:1 parity between `skills/*/SKILL.md` and `skills/manifest.json`.
   - Assert every `uses` target exists in `skills/manifest.json` and contains no self-cycles.
   - Assert every `prompts/*.md` has a matching symlink in `commands/*.md` and points to a valid skill or registered extension command.
   - Assert `extras/skills/` entries are not duplicated in `skills/`.
3. **Update `scripts/install.ts` (and its tests):**
   - Add `--extras` CLI flag that optionally installs `extras/skills/` alongside `skills/` (default install excludes `extras/`).
   - Keep `--dry-run` and `--verify` behavior intact and covered by tests.
4. **Update docs:**
   - Document the Composite vs. Atomic taxonomy, `skills/manifest.json`, and `--extras` in `AGENTS.md` and `README.md`.

## Risks

- **Over-constraining future skill additions:** Keep the manifest schema small and human-editable so adding a skill takes ~5 lines of JSON, and make `scripts/manifest.test.ts` print exact missing/extra IDs on failure.

## Verification

- `bun --bun vitest run scripts/manifest.test.ts scripts/install.test.ts scripts/codex-plugin.test.ts`
- `bun scripts/install.ts --dry-run` and `bun scripts/install.ts --dry-run --extras`
- `bun scripts/install.ts --verify`
- `bun run test` and `bun run guardrails:check`

## Acceptance evidence

- [Native acceptance scores](acceptance-phase-4.json) and [final review](review-phase-4-final.md) bind this phase to source fingerprint `3b3c36625b40822ed88887f19ba9bda08f7c012d7d07997c8648f8a66372a5a9`.
- Full suite, required guardrails, and isolated checkout and packaged installer verification passed on Bun 1.4.5.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
