---
status: pending
phase: 6
order: 6
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
difficulty: medium
model_hint: capable general model
buck_hint: /b-build
goal: "Adopt Tommy's voice filters (/teach-me, /plain-english) and adversarial simplicity court (/review-simplicity), wired into /b-pr, /b-diagnose, and unified code-review."
files:
  - skills/teach-me/
  - skills/plain-english/
  - skills/review-simplicity/
  - skills/_shared/tone-guide.md
  - skills/b-pr/SKILL.md
  - skills/b-diagnose/SKILL.md
  - skills/code-review/SKILL.md
  - skills/manifest.json
  - prompts/
  - commands/
  - plugins/buck-workflow/
  - scripts/manifest.test.ts
from_plan_steps: [6]
depends_on: [4]
dependency_type: SOFT
acceptance_criteria:
  - "[ ] skills/teach-me/ and skills/plain-english/ exist as atomic skills (+ reusable tone guide partial in skills/_shared/tone-guide.md) with zero-jargon, zero-dropped-facts invariants."
  - "[ ] skills/b-pr/SKILL.md uses the teach-me narrative structure for PR descriptions, and skills/b-diagnose/SKILL.md uses plain-english for stakeholder-facing RCA summaries."
  - "[ ] skills/review-simplicity/ implements the Challenger vs. Defender vs. Judge simplicity court (burden of proof on complexity; cuts mechanisms, never requirements) and is wired as --mode=simplicity in skills/code-review/."
  - "[ ] All new skills and uses edges are registered in skills/manifest.json, synced to plugins/buck-workflow/, and bun test + bun run guardrails:check pass."
completed_at: null
completed_by: null
---

# Phase 6: Voice Filters & Simplicity Court

## Context

**Contract:** Read and obey [rules.md](rules.md) before editing.

Parent user goal: streamline `buck-workflow-pi` for daily OMP-first development by removing dead/superseded skills, prompts, and extensions, consolidating overlapping clusters into a clear two-tier catalog, and adopting high-leverage capabilities from Tommy's product skills library without breaking `sql-memory`, `turn-memory`, `workflow_state`, or multi-harness installs.

This phase adopts Tommy #6: reusable communication/voice filters (`/teach-me` and `/plain-english`) so PR descriptions and bug RCAs are immediately clear to reviewers and stakeholders, plus `/review-simplicity`'s adversarial Challenger/Defender/Judge court for cutting unnecessary complexity.

## Implementation Details

1. **Add atomic voice skills & shared tone partial:**
   - `skills/teach-me/SKILL.md` (+ prompt/command): ground-truth check → 1000ft view → zoom into exact change → how it fits → optional deeper/quiz loop.
   - `skills/plain-english/SKILL.md` (+ prompt/command): pure tone filter that strips jargon while keeping 100% of facts, zero preamble, never talks down.
   - `skills/_shared/tone-guide.md`: concise shared reference for consuming skills.
2. **Add `skills/review-simplicity/` (+ prompt/command):**
   - Port Tommy's Challenger vs. Defender vs. Judge protocol:
     - Burden of proof sits on complexity.
     - Always asks *"does something in the app already do this?"*
     - Cuts mechanisms, never requirements.
     - Optional `--apply` mode to implement Judge rulings.
   - Wire `review-simplicity` into `skills/code-review/SKILL.md` as the `--mode=simplicity` lens.
3. **Wire voice filters into Buck composites:**
   - Update `skills/b-pr/SKILL.md` (and PR description synthesis prompt) to follow `teach-me` structure (why → what changed at 1000ft → key files/decisions → verification).
   - Update `skills/b-diagnose/SKILL.md` to offer a `plain-english` RCA summary block at closeout.
4. **Register & sync:**
   - Register `teach-me`, `plain-english`, and `review-simplicity` as `atomic` skills in `skills/manifest.json`, add `uses` edges from `b-pr`, `b-diagnose`, and `code-review`, and sync `plugins/buck-workflow/`.

## Risks

- **Over-long PR descriptions:** Keep `teach-me` in `/b-pr` crisp and proportionate to PR size (small PRs get a short 1-screen summary, not an essay).

## Verification

- `bun test scripts/manifest.test.ts scripts/codex-plugin.test.ts`
- `bun test` and `bun run guardrails:check`

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run `/b-build` for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this phase), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state.
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.
