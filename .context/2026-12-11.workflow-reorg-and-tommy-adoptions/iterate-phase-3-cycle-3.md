---
status: completed
completed: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
addresses: phase-3-consolidate-skill-clusters.md
from_review: review-phase-3-cycle-3.md
updated: 2026-12-11
---

# Phase 3: close remaining projection and pin boundaries

Recommended workflow: /b-build-hard

### R1. Allow byte-exact stamped cross-branch projections without accepting a dirty edit
- **Severity**: P1
- **Problem**: Allow byte-exact stamped cross-branch projections without accepting a dirty edit — skills/_shared/storage/file-store.ts:551; skills/_shared/scripts/storage-publication.test.ts:124
- **Fix**: Use exact current owner, stamp, immutable manifest record, and matching editable hash under the storage lock to recognize already-persisted bytes; keep predecessor CAS and reject unstamped, changed, corrupt or wrong-scope bytes. Preserve both existing tests.

### R2. Keep historical and current merge-base pins independently addressable at one SHA pair
- **Severity**: P2
- **Problem**: Keep historical and current merge-base pins independently addressable at one SHA pair — skills/code-review/scripts/pr-context.ts:282,375
- **Fix**: Use a version-qualified storage identity for current captures; list and restore old/new exactly with explicit disambiguation when ambiguous. Do not regenerate or overwrite existing pin bytes.

### R3. Enforce evidence-only restore on the actual submission path
- **Severity**: P2
- **Problem**: Enforce evidence-only restore on the actual submission path — skills/code-review/scripts/pr-context.ts:859; skills/code-review/scripts/submit-review.ts:80
- **Fix**: Do not infer posting eligibility merely from pin version; use verifiable fresh capture/source proof, anchored to canonical checkout and exact pinned diff/context, or fail closed before payload/network. Preserve offline dry-run for evidenced fixtures.

### R4. Pass the existing complexity gate without narrowing legacy pin tests
- **Severity**: P2
- **Problem**: Pass the existing complexity gate without narrowing legacy pin tests — skills/code-review/scripts/pr-context.test.ts:275-347
- **Fix**: Separate legacy mismatch, missing object and exact restore assertions, keeping every case. Targeted lizard over the entire changed test file must return no CCN >10.

Offline only. Preserve all existing gate thresholds and cases.

## Verified repairs

Bun 1.4.5: 216 focused checks passed, including offline publication, original capture/posting refusal, pin restore, issue resume and guardrails. See cycle 4 supervisor evidence `ce4e0665-c380-4293-b3c2-d3b1f63e082f` on SHA-256 `a1b0ba5893dfdb83a1924ffe6c48e5d971ff3f9711d782f597cf3270b88c3249`. This closes the iteration only; the independent review and phase acceptance are separate gates.
