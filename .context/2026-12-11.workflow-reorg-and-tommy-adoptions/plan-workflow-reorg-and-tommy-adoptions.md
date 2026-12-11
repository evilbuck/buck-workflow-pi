---
status: active
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [workflow-reorg, skills-taxonomy, tommy-adoptions, omp-first, visual-qa, connectors, voice-filters]
research: []
iterations: [iterate-phase-1-prune-and-move-extras.md, iterate-phase-2-unify-improved-commands.md, iterate-phase-3-consolidate-skill-clusters.md, iterate-phase-3-cycle-2.md, iterate-phase-3-cycle-3.md]
spec: null
memory: [workflow-reorg-phase-1-2026-12-11.md, workflow-reorg-phase-2-2026-12-11.md, workflow-reorg-phase-3-2026-12-11.md]
---
# Plan: Buck Workflow Reorganization & Tommy Product Skills Adoptions

## User Goal

Streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier (Composites vs. Atomics) catalog with a verified `manifest.json`, and adopting the highest-leverage capabilities from Tommy's product skills library (Visual QA, vendor-neutral connectors, voice filters, and adversarial simplicity review) without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

## Active Capability Probe

- **State:** `full`
- **Probe source:** `system available-skills catalog` (`b-build`, `b-review`, `b-save` all resolved)

## Context & Grounding

- **Primary harness:** Oh My Pi (`omp` 19.x) with `sql-memory`, `turn-memory`, Hindsight LTM, `modelRoles`, `issue://`/`pr://` URLs, and `/goal` + `/loop`.
- **OMP empirical usage (`~/.omp/agent/history.db`, 2,762 prompts):**
  - Core daily drivers: `/b-commit-improved` (72x), `/b-pr-improved` (46x), `/b-review` (47x), `/b-build` (41x), `/b-plan` (36x), `/buck-models` (33x), `/skill:fix-pr` (28x), `/b-phase` (27x), `/b-save` (20x), `/b-iterate` (14x), `/b-full-orchestration` (7x).
  - Superseded: `/buck-loop` stopped Oct 29 (replaced by OMP `/goal` + `/b-full-orchestration`); `b-loop` rewrite (0x), `b-kickoff` (0x), `b-save-improved` (0x).
  - Already disabled in `~/.omp/agent/config.yml`: `b-pr-review-2-issues`, `anthropic-svn`, `rails-app`, `run-in-idle-pane`.
- **External research:** `goanna:/home/buckleyrobinson/projects/3rd-party/tommy-employ-product-skills/docs/` (`skills-architecture-report.html`, `buck-workflow-report.html`, `skills-comparison-report.html`).
- **Key constraint:** Harnesses (OMP, Pi, Claude Code, Codex, Antigravity) discover skills at flat depth `skills/<name>/SKILL.md`, and `plugins/buck-workflow/` mirrors skills for Codex (`scripts/codex-plugin.test.ts`). Any taxonomy reorganization must preserve flat discovery paths while introducing a declarative `skills/manifest.json` and an opt-in `extras/` directory outside `skills/`.

## Scope

### In Scope

1. **Prune dead/superseded skills, prompts, and extensions (preserving `sql-memory` & `turn-memory`):**
   - Remove `b-kickoff`, `b-grill-with-docs` (updating all references across docs, skills, `extensions/interactive-model-switch.ts`, and tests), `git-clean-orphans`, `rails-app`, `b-kamal-release` (prompt, command, extension, unwire from `extensions/index.ts`), `llm-wiki-vault`, `run-in-idle-pane`, `pi-rpc`, `anthropic-svn`, `b-present`, `b-loop` + `extensions/buck-loop/`, and `extensions/zai-discount-banner.ts` (+ test, unwire from `extensions/index.ts`).
   - Move `manage-herdr-panes` and `product-tour` into `extras/skills/` (and `extras/prompts/` for `product-tour.md`), outside default `skills/`.
   - Keep `extensions/sql-memory/` and `extensions/turn-memory/` fully intact and decouple any remaining `sql-memory` test/helper references from `extensions/buck-loop/`.
2. **Unify `-improved` commands & Orchestrators:**
   - Route `/b-commit` and `/b-pr` directly to their deterministic extensions when loaded (matching `/b-save`), retiring `prompts/b-save-improved.md`, `prompts/b-commit-improved.md`, and `prompts/b-pr-improved.md` (+ symlinks in `commands/`).
   - Keep 2 orchestrators (`b-full-orchestration`, `b-graph`) + `b-auto-fix` issue wrapper.
3. **Consolidate overlapping skill clusters:**
   - **Code Review (4 → 2):** Keep `b-review` (post-build workflow gate) and unify `code-review`, `code-review-universal`, and `adversarial-review` into one bucketed `code-review` composite with selectable lenses (`universal`, `adversarial`, `release`, `simplicity`).
   - **PR Feedback:** Fold `b-pr-review-2-issues` into `fix-pr` as `--plan-only` (alongside `--issues-only`), removing standalone `b-pr-review-2-issues`.
   - **Outputs / Briefings:** Remove `b-present` (and `scripts/serve-presentations.ts` if exclusively used by `b-present`); keep `b-blueprint`, `plan-synopsis`, `pack-self-contained-html-reports`, `b-recap`, `b-handoff` cleanly scoped.
   - **Planning:** Fold `b-plan-update` into `b-plan` (auto-detect existing plan and update in place); extract shared partials from `b-plan` (702L) and `b-grill` (530L) into `skills/_shared/`.
   - **Intake:** Keep `b-brainstorm` and `b-arch-qa`; merge `b-backlog` + `b-issue-create` into one connector-aware issue/backlog skill.
4. **Two-Tier Skill Architecture (`skills/manifest.json` + `extras/`):**
   - Introduce `skills/manifest.json` classifying every skill as `composite`, `atomic`, or `supporting`, declaring `uses: [...]`, `stage`, `harness_notes`, and `connectors` (required/optional).
   - Add automated manifest validation test (every skill in `skills/` is registered, every `uses` edge resolves, zero orphan prompts/commands, `plugins/buck-workflow/` in sync).
   - Support opt-in `--extras` in `scripts/install.ts` for `extras/skills/`.
5. **Vendor-Neutral Connector Layer (`skills/_shared/connectors/`):**
   - Add thin config reader + 3 starter connectors (`code_host`, `issue_tracker`, `logs`) configured via `.buck/config.json` (or repo-local `.buck/config.local.json`), defaulting GitHub to OMP's `issue://`/`pr://` URLs with `gh` CLI fallback.
   - Wire the merged `b-backlog`/`b-issue-create`, `b-triage`, `b-pr`, and `fix-pr` to resolve tracker/code-host through the connector abstraction.
6. **Adopt Visual QA (`/b-walk-ui` + `/b-qa`):**
   - Port Tommy's `/walk-ui` (objective visual tour + branch-vs-main before/after screenshots/GIFs) and `/qa` (interactive browser pressure-test with Pass / Pass with observations / Fail / Not run verdicts, retry-Fail-twice invariant, filterable HTML QA doc).
   - Integrate with OMP's browser/computer capabilities and `agent-browser` CLI fallback.
   - Wire `/b-qa` verdicts into `b-proof-of-done` as acceptable UI proof, and wire `/b-walk-ui` before/after captures into `/b-pr`.
7. **Adopt Voice Filters (`/teach-me`, `/plain-english`) & Adversarial Simplicity Court (`/review-simplicity`):**
   - Add `teach-me` and `plain-english` as atomic voice skills/partials; wire `teach-me` structure into `/b-pr` body synthesis and `plain-english` into `/b-diagnose` / stakeholder summaries.
   - Add `review-simplicity` (Challenger vs. Defender vs. Judge debate: *"does something in the app already do this? Cuts mechanisms, never requirements"*) as an atomic skill and as the `simplicity` lens inside the unified `code-review` composite.

### Out of Scope / Deferred

- **Tommy #4 (`/review-logs` + `/add-console-logs`):** Gated on user exploration/confirmation after reviewing how they work (see plan reply & Wave 2 gate below). The `logs` connector interface is prepared in the connector phase so adding `/b-logs` later is a drop-in.
- **Tommy #5 (User-Quoted Feature Rules, 10-Item Readiness & `/product-handoff` Hold Gate):** Backlogged to `.context/backlog/items/tommy-feature-rules-readiness-handoff.md` pending evaluation of how strict readiness fits Buck's ad-hoc workflow.
- **Video QA (`/analyze-video`, `/qa-video`) & PM top-of-funnel (`/create-strategy`, `/estimate`):** Deferred to a future wave after Visual QA + Connectors land.
- **Preserved unchanged:** `extensions/sql-memory/`, `extensions/turn-memory/`, `extensions/workflow-state/`, `extensions/buck-models/`, `extensions/token-attribution/`, `b-guardrails-check`, `b-init-guardrails`, `b-save`, `b-proof-of-done`, `scripts/install.ts` multi-harness symlink core.

## Suggested Execution Tracks (Phased Breakdown)

Because this work touches >80 files across `skills/`, `prompts/`, `commands/`, `extensions/`, `plugins/buck-workflow/`, `scripts/`, and `docs/`, it should be split into **7 sequential/verifiable phases** via `/skill:b-phase`:

### Track 1: Prune Dead Weight & Moves (`extras/`)
- Delete `b-kickoff`, `zai-discount-banner`, `b-grill-with-docs`, `git-clean-orphans`, `rails-app`, `b-kamal-release`, `llm-wiki-vault`, `run-in-idle-pane`, `pi-rpc`, `anthropic-svn`, `b-present`.
- Remove `b-loop` + `extensions/buck-loop/` while verifying `extensions/sql-memory/` and `extensions/turn-memory/` have zero broken imports and all their tests pass.
- Move `manage-herdr-panes` and `product-tour` to `extras/skills/` (and `extras/prompts/product-tour.md`).
- Update all references in `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `docs/`, `extensions/index.ts`, `extensions/interactive-model-switch.ts`, `extensions/git-exec.ts`, `plugins/buck-workflow/`, and tests.

### Track 2: Unify `-improved` Commands & Orchestrator Surface
- Make `/b-commit` and `/b-pr` transparently invoke `extensions/b-commit-improved/` and `extensions/b-pr-improved/` when loaded (matching `/b-save`), falling back to `skills/git-commit/` and `skills/b-pr/` on non-extension harnesses.
- Remove duplicate `prompts/b-save-improved.md`, `prompts/b-commit-improved.md`, `prompts/b-pr-improved.md` (+ `commands/` symlinks) and update docs/tests.

### Track 3: Consolidate Overlapping Skill Clusters
- **Code Review:** Consolidate `code-review`, `code-review-universal`, and `adversarial-review` into unified `skills/code-review/` with bucketed lenses (`universal`, `adversarial`, `release`, plus placeholder slot for `simplicity`).
- **PR Feedback:** Add `--plan-only` mode to `skills/fix-pr/` covering `b-pr-review-2-issues` behavior; remove standalone `b-pr-review-2-issues`.
- **Planning:** Fold `b-plan-update` into `skills/b-plan/`; extract shared boilerplate from `b-plan` and `b-grill` into `skills/_shared/`.
- **Intake:** Merge `b-backlog` + `b-issue-create` into one unified skill supporting local `.context/backlog/` and external tracker filing.

### Track 4: Two-Tier Taxonomy (`skills/manifest.json`) & Installer `--extras`
- Create `skills/manifest.json` declaring every skill's `kind` (`composite` | `atomic` | `supporting`), `stage`, `uses` edges, and `connectors`.
- Add `scripts/manifest.test.ts` validating 1:1 parity between `skills/`, `skills/manifest.json`, `prompts/`/`commands/`, and `plugins/buck-workflow/`.
- Add optional `--extras` flag to `scripts/install.ts` (preserving default non-extras install and `--verify`).

### Track 5: Vendor-Neutral Connector Layer (`skills/_shared/connectors/`)
- Build `skills/_shared/connectors/` with config schema + reader (`code_host`, `issue_tracker`, `logs`) and default GitHub adapter (`issue://`/`pr://` in OMP, `gh` CLI fallback).
- Wire `b-pr`, `fix-pr`, `b-triage`, and the merged backlog/issue skill to use the connector layer.
- Keep `logs` connector ready as the seam for `/b-logs` if Track 4-explore (#4) is approved.

### Track 6: Voice Filters (`/teach-me`, `/plain-english`) & Simplicity Court (`/review-simplicity`)
- Add `skills/teach-me/` and `skills/plain-english/` as atomic skills (+ reusable partials in `skills/_shared/`).
- Wire `teach-me` structure into `/b-pr` PR body synthesis and `plain-english` into `/b-diagnose` summaries.
- Add `skills/review-simplicity/` (Challenger vs. Defender vs. Judge debate) and wire it as the `simplicity` lens in the unified `code-review` composite.

### Track 7: Live Visual QA (`/b-walk-ui` & `/b-qa`)
- Port Tommy's `supporting/ui/` browser capture harness (adapted for OMP browser tools + `agent-browser` CLI fallback) into `skills/_shared/ui/`.
- Add `skills/b-walk-ui/` (non-judgmental tour & branch-vs-main diff screenshots/GIFs) and `skills/b-qa/` (Pass / Obs / Fail / Not run verdicts, retry-Fail-twice invariant, filterable HTML QA report).
- Wire `/b-qa` verdicts into `skills/b-proof-of-done/SKILL.md` as first-class UI proof, and wire `/b-walk-ui --changes --light` into `/b-pr` for optional before/after screenshots.

### Optional Gated Track (Pending User Decision on Tommy #4)
- **Production Logs (`/b-logs`) & Temporary Console Tracing (`/b-console-trace`):** Only execute after user reviews the explanation and approves adoption.

## Affected Files (High-Level)

- **Extensions:** `extensions/index.ts`, `extensions/index.test.ts`, `extensions/interactive-model-switch.ts`, `extensions/git-exec.ts`, `extensions/extension-activity.test.ts`, `extensions/zai-discount-banner.*` (delete), `extensions/b-kamal-release/` (delete), `extensions/buck-loop/` (delete), `extensions/b-commit-improved/`, `extensions/b-pr-improved/`.
- **Skills (delete/move/merge):** `skills/rails-app/`, `skills/llm-wiki-vault/`, `skills/run-in-idle-pane/`, `skills/pi-rpc/`, `skills/anthropic-svn/`, `skills/b-present/`, `skills/b-loop/`, `skills/b-pr-review-2-issues/`, `skills/b-plan-update/`, `skills/code-review-universal/`, `skills/adversarial-review/`, `skills/b-backlog/`, `skills/b-issue-create/`, `skills/manage-herdr-panes/` → `extras/skills/`, `skills/product-tour/` → `extras/skills/`.
- **Skills (new/updated):** `skills/manifest.json`, `skills/_shared/connectors/*`, `skills/_shared/ui/*`, `skills/code-review/`, `skills/fix-pr/`, `skills/b-plan/`, `skills/b-grill/`, `skills/b-pr/`, `skills/b-proof-of-done/`, `skills/teach-me/`, `skills/plain-english/`, `skills/review-simplicity/`, `skills/b-walk-ui/`, `skills/b-qa/`.
- **Prompts & Commands:** `prompts/*.md` and `commands/*.md` symlinks for every added/removed/unified command.
- **Packaging, Plugins & Docs:** `plugins/buck-workflow/`, `scripts/install.ts`, `scripts/codex-plugin.test.ts`, `scripts/manifest.test.ts` (new), `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `docs/buck-workflow.md`, `docs/oh-my-pi.md`, `docs/extension-loading.md`.

## Acceptance Criteria

1. Every requested removal (`b-kickoff`, `zai-discount-banner`, `b-grill-with-docs`, `git-clean-orphans`, `rails-app`, `b-kamal-release`, `llm-wiki-vault`, `run-in-idle-pane`, `pi-rpc`, `anthropic-svn`, `b-present`, `b-loop`, `extensions/buck-loop/`) is gone with zero dangling references in active docs, skills, prompts, extensions, or `plugins/buck-workflow/`.
2. `extensions/sql-memory/` and `extensions/turn-memory/` remain intact and all their unit tests pass.
3. `manage-herdr-panes` and `product-tour` live under `extras/skills/` and are excluded from default `skills/` installs unless `--extras` is passed.
4. `/b-commit`, `/b-pr`, and `/b-save` each expose a single command that runs the deterministic extension when loaded and degrades cleanly to the portable skill otherwise.
5. `code-review`, `fix-pr`, `b-plan`, and merged backlog/issue skills each cover the consolidated behaviors with passing tests.
6. `skills/manifest.json` validates 100% of skills, `uses` edges, and connector declarations via automated test.
7. `skills/_shared/connectors/` supports `code_host`, `issue_tracker`, and `logs` with zero vendor CLI syntax hardcoded in consuming `SKILL.md` files.
8. `teach-me`, `plain-english`, `review-simplicity`, `b-walk-ui`, and `b-qa` are installed, manifest-registered, and wired into `/b-pr`, `code-review`, `b-diagnose`, and `b-proof-of-done`.
9. `bun run test`, `bun run guardrails:check`, `scripts/codex-plugin.test.ts`, and `bun scripts/install.ts --verify` all pass.

## Verification

- `bun run test` (full unit & conformance suite, specifically verifying `extensions/sql-memory/`, `extensions/turn-memory/`, `extensions/index.test.ts`, `scripts/codex-plugin.test.ts`, and new `scripts/manifest.test.ts`). Use the latest stable Bun configured in `mise.toml` and CI.
- `bun run guardrails:check` (unit tests, lint, coverage ratchet, complexity gate).
- `rg` sweep across `skills/`, `prompts/`, `commands/`, `extensions/`, `docs/`, `AGENTS.md`, and `plugins/buck-workflow/` confirming zero broken references to removed commands/skills.
- `bun scripts/install.ts --dry-run` and `--verify` confirming clean symlink resolution.
- Smoke run of `/b-walk-ui` and `/b-qa` against a local test page to verify screenshot capture and HTML verdict output.

## Material Risks & Mitigations

| Risk | Impact | Mitigation / Recovery Validation |
|---|---|---|
| Removing `extensions/buck-loop/` breaks `extensions/sql-memory/` or shared helpers (`state_machine`, `typed-output`) | Breaks OMP SQL saves or `code-review-iteration` / `buck-models` | Audit imports before deletion; keep `sql-memory`, `state_machine`, `typed-output`, `turn-memory`; run `bun run test` after Track 1. |
| Removing `-improved` prompts breaks user muscle memory (`/b-commit-improved`, `/b-pr-improved`) | Friction in daily OMP workflow | Ensure `/b-commit` and `/b-pr` hit the exact same deterministic extension code paths; document the unified names in release notes/changelog. |
| `plugins/buck-workflow/` Codex mirror drifts from `skills/` | Fails `scripts/codex-plugin.test.ts` and Codex installs | Update plugin mirror in every track that touches `skills/` and gate on `scripts/codex-plugin.test.ts`. |
| `b-walk-ui` / `b-qa` browser tooling diverges across harnesses (OMP vs Claude vs Pi) | Visual QA fails outside one harness | Keep browser adapter thin in `skills/_shared/ui/` with explicit OMP-native vs `agent-browser` CLI fallback and clear preflight check. |
| Dirty working tree on `feat/show-the-proof` (currently behind origin by 15 commits with 5 modified files) | Merge conflicts or accidental commits | Start execution from a clean branch/worktree after settling or stashing current `feat/show-the-proof` edits. |

## Decision Closure

- **Selected course:** Execute the cleanup, consolidation, two-tier manifest, connector layer, voice/simplicity adoptions, and Visual QA across 7 bounded phases (phased via `/skill:b-phase`), while preserving `sql-memory` and `turn-memory` for OMP.
- **Excluded scope:** Tommy #5 (Feature Rules / 10-Item Readiness / Product Handoff Hold Gate) is backlogged to `.context/backlog/items/tommy-feature-rules-readiness-handoff.md`; Tommy #4 (`/b-logs` + `/b-console-trace`) is gated pending user exploration; Video QA and PM strategy/sizing are deferred to a future wave.
- **Bounded next action:** Run `/skill:b-phase` on this plan to generate sequential phase files, and confirm whether to include Tommy #4 (`/b-logs` + `/b-console-trace`) after reviewing the plain-English walkthrough.

## Phasing Recommendation

This plan touches >80 files across extensions, skills, prompts, installers, and docs, and spans multiple architectural layers. **Run `/skill:b-phase`** to break it into sequential OMP-ready execution phases with dependency analysis, per-phase model hints, and resume-safe execution instructions.

## Revision Log

- 2026-12-11 — Corrected all seven phases to use the manifest test dispatcher and latest stable Bun. Full suite and required guardrails remain mandatory.
