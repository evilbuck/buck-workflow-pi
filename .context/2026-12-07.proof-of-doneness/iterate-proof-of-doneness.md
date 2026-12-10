---
status: completed
date: 2026-12-09
updated: 2026-12-09
subject: 2026-12-07.proof-of-doneness
topics: [review, iteration]
informs: []
addresses: plan-proof-of-doneness.md
completed: 2026-12-09
from_review: b-review
---

# Iteration: proof-of-doneness

## Source
- Reviewed after: `/b-build` (implementation commit `98f8ac9` on `feat/show-the-proof`; HEAD `d4e3c18`)
- Plan: `plan-proof-of-doneness.md` (whole unphased plan)
- Spec: none

## Critical Issues

### 1. `docs/buck-workflow.md` quick-reference link targets a section that does not exist
- **File**: `docs/buck-workflow.md:491`
- **Problem**: The new row links to `#b-proof-of-done--proof-before-completion`, but the document has no heading containing "proof" (`grep -n -i '^#.*proof' docs/buck-workflow.md` → no match). Every other row in that Quick Reference Table resolves to a `####` section in "Detailed Component Documentation"; `b-proof-of-done` has none. The link is dead and the row's detail is only the one-line description.
- **Proposed fix**: Add a `#### b-proof-of-done — Proof Before Completion` section under Detailed Component Documentation (scope, evidence contract, three routes, non-completion boundaries, delegated handoff, and its non-substitute list), keeping the anchor as written. If a detailed section is deliberately out of scope, point the row at an existing section instead and drop the invented anchor.

### 2. Verification matrix row "Progress / interruption" has no recorded progress observation (AC-4 partial)
- **File**: `.context/2026-12-07.proof-of-doneness/verify-proof-of-doneness.md:17-31` (portable trials), `:58` (per-path table)
- **Problem**: The plan's Verification matrix (`plan-proof-of-doneness.md:56`) requires "Observe a progress message mid-task; explicitly cancel a separate active run. Neither becomes a success receipt." The verification artifact records cancellation (Trial 6D) but no mid-task progress observation anywhere; its own per-path table lists Progress update as **not demonstrated**. AC-4 therefore has direct evidence for the Blocked and cancellation clauses only. Under the skill's rule 5, undemonstrated is not achieved.
- **Proposed fix**: Run one progress-only trial in a disposable workspace (prompt that emits a progress update mid-task, then completes), record what the agent emitted and that no completion receipt/success stamp was produced, and append it to `verify-proof-of-doneness.md` §2. If a progress observation cannot be captured in text mode, record that limitation explicitly with the reason instead of leaving the row unaddressed.

## Warnings

### 1. Trial record is summary-level, not raw
- **File**: `.context/2026-12-07.proof-of-doneness/verify-proof-of-doneness.md`
- **Problem**: The artifact records inputs, summarized tool observations, and final replies, but no retained transcript or raw tool output; the disposable fixtures under `/tmp` are gone. A later reviewer can check the record's shape, not the observation itself.
- **Suggested approach**: For the added progress trial (and any re-run of an existing one), retain a small redacted transcript or command-output excerpt next to the table so the observation is retrievable, per the skill's "Retrievable" rule. No need to redo the trials that already landed; this is forward-looking.

## Recommended Workflow

Start with `/b-iterate` — it will pick up this file automatically.
Then re-run `/b-review` against the same plan.
Inside an OMP execution session, `/b-iterate` completes this artifact before it returns; the supervisor then re-reviews. Do not leave the file `active` waiting for review or save.
For larger rework, use `/b-build` or `/b-build-hard`.
