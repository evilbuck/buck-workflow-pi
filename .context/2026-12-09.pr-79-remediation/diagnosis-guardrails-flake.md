---
status: completed
kind: diagnosis
date: 2026-12-10
pr: 79
head: 480ce7f3c33fac91be385155caedf048201df44d
ci_run: 48479126120
ci_job: 148921989400
---

# Diagnosis: PR #79 final-head `Guardrails contract` failure

## Outcome in one line

The failure is **not a source-storage defect and not introduced by PR #79**. It is a
test-harness race in `extensions/buck-loop/__tests__/loop.test.ts`: five tests call the
async `writeProjection(...)` **without `await`**, then immediately resume the loop, so
`readProjection()` intermittently returns `null`. The suite is load- and latency-sensitive,
which is why `Unit tests` passed while the same vitest command inside `Guardrails contract`
failed, and why the same job passed on rerun.

## Red loop (named, already red)

```
# clean worktree at 480ce7f, CI-like env (no omp preload)
env -u BUN_OPTIONS -u NODE_OPTIONS \
  bun --bun vitest run extensions/buck-loop/__tests__/loop.test.ts \
  -t "does not let a SQL saving diagnosis land on a file-mode claim" \
  --reporter=dot
```

Result at HEAD: **20/20 runs red**, deterministic on this machine:

```
FAIL extensions/buck-loop/__tests__/loop.test.ts > failure and choice >
  does not let a SQL saving diagnosis land on a file-mode claim
AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
  at extensions/buck-loop/__tests__/loop.test.ts:1058:30
```

Falsifier (same worktree, only adding `await` to the five `writeProjection` sites):
**20/20 green**, and the whole file passed: `Tests 130 passed | 1 skipped (131)`.

## CI evidence (why the gate is red, then green)

- Run `48479126120` (head `480ce7f`): `Unit tests` **pass**, `Guardrails contract`
  **fail** with `unit_gate=fail`, `unit_exit_code=1`; coverage run succeeded
  (`current=87`, `baseline=84`).
- **Rerun of the same job on the same head passed**; `gh pr checks 79` now shows
  `Guardrails contract pass 7m33s`, `Unit tests pass 3m4s`, `Subject lifecycle policy pass`.
  Same code, opposite verdict ⇒ nondeterministic flake, not a deterministic defect.
- Run `48477406722` (head `1816d58`): guardrails failed on the **coverage** command
  (`unit_gate=pass`, `coverage command failed`). Same suite, other invocation ⇒ flake
  follows the suite, not one gate.
- Run `45681250192` (2026-11-25, head `02bb5e2`): the full 50-line `unit_output_tail`
  names the failing test exactly:
  `FAIL extensions/buck-loop/__tests__/loop.test.ts > failure and choice > does not let a
  SQL saving diagnosis land on a file-mode claim` — `1 failed`.
- Run `48425867834` (head `d4e3c18`) and the current run both end with the same
  `assertReceiptIdentity ... receipt attempt or scope mismatch` stderr tail. That tail is
  **late child-process noise from an intentionally failing save-apply invocation**, not the
  failing assertion; the 50-line tail cut it off once the stack grew. It is not a storage
  bug signal.
- `a60786f` ("re-trigger Guardrails after flaky unit_gate miss") and `22b7785`
  ("retry the two load-flaky diagnose resume tests") show this exact flake class predates
  PR #79; `c8312e6` (2026-10-16) introduced the unawaited writes.

## Why the local "61/62 failing tests" is not the CI failure

Local full-suite runs are contaminated by this workstation's omp preload
(`BUN_OPTIONS=--preload=.../touch-hook/...`, `NODE_OPTIONS=--require ...`) and by macOS
`/private/var` path canonicalization (`git` returns `/private/...`, `mkdtemp` returns
`/var/...`). With the preload unset, the clean worktree still reports 61–62 failures,
nearly all `/private` path mismatches plus the unawaited-write race. A Linux CI-parity run
(`oven/bun:1.4.4`, clean `git archive` of `480ce7f`) ran the full suite: only
`scripts/install.test.ts` failed (container-only `bun add --global` bin path), matching the
green CI `Unit tests` job. Baseline failure is therefore **not** permission to ignore the
gate, and it does **not** explain the CI red.

## Repro and minimisation

1. Reproduced the exact assertion in a clean worktree at the PR head.
2. Ruled out reporter/timing noise (`dot`/`verbose`/`basic`/`default` all fail; an early
   single verbose pass was a timing accident).
3. Instrumented `persist.ts` (throwaway, clean worktree only):
   write and read used the **same** project/branch/worktree/run and the **same**
   `repo-files` manifest root, yet the immediate read returned `false`.
4. Root cause pinned: `loop.test.ts:1032` calls `writeProjection(cwd, {...})` without
   `await`; `handleLoop(..., "resume")` runs immediately, `readProjection()` sees no row
   (`manifest.json` not yet published), `resume` falls back to `idle/blocked`, and
   `deps.diagnoseFix` is never invoked.
5. Minimised falsifier: adding `await` to the five calls removes the failure completely.

## Affected files at HEAD `480ce7f` (test-only)

All in `extensions/buck-loop/__tests__/loop.test.ts`:

| line | test | retry today |
|------|------|-------------|
| 829  | `resumes a heavy-lift block into diagnose and does not rebuild` | `{ retry: 2 }` |
| 861  | `resumes a persisted diagnosing bookmark into the child without rebuilding` | `{ retry: 2 }` |
| 901  | `resumes an interrupted diagnosis from the rescanned proof, not by rebuilding or re-diagnosing` | `{ retry: 2 }` |
| 1001 | `reports a thrown diagnose session as a structured failure and keeps the error in the blocker` | none |
| 1032 | `does not let a SQL saving diagnosis land on a file-mode claim` | none |

The four `retry: 2` markers are the prior mitigation for the same race; `await` is the real
fix. `loop.test.ts:937` already awaits and needs no change.

## Ranked hypotheses and outcomes

1. **Unawaited `writeProjection` race (confirmed).** If the dropped promise is the cause,
   awaiting the five calls makes the failure disappear. **Result: 20/20 green, whole file
   green; red without it.**
2. **Test isolation leak via process-global `XDG_CONFIG_HOME` / `process.chdir`.** Would
  depend on worker file order and vanish with per-file isolation. **Rejected for this
  assertion:** it fails standalone (one file, one test) with the same identity/manifest
  root on both sides of the race.
3. **A-2 concurrent-process identity lock timeout.** Would fail in
  `workflow-state.test.ts > keeps one branch ...` with `identity lock timeout` or
  `rendezvous timeout`. **Rejected:** that test passed 15/15 isolated and 8/8 under
  `--cpus=0.5`; the failing assertion is in `loop.test.ts`.
4. **New storage `close()` deferral regression (`480ce7f`).** Would make failures
  deterministic on this head and absent on `3e11ea9`. **Rejected:** the same unawaited
  writes and same flake exist at `3e11ea9`, `1816d58`, `d4e3c18`, and `02bb5e2` (Nov 25 CI).
5. **omp preload / macOS `/private` path noise as the CI cause.** **Rejected:** those
  explain the local 61/62 baseline only; Linux CI-parity suite is clean apart from the
  container-only install test.

## Plan-vs-diagnosis exit recommendation

- **AC-9:** currently satisfied on the pushed head — the required checks are green after a
  rerun. But the gate is intermittently red for a known, now-explained reason; do not treat
  "green by rerun" as durable proof.
- **A-2:** close as "green on rerun; the recurring Guardrails failure is a test-harness
  race in `loop.test.ts`, not the concurrent identity test". No storage fix is needed.
- **Exit:** hand off to `/b-build` or `/b-iterate` for a **test-only** change on a new
  commit: add `await` at the five sites above; then run the file 20× and push to trigger
  Guardrails. Removing the four now-redundant `{ retry: 2 }` markers is optional and can
  stay as belt-and-braces. This is outside Phase 3's plan scope as written (plan forbids a
  storage fix; this is not storage), so record it as an out-of-plan follow-up rather than
  silently folding it into Phase 3.

## Blockers

None. No source change, commit, or push was made. The main checkout's unrelated dirty and
untracked files were left untouched. Diagnosis was performed in a detached clean worktree
and a Linux container; both are disposable.
