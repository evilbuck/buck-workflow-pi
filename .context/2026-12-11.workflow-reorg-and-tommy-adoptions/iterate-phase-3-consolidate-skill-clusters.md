---
status: completed
completed: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
addresses: phase-3-consolidate-skill-clusters.md
from_review: review-phase-3-cycle-1.md
updated: 2026-12-11
---

# Phase 3: repair review, planning, and handoff boundaries

Recommended workflow: /b-build-hard

### R1. Wired review treats lens flags as the writable loop
- **Severity**: P1
- **Problem**: Wired review treats lens flags as the writable loop — extensions/code-review-iteration/index.ts:118,409
- **Fix**: Reject --mode in both forms immediately on the wired command and point to the portable skill. Preserve bare command and existing flags.

### R2. Single-PR capture can select another repository
- **Severity**: P1
- **Problem**: Single-PR capture can select another repository — skills/code-review/scripts/pr-context.ts:575,590-612
- **Fix**: Bind metadata, fetch, ref namespaces/worktree and evidence to exact requested repository and pinned SHA; preserve restore behavior; offline fixtures only.

### R3. Plan-only lacks original comment text
- **Severity**: P2
- **Problem**: Plan-only lacks original comment text — skills/fix-pr/references/plan-from-feedback.md:7-17; skills/fix-pr/scripts/fetch-feedback.ts:242,460
- **Fix**: Keep exact untrusted body only in private inventory, not summary/log; deduplicate exact original bodies and redact before retained notes.

### R4. Local backlog null-CAS can replace an unadopted repo-files queue
- **Severity**: P1
- **Problem**: Local backlog null-CAS can replace an unadopted repo-files queue — skills/b-backlog/SKILL.md:83-88; skills/_shared/scripts/workflow-state.ts:435-448
- **Fix**: Use an adapter-backed safe adoption for an existing projection or fail before writing; protect existing queue and existing items/retries.

### R5. Plan write rejects a visible inherited baseline
- **Severity**: P1
- **Problem**: Plan write rejects a visible inherited baseline — skills/b-plan/references/revise-plan.md:3
- **Fix**: Route inherited updates through CAS correction with a stable idempotency key. Verify no concurrent update or published baseline is overwritten.

### R6. External filing must resume after acknowledged create
- **Severity**: P2
- **Problem**: External filing must resume after acknowledged create — skills/b-backlog/references/tracker-handoff.md:5-9
- **Fix**: Retain exact returned issue identity immediately against approved draft; resume verification and CAS link back without another create. Unknown outcome fails closed until recovered.

Verify the six boundary cases with offline evidence, preserving current checks and scope. No push, review post, issue creation, exploit development, lifecycle or phase bookkeeping.

## Repair evidence

Reviewed source candidate SHA-256: `fbc0049b81deefd0f167c623af615e53e61372c2651185c21275a81046a6d64c`. Independent supervisor rerun: 128 tests in eight suites passed covering wired review, exact offline capture, submit dry-run, private feedback inventory, workflow-state CAS/adoption, tracker attempt and Codex packaging. Independent cycle 2 review is a separate gate.
