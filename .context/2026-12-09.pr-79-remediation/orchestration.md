---
status: active
subject: 2026-12-09.pr-79-remediation
updated: 2026-12-09
---

| Run | Slice | Stage | Evidence |
|---|---|---|---|
| Preparation | plan-fix-pr-79.md | revised; phases stale | plan-fix-pr-79.md revision 2026-12-09; plan-fix-pr-79-phases.md; phase-1-skill-text-consistency.md; phase-2-storage-lock-and-docs.md |
| RefreshPhases | plan-fix-pr-79.md | phases refreshed (3 phases) | plan-fix-pr-79-phases.md; phase-1-skill-text-consistency.md; phase-2-sqlite-lock-and-tests.md; phase-3-docs-and-final-head.md; backlog items + todo |

The user authorized replacing the unsafe plain-delete lock remedy with a race-safe SQLite transaction lock. Phases were regenerated against that revised plan: Phase 1 (skill text, unchanged scope, still first), Phase 2 (SQLite kernel-released lock, `close()` wiring, lock test matrix, bundle sync), Phase 3 (docs sentence, push, final-head CI/bot verification). The previous `phase-2-storage-lock-and-docs.md` is withdrawn.
