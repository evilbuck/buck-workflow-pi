---
status: active
date: 2026-12-09
updated: 2026-12-09
subject: 2026-12-09.pr-79-remediation
topics: [phasing, b-proof-of-done, file-storage, locking, pr-review, token-attribution]
research: []
memory: []
source_plan: plan-fix-pr-79.md
phases: 3
format: discrete
---
# Phased Plan: Fix PR #79 Review Findings

> Derived from [plan-fix-pr-79.md](plan-fix-pr-79.md)

## Overview

- **Total phases**: 3
- **Rationale**: The plan splits along its Part A (Markdown-only) / Part B (storage code) boundary. The approved lock revision added a twelve-case single- and multi-process test matrix and the adapter `close()` wiring, so Part B is one atomic build phase (implementation and its tests cannot be separated without shipping uncovered, unverified locking code), and the remaining docs edit plus the only push/final-head confirmation form a closing phase.
- **Estimated total effort**: 1 easy Markdown/branch-hygiene phase, 1 hard storage phase, 1 medium docs/push/verification phase.
- **Difficulty mix**: 1 easy, 1 hard, 1 medium
- **Supersedes**: the earlier two-phase artifact (`phase-2-storage-lock-and-docs.md`, marked blocked on the rejected plain-`rm` remedy). That remedy and the single-flight claim protocol are withdrawn; the plan's approved SQLite kernel-released transaction is authoritative.

## Phase Summary

| Phase | Status | Difficulty | omp_execution | File |
|-------|--------|------------|---------------|------|
| 1: Skill Text Consistency | completed (native Jev acceptance verified) | easy | none | [phase-1-skill-text-consistency.md](phase-1-skill-text-consistency.md) |
| 2: SQLite Kernel-Released Lock and Lock Test Matrix | completed (native Jev acceptance verified) | hard | none | [phase-2-sqlite-lock-and-tests.md](phase-2-sqlite-lock-and-tests.md) |
| 3: Token-Attribution Docs, Push, and Final-Head Verification | in-progress (docs verified; push and CI pending) | medium | none | [phase-3-docs-and-final-head.md](phase-3-docs-and-final-head.md) |

## Dependency Matrix

| From → To | Type | Reason |
|-----------|------|--------|
| Phase 1 → Phase 2 | NONE | Disjoint files: skill Markdown and turn-memory deletion versus storage code and tests. Phase 1 stays first for review order, not because Phase 2 blocks on it. |
| Phase 2 → Phase 3 | HARD | Phase 3 pushes the branch and cannot put a head on the PR before the lock rewrite, its tests, `close()` wiring, and the bundle sync are committed. |
| Phase 1 → Phase 3 | HARD | The final head must contain the skill-text and turn-memory changes before the push that AC-9 and the bot reviews judge. |

## Dependency Diagram

```
Phase 1 - -→ Phase 3
    │             ↑
    │             │ HARD
    ↓ NONE        │
Phase 2 ──────────┘
```

**Legend:**
- `──→` = HARD dependency (blocking)
- `- -→` = SOFT dependency (can stub/mock; here: disjoint, but both feed the final head)
- `│` = shared resource/file

**Dependency details:**
- Phase 1 and Phase 2 are independent (no shared files, no build-order dependency). The branch is never pushed in either phase, so neither can expose the other's half-built state.
- Phase 3 HARD-depends on Phase 1 and Phase 2: it pushes, then verifies AC-1 through AC-9 on one head.

## Assumption Ownership

| ID | Statement | Status in plan | Owner phase | Note |
|---|---|---|---|---|
| A-1 | A SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite` excludes every other connection and is kernel-released on process death | validated (probes) | Phase 2 | Phase 2 pins exclusion, `SIGKILL` release, and crash recovery with the step 7 tests. |
| A-2 | The `Guardrails contract` failure is pre-existing | deferred, non-blocking | Phase 3 | Rerun on the final head (plan step 10). A repeat failure routes to a separate diagnosis. |
| A-3 | `codex-plugin.test.ts` does not compare bundled contents | validated | Phase 1 | Validated by the bundled-copy change plus the passing test. |
| A-4 | `node:sqlite` is available; `bun:sqlite` fallback; named error when neither works | validated | Phase 2 | Loader, fallback, and the named error are implemented and covered here. |
| A-5 | Multi-process tests run TypeScript sources via `execFile("bun", ["-e", code])` with no build step | validated | Phase 2 | The step 7 harness relies on it. |
| A-6 | No older checkout writes the same store concurrently during an upgrade; legacy `.lock` is dead (removed) or live (hard error) | assumption, non-blocking (interoperability) | Phase 2 | Legacy migration is the only cross-version path; mixed-version writers stay out of scope. |
| A-7 | The state root is on a local filesystem whose locking SQLite can use | assumption, non-blocking (interoperability) | Phase 2 | Recorded as R-2; not machine-checkable, not silently assumed away. |

## Parallel Opportunities

- **Phase 1 ∥ Phase 2**: no shared files and no build-order dependency; separate agents could execute them concurrently.
  - *Rationale*: Phase 1 edits skill Markdown and deletes two turn-memory files; Phase 2 rewrites `file-store.ts`, `workflow-state.ts`, and the lock tests.
  - *Caveat*: commits stay separate per the commit invariant, and neither phase pushes. Phase 3 must run after both.

## Execution Order

1. Complete Phase 1 (or run it in parallel with Phase 2), verify acceptance criteria, set `status: completed`, update this table.
2. Complete Phase 2 with `/b-build-hard`; do not accept AC-4/AC-6 without the full lock test matrix passing and the bundles synchronized.
3. Update the summary row.
4. Complete Phase 3: correct the docs sentence against the shipped code, commit, push `feat/show-the-proof`, confirm `Unit tests`, `Guardrails contract`, and `Subject lifecycle policy` pass and the bots report no unresolved finding.
5. Mark the subject complete only when every AC on the plan is checked on the pushed head. Do not merge the PR (out of scope).

## Execution Workflow

Use this overview as the durable navigation map for an OMP execution session. For each phase:
1. Read the first non-completed phase from the Phase Summary table.
2. Read that discrete phase file and execute only its scope using the listed `buck_hint`.
3. If the phase's `omp_execution` is `orchestrate | workflow`, drop the matching keyword (orchestrate, workflow, or workflowz) on the first turn before the build command. If it is `goal`, run `/goal set "<plan User Goal>" --budget <omp_goal_budget>` first instead. None of these phases use those modes.
4. Run `/b-review` against the phase file after implementation.
5. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
6. Run `/b-save` so memory, draft commits, phase state, and review/iteration artifacts are durable.
7. Run `/b-commit` to checkpoint durable state.
8. If interrupted mid-cycle, leave the phase file `status: in-progress`; the session resumes from that phase and any active `iterate-*.md` artifact.

**Commit invariant**: one phase completion equals one commit. Do not batch multiple completed phases into a single commit; run `/b-save` → `/b-commit` after each phase, before queueing the next.

## Execution Checklist

- [x] Phase 1: Skill Text Consistency — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [x] Phase 2: SQLite Kernel-Released Lock and Lock Test Matrix — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [ ] Phase 3: Token-Attribution Docs, Push, and Final-Head Verification — build → review → iterate if in-plan issues → docs if doc impact → save → commit → push → confirm CI and bot reviews

## Notes

- Work directly on `feat/show-the-proof`; the PR author is the user and commits land on the branch. Only Phase 3 pushes.
- The lock is a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite`. Do not reintroduce a `.lock` file, a PID-liveness decision, a reclamation claim, or a lock-identity check in `#publish`; those were reviewed and rejected.
- Do not add `b-proof-of-done` to the Codex bundle, and do not add a bundle-equality assertion to `scripts/codex-plugin.test.ts` (out of scope).
- `tsc --noEmit` has a pre-existing `Promise.withResolvers` error in `file-store.ts` from the compiler `lib` setting, present on `master`; only the removed `Stats`/`FileHandle` imports are in scope.
- On the final head, `Unit tests`, `Guardrails contract`, and `Subject lifecycle policy` must pass; Bugbot and CodeRabbit must report no unresolved finding.
- Plan-internal tension to watch (Phase 3, AC-9 vs A-2): if the pre-existing concurrency test fails again, AC-9 cannot be met inside this plan. Report it; do not hide it or patch it here.