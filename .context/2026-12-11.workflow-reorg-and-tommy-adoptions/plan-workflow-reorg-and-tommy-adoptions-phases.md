---
status: active
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [phasing, workflow-reorg, skills-taxonomy, tommy-adoptions, omp-first, visual-qa, connectors, voice-filters]
source_plan: plan-workflow-reorg-and-tommy-adoptions.md
phases: 7
format: discrete
memory: [workflow-reorg-phase-4-2026-12-11.md]
---

# Phased Plan: Buck Workflow Reorganization & Tommy Adoptions

> Derived from [plan-workflow-reorg-and-tommy-adoptions.md](plan-workflow-reorg-and-tommy-adoptions.md) · Contract & invariants: [rules.md](rules.md)

## Overview

- **Total phases**: 7
- **Rationale**: The plan touches >80 files across `skills/`, `prompts/`, `commands/`, `extensions/`, `plugins/buck-workflow/`, `scripts/`, and `docs/`, spanning dead-code pruning, command unification, skill consolidation, manifest validation, connectors, voice/review lenses, and browser-based Visual QA.
- **Estimated total effort**: 7 focused agent sessions (~1 session per phase)
- **Difficulty mix**: 0 easy, 4 medium, 3 hard (recommended `/goal` budget if run under goal mode: `80_000` tokens across the full plan, or per-phase)

## Phase Summary

| Phase | Status | Difficulty | omp_execution | File |
|---|---|---|---|---|
| 1: Prune Dead Weight & Move Extras | completed | medium | none | [phase-1-prune-and-move-extras.md](phase-1-prune-and-move-extras.md) |
| 2: Unify `-improved` Commands & Orchestrators | completed | medium | none | [phase-2-unify-improved-commands.md](phase-2-unify-improved-commands.md) |
| 3: Consolidate Overlapping Skill Clusters | completed | hard | none | [phase-3-consolidate-skill-clusters.md](phase-3-consolidate-skill-clusters.md) |
| 4: Two-Tier Manifest & Installer `--extras` | completed | medium | none | [phase-4-manifest-and-extras-installer.md](phase-4-manifest-and-extras-installer.md) |
| 5: Vendor-Neutral Connector Layer | pending | hard | none | [phase-5-vendor-neutral-connectors.md](phase-5-vendor-neutral-connectors.md) |
| 6: Voice Filters & Simplicity Court | pending | medium | none | [phase-6-voice-and-simplicity.md](phase-6-voice-and-simplicity.md) |
| 7: Live Visual QA (`/b-walk-ui` & `/b-qa`) | pending | hard | none | [phase-7-live-visual-qa.md](phase-7-live-visual-qa.md) |

## Dependency Matrix

| From → To | Type | Reason |
|---|---|---|
| Phase 1 → Phase 2 | HARD | Both mutate `extensions/index.ts`, `prompts/`, `commands/`, and extension tests; removing dead commands/extensions first gives a clean baseline. |
| Phase 1 → Phase 3 | HARD | Consolidating skill clusters (`code-review`, `fix-pr`, `b-plan`, `b-backlog`/`b-issue-create`) assumes dead/removed skills and `plugins/buck-workflow/` mirror are already pruned. |
| Phase 2 → Phase 4 | HARD | `skills/manifest.json` and `scripts/manifest.test.ts` validate 1:1 parity with the final unified `prompts/` and `commands/`. |
| Phase 3 → Phase 4 | HARD | `skills/manifest.json` registers the final consolidated skill set and `uses` edges. |
| Phase 4 → Phase 5 | SOFT | Connectors declare entries in `skills/manifest.json` and wire into the consolidated `b-pr`, `fix-pr`, `b-triage`, and merged backlog/issue skill. |
| Phase 4 → Phase 6 | SOFT | Voice filters and `review-simplicity` register in `skills/manifest.json` and plug into the consolidated `code-review` and unified `b-pr`. |
| Phase 5 → Phase 7 | SOFT | `/b-qa` and `/b-walk-ui` optionally read `issue_tracker` / `code_host` connectors and attach before/after visuals to `/b-pr`. |

## Dependency Diagram

```
Phase 1 ──→ Phase 2 ──┐
   │                  ├──→ Phase 4 - -→ Phase 5 - -→ Phase 7
   └──→ Phase 3 ──────┘       │
                              └- -→ Phase 6
```

**Legend:**
- `──→` = HARD dependency (blocking)
- `- -→` = SOFT dependency (can stub/mock)
- `│` = shared resource/file

## Parallel Opportunities

> Phases with NO dependency between them can be executed in parallel by separate agents (in isolated worktrees if editing shared files).

- **Phase 2 ∥ Phase 3** (after Phase 1 completes): Phase 2 focuses on deterministic extension command unification (`b-commit`, `b-pr`, `b-save`), while Phase 3 focuses on skill-body consolidation (`code-review`, `fix-pr`, `b-plan`, `b-backlog`+`b-issue-create`).
  - *Caveat*: Both update `README.md` / `docs/buck-workflow.md` and `plugins/buck-workflow/`, so merge sequentially or run in order (2 → 3) if avoiding doc conflicts.
- **Phase 5 ∥ Phase 6** (after Phase 4 completes): Phase 5 builds `skills/_shared/connectors/` and Phase 6 builds `teach-me`, `plain-english`, and `review-simplicity`.
  - *Caveat*: Both add entries to `skills/manifest.json` and touch `skills/b-pr/SKILL.md`.

## Execution Order

1. Complete Phase 1, verify acceptance criteria
2. Update phase file: `status: completed`, check acceptance criteria
3. Update this overview: change status to `completed` in summary table
4. Queue Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Phase 7, repeating the per-phase loop.

## Execution Workflow

Use this overview as the durable navigation map for an OMP execution session. For each phase:
1. Read the first non-completed phase from the Phase Summary table.
2. Read that discrete phase file and execute only its scope using the listed `buck_hint`.
3. Run `/b-review` against the phase file after implementation.
4. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
5. Run `/b-save` so memory, draft commits, phase state, and review/iteration artifacts are durable.
6. Run `/b-commit` to checkpoint durable state before moving to the next phase.
7. If interrupted mid-cycle, leave the phase file `status: in-progress`; the session resumes from that phase and any active `iterate-*.md` artifact.

**Commit invariant**: one phase completion equals one commit. Do not batch multiple completed phases into a single commit; run `/b-save` → `/b-commit` after each phase, before queueing the next.

## Execution Checklist

- [x] Phase 1: Prune Dead Weight & Move Extras — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [ ] Phase 2: Unify `-improved` Commands & Orchestrators — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [x] Phase 3: Consolidate Overlapping Skill Clusters — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [x] Phase 4: Two-Tier Manifest & Installer `--extras` — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [ ] Phase 5: Vendor-Neutral Connector Layer — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [ ] Phase 6: Voice Filters & Simplicity Court — build → review → iterate if in-plan issues → docs if doc impact → save → commit
- [ ] Phase 7: Live Visual QA (`/b-walk-ui` & `/b-qa`) — build → review → iterate if in-plan issues → docs if doc impact → save → commit

## Notes

- Start Phase 1 on a clean branch/worktree (the current `feat/show-the-proof` branch has uncommitted edits and is behind origin).
- `extensions/sql-memory/` and `extensions/turn-memory/` are **actively used in OMP** and must remain intact with passing tests across all phases.
- Tommy #4 (`/b-logs` + `/b-console-trace`) is currently gated out pending user decision; Phase 5 creates the `logs` connector seam so it can be added later as Phase 8 without rework.
- Tommy #5 (Feature Rules, 10-Item Readiness & Product Handoff Hold Gate) is backlogged in `.context/backlog/items/tommy-feature-rules-readiness-handoff.md`.
