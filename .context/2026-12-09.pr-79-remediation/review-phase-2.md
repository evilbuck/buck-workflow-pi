---
status: active
date: 2026-12-09
subject: 2026-12-09.pr-79-remediation
addresses: phase-2-sqlite-lock-and-tests.md
plan: plan-fix-pr-79.md
from_review: b-review
verdict: Pass with warnings
review_cycle: 1
baseline_commit: 1661096aa6c84e79cdd2222115dbf95e52480285
implementation_commit: null
implementation_fingerprint: f8d001647c49686087dcaa7ebbdc9e7a47d4a607e9016d601019f030a42857de
fingerprint_recipe: sha256 over canonical JSON {slice, plan, subject, baseline_commit, implementation_commit, paths{path: git hash-object working-tree bytes}, deleted[]}; review report and bookkeeping excluded; implementation is uncommitted at review time
supersedes: []
acceptance_judgment: verified
acceptance_judgment_reason: Native Jev (openrouter/typesafe/jev-1.14-20261014) accepted AC-4 0.91, AC-5 0.81, AC-6 0.93, AC-7 0.88; see the phase's Acceptance judgment table for the failed ballots and reassessments.
---

## Plan Path Review: Phase 2 — SQLite Kernel-Released Lock and Lock Test Matrix

### Slice identity
- Subject: `2026-12-09.pr-79-remediation`
- Slice: `.context/2026-12-09.pr-79-remediation/phase-2-sqlite-lock-and-tests.md`
- Plan: `.context/2026-12-09.pr-79-remediation/plan-fix-pr-79.md`; phases overview: `plan-fix-pr-79-phases.md`
- Review cycle: 1
- Baseline commit: `1661096aa6c84e79cdd2222115dbf95e52480285` (Phase 1 checkpoint; current HEAD)
- Implementation commit: none (uncommitted working tree at review time)
- Branch: `feat/show-the-proof`

### Implementation fingerprint (actual bytes, not HEAD alone)
| In-scope path | OID |
|---|---|
| `skills/_shared/storage/file-store.ts` | `400552b4c954a06ec297c4990bfd5e3c073fb20c` |
| `skills/_shared/scripts/workflow-state.ts` | `51c2fa4c2c4fe90078f9588c8a7db0bbdb10e5ae` |
| `skills/_shared/scripts/file-store.test.ts` | `0653f05931958ef64f7f8da3fb79a253d0c9ad47` |
| `plugins/buck-workflow/skills/_shared/storage/file-store.ts` | `400552b4c954a06ec297c4990bfd5e3c073fb20c` |
| `plugins/buck-workflow/skills/_shared/scripts/workflow-state.ts` | `51c2fa4c2c4fe90078f9588c8a7db0bbdb10e5ae` |
| `plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts` | `0653f05931958ef64f7f8da3fb79a253d0c9ad47` |

Canonical fingerprint (sha256 of the canonical JSON): `f8d001647c49686087dcaa7ebbdc9e7a47d4a607e9016d601019f030a42857de`.

### Verdict
**Pass with warnings** — zero in-plan issues. The lock is now a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite`; release and crash recovery are the kernel's. The retired lock-file protocol is removed, the one-time legacy migration fails closed, `close()` is wired through both file adapters, and the step-7 test matrix passes in both canonical and bundled copies.

### Completion matrix
| Criterion | Status | Evidence |
|---|---|---|
| AC-4 — SQLite transaction lock, old lock methods and lock-file protocol gone, `close()` ends transaction + connection, `openStore` wires both file adapters | complete | `file-store.ts:704-725` `#acquireLock` runs `BEGIN IMMEDIATE`; `:143-154` `close()` ROLLBACKs an active transaction and closes the connection; `workflow-state.ts:372-382` returns `close: () => store.close()` for repo-files and external-files. Grep for `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, `#lock:`, `FileHandle` returns nothing. |
| AC-5 — dead legacy `.lock` removed, live PID throws the named error, unreadable old lock removed, `#publish` has no identity check | complete | `file-store.ts:740-777`; `:568-578` publish comment only. Tests cover dead, live, and old-unreadable cases. |
| AC-6 — step-7 lock matrix plus the rest of `file-store.test.ts` | complete | `bun --bun vitest run skills/_shared/scripts/file-store.test.ts` → 60/60 pass, including second-connection exclusion, cross-process timeout + SIGKILL, SIGKILL mid-staging recovery, two-process barrier, four stores × five batches (generation 20), lane sibling, three legacy cases, `close()` release, and the staging scan ignoring `.lock.sqlite`. |
| AC-7 — bundled files byte-identical | complete | `diff -q` and `git hash-object` equal for all three pairs; bundled suite 60/60; `scripts/codex-plugin.test.ts` 7/7. |
| A-4 — node:sqlite available with non-literal bun:sqlite fallback and named failure | complete for the available-driver path | `loadLockDatabase()` prefers `node:sqlite`, falls back through a non-literal `bun:sqlite` specifier, and throws `file storage requires node:sqlite or bun:sqlite for a crash-safe lock`. The unavailable-both branch is code-review evidence (no runtime can hide the only two drivers here). |
| A-5 — children run TypeScript sources via `execFile("bun", ["-e", code])` | complete | All multi-process cases spawn `bun -e` with the source module path and pass. |
| Verification — no `.lock`/`.lock.claim` created; `.lock.sqlite` is the only new state file and is not staging | complete | Tests assert `.lock` absent after normal operation and migration; `#stagingNames()` still matches only `manifest.next`/`.manifest-*`. |
| Verification — `tsc --noEmit` adds no `file-store.ts` error | complete | The only `file-store.ts` error is the pre-existing `Promise.withResolvers` lib-setting error also present on the baseline. |

### Review axes
- **Spec axis:** no in-plan defect. Every step 5–8 behavior and each AC has current direct evidence. The one wording tension (AC-4's literal `.lock` clause vs AC-5's required migration) is recorded below as out-of-plan.
- **Standards axis:** the code is a straight replacement of one lock protocol with another. `#acquireLock`, `#openLockDatabase`, `#migrateLegacyLock`, `#discardUnreadableLegacyLock`, and `#releaseLock` are small and single-purpose; complexity gate reports 0 new violations and 0 hard-ceiling violations. Retry uses the existing 15 ms loop and the in-process lane is unchanged. No new dependency; the driver is resolved lazily and cached.

### Verification status
- Goal achieved: yes (storage half) — no PID-liveness decision, no reclamation, no delete of a shared lock name; a live holder cannot be displaced.
- Scope adhered: yes — exactly the six declared files changed.
- Out-of-scope changes: none authored here. Unrelated `.context` paths from other subjects remain dirty and were not touched.

### Guardrails verdict
- Contract: durable (version 2)
- Complexity: **pass** — 6 baseline hotspots, 0 new, 0 hard-ceiling.
- Unit test gate: **fail**, but baseline-identical. The full suite on this machine reports 63 unique `FAIL` lines / 61 failed tests; the same 63/61 reproduce on an unmodified `1661096` worktree, and the current failure set adds zero. Coverage is `null` because the unit gate failed; lint/functional are skipped by contract.
- Phase-2 files add no failure. CI on the final head is the deciding run (Phase 3, A-2).

### User goal analysis
- Goal: PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.
- Met: the lock-file protocol and its stale-lock race are gone; the SQLite transaction is kernel-released and covered by single- and multi-process tests.
- Remaining: docs sentence, push, and final-head CI/bot verification (Phase 3). Merge is out of scope.

### Documentation impact
- **None required in this phase.** The plan assigns the documentation sentence to Phase 3 (step 9/10). The lock is internal storage behavior; no user-facing command changed.

### How-to impact
- **None.** No new or changed user-facing action, CLI, or keybinding.

### Issue classification
- **In-plan issues:** none. No `iterate-*.md` is required.
- **Out-of-plan findings (non-blocking; `/b-plan`, not `/b-iterate`):**
  - **O-1:** AC-4 says "the `.lock` path are gone", but AC-5 and the phase's own Implementation Details require a one-time legacy `.lock` migration that reads and deletes that path. The implementation follows the detailed design and the accepted judgment records the behavioral interpretation (the path is gone from the lock protocol). A future plan revision should reword AC-4 to exempt the AC-5 migration.
  - **O-2:** The guardrails baseline on this machine is 61 failed tests across unrelated suites (not only A-2). This phase adds none; Phase 3 must rely on CI for the final head.
  - **O-3 (observation):** `close()` is synchronous and is not part of the `StorageStore` interface; direct `new FileStorageStore(...)` users must close it themselves (tests do). `openStore` covers the production paths.

### Warnings (non-blocking)
- **W-1:** Guardrails unit gate is red only with the pre-existing baseline failures; coverage is therefore unavailable locally.
- **W-2:** The phase's verification bullet lists the `stat` import as removed, but the legacy unreadable-lock grace check needs `mtimeMs`, so `stat` remains. The other listed imports (`link`, `open`, `FileHandle`, `Stats`) are gone.
- **W-3:** The bundled test file is outside the default vitest include; it was verified with a scoped config that mirrors `vite.config.ts` and passes 60/60.
- **W-4:** Unrelated dirty `.context` paths from other subjects are preserved and excluded from the phase checkpoint.

### Recommended next step
`/b-save` → `/b-commit` (local checkpoint, no push). Then Phase 3 for the docs sentence, push, and final-head CI/bot verification.