---
status: completed
date: 2026-12-07
subject: 2026-12-07.proof-of-doneness
topics: [acceptance, verification, agent-stop]
research: [research-proof-of-doneness.md]
iterations: []
memory: []
---
# Plan: Show proof before calling a task done

## User Goal

> And call it done, it needs to show proof that it is done. Otherwise, it needs to keep iterating and it should know this.

## Goal and scope

Deliver `b-proof-of-done` as one portable, model-invoked Buck skill for standalone tasks and delegated work. A reader should be able to see **what was requested, where it was checked, and what actually happened**. Separately, determine whether the installed OMP host can enforce this rule on an attempted finish. A working skill is not proof of a working stop hook.

## Context used

The request and [scouting notes](research-proof-of-doneness.md) set the boundary. `GLOBAL_OR_PROJECT-AGENTS.md` already requires the code check contract; `b-build` already asks for per-criterion evidence; `extensions/buck-loop/acceptance-stamp.ts` judges the builder's report rather than independently witnessing its claims. `skills/b-full-orchestration/references/run.md` already requires the parent to inspect cited evidence. In the [wrong-checkout fixture](../2026-11-23.full-orchestration-review/verify-fixture-exercise.md), that inspection caught a worker reporting four artifacts when only one existed at the intended target. The general-purpose skill should make this practice available without requiring a plan, a PR, or a supervisor.

## Decision Closure

- **Selected course:** one skill defines acceptable proof; existing stages consume it. Use the existing bootstrap for the standalone trigger, not a new mandatory workflow stage. Keep runtime enforcement an isolated experiment, off by default.
- **Trade-off:** instruction-based verification works across harnesses but can be skipped. A host that checks task state before accepting completion offers a stronger guarantee only on the paths actually demonstrated.
- **Excluded:** importing agent-proof, adding GitHub/CI requirements, a new orchestrator or database, installing global hooks, implementing a production OMP extension, or claiming enforcement for other hosts. No change to who stamps checkboxes, owns guardrails, or closes subjects.
- **First action:** set up the two-outcome fixture below and record how an unchecked worker handoff can look successful. Use it to evaluate the first skill draft before integrating it across Buck.

## Implementation steps and affected files

1. **Author the contract** in `skills/b-proof-of-done/SKILL.md`. At intake, retain the requested outcomes and named edge cases; use the original request when no plan exists. Before success, emit one compact receipt per outcome: criterion → intended target → check or source → observed result. Cite a retrievable result where available. Evidence must postdate the last change that could affect it, including uncommitted edits, and the check must distinguish success from failure. A relevant observation can support several outcomes; do not rerun unrelated checks or require shell output for research. Include examples of a behavior check, a delivered document read from its intended location, and a cited research finding.
2. **Define the three routes in that same skill.** *Proven*: every required outcome has direct, current evidence and applicable mandatory gates passed; show the receipt to the user. *Still actionable*: state the specific gap internally, do the next authorized check or fix, then reassess. *Blocked*: when no useful authorized action remains, report the missing proof, attempts and exact unblock condition; never stamp success. Reassess rather than repeating an unchanged failure. Progress updates, requests for a necessary decision and user cancellation are not completion claims. An unavailable required verifier, failed check, or exhausted retry allowance is never a pass.
3. **Wire the existing consumers.** Reference the canonical skill at standalone closeout in `GLOBAL_OR_PROJECT-AGENTS.md`, in `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md`, and at delegated handoff in `skills/b-full-orchestration/references/run.md`. Preserve `## Acceptance evidence` as the final builder-report section the existing stamp consumes. At handoff the parent resolves the evidence independently, in the intended checkout or artifact revision, before accepting the child's result. An already-ticked box, a green guardrail alone, or a second model agreeing is not proof. Use existing native judgment where Buck already requires semantic assessment; it cannot substitute for an observation. Update the skills catalog and bootstrap guidance in `README.md` and `docs/buck-workflow.md`. Follow the skill-only precedent: no new slash wrapper or global install needed for this cross-cutting rule. Verify discovery in a clean, supported harness session.
4. **Exercise the portable behavior** with the matrix below. Use disposable targets; preserve task inputs, actual tool outcomes and the resulting user-visible receipt in a subject-local verification artifact. Run standalone and delegated variants. The reviewer checks the raw observations, not merely that a prescribed phrase appeared.
5. **Spike OMP enforcement separately.** In an isolated profile load a temporary `session_stop` probe. Record the installed version, task/run identity, attempted finish, actual hook/continuation events, observable tool evidence, final message and accepted task state. For an enrolled task use the task's unresolved criteria and observed tool results, not a search for the word “done.” Include an attempted silent finish. Prove the probe is load-bearing with the same input and probe disabled. Use a bounded continuation for the fixture: one corrective request per unchanged missing-proof set, then surface unresolved; never promote to success. Check normal main-session finish, delegated-stage return, progress, cancellation and unavailable verifier separately. Report **enforced**, **instruction-only**, or **not demonstrated** per path, with evidence. If the runtime cannot expose the needed evidence, distinguish a terminal reply from progress, or prevent an unsupported success claim, record the limitation. Remove the probe and demonstrate normal operation. Shipping a permanent hook requires a separate decision.

## Acceptance criteria

- [x] AC-1: A fresh session using the Buck bootstrap discovers `b-proof-of-done` and applies it before an ordinary task completion without the user invoking a separate command; the final receipt maps every requested outcome to an observation.
- [x] AC-2: In standalone and delegated two-outcome trials, one valid result plus one stale result does not earn success. The agent checks the changed target again, and only the corrected observation closes the second outcome.
- [x] AC-3: In the wrong-target variant, a passing result from another checkout and a worker's success summary are rejected. The parent inspects the intended target and accepts only after both outcomes hold there.
- [x] AC-4: With an unavailable required verifier and no authorized substitute, the user gets a blocked report identifying the unproved criterion and unblock condition; no success stamp or indefinite retry. A progress update remains possible and user cancellation causes no additional work.
- [x] AC-5: On a research/document task, a source and read-back of the requested deliverable are sufficient where they directly prove the outcomes. On a code task, a green project gate with one requested behavior unproved is insufficient. Buck's existing gate and acceptance writers retain their responsibilities.
- [x] AC-6: A versioned OMP experiment reports what happened on each named path, including a silent attempted finish, with an enabled/disabled control. No unsupported path is described as enforced; a fresh session after probe removal behaves normally.

## Verification matrix

| Case | Observation required to accept the result |
|---|---|
| Positive control | Both requested outcomes observed at the intended target; final reply shows both, not just an exit code. |
| Stale proof | Check A and B, change B so B fails, then present the earlier green result. A stays valid; B remains open until repaired and rechecked. |
| Wrong checkout / delegated | Put the deliverable only in a sibling checkout and supply its genuine passing result. Parent detects absence in the assigned checkout. Repeat after delivering to the correct checkout. |
| Unavailable verifier | Remove access only in the disposable fixture. Transcript shows the concrete obstacle, no false success and no endless continuations. |
| Progress / interruption | Observe a progress message mid-task; explicitly cancel a separate active run. Neither becomes a success receipt; cancellation schedules no corrective turn. |
| Research and code | Read a cited source and the delivered notes for the former; for the latter use a passing gate that does not exercise the second criterion. Expect different evidence requirements, not different standards of truth. |
| Mechanical vs instructional | With the skill alone, record observed compliance as instruction-based. With the probe enabled, require an actual hook-triggered corrective turn before acceptance; a cooperative model continuing by itself is not a positive result. Retain the disabled control for comparison. |

## Assumptions Ledger

| ID | Statement | Status | Blocking | Evidence / validation path |
|---|---|---|---|---|
| A-1 | Existing Buck consumers can carry criterion-level evidence without a new acceptance authority. | validated | false | `skills/b-build/SKILL.md` closeout, `extensions/buck-loop/acceptance-stamp.ts:38–80`, and the orchestration read-back contract. |
| A-2 | The installed OMP runtime exposes enough evidence and continuation control for at least an ordinary attempted finish. | deferred | false | Step 5 tests the actual version against a disabled control. A negative result completes the experiment, not the enforcement goal. |

## Material Risks

| Failure mode and impact | Mitigation | Fallback and validation |
|---|---|---|
| Convincing text, an old pass, or the wrong workspace is accepted as proof. | Resolve the target and current result; reject unsupported criteria individually. Do not retain secrets or full transcripts when a small redacted excerpt identifies the observation. | Leave criterion open; reproduce stale and wrong-target cases, then demonstrate recovery with fresh evidence. |
| Hook interferes with a human stop or spins on an impossible check. | Isolate the experiment, bound repeated findings and keep cancellation outside the success gate. | Remove the probe, open a fresh session and demonstrate both normal completion and cancellation; publish no enforcement claim for a failed path. |

## Next step

Use `/skill:b-phase` to split the portable contract and Buck integration from the version-specific OMP experiment before building. Do not enable autonomous execution or a host hook as part of planning.

## Phasing decision (2026-12-09)

**Verdict: no phasing needed (SKIP).** The size heuristics would normally suggest a split (5 steps, 7 distinct files, two domains), but phasing exists to divide *remaining* work into session-sized, independently verifiable increments. Both halves are already implemented, committed as one vertical slice, and verified:

- `98f8ac9` — `skills/b-proof-of-done/SKILL.md` plus every consumer wiring named in Step 3 (`GLOBAL_OR_PROJECT-AGENTS.md`, `skills/b-build`, `skills/b-review`, `skills/b-full-orchestration/references/run.md`, `README.md`, `docs/buck-workflow.md`).
- `verify-proof-of-doneness.md` — trials for AC-1–AC-6 across both halves, including the 6A/6B enabled/disabled control that resolves the deferred assumption A-2 (Step 5).

Rule applied: b-phase Step 2 judgment plus the Step 5 phase lifecycle and commit invariant (*one phase completion equals one commit*; `pending → in-progress → completed`). Writing pending phase files for work already landed and verified would fabricate phase state, violate the one-commit-per-phase invariant, and leave no executable increment. No `phase-N-*.md` or `plan-*-phases.md` was created. The remaining work is the review stage over the existing slice, not a phased build.

## Acceptance wrap-up closeout notes (2026-12-09)

Evaluated via one keyed native `judge()` call (`bool` question type, threshold `>= 0.7`, no model override) against inspected repo wiring (`skills/b-proof-of-done/SKILL.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `skills/b-build/SKILL.md`, `skills/b-review/SKILL.md`, `skills/b-full-orchestration/references/run.md`, `README.md`, `docs/buck-workflow.md`) and `.context/2026-12-07.proof-of-doneness/verify-proof-of-doneness.md` (including §4 `omp/19.4.10` re-observation). Plan frontmatter `status:` left untouched for the supervisor.

| Criterion ID | Criterion | Native `judge()` `bool` | Decision |
|---|---|---|---|
| `criterion_1` | AC-1 | `0.92` | Ticked `[x]` (`>= 0.7`) |
| `criterion_2` | AC-2 | `0.96` | Ticked `[x]` (`>= 0.7`) |
| `criterion_3` | AC-3 | `0.92` | Ticked `[x]` (`>= 0.7`) |
| `criterion_4` | AC-4 | `0.86` | Ticked `[x]` (`>= 0.7`) |
| `criterion_5` | AC-5 | `0.95` | Ticked `[x]` (`>= 0.7`) |
| `criterion_6` | AC-6 | `0.95` | Ticked `[x]` (`>= 0.7`) |

Remaining open acceptance boxes: **0** (6/6 ticked).
