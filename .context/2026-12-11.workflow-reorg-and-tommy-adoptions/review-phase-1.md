---
status: active
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
addresses: phase-1-prune-and-move-extras.md
plan: plan-workflow-reorg-and-tommy-adoptions.md
from_review: b-review
verdict: Needs work
review_cycle: 1
baseline_commit: a4628bca55f3e42b81b8148354f5555bad564cec
implementation_fingerprint: d775b5effff20c2604c6eccf04f8d5ae7e75642696ef0ecc856733b23949b588
fingerprint_recipe: sha256 over canonical JSON {slice, baseline_commit, paths{path: git hash-object working-tree bytes (64 modified/added files including extensions/sql-save.ts and extensions/workflow-state/child-tools.ts)}, deleted[{path, baseline_blob} (111 deleted files)]}; .context/ parent-owned bookkeeping excluded
iterate_artifact: iterate-phase-1-prune-and-move-extras.md
recommended_workflow: none
gate_blockers:
  - guardrails_global_ratchet_baseline_v8_coverage_crash
  - literal_bun_test_vitest_incompatibility
---

## Plan Path Review: Phase 1 — Prune Dead Weight & Move Extras

### Plan Source
- File: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/phase-1-prune-and-move-extras.md`
- Parent plan: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions.md`
- Contract: `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/rules.md`
- Goal: Remove dead/superseded skills, prompts, and extensions, move opt-in utilities to `extras/`, and clean all dangling references while preserving `sql-memory` and `turn-memory`.
- Baseline: `a4628bca55f3e42b81b8148354f5555bad564cec` (branch `t3/workflow-reorg-tommy-adoptions`, uncommitted working tree; `prompts/product-tour.md -> extras/prompts/product-tour.md` staged as rename).

### Evidence Sources
- Git status: 171 tracked paths modified/deleted/renamed (`+178 / -35439`) plus untracked `extensions/sql-save.ts`, `extensions/workflow-state/child-tools.ts`, `extras/skills/{manage-herdr-panes,product-tour}/SKILL.md`, and `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/`.
- Fingerprint check: `phase-1-fingerprints.txt` verified 173/173 hashed rows with 0 mismatches; canonical SHA-256 including `extensions/sql-save.ts` (`616acca6…`) and `extensions/workflow-state/child-tools.ts` (`7097b269…`) = `d775b5effff20c2604c6eccf04f8d5ae7e75642696ef0ecc856733b23949b588`.
- Recent commits: `a4628bc` (`fix(test): separate bundled storage coverage`), `0b9bc34` (`fix(pr): address PR #79 review`).
- Protected extensions check: `git diff HEAD -- extensions/sql-memory/ extensions/turn-memory/` empty (byte-identical).
- Direct command & log observations:
  - `bun run test` (manifest dispatcher: `test:vitest && test:bundled && test:bun && test:sqlite-runtime`): exit `0` — `test:vitest` 110 passed | 1 skipped (1548 passed | 34 skipped), `test:bundled` 1 passed (62 passed), `test:bun` 102 pass / 0 fail across 4 files, `test:sqlite-runtime` passed (v26.3.0).
  - Focused vitest (`bun --bun vitest run extensions/sql-memory/ extensions/turn-memory/ extensions/index.test.ts scripts/codex-plugin.test.ts extensions/workflow-state/confined-fs.test.ts skills/b-save/scripts/save-apply.test.ts scripts/commands-mirror.test.ts`): exit `0` — 18 passed (219 passed | 1 skipped).
  - Literal `bun test` (independent supervisor run, verified directly at `/tmp/buck-p1-raw-bun.K2wlQ4.log`): **FAILED / TIMED OUT at 150s** (non-green gate blocker — see Gate Blockers below).
  - `bun run guardrails:check` (`bun skills/b-guardrails-check/scripts/check.ts`): exit `1` — `unit_test_gate=pass` (exit `0`), `complexity_gate=pass` (6 baseline hotspots, 0 new violations), **`global_ratchet=fail`** (`coverage command failed (exit 1)`). Independently proven baseline coverage crash verified directly at `/tmp/p1-baseline-coverage.log` lines 60–79 (non-green gate blocker — see Gate Blockers below).
  - Isolated-HOME installer check (`HOME=$ISO_HOME bun scripts/install.ts && HOME=$ISO_HOME bun scripts/install.ts --verify`): exit `0`, 22/22 shipped storage files `ok`, 347/347 managed surfaces `linked-here` across all 7 harnesses (`pi`, `omp`, `claude`, `codex`, `opencode`, `grok`, `agy`).
  - `bun run subject-lifecycle:check`: exit `0`, `{"ok":true,"violations":[]}`.
  - `bunx tsc --noEmit`: 0 errors in any Phase 1 modified or newly added code line.
  - Confinement production-caller audit (`rg -n 'confinedFileTools|workflowExecutionTool|confined-fs|child-tools|restrictedChildTools' extensions/ skills/ scripts/ plugins/ docs/` + reading `extensions/workflow-state/index.ts:85-87`): `extensions/workflow-state/child-tools.ts:51` (`restrictedChildTools`) has **0 production callers**; all 5 call sites are in `extensions/workflow-state/confined-fs.test.ts:72, 124, 175, 212, 223`.
  - Case-insensitive `rg -i` sweep across active `skills/`, `prompts/`, `commands/`, `extensions/`, `docs/`, `plugins/buck-workflow/`, `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `site/`, `scripts/`.

### Gate Blockers (Independent of Phase 1 In-Plan Fixes — NOT Green, NOT Silently Overridden)

Per `b-proof-of-done` and `rules.md` §4–§5, neither failing gate below may be reported as green, and neither is to be hacked around by altering unrelated baseline tooling or weakening guardrails inside Phase 1:

1. **Required `global_ratchet` failure (`bun run guardrails:check`) — pre-existing baseline v8-coverage crash at `a4628bca`:**
   - **Command:** `bun run guardrails:check` (`bun skills/b-guardrails-check/scripts/check.ts` → `bun --bun vitest run --coverage --coverage.reporter=lcov`)
   - **Exit code:** `1` (`status: "fail"`, `gates.global_ratchet: "fail"`, `diagnostics: ["coverage command failed (exit 1)"]`; `unit_test_gate: "pass"` exit `0`, `complexity_gate: "pass"`).
   - **Baseline crash log (verified directly):** `/tmp/p1-baseline-coverage.log` lines 60–79 (run against clean baseline `a4628bca` in `/tmp/p1-baseline-wt`):
     `RangeError: Maximum call stack size exceeded.` at `undefined.mergeRangeTrees` (`node_modules/@bcoe/v8-coverage/src/lib/merge.js:177:19`) / `nextChild` (`:346:9`) / `mergeRangeTreeChildren` (`:314:16`) ← `readCoverageFiles` (`vitest/dist/chunks/coverage.DM_a_rWm.js:762:18`) ← `generateCoverage` (`@vitest/coverage-v8/dist/provider.js:32:13`), ending `error: "vitest" exited with code 1` (line 79).
   - **Disposition:** Independent pre-existing baseline blocker, **not** an in-plan Phase 1 regression. Do not run guardrails fixes targeting this baseline crash inside Phase 1; requires a separate follow-up fix or an explicit operator override recorded as failed-and-overridden.

2. **Literal `bun test` failure — Vitest/Bun split incompatibility (`bun run test` is the passing manifest dispatcher):**
   - **Command:** literal `bun test` (as written in `phase-1-prune-and-move-extras.md` AC 4 and `rules.md` §4)
   - **Exit code:** timed out at `150s` after Vitest-only API failures (non-zero / incomplete).
   - **Observed stdout/stderr log (verified directly):** `/tmp/buck-p1-raw-bun.K2wlQ4.log`:
     - Line 11: `extensions/buck-mode.test.ts:239` — `TypeError: vi.mocked is not a function. (In 'vi.mocked(api.setModel)', 'vi.mocked' is undefined)` (and line 21 at `:287`)
     - Line 36: `extensions/omp-models.test.ts:6` — `TypeError: vi.hoisted is not a function. (In 'vi.hoisted(() => ({ createAgentSessionMock: vi.fn() }))', 'vi.hoisted' is undefined)`
     - Line 64: `extensions/typebox-check.test.ts:9` — `TypeError: vi.hoisted is not a function. (In 'vi.hoisted(() => ({ checkSpy: vi.fn() }))', 'vi.hoisted' is undefined)`
     - Also line 49 (`extensions/plan-artifact.test.ts:193` `vi.mocked` undefined) and line 77 (`extensions/index.test.ts:136` `ExpectArrayContaining` length error) before timing out at 150s.
   - **Passing manifest dispatcher:** `bun run test` (`bun run test:vitest && bun run test:bundled && bun run test:bun && bun run test:sqlite-runtime`) exited `0` (all four manifest test commands green).
   - **Disposition:** Independent runner/contract mismatch blocker, **not** a Phase 1 regression. Literal `bun test` is NOT green; clearing AC 4 requires explicit operator acceptance of `bun run test` as the repo's manifest-dispatched test command (without silently editing `rules.md`).

### Completion Matrix

| Step / Criterion | Status | Evidence |
|---|---|---|
| Step 1 — Delete 6 dead prompts + `commands/` symlinks (`b-kickoff`, `b-grill-with-docs`, `git-clean-orphans`, `b-kamal-release`, `b-present`, `b-loop`) | ✅ complete | All 12 paths verified absent on disk; `scripts/commands-mirror.test.ts` passes (42 prompts ↔ 42 symlinks). |
| Step 2 — Delete 7 dead skills (`rails-app`, `llm-wiki-vault`, `run-in-idle-pane`, `pi-rpc`, `anthropic-svn`, `b-present`, `b-loop`) + orphaned `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md` | ✅ complete | All 7 skill directories and `ANTHROPIC_DENOISE_SYSTEM_PROMPT.md` verified absent; `scripts/serve-presentations.ts` legitimately retained (`package.json` `presentations:serve` and `site:serve` + `b-blueprint`) with `/b-present` refs cleaned. |
| Step 3 — Delete dead extensions (`zai-discount-banner`, `b-kamal-release`, `buck-loop`), unwire from `extensions/index.ts`, preserve live dependencies | 🔄 partial | All 3 extension directories/files deleted and unwired (`extensions/index.ts`, `extensions/git-exec.ts`, `extensions/extension-activity.test.ts`); `sql-save.ts` relocated to `extensions/sql-save.ts`. **Two in-plan defects:** (a) the 4 pure `sql-save` test files (507L, zero `buck-loop` imports: `sql-save.test.ts`, `sql-save-guards.test.ts`, `sql-save-store.test.ts`, `sql-save-adapters.test.ts`) were deleted instead of relocated alongside `extensions/sql-save.ts`; (b) newly added `extensions/workflow-state/child-tools.ts:51` (`restrictedChildTools`) has **0 production callers** (all 5 call sites are in `confined-fs.test.ts`) — it is a test-only wrapper placed in production code and misdescribed as active nested-session confinement, whereas `confined-fs.test.ts` should exercise the retained `confinedFileTools` / `workflowStateTool` / `workflowExecutionTool` exports directly (matching `execution.test.ts`) without implying native orchestration inherits this isolation. |
| Step 4 — Move `manage-herdr-panes` and `product-tour` to `extras/` and remove from default `skills/`, `prompts/`, `commands/`, `plugins/buck-workflow/` | ✅ complete | `extras/skills/manage-herdr-panes/SKILL.md` (`f0a8085e…`), `extras/skills/product-tour/SKILL.md` (`18a7abaac…`), and `extras/prompts/product-tour.md` (`../skills/product-tour/SKILL.md` resolves cleanly) all present; originals and `commands/product-tour.md` removed; isolated-HOME `install.ts --verify` excludes `extras/`. |
| Step 5 — Update all active references across repo & `plugins/buck-workflow/` | 🔄 partial | `plugins/buck-workflow/` removed `b-present` and `run-in-idle-pane` and passes `scripts/codex-plugin.test.ts`; **missing / defective:** case-insensitive sweep found active `Buck-loop` refs in `skills/b-review/SKILL.md:292`, `plugins/buck-workflow/skills/b-review/SKILL.md:292`, `docs/sql-memory.md:122,126,130,134,142`; dead link `../howto/recover-buck-loop.md` in `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15`; `docs/buck-workflow.md` regressions (`:202` truncated mid-word `b-plan recomm`, `:204-208` stale `STAGE_TOOLS`/`b-loop` bullets, `:412-413,:427-428` duplicate `/b-grill-me` Mermaid nodes, `:541-542` deleted `/buck-models` entry + `6. → 9.` jump, `:1783` `"Four"` above 5 rows); `site/index.html` empty `.skill-card` (`:789-791`) and duplicate `/b-grill-me` card (`:770-781`); `docs/howto/install-bubblewrap-for-restricted-stages.md:3` implies current child stages run through `workflow_exec`. |
| AC 1 — All 12 targeted items removed with zero dangling active references | 🔄 partial | Files removed, but dangling active references and broken doc/HTML edits remain (see `iterate-phase-1-prune-and-move-extras.md` Critical Issues 3–5). |
| AC 2 — `manage-herdr-panes` & `product-tour` moved to `extras/` | ✅ complete | Verified on disk and excluded from default install (`HOME=$ISO_HOME bun scripts/install.ts --verify`, exit `0`). |
| AC 3 — `extensions/sql-memory/` and `extensions/turn-memory/` intact and passing | ✅ complete | `git diff HEAD -- extensions/sql-memory/ extensions/turn-memory/` is empty; focused vitest (18 files, 219 passed | 1 skipped) and full `bun run test` pass. |
| AC 4 — `bun test`, `bun run guardrails:check`, `scripts/codex-plugin.test.ts`, and `install.ts --verify` pass | ❌ missing (gate blockers) | `bun run test` (manifest dispatcher, exit `0`), `scripts/codex-plugin.test.ts`, and isolated-HOME `install.ts --verify` (exit `0`) pass; **two independent gate blockers remain non-green:** (1) `bun run guardrails:check` exits `1` on required `global_ratchet=fail` (pre-existing baseline v8-coverage crash at `a4628bca`, `/tmp/p1-baseline-coverage.log:60-79`); (2) literal `bun test` fails Vitest suites (`vi.mocked`/`vi.hoisted` undefined) and times out at 150s (`/tmp/buck-p1-raw-bun.K2wlQ4.log:11,36,64`). Neither is treated as green. |
| Decision Closure — Material risk 1 (`extensions/buck-loop/` removal vs `sql-memory`, `state_machine`, `typed-output`, `b-save`, `workflow-state`) | 🔄 partial | `sql-memory`, `turn-memory`, `state_machine`, `typed-output`, `workflow-state` imports and `bun run test` pass; **in-plan gaps:** (a) deleting the 4 pure `sql-save` test files drops verification of the `b-save` ↔ `sql-save` receipt/security boundary; (b) `extensions/workflow-state/child-tools.ts` is dead production code wrapping confinement APIs for tests only (should be removed in favor of direct calls in `confined-fs.test.ts`). |
| Decision Closure — Material risk 3 (`plugins/buck-workflow/` Codex parity) | ✅ complete | `scripts/codex-plugin.test.ts` passes (bundled `save-apply.ts` resolves `../../../../../extensions/sql-save.js`). Note: when fixing `skills/b-review/SKILL.md:292`, update `plugins/buck-workflow/skills/b-review/SKILL.md:292` in lockstep. |

### Review Axes
- **Spec / acceptance-contract axis worst finding:** Critical — (1) 4 pure `sql-save` unit/guard/store/adapter test suites (507L, zero `buck-loop` imports) were deleted when relocating live `extensions/sql-save.ts`; (2) `extensions/workflow-state/child-tools.ts:51` introduces a test-only production wrapper with 0 production callers while misstating active nested-stage confinement; (3) active `Buck-loop` references, dead `recover-buck-loop.md` link, `docs/buck-workflow.md` truncation/deleted `/buck-models`/stale `STAGE_TOOLS`, and malformed/duplicate `site/index.html` cards remain. Separately, two independent gate blockers (`global_ratchet=fail` baseline crash and literal `bun test` Vitest incompatibility) remain non-green.
- **Standards axis worst finding (sequential fallback pass, seeded with `skills/code-review-universal/reference/{typescript,code-quality-universal}.md` and diff-scoped `skills/code-smells/docs/{dead-code,duplicate-code,speculative-generality}.md`):** High — dead test-only production wrapper (`extensions/workflow-state/child-tools.ts`, 0 production callers; *Dead Code* / *Speculative Generality*), malformed empty HTML card (`site/index.html:789-791`), and duplicated UI/Mermaid elements (`site/index.html:770-781`, `docs/buck-workflow.md:412-413,427-428`; *Duplicate Code*); Medium — inline `bun -e` dynamic import relative to `cwd` (`skills/b-blueprint/SKILL.md:208`) replacing a tested CLI script (`retain-package.ts`); Low — dead/unreferenced loop-only exports (`sqlMode`, `saveDirective`, `writeReceipt`, `probeSql`, `resumeSaveDecision`, `import.meta.main` CLI) carried over in `extensions/sql-save.ts` (out-of-plan cleanup candidate once tests are restored).
- **Cross-axis ranking:** none (per-axis reporting only — never merged into one ranked list).

### Verification Status
- Goal achieved: partial (all deletions/moves landed cleanly and `bun run test` passes, but `sql-save` test coverage was dropped, a test-only production wrapper `child-tools.ts` was introduced, doc/HTML sweep left defects, and two independent gate blockers remain non-green).
- User goal: partially met — Phase 1 removes all 12 dead items and moves both opt-in utilities while preserving `sql-memory`, `turn-memory`, `workflow_state`, and multi-harness installs, pending `/b-iterate` on the 5 in-plan defects and explicit disposition of the two independent gate blockers.
- Scope adhered: yes (reversible calls bounded: `BUCK_STAGE_KEYS` keeps historical `choice`/`present` for config compatibility; `save-preflight.ts` keeps `"buck-loop"` as reserved storage namespace; `scripts/serve-presentations.ts` retained because `package.json` and `b-blueprint` still use it).
- Out-of-scope changes: none.

### Guardrails Verdict
- Contract: `durable`
- Contract version: `2`
- Status: `fail` (NOT green — independent pre-existing baseline v8-coverage crash at `a4628bca`, verified at `/tmp/p1-baseline-coverage.log:60-79`, exit `1`)
- Gates: `unit_test_gate=pass` (exit `0`), `functional_test_gate=skipped`, `lint_gate=skipped`, `patch_gate=advisory`, `global_ratchet=fail` (`coverage command failed (exit 1)`), `complexity_gate=pass` (`hotspots_remaining=6`, `baseline_size=6`, `new_violations=[]`, `hard_ceiling_violations=[]`)

### User Goal Analysis
- Goal: Streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog with a verified `manifest.json`, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.
- Met (Phase 1 slice): All 12 targeted items removed; `manage-herdr-panes` and `product-tour` moved to `extras/`; `extensions/sql-memory/` and `extensions/turn-memory/` untouched and passing; Codex bundle and isolated-HOME multi-harness install verified green; `bun run test` green.
- Partial: `extensions/sql-save.ts` preserved without its 4 pure test suites; `extensions/workflow-state/child-tools.ts` added as a test-only wrapper in production code; active doc/skill reference scrub missed capitalized `Buck-loop` and introduced edit defects in `docs/buck-workflow.md` and `site/index.html`; two independent gate blockers remain non-green.
- Missing: Phase 2–7 work (outside Phase 1 scope).
- Verdict: partially met (for Phase 1 slice).

### Documentation Impact
- **Domain language contradiction (`CONTEXT.md`):** Root `CONTEXT.md` (`# Buck Workflow Presentation Context`, lines 1–132, with 13 `b-present` entries on lines 75–131) still describes the removed `b-present` multi-page Presentation Package as active behavior.
- **Superseded ADRs (`docs/adr/`):** `docs/adr/0002-observably-invoked-happy-path-loop.md` and `docs/adr/0003-checkpoint-trusts-durable-artifacts.md` describe the retired `buck-loop` runner and should carry supersession notes; `docs/adr/0004-workflow-state-trusted-access.md:5` still frames `SQL_MEMORY_URL` as `In /buck-loop` and its Consequences section describes `workflow_exec` without noting that no live command currently wires it after `/buck-loop` retirement.
- **Recommended:** Run `/b-docs` before `/b-save` (after `/b-iterate` and re-review clear the in-plan defects). Non-blocking; not in `iterate-*.md`.

### How-to Impact
- `docs/howto/install-bubblewrap-for-restricted-stages.md:3` is covered in Critical Issue #2 of `iterate-phase-1-prune-and-move-extras.md` so it does not claim current restricted child stages execute via `workflow_exec` (native orchestration does not wire `workflow_exec`). No new user-facing CLI or flag ships in Phase 1 (`--extras` ships in Phase 4).
- Recommended: none beyond Critical Issue #2 (or let `/b-docs` follow `/b-howto` if `install-bubblewrap-for-restricted-stages.md` should be retired/archived alongside ADR 0004's `workflow_exec` note).

### Issue Classification
- **In-plan issues (implementation defects → `/b-iterate`; written to `iterate-phase-1-prune-and-move-extras.md`):**
  1. Critical: 4 pure `sql-save` test files (507L, zero `buck-loop` imports) deleted alongside `extensions/buck-loop/` despite relocating live `extensions/sql-save.ts`.
  2. Critical: Test-only production wrapper `extensions/workflow-state/child-tools.ts:51` has 0 production callers (all 5 references are in `confined-fs.test.ts`); delete `child-tools.ts`, exercise `confinedFileTools` / `workflowStateTool` / `workflowExecutionTool` / `resolveTrustedContext` directly from `confined-fs.test.ts` (preserving 100% coverage), and stop implying native orchestration inherits this isolation (including `docs/howto/install-bubblewrap-for-restricted-stages.md:3`).
  3. Critical: `docs/buck-workflow.md` editing regressions (`:202` truncated mid-word `b-plan recomm`, `:204-208` stale `STAGE_TOOLS`/`b-loop` bullets, `:412-413,:427-428` duplicate `/b-grill-me` Mermaid nodes, `:541-542` deleted live `/buck-models` item + `6. → 9.` jump, `:1783` `"Four"` above 5-row table).
  4. Critical: Remaining active `Buck-loop` references in `skills/b-review/SKILL.md:292`, `plugins/buck-workflow/skills/b-review/SKILL.md:292`, `docs/sql-memory.md:122,126,130,134,142`, and dead relative link `../howto/recover-buck-loop.md` in `docs/adr/0003-checkpoint-trusts-durable-artifacts.md:15`.
  5. Critical: `site/index.html` empty `<div class="skill-card"></div>` (`:789-791`) and duplicate `/b-grill-me` card (`:770-781`).
  6. Warning: Stale counts/numbering/empty heading/plural comment (`README.md:266`, `docs/extension-loading.md:139,145,163-167`, `AGENTS.md:95`, `skills/_shared/themes/blueprint/design-brief.jsonc:5` + plugin copy).
  7. Warning: `skills/b-blueprint/SKILL.md:208` inline `bun -e` `./skills/_shared/storage/consumers.ts` command drops skill-relative resolution and the deleted `retain-package.test.ts` CLI test.
- **Independent gate blockers (NOT in-plan fixes; NOT green; NOT in `iterate-*.md`):**
  1. Required `guardrails:check` `global_ratchet=fail` (exit `1`) — pre-existing baseline v8-coverage crash at `a4628bca` (`/tmp/p1-baseline-coverage.log:60-79`).
  2. Literal `bun test` failure/timeout at `150s` — Vitest-only suites fail under raw `bun test` (`/tmp/buck-p1-raw-bun.K2wlQ4.log:11,36,64`); `bun run test` is the passing manifest dispatcher (exit `0`).
- **Out-of-plan issues (scope discoveries → fresh `/b-plan`; NOT in `iterate-*.md`):**
  1. Pre-existing `skills/` vs `plugins/buck-workflow/skills/` file drift outside Phase 1's touched files (`b-save/SKILL.md:22`, `_shared/storage/*`, `b-pr/scripts/pr-preflight.ts`, `code-review-universal/scripts/pr-analyzer.py`, `skill-explainer/scripts/render.py`, missing `ensure-context-store.ts`).
  2. Dead loop-only exports in `extensions/sql-save.ts` (`sqlMode`, `saveDirective`, `writeReceipt`, `probeSql`, `resumeSaveDecision`, CLI `import.meta.main`) — cleanup candidate after its 4 test suites are restored.
  3. Retained unwired confinement modules `extensions/workflow-state/confined-fs.ts` and `extensions/workflow-state/execution.ts` — currently preserved library modules under `rules.md` §2 (`workflow-state`), but have no remaining production caller after `/buck-loop` retirement; evaluate in a separate `/b-plan` whether to wire into a future runner or retire them.
  4. Historical `BUCK_STAGE_KEYS` (`"choice"`, `"present"`) in `extensions/omp-models.ts:199,202` kept for config compatibility (reversible call; way out: remove with tolerant config parser/migration).
  5. Historical `Buck-loop` error strings in protected `extensions/sql-memory/index.ts:362,373` (and fixtures in `index.test.ts`, `notice.test.ts`) — intentionally untouched because `extensions/sql-memory/` is protected in Phase 1.

### 6-Step Completion Audit (`b-proof-of-done`)
1. **Objective restated:** AC 1–4 of `phase-1-prune-and-move-extras.md` plus `rules.md` invariants.
2. **Evidence mapped:** Every criterion mapped above to direct current-state file reads, `git diff`, `rg -i`, `bun run test`, `bun run guardrails:check`, isolated-HOME `scripts/install.ts --verify`, `/tmp/p1-baseline-coverage.log:60-79`, and `/tmp/buck-p1-raw-bun.K2wlQ4.log:11,36,64`.
3. **Current state inspected:** Verified uncommitted working tree matches `phase-1-fingerprints.txt` (173/173 hashed rows, 0 source mutations).
4. **Verification scope matched claim scope:** Exercised manifest test dispatch, guardrails, isolated-HOME installer verify, production-caller grep for `child-tools.ts`, and case-insensitive `rg`, and directly read both baseline/raw-bun failure logs.
5. **Uncertainty / failed gates treated as not-yet-achieved:** Both `global_ratchet=fail` and literal `bun test` are recorded explicitly as non-green gate blockers (never reported as green or silently overridden); dropped `sql-save` tests and test-only production wrapper `child-tools.ts` are flagged as Critical in-plan defects.
6. **Completeness:** Full review completed without truncation.

### Verdict
**Needs work** — 5 Critical in-plan issues and 2 in-plan Warnings recorded in `.context/2026-12-11.workflow-reorg-and-tommy-adoptions/iterate-phase-1-prune-and-move-extras.md` (`recommended_workflow: none`), **plus 2 independent non-green gate blockers** (`bun run guardrails:check` `global_ratchet=fail` baseline crash and literal `bun test` Vitest incompatibility).

### Recommended Next Step
Run `/b-iterate` against `iterate-phase-1-prune-and-move-extras.md` (fixing ONLY the 5 Critical in-plan issues and 2 Warnings — do NOT alter guardrails or chase the pre-existing `a4628bca` v8-coverage crash), then re-run `/b-review` against `phase-1-prune-and-move-extras.md`. After in-plan defects pass re-review, obtain explicit operator disposition on the two independent gate blockers (v8-coverage baseline crash + `bun run test` vs literal `bun test`) and run `/b-docs` before `/b-save` and `/b-commit`.
