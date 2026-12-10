---
date: 2026-12-09
domains: [implementation, docs, workflow]
topics: [b-proof-of-done, b-build, b-review, bundle-parity, pr-79, turn-memory]
subject: 2026-12-09.pr-79-remediation
artifacts:
  - phase-1-skill-text-consistency.md
  - review-phase-1.md
related: []
priority: high
status: active
---

# PR #79 remediation — Phase 1 skill text consistency

## User Goal

PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.

## What shipped

- Phase 1 of the PR #79 remediation (Markdown only): the `b-proof-of-done` skill now names a failed required gate with an authorized fix under **Still actionable**, and the **Proven** route records an explicit user override — the receipt shows that gate as failed and overridden and never as passed.
- `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` were copied over their `plugins/buck-workflow/skills/` bundle copies so each pair is byte-identical; `b-proof-of-done` was deliberately not added to the bundle.
- Two unrelated turn-memory files (`066fc3f2…`, `b08e346c…`) were removed from the branch.
- `docs/buck-workflow.md:1458-1459` route mirror refreshed to match the skill text.

## Verification

- AC-1: read-back of `skills/b-proof-of-done/SKILL.md:57-59,63` — both routes carry the new cases and the never-a-pass sentence survives at `:81`.
- AC-2: `git hash-object` equal for both canonical/bundled pairs (`fa135087…`, `70b5470e…`); `diff -q` reports no difference.
- AC-3: both turn-memory files are tracked deletions and absent from the working tree.
- A-3: `bun --bun vitest run scripts/codex-plugin.test.ts` — 7/7 pass.
- Independent review `.context/2026-12-09.pr-79-remediation/review-phase-1.md` — Pass with warnings, zero in-plan issues; retained revision `da6f3303-040e-4a4e-a422-edff0c7f3c1a`, fingerprint matches the current in-scope bytes.
- Native Jev acceptance (2026-12-09 repair, model `openrouter/typesafe/jev-1.14-20261014`): AC-2 `0.90`, AC-3 `0.95` on batch `jdgb-15eed742374c58ea`; AC-1 `0.96` on line-precise reassessment batch `jdgb-15eed757008c58ee` after an initial `0.06`. All accepted at the `>= 0.7` cutoff; the earlier unsupported stamps were reset and did not count.

- `skills/b-proof-of-done/SKILL.md` — Read-back :57-59,63: Proven records an explicit user override shown as failed and overridden, never passed; Still actionable names a failed required gate with an authorized fix; :81 keeps 'a failed check ... is never a pass'.
- `plugins/buck-workflow/skills/b-build/SKILL.md` — git hash-object equals canonical skills/b-build/SKILL.md (fa135087565e16ddfc4877d4169255efcfd3d529); diff -q clean.
- `plugins/buck-workflow/skills/b-review/SKILL.md` — git hash-object equals canonical skills/b-review/SKILL.md (70b5470e1559ac2c81065f8b91c2e0fa41bdbd45); diff -q clean.
- `.context/turn-memory/turn-memory/066fc3f2de7b41dc61a822aa6aeeb336.md` — Tracked deletion, file absent from the working tree; included in the phase commit.
- `.context/turn-memory/turn-memory/b08e346c98740b85a5b22d637d82cb6f.md` — Tracked deletion, file absent from the working tree; included in the phase commit.
- `scripts/codex-plugin.test.ts` — bun --bun vitest run scripts/codex-plugin.test.ts: 7/7 pass after the bundle copies changed.
- `docs/buck-workflow.md` — :1458-1459 route mirror updated to name the override path and the failed-gate case; the :491 row still resolves to the :1449 heading.

## Notes

- Guardrails skipped: every phase path is Markdown or a `.context/` bookkeeping deletion (docs-only).
- The earlier `jev` (TypeSafe API key) failure was superseded: acceptance was verified through the native `judgeBatch` route against OpenRouter Jev, not by the evidence list or the independent review.
- Out-of-plan findings surfaced by review, routed to a future `/b-plan`: b-review has no status for a failed-and-overridden gate; the `b-review` pointer drops a `b-proof-of-done` qualifier; "recorded in session memory" is unreachable for standalone tasks; a "complete but not passed" bridge could be stated.
