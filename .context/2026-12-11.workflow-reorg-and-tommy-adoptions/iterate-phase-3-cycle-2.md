---
status: completed
completed: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
addresses: phase-3-consolidate-skill-clusters.md
from_review: review-phase-3-cycle-2.md
updated: 2026-12-11
---

# Phase 3: preserve first-edit and pinned-resume boundaries

Recommended workflow: /b-build-hard

### R1. Guard first inherited plan update against a changed local projection
- **Severity**: P1
- **Problem**: Guard first inherited plan update against a changed local projection — skills/_shared/storage/file-store.ts:533
- **Fix**: Check the exact visible predecessor even before a branch-local pointer exists. Leave changed projection bytes alone; distinguish legitimate unchanged and absent projection. Add tests for edits between inherited read and first correction.

### R2. Keep exact legacy adapter-only restoration available when Git objects are absent
- **Severity**: P2
- **Problem**: Keep exact legacy adapter-only restoration available when Git objects are absent — skills/code-review/scripts/pr-context.ts:520
- **Fix**: Check immutable retained metadata and hashes. When objects are available preserve local cross-check and mismatch rejection; when truly absent restore evidence only, clearly report absence of source verification, and do not use evidence-only legacy output for a posting action. No lazy network fetch.

### R3. Keep the exact approved tracker draft accessible on resume
- **Severity**: P2
- **Problem**: Keep the exact approved tracker draft accessible on resume — skills/b-backlog/scripts/tracker-attempt.ts:48,61
- **Fix**: Use a scoped immutable approval snapshot bound to the CAS attempt and approved draft revision so replacement of the editable draft does not prevent verification. Retain it privately, do not broaden historical read visibility or grant a second create. Test draft edits after acknowledged creation.

### R4. Use GitHub-style merge-base diff for new captures
- **Severity**: P2
- **Problem**: Use GitHub-style merge-base diff for new captures — skills/code-review/scripts/pr-context.ts:443
- **Fix**: Pin merge-base alongside requested base/head and compute left-side anchors against it for new captures. Preserve historical retained diff bytes and identity. Test a diverged local base with read-only/offline fixture.

Use read-only or offline fixtures. No live publication, exploitation, or edits outside this active slice.

## Verified repairs

Bun 1.4.5: 216 focused checks passed, including offline publication, original capture/posting refusal, pin restore, issue resume and guardrails. See cycle 4 supervisor evidence `ce4e0665-c380-4293-b3c2-d3b1f63e082f` on SHA-256 `a1b0ba5893dfdb83a1924ffe6c48e5d971ff3f9711d782f597cf3270b88c3249`. This closes the iteration only; the independent review and phase acceptance are separate gates.
