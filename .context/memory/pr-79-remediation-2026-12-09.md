---
date: 2026-12-09
domains: [implementation, docs, workflow]
topics: [b-proof-of-done, b-build, b-review, bundle-parity, pr-79, turn-memory]
subject: 2026-12-09.pr-79-remediation
artifacts:
  - phase-1-skill-text-consistency.md
  - review-phase-1.md
related: []
priority: high
status: active
---

# PR #79 remediation — Phase 1 skill text consistency

## User Goal

PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.

## What shipped

- Phase 1 of the PR #79 remediation (Markdown only): the `b-proof-of-done` skill now names a failed required gate with an authorized fix under **Still actionable**, and the **Proven** route records an explicit user override — the receipt shows that gate as failed and overridden and never as passed.
- Phase 2: `FileStorageStore` now locks with a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite`; the lock-file protocol, PID liveness, reclamation, and publish identity check are gone. `close()` rolls back an active transaction and closes the connection, and `openStore` wires it for both file adapters. A one-time legacy `.lock` migration removes a dead PID, refuses a live one, and discards an old unreadable lock.
- Phase 2 tests: the step-7 matrix covers second-connection exclusion, cross-process timeout, `SIGKILL` release, `SIGKILL` mid-staging recovery, two-process barrier, four-store × five-batch serialization (generation 20), the in-process lane, all three legacy-migration cases, `close()` release, and `.lock.sqlite` surviving the staging scan. Canonical and bundled `file-store.test.ts` each pass 60/60.
- Phase 3 docs: `docs/oh-my-pi.md:111` now says delivery handlers persist in the background, shutdown waits at most one second for pending writes, and the user is warned when writes are still pending. This matches `extensions/token-attribution/index.ts` (`void database().insert`, `SHUTDOWN_DRAIN_MS = 1_000`, "still pending at shutdown" warning).
- Phase 3 final-head CI (head `b530189`): lifecycle and guardrails passed; Unit tests failed in the four-store case because `COMMIT` returned `SQLITE_BUSY`. `#releaseLock` now retries a busy commit within `lockTimeoutMs`; canonical and bundled tests pass 61/61. AC-9 awaits the re-pushed head.
- Bot hardening: `close()` defers while an operation is in flight; a failed release after publish no longer fails the write; test spawn errors, holder reaping, staging polling, root chmod, and probe windows were hardened. The legacy idle-process finding is A-6 out-of-scope; the bundle exclusion is deliberate.
- Cycle-4: `#operations` counts from lane entry so close cannot skip queued writers; lock-open errors preserve their cause; the docs sentence names the deferred warning; phase step 10 records the completion-record push; the plan next step points at Phase 3. Out-of-plan bot threads remain: the Codex-bundle request and the prior proof-of-doneness findings.
- Final head `480ce7f3c33fac91be385155caedf048201df44d` (run `48479126120`): Unit tests pass, Subject lifecycle pass, Guardrails contract fail with the pre-existing 61-failure coverage baseline (A-2 concurrency test). AC-9 stays open; the failure is recorded in the PR conversation; no storage fix attempted and the subject is not closed.
- `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` were copied over their `plugins/buck-workflow/skills/` bundle copies so each pair is byte-identical; `b-proof-of-done` was deliberately not added to the bundle.
- Two unrelated turn-memory files (`066fc3f2…`, `b08e346c…`) were removed from the branch.
- `docs/buck-workflow.md:1458-1459` route mirror refreshed to match the skill text.

## Verification

- AC-1: read-back of `skills/b-proof-of-done/SKILL.md:57-59,63` — both routes carry the new cases and the never-a-pass sentence survives at `:81`.
- AC-2: `git hash-object` equal for both canonical/bundled pairs (`fa135087…`, `70b5470e…`); `diff -q` reports no difference.
- AC-3: both turn-memory files are tracked deletions and absent from the working tree.
- A-3: `bun --bun vitest run scripts/codex-plugin.test.ts` — 7/7 pass.
- Independent review `.context/2026-12-09.pr-79-remediation/review-phase-1.md` — Pass with warnings, zero in-plan issues; retained revision `da6f3303-040e-4a4e-a422-edff0c7f3c1a`, fingerprint matches the current in-scope bytes.
- Native Jev acceptance (2026-12-09 repair, model `openrouter/typesafe/jev-1.14-20261014`): AC-2 `0.90`, AC-3 `0.95` on batch `jdgb-15eed742374c58ea`; AC-1 `0.96` on line-precise reassessment batch `jdgb-15eed757008c58ee` after an initial `0.06`. All accepted at the `>= 0.7` cutoff; the earlier unsupported stamps were reset and did not count.
- Phase 2 native Jev acceptance: AC-5 `0.81`, AC-7 `0.88` on batch `jdgb-15eee09bff8c5971`; AC-6 `0.93` on reassessment `jdgb-15eee0abbccc5975`; AC-4 `0.91` on behavioral reassessment `jdgb-15eee0c6cf0c5978` after `0.54` and `0.37` (the literal `.lock` clause conflicts with the AC-5 migration).
- Phase 2 bundle identity: `file-store.ts` `400552b4…`, `workflow-state.ts` `51c2fa4c…`, `file-store.test.ts` `0653f059…`; both pairs identical, bundled suite 60/60, `codex-plugin.test.ts` 7/7.
- Guardrails: complexity pass (0 new, 0 hard-ceiling); unit gate red only with the 63 unique `FAIL` lines / 61 failed tests that also fail on the unmodified `1661096` baseline (no phase-2 regression); coverage null locally; CI decides on the final head in Phase 3.

- `skills/b-proof-of-done/SKILL.md` — Read-back :57-59,63: Proven records an explicit user override shown as failed and overridden, never passed; Still actionable names a failed required gate with an authorized fix; :81 keeps 'a failed check ... is never a pass'.
- `plugins/buck-workflow/skills/b-build/SKILL.md` — git hash-object equals canonical skills/b-build/SKILL.md (fa135087565e16ddfc4877d4169255efcfd3d529); diff -q clean.
- `plugins/buck-workflow/skills/b-review/SKILL.md` — git hash-object equals canonical skills/b-review/SKILL.md (70b5470e1559ac2c81065f8b91c2e0fa41bdbd45); diff -q clean.
- `.context/turn-memory/turn-memory/066fc3f2de7b41dc61a822aa6aeeb336.md` — Tracked deletion, file absent from the working tree; included in the phase commit.
- `.context/turn-memory/turn-memory/b08e346c98740b85a5b22d637d82cb6f.md` — Tracked deletion, file absent from the working tree; included in the phase commit.
- `scripts/codex-plugin.test.ts` — bun --bun vitest run scripts/codex-plugin.test.ts: 7/7 pass after the bundle copies changed.
- `docs/buck-workflow.md` — :1458-1459 route mirror updated to name the override path and the failed-gate case; the :491 row still resolves to the :1449 heading.

## Notes

- Guardrails skipped: every phase path is Markdown or a `.context/` bookkeeping deletion (docs-only).
- The earlier `jev` (TypeSafe API key) failure was superseded: acceptance was verified through the native `judgeBatch` route against OpenRouter Jev, not by the evidence list or the independent review.
- Out-of-plan findings surfaced by review, routed to a future `/b-plan`: b-review has no status for a failed-and-overridden gate; the `b-review` pointer drops a `b-proof-of-done` qualifier; "recorded in session memory" is unreachable for standalone tasks; a "complete but not passed" bridge could be stated.
- Cycle-5 record corrections (CodeRabbit, `.context` only): the iterate record now distinguishes the cycle-2 COMMIT rethrow from cycle 3's rollback-and-return release; step 10 reopens already-pushed records with an appending commit when a completion head fails; the final-head grep allows the `#migrateLegacyLock` `.lock` read AC-5 requires and checks the old locking methods instead. No code, skill, or docs change.
- Guardrails flake diagnosed (`diagnosis-guardrails-flake.md`): five unawaited `writeProjection` calls in `extensions/buck-loop/__tests__/loop.test.ts` (the four `retry: 2` markers papered over the same race). Red loop 20/20; `await` falsifier 20/20 green. Commit `149e006` is the test-only fix.
- Final head `149e00639fb7cd281a9cf4d3da78f9da430b34c1`: Unit tests, Guardrails contract, Subject lifecycle policy all pass; CodeRabbit pass; Cursor Bugbot neutral; Cursor router pass.
- All nine acceptance criteria judged one at a time at `149e006` with native Jev `openrouter/typesafe/jev-1.14-20261014`: AC-1 0.92, AC-2 0.95, AC-3 0.94, AC-4 0.90, AC-5 0.93, AC-6 0.95, AC-7 0.96, AC-8 0.92, AC-9 0.93. No failed ballot accepted; cutoff 0.7.
- Subject closed `close-verified`; plan and all three phases `completed`. PR #79 left open and unmerged; Codex-bundle exclusion and the `.context/2026-12-07.proof-of-doneness` findings remain recorded out-of-plan.
