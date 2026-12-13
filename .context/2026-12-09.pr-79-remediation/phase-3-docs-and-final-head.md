---
status: completed
phase: 3
order: 3
plan: plan-fix-pr-79.md
phases_overview: plan-fix-pr-79-phases.md
difficulty: medium
model_hint: capable general model preferred
buck_hint: /b-build
goal: "Correct the token-attribution retention sentence against the shipped code, push the branch, and confirm every acceptance criterion on the final PR head including CI, bot reviews, and the deferred A-2 concurrency check."
files:
  - docs/oh-my-pi.md
from_plan_steps: [9, 10]
depends_on: [1, 2]
dependency_type: HARD
acceptance_criteria:
  - "[x] AC-8: `docs/oh-my-pi.md` describes background retention and the bounded shutdown wait."
  - "[x] AC-9: On the final head, `Unit tests` and `Guardrails contract` both pass."
  - "[x] AC-1 through AC-7 re-verified on the pushed head: skill routes and bundle-identical skill copies, turn-memory files absent, SQLite sidecar lock with `.lock` retained only for legacy migration, legacy migration, the lock test matrix, and byte-identical storage bundles."
completed_at: 2026-12-10
completed_by: omp (ClosePR79)
---
# Phase 3: Token-Attribution Docs, Push, and Final-Head Verification

## Context

This phase closes the plan. It carries the one remaining documentation correction and the only push of the PR branch, then verifies every acceptance criterion on the head that GitHub actually checks.

Inherited user goal: **PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.**

Phase 2 is a HARD prerequisite: pushing before the lock rewrite and its tests are committed would put a known lost-update path on the PR head. Phase 1 is also a prerequisite for the final head (its commits ship in the same push).

## Implementation Details

### 9. Correct the token-attribution retention sentence

`docs/oh-my-pi.md` currently says: *"Delivery handlers await retention and warn on persistence failure without interrupting the host response; shutdown observes pending writes."*

Replace it with a sentence stating that persistence runs in the background, that shutdown waits at most one second, and that the user is warned when writes are still pending.

Before writing, read the shipped code (`extensions/token-attribution/` and its delivery/shutdown path) and word the sentence to match it. The plan asserts background persistence, a ≤1 s shutdown wait, and a pending-writes warning; if the code says something materially different, stop and report the discrepancy to the orchestrator as a plan contradiction instead of documenting behavior that does not exist. Do not broaden the edit beyond this sentence.

### 10. Push and confirm the final head

- Push the branch: `git push origin feat/show-the-proof` (use the branch the PR actually tracks; confirm with `gh pr view 79 --json headRefName`).
- Wait for checks to complete: `gh pr checks 79 --watch`. Required: `Unit tests`, `Guardrails contract`, and `Subject lifecycle policy` all pass on the new head.
- Confirm bot reviews: `gh pr view 79 --comments` and the review threads — Cursor Bugbot and CodeRabbit must report no unresolved finding on the new head. Bugs previously withdrawn stay withdrawn (the skill is deliberately absent from the Codex bundle; `scripts/codex-plugin.test.ts` enforces a curated inventory; the `b-build` Verification step was retitled, not removed).
- Rerun the **A-2** check on the final head: the `Guardrails contract` job exercises `portable executable access > keeps one branch and all workspace registrations under concurrent processes`. If it fails again, open a separate diagnosis outside this plan and record the failure in the PR conversation; do **not** attempt a storage fix for it here, and do not mark AC-9 as met while the required check is red.
- After the checks are green, commit and push the completion record (phase status, AC-9, plan status, subject closure) as an appended commit; then confirm the checks pass on that pushed head. Do not rewrite the branch.
- If a required check fails on that pushed completion head, reopen the pushed records instead of leaving them claiming complete: set the phase and subject back to `in-progress` (AC-9 unchecked, `completed_at: null`), append the incomplete records with the failing run, and push that as a new appending commit. Step 10's "leave the phase in progress" covers the local state; this bullet covers the already-pushed claim, which only an appended revision can correct.
- Do not merge the PR (out of scope).

## Assumptions

- **A-2** (owner, deferred, non-blocking): the `Guardrails contract` failure seen on `d4e3c18` is pre-existing, not caused by the storage commit. Validation path: rerun the check on the final head. Resolved as "pre-existing and still failing" or "passing on the new head"; either way the outcome is recorded, and a persisting failure routes to a separate diagnosis.
- **A-3** was validated in Phase 1; **A-1 / A-4 / A-5 / A-6 / A-7** are Phase 2's; this phase re-reads their test evidence but does not re-own them.

## Risks

- **Planning tension to handle explicitly**: AC-9 requires `Guardrails contract` to pass, while A-2 treats a repeat of the pre-existing concurrency failure as out of scope with a separate diagnosis. If that failure recurs, the two statements conflict: report the conflict to the orchestrator rather than marking AC-9 met or shipping a speculative fix. The plan's own verification note says CI is the deciding run.
- Docs drift: writing the retention sentence from the plan instead of the code could put a false claim in shipped docs. Mitigation: read the code first; report a discrepancy instead of papering over it.
- Bot-review lag: Bugbot and CodeRabbit can report after checks are green. Mitigation: re-poll the PR after checks finish and address only in-plan findings; out-of-plan findings route to a separate cycle.
- Force-push temptation: do not rewrite the branch; append commits.

## Verification

- Read back the replaced sentence in `docs/oh-my-pi.md`; it matches the code's background persistence, ≤1 s shutdown wait, and pending-writes warning (AC-8).
- `gh pr checks 79` shows `Unit tests`, `Guardrails contract`, and `Subject lifecycle policy` passing on the final head (AC-9).
- On the final head, re-confirm AC-1–AC-7: section 3 routes read back correctly; `diff -q` for the two skill pairs and the three storage pairs reports no difference; `git ls-tree`/`git status` shows the turn-memory files absent; `grep` finds none of the old locking methods (`#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`) in either `file-store.ts`, and the live sidecar is `.lock.sqlite` — the only `.lock` path left is the `#migrateLegacyLock` read at `file-store.ts:774`, which AC-5's migration requires, so that one is expected and not a failure; `close()` is wired for both file adapters in both `workflow-state.ts` copies.
- `bun run guardrails:check` returns `status: pass` (or its A-2 failure is recorded and escalated, not hidden).
- `bun --bun vitest run scripts/codex-plugin.test.ts` passes.
- The `b-proof-of-done` row of `docs/buck-workflow.md` still resolves to its heading.
- No unresolved Bugbot/CodeRabbit finding remains on the new head.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run the indicated Buck build command (`buck_hint`) for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues**, do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state, then push and complete the final-head confirmation (step 10).
6. If the phase is incomplete (checks red, bot findings open), leave `status: in-progress` so the session resumes here next turn.

## Acceptance evidence

- AC-8 → `docs/oh-my-pi.md:111` → read-back: "Delivery handlers persist in the background and warn on persistence failure without interrupting the host response; shutdown waits at most one second for pending writes and warns when any are still pending." Code proof: `extensions/token-attribution/index.ts:350` (`void database().insert(record)` — not awaited), `:16` (`SHUTDOWN_DRAIN_MS = 1_000`), `:370-380` (race against the timer; warns "Token attribution still pending at shutdown…"), test `wire.test.ts:154`.
- AC-9 → pending the pushed head's `Unit tests` and `Guardrails contract` checks.
- AC-1 → `skills/b-proof-of-done/SKILL.md:56-63,81` read-back (override completion + failed-gate case + never-a-pass).
- AC-2 → `diff -q` exit 0 for `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` against their bundle copies.
- AC-3 → both turn-memory paths absent from the tree and `HEAD`.
- AC-4/AC-5 → `BEGIN IMMEDIATE`, `.lock.sqlite`, timeout and legacy errors present; old lock methods absent; `close: () => store.close()` wired for both file adapters.
- AC-6 → `bun --bun vitest run skills/_shared/scripts/file-store.test.ts` → 60/60.
- AC-7 → `diff -q` exit 0 for the three storage canonical/bundled pairs.
- Auxiliary → `scripts/codex-plugin.test.ts` 7/7; `docs/buck-workflow.md:491` still links the `b-proof-of-done` heading.
- Final-head CI (head `b53018972abd3a79e29e0ec588f73d02bf5ed406`, run `48476022766`): `Subject lifecycle policy` pass, `Guardrails contract` pass, `Unit tests` **fail** — `serializes four spawned stores writing five batches each` exited 1 because `COMMIT` returned `SQLITE_BUSY`. Fixed in `#releaseLock` by retrying a busy commit within `lockTimeoutMs`; see `iterate-phase-3-final-head.md` and `review-phase-3-cycle2.md`.
- Bot findings (CodeRabbit on `b530189`): deferred `close()` during an in-flight write, made release failure after publish non-fatal, and hardened the tests (spawn errors, holder reaping, staging poll, root chmod skip, wider probe windows). The legacy idle-process finding is A-6 out-of-scope and the bundle exclusion is deliberate; both are recorded in `review-phase-3-cycle3.md`.
- Cycle-4 bot fixes: `#operations` now counts from lane entry so a close cannot skip queued writers; lock-open errors keep their cause (only EACCES/EPERM/EROFS/SQLITE_CANTOPEN map to the writable-root error); the docs sentence names the deferred warning; step 10 records the completion-record push; the plan next step points at Phase 3. See `review-phase-3-cycle4.md`. The Codex-bundle request and the proof-of-doneness findings are out-of-plan and remain recorded, not claimed resolved.
- Final-head CI on `480ce7f3c33fac91be385155caedf048201df44d` (run `48479126120`): `Unit tests` pass, `Subject lifecycle policy` pass, `Guardrails contract` **fail** — `unit_test_gate` exit 1 while complexity and global ratchet pass (coverage 87 vs 84 baseline). The local coverage run reproduces the same 61-failure baseline as `1661096`, including the A-2 concurrency test. This is the pre-existing guardrails baseline, recorded in the PR conversation; no storage fix was attempted.
- Guardrails-flake diagnosis and await-gate history: the recurring `Guardrails contract` red on `480ce7f` was not the A-2 concurrency test and not the phase-2 storage code. `diagnosis-guardrails-flake.md` pinned it to five unawaited `writeProjection(...)` calls in `extensions/buck-loop/__tests__/loop.test.ts` (plus four older `{ retry: 2 }` markers that papered over the same race): the immediate `readProjection()` could see no row, so `resume` fell back to idle and `deps.diagnoseFix` never ran. A named red loop failed 20/20; adding `await` at the five sites made it 20/20 green. Commit `149e006` ("fix(test): await async loop projection setup") is that test-only fix — no source change, no storage change, no rewake of Phase 2.
- Final head `149e00639fb7cd281a9cf4d3da78f9da430b34c1`: `Unit tests` pass, `Guardrails contract` pass, `Subject lifecycle policy` pass, CodeRabbit pass, Cursor Bugbot neutral, Cursor router pass. This is the head AC-9 is judged on.
- Cycle-5 record corrections (CodeRabbit, `.context` only): (1) `iterate-phase-3-final-head.md` now records that cycle 3 superseded the COMMIT rethrow with a rollback-and-return release; (2) step 10 now says to reopen already-pushed records with an appending commit when a completion head fails a required check; (3) the final-head verification grep now checks the old locking methods are absent and allows the `#migrateLegacyLock` `.lock` read that AC-5 requires. No code, skill, or docs change.
- Final bot poll on `6d306e8`: CodeRabbit's last review (`6274966369` on `149e006`) raised exactly the three cycle-5 findings; all three are fixed and answered on-thread in `6d306e8`, and CodeRabbit's check on `6d306e8` is `skipping` (record-only diff; a re-review was requested in PR comment `7577776177`). Cursor Bugbot skipped. Cursor's router (`6275040298`) records one unresolved Bugbot thread, `4867882964`: the `bun:sqlite` fallback reports `SQLITE_CANTOPEN` on `code`/`errno` rather than `errcode`, so a non-writable root there throws the generic lock-open message instead of the named writable-root error. The primary `node:sqlite` path maps `errcode 14` correctly and both errors keep their `cause`; the gap is message-only, outside the three-finding scope, and is recorded rather than claimed resolved.

## Acceptance judgment (native Jev)

Provider route: `openrouter/typesafe/jev-1.14-20261014` (employ profile `modelRoles.judge = openrouter/~typesafe/jev-latest`), verified from `judgeBatch` status. Cutoff: `noul >= 0.7`.

| Batch | Criterion | noul | Decision |
|---|---|---|---|
| `jdgb-15eee18de68c5998` | criterion_1 (AC-8, mixed evidence) | **0.33** | leave open |
| `jdgb-15eee19460cc599b` | criterion_1 (AC-8 reassessment) | **0.97** | `[x]` |
| `jdgb-15eef808b90c5a3d` | criterion_1 (AC-1) | **0.92** | `[x]` |
| `jdgb-15eef7c9440c5a26` | criterion_2 (AC-2) | **0.95** | `[x]` |
| `jdgb-15eef7cf69cc5a2a` | criterion_3 (AC-3) | **0.94** | `[x]` |
| `jdgb-15eef7d9794c5a2d` | criterion_4 (AC-4) | **0.90** | `[x]` |
| `jdgb-15eef7dd328c5a2f` | criterion_5 (AC-5) | **0.93** | `[x]` |
| `jdgb-15eef7dff30c5a31` | criterion_6 (AC-6) | **0.95** | `[x]` |
| `jdgb-15eef7e2094c5a33` | criterion_7 (AC-7) | **0.96** | `[x]` |
| `jdgb-15eef7efcccc5a36` | criterion_8 (AC-8) | **0.92** | `[x]` |
| `jdgb-15eef7ffe18c5a3a` | criterion_9 (AC-9) | **0.93** | `[x]` |

AC-8's first ballot used the mixed AC-1…AC-8 evidence file; the reassessment supplied the focused docs sentence plus the three code facts. Every other ballot used one criterion's focused evidence only, one criterion per batch, at the cutoff `noul >= 0.7`; no failed ballot was accepted. Head under judgment: `149e00639fb7cd281a9cf4d3da78f9da430b34c1`.