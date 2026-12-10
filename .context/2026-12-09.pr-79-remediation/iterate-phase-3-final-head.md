---
status: active
date: 2026-12-10
subject: 2026-12-09.pr-79-remediation
addresses: phase-3-docs-and-final-head.md
from_review: b-review (final-head CI)
recommended_workflow: /b-build
issues: 1
---
# Iteration: Phase 3 final-head CI

## I-1: `COMMIT` can return `SQLITE_BUSY` under four-process contention

- **Source:** PR 79 `Unit tests` run `48476022766` (job `148911684684`) on head `b53018972abd3a79e29e0ec588f73d02bf5ed406`.
- **Failure:** `skills/_shared/scripts/file-store.test.ts > file storage adapter > serializes four spawned stores writing five batches each` — a spawned store exited 1 because `#releaseLock` threw `database is locked` (`errcode: 5`) from `database.exec("COMMIT")` at `file-store.ts:784`. Locally the same test passed; CI is slower and four processes contend harder.
- **Classification:** in-plan implementation defect. The lock's own retry budget covered acquisition but not release; the phase text's "COMMIT … rethrow" assumed a COMMIT cannot be busy, which the CI run disproves.
- **Fix:** retry a busy `COMMIT` every 15 ms within the same `lockTimeoutMs` budget; roll back and rethrow only on a non-busy error or an exhausted budget. No change to the transaction semantics or the named errors.
- **Regression evidence:** canonical `file-store.test.ts` 60/60; bundled copy byte-identical and 60/60; the four-store case remains the reproduction.
- **Later behavior (cycle 3 supersedes the rethrow):** the retry-and-rethrow above describes the cycle-2 revision only. Cycle 3 made a release failure after publish non-fatal: `#releaseLock` retries a busy `COMMIT` within the budget, then rolls back and **returns without throwing** for an exhausted budget or a non-busy error, because the manifest is already published and the transaction is only the mutex (`skills/_shared/storage/file-store.ts:822-828`). See `review-phase-3-cycle4.md`.