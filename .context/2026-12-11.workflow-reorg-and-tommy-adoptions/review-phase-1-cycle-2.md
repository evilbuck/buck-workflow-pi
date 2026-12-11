---
status: active
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
addresses: phase-1-prune-and-move-extras.md
plan: plan-workflow-reorg-and-tommy-adoptions.md
from_review: b-review
verdict: Pass
review_cycle: 2
prior_review: review-phase-1.md
resolved_iterate_artifact: iterate-phase-1-prune-and-move-extras.md
iterate_artifact: none
recommended_workflow: none
baseline_commit: a4628bca55f3e42b81b8148354f5555bad564cec
implementation_fingerprint: 6ef5f0a71ecda78fdb83dadcc12b494b206eeec1fac0c8db2d9ddb7b56c356b2
fingerprint_recipe: sha256 over path-sorted '<status> <git-hash-object> <path>\n' rows for all 184 non-.context changed paths vs HEAD (62 M, 10 A, 112 D; renames split D old + A new; D rows hash HEAD blob; A/M rows hash working-tree bytes)
gate_blockers:
  - guardrails_global_ratchet_baseline_v8_coverage_crash
  - literal_bun_test_vitest_incompatibility
---

## Plan Path Review: Phase 1 — Prune Dead Weight & Move Extras (Cycle 2)

### Plan Source
- File: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/phase-1-prune-and-move-extras.md`
- Parent plan: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions.md`
- Contract: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/rules.md`
- Prior cycle artifacts: `review-phase-1.md` (cycle 1: 5 Critical + 2 Warnings → `Needs work`), `iterate-phase-1-prune-and-move-extras.md` (`status: completed`, all 7 issues claimed fixed).
- Goal: Remove dead/superseded skills, prompts, and extensions, move opt-in utilities to `extras/`, and clean all dangling references while preserving `sql-memory` and `turn-memory`.
- Baseline: `a4628bca55f3e42b81b8148354f5555bad564cec` (branch `t3/workflow-reorg-tommy-adoptions`, uncommitted working tree; `prompts/product-tour.md -> extras/prompts/product-tour.md` staged as rename).

### Evidence Sources
- **Fingerprint verification (current working tree):** Recomputed all non-`.context/` working-tree changes vs `a4628bca` (`62 M`, `10 A`, `112 D` = 184 rows, `prompts/product-tour.md -> extras/prompts/product-tour.md` expanded to `D` + `A`): **184/184 exact byte-hash match** against `phase-1-fingerprints.txt`, SHA-256 = `6ef5f0a71ecda78fdb83dadcc12b494b206eeec1fac0c8db2d9ddb7b56c356b2`.
- **Protected extensions check:** `git diff HEAD -- extensions/sql-memory/ extensions/turn-memory/` returned `0` lines (byte-identical to `a4628bca`).
- **Deleted/moved paths check:** Direct existence check confirmed all 12 removed targets (prompts, `commands/` symlinks, skills, extensions, `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md`, Codex plugin mirrors of `b-present` and `run-in-idle-pane`, and deleted test-only `extensions/workflow-state/child-tools.ts`) are absent on disk. Directory counts verified: `skills/` = 53, `prompts/` = 42, `commands/` = 42. `extras/skills/{manage-herdr-panes,product-tour}/SKILL.md` and `extras/prompts/product-tour.md` (pointing to `../skills/product-tour/SKILL.md`) are present.
- **Manifest test suite (`bun run test`):** Exit `0` (70.12s):
  - `test:vitest` (`bun --bun vitest run`): `115 passed | 1 skipped (116)` — `1622 passed | 48 skipped (1670)` (+5 test files, +74 passed tests vs cycle 1 from restored `extensions/sql-save*.test.ts` and `skills/b-blueprint/scripts/retain-package.test.ts`).
  - `test:bundled` (`bun --bun vitest run --config vitest.bundled.config.ts`): `1 passed (1)` — `62 passed (62)`.
  - `test:bun`: `102 pass / 0 fail` across 4 files (288 expect calls).
  - `test:sqlite-runtime`: `SQLite transaction smoke passed (v26.3.0)`.
- **Targeted Vitest suite:** `bun --bun vitest run extensions/sql-memory/ extensions/turn-memory/ extensions/index.test.ts scripts/codex-plugin.test.ts extensions/workflow-state/confined-fs.test.ts extensions/sql-save*.test.ts skills/b-blueprint/scripts/retain-package.test.ts scripts/commands-mirror.test.ts skills/b-save/scripts/save-apply.test.ts` → exit `0`, `23 passed (23)` (`293 passed | 15 skipped (308)`).
- **Isolated-HOME installer check:** Created temporary `$ISO_HOME` with all 8 harness detectDirs; ran `HOME=$ISO_HOME bun scripts/install.ts && HOME=$ISO_HOME bun scripts/install.ts --verify` → exit `0`: `22/22` shipped storage files `ok`, `347/347` managed surfaces `linked-here` across `pi` (1), `omp` (1), `claude` (96), `codex` (1), `opencode` (96), `grok` (96), `agy` (56); `find "$ISO_HOME" -name '*manage-herdr-panes*' -o -name '*product-tour*'` returned 0 matches (extras excluded from default install).
- **Subject lifecycle check:** `bun run subject-lifecycle:check` → exit `0`, `{"ok":true,"violations":[]}`.
- **TypeScript check (`bunx tsc --noEmit`):** 0 new errors introduced by Phase 1 or cycle-1 iterate. (Pre-existing `as Tool` / `ToolDefinition` errors at `extensions/workflow-state/confined-fs.test.ts:158,160,195-196,232-233,243` and `extensions/interactive-model-switch.ts:217` match baseline `a4628bca`.)
- **Case-insensitive `rg -in` sweeps:** Swept all 12 removed names, deleted file names, `STAGE_TOOLS`, `child-tools`, `restrictedChildTools`, and both moved `extras/` names across `skills/`, `prompts/`, `commands/`, `extensions/`, `docs/`, `plugins/buck-workflow/`, `scripts/`, `site/`, `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `agent-install_instructions.md`, `package.json`, and `CONTEXT.md`. Zero dangling active references remain; all remaining hits are historical archives (`docs/CHANGELOG.md`, `docs/ideas.md`, `docs/brainstorms/`, `docs/skill-usage-2026-10-03.*`), protected `extensions/sql-memory/` strings/fixtures, reserved storage namespace `"buck-loop"` in `save-preflight.ts:45`, test-local helper `restrictedChildTools` inside `confined-fs.test.ts`, untouched `KAMAL_TAIL_LINES` in `extensions/subprocess.ts:86`, or flagged `/b-docs` items (`CONTEXT.md`, `docs/adr/0002–0004`).
- **Codex mirror parity check:** Byte-compared (`cmp -s`) all 15 Phase 1-modified files present in both `skills/` and `plugins/buck-workflow/skills/`: 14/15 byte-identical (`_shared/*`, `b-build`, `b-grill`, `b-review`, `b-save/scripts/save-apply*`, `pack-self-contained-html-reports`); `b-save/SKILL.md` matches byte-for-byte on every Phase 1-touched line (only line 22 carries pre-existing out-of-plan drift). `b-blueprint`, `b-full-orchestration`, `b-issue-create`, `b-triage` are not bundled in `plugins/buck-workflow/skills/`.
- **Non-re-run baseline gate logs (confirmed still on disk):** `/tmp/p1-baseline-coverage.log` (5261 bytes) and `/tmp/buck-p1-raw-bun.K2wlQ4.log` (85507 bytes). Per assignment, neither `guardrails:check` (`global_ratchet`) nor literal `bun test` was re-run or treated as green.

### Cycle 1 Iterate Verification (7/7 Verified Fixed)

| Cycle-1 Issue | Target(s) | Direct Current-State Verification | Result |
|---|---|---|---|
| Critical #1 — Restore 4 pure `sql-save` test suites | `extensions/sql-save{,-guards,-store,-adapters}.test.ts` | Diffed each file against `a4628bca:extensions/buck-loop/__tests__/sql-save*.test.ts`: only relative import/PREFLIGHT paths updated, 0 assertions dropped/weakened; all 4 files run and pass under targeted Vitest and `bun run test`. `sql-save-client.test.ts` remains deleted. | ✅ verified |
| Critical #2 — Remove `child-tools.ts`, call exports directly in `confined-fs.test.ts`, clarify Bubblewrap howto | `extensions/workflow-state/child-tools.ts` (absent), `extensions/workflow-state/confined-fs.test.ts`, `docs/howto/install-bubblewrap-for-restricted-stages.md` | Confirmed `child-tools.ts` deleted. Read `confined-fs.test.ts` and diffed vs `a4628bca`: calls `confinedFileTools`, `workflowStateTool`, `workflowExecutionTool`, `resolveTrustedContext` directly via test-local helper (`lines 11-27`), preserving resolve-once pinning and 100% of containment/symlink/Git-metadata/receipt assertions; Vitest passes. Read `install-bubblewrap-for-restricted-stages.md:3`: explicitly states no live command currently wires `workflow_exec` and neither `/b-full-orchestration` harness subagents nor interactive stages inherit this confinement. | ✅ verified |
| Critical #3 — Fix `docs/buck-workflow.md` editing regressions | `docs/buck-workflow.md:202,204-208,404-438,533-541,1776` | Read full diff and target ranges: line 202 full sentence restored; stale `b-loop`/`STAGE_TOOLS` bullets deleted; duplicate `C11`/`P10` Mermaid nodes & edge removed (`C10 --> P9` single); item `7.` (`/buck-models`) restored and `8.`–`9.` renumbered cleanly; line 1776 updated to `Five slash commands` matching the 5-row table. | ✅ verified |
| Critical #4 — Scrub capitalized `Buck-loop` refs & dead ADR link | `skills/b-review/SKILL.md:292`, `plugins/buck-workflow/skills/b-review/SKILL.md:292`, `docs/sql-memory.md:122-142`, `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15` | Both `b-review/SKILL.md` copies reworded in lockstep and byte-identical (`diff -u` empty), keeping the `sql_memory` guard. `docs/sql-memory.md:122-142` scrubbed cleanly and `### Caller roles` (`:128`) verified 1:1 against `ROLE_OPS` in `skills/_shared/scripts/workflow-state.ts:48-53`. ADR 0003 `:15` replaces dead `../howto/recover-buck-loop.md` link with plain text (`Recovery stays a manual operator step`). Case-insensitive `rg -in` sweep confirms 0 active hits. | ✅ verified |
| Critical #5 — Remove empty card & duplicate `/b-grill-me` card | `site/index.html:765-798` | Inspected markup and ran card-count check across `site/index.html`: `13` `<div class="skill-card">` blocks, `0` empty cards, `1` `/b-grill-me` card (merged domain-docs description), `1` `/b-grill-auto`, `2` cards in Output & Utilities (`/b-blueprint`, `/git-commit`). | ✅ verified |
| Warning #1 — Fix stale counts, numbering, empty heading, plural comment | `README.md:266`, `docs/extension-loading.md:139,145,161-168`, `AGENTS.md`, `skills/_shared/themes/blueprint/design-brief.jsonc:5` (+ plugin copy) | Verified `README.md:266` (`four`), `docs/extension-loading.md:139,145` (`53` skills, `42` prompts — verified against `ls -1`), items `1.–9.` contiguous, empty `## Available Skills` removed from `AGENTS.md`, both `design-brief.jsonc` copies updated to `its single consumer template (b-blueprint)` and byte-identical. | ✅ verified |
| Warning #2 — Restore `retain-package` script & test under `skills/b-blueprint/scripts/` | `skills/b-blueprint/SKILL.md:208-212`, `skills/b-blueprint/scripts/retain-package{.ts,.test.ts}` | Diffed restored script & test against `a4628bca:skills/b-present/scripts/retain-package*.ts`: only usage/path updated (`b-present` → `b-blueprint`). `SKILL.md:208-212` invokes `bun skills/b-blueprint/scripts/retain-package.ts presentations/<slug>` with explicit SKILL.md-relative / `--cwd` guidance. CLI test executes from foreign temp git repo and passes under Vitest; `scripts/codex-plugin.test.ts` green. | ✅ verified |

### Gate Blockers (Independent Pre-Existing Baseline Blockers — NOT Green, NOT Overridden)

Per `b-proof-of-done`, `rules.md` §4–§5, and the cycle-2 assignment, neither independent baseline gate below was re-run, fixed inside Phase 1, or treated as green:

1. **Required `global_ratchet` failure (`bun run guardrails:check`) — pre-existing baseline v8-coverage crash at `a4628bca`:**
   - **Status:** `fail` (**NOT green**; not re-run in cycle 2 per assignment).
   - **Evidence:** Cycle-1 `bun run guardrails:check` exited `1` (`unit_test_gate=pass`, `complexity_gate=pass`, `global_ratchet=fail`: `coverage command failed (exit 1)`). Baseline reproduction log remains on disk at `/tmp/p1-baseline-coverage.log` (lines 60–79, clean `a4628bca`): `RangeError: Maximum call stack size exceeded.` in `@bcoe/v8-coverage/src/lib/merge.js:177:19` (`mergeRangeTrees`) ← `vitest/dist/chunks/coverage.DM_a_rWm.js:762:18`.
   - **Disposition:** Independent pre-existing baseline blocker, not a Phase 1 regression. Requires a separate follow-up fix or an explicit operator override (recorded as failed-and-overridden) before Phase 1 completion/commit.

2. **Literal `bun test` failure — Vitest/Bun split incompatibility:**
   - **Status:** `fail` (**NOT green**; not re-run in cycle 2 per assignment).
   - **Evidence:** Independent supervisor run log remains on disk at `/tmp/buck-p1-raw-bun.K2wlQ4.log` (lines 11, 21, 36, 49, 64, 77): fails on Vitest-only APIs (`vi.mocked`, `vi.hoisted` undefined) and timed out at 150s.
   - **Passing manifest dispatcher:** `bun run test` (`test:vitest && test:bundled && test:bun && test:sqlite-runtime`) re-verified in cycle 2 → **exit `0`** (115+1+4+1 suites all green).
   - **Disposition:** Independent runner/contract mismatch, not a Phase 1 regression. Requires explicit operator acceptance of `bun run test` as the repo's manifest-dispatched test command (without silently editing `rules.md`) before stamping AC 4 `[x]`.

### Completion Matrix

| Step / Criterion | Status | Evidence |
|---|---|---|
| Step 1 — Delete 6 dead prompts + `commands/` symlinks (`b-kickoff`, `b-grill-with-docs`, `git-clean-orphans`, `b-kamal-release`, `b-present`, `b-loop`) | ✅ complete | All 12 paths verified absent on disk; `scripts/commands-mirror.test.ts` passes (42 prompts ↔ 42 symlinks). |
| Step 2 — Delete 7 dead skills (`rails-app`, `llm-wiki-vault`, `run-in-idle-pane`, `pi-rpc`, `anthropic-svn`, `b-present`, `b-loop`) + orphaned `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md` | ✅ complete | All 7 skill directories and `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md` verified absent; `scripts/serve-presentations.ts` legitimately retained (`package.json` `presentations:serve`/`site:serve` + `b-blueprint`) with `/b-present` refs cleaned; `retain-package.ts` + `retain-package.test.ts` relocated to `skills/b-blueprint/scripts/` and passing. |
| Step 3 — Delete dead extensions (`zai-discount-banner`, `b-kamal-release`, `buck-loop`), unwire from `extensions/index.ts`, preserve live dependencies | ✅ complete | All 3 extensions deleted and unwired (`extensions/index.ts`, `extensions/git-exec.ts`, `extensions/extension-activity.test.ts`); `extensions/sql-save.ts` relocated with all 4 pure test suites (`extensions/sql-save*.test.ts`, 507L, zero assertions dropped) restored and passing; test-only `extensions/workflow-state/child-tools.ts` deleted and `confined-fs.test.ts` calls retained library exports directly with all containment/receipt assertions passing. |
| Step 4 — Move `manage-herdr-panes` and `product-tour` to `extras/` and remove from default `skills/`, `prompts/`, `commands/`, `plugins/buck-workflow/` | ✅ complete | `extras/skills/{manage-herdr-panes,product-tour}/SKILL.md` and `extras/prompts/product-tour.md` verified on disk; originals and `commands/product-tour.md` absent; isolated-HOME `scripts/install.ts --verify` confirms `extras/` excluded (0 matches in `$ISO_HOME`). |
| Step 5 — Update all active references across repo & `plugins/buck-workflow/` | ✅ complete | Case-insensitive `rg -in` sweep confirms 0 dangling active references; `docs/buck-workflow.md`, `docs/sql-memory.md`, `docs/adr/0003`, `docs/howto/install-bubblewrap-for-restricted-stages.md`, `site/index.html`, `README.md`, `docs/extension-loading.md`, `AGENTS.md`, `skills/b-review/SKILL.md` + mirror, `design-brief.jsonc` + mirror, and `skills/b-blueprint/SKILL.md` all verified clean; `scripts/codex-plugin.test.ts` passes. |
| AC 1 — All 12 targeted items removed with zero dangling active references | ✅ complete | Direct path absence check + full case-insensitive `rg -in` sweep across active directories and files. |
| AC 2 — `manage-herdr-panes` & `product-tour` moved to `extras/` | ✅ complete | Verified on disk and excluded by isolated-HOME `scripts/install.ts --verify` (exit `0`). |
| AC 3 — `extensions/sql-memory/` and `extensions/turn-memory/` intact and passing | ✅ complete | `git diff HEAD -- extensions/sql-memory/ extensions/turn-memory/` is empty; targeted Vitest (23 files, 293 passed | 15 skipped) and `bun run test` pass. |
| AC 4 — `bun test`, `bun run guardrails:check`, `scripts/codex-plugin.test.ts`, and `install.ts --verify` pass | 🔄 partial (2 independent baseline gate blockers — NOT green) | `bun run test` (exit `0`), `scripts/codex-plugin.test.ts` (pass), and isolated-HOME `scripts/install.ts --verify` (exit `0`, 347/347 surfaces, 22/22 storage files) pass; **two independent baseline blockers remain NOT green:** (1) `guardrails:check` `global_ratchet=fail` (baseline v8-coverage crash at `a4628bca`, `/tmp/p1-baseline-coverage.log:60-79`); (2) literal `bun test` (Vitest incompatibility / 150s timeout, `/tmp/buck-p1-raw-bun.K2wlQ4.log:11,36,64`). Neither is treated as green. |
| Decision Closure — Material risk 1 (`extensions/buck-loop/` removal vs `sql-memory`, `state_machine`, `typed-output`, `b-save`, `workflow-state`) | ✅ complete | `sql-memory`, `turn-memory`, `state_machine`, `typed-output`, `workflow-state`, `extensions/sql-save.ts` + all 4 restored `sql-save` test suites, and `save-apply.test.ts` all pass (`bun run test` exit `0`). |
| Decision Closure — Material risk 3 (`plugins/buck-workflow/` Codex parity) | ✅ complete | `scripts/codex-plugin.test.ts` passes; all 15 Phase 1-touched mirrored files match canonical `skills/` on every Phase 1-touched line (`b-review/SKILL.md` and `design-brief.jsonc` byte-identical). |

### Review Axes
- **Spec / acceptance-contract axis worst finding:** **none** (0 remaining in-plan implementation defects — all 5 Critical issues and 2 Warnings from cycle 1 verified fixed in the live working tree). Two independent pre-existing baseline gate blockers (`guardrails:check` `global_ratchet=fail` and literal `bun test`) remain explicitly recorded as **NOT green** pending separate fix or explicit operator disposition.
- **Standards axis worst finding (sequential fallback pass, seeded with `skills/code-review-universal/reference/{typescript,code-quality-universal,code-review-best-practices}.md` and diff-scoped `skills/code-smells/docs/{dead-code,duplicate-code,speculative-generality}.md`):** **Low** (non-blocking, out-of-plan — all cycle-1 High and Medium standards findings resolved):
  - Low (*Dead Code*): Dead loop-only exports carried over in relocated `extensions/sql-save.ts` (`sqlMode`, `saveDirective`, `writeReceipt`, `probeSql`, `resumeSaveDecision`, `import.meta.main` CLI), still exercised by the 4 restored test suites.
  - Low (*Dead Code*): Unused `KAMAL_TAIL_LINES = 20` export in untouched `extensions/subprocess.ts:86` (referenced only by `extensions/subprocess.test.ts:6,93-98`).
  - Low (*Type Safety*, pre-existing): `as Tool` assertions in `extensions/workflow-state/confined-fs.test.ts:158,160,195-196,232-233,243` (identical to baseline `a4628bca`).
- **Cross-axis ranking:** none (per-axis reporting only — never merged into one ranked list).

### Verification Status
- Goal achieved: yes (all Phase 1 removals, moves, reference cleanups, test restorations, and protected-extension invariants verified on current working tree; subject to operator disposition on the two independent baseline gate blockers for AC 4).
- User goal: met for Phase 1 slice (Phases 2–7 follow in subsequent runs).
- Scope adhered: yes (reversible calls bounded: `BUCK_STAGE_KEYS` keeps historical `choice`/`present` for config compatibility; `save-preflight.ts` keeps `"buck-loop"` as reserved storage namespace; `scripts/serve-presentations.ts` retained for `package.json` and `b-blueprint`).
- Out-of-scope changes: none.

### Guardrails Verdict
- Contract: `durable`
- Contract version: `2`
- Status: `fail` (**NOT green** — not re-run in cycle 2 per assignment; independent pre-existing baseline v8-coverage crash at `a4628bca`, verified at `/tmp/p1-baseline-coverage.log:60-79`, exit `1`)
- Gates (carried forward from cycle 1; `unit_test_gate` underlying manifest test suite `bun run test` re-verified exit `0` in cycle 2): `unit_test_gate=pass` (manifest `bun run test` re-verified exit `0`), `functional_test_gate=skipped`, `lint_gate=skipped`, `patch_gate=advisory`, `global_ratchet=fail` (`coverage command failed (exit 1)` — NOT green), `complexity_gate=pass` (`hotspots_remaining=6`, `baseline_size=6`, `new_violations=[]`, `hard_ceiling_violations=[]`)

### User Goal Analysis
- Goal: Streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog with a verified `manifest.json`, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.
- Met (Phase 1 slice): All 12 targeted dead items removed with zero dangling active references; `manage-herdr-panes` and `product-tour` moved to `extras/` and excluded from default installs; `extensions/sql-memory/` and `extensions/turn-memory/` untouched and passing; `extensions/sql-save.ts` + all 4 pure test suites and `skills/b-blueprint/scripts/retain-package{.ts,.test.ts}` preserved and passing; Codex bundle and isolated-HOME multi-harness install verified green; `bun run test` green.
- Partial: AC 4's literal `bun test` and `guardrails:check` `global_ratchet` remain independent non-green baseline blockers (not Phase 1 regressions).
- Missing: Phase 2–7 work (outside Phase 1 scope).
- Verdict: met for Phase 1 implementation scope (blocked on independent baseline gates for Phase 1 final commit/AC 4 stamp).

### Documentation Impact
- **Domain language contradiction (`CONTEXT.md`):** Root `CONTEXT.md` (`# Buck Workflow Presentation Context`, lines 1–132, with 13 `b-present` entries on lines 75–131) still describes the removed `b-present` multi-page Presentation Package as active behavior.
- **Superseded ADRs (`docs/adr/`):** `docs/adr/0002-observably-invoked-happy-path-loop.md` and `docs/adr/0003-checkpoint-trusts-durable-artifacts.md` describe the retired `/buck-loop` runner and need supersession notes; `docs/adr/0004-workflow-state-trusted-access.md:5` still frames `SQL_MEMORY_URL` as `In /buck-loop`, and its Consequences (`:19`) describe `workflow_exec` without noting that no live command currently wires it after `/buck-loop` retirement.
- **Recommended:** Run `/b-docs` before `/b-save`. (Non-blocking; no `iterate-*.md` created.)

### How-to Impact
- `docs/howto/install-bubblewrap-for-restricted-stages.md:3` is now accurate (explicitly clarifies `workflow_exec` is not currently wired by any live command and neither `/b-full-orchestration` harness subagents nor interactive stages inherit Bubblewrap confinement). No new user-facing CLI or flag ships in Phase 1 (`--extras` ships in Phase 4).
- Recommended: none (let `/b-docs` follow `/b-howto` only if retiring/archiving `install-bubblewrap-for-restricted-stages.md` alongside ADR 0004's `workflow_exec` note).

### Issue Classification
- **In-plan issues (implementation defects → `/b-iterate`):** **none** (all 5 Critical issues and 2 Warnings from cycle 1 verified fixed; no new `iterate-*.md` written).
- **Independent baseline gate blockers (NOT in-plan fixes; NOT green; NOT in `iterate-*.md`):**
  1. `bun run guardrails:check` `global_ratchet=fail` (exit `1`) — pre-existing baseline v8-coverage crash at `a4628bca` (`/tmp/p1-baseline-coverage.log:60-79`).
  2. Literal `bun test` failure/timeout at `150s` — Vitest-only suites fail under raw `bun test` (`/tmp/buck-p1-raw-bun.K2wlQ4.log:11,21,36,49,64,77`); `bun run test` is the passing manifest dispatcher (exit `0`).
- **Out-of-plan issues (scope discoveries → fresh `/b-plan`; NOT in `iterate-*.md`, non-blocking):**
  1. Pre-existing `skills/` vs `plugins/buck-workflow/skills/` file drift outside Phase 1's touched lines (`plugins/buck-workflow/skills/b-save/SKILL.md:22`, plus cycle-1 noted drift in `_shared/storage/*`, `b-pr/scripts/pr-preflight.ts`, `code-review-universal/scripts/pr-analyzer.py`, `skill-explainer/scripts/render.py`, missing `ensure-context-store.ts`).
  2. Dead loop-only exports carried over in `extensions/sql-save.ts` (`sqlMode`, `saveDirective`, `writeReceipt`, `probeSql`, `resumeSaveDecision`, `import.meta.main` CLI) — cleanup candidate in a separate `/b-plan`.
  3. Unused `KAMAL_TAIL_LINES = 20` export in untouched `extensions/subprocess.ts:86` (referenced only by `extensions/subprocess.test.ts:6,93-98`) after `extensions/b-kamal-release/` removal.
  4. Retained unwired confinement modules `extensions/workflow-state/confined-fs.ts` and `extensions/workflow-state/execution.ts` — preserved library modules under `rules.md` §2 (`workflow-state`) with 0 production callers after `/buck-loop` retirement; evaluate in a separate `/b-plan` whether to wire or retire.
  5. Historical `BUCK_STAGE_KEYS` (`"choice"`, `"present"`) in `extensions/omp-models.ts:199,202` kept for config compatibility (reversible call; way out: remove with tolerant config parser/migration).
  6. Historical `Buck-loop` error strings in protected `extensions/sql-memory/index.ts:362,373` (and fixtures in `index.test.ts`, `notice.test.ts`) — intentionally untouched because `extensions/sql-memory/` is protected in Phase 1.
  7. Minor pre-existing prose nit in `docs/buck-workflow.md:1640` (`` `SQL_MEMORY_URL` gates required loop receipts `` — says "loop receipts" instead of "save receipts"; non-blocking, optionally polishable during `/b-docs`).
  8. Pre-existing `tsc --noEmit` strict-cast errors in `extensions/workflow-state/confined-fs.test.ts:158,160,195-196,232-233,243` (`as Tool` / `ToolDefinition` mismatch, unchanged from baseline `a4628bca`).

### 6-Step Completion Audit (`b-proof-of-done`)
1. **Objective restated:** AC 1–4 and Steps 1–5 of `phase-1-prune-and-move-extras.md` plus `rules.md` invariants and all 7 cycle-1 defects from `iterate-phase-1-prune-and-move-extras.md`.
2. **Evidence mapped:** Every criterion and every cycle-1 fix mapped above to fresh, direct current-state observations (`git diff`, `diff -u` vs `a4628bca`, `cmp -s`, `rg -in`, `bun run test`, targeted Vitest, isolated-HOME `scripts/install.ts --verify`, `bun run subject-lifecycle:check`, `site/index.html` DOM/card audit, and `ROLE_OPS` cross-check).
3. **Current state inspected:** Verified uncommitted working tree matches `phase-1-fingerprints.txt` (`184/184` rows exact match, SHA-256 `6ef5f0a71ecda78fdb83dadcc12b494b206eeec1fac0c8db2d9ddb7b56c356b2`, 0 source mutations).
4. **Verification scope matched claim scope:** Re-ran full manifest test suite (`bun run test`), targeted 23-file Vitest suite including all 4 restored `sql-save` suites and `retain-package.test.ts`, isolated-HOME multi-harness install + `--verify`, `subject-lifecycle:check`, case-insensitive `rg -in`, and direct source diffs vs baseline blobs.
5. **Uncertainty / failed gates treated as not-yet-achieved:** Both independent baseline blockers (`guardrails:check` `global_ratchet=fail` and literal `bun test`) remain explicitly recorded as **NOT green** (never marked passed or silently overridden), keeping AC 4 explicitly gated on operator disposition / separate baseline fix.
6. **Completeness:** Full cycle-2 review completed without truncation.

### Verdict
**Pass** (in-plan implementation — **0 in-plan issues**, all 5 Critical issues and 2 Warnings from cycle 1 verified fixed; **no new `iterate-*.md` written**). **Two independent baseline gate blockers remain NOT green** (`guardrails:check` `global_ratchet=fail` baseline v8-coverage crash at `a4628bca` and literal `bun test` Vitest incompatibility) and must not be treated as green without explicit operator disposition or a separate baseline fix.

### Recommended Next Step
1. Run **`/b-docs`** before `/b-save` to reconcile the flagged living-doc impact (`CONTEXT.md` `b-present` section + supersession notes on `docs/adr/0002`, `0003`, `0004`).
2. Obtain explicit operator disposition (or land a separate baseline fix) for the two independent non-green gate blockers (`guardrails:check` `global_ratchet` v8-coverage crash at `a4628bca`, and `bun run test` vs literal `bun test`) before stamping AC 4 `[x]` / running `/b-save` → `/b-commit`.
3. Track the 8 out-of-plan findings as separate follow-up work (fresh `/b-plan` or `/b-backlog` after Phase 1 closes) — they do not block Phase 1.
