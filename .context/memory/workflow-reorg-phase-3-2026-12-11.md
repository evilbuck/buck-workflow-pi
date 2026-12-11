---
date: 2026-12-11
domains: [tooling, testing, storage]
topics: [workflow-reorg, pr-review, pr-feedback, plan-revision, backlog, multi-harness]
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
artifacts: [plan-workflow-reorg-and-tommy-adoptions.md, plan-workflow-reorg-and-tommy-adoptions-phases.md, phase-3-consolidate-skill-clusters.md, review-phase-3-final.md, acceptance-phase-3.json, iterate-phase-3-consolidate-skill-clusters.md, iterate-phase-3-cycle-2.md, iterate-phase-3-cycle-3.md]
related: [workflow-reorg-phase-1-2026-12-11.md, workflow-reorg-phase-2-2026-12-11.md]
priority: high
status: completed
---

# Workflow reorganization Phase 3: consolidate overlapping skill clusters

## Reusable decisions

- Use `/skill:code-review --mode=<universal|adversarial|release>` to author PR feedback; the universal lens retains its 23 language stacks. Bare wired `/code-review` still runs the local Reviewer/Fixer loop; a lens flag must not select that mutable path. Simplicity is reserved for Phase 6. `b-review` remains the Buck post-build gate.
- Use `fix-pr --plan-only` for a reviewed plan from pinned PR feedback, without branch or tracker writes. It accounts for each pinned comment, preserves exact feedback privately, and retains only approved items in the planning artifact. `--issues-only` remains separate. Review submission must match the pinned target and must not post from historical capture.
- Revise the sole active parent plan with `b-plan`; keep its artifact identity, require compare-and-swap, preserve unresolved scope and append the revision log. Phase files do not qualify as parent plans. `b-plan` and `b-grill` share the planning handoff contract. Only a byte-exact stamped projection may be adopted; a changed projection must be reconciled first.
- Use `b-backlog --local` (default) for the durable queue, and `--issue` only for an authorized tracker handoff. Resume reads the exact private approval snapshot rather than the current draft. It must not resend a confirmed issue; acknowledgement and link-back can be retried independently. `b-brainstorm` and `b-arch-qa` were unchanged.

## Verification

Parent `ebd946921636ff4c0c7f0c8362501fb7551f0e9b`; reviewed source fingerprint `869f9107a9668760ee95af419daba63944a59d8272de5c5792f24c3e43d1671c`. [Final review](../2026-12-11.workflow-reorg-and-tommy-adoptions/review-phase-3-final.md) (`6cfe7e79-eb42-402d-836a-e2307f611abc`), [acceptance evidence](../2026-12-11.workflow-reorg-and-tommy-adoptions/acceptance-phase-3.json) (`71ad60fd-8002-4a25-96f1-f8d33e8bfe47`), and [completed phase](../2026-12-11.workflow-reorg-and-tommy-adoptions/phase-3-consolidate-skill-clusters.md) (`d85a6b24-d581-4e8b-a950-34fe7a4c7b58`) were retained and read back. The [phased overview](../2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions-phases.md) (`2b8289c8-618a-48f4-ab5c-9c8a8aed7086`) lists Phase 3 as complete and Phases 4–7 as pending.

On mise Bun 1.4.5, the pinned source passed `bun run test` (1,704 Vitest, 62 bundled, 102 native, plus SQLite smoke) and required guardrails (85.3% coverage against 84%, no new complexity violations). Codex inventory and offline review fixtures passed 8/8; 63 changed canonical/Codex pairs were byte-identical. An isolated installer verified 309 links and 22 files. All three Phase 3 iterate artifacts were already completed and read back; this intermediate save did not close the subject.
