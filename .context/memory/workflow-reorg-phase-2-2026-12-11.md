---
date: 2026-12-11
domains: [tooling, testing]
topics: [workflow-reorg, checkpoint-commands, pr-publication, multi-harness]
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
artifacts:
  - phase-2-unify-improved-commands.md
  - iterate-phase-2-unify-improved-commands.md
  - review-phase-2-final.md
  - acceptance-phase-2.json
  - decision-phase-2-pr-push.md
related:
  - .context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions.md
  - .context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions-phases.md
priority: high
status: completed
---

# Workflow reorganization Phase 2: unify checkpoint commands

## What shipped

`/b-commit`, `/b-pr`, and `/b-save` are the canonical checkpoint commands. Pi and OMP dispatch the extensions when loaded; portable harnesses use the bundled or installed skills. The three duplicate prompts and their command symlinks are retired, not the protected runtime extensions. The roster is `b-full-orchestration` for linear execution, `b-graph` for dependency graphs, and `b-auto-fix` for a single ready issue.

The canonical `/b-pr` does not push by default. Authenticate read-only against the intended head repository to verify the exact published tip; Git transport alone cannot prove it. Keep the configured fork base, pass explicit repository and head to `gh`, require `--push` for publication, and retain the lease/rebase guard. `--dry-run` does not fetch or persist state; first-base retry preserves invocation flags. See [the decision](../2026-12-11.workflow-reorg-and-tommy-adoptions/decision-phase-2-pr-push.md) (`1fe57239-3afb-43f2-8fab-64a1e25b0c22`).

## Verification

On mise Bun 1.4.5: 484 focused tests passed (1 intentional skip); `bun run test` passed (1,660 Vitest, 62 bundled, 102 Bun-native, plus SQLite smoke); durable v2 guardrails passed (85.2% vs unchanged 84% baseline, no new or hard-ceiling complexity violations). Isolated installer verification covered 22 storage files and 338 links. Network-jailed Pi 0.73.1 and OMP 19.5.0 exercised canonical dispatch, read-only preview/retry, and portable fallbacks; isolated fork fixtures tested safe creation and refusal. Active retired-reference sweep was empty.

- [Final review](../2026-12-11.workflow-reorg-and-tommy-adoptions/review-phase-2-final.md): `468f231b-21ce-40d8-bf44-b204c8e41c6a`; no open in-plan findings or documentation gates. Source SHA-256 `f64dd024ce20d49f896bde91c178258ad9be87ec955171a5f9be083d149a463a` across 49 manifest rows at baseline `1dc3b4dccd72cb2b61e455e0d63d037e57690d05`.
- [Acceptance](../2026-12-11.workflow-reorg-and-tommy-adoptions/acceptance-phase-2.json): `d8614324-a5e3-4c78-988b-589764e7691a`; five criteria passed Jev and were checked in [Phase 2](../2026-12-11.workflow-reorg-and-tommy-adoptions/phase-2-unify-improved-commands.md) revision `60fc7622-cb33-4c87-a2ce-09739c6e7145` before save.
- [Resolved iteration](../2026-12-11.workflow-reorg-and-tommy-adoptions/iterate-phase-2-unify-improved-commands.md): `67964bee-c421-4dd3-88df-270b1d184857`.

Phase 2 save only. The subject remains active; Phases 3–7 and the deferred Tommy readiness/handoff item remain open. No commit or push was performed by the save stage.
