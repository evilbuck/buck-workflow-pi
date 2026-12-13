---
status: active
date: 2026-12-10
subject: 2026-12-09.pr-79-remediation
addresses: phase-3-docs-and-final-head.md
plan: plan-fix-pr-79.md
from_review: b-review
verdict: Pass with warnings
review_cycle: 3
baseline_commit: 1816d5801eaa051fe43156e3b5481abd4e3a9ca7
implementation_commit: null
implementation_fingerprint: 21e59793103ea3ea4feb2faa1304f5871aab64822f14c578dd652e20a515e7f8
fingerprint_recipe: sha256 over canonical JSON {slice, plan, subject, baseline_commit, implementation_commit, paths{path: git hash-object working-tree bytes}, deleted[]}; review report and bookkeeping excluded
supersedes: []
acceptance_judgment: pending-final-head
acceptance_judgment_reason: AC-8 and AC-1 through AC-7 are verified locally; AC-9 requires the next pushed head's Unit tests and Guardrails contract checks and no unresolved bot finding.
---

## Plan Path Review: Phase 3 — cycle 3 (bot-finding hardening)

### Slice identity
- Subject: `2026-12-09.pr-79-remediation`
- Slice: `.context/2026-12-09.pr-79-remediation/phase-3-docs-and-final-head.md`
- Baseline commit: `1816d5801eaa051fe43156e3b5481abd4e3a9ca7` (busy-COMMIT fix, pushed)
- Implementation: uncommitted `close()` deferral, release no-throw, and test hardening
- Branch: `feat/show-the-proof`

### Implementation fingerprint
| In-scope path | OID |
|---|---|
| `docs/oh-my-pi.md` | `6be5a251d7076bef4d7e963f1f3cf26fa085fdb3` |
| `skills/_shared/storage/file-store.ts` | `4ff078303a6f726f28049353c64cea7195ccfdd3` |
| `plugins/buck-workflow/skills/_shared/storage/file-store.ts` | `4ff078303a6f726f28049353c64cea7195ccfdd3` |
| `skills/_shared/scripts/file-store.test.ts` | `66b27d524c62fce06148bb3c2bcdd5242daae5b6` |
| `plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts` | `66b27d524c62fce06148bb3c2bcdd5242daae5b6` |

Canonical fingerprint: `21e59793103ea3ea4feb2faa1304f5871aab64822f14c578dd652e20a515e7f8`.

### Verdict
**Pass with warnings** — the valid in-plan bot findings are fixed; zero remaining in-plan issues. Two bot findings are out-of-plan/deliberate and are recorded, not silently dropped.

### Findings handled
- **Close during an in-flight write (CodeRabbit major):** `close()` now defers while `#operations > 0`; the operation releases the lock, then the deferred close rolls back/ends the connection. A new test holds a 100-revision write, calls `close()` mid-flight, proves the lock is still held, then proves release and a clean second acquisition.
- **Release failure after publish (CodeRabbit major):** `#releaseLock` retries a busy `COMMIT` within `lockTimeoutMs`; on an exhausted budget or a non-busy error it rolls back (and closes a broken connection) without failing the already-published write. The transaction is only the mutex.
- **Spawn-error hang:** `spawnBun` now records `error`, marks the child exited, and wakes waiters, so a missing `bun` fails the test instead of hanging.
- **Holder reaping:** the cross-process timeout test kills and awaits the holder in `finally`.
- **Staging poll:** the crash test polls with a 1 ms timer and stops when the child exits, so exit events are processed.
- **Root chmod bypass:** the unwritable-root case skips when `process.getuid() === 0`.
- **Probe windows:** the second-connection and sibling-lane cases now hold 100-revision batches, widening the observable lock window.

### Findings declined as out-of-plan / deliberate
- **Legacy idle older process (CodeRabbit major):** A-6 explicitly scopes out mixed-version concurrent writers; the upgrade migration only handles a dead, live, or unreadable `.lock`. Fixing this needs a cross-version protocol outside this plan.
- **`b-proof-of-done` absent from the Codex bundle (CodeRabbit minor):** deliberate; the plan forbids bundling it and `scripts/codex-plugin.test.ts` enforces the curated inventory.

### Residual warnings
- **W-1:** The close test proves release/reacquisition, not the driver's internal connection state; `#lockDb` is a true private field. The deferred-close test now covers the concurrency hazard the bot named.
- **W-2:** AC-9 is not yet verified; this review does not claim it. Bots re-review the next pushed head.
- **W-3:** The full local guardrails suite remains baseline-identical (Phase 2 comparison); CI is the deciding run.

### Verification
- Canonical `file-store.test.ts`: 61/61. Bundled copy: byte-identical, 61/61.
- `scripts/codex-plugin.test.ts`: 7/7.
- `docs/oh-my-pi.md:111` unchanged from the accepted AC-8 sentence.

### Recommended next step
`/b-save` → `/b-commit` → push → confirm the required checks and bot findings on the new head.