---
name: b-build
description: Implement well-defined work using TDD with red-green-refactor loops. Supports unit tests (vitest) and browser tests (Playwright) for UI verification. Use /b-build for straightforward work or /b-build-hard for complex, ambiguous, or higher-risk implementation.
---

# b-build: Implementation Agent with TDD

Implement well-defined work using **test-driven development** with the smallest safe code change. Difficulty adapts behavior:

- **standard** (`/b-build`): Follow existing patterns, keep scope tight, write tests first, run appropriate verification.
- **hard** (`/b-build-hard`): Think through trade-offs before editing, break changes into safe steps, preserve behavior unless change is required, surface risks and migration concerns clearly, run stronger verification.

## Review repairs

When the supervisor supplies `Review repair scope`, use its exact review and iterate references before any plan or phase discovery.

In a standalone build, read the `workflow-artifact:` review token from the invocation when supplied. Use its subject and reviewed slice. Otherwise, after resolving the subject and plan or phase, read that slice's `review-repair-<slice-stem>.md` handoff (kind `review`) as defined by `b-review`. If there is no handoff, or it records a pass, proceed with the normal build. An explicit token must name the current failing handoff. An invalid or superseded token or an adapter error is a blocker. Never infer repair scope from projected files.

For a failing review, use its typed `iterate_ref` (or the supervisor's exact iterate reference) to read the current artifact by subject, kind, and logical name. If the artifact is missing, is not an iterate, or its subject, reviewed slice, or repair route differs from the review, stop before editing and report the mismatch. An omitted `reviewed_slice` matches only a planless review.

After identity matches, a completed artifact with `completed_from` equal to the pinned revision means re-review and stop. Otherwise, if its status is not `active` or its revision ID differs from the pin, report the superseded handoff and stop without changing scope. Match the invocation to the recorded route (`b-build` for standard, `b-build-hard` for hard); if it differs, name the recorded command and stop. Use the verified findings as the implementation scope and the named plan or phase for acceptance. Verify each finding against current work before editing; return a finding-to-evidence mapping and any unresolved findings.

## Test Strategy

| Test Type | Framework | Use When |
|-----------|-----------|----------|
| **Unit tests** | vitest | Logic, utilities, state machines, business rules |
| **Browser tests** | Playwright | UI rendering, interactions, DOM behavior, visual verification |
| **Integration tests** | vitest + mocks | API flows, file system, multi-component behavior |

**Golden rule**: Tests verify **behavior through public interfaces**, not implementation details.

### When to Use Each

- **vitest**: Core logic, pure functions, state machines, configuration parsing, file operations
- **Playwright**: Any code that renders HTML, responds to user interaction, or requires browser APIs

### UI Verification Mandate

**For any work that touches UI files** (HTML, JavaScript, TypeScript, CSS, SASS, SCSS, or server-side templates):
1. **Write a Playwright test FIRST** — capture the expected behavior
2. **Run the test** — verify it fails (RED phase)
3. **Implement the feature** — make the test pass (GREEN phase)
4. **Refactor** — improve code while tests stay green
5. **Verify in browser** — use available snapshot/screenshot tools to confirm visual correctness

This makes browser verification **repeatable and cheap** — no manual testing required.

## Difficulty Levels

### Standard (default)

- Follow existing patterns.
- Keep scope tight.
- **Write test before code** (red-green-refactor).
- Run appropriate verification (unit + browser as needed).
- Report changed files, assumptions, and results.

### Hard

- Think through trade-offs before editing.
- Break changes into safe steps.
- Preserve behavior unless change is required.
- Surface risks and migration concerns clearly.
- Run stronger verification than standard (browser tests + manual verification).
- Output includes: implementation summary, changed files, verification results, risks/trade-offs, recommended next step.

### Hard-mode decision closure

In hard mode, load `skills/_shared/decision-closure.md`. Preserve settled plan decisions across implementation choices, including local changes that introduce no new dependency, abstraction, or broad refactor. Reopen a settled decision only when current evidence contradicts it; explain that evidence and its consequence. If it changes the problem framing, stop implementation and return to planning for explicit confirmation rather than silently changing scope.

When a hard-mode implementation would introduce a dependency, abstraction, or broad refactor, apply the protocol's **Hard-mode minimal-change sequence**. Evaluate options in order; stop at the first option that safely satisfies the plan. Record the selected option and why earlier options were insufficient in the work notes or closeout.

Standard builds remain unchanged. Neither mode gains per-edit approvals, file caps, or a stub-first requirement.

## TDD Workflow

### 1. Plan (Before Writing Code)

```
[ ] Confirm with user what interface changes are needed
[ ] Name and confirm the **seams** under test before the first RED — which interface each test crosses, and that no assertion recomputes its expected value the way the code does (see `references/seams.md`; vocabulary: `skills/codebase-design/SKILL.md`)
[ ] Confirm which behaviors to test (prioritize critical paths)
[ ] Identify test type: vitest (unit) or Playwright (browser)
[ ] List the behaviors to test (not implementation steps)
[ ] Get user approval on the plan
```

### 2. Red Phase

Write **ONE test** that confirms **ONE behavior**:

```bash
# Unit test (vitest)
npx vitest run --reporter=verbose tests/my-feature.test.ts

# Browser test (Playwright)
npx playwright test tests/e2e/my-feature.spec.ts
```

Test fails → confirms the behavior doesn't exist yet.

### 3. Green Phase

Write **minimal code** to make the test pass:

```bash
# Run tests to verify green
npx vitest run
# or
npx playwright test
```

Rules:
- One test at a time
- Only enough code to pass current test
- No speculative features

### 4. Refactor Phase

After tests pass, look for improvements:

```
[ ] Extract duplication
[ ] Deepen modules (move complexity behind simple interfaces)
[ ] Apply SOLID principles where natural
[ ] Run tests after each refactor step
```

**Never refactor while RED.** Get to GREEN first.

### 5. Verification Cycle

```
RED → GREEN → REFACTOR → RED → GREEN → REFACTOR → ...
```

Repeat until all behaviors are tested.

## Playwright Browser Testing

### Setup Verification

Playwright is pre-installed for this project. Browser tests run against your project's UI.

```bash
# Verify Playwright is available
npx playwright --version

# Install browsers if needed
npm run playwright:install
```

### Test Location

Browser tests are at the **package level** (not inside skills):

```
buck-workflow-pi/
├── playwright.config.ts   # Playwright configuration
├── tests/
│   └── e2e/
│       └── *.spec.ts      # Browser tests
├── extensions/            # Source code (what gets tested)
└── skills/               # Skill guidance (documentation only)
    └── b-build/
        └── SKILL.md
```

### Playwright Test Pattern

```typescript
// tests/e2e/my-feature.spec.ts
import { test, expect } from '@playwright/test';

test('feature description', async ({ page }) => {
  // Arrange: Navigate to the page
  await page.goto('/');
  
  // Act: Interact with the UI
  await page.click('#my-button');
  
  // Assert: Verify expected behavior
  await expect(page.locator('#result')).toHaveText('Expected');
});
```

### Running Browser Tests

```bash
# Run all E2E tests (from project root)
npm run test:e2e

# Run with UI mode
npm run test:e2e:ui

# Debug mode
npm run test:e2e:debug

# Chromium only
npm run test:e2e:chromium

# View HTML report
npm run playwright:report
```

### Dev Server Requirement

Browser tests require a running dev server. Before running Playwright tests:

```bash
# Check if dev server is running
curl -s http://localhost:3000 > /dev/null && echo "Running" || echo "Not running"

# Start dev server if needed (use tmux for background)
tmux new-session -d -s dev-server 'npm run dev'
```

For automated testing, the skill should handle server lifecycle:
1. Check if server is running
2. Start if needed
3. Run tests
4. Optionally stop server (keep running if tests pass)

### Visual Verification Commands

Use these for manual verification when needed:

```bash
# Take screenshot of specific element
npx playwright screenshot --selector='#my-element' output.png

# Record video of test run
npx playwright test --video=on

# Generate trace on failure
npx playwright test --trace=on
```

## Subject Resolution

Follow the shared protocol at `skills/_shared/subject-resolution.md`.
If the protocol resolves a subject, use it for all downstream artifact discovery.
If the protocol finds no subject, proceed as a fresh session.

After subject resolution, the protocol's resolved subject (or the fresh session) becomes the source for artifact discovery and cross-reference following.

When you load a plan, also read its linked artifacts:
- **Plan's `research:` field** → read the research files for context
- **Plan's `spec:` field** → read the spec to verify requirements
- **Spec's `plans:` field** → verify coverage (for b-review)

If you start building without a subject folder (ad-hoc work), **b-save will create one** at session end and consolidate artifacts. You don't need to manage this — just focus on implementation.

For an ordinary build, follow the plan's implementation steps and affected files; verify against the spec when one exists. For a review repair, keep the findings and reviewed slice selected above.

### User Goal Gate-Check

Whenever you load a plan (top-level or discrete phase), check for a `## User Goal` section. This is a **soft gate** — it never blocks, only flags.

**If `## User Goal` is present**:
- Display it at the very start of your work as a north star:
  > **User Goal**: <one-line summary of the plan's user goal>
- Use it to frame implementation decisions when tradeoffs arise (e.g., "this would optimize for the developer, but the user goal prioritizes the end user — prefer the user-facing path").

**If `## User Goal` is absent** (and no explicit `Technical chore — <reason>` waiver):
- Flag it prominently at the start of your work:
  > ⚠️ This plan has no User Goal defined. Consider adding one before building. Run `/b-plan` to update, or proceed if this is intentional.
- Do **not** block. Continue with implementation. The flag is a nudge, not a hard gate.

**Why a soft gate, not a hard gate**: existing plans and ad-hoc work may legitimately lack a user goal. Forcing one would either block real work or produce a checkbox-style "user goal" that carries no real meaning. A visible flag is the right tradeoff — it surfaces the gap without breaking flow.


## Phased Plan Awareness

For ordinary builds with a `plan-*-phases.md` overview, follow the phase-selection steps below. In OMP execution, prefer the `in-progress` phase to the first `pending` phase. A review repair skips these steps: open the recorded slice, regardless of its phase status.

1. **Read it** and identify the current active phase (first non-completed phase in the summary table).
2. **Read the discrete phase file** linked in the summary table for full implementation details.
3. **Surface the model hint** — tell the user at the start:
   > **Phase N: <name>** — difficulty: `<easy|medium|hard>` — model hint: `<description>` — executing via `/b-build` or `/b-build-hard`
4. **Difficulty mismatch**:
   - **Standard mode, hard phase**: Warn the user:
     > ⚠️ This phase is rated **hard**. Consider switching to `/b-build-hard` for stronger reasoning.
     If the user confirms they want to proceed with standard, continue normally.
   - **Hard mode, easy/medium phase**: Mention it but proceed — the user explicitly chose hard for a reason (risk tolerance, extra verification, etc.).
5. **Scope to the active phase only** — implement only the current phase's steps and acceptance criteria, not the entire plan.
6. **After completing the phase**, note which phase was finished and suggest the next step (queue next phase, run `/b-review`, or `/b-save`).

### Loop Mode (nested execution under a supervisor)

You are in loop mode when the assignment ends with "You are executing nested work for the exact plan or phase path" and "You have no authority to choose the next loop state". In loop mode the supervisor owns all bookkeeping, and these rules override the rest of this skill:

- **Do not** write `status`, `completed_at`, or any lifecycle field on the plan or phase file, and do not edit the phases overview table. The supervisor syncs them.
- **Do not** tick acceptance boxes and do not call `jev` (it is not in your tool list). After you return, the supervisor runs the Acceptance wrap-up itself: it asks Jev one `noul` per open criterion against your report and ticks `[x]` at `noul >= 0.7`.
- **Do not** run `/b-save` or `/b-commit`, and do not wait for user approval or confirmation. Make reasonable, recorded choices; the loop runs review, save, and commit as separate steps.
- **Do** end your report with an `## Acceptance evidence` section: one bullet per acceptance criterion, quoting the criterion verbatim, followed by the exact commands you ran and their results that prove it (or "not done" with the reason). This report is the only evidence the stamp sees; a criterion without direct evidence stays open and the loop will stop on it.
- Still write the draft commit message and run verification as described in **Closeout**.

### Phase State Updates (Required)

For an ordinary build on a phased plan with discrete phase files, follow these steps. A review repair skips phase-state updates and the next-phase recommendation; keep verification and acceptance on the recorded slice and re-review that slice after the repair.

1. **At start**: Read the phases overview to find the active phase (first non-completed). Read that phase file.
2. **Mark phase in-progress**: Update the phase file's frontmatter `status: in-progress`.
3. **Implement**: Execute only the current phase's scope.
4. **On completion**:
   a. Check acceptance boxes only through **Acceptance wrap-up**. Do not mark `[x]` from your own judgment.
   b. The loop writes `status: completed` and `completed_at` when every `acceptance_criteria` item is `[x]`. That list is the completion signal. An unchecked item is not done, even if `status` already says `completed`. A phase with no list still uses `status`.
   c. Update the phases overview file (`plan-*-phases.md`): change the phase's status from `pending`/`in-progress` to `completed` in the summary table
   d. Note the next phase to execute
5. Tell the user which phase was completed and what's next.

### Legacy Phased Plans

If the phases overview has no `format: discrete` frontmatter (legacy single-file format), scan `## Phase N` sections. Check those inline boxes only through **Acceptance wrap-up**. No discrete phase files to update.

### Unphased Plan Completion

For an unphased plan, check each `## Acceptance criteria` box only through **Acceptance wrap-up**. Leave unverified boxes open; never invent evidence or a missing list. The supervisor synchronizes plan `status: completed` only for a non-empty, fully checked list and refuses closeout while any box remains open. Do not write subject lifecycle fields.


## Session Awareness Protocol

The Buck workflow plugin tracks your session automatically. You are responsible for the living memory — the plugin handles the rest.

At SESSION START:
1. Read `.context/workflow/current-session.json` if it exists
2. Read the memory file listed in session state (if any) for prior context
3. Optional: if OMP `recall` is available, recall the active subject / user goal for durable decisions (background only; prefer plan + repo)
4. Follow `skills/_shared/recall-project-memories.md` and `skills/_shared/workflow-state-access.md` before relevant work. Do not construct SQL. A tool error is not an empty result.

At EACH NATURAL STOP (you finished a coherent unit of work):
4. Read the current session memory file
5. Rewrite it in-place with consolidated, current information:
   - Add new decisions made since last update
   - Move abandoned approaches to an "Abandoned Approaches" section with reasons
   - Update "Files Modified" to reflect actual current state
   - Remove duplicates and superseded entries
   - Update frontmatter topics/domains if scope shifted
6. If no memory file exists yet, create one with proper frontmatter and record its path in current-session.json under memory_file

At COMPLETION:
7. Do a final memory update
8. Tell the user: "Run /b-review for validation, then /b-save to finalize, then /b-commit to commit."

## Execution Loop Awareness

When `/b-build` is running inside an OMP execution session, preserve durable state before yielding control:

1. If the active plan or phase cannot be completed in this turn, stop at a coherent boundary.
2. For phased plans, leave the phase file `status: in-progress` and keep acceptance criteria unchecked until verified.
3. Run `/b-save` to consolidate memory and draft commits, then `/b-commit` before yielding so memory, draft commit text, and artifact state are recoverable.
4. On the next turn, re-read the phases overview and the `in-progress` phase file, or the retained review scope for a review repair.
5. Do not yield after a source change unless `/b-save` has written durable state.

## Escalation

- **Standard → Hard**: Escalate to `b-build-hard` if the task becomes ambiguous, architectural, or spreads beyond the expected files. Also escalate if the active phase in a phased plan is rated **hard**.
- **Any → Review**: Escalate to `b-review` when implementation is ready for validation.

## Closeout

1. **Verification & proof of doneness** — load and apply the discovered `b-proof-of-done` skill so every requested outcome has direct, current evidence (`criterion → intended target → check or source → observed result`) after the last relevant edit; if an outcome is unproved and actionable, keep iterating rather than claiming success, and if blocked, report the missing proof and unblock condition. For code-touching work, the project's deterministic check contract (`/b-guardrails-check`) is the closeout gate; an ad-hoc `npx vitest run` / `npx playwright test` is the TDD inner-loop proof, not the closeout proof. Keep those commands as the inner-loop examples in `### 2. Red Phase` / `### 3. Green Phase` — the contract is what closes the implementation. Docs-only sessions skip the contract with one line of explanation. Preserve `## Acceptance evidence` as the final builder-report section consumed by the loop acceptance stamp.
   - **Review repair closeout:** after every named finding and required check is verified, complete the exact iterate revision through `workflow_state`. Condition the write on the selected revision, preserve findings and metadata, and set `status: completed`, `completed_from` to the selected revision ID, and `completed` and `updated` to the completion date. Read back and return the exact new revision before recommending re-review. If the revision changed, revalidate rather than overwriting it. Leave unresolved repairs active. When the supervisor owns bookkeeping, return the evidence for its conditional write.
2. **Acceptance wrap-up** — this is the only writer of `[ ]` → `[x]`, and it runs before you yield a completed build. In loop mode skip this step: write the `## Acceptance evidence` section instead and the supervisor runs this wrap-up (see **Loop Mode**).
   - Collect still-open criteria. Phased: unchecked `acceptance_criteria` items on the active phase file. Unphased: unchecked lines under the plan's `## Acceptance criteria`. Skip a file with no list. Do not invent one. If none are open, do not call Jev.
   - Otherwise make one `jev` tool call. One `noul` per open criterion, same `state`. Do not pass a model override. Question ids are not sent to the model, so the criterion text goes in `instructions`.
   - `state`: `{ "evidence": "<commands and results you actually ran>", "criteria": ["<open line 1>", "<open line 2>"] }`.
   - Each question: `{ "type": "noul", "instructions": "Is this acceptance criterion done: <exact line>?", "criteria": { "true": "The supplied evidence directly proves this criterion. A review claim, an unchecked box, or an intention is not proof.", "false": "Evidence is missing, indirect, or contradicts the criterion." } }`. Use ids `criterion_1`, `criterion_2`, in list order.
   - Check that box `[x]` only when its answer is a noul and `noul >= 0.7`. Leave `[ ]` when the noul is below 0.7, the answer is missing, or the type is not noul. Do not uncheck a box that is already `[x]`.
   - If `jev` is missing, errors, or returns no answers, leave every remaining box open. Do not judge the criteria yourself and do not invent a score. The build is not complete.
   - Record each line, its noul, and the stamp decision in the closeout notes. Do not write subject lifecycle fields. The supervisor writes `status: completed` only after every box is `[x]`.
3. **Phase status** — if working from a phased plan, note which phase was completed
4. **Draft commit message** — write the draft to the active subject folder (e.g. `.context/YYYY-MM-DD.subject/draft-commit.md`). If no subject folder exists yet, write to `.context/draft-commit.md` at the root. Replace `$TITLE` with a Conventional Commits subject (`feat(scope): add retry`, <=72 chars). Replace `$BODY` with 1–3 lines on why. Do not leave angle-bracket hints in the file.

   ```markdown
   ## Title
   $TITLE

   ## Body
   $BODY
   ```

5. **Recommendation** — suggest `/b-review` for validation (which flags documentation impact for `/b-docs`), `/b-save` to finalize, then `/b-commit` to commit
