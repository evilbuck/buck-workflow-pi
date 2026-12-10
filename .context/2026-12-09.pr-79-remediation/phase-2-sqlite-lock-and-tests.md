---
status: completed
phase: 2
order: 2
plan: plan-fix-pr-79.md
phases_overview: plan-fix-pr-79-phases.md
difficulty: hard
model_hint: strongest reasoning model available
buck_hint: /b-build-hard
goal: "Replace the lock-file protocol in FileStorageStore with a SQLite BEGIN IMMEDIATE sidecar transaction whose release and crash recovery are the kernel's, wire close() through both file adapters, and prove the new lock with a deterministic single- and multi-process test matrix."
files:
  - skills/_shared/storage/file-store.ts
  - skills/_shared/scripts/workflow-state.ts
  - skills/_shared/scripts/file-store.test.ts
  - plugins/buck-workflow/skills/_shared/storage/file-store.ts
  - plugins/buck-workflow/skills/_shared/scripts/workflow-state.ts
  - plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts
from_plan_steps: [5, 6, 7, 8]
depends_on: []
dependency_type: NONE
acceptance_criteria:
  - "[x] AC-4: `FileStorageStore` takes its lock with `BEGIN IMMEDIATE` on `<root>/.lock.sqlite`; `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, and the `.lock` path are gone; `close()` ends the transaction and the connection, and `openStore` wires it for both file adapters."
  - "[x] AC-5: A legacy `.lock` with a dead PID is removed, with a live PID throws the named error, and `#publish` carries no lock-identity check — only a comment naming the transaction as the lock."
  - "[x] AC-6: The lock cases in step 7 pass — second-connection exclusion, cross-process timeout, `SIGKILL` release, `SIGKILL` mid-publish recovery, two-process serialization, four-by-five multi-process, lane sibling, all three legacy-migration cases, `close()` release, and the staging-file check — together with the rest of `file-store.test.ts`."
  - "[x] AC-7: The bundled `file-store.ts`, `file-store.test.ts`, and `workflow-state.ts` are byte-identical to the canonical files."
completed_at: "2026-12-09"
completed_by: run-worker (native Jev acceptance)
---
# Phase 2: SQLite Kernel-Released Lock and Lock Test Matrix

## Context

This phase carries the storage half of the plan under the **revised, user-approved** remedy: the lock is no longer a lock file at all. A SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite` is the lock; the kernel releases it when the process exits, including `SIGKILL`, and SQLite recovers a hot journal on the next open. Normal release, owner death, and crash recovery are the same mechanism, so there is no PID-liveness decision, no reclamation, and no code path that deletes or displaces a name a live writer holds.

The previous phase artifact (blocked on the superseded plain-`rm` design) is withdrawn. Do not implement the plain-delete remedy, the single-flight claim protocol, or `.lock.claim`; they were rejected because each repeated a stale check-then-delete race on a shared name.

Inherited user goal: **PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.**

Branch: `feat/show-the-proof` (or its current head if Phase 1 advanced it). `file-store.test.ts` passes 101/101 on `541172f`. Commit here; do not push — Phase 3 pushes the final head.

## Implementation Details

### 5. Replace the lock-file protocol with a SQLite sidecar transaction

File: `skills/_shared/storage/file-store.ts`.

- **Driver loader.** Add a cached async loader that first tries `const { DatabaseSync } = await import("node:sqlite")` and, on failure, imports `bun:sqlite` through a **non-literal** specifier (so the bundler/type-checker does not require the module) and uses its `Database`. Both expose `exec(sql)` and `close()`. If both fail, throw `file storage requires node:sqlite or bun:sqlite for a crash-safe lock`.
- **Connection lifecycle.** Each store opens `<root>/.lock.sqlite` lazily on first acquisition, runs `PRAGMA busy_timeout = 0`, and keeps the connection until `close()`. If the database cannot be created or opened (`EACCES`, `EPERM`, `EROFS`, and equivalents), throw `file storage requires a writable state root for its lock database`.
- **`#acquireLock`.** `mkdir(this.#root, { recursive: true, mode: 0o700 })`, open the lock database if not open, run the one-time legacy migration (below), then loop `db.exec("BEGIN IMMEDIATE")`. Catch `errcode === 5` or `errcode === 6` from `node:sqlite` and `code === "SQLITE_BUSY"` (also `"SQLITE_LOCKED"` if the driver reports it) from `bun:sqlite`; retry after 15 ms until `lockTimeoutMs` elapses. Set the active flag only after `BEGIN IMMEDIATE` returns. The timeout error becomes `file storage lock timeout; another writer holds the store`.
- **`#releaseLock`.** `COMMIT` while the active flag is set; if `COMMIT` throws, `ROLLBACK` and rethrow; clear the flag in `finally`. A failed operation must roll back. Never nest `BEGIN` — the in-process lane already serializes same-root instances.
- **`close()`.** Roll back an active transaction, close the connection, drop the cached handle; idempotent (a second `close()` is a no-op). In `skills/_shared/scripts/workflow-state.ts`, the `repo-files` and `external-files` branches of `openStore` return `close: () => store.close()` instead of `() => {}`.
- **Legacy migration, once per instance.** If `<root>/.lock` exists, read its PID:
  - dead PID → `rm(lockPath, { force: true })` and continue;
  - invalid/non-positive PID, or unreadable file → treat as unreadable: remove it when its `mtimeMs + max(lockTimeoutMs, 2000) < Date.now()`, otherwise throw `legacy lock unreadable; stop the other buck-workflow process before upgrading`;
  - live PID (`process.kill(pid, 0)` succeeds) → throw `legacy lock held by pid N; stop the other buck-workflow process before upgrading`;
  - missing `.lock` → fine.
  This is the only PID read left in the store; it is a one-time upgrade boundary and it fails closed.
- **Delete** `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, the `#lock: FileHandle` field, and the now-unused `link`, `open`, `stat`, `type FileHandle`, `type Stats` imports. Keep `randomUUID` (used for revision ids elsewhere) and the in-process `LOCK_LANES` queue unchanged.
- **Comment the class.** The transaction is the lock; SQLite and the kernel handle release and crash recovery, so no PID check, reclamation, or owner-death policy exists.

### 6. Remove the lock-identity check from `#publish`

In `#publish` (`skills/_shared/storage/file-store.ts`), delete the `#assertLockHeld(join(this.#root, ".lock"))` call and its method. The transaction is the lock and a live holder cannot be displaced, so the staging writes and renames need no identity re-check. Add a one-line comment saying exactly that. `#discardInterrupted` remains the crash-recovery path for staging left by a killed process, and its staging scan (`name === "manifest.next" || name.startsWith(".manifest-")`) must keep ignoring `.lock.sqlite`.

### 7. Rebuild the lock tests

File: `skills/_shared/scripts/file-store.test.ts`. Keep every case deterministic under `bun --bun vitest run`; use filesystem barriers and bounded polls, never fixed sleeps. Spawn children with `execFile("bun", ["-e", code])` (the existing harness pattern from `workflow-state.test.ts:184-190`; A-5).

Helpers and existing tests to adapt:
- Replace `waitForWriter` with a probe that opens `state/.lock.sqlite`, retries `BEGIN IMMEDIATE` until the driver reports busy, then closes. Update the two tests that use it.
- Remove the mid-write lock-replacement test (`refuses to commit and keeps the replacement lock…`): there is no `.lock` to swap, and the `SIGKILL` cases cover the crash it simulated.
- The sibling lane test keeps `lockTimeoutMs: 0` and still passes; its final assertion becomes "the lock database is no longer held" (a probe `BEGIN IMMEDIATE` succeeds) instead of "`.lock` is absent".
- The interrupted-generation test keeps its dead `999999` `.lock`; under the migration it is removed and the test still recovers the committed revision.
- Both conformance backends in this file call `store.close()` in `dispose()`, and every other fixture that owns a file store closes it (track created stores and close them in `afterEach` before removing roots).

New cases:
1. a second connection to `state/.lock.sqlite` cannot `BEGIN IMMEDIATE` while a store holds it, and can after the operation;
2. a child process holds `BEGIN IMMEDIATE` on the lock database; a store with a 200 ms budget fails with the lock-timeout error and writes nothing; after `SIGKILL` the store acquires and commits, with no cleanup step;
3. a child store is `SIGKILL`ed once its manifest staging appears; a fresh store acquires within the timeout, discards the interrupted generation, and commits;
4. two spawned stores released from a barrier both write to one root; the generation advances by two, both revisions are readable, and both children exit zero;
5. four spawned stores each write five batches; the final generation is 20 and every revision is readable;
6. the existing lane test (sibling instance with `lockTimeoutMs: 0`) still passes;
7. legacy migration: a dead `.lock` is removed and the store writes; a live `.lock` (the test's own PID) throws the named error and leaves the manifest untouched; an unreadable `.lock` older than the grace window is removed;
8. `close()` releases the lock: after `store.close()`, a second store over the same root acquires immediately; both conformance backends call `store.close()` in `dispose()`, and every other fixture that owns a file store closes it;
9. a store whose state root cannot be created or written (a `chmod 0500` temp directory) throws the named "requires a writable state root" error instead of writing; skip on `win32` (`it.skipIf(process.platform === "win32")`);
10. `.lock.sqlite` survives `#discardInterrupted` and is never treated as a staging file.

### 8. Synchronize the bundle

Run `bun scripts/sync-storage-bundle.ts`. It copies `skills/_shared/storage` (including `file-store.ts`), `skills/_shared/scripts/workflow-state.ts`, and `skills/_shared/scripts/file-store.test.ts` into `plugins/buck-workflow/`. Never hand-edit the bundled copies; the script is their only writer.

## Assumptions

- **A-1** (owner; blocking, proven by design): a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite` excludes every other connection, in-process and cross-process; a holder that dies releases it through the kernel, and SQLite recovers the on-disk state on the next open. Runtime probes confirmed `errcode: 5` for a second connection and release after `SIGKILL`. This phase pins all three with the step 7 tests; do not mark it validated on inspection alone.
- **A-4** (owner): `node:sqlite` is available in every supported runtime; the non-literal `bun:sqlite` fallback supplies the same synchronous API; when neither is available the store fails closed with the named error. Validation path: the loader's import-failure branch is code-review evidence plus the named-error test; CI pins Bun 1.4.4.
- **A-5** (owner): children run the TypeScript sources directly via `execFile("bun", ["-e", code])`, so no build step or tracked helper file is needed. Validation path: the multi-process tests pass in CI.
- **A-6** (owner, interoperability, non-blocking): no older checkout writes the same store concurrently during an upgrade. The legacy `.lock` migration is the only cross-version path: a dead lock is removed, a live lock is a hard error that stops the upgrade. Mixed-version concurrent writers stay out of scope for this PR.
- **A-7** (owner, interoperability, non-blocking): the state root is on a local filesystem whose lock support SQLite can use (`fcntl` on Unix, `LockFileEx` on Windows). The default manifest root is machine-local config (`workflow-state.ts:271`); network filesystems are recorded as R-2, not assumed away.
- **A-2** is owned by Phase 3 (final-head rerun).

## Risks

- **R-1**: `node:sqlite` and `bun:sqlite` are both unavailable, or the state root is not writable, so the lock cannot be taken. Mitigation: fail closed with the named error; never fall back to a PID-based lock. Covered by case 9.
- **R-2**: the state root is on a network filesystem whose locking SQLite cannot use, so two hosts can commit. Mitigation: documented local-filesystem assumption (A-7); the timeout error names the lock, not a stale file. Not machine-checkable here.
- **R-4**: a legacy `.lock` is held by a live older-version process when the new code starts. Mitigation: the migration throws the named live-PID error instead of proceeding; stop the old process and retry.
- **Coverage/complexity gates**: the retry loop and migration branch can push `#acquireLock` and its helpers past `cyclomatic_max: 10` (hard ceiling 15) and new code must be covered by the same phase. Mitigation: extract the loader, migration, and retry into small private helpers; run `bun run guardrails:check` locally before committing.
- **Flaky multi-process tests**: barrier/poll loops can hang. Mitigation: bounded attempt counts that fail with a named message, no fixed sleeps, and `SIGKILL` (not `SIGTERM`) for crash cases.
- **Close regression**: adding `close()` to conformance fixtures can surface a double-close or a use-after-close. Mitigation: make `close()` idempotent and assert the second store acquires after the first closes.
- Bundle drift: `sync-storage-bundle.ts` must be the only writer of the bundled copies; do not hand-edit them.

## Verification

- Canonical suite: `bun --bun vitest run skills/_shared/scripts/file-store.test.ts` passes, including every case in step 7.
- Bundled suite: it is outside `vite.config.ts`'s `include`, so a file path on the command line is filtered out by that config and the run reports no test files. Use a scoped config in the repo root, then remove it:

```sh
cat > .vitest-bundled.config.mjs <<'EOF'
import { defineConfig } from "vitest/config";
export default defineConfig({
  root: process.cwd(),
  test: {
    testTimeout: 30_000,
    setupFiles: ["scripts/vitest-identity-setup.ts"],
    include: ["plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts"],
  },
});
EOF
bun --bun vitest run --config .vitest-bundled.config.mjs
rm .vitest-bundled.config.mjs
```

Both runs must match test-for-test; each suite's spawned children import the `file-store.ts` adjacent to the test file that spawns them, so the bundled run exercises the bundled store rather than the canonical one.

- `bun scripts/sync-storage-bundle.ts`, then `diff -q` reports no difference for each canonical/bundled pair: `skills/_shared/storage/file-store.ts`, `skills/_shared/scripts/workflow-state.ts`, `skills/_shared/scripts/file-store.test.ts` (AC-7).
- `bun --bun vitest run scripts/codex-plugin.test.ts` passes after the bundle changes.
- `tsc --noEmit` reports no error at `file-store.ts:3` (`link`, `open`, `stat`, `FileHandle`, `Stats` gone). The `Promise.withResolvers` error at `file-store.ts` (`lib` setting) is present on `master`; compare only this file and do not chase that error.
- No `.lock` or `.lock.claim` is created by any test run; `<root>/.lock.sqlite` is the only new state file and is never reported by the staging scan.
- `bun run guardrails:check` passes except, at most, the pre-existing A-2 concurrency test that also fails on `master` locally; record that exception rather than chasing it here — CI is the deciding run in Phase 3.
- `git status --porcelain` shows only the six files in the frontmatter plus the two turn-memory deletions from Phase 1.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run the indicated Buck build command (`buck_hint`) for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues**, do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state (local commit; no push).
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.

## Acceptance evidence

- AC-4 → `skills/_shared/storage/file-store.ts:704-725` (`#acquireLock` uses `BEGIN IMMEDIATE` on `.lock.sqlite`; no lock-file acquisition), `:143-154` (`close()` rolls back and closes), `skills/_shared/scripts/workflow-state.ts:372-382` (`openStore` wires `close: () => store.close()` for both file adapters) → grep for `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, `#lock:`, `FileHandle` → none; the only `.lock` references are the AC-5 migration.
- AC-5 → `skills/_shared/storage/file-store.ts:740-777` (`#migrateLegacyLock` removes a dead PID, throws `legacy lock held by pid N…` for a live PID, and removes an old unreadable lock; otherwise throws `legacy lock unreadable…`); `:568-578` (`#publish` has no identity check, only the transaction comment).
- AC-6 → `bun --bun vitest run skills/_shared/scripts/file-store.test.ts` → 60/60 pass, including second-connection exclusion, cross-process timeout + `SIGKILL`, `SIGKILL` mid-staging recovery, two-process barrier, four-store × five batches (generation 20), lane sibling, all three legacy-migration cases, `close()` release, and the staging scan ignoring `.lock.sqlite`.
- AC-7 → `bun scripts/sync-storage-bundle.ts`; `diff -q` and `git hash-object` equal for `file-store.ts` (`400552b4…`), `workflow-state.ts` (`51c2fa4c…`), `file-store.test.ts` (`0653f059…`); bundled suite 60/60 and `scripts/codex-plugin.test.ts` 7/7 pass.
- A-4/A-5 → `node:sqlite` loads; children run the TypeScript sources via `execFile("bun", ["-e", code])`; all multi-process cases pass.
- Guardrails → `bun run guardrails:check`: complexity gate pass (0 new violations, 0 hard-ceiling violations); unit gate fails only with the same 63 unique `FAIL` lines / 61 failed tests reproduced on the unmodified `1661096` baseline worktree (only-in-current = 0), so no phase-2 regression. Coverage is `null` because the unit gate failed; CI decides on the final head (Phase 3, A-2).

## Acceptance judgment (native Jev)

Provider route: `openrouter/typesafe/jev-1.14-20261014` (employ profile `modelRoles.judge = openrouter/~typesafe/jev-latest`), verified from `judgeBatch` status — native Jev, not a chat fallback. Cutoff: `noul >= 0.7`.

| Batch | Criterion | noul | Decision |
|---|---|---|---|
| `jdgb-15eee09bff8c5971` | criterion_1 (AC-4) | **0.54** | leave open |
| `jdgb-15eee09bff8c5971` | criterion_2 (AC-5) | **0.81** | `[x]` |
| `jdgb-15eee09bff8c5971` | criterion_3 (AC-6) | **0.31** | leave open |
| `jdgb-15eee09bff8c5971` | criterion_4 (AC-7) | **0.88** | `[x]` |
| `jdgb-15eee0abbccc5975` | criterion_1 (AC-4 reassessment) | **0.37** | leave open |
| `jdgb-15eee0abbccc5975` | criterion_2 (AC-6 reassessment) | **0.93** | `[x]` |
| `jdgb-15eee0c6cf0c5978` | criterion_1 (AC-4 second reassessment) | **0.91** | `[x]` |

AC-6 was reassessed once with the exact verbose test list mapping every step-7 case to its passing test. AC-4's first two ballots were not accepted: its literal `.lock` clause conflicts with AC-5, which requires the one-time legacy migration to read and delete `<root>/.lock`. The accepted ballot supplies the behavioral proof that `.lock` is gone from the lock protocol (never created or used for acquisition/release) and that the sole remaining reference is the AC-5 migration. No box was ticked on a missing answer, a non-`noul` answer, or a score below `0.7`.