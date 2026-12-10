---
status: completed
lifecycle_schema: 1
lifecycle_revision: 3
lifecycle_last_transition: close-verified
date: 2026-12-09
subject: 2026-12-09.pr-79-remediation
topics: [b-proof-of-done, b-build, b-review, bundle-parity, pr-79, turn-memory]
memory: [pr-79-remediation-2026-12-09.md]
---

# PR #79 remediation

## User Goal

PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.

## What shipped

- Phase 1 (Markdown only): `b-proof-of-done` names a failed required gate with an authorized fix under **Still actionable**, and the **Proven** route records an explicit user override shown as failed and overridden, never passed. Both `b-build`/`b-review` bundle copies are byte-identical to canonical; two stray turn-memory files are removed.
- Phase 2: `FileStorageStore` locks with a SQLite `BEGIN IMMEDIATE` transaction on `<root>/.lock.sqlite` (kernel-released, no stale-lock heuristic); `close()` is wired for both file adapters; a one-time legacy `.lock` migration remains; canonical and bundled lock matrices pass 61/61.
- Phase 3: the `docs/oh-my-pi.md` retention sentence matches the shipped background persistence, ≤1 s shutdown wait, and pending-writes warning. The recurring Guardrails red was diagnosed as an unawaited `writeProjection` test race (`diagnosis-guardrails-flake.md`) and fixed test-only in `149e006`.

## Verification

- Final head `149e00639fb7cd281a9cf4d3da78f9da430b34c1`: `Unit tests`, `Guardrails contract`, and `Subject lifecycle policy` all pass; CodeRabbit pass; Cursor Bugbot neutral.
- AC-1 through AC-9 each judged separately with native Jev `openrouter/typesafe/jev-1.14-20261014`; all ballots >= 0.7 (0.90–0.96). Records: `phase-3-docs-and-final-head.md`, `review-phase-3-cycle5.md`.
- PR #79 remains open and unmerged; the Codex-bundle exclusion and the `.context/2026-12-07.proof-of-doneness` findings stay recorded out-of-plan.

## Related

Memory: `.context/memory/pr-79-remediation-2026-12-09.md`
