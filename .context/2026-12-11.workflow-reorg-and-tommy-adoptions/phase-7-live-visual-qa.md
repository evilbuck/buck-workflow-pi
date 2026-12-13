---
status: pending
phase: 7
order: 7
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: hard
model_hint: strongest reasoning model
buck_hint: /b-build-hard
goal: "Adopt Tommy's live visual QA toolkit (/b-walk-ui and /b-qa) adapted for OMP + agent-browser fallback, wired into b-proof-of-done and /b-pr."
files:
  - skills/_shared/ui/
  - skills/b-walk-ui/
  - skills/b-qa/
  - skills/b-proof-of-done/SKILL.md
  - skills/b-pr/SKILL.md
  - skills/manifest.json
  - prompts/b-walk-ui.md
  - prompts/b-qa.md
  - commands/b-walk-ui.md
  - commands/b-qa.md
  - plugins/buck-workflow/
  - scripts/manifest.test.ts
from_plan_steps: [7]
depends_on: [4, 5]
dependency_type: SOFT
acceptance_criteria:
  - "[ ] skills/_shared/ui/ provides a reusable browser capture & isolated-boot toolkit supporting OMP browser/computer tools with agent-browser CLI fallback and unit-tested manifest/HTML helpers."
  - "[ ] skills/b-walk-ui/ performs non-judgmental visual tours and branch-vs-main diff captures with screenshots/GIFs and plain objective notes (no Pass/Fail verdicts)."
  - "[ ] skills/b-qa/ performs interactive pressure-testing against criteria/tickets/smoke lists, retries Fails twice from fresh start, never calls Pass without screenshot/log proof, and generates a self-contained filterable HTML QA verdict doc (Pass / Pass with observations / Fail / Not run)."
  - "[ ] skills/b-proof-of-done/SKILL.md recognizes /b-qa verdicts as direct UI proof, and skills/b-pr/SKILL.md supports attaching /b-walk-ui before/after screenshots."
  - "[ ] Smoke test runs /b-walk-ui and /b-qa against a local test page and produces verified screenshots + HTML verdict doc; bun test and bun run guardrails:check pass."
completed_at: null
completed_by: null
---

# Phase 7: Live Visual QA (`/b-walk-ui` & `/b-qa`)

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

Live visual runtime QA is the single largest capability gap between Buck and Tommy's library. Adopting `/b-walk-ui` and `/b-qa` pairs directly with Buck's `b-proof-of-done` contract (giving agents an actual visual proof engine for UI changes) and upgrades `/b-pr` with verified before/after screenshots.

## Implementation Details

1. **Shared UI toolkit (`skills/_shared/ui/`):**
   - Port the core capture contract from `tommy-employ-product-skills/_library/supporting/ui/` (`setup.md`, `boot.md`, `capture.md`, manifest/HTML page builder) adapted to Buck's Bun/TypeScript conventions.
   - Support OMP-native browser/computer tools first, with clean fallback to `agent-browser` CLI on non-OMP harnesses (and clear preflight check if neither is available).
   - Add unit tests for the QA manifest & filterable HTML report builder.
2. **Add `skills/b-walk-ui/` (+ `prompts/b-walk-ui.md`, `commands/b-walk-ui.md`):**
   - Modes: URL tour, branch-vs-main `--changes` diff, `--light` mode (for `/b-pr` caller).
   - Invariants: describes objectively, never decides Pass/Fail; reads captured frames before reading PR/ticket text; flags oddities as "Worth a look" pointing to `/b-qa`.
3. **Add `skills/b-qa/` (+ `prompts/b-qa.md`, `commands/b-qa.md`):**
   - Modes: `--criteria=<ticket|file|'text'>`, `--smoke`, `--before-after`.
   - Invariants: never edits code or auto-files tickets; never calls Pass without screenshot/log proof; retries Fail twice from a fresh start; produces one self-contained filterable HTML QA verdict doc (`Pass` / `Pass with observations` / `Fail` / `Not run`).
   - Uses Phase 5's `issue_tracker` / `code_host` connectors when given a ticket or PR target.
4. **Wire into `b-proof-of-done` & `/b-pr`:**
   - Update `skills/b-proof-of-done/SKILL.md` to cite `/b-qa` verdict artifacts as direct, current proof for UI/visual criteria.
   - Update `skills/b-pr/SKILL.md` to optionally invoke `/b-walk-ui --changes --light` (or reuse recent `/b-qa` frames) for UI-touching PRs.
5. **Register & sync:**
   - Register `b-walk-ui` and `b-qa` in `skills/manifest.json`, sync `plugins/buck-workflow/`, and run a live local smoke capture to prove the HTML report + screenshots render cleanly.

## Risks

- **Browser/tooling availability across harnesses:** Never silently skip visual checks when browser tooling is missing — report `Blocked` (per `b-proof-of-done`) with the exact install command (`agent-browser` or OMP computer/browser toggle).
- **Flaky local dev server boot:** Keep port isolation and teardown cleanup explicit so abandoned dev servers never leak across runs.

## Verification

- Unit tests for `skills/_shared/ui/` manifest & HTML report generation.
- Smoke run of `/b-walk-ui` and `/b-qa` against a local test HTML page verifying screenshot capture and filterable HTML verdict output.
- `bun test` (including `scripts/manifest.test.ts` and `scripts/codex-plugin.test.ts`).
- `bun run guardrails:check`.

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build-hard` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
