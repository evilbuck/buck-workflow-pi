---
status: completed
date: 2026-12-09
updated: 2026-12-10
subject: 2026-12-09.pr-79-remediation
topics: [b-proof-of-done, file-storage, locking, pr-review, token-attribution]
research: []
iterations: []
memory: []
---
# Plan: Fix PR #79 review findings

## User Goal

> PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.

> Design note: the lock is an OS/kernel lock — a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite`. The kernel releases it when the process exits, including SIGKILL, so there is no stale-lock heuristic, no PID-liveness decision, and no delete of a shared lock name. Normal release, owner death, and crash recovery are the same mechanism: the transaction ends, or the kernel drops it and SQLite recovers a hot journal on the next open.

## Goal

Resolve every confirmed review finding on PR #79 (`feat/show-the-proof`, head `541172f` as of 2026-12-09; the findings were raised on `d4e3c18`) on that branch, in one PR, so the `b-proof-of-done` skill text is internally consistent with the Buck bootstrap and the `FileStorageStore` lock changes carry no known path to a lost update or a lock nobody can reclaim.

## Context used / assumptions

- User-provided context: PR #79; the decisions recorded under Light Grill; the instruction to fix in the suggested order (skill text first, storage second).
- Session context: findings verified on `d4e3c18`. Bugbot filed 2 lock findings, CodeRabbit filed 3 major and 4 minor comments. Two claims were checked and withdrawn: the skill is left out of the Codex bundle on purpose (PR body; `scripts/codex-plugin.test.ts` enforces a curated inventory), and the `b-build` Verification step was retitled, not removed.
- Commit `541172f` (closing the `.context/2026-12-07.proof-of-doneness` subject) moved the PR head from `d4e3c18` to `541172f`. It changed only Markdown and subject records: it added the `#### b-proof-of-done — Proof Before Completion` section to `docs/buck-workflow.md`, so the Quick Reference row's link now resolves, and it left `skills/`, `plugins/`, `docs/oh-my-pi.md` and the turn-memory files unchanged. Every finding except the dead docs anchor therefore still holds on the current head.
- Artifacts used: `.context/2026-12-07.proof-of-doneness/plan-proof-of-doneness.md` (the plan this PR implements).
- Local check facts on `d4e3c18`, unchanged on `541172f`: `bun test skills/_shared/scripts/file-store.test.ts` passes 101/101; `tsc --noEmit` reports TS2724 at `file-store.ts:3` (`Stats` imported from `node:fs/promises`). It also reports TS2550 at `file-store.ts:626` (`Promise.withResolvers` needs `lib` `es2024`); `master` has the same call, so that error is not introduced by this branch.
- CI on `541172f` at the time of this update: `Unit tests` and `Subject lifecycle policy` pass; `Guardrails contract` and CodeRabbit were still pending; Cursor Bugbot was skipped on this head.
- Inspection of the current eviction code on this head (`skills/_shared/storage/file-store.ts:641-737`): `#tryLock` calls `#evictAbandoned`, which takes a `stat` of `.lock`, separately reads the PID through `#holderDead(lockPath)`, and deletes through a rename-and-claim. The decision and the delete are separate syscalls on a shared name. The `ino`/`dev` comparison only runs after the claim rename and can therefore displace a lock that another writer acquired in the gap; the restore depends on a `link` that can fail with `EEXIST`. Replacing the restore with `rm(lockPath)` removes the only identity check and lets a second contender delete the lock a first contender just created. No arrangement of pre-checks on `.lock` makes a delete-by-path safe, because `rm` has no compare-and-delete form.
- Research on this runtime (Bun 1.4.5 locally; CI pins 1.4.4): `node:sqlite` loads. Two connections to one database serialize `BEGIN IMMEDIATE`: the second fails at once with `errcode: 5`, `errstr: "database is locked"` when `busy_timeout = 0`, and succeeds after `COMMIT`. A child process holding the transaction and killed with `SIGKILL` releases it; the next process acquires with no cleanup. `bun:sqlite` behaves the same (`SQLITE_BUSY`) and releases on `SIGKILL`. Cost is about 0.077 ms for open+begin+commit+close and 0.006 ms for a reused connection; the database file is 4 KB and writes no journal when the transaction writes nothing.
- The kernel lock is the crash-safe primitive here: POSIX `fcntl` locks on Unix and `LockFileEx` on Windows are released when the process exits, so a dead holder cannot strand the store and a live holder cannot be displaced. The repo already depends on `node:sqlite` through `skills/_shared/storage/sqlite-capability.ts`, and SQLite is already a supported storage backend. Node and Bun expose no `flock`/`LockFileEx` API of their own, so SQLite is the portable route to the kernel primitive.
- Test-harness fact: multi-process tests already use `execFile("bun", ["-e", code])` with a filesystem barrier (`skills/_shared/scripts/workflow-state.test.ts:184-190`), so deterministic multi-process lock tests need no new tracked helper file.
- Assumption: the author of the PR is the user (`evilbuck`), so commits land on the PR branch directly.

## Light Grill

- Q1: Split the PR into a skill PR and a storage PR? → resolved: do not split; fix both halves in #79 (recommended was a split).
- Q2: Which rule wins when a required gate fails and the user gives an explicit override? → resolved: the skill allows completion with a recorded override, reported as overridden and never as passed.
- Q3: How is the stale-lock cleanup fixed? → superseded: delete only a lock whose owner process is dead; the original answer also dropped the rename-and-restore code, which is unsafe (see Q4).
- Q4: How is the stale-lock race closed after Q3's plain delete was rejected? → resolved twice. A single-flight claim protocol was drafted and then rejected: clearing a crashed claim repeats the same stale check-then-delete race on the claim. The final answer removes lock files from correctness entirely. The lock is a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite`; the kernel releases it on process exit (including SIGKILL) and SQLite recovers a hot journal on the next open, so normal release, owner death, and crash recovery are one mechanism with no stale observation to act on.

## Decision Closure

- **Selected course:** keep one PR. Make the skill text consistent in four small edits. Replace the `.lock` file protocol with a SQLite sidecar transaction lock: one `DatabaseSync` connection per store instance on `<root>/.lock.sqlite`, `PRAGMA busy_timeout = 0`, an async retry loop around `BEGIN IMMEDIATE` bounded by `lockTimeoutMs`, and `COMMIT` (or `ROLLBACK` on failure) in `finally`. Delete `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile` and `#assertLockHeld`. Keep the in-process lane. Migrate a legacy `.lock` at first acquisition: remove it when its recorded PID is dead, throw a named error when it is alive.
- **Trade-off:** the file adapters now require `node:sqlite` (Bun) or Node ≥22.5, and a writable state root; when neither is available they fail closed with a precise error rather than shipping an unsafe lock. A 4 KB `.lock.sqlite` joins the state directory, and every store now owns a connection that `close()` must release. In exchange there is no PID heuristic, no stale-lock policy, and no code path that deletes or displaces a lock a live process holds.
- **Evidence:** runtime probes on Bun 1.4.5 (CI pins 1.4.4) for `node:sqlite` and `bun:sqlite` (`BEGIN IMMEDIATE`, `errcode: 5` / `SQLITE_BUSY`, `SIGKILL` release, cost), `skills/_shared/storage/file-store.ts:641-737`, `skills/_shared/storage/sqlite-capability.ts`, `skills/_shared/scripts/workflow-state.ts:370-390` (`openStore` and its existing `close` closures), `skills/_shared/scripts/workflow-state.test.ts:184-190` (multi-process harness).
- **Excluded:** splitting the PR; adding `b-proof-of-done` to the Codex bundle; adding a bundle-versus-canonical equality assertion to `scripts/codex-plugin.test.ts`; diagnosing the concurrency test named in A-2 unless it fails on the final head; redesigning the manifest commit format (the kernel lock removes the need); mixed-version concurrent writers against one store during an upgrade; merging the PR.
- **Goal reading:** met by construction. The lock is released by transaction end or by the process exiting; no code decides that another writer is dead, and no contender can take a lock a live process holds. The only PID read left is the one-time legacy migration, which fails closed on a live PID.
- **Next action:** step 1.

## Assumptions Ledger

| ID | Statement | Status | Blocking | Evidence / validation path |
|---|---|---|---|---|
| A-1 | A SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite` excludes every other connection, in-process and cross-process; a holder that dies releases it through the kernel, and SQLite recovers the on-disk state on the next open. | validated | true | Runtime probes: second connection gets `errcode: 5`; `SIGKILL`ed holder releases; next process acquires. Step 7 pins all three with tests. |
| A-2 | The `Guardrails contract` failure on `d4e3c18` is not caused by the storage commit. | deferred | false | The same test (`portable executable access > keeps one branch and all workspace registrations under concurrent processes`) fails on `master` and on the branch locally, three runs out of three each. Validation path: rerun the check on the final head (step 10). If it fails again, open a separate diagnosis; it stays out of this plan. |
| A-3 | `scripts/codex-plugin.test.ts` does not detect a bundled copy that differs from its canonical file. | validated | false | The test checks the directory set only (`scripts/codex-plugin.test.ts:60-68`), and `plugins/buck-workflow/skills/b-build/SKILL.md` differs from `skills/b-build/SKILL.md` on the branch while the unit job passes. |
| A-4 | `node:sqlite` is available in every supported runtime; when it is not, the non-literal `bun:sqlite` fallback supplies the same synchronous API, and when neither is available the file store fails closed with a named error. | validated | false | `skills/_shared/storage/sqlite-capability.ts` already loads `node:sqlite`; CI pins Bun 1.4.4 and runs the SQLite suite; local probes cover both modules. The import-failure branch itself is not simulated in the suite, so the fallback is code-review evidence, not test evidence. |
| A-5 | The suite spawns children with `execFile("bun", ["-e", code])`, so multi-process tests run the TypeScript sources directly with no build step and no new tracked helper file. | validated | false | `skills/_shared/scripts/workflow-state.test.ts:184-190`; CI runs `bun --bun vitest` (`package.json` `test:vitest`). |
| A-6 | No older checkout writes the same store concurrently during an upgrade. A legacy `.lock` left by the pre-change code is therefore dead and removable, or live and a hard error that stops the upgrade. | assumption | false | Legacy-lock migration is covered by the tests in step 7; mixed-version concurrent writers are out of scope for this PR. |
| A-7 | The state root is on a local filesystem whose lock support SQLite can use (`fcntl` on Unix, `LockFileEx` on Windows). | assumption | false | Default manifest root is machine-local config (`workflow-state.ts:271`); network filesystems are recorded in R-2, not silently assumed away. |

## Material Risks

| Failure mode | Impact | Mitigation | Rollback or fallback | Validation path |
|---|---|---|---|---|
| R-1: `node:sqlite` and `bun:sqlite` are both unavailable, or the state root is not writable, so the lock cannot be taken. | File storage refuses to open. | Fail closed with a named error that states the requirement; never fall back to a PID-based lock. | Install a SQLite-capable runtime, make the state root writable, or select the `sqlite`/`postgres` adapter. | Step 7 test: a store opened against a read-only state root throws the named error. |
| R-2: The state root is on a filesystem whose locking SQLite cannot use (some network filesystems). | `BEGIN IMMEDIATE` does not exclude another host, and two writers can commit. | Documented local-filesystem assumption (A-7); the default manifest root is machine-local config. The timeout error names the lock, not a stale file. | Move the state root to a local filesystem, or use the `sqlite`/`postgres` adapter. | Not machine-checkable here; recorded as an assumption rather than claimed as covered. |
| R-3: An agent cites the override route to close a task without a real user override. | A failed required gate is reported as overridden without a user decision. | The skill requires an explicit user override recorded with the failing gate and the reason in session memory, and the receipt shows the gate as failed. | The receipt is visible to the user, who can reopen the task. | Read-back of the edited Proven paragraph (step 1). |
| R-4: A legacy `.lock` is held by a live older-version process when the new code starts. | Two writers with different lock mechanisms would not exclude each other. | The migration reads the legacy PID once and throws `legacy lock held by pid N; stop the other buck-workflow process before upgrading` instead of proceeding. | Stop the old process, then retry; the dead lock is removed automatically. | Step 7: a live legacy `.lock` makes the store throw and write nothing. |

## Scope

- The `b-proof-of-done` route and override wording.
- The bundled copies of `b-build` and `b-review`.
- Two unrelated turn-memory files committed by the PR.
- The SQLite sidecar lock, the legacy `.lock` migration, and the store `close()` path in `FileStorageStore`, in both the canonical file and the bundled copy.
- The lock tests in `file-store.test.ts`, including the multi-process, SIGKILL, and legacy-migration cases, in both the canonical file and the bundled copy.
- The `docs/oh-my-pi.md` sentence describing token-attribution retention.

## Out of scope

- Splitting PR #79.
- Adding `b-proof-of-done` to `plugins/buck-workflow/skills/`.
- Enforcing equality between bundled copies and canonical skills.
- The concurrency test named in A-2, unless it fails on the final head.
- Redesigning the manifest commit format (generation files, content-addressed tokens, or a pointer CAS). The lock is the only synchronization mechanism this PR changes.
- Mixed-version concurrent writers against one store during an upgrade.
- Merging the PR.

## Affected files

- `skills/b-proof-of-done/SKILL.md`
- `plugins/buck-workflow/skills/b-build/SKILL.md`
- `plugins/buck-workflow/skills/b-review/SKILL.md`
- `.context/turn-memory/turn-memory/066fc3f2de7b41dc61a822aa6aeeb336.md` (removed)
- `.context/turn-memory/turn-memory/b08e346c98740b85a5b22d637d82cb6f.md` (removed)
- `skills/_shared/storage/file-store.ts`
- `skills/_shared/scripts/workflow-state.ts` (wire `close()` for the file adapters)
- `plugins/buck-workflow/skills/_shared/storage/file-store.ts` (written by `scripts/sync-storage-bundle.ts`)
- `plugins/buck-workflow/skills/_shared/scripts/workflow-state.ts` (written by the same script)
- `skills/_shared/scripts/file-store.test.ts` (and its bundled copy, written by the same script)
- `docs/oh-my-pi.md`

## Implementation steps

Part A is Markdown only. Part B changes storage code. Do Part A first.

Part A — skill text
1. In `skills/b-proof-of-done/SKILL.md` section 3, add a failed required gate with an authorized fix as a case for the Still actionable route.
2. In the same section, add a recorded user override to the Proven route: an explicitly overridden gate completes the task, the receipt shows that gate as failed and overridden, and it is never reported as passed. Keep the sentence that a failed check is never a pass.
3. Copy `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` over their bundled copies under `plugins/buck-workflow/skills/`, so each pair is byte-identical.
4. Remove the two turn-memory files listed under Affected files from the branch.

Part B — storage and token attribution
5. In `skills/_shared/storage/file-store.ts`, replace the lock-file protocol with a SQLite sidecar transaction lock:
   - Add a loader that tries `const { DatabaseSync } = await import("node:sqlite")` and, on failure, imports `bun:sqlite` through a non-literal specifier and uses `Database`. Both expose `exec(sql)` and `close()`. If both fail, throw `file storage requires node:sqlite or bun:sqlite for a crash-safe lock`.
   - Each store opens `<root>/.lock.sqlite` lazily on first acquisition, runs `PRAGMA busy_timeout = 0`, and keeps the connection until `close()`. If the database cannot be created or opened (`EACCES`, `EPERM`, `EROFS`), throw `file storage requires a writable state root for its lock database`.
   - `#acquireLock`: `mkdir(root)`, run the one-time legacy migration, then loop `db.exec("BEGIN IMMEDIATE")`; catch `errcode === 5` or `6`, and `code === "SQLITE_BUSY"` from `bun:sqlite`, and retry after 15 ms until `lockTimeoutMs`; set `#lockActive = true` on success. The timeout error becomes `file storage lock timeout; another writer holds the store`.
   - `#releaseLock`: `COMMIT` when `#lockActive`; on failure `ROLLBACK`; clear the flag. A failed operation rolls back. Never nest `BEGIN`.
   - Add `close()`: roll back an active transaction, close the connection, drop the cached handle. In `skills/_shared/scripts/workflow-state.ts`, the `repo-files` and `external-files` branches of `openStore` return `close: () => store.close()`.
   - Legacy migration, once per instance: if `<root>/.lock` exists, read its PID. A dead PID, or an unreadable file older than `max(lockTimeoutMs, 2000)`, removes it. A live PID, or an unreadable file that is still fresh, throws a named error: `legacy lock held by pid N; stop the other buck-workflow process before upgrading` for a live PID, and `legacy lock unreadable; stop the other buck-workflow process before upgrading` for a fresh unreadable file. A missing `.lock` is fine.
   - Delete `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, and the `link`, `stat`, `Stats` imports. Keep `randomUUID` (used elsewhere) and the in-process `LOCK_LANES` queue.
   - Comment the class: the transaction is the lock; SQLite and the kernel handle release and crash recovery, so no PID check, reclamation, or owner-death policy exists.
6. In `#publish`, remove the `#assertLockHeld` call and its method. The transaction is the lock and a live holder cannot be displaced, so the staging writes and renames need no identity re-check; add a comment that says so. `#discardInterrupted` remains the crash-recovery path for staging left by a killed process. This answers the earlier review concern (a displaced writer clobbering another writer's staging) by removing the displacement instead of re-checking after it.
7. In `skills/_shared/scripts/file-store.test.ts`, add these lock cases and adjust the existing helpers, keeping them deterministic under `bun --bun vitest`:
   - a second connection to `state/.lock.sqlite` cannot `BEGIN IMMEDIATE` while a store holds it, and can after the operation;
   - a child process holds `BEGIN IMMEDIATE` on the lock database; a store with a 200 ms budget fails with the lock-timeout error and writes nothing; after `SIGKILL` the store acquires and commits, with no cleanup step;
   - a child store is `SIGKILL`ed once its manifest staging appears; a fresh store acquires within the timeout, discards the interrupted generation, and commits;
   - two spawned stores released from a barrier both write to one root; the generation advances by two, both revisions are readable, and both children exit zero;
   - four spawned stores each write five batches; the final generation is 20 and every revision is readable;
   - the existing lane test (sibling instance with `lockTimeoutMs: 0`) still passes;
   - legacy migration: a dead `.lock` is removed and the store writes; a live `.lock` (the test's own PID) throws the named error and leaves the manifest untouched; an unreadable `.lock` older than the grace window is removed;
   - `close()` releases the lock: after `store.close()`, a second store over the same root acquires immediately; both conformance backends in the file call `store.close()` in `dispose()`, and every other fixture that owns a file store closes it;
   - a store whose state root cannot be created or written (a `chmod 0500` temp directory) throws the named "requires a writable state root" error instead of writing;
   - `.lock.sqlite` survives `#discardInterrupted` and is never treated as a staging file;
   - the mid-write lock-replacement test is removed: there is no `.lock` to swap, and the `SIGKILL` case above covers the crash it simulated;
   - replace `waitForWriter` with a probe that opens `state/.lock.sqlite` and retries `BEGIN IMMEDIATE` until it reports busy; update the two tests that use it. The sibling test's final assertion becomes "the lock database is no longer held" instead of "`.lock` is absent".
8. Run `bun scripts/sync-storage-bundle.ts` to copy the storage directory and the test file into `plugins/buck-workflow/`.
9. In `docs/oh-my-pi.md`, replace the sentence at line 111 that says delivery handlers await retention. State that persistence runs in the background, that shutdown waits at most one second, and that the user is warned when writes are still pending.
10. Push the commits to `feat/show-the-proof` and confirm the checks and bot reviews on the new head (see Verification).

## Acceptance criteria

- [x] AC-1: The skill's Still actionable route names a failed required gate, and its Proven route describes completion with a recorded user override.
- [x] AC-2: `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` are byte-identical to their bundled copies.
- [x] AC-3: The two turn-memory files are absent from the branch.
- [x] AC-4: `FileStorageStore` takes its lock with `BEGIN IMMEDIATE` on `<root>/.lock.sqlite`; `#tryLock`, `#evictAbandoned`, `#holderDead`, `#holdsLockFile`, `#assertLockHeld`, and the `.lock` path are gone; `close()` ends the transaction and the connection, and `openStore` wires it for both file adapters.
- [x] AC-5: A legacy `.lock` with a dead PID is removed, with a live PID throws the named error, and `#publish` carries no lock-identity check — only a comment naming the transaction as the lock.
- [x] AC-6: The lock cases in step 7 pass — second-connection exclusion, cross-process timeout, `SIGKILL` release, `SIGKILL` mid-publish recovery, two-process serialization, four-by-five multi-process, lane sibling, all three legacy-migration cases, `close()` release, and the staging-file check — together with the rest of `file-store.test.ts`.
- [x] AC-7: The bundled `file-store.ts`, `file-store.test.ts`, and `workflow-state.ts` are byte-identical to the canonical files.
- [x] AC-8: `docs/oh-my-pi.md` describes background retention and the bounded shutdown wait.
- [x] AC-9: On the final head, `Unit tests` and `Guardrails contract` both pass.

## Verification

- `tsc --noEmit` reports no error at `file-store.ts:3` once `link`, `stat` and `Stats` leave the import line. The `Promise.withResolvers` error at `file-store.ts:626` comes from the compiler's `lib` setting, is present on `master`, and is outside this plan. The full run has errors on `master` too, so compare only this file.
- `bun test skills/_shared/scripts/file-store.test.ts` passes, including the multi-process cases (barrier and bounded poll; no fixed sleeps) and the `SIGKILL` cases.
- `bun test scripts/codex-plugin.test.ts` passes after the bundle copies change.
- `diff -q` reports no difference for each canonical and bundled pair touched here: `file-store.ts`, `file-store.test.ts`, and `workflow-state.ts`, plus the two skill files.
- No `.lock` or `.lock.claim` is created by any test run; `<root>/.lock.sqlite` is the only new state file and is never reported by the staging scan.
- The `b-proof-of-done` row of `docs/buck-workflow.md` still links to the `#### b-proof-of-done — Proof Before Completion` heading. Commit `541172f` added that heading; this plan must not remove it.
- `bun run guardrails:check` returns `status: pass`. The concurrency test in A-2 fails on `master` on this machine, so CI is the deciding run.
- On GitHub, after the push: the `Unit tests` and `Guardrails contract` checks pass, and Bugbot and CodeRabbit report no unresolved finding on the new head.

## Recommended next step

Complete. Phases 1-3 are closed and verified on PR #79 head `149e00639fb7cd281a9cf4d3da78f9da430b34c1`: the skill text is consistent, the SQLite sidecar lock replaced the lock-file protocol, the lock matrix and bundle sync pass, the token-attribution docs sentence matches the shipped code, and all three required checks are green. The recurring Guardrails red was diagnosed as a test-harness race (`diagnosis-guardrails-flake.md`) and fixed test-only in `149e006`. The remaining CodeRabbit threads are the three `.context` record corrections (cycle 5) plus the recorded out-of-plan items (Codex bundle exclusion, `.context/2026-12-07.proof-of-doneness` records); nothing in-plan remains open.

## Revision Log

### 2026-12-09 — lock replaced with a SQLite kernel-released transaction; claim protocol rejected
- Added: runtime probe evidence (`node:sqlite`/`bun:sqlite`, `BEGIN IMMEDIATE` exclusion, `errcode 5`/`SQLITE_BUSY`, `SIGKILL` release, cost), A-4 (SQLite availability), A-7 (local filesystem), R-1/R-2/R-4 rewrites, the `close()` path, the legacy `.lock` migration, the second-connection/cross-process/SIGKILL/close/staging tests, and `workflow-state.ts` in the affected files.
- Modified: User Goal design note; Context inspection and evidence; Light Grill Q4; Decision Closure; A-1 and A-6; scope; step 5 (SQLite sidecar lock); step 6 (no `#assertLockHeld`); step 7 (tests and `waitForWriter` probe); AC-4, AC-5, AC-6, AC-7; verification.
- Removed: the single-flight claim protocol, `.lock.claim`, R-2b and the displaced-writer risk, and the mid-write lock-replacement test (reviewed: rejected — claim recovery repeated the stale check-then-delete race on the claim; replaced by the kernel lock).
- Inputs: request prompt, supervisor rejection, runtime probes for `node:sqlite` and `bun:sqlite`, `skills/_shared/storage/file-store.ts:641-737`, `skills/_shared/storage/sqlite-capability.ts`, `skills/_shared/scripts/workflow-state.ts:370-390`, `.github/workflows/test.yml`, `mise.toml`

### 2026-12-09 — stale-lock remedy replaced with a single-flight reclamation claim; multi-process and crash tests added
- Added: Light Grill Q4 (the race and its resolution); assumptions A-4 (claim recovery), A-5 (Bun child spawning), A-6 (no mixed-version writers); risks R-2b (descheduled reclaimer) and R-4 (displacement after the last check); the goal-reading bullet in Decision Closure; the claim-recovery, grace-window, multi-process, SIGKILL, and four-by-five lock tests; the out-of-scope entries for a manifest-format redesign and mixed-version writers.
- Modified: Decision Closure (selected course, trade-off, evidence, excluded); the User Goal gains a design note scoping the no-known-path claim to the claim protocol (the R-2b window is recorded, not hidden); A-1 (now the claim invariant, validated by design); R-2 (now the double-delete race and its closure); scope (claim, tests); step 5 (lock protocol), step 6 (`#assertLockHeld` stated as detection), step 7 (test list); AC-4, AC-5, AC-6; verification (multi-process synchronization and leftover-lock checks); recommended next step (Phase 2 is stale).
- Removed: the plain-delete remedy and its `#holderDead`-only rationale (reviewed: rejected — the plain delete let a second contender remove a replacement lock; replaced with the claim protocol).
- Inputs: request prompt, session context, `skills/_shared/storage/file-store.ts:480-740`, `skills/_shared/scripts/file-store.test.ts:1-230`, `skills/_shared/scripts/workflow-state.test.ts:130-200`, `scripts/sync-storage-bundle.ts`, `.github/workflows/test.yml`

### 2026-12-09 — plan re-based on PR head `541172f`; docs anchor step dropped as already done
- Added: CI status for `541172f`, the `Promise.withResolvers` type error note, and a verification item holding the `docs/buck-workflow.md` anchor.
- Modified: PR head in Goal; context records what `541172f` changed; steps and acceptance criteria renumbered after the removal; cross-references in A-1, A-2, R-1 and R-2 re-pointed to the new step numbers.
- Removed: the step that relinked the `docs/buck-workflow.md` row, its scope entry, its affected-file entry and its acceptance criterion (explicit — the user asked for the plan to reflect today's reality after `541172f` added the missing heading).
- Inputs: request prompt, session context, `git diff --stat d4e3c18..541172f`, `tsc --noEmit`, `gh pr checks 79`
