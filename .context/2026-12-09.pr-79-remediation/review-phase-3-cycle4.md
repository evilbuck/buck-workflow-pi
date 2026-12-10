---
status: active
date: 2026-12-10
subject: 2026-12-09.pr-79-remediation
addresses: phase-3-docs-and-final-head.md
plan: plan-fix-pr-79.md
from_review: b-review
verdict: Pass with warnings
review_cycle: 4
baseline_commit: 3e11ea9764f34b67a0d64ae1b2a0119025be8880
implementation_commit: null
implementation_fingerprint: f48ad57979a0753fd1fd3164ac0fcff977fb3b1e0bda28571d4b5e3ae48ef43a
fingerprint_recipe: sha256 over canonical JSON {slice, plan, subject, baseline_commit, implementation_commit, paths{path: git hash-object working-tree bytes}, deleted[]}; review report and bookkeeping excluded
supersedes: []
acceptance_judgment: pending-final-head
acceptance_judgment_reason: AC-8 and AC-1 through AC-7 are verified locally; AC-9 and the bot-clean requirement need the next pushed head.
---

## Plan Path Review: Phase 3 — cycle 4 (final bot fixes)

### Slice identity
- Subject: `2026-12-09.pr-79-remediation`
- Slice: `.context/2026-12-09.pr-79-remediation/phase-3-docs-and-final-head.md`
- Baseline: `3e11ea9764f34b67a0d64ae1b2a0119025be8880` (all three required checks green)
- Implementation: uncommitted deferred-close counter fix, lock-open error causes, docs warning timing, phase step 10, plan next step
- Branch: `feat/show-the-proof`

### Implementation fingerprint
| Path | OID |
|---|---|
| `docs/oh-my-pi.md` | `83212c4b46175f8d2f2263073c53bff86c243c28` |
| `skills/_shared/storage/file-store.ts` | `601d5b01fa6a2ee0179243652ee7382310433c49` |
| `plugins/buck-workflow/skills/_shared/storage/file-store.ts` | `601d5b01fa6a2ee0179243652ee7382310433c49` |
| `skills/_shared/scripts/file-store.test.ts` | `66b27d524c62fce06148bb3c2bcdd5242daae5b6` |
| `plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts` | `66b27d524c62fce06148bb3c2bcdd5242daae5b6` |

Canonical fingerprint: `f48ad57979a0753fd1fd3164ac0fcff977fb3b1e0bda28571d4b5e3ae48ef43a`.

### Verdict
**Pass with warnings** — the valid in-plan findings are fixed; zero remaining in-plan issues. Out-of-plan findings are listed explicitly and are not claimed as resolved.

### Findings handled
- **Deferred close skipped queued writes (Bugbot):** `#operations` now counts from lane entry, so a close during acquisition or while queued behind another writer is deferred until every queued operation finishes. The last finisher closes the connection.
- **Lock open errors misreported (Bugbot):** EACCES/EPERM/EROFS and `SQLITE_CANTOPEN` keep the named writable-root error; every other cause (corrupt sidecar, full disk, I/O) is reported with its original message and `cause`.
- **Persistence warning timing (CodeRabbit minor):** the doc now says a failure is warned on the next drain, while shutdown reports pending writes.
- **Completion record procedure (CodeRabbit minor):** phase step 10 now requires committing and pushing the completion record after green checks and re-confirming on that head.
- **Stale plan next step (CodeRabbit minor):** the plan now points at Phase 3 and forbids regenerating Phase 2.

### Out-of-plan / declined (not claimed resolved)
- **Ship `b-proof-of-done` in the Codex bundle (CodeRabbit major, AGENTS.md):** deliberate exclusion; the plan forbids bundling it and `scripts/codex-plugin.test.ts` enforces the curated inventory.
- **`.context/2026-12-07.proof-of-doneness` findings (Bugbot + CodeRabbit):** previous subject's closeout records, not this remediation's slice; they route to a separate plan, not this one.

### Verification
- Canonical `file-store.test.ts`: 61/61. Bundled: byte-identical, 61/61. `codex-plugin.test.ts`: 7/7.
- `docs/oh-my-pi.md:111` still states background persistence, the ≤1 s shutdown wait, and the pending-writes warning.

### Recommended next step
Commit and push, then confirm the three required checks and the remaining bot threads on the new head. If only the recorded out-of-plan threads remain, report them as the exact blocker rather than claiming a clean bot result.
