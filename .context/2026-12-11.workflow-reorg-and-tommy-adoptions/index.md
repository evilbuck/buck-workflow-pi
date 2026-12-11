---
status: active
lifecycle_schema: 1
lifecycle_revision: 2
lifecycle_last_transition: activate
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [workflow-reorg, skill-pruning, extras, bun-coverage]
memory: [workflow-reorg-phase-1-2026-12-11.md]
---

# Workflow reorganization and Tommy adoptions

## Phase 1 save

Retired 12 superseded surfaces; moved `manage-herdr-panes` and `product-tour` to opt-in `extras/`; preserved the two live memory extensions and default install/Codex parity.

Latest stable mise Bun 1.4.5 on both parent and child PATH: `bun run test` passed (1,622 Vitest, 62 bundled, 102 Bun-native, plus SQLite smoke); required guardrails passed (85.5% coverage vs unchanged 84%); final Codex parity passed 7/7. The isolated-HOME installer verified 347 links and installed neither extra. Current source rows match the retained Cycle 3 review (192 rows).

[Session memory](../memory/workflow-reorg-phase-1-2026-12-11.md).
