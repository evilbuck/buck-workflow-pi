---
status: completed
date: 2026-12-11
updated: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [review, iteration]
informs: []
addresses: phase-1-prune-and-move-extras.md
completed: 2026-12-11
from_review: b-review
recommended_workflow: none
---

# Iteration: phase-1-prune-and-move-extras

## Source
- Reviewed after: `/b-build`
- Plan: `plan-workflow-reorg-and-tommy-adoptions.md`
- Phase: `phase-1-prune-and-move-extras.md`
- Review report: `review-phase-1.md`

## Critical Issues

### 1. Restore the 4 pure `sql-save` unit, guard, store, and adapter test suites
- **File**: `extensions/sql-save.ts`
- **Problem**: Relocating `extensions/buck-loop/sql-save.ts` to `extensions/sql-save.ts` preserved the 395-line live module (still dynamically loaded by `skills/b-save/scripts/save-apply.ts` and `plugins/buck-workflow/skills/b-save/scripts/save-apply.ts`), but deleting `extensions/buck-loop/` also deleted four pure `sql-save` test files totaling 507 lines that had zero `buck-loop` imports: `extensions/buck-loop/__tests__/sql-save.test.ts` (133L), `sql-save-guards.test.ts` (56L), `sql-save-store.test.ts` (83L), and `sql-save-adapters.test.ts` (235L). This drops direct regression coverage for git remote credential redaction, path-traversal refusal on `subject`, 8-field durable receipt readback verification, local `completed: true` forgery rejection, fact tamper detection (`facts changed`), predecessor supersession preserving typed links, and `save-apply` multi-adapter repair (`repo-files`, `external-files`, `sqlite`, `postgres`). Dropping live-module tests violates `rules.md` §2 and §5. (The 5th deleted test file, `sql-save-client.test.ts`, imported `handleLoop` and legitimately stays deleted.)
- **Proposed fix**: Restore `sql-save.test.ts`, `sql-save-guards.test.ts`, `sql-save-store.test.ts`, and `sql-save-adapters.test.ts` from `a4628bca55f3e42b81b8148354f5555bad564cec` under `extensions/__tests__/` (or `extensions/sql-save*.test.ts`), update their relative import paths from `../sql-save.js` and `../../../skills/...` to match the new location, and verify all four suites pass under `bun --bun vitest run`.

### 2. Remove test-only production wrapper `extensions/workflow-state/child-tools.ts` and exercise confinement APIs directly in tests
- **File**: `extensions/workflow-state/child-tools.ts`, `extensions/workflow-state/confined-fs.test.ts`, `docs/howto/install-bubblewrap-for-restricted-stages.md`
- **Problem**: `extensions/workflow-state/child-tools.ts:51` (`restrictedChildTools`) has zero production callers anywhere in the repository after retiring `/buck-loop` — all five references are in `extensions/workflow-state/confined-fs.test.ts:72, 124, 175, 212, 223`. `extensions/workflow-state/index.ts:85-87` wires only `workflowStateTool` into `extensions/index.ts`; neither `confinedFileTools` (`confined-fs.ts`) nor `workflowExecutionTool` (`execution.ts`) is wired into any live command or native orchestration (`b-full-orchestration` dispatches harness `task` subagents and does not inherit this isolation). Adding a test-only wrapper in production code (`child-tools.ts`) with JSDoc claiming active nested-session confinement — and rewording `docs/howto/install-bubblewrap-for-restricted-stages.md:3` to say `"Restricted child stages run through workflow_exec"` — misstates dead test scaffolding as live runtime isolation.
- **Proposed fix**: Delete `extensions/workflow-state/child-tools.ts`, and update `extensions/workflow-state/confined-fs.test.ts` to call the retained `extensions/workflow-state/` library exports (`confinedFileTools`, `workflowStateTool`, `workflowExecutionTool`, and `resolveTrustedContext`) directly (matching `extensions/workflow-state/execution.test.ts`, using a test-local helper inside `confined-fs.test.ts` if helpful) while preserving 100% of the containment, symlink, Git-metadata, pinned-context, and receipt-binding assertions. Clarify `docs/howto/install-bubblewrap-for-restricted-stages.md:3` so it accurately describes `workflow_exec` (`extensions/workflow-state/execution.ts`) without implying native orchestration or interactive stages automatically run under Bubblewrap.

### 3. Fix editing regressions and stale `b-loop` contract in `docs/buck-workflow.md`
- **File**: `docs/buck-workflow.md`
- **Problem**: Five Phase 1 editing defects remain in `docs/buck-workflow.md`: (1) line 202 is truncated mid-word (`Nothing auto-discovers subjects, auto-runs b-iterate, injects into the main session, or enables OMP loop keywords. b-plan recomm`); (2) lines 204–208 still document the deleted `skills/b-loop/scripts/` runner (`STAGE_TOOLS.build`, `STAGE_TOOLS.review`, `STAGE_TOOLS.save`, `STAGE_TOOLS.commit`, `starting`/`working`/`finished`/`verified` milestones, `yielded` single-writer lock, native `judge(state, questions)`); (3) lines 412–413 and 427–428 duplicate `/b-grill-me` in the Mermaid diagram (`C10`/`C11` both `"/b-grill-me"` and `P9`/`P10` both `prompts/b-grill-me.md + skills/b-grill/SKILL.md`); (4) lines 541–542 accidentally deleted the live `/buck-models` (`extensions/buck-models/`) item when removing item 8 (`extensions/buck-loop/`), leaving numbering jumping `6.` → `9.` → `10.`; (5) line 1783 states `"Four slash commands are backed by **code, not only prompt-following**"` directly above a 5-row table (`/buck-models`, `/code-review`, `/b-commit-improved`, `/b-save`, `/b-pr-improved`).
- **Proposed fix**: Restore the full sentence at line 202 (replacing the truncated text), remove or rewrite the three stale `b-loop`/`STAGE_TOOLS` bullets at lines 204–208 to match the current stage-by-stage workflow, delete the duplicate `C11`/`P10` Mermaid nodes and edges (`C11 --> P10`), restore item `7.` for `/buck-models` and renumber `8.` (`code-review`) and `9.` (`workflow_state`) in lines 541–548, and update line 1783 from `Four` to `Five`.

### 4. Scrub remaining case-sensitive-missed `Buck-loop` references and broken `recover-buck-loop.md` link
- **File**: `skills/b-review/SKILL.md`, `plugins/buck-workflow/skills/b-review/SKILL.md`, `docs/sql-memory.md`, `docs/adr/0003-checkpoint-trusts-durable-artifacts.md`
- **Problem**: A case-sensitive sweep missed capitalized `Buck-loop` references and one broken relative link to a file deleted by Phase 1: (1) `skills/b-review/SKILL.md:292` and its Codex mirror `plugins/buck-workflow/skills/b-review/SKILL.md:292` still instruct `"The Buck-loop supervisor already ran project recall and included it in the supervisor directive."`; (2) `docs/sql-memory.md:122, 126, 130, 134, 142` still contain `"Buck-loop children never receive it"`, heading `"### Buck-loop child policy"`, `"for the loop to require that receipt"`, `"Outside a configured OMP loop"`, and `"in Buck-loop activity"`; (3) `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15` still links `[recover a blocked run](../howto/recover-buck-loop.md)`, which Phase 1 deleted.
- **Proposed fix**: Reword `skills/b-review/SKILL.md:292` and `plugins/buck-workflow/skills/b-review/SKILL.md:292` in lockstep to remove `Buck-loop` while keeping the `do not call sql_memory or construct SQL` guard for nested/supervised runs; replace the `Buck-loop` / `OMP loop` phrasing in `docs/sql-memory.md:122-142` with accurate post-retirement wording (without implying native orchestration inherits `workflow_state` child confinement); remove or replace the dead relative link to `../howto/recover-buck-loop.md` in `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15` (leaving full ADR supersession prose to `/b-docs`). Re-run a case-insensitive `rg -i` sweep across active surfaces to confirm zero remaining hits.

### 5. Remove empty skill card and duplicate `/b-grill-me` card in `site/index.html`
- **File**: `site/index.html`
- **Problem**: Removing `/b-present` left an empty `<div class="skill-card"> ... </div>` (empty body) at lines 789–791 (rendering a visible blank card in the Output & Utilities grid), and rewriting `/b-grill-with-docs` to `/b-grill-me` at lines 778–781 duplicated the existing `/b-grill-me` card at lines 770–773 in the Grilling grid.
- **Proposed fix**: Delete the empty `<div class="skill-card"></div>` wrapper at lines 789–791 and merge the domain-docs detail into the single `/b-grill-me` card at lines 770–773, removing the duplicate card at lines 778–781.

## Warnings

### 1. Fix stale counts, skipped numbering, empty heading, and plural comment in touched docs
- **File**: `README.md`, `docs/extension-loading.md`, `AGENTS.md`, `skills/_shared/themes/blueprint/design-brief.jsonc`, `plugins/buck-workflow/skills/_shared/themes/blueprint/design-brief.jsonc`
- **Problem**: Removing items left minor editorial drift in files touched by Phase 1: `README.md:266` says `"five commands"` above a 4-row table; `docs/extension-loading.md:139, 145, 163-167` still lists `64 skill directories total` (now 53), `43 prompt files total` (now 42), and jumps from item `5.` to `7.`; `AGENTS.md:95` leaves an empty `## Available Skills` heading; `skills/_shared/themes/blueprint/design-brief.jsonc:5` (and its plugin copy) still reads `"two consumer templates (b-blueprint)"`.
- **Suggested approach**: Update `README.md:266` (`four`), `docs/extension-loading.md:139, 145, 163-167` (`53`, `42`, renumber `6.–9.`), remove the empty `## Available Skills` heading in `AGENTS.md:95`, and change `"two consumer templates (b-blueprint)"` to `"its consumer template (b-blueprint)"` in both `design-brief.jsonc` copies.

### 2. Revisit inline `bun -e` retention command in `skills/b-blueprint/SKILL.md`
- **File**: `skills/b-blueprint/SKILL.md`
- **Problem**: Deleting `skills/b-present/scripts/retain-package.ts` and `retain-package.test.ts` replaced line 208 with `bun -e 'const { retainPresentationPackage } = await import("./skills/_shared/storage/consumers.ts"); ...' presentations/<slug>`. Unlike a standalone script resolved relative to `SKILL.md`, `./skills/_shared/storage/consumers.ts` fails when invoked from a consumer project whose `cwd` is not the `buck-workflow-pi` repo, and the deleted CLI test (`retain-package.test.ts`) is no longer exercised.
- **Suggested approach**: Relocate `retain-package.ts` and `retain-package.test.ts` to `skills/b-blueprint/scripts/` (or `skills/_shared/scripts/`) and reference it relative to `SKILL.md`, or explicitly document resolving the `consumers.ts` path relative to the loaded `SKILL.md` directory.

## Recommended Workflow

Recommended workflow: `none` (route to `/b-iterate` — all five critical issues and two warnings are targeted, surgical restorations/cleanups; do NOT attempt guardrails/coverage fixes targeting the unrelated baseline crash at `a4628bca`).

Start with `/b-iterate` — it will pick up this file automatically.
Then re-run `/b-review` against `phase-1-prune-and-move-extras.md`.
Inside an OMP execution session, `/b-iterate` completes this artifact before it returns; the supervisor then re-reviews. Do not leave the file `active` waiting for review or save.

## Iteration Results (2026-12-11)

All five critical issues and both warnings are fixed.

### 1. sql-save test suites restored — FIXED
- Restored from `a4628bca` alongside `extensions/sql-save.ts`: `extensions/sql-save.test.ts` (133L), `extensions/sql-save-guards.test.ts` (56L), `extensions/sql-save-store.test.ts` (83L), `extensions/sql-save-adapters.test.ts` (235L); import paths updated (`../../../skills/` → `../skills/`, `../sql-save.js` → `./sql-save.js`, preflight path → `../skills/...`). `sql-save-client.test.ts` stays deleted. `bun --bun vitest run extensions/sql-save*.test.ts`: 4 files, 73 passed | 14 skipped (postgres-only skips).

### 2. Test-only wrapper removed — FIXED
- Deleted `extensions/workflow-state/child-tools.ts` (zero production callers). `extensions/workflow-state/confined-fs.test.ts` now exercises `confinedFileTools`, `workflowStateTool`, `workflowExecutionTool`, and `resolveTrustedContext` directly via a test-local `restrictedChildTools` helper that resolves the trusted context once (preserving the pinned-binding property); all containment, symlink, Git-metadata, pinned-context, and receipt-binding assertions preserved verbatim (4 tests pass, including the bwrap-conditional). `docs/howto/install-bubblewrap-for-restricted-stages.md:3` rewritten: `workflow_exec` sandbox behavior described as tool-scoped, with an explicit statement that no live command wires `workflow_exec` and neither `/b-full-orchestration` harness subagents nor interactive stages inherit the confinement.

### 3. docs/buck-workflow.md regressions — FIXED
- Line 202: restored the truncated sentence (`b-plan` recommends the stage-by-stage path in its execution-recommendation table; it does not execute plans itself.).
- Lines 204–208: deleted the three stale `b-loop`/`STAGE_TOOLS` bullets (milestones/single-writer lock, `judge()` acceptance gating, loop journal wiring) — all described the retired runner; the stage-by-stage bullet above them remains the accurate contract.
- Mermaid: removed duplicate `C11["/b-grill-me"]`, `P10["prompts/b-grill-me.md …"]` nodes and the `C11 --> P10` edge; `C10 --> P9` retained.
- Extension list: restored item `7. /buck-models`; renumbered `/code-review` → `8.` and `workflow_state` → `9.`
- Line 1783 (now 1774): `Four` → `Five slash commands` (matches the 5-row table).

### 4. Capitalized Buck-loop refs and dead link — FIXED
- `skills/b-review/SKILL.md:292` and the Codex mirror `plugins/buck-workflow/skills/b-review/SKILL.md:292` reworded in lockstep (recall has already run in the supervising session); the `sql_memory` guard retained.
- `docs/sql-memory.md`: removed-direct-writes line, `### Caller roles` heading + role paragraph rewritten from `ROLE_OPS` (no child-confinement implication for native orchestration), receipt-gate sentence, `Outside a configured OMP loop` qualifier, and TUI-notice `Buck-loop activity` → `extension activity`.
- `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15`: dead `../howto/recover-buck-loop.md` link replaced with plain text ("Recovery stays a manual operator step"); ADR history untouched.
- Case-insensitive `rg -i 'buck-loop|b-loop|STAGE_TOOLS'` over skills/, prompts/, commands/, docs/, site/, plugins/, README/AGENTS/GLOBAL: remaining hits are intentionally retained (historical ADRs/CHANGELOG/ideas.md, protected `extensions/sql-memory` error strings, `save-preflight.ts` reserved `"buck-loop"` namespace per review scope notes).

### 5. site/index.html cards — FIXED
- Removed the empty `<div class="skill-card"></div>` in Output & Utilities; merged the domain-docs detail into the single `/b-grill-me` card and removed the duplicate card (Grilling grid now `/b-grill-me` + `/b-grill-auto`).
- Verified on the rendered surface (isolated headless Chromium via Playwright, no user tab): rendered DOM reports 13 skill cards, 0 empty, 1 `/b-grill-me`, merged description present, stale duplicate text absent; section screenshots of both grids confirm 2 cards each.

### Warning 1 — stale counts — FIXED
- `README.md:266`: `five` → `four` (4-row table). `docs/extension-loading.md`: `64 skill directories total` → `53`, `43 prompt files total` → `42` (both verified with `ls`), items renumbered `6.–9.` (gap after `/b-save` closed). `AGENTS.md`: empty `## Available Skills` heading removed. `skills/_shared/themes/blueprint/design-brief.jsonc:5` and its plugin copy: "and their two consumer templates (b-blueprint)" → "and its single consumer template (b-blueprint)"; plugin copy verified byte-identical to the canonical file.

### Warning 2 — retain-package script restored — FIXED
- Restored `retain-package.ts` + `retain-package.test.ts` as `skills/b-blueprint/scripts/` (script-relative `../../_shared/storage/consumers.js` import; usage strings updated). `skills/b-blueprint/SKILL.md` retention step now invokes `bun skills/b-blueprint/scripts/retain-package.ts presentations/<slug>` with an explicit note to resolve the script path relative to this SKILL.md's directory (or use `--cwd`), replacing the cwd-dependent inline `bun -e` import. The CLI test (which runs the script from a foreign cwd) passes. `b-blueprint` is not part of the curated Codex bundle, so no plugin mirror is required; `scripts/codex-plugin.test.ts` stays green.

### Verification
- `bun run test` (manifest dispatcher: vitest + bundled + bun + sqlite-runtime): exit 0 (bun suite 102 pass / 0 fail; sqlite runtime v26.3.0).
- Targeted vitest (`extensions/sql-memory extensions/turn-memory extensions/index.test.ts scripts/codex-plugin.test.ts extensions/workflow-state/confined-fs.test.ts extensions/sql-save*.test.ts skills/b-blueprint/scripts/retain-package.test.ts`): 21 files, 261 passed | 15 skipped.
- Guardrails `global_ratchet` and literal `bun test` were NOT run, per assignment: the two independent gate blockers stand as recorded in `review-phase-1.md`.
- Updated fingerprint: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/phase-1-fingerprints.txt` — 184 sorted `<status> <git-hash-object> <path>` rows over all non-.context changed paths vs HEAD (`child-tools.ts` row gone; new A rows for the 4 sql-save tests, `extensions/sql-save.ts`, and the 2 retain-package scripts); sha256 of the sorted rows = `6ef5f0a71ecda78fdb83dadcc12b494b206eeec1fac0c8db2d9ddb7b56c356b2`.
