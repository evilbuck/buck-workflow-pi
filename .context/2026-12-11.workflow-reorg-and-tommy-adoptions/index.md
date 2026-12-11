---
status: active
lifecycle_schema: 1
lifecycle_revision: 2
lifecycle_last_transition: activate
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [workflow-reorg, skill-pruning, extras, bun-coverage, checkpoint-commands, pr-publication, multi-harness]
memory: [workflow-reorg-phase-1-2026-12-11.md, workflow-reorg-phase-2-2026-12-11.md, workflow-reorg-phase-3-2026-12-11.md]
---
# Workflow reorganization and Tommy adoptions

## Phase 1 save

Retired 12 superseded surfaces; moved `manage-herdr-panes` and `product-tour` to opt-in `extras/`; preserved the two live memory extensions and default install/Codex parity.

Latest stable mise Bun 1.4.5 on both parent and child PATH: `bun run test` passed (1,622 Vitest, 62 bundled, 102 Bun-native, plus SQLite smoke); required guardrails passed (85.5% coverage vs unchanged 84%); final Codex parity passed 7/7. The isolated-HOME installer verified 347 links and installed neither extra. Current source rows match the retained Cycle 3 review (192 rows).

[Session memory](../memory/workflow-reorg-phase-1-2026-12-11.md).

## What shipped

`/b-commit`, `/b-pr`, and `/b-save` are the canonical checkpoint commands. Pi and OMP dispatch the extensions when loaded; portable harnesses use the bundled or installed skills. The three duplicate prompts and their command symlinks are retired, not the protected runtime extensions. The roster is `b-full-orchestration` for linear execution, `b-graph` for dependency graphs, and `b-auto-fix` for a single ready issue.

## Verification

On mise Bun 1.4.5: 484 focused tests passed (1 intentional skip); `bun run test` passed (1,660 Vitest, 62 bundled, 102 Bun-native, plus SQLite smoke); durable v2 guardrails passed (85.2% vs unchanged 84% baseline, no new or hard-ceiling complexity violations). Isolated installer verification covered 22 storage files and 338 links. Network-jailed Pi 0.73.1 and OMP 19.5.0 exercised canonical dispatch, read-only preview/retry, and portable fallbacks; isolated fork fixtures tested safe creation and refusal. Active retired-reference sweep was empty.

## Related

Memory: `.context/memory/workflow-reorg-phase-2-2026-12-11.md`
