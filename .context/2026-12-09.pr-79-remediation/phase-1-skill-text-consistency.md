---
status: completed
phase: 1
order: 1
plan: plan-fix-pr-79.md
phases_overview: plan-fix-pr-79-phases.md
difficulty: easy
model_hint: smaller/faster general model is sufficient
buck_hint: /b-build
goal: "Make the b-proof-of-done route text and the bundled b-build/b-review copies internally consistent, and remove the two stray turn-memory files from the PR branch."
files:
  - skills/b-proof-of-done/SKILL.md
  - skills/b-build/SKILL.md
  - plugins/buck-workflow/skills/b-build/SKILL.md
  - skills/b-review/SKILL.md
  - plugins/buck-workflow/skills/b-review/SKILL.md
  - .context/turn-memory/turn-memory/066fc3f2de7b41dc61a822aa6aeeb336.md
  - .context/turn-memory/turn-memory/b08e346c98740b85a5b22d637d82cb6f.md
from_plan_steps: [1, 2, 3, 4]
depends_on: []
dependency_type: NONE
acceptance_criteria:
  - "[x] AC-1: The skill's Still actionable route names a failed required gate, and its Proven route describes completion with a recorded user override."
  - "[x] AC-2: `skills/b-build/SKILL.md` and `skills/b-review/SKILL.md` are byte-identical to their bundled copies."
  - "[x] AC-3: The two turn-memory files are absent from the branch."
completed_at: "2026-12-09"
completed_by: run-worker
---
# Phase 1: Skill Text Consistency

## Context

This phase is Markdown-only and independent of the storage work in Phase 2. It resolves the review findings on the `b-proof-of-done` skill text and the bundle drift the PR introduced. It remains the first phase: the 2026-12-09 lock revision touches only Part B, so plan steps 1–4 are unaffected and this file needed no scope change.

Inherited user goal: **PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.**

Branch: `feat/show-the-proof`, head `541172f`. Work directly on the PR branch; the author is the user, so commits land there. Commit here; do not push — the branch is pushed only in Phase 3.

## Implementation Details

1. In `skills/b-proof-of-done/SKILL.md` section 3, add *a failed required gate with an authorized fix* as a case for the **Still actionable** route.
2. In the same section, add *a recorded user override* to the **Proven** route:
   - An explicitly overridden gate completes the task.
   - The receipt shows that gate as **failed and overridden**.
   - The gate is never reported as passed.
   - Keep the existing sentence that a failed check is never a pass.
3. Copy the canonical files over their bundled copies so each pair is byte-identical:
   - `skills/b-build/SKILL.md` → `plugins/buck-workflow/skills/b-build/SKILL.md`
   - `skills/b-review/SKILL.md` → `plugins/buck-workflow/skills/b-review/SKILL.md`
4. Remove the two turn-memory files under `.context/turn-memory/turn-memory/` listed in the frontmatter (they are unrelated to this PR); stage the deletions with `git rm`.

Do not add `b-proof-of-done` to `plugins/buck-workflow/skills/` — that exclusion is deliberate (the Codex bundle is a curated inventory enforced by `scripts/codex-plugin.test.ts`; see A-3). Do not add a bundle-versus-canonical equality assertion to that test (out of scope).

## Assumptions

- **A-3** (assigned here): `scripts/codex-plugin.test.ts` checks the bundled directory set only and does not compare file contents. Validation path: after step 3, `bun --bun vitest run scripts/codex-plugin.test.ts` still passes and `diff -q` reports the two pairs identical. This phase validates it because it is the phase that changes the bundled copies.
- **A-4 / A-5 / A-6 / A-7** are owned by Phase 2; they do not affect this phase.

## Risks

- Copying a canonical skill over its bundle can silently drop bundle-only edits. Mitigation: the plan decided the canonical file wins; verify with `diff -q` and review the incoming hunks before committing.
- Editing the Proven route wording could weaken the "a failed check is never a pass" guarantee. Mitigation: read the edited paragraphs back against AC-1 and the R-3 mitigation (receipt visible, override recorded with gate and reason).

## Verification

- Read back section 3 of `skills/b-proof-of-done/SKILL.md`; both routes name the intended cases and the never-a-pass sentence survives.
- `diff -q skills/b-build/SKILL.md plugins/buck-workflow/skills/b-build/SKILL.md` and the same for `b-review` report no difference.
- `git status --porcelain` shows both turn-memory files deleted and no other unexpected change.
- `bun --bun vitest run scripts/codex-plugin.test.ts` passes (A-3 validation).
- The `b-proof-of-done` row of `docs/buck-workflow.md` still resolves to its `#### b-proof-of-done — Proof Before Completion` heading (added by `541172f`; this phase must not remove it).

## Per-Phase Execution Loop

If executing this phase inside an OMP execution session:
1. Run the indicated Buck build command (`buck_hint`) for this phase only.
2. Run `/b-review` against this phase file.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues**, do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this phase. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and phase state.
5. Run `/b-commit` to checkpoint durable state (local commit; no push).
6. If the phase is incomplete, leave `status: in-progress` so the session resumes here next turn.

## Acceptance evidence

- AC-1 → `skills/b-proof-of-done/SKILL.md:57-59,63` (working tree) → read-back of §3 → Still actionable names "a failed required gate with an authorized fix"; Proven adds the explicit user override, requires the failing gate and reason, and shows the receipt as "failed and overridden", never passed; §4 `:81` retains "a failed check … is never a pass."
- AC-2 → `skills/b-build/SKILL.md` vs `plugins/buck-workflow/skills/b-build/SKILL.md`, same for `b-review` → `git hash-object` both pairs → equal OIDs (`fa135087…` b-build, `70b5470e…` b-review); `diff -q` reports no difference; each bundled diff was exactly the one intended line.
- AC-3 → `.context/turn-memory/turn-memory/{066fc3f2de7b41dc61a822aa6aeeb336,b08e346c98740b85a5b22d637d82cb6f}.md` → `git status --porcelain` → both tracked deletions, files absent from the working tree; the deletions are part of this phase's commit.
- A-3 → `scripts/codex-plugin.test.ts` → `bun --bun vitest run scripts/codex-plugin.test.ts` → 7/7 pass.
- Documentation → `docs/buck-workflow.md:1458-1459` → read-back → the route mirror now names the override path and the failed-gate case.
- Independent review: `.context/2026-12-09.pr-79-remediation/review-phase-1.md` (verdict: Pass with warnings, zero in-plan issues), retained as revision `c0112681-db44-4ea7-bf6a-be2b4e3dc304`.
- Stamp note: `jev` was unavailable in this environment (`TYPESAFE_API_KEY` unset), so the boxes were stamped from the direct receipts above and the independent review, not a Jev noul.
