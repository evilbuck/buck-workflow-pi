---
name: b-proof-of-done
description: Require direct, current proof of every requested outcome before calling any task done; otherwise keep iterating or report blocked. Model-invoked portable contract for standalone tasks and delegated handoffs (skill-only, no slash wrapper).
---

# b-proof-of-done: Proof Before Completion

Do not call a task done until you have shown direct, current proof that every requested outcome holds at its intended target. If proof is missing, stale, or from the wrong target and an authorized action can obtain or repair it, keep iterating instead of handing the user a checklist or claiming success.

## Scope & Ownership

- Applies to standalone tasks, plan-backed builds, reviews, and delegated handoffs.
- Does **not** require a plan, a PR, or a supervisor.
- Preserves existing Buck owners: `b-build` and the loop supervisor own acceptance-box stamping (`## Acceptance evidence`), `b-guardrails-check` owns project gates, `b-review` owns completion audits, and `subject-lifecycle.ts` owns subject closure. This skill defines what counts as proof across all of them.

## 1. Intake: Retain Outcomes

At task start, list the observable outcomes requested by the user (or the active plan/phase, if one exists), including any named edge cases, error paths, or target locations.

- For a one-line request without a plan, the request itself is the outcome list.
- Do not silently drop an outcome or replace a hard criterion with a weaker check after seeing the results.

## 2. Evidence Contract

Before claiming completion, map every required outcome to one compact receipt line:

```text
<criterion> → <intended target> → <check or source> → <observed result>
```

Rules for acceptable proof:

1. **Direct & current.** Evidence must postdate the last change that could affect the outcome, including uncommitted working-tree edits. Earlier passes before a relevant edit are stale.
2. **Discriminating.** The check must be able to fail if the requested behavior or deliverable were absent. A passing command that does not exercise the criterion is insufficient.
3. **Retrievable.** Cite a concrete path, revision, command output, or source URL/excerpt where available. Do not dump secrets or full transcripts when a small redacted excerpt identifies the observation.
4. **Proportionate.** One relevant observation may prove multiple outcomes. Do not rerun unrelated checks, and do not require shell output for research or document tasks where source inspection and read-back directly prove the outcome.
5. **Non-substitutes.** None of the following is proof on its own:
   - an already-ticked `[x]` checkbox or `status: completed` field,
   - a green project guardrail or test suite that does not cover the requested outcome,
   - a persuasive summary from a worker or subagent,
   - a second model agreeing (including native judgment — where Buck uses native judgment for semantic assessment, it assesses *relevance* of an observation, never substitutes for one).

### Examples

- **Behavior check (code):**
  `Expired reset links rejected → src/auth/reset.ts (current worktree) → bun test src/auth/reset.test.ts -t "expired" → 1 pass: HTTP 410 returned, password hash unchanged; fresh link returned HTTP 200 and updated hash.`
- **Delivered document (intended location):**
  `Migration guide written → docs/migrate-v2.md (intended checkout) → read back docs/migrate-v2.md:1-45 → file exists at target path with upgrade steps and rollback commands.`
- **Cited research finding:**
  `Confirm OMP stop-hook behavior → upstream coding-agent test → read agent-session-session-stop-will-continue.test.ts → normal-settle path invokes session_stop and accepts continuation; open PR #20917 documents gaps on other termination paths.`
- **UI / visual check (`/b-qa` verdict):**
  `Checkout drawer renders cleanly on mobile → http://127.0.0.1:4173/checkout (current checkout) → /b-qa verdict doc (.context/.../qa-report.html + validated qa-manifest.json) → Pass with post-edit screenshot (01-mobile-drawer.png) and 0 console/network errors.`

### Recognizing `/b-qa` Verdicts as UI Proof

A validated [b-qa](../b-qa/SKILL.md) verdict artifact (`qa-manifest.json` + self-contained HTML verdict doc rendered by `skills/_shared/ui/scripts/render-qa-html.ts` after the last relevant edit) counts as direct, current proof for UI/visual outcomes:
- **`Pass` or `Pass with observations`** (backed by current screenshot/GIF or console/network log evidence) proves that UI criterion. Surface any recorded observations transparently.
- **`Fail`** (confirmed across 2 fresh-start retries) keeps the task **Still actionable** — never `Proven`.
- **`Not run`** (including missing browser tooling) keeps the task **Blocked** or **Still actionable**, never `Proven`.

## 3. Three Routes

Evaluate every required outcome against the evidence contract and take exactly one route:

### Proven
Every required outcome has direct, current evidence at its intended target, and each applicable mandatory gate has passed or, where the project's contract permits, was explicitly overridden by the user. Record every failed-and-overridden gate and its reason in session memory, and report it as failed and overridden.
- An explicitly overridden gate satisfies that gate for completion only; every outcome still requires direct, current proof.
- The receipt shows that gate as **failed and overridden**. Never report an overridden gate as passed.
- Emit the compact receipt in the final reply so the reader sees what was requested, where it was checked, and what actually happened.

### Still actionable
An outcome lacks direct, current proof (missing, stale, failed, or observed only in the wrong target), or a required gate has failed, and an authorized action can fix or verify the gap.
- Name the specific gap internally, run the next authorized fix or check, and reassess.
- Do not finalize or stamp success.
- Reassess rather than repeating an unchanged failure.

### Blocked
No authorized, useful next action remains (for example: a required verifier, credential, or environment is unavailable with no authorized substitute, or a bounded retry allowance is exhausted).
- Report the exact unproved criterion or failed gate, what was attempted, and the concrete unblock condition.
- Never stamp success, never mark criteria done, and never loop indefinitely.

## 4. Non-Completion Boundaries

The following are **not** completion claims and must not be forced into a completion receipt or trigger corrective retries:

- **Progress updates** sent mid-task.
- **Clarification or decision requests** when blocked on a genuine user decision.
- **User cancellation / interruption** — stop immediately and schedule no additional work.

An unavailable required verifier, a failed check, or an exhausted retry allowance is **never** a pass.

## 5. Delegated Handoff Verification

When accepting work from a subagent or worker:

- Treat the worker's summary as a claim, not proof.
- Independently resolve the cited evidence in the **intended checkout or artifact revision** (re-read the named file, re-run the focused check, or inspect the retained revision) before accepting the result.
- Reject passing results produced in a sibling checkout, stale revision, or wrong target until the outcomes hold at the assigned target.
