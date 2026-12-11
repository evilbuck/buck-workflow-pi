---
date: 2026-12-11
domains: [tooling, testing]
topics: [workflow-reorg, skill-pruning, extras, bun-coverage]
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
artifacts:
  - phase-1-prune-and-move-extras.md
  - iterate-phase-1-prune-and-move-extras.md
  - review-phase-1-cycle-3.md
  - acceptance-phase-1.json
related:
  - .context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions.md
priority: high
status: completed
---

# Workflow reorganization Phase 1: prune dead weight and move extras

## What shipped

Retired 12 superseded surfaces; moved `manage-herdr-panes` and `product-tour` to opt-in `extras/`; preserved the two live memory extensions and default install/Codex parity. Remove default paths, wires and active references in the same phase. Move still-used save and package-retention helpers before deleting their old homes. `extensions/sql-memory/` and `extensions/turn-memory/` remained byte-identical to the baseline.

## Verification

Latest stable mise Bun 1.4.5 on both parent and child PATH: `bun run test` passed (1,622 Vitest, 62 bundled, 102 Bun-native, plus SQLite smoke); required guardrails passed (85.5% coverage vs unchanged 84%); final Codex parity passed 7/7. The isolated-HOME installer verified 347 links and installed neither extra. Current source rows match the retained Cycle 3 review (192 rows).

- [Phase](../2026-12-11.workflow-reorg-and-tommy-adoptions/phase-1-prune-and-move-extras.md): `c68782e7-0b3a-4f2d-acb5-a293931e14e4`; all four criteria checked.
- [Review](../2026-12-11.workflow-reorg-and-tommy-adoptions/review-phase-1-cycle-3.md): `5d872eea-afd2-43b4-af27-cd81e469284f`; pass with no open in-plan issues.
- [Acceptance](../2026-12-11.workflow-reorg-and-tommy-adoptions/acceptance-phase-1.json): `437c8665-0784-48e0-9c39-7deb37fe6b07`. Reviewed source manifest SHA-256: `bba81944a64bdb41de36ac39ec69320382c4cf9d797da482a74e7d4a09b2cdaa`.

## Reusable fix

Bun 1.4.0 inherited by child scripts crashed the coverage collector in RangeTree. Selecting Bun for the parent alone did not fix it. Prepend the directory returned by `mise which bun` to `PATH`, refresh the shell command cache, and run `bun run test` rather than unscoped `bun test`; the manifest dispatches the Vitest, bundled and Bun-native suites. Verify the child runtime as well; do not relax guardrails.

Only Phase 1 is complete; Phases 2–7 remain pending and the subject stays active.
