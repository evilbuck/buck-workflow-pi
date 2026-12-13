---
name: b-plan
description: Create a bounded implementation plan, or revise the existing plan in place when the selected subject already has one. Use for formal planning and for applying new requirements, scope, artifacts, or research to a plan.
---

# b-plan: Planning Agent

Turn the user's request into a bounded implementation plan using:

- explicit context provided in the request,
- existing context already established in the session,
- optional brainstorm/research/spec artifacts,
- and relevant code you inspect.

**Do not require an existing `research-*.md` file to proceed.**

## Active Capability Probe (Run First)

Apply [the planning capability probe](../_shared/planning-handoffs.md#verify-loader-capability) before reading subject artifacts, repo docs, or other skills. If the partial is absent in a standalone copy, use the injected session catalog or an exact-name active resolver for `b-build`, `b-review`, `b-save`: all = `full`, some = `partial`, none = `standalone`, no trustworthy probe = `unknown`. Never use filesystem or package presence as evidence. Continue in the mini workflow unless `full`.

## Write Boundary

- Read explicit user/session context, subject artifacts, and source as evidence. Write only planning/context artifacts through workflow state or the standalone local facility below; do not touch source or publish.
- Use temporary scratch for drafts. Prove delivery with the saved plan's exact revision (or reread the same local file), including the scope and verification contract, per `b-proof-of-done`.

Durable Buck artifacts are addressed through `workflow_state` or `bun skills/_shared/scripts/workflow-state-cli.ts`, per `skills/_shared/workflow-state-access.md`. The logical names below are the artifact identity. A `.context/` path is only the repo-files projection, not a required input. Do not construct SQL or call `sql_memory`.

## Subject Folder Use (Required)

Use the selected subject or infer `YYYY-MM-DD.<subject-name>` for new work. Retain `plan-<topic>.md` with kind `plan` and `expectedRevision: null` to prevent accidental overwrite. For a new subject with workflow-state tooling, use the lifecycle authority to initialize and activate it. Without workflow-state tooling, write the standalone plan in the local subject folder without inventing lifecycle metadata.

**Example:**
```
.context/
└── 2026-04-08.auth-feature/
    ├── index.md    ← lifecycle authority projection
    └── plan-oauth-login.md
```

## Subject Resolution

### Full mode

Follow the shared protocol at `skills/_shared/subject-resolution.md` to resolve a subject (through step 5, then step 7). Planning and revision target the parent plan, not a phase; do not ask for phase selection. If it finds no subject, proceed as a fresh session.

### Partial, standalone, or unknown mode

Do **not** read `skills/_shared/subject-resolution.md`. Resolve locally:

1. Use an explicit plan or subject from the user when provided.
2. When workflow-state tooling is available, discover and inspect visible subjects through it. Treat a current-session pointer only as a hint and confirm that its effective state is active or draft.
3. Otherwise use local subjects and the lifecycle CLI if available. Without a lifecycle authority, use an explicit local target or ask which file to revise; never infer authorization to reopen.
4. Prefer active subjects, then draft; if none are eligible, proceed fresh. If only one is eligible, use it. For several, present every eligible subject in a numbered list and wait; paginate or use a plain menu rather than truncating it.

### Choose create or revise

Treat an explicit plan artifact reference or `plan-*.md` path as the requested target, not a new subject name. Otherwise list the selected subject's plan artifacts through the configured workflow adapter. Only a standalone copy without workflow-state tooling may use the subject's local files; an adapter failure is not a missing plan.

- Exclude `plan-*-phases.md` and `phase-N-*.md`; they are owned by `b-phase`.
- In an active or draft subject, prefer a formal `plan-*.md` to `plan-draft-*.md` if both exist. One eligible plan → revise it in place; several → present a numbered selection and wait; none → create a new plan as below. If the user explicitly requested revision and no eligible target exists, report that rather than creating an unrequested replacement.
- An explicitly selected completed subject requires confirmation to reopen. Do not write on malformed provenance. Honor an explicit request for a separate plan by resolving a new subject, not by replacing the existing plan.
- For a revision, load [Revise an existing plan](references/revise-plan.md), apply it, and stop. Do not run plan-creation steps. Pass the selected capability mode to the revision protocol so full-only stitching remains full-only.


After subject resolution, gather planning context from these additional sources:

1. **Explicit user context** — the current request, pasted notes, links, constraints, examples, desired outcomes, and any files the user points at
2. **Session context** — prior messages, prior decisions, referenced files, and already-established assumptions in this chat
3. **Relevant subject-folder artifacts** — check the chosen subject folder for:
   - `index.md` — **read this first** if it exists; it links all other artifacts in the subject
   - `brainstorm-*.md` or `plan-draft-*.md`
   - `research-*.md` (from either `b-explore` or `b-research`)
   - `spec-*.md`
   - existing `plan-*.md` when refining or replacing a plan
4. **Relevant code** — read the code/config/tests needed to make the plan concrete
5. **Prior decisions (optional)** — if OMP `recall`/`reflect` exist, query durable project decisions related to the topic; treat as background and verify against code/artifacts. Do not require qmd.

Use these sources together. Artifacts are helpful inputs, not prerequisites.

## Standalone Mini Workflow

When the capability state is `partial`, `standalone`, or `unknown`, B-Plan
still completes the planning deliverable:

1. Start from explicit user and session context. Inspect only relevant local
   code and `.context/` artifacts that actually exist.
2. Use the Clarification Interview Protocol and User Goal Requirement below.
   Ask only questions that materially change scope, acceptance criteria,
   risks, or verification.
3. Use the resolved subject and create the plan under the existing write and lifecycle rules. Include User Goal, Goal, context and assumptions, scope and out-of-scope, affected files, implementation steps, acceptance criteria, verification, and risks.
4. Do not create or update backlog, memory, phase, eval-cell, review, or commit
   artifacts. Do not recommend unavailable Buck skills as executable next
   steps.
5. Finish with the saved plan path, detected state, missing sentinels when
   known, the applicable install/repair handoff, and the post-reload sentinel
   verification.

This mini workflow is the boundary: it does not emulate build, review, save,
documentation, phasing, or commit behavior.

## Installation and Repair Handoff

Use [the shared handoff](../_shared/planning-handoffs.md#install-or-repair-only-if-useful). A standalone copy missing the partial can point to the [public installation guide](https://github.com/evilbuck/buck-workflow-pi/blob/master/agent-install_instructions.md) and ask the user to reload and repeat the sentinel check; never install automatically.


## Clarification Interview Protocol

If the work definition is ambiguous, underspecified, or hiding important tradeoffs:

Apply the shared [material question protocol](../_shared/planning-handoffs.md#resolve-one-material-question) when available. Standalone: ask one focused question with a recommended answer only if it changes scope, acceptance, constraints, rollout, verification, dependencies, or risk.

- **User goal gate:** if the plan has no `## User Goal` and the user has not waived it with an explicit "technical chore", ask for one before finalizing. See the [User Goal Requirement](#user-goal-requirement).
- If the user wants to move forward without answering everything, proceed with explicit assumptions and list open questions in the plan.

## Light Grill (Plan Evaluation)

When the plan draft has material ambiguities — hidden assumptions, fuzzy scope edges, missing acceptance criteria, or unclear verification paths — run a short structured pass over the plan itself before finalizing. This is the **plan-targeted** counterpart to the upstream [Clarification Interview Protocol](#clarification-interview-protocol): the Clarification Protocol targets ambiguity in the *user's ask*; the Light Grill targets ambiguity in the *plan* you just drafted.

**Use your judgment.** Straightforward, well-bounded plans do not need this. The protocol exists for plans where a 3–10 question pass would meaningfully change the deliverable. Skip without ceremony when the plan is already tight.

### When to invoke

The Light Grill is worth running when the draft has any of:

- **Hidden assumptions** — claims stated as fact that the user knows are conditional
- **Scope edges** — the in/out boundary is fuzzy enough that different answers would produce different plans
- **Acceptance criteria gaps** — "done" is undefined or unmeasurable
- **Risk / rollback holes** — failure modes that would change the plan if surfaced
- **Verification gaps** — no concrete way to prove the plan worked end-to-end

If none of these apply, skip the Light Grill and write the plan straight to the subject folder. The absence of a `## Light Grill` section in the plan is the signal that the plan was bounded enough to skip.

### How to run it

1. After the plan draft is complete, identify the **3–10 most material ambiguities** — skip the rest. The goal is resolution, not exhaustive coverage. (Contrast with `b-grill-me`, which interviews relentlessly up to a 20-question threshold.)
2. Ask **one question at a time**, with a recommended answer. The user may accept, modify, defer, or skip.
3. After each answer, **update the plan draft** and re-evaluate whether the next-most-material ambiguity is now obvious (an early answer can dissolve a later question or surface a new one).
4. Stop at 10 questions or when the user says stop. The [User Goal gate](#user-goal-requirement) is the only hard floor — the Light Grill never blocks on its own.
5. If a question reveals a new artifact is needed (research, spec, brainstorm), record the gap and recommend the right skill in the "Recommended next step" output. Do not auto-spawn a new skill.

### When to skip

The Light Grill is **discretionary, not mandatory**. Common skip cases:

- **Plan is bounded and unambiguous** — the implementation steps follow directly from the user's request, with no fuzzy edges. This is the default for mechanical / well-specified work.
- **Upstream `b-grill-me` ran** — a `grill-session-*.md` exists in the subject folder with non-empty `decision_domains` and the domains already cover the plan's material ambiguities. Reference the session file in the plan's "Context used / assumptions" section.
- **Technical chore** — the work is mechanically specified and carries an explicit `Technical chore — <reason>` waiver.

### Output

When the Light Grill runs, add a `## Light Grill` section to the plan body with this shape:

```markdown
## Light Grill

- Q1: <question text> → resolved: <answer> (recommended: <rec>)
- Q2: <question text> → deferred: <reason>
- Q3: <question text> → resolved: <answer>
- ...
```

The Q&A lives in the plan itself — no separate session file. The distinction from `b-grill-me` is intentional: `b-grill-me` writes a separate `grill-session-*.md` because it is a multi-session, threshold-tracking artifact; the Light Grill is a one-shot planning step whose audit trail belongs inside the plan. If a more exhaustive interview is later needed, run `b-grill-me` separately and stitch its session file to the plan via the "Context used / assumptions" section.

## Decision Closure (Full and Mini Workflows)

Load `skills/_shared/decision-closure.md` and apply its headings **after** the plan draft and any discretionary Light Grill evaluation, but **before** the final plan write. Check the shared protocol's material triggers against the draft and available evidence:

- If no trigger applies, finalize without closure sections or extra questions.
- If a trigger applies, record the decision closure even when existing evidence and confirmed decisions already settle it. Ask only about unresolved questions that materially change the selected course, safety, scope, validation, or recovery; synthesize facts already supported by evidence.
- Reuse upstream closeout assumption IDs and statuses when present. If that record is absent or incomplete, construct the plan's own ledger from current evidence; missing grill records never block closure.
- If evidence contradicts the stated problem, surface both framings and get explicit confirmation before adopting the replacement; record the prior framing, confirmed framing, and evidence.
- A closure record is not ready while a blocking assumption is unresolved or a material rollback/fallback claim lacks a concrete validation path.

When triggered, include a `## Decision Closure` section recording the selected course, evidence, excluded scope, and bounded next action. Include `## Assumptions Ledger` for applicable assumptions and `## Material Risks` for material risks; omit empty sections rather than manufacturing entries. These sections are body content, not frontmatter. Instantiate only the shared protocol's fields; do not duplicate its schema here. Use distinct, stable assumption IDs in the artifact. Every unresolved assumption needs its validation path, and every material risk needs a concrete recovery validation path.

Light Grill remains discretionary under the rules above. Its absence does not suppress a required decision-closure check, and a decision-closure check does not make Light Grill mandatory.

If the plan is later phased, `b-phase` owns validation assignment and dependencies for its deferred or blocking assumption IDs; the plan retains the ledger and validation paths.

## Cross-Reference Stitching (Full Mode Only)

Run this section only when the active capability state is `full`. When creating
a plan:

1. Check for related artifacts in the chosen subject folder.
2. **Research is optional**:
   - If relevant `research-*.md` files exist and informed the plan, populate the plan's `research:` field with those filenames
   - Back-fill each research file's `informs:` field to include this plan
3. **Brainstorm is optional**:
   - If a `brainstorm-*.md` or draft file exists, use it as planning input
   - Capture its useful conclusions in the plan body under `Context used / assumptions`
4. **Iterations (from b-review findings):**
   - If relevant `iterate-*.md` files exist in the subject folder, populate the plan's `iterations:` field with those filenames
   - Back-fill each iteration file's `informs:` field to include this plan
5. **If implementing a spec:**
   - Populate the plan's `spec:` field with the spec filename
   - The spec's `plans:` array will be updated by b-save after execution
6. **If no artifacts exist**, continue using the user's provided context, session context, and code reading. Do not block or require `/b-research` first.

## Behavior

- Read the relevant code before deciding.
- Combine user-provided context, session context, and any relevant artifacts.
### User Goal Requirement

Every plan MUST include a `## User Goal` section immediately after the title. The user goal is the user-facing north star — *who* benefits from this work and *what* changes for them.

Behavior:
- If the user provided a user goal, record it verbatim under `## User Goal`.
- If the upstream brainstorm (`b-brainstorm`) defined one, carry it forward.
- If neither, **synthesize** a draft from the user's loose requirements and ask them to confirm or refine before finalizing.
- The user may waive with an explicit "technical chore" — record `Technical chore — <reason>` so the waiver is visible to downstream skills (`b-build`, `b-review`, `b-phase`, `b-save`).
- This section is **REQUIRED**. Plans without it are incomplete. Do not finalize a plan that lacks `## User Goal` (or an explicit waiver) — if the user resists, surface it as a gap, not a silent omission.

Downstream skills read the user goal as the user-facing intent. A missing user goal is a visible gap in the plan, not a stylistic preference.

- Interview the user when clarification is needed to make the plan bounded and actionable.
- **Light Grill the draft when it has material ambiguities** (hidden assumptions, fuzzy scope, missing acceptance criteria, verification gaps). 3–10 questions, one at a time, with a recommended answer — see [Light Grill (Plan Evaluation)](#light-grill-plan-evaluation). Skip without ceremony for well-bounded plans.
- Define scope, out-of-scope, affected files, assumptions, risks, and verification.
- Write tactical implementation plans as `plan-*.md` in the subject folder.
- Write strategic specs as `spec-*.md` in the subject folder (for multi-session epics/PRDs).
- If a spec already exists in the subject folder, reference it in the plan.
- In `full` mode, use `b-backlog --local` for clear near-term actionable work that emerges from the plan. One item is one pickup-able unit; do not expand the whole plan into a queue. Never use `--issue` without an explicit external handoff request.
- In `full` mode, recommend `b-build` for straightforward work and
  `b-build-hard` for ambiguous or high-risk work.
- Recommend `b-explore` or `b-research` only when the relevant skill is
  loader-discoverable and missing local or external understanding prevents a
  good plan.
- **Recommend `b-phase` only in `full` mode, only when it is
  loader-discoverable, and only if the plan exceeds any of these thresholds:**
  - More than ~8 implementation steps
  - Touches more than ~5 distinct files or directories
  - Spans multiple architectural layers (DB + API + UI)
  - Involves high-risk paths (auth, billing, data migrations)
  - Contains significant unknowns or research spikes
  - Verification alone would exhaust a single session
  - Phrasing: *"This plan looks large enough to benefit from phasing. Run `/skill:b-phase` to break it into sequential OMP-ready execution phases with dependency analysis, per-phase model hints, and resume-safe execution instructions."*
- Only in `full` mode, when the user wants an automated execution session but
  the plan does **not** need phasing, add a minimal **Execution Instructions**
  section for the single-unit cycle: `/b-build` → `/b-review` → `/b-iterate`
  if in-plan issues → `/b-docs` if doc impact → `/b-save` → `/b-commit`.
  Out-of-plan findings spawn a separate `/b-plan` → `/b-build` cycle.

## Plan Frontmatter Template

```yaml
---
status: active
date: YYYY-MM-DD
subject: YYYY-MM-DD.subject-name
topics: [keyword, list]
research: [research-file.md]  # Research that informed this plan (if any)
iterations: [iterate-*.md]     # Iteration artifacts from b-review (if any)
spec: spec-file.md            # Spec this plan implements (if any)
memory: []                    # Filled by b-save after execution
---
```

## Non-Phased Execution-Ready Plans (Full Mode Only)

Run this section only in `full` mode. Not every execution-session task needs
`b-phase`. If the plan is small enough for one build/review cycle but the user
wants an automated session to drive it, add a short **Execution Instructions**
section to the plan itself. Treat the whole plan as one unit and use the same
durable mini-cycle documented in `b-phase`'s Execution Instructions Template.

Recommended wording:

```markdown
## Execution Instructions

This is a non-phased execution-ready plan. Treat the whole plan as one unit:
1. Run `/b-build` (or `/b-build-hard` if ambiguity appears) against this plan.
2. Run `/b-review` against this plan.
3. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this plan), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this plan. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
4. Run `/b-save` to consolidate memory, draft commits, and review/iteration artifacts.
5. Run `/b-commit` to checkpoint durable state.
6. If interrupted before completion, leave a clear note in memory and resume from the active plan or iterate artifact next turn.
```

## OMP Execution Recommendation
This section is full-mode-only. Do not read its linked repository docs or emit
OMP recommendations from the standalone mini workflow.


`b-plan` does **not** auto-set the `omp_execution` field. It surfaces a
recommendation in the plan's "Execution Instructions" section based on the
plan's shape, then asks the user to confirm. See
`docs/buck-workflow.md#omp-autonomous-loops` for the full contract.

Apply these rules in order. The first rule that matches wins. If multiple
match, pick the strongest one (goal > workflow > orchestrate > none).

| Trigger | Recommend | Rationale |
|---|---|---|
| If the active harness is not OMP, return `none` (omit) immediately. The remaining rules assume OMP. | `none` (omit) | Prevents recommending a primitive the harness cannot invoke. Detect from session state (omp has an `omp` tool / `omp.runtime` field; Pi has `pi.runtime`; Claude Code has none) or from the package's `package.json` `omp` field presence. |
| Plan is phased and ≥ 4 phases with at least one HARD dependency between them | `orchestrate` | The orchestrator contract ("do not yield between phases", "parallelize maximally", "verify after every phase") maps to phased work with hard gates. |
| Plan User Goal is one sentence with no clear phase boundary, AND total work is one persistent objective | `goal` | A single `/goal` session is the right envelope when the work is unified. The plan's phases compete for one budget. |
| Plan title / scope / affected files contain `review`, `audit`, `sweep`, `migrate`, or `coverage-check` | `workflow` | Cross-cutting review/audit work benefits from `eval`-cell fan-out with a budget ceiling. In OMP 18.x, trigger via `workflow` or `workflowz` keywords. The user edits `eval-<topic>.py` (Python) or `eval-<topic>.ts` (TypeScript) before invoking. |
| Plan is non-phased, single-session, bounded, low-risk | `none` (omit) | Default. No opt-in. |
| All other cases | `none` (omit) | Default. No opt-in. |

**When recommending `goal`**, also estimate `omp_goal_budget`:
- 4k tokens per easy phase, 8k per medium phase, 16k per hard phase,
  summed across the plan and rounded to the nearest 5k.
- For non-phased plans, default to 12k tokens.
- The user can override; the field is a hint.

**Recommended wording** for the plan's "Execution Instructions" section when
a mode is recommended (omit the section entirely if no mode is recommended):

```markdown
## Execution Instructions

<!-- OMP opt-in: this plan is recommended to run under
     <orchestrate|workflow|workflowz|goal> mode. <one-sentence rationale> -->

This is a phased execution-ready plan. Treat each phase as one unit:
1. Read the first non-completed phase from the Phase Summary table.
2. Read that discrete phase file and execute only its scope using the listed `buck_hint`.
3. <If orchestrate|workflow: drop the matching omp keyword (orchestrate, workflow, or workflowz) on the first turn before the build command. If goal: run `/goal set "<plan User Goal>" --budget <omp_goal_budget>` first. Either way, see the phase file's "Per-Phase Execution Loop" for the precondition.>
4. Run `/b-review` against the phase file after implementation.
5. If review creates an `iterate-*.md` artifact (in-plan issues), run `/b-iterate`, then re-run `/b-review`. If review surfaces **out-of-plan issues** (new scope beyond this plan), do not iterate — route them to a separate `/b-plan` → `/b-build` follow-up; they do not block this plan. If `/b-review` flags documentation impact, run `/b-docs` before `/b-save`.
6. Run `/b-save` to consolidate memory, draft commits, and phase state.
7. Run `/b-commit` to checkpoint durable state.
```

## Eval Cell Template for `workflow` / `workflowz` Plans

This section is full-mode-only and applies only when the active OMP capability
needed for `workflow` plans is available.

When the recommendation above is `workflow`, `b-plan` writes a starter
`.context/<subject>/eval-<topic>.py` (Python) or `.context/<subject>/eval-<topic>.ts` (TypeScript)
file into the subject folder. The cell is a **deliverable artifact** that the user edits before invoking
the `workflow` or `workflowz` keyword. OMP's `eval` tool executes it in the persistent kernel (`language: "py"`
or `language: "js"`), where `agent()`, `completion()`, `judge()`, `judgeBatch()`, `wait()`, `phase()`, and `log()` are
predeclared globals. Do not import a `prelude` module.

**Why an artifact, not a hint.** A real `.py` or `.ts` file is:

- Editable in the IDE and reusable across workflow turns.
- Verifiable — syntax errors are caught before the workflow keyword is invoked.
- Self-contained — the cell carries the schema and per-phase dispatch in one
  place. Hint-only snippets get fragmented across turns.

**Template** (replace `<…>` placeholders):

```python
# .context/<subject>/eval-<topic>.py
"""
<plan title> — workflow-mode fan-out.

Edit this cell before invoking the `workflow` keyword in OMP. The eval kernel
predeclares the helper globals used below.

Hard contract:
  - This is a deliverable artifact, not throwaway scratch.
  - One agent() handle per phase, each returning the findings schema.
  - wait() is the barrier; completion() performs final synthesis.
"""

from __future__ import annotations

import json

try:
    agent
    completion
    wait
    phase
    log
except NameError:
    PRELUDE_AVAILABLE = False
else:
    PRELUDE_AVAILABLE = True

SUBJECT = "<subject-folder-name>"
PHASES = [
    # (phase_number, slug, difficulty, brief)
    (1, "<slug-1>", "medium", "<one-sentence phase-1 brief>"),
    (2, "<slug-2>", "easy", "<one-sentence phase-2 brief>"),
    # ...
]

FINDINGS_SCHEMA = {
    "type": "object",
    "properties": {
        "phase": {"type": "integer"},
        "slug": {"type": "string"},
        "verdict": {
            "type": "string",
            "enum": ["pass", "warn", "fail", "blocked"],
        },
        "evidence": {"type": "array", "items": {"type": "string"}},
        "risks": {"type": "array", "items": {"type": "string"}},
        "open_questions": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "phase",
        "slug",
        "verdict",
        "evidence",
        "risks",
        "open_questions",
    ],
    "additionalProperties": False,
}

OVERALL_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["go", "iterate", "block"]},
        "rationale": {"type": "string"},
        "blocking_phases": {"type": "array", "items": {"type": "integer"}},
    },
    "required": ["verdict", "rationale", "blocking_phases"],
    "additionalProperties": False,
}


def build_prompt(phase_num: int, slug: str, difficulty: str, brief: str) -> str:
    """Compose the per-phase subagent prompt. Edit freely."""
    return (
        f"You are reviewing Phase {phase_num} ({slug}, difficulty={difficulty}) "
        f"of the {SUBJECT!r} plan.\n\n"
        f"Brief: {brief}\n\n"
        f"Read the active phase file at "
        f"`.context/{SUBJECT}/phase-{phase_num}-{slug}.md`. "
        "Verify each acceptance criterion against the actual current repo state. "
        "Return structured findings matching the supplied schema. Cite file:line "
        "or a check name for evidence. If a check cannot run, record a risk rather "
        "than claiming a pass."
    )


if PRELUDE_AVAILABLE:
    phase("workflow: fan out per-phase review")
    handles = [
        agent(
            build_prompt(number, slug, difficulty, brief),
            agent="task",
            label=f"phase-{number}-{slug}",
            schema=FINDINGS_SCHEMA,
        )
        for number, slug, difficulty, brief in PHASES
    ]

    # Barrier: every independent phase review settles before synthesis.
    findings_per_phase = wait(handles, raise_errors=False)
    for finding in findings_per_phase:
        if isinstance(finding, dict):
            log(
                f"phase {finding['phase']} ({finding['slug']}): "
                f"{finding['verdict']} — {len(finding['evidence'])} evidence, "
                f"{len(finding['risks'])} risks"
            )
        else:
            log(f"phase review failed: {finding}")

    phase("workflow: synthesize")
    overall = completion(
        "Synthesize these per-phase findings into one go/no-go verdict. "
        "Cite the supplied evidence, preserve failures, and do not invent checks.\n\n"
        + json.dumps(findings_per_phase, default=str),
        model="default",
        schema=OVERALL_SCHEMA,
    ).wait()

    log(f"workflow verdict: {overall.get('verdict', 'unknown')}")
    log(f"rationale: {overall.get('rationale', '')}")
    if overall.get("blocking_phases"):
        log(f"blocking phases: {overall['blocking_phases']}")
else:
    print("eval cell: OMP eval-kernel helpers are unavailable; skipped.")
```

**TypeScript Template** (`.context/<subject>/eval-<topic>.ts`, executed under `eval` `language: "js"`):

```typescript
// .context/<subject>/eval-<topic>.ts
/**
 * <plan title> — TypeScript workflow-mode fan-out.
 *
 * Edit this cell before invoking `workflow` or `workflowz` in OMP.
 * Executed in Bun eval kernel (language: "js") via inline eval or %load.
 */

const SUBJECT = "<subject-folder-name>";
const PHASES = [
  { phase: 1, slug: "<slug-1>", difficulty: "medium", brief: "<one-sentence phase-1 brief>" },
  { phase: 2, slug: "<slug-2>", difficulty: "easy", brief: "<one-sentence phase-2 brief>" },
];

function buildPrompt(entry: (typeof PHASES)[number]): string {
  return (
    `You are reviewing Phase ${entry.phase} (${entry.slug}) of ${SUBJECT}.\n\n` +
    `Brief: ${entry.brief}\n\n` +
    `Verify each acceptance criterion in .context/${SUBJECT}/phase-${entry.phase}-${entry.slug}.md.`
  );
}

if (typeof agent !== "undefined") {
  phase("workflow: fan out per-phase review");
  const handles = PHASES.map((p) =>
    agent(buildPrompt(p), { agent: "task", label: `phase-${p.phase}` }),
  );
  const results = await wait(handles, { raiseErrors: false });
  for (const r of results) {
    log(`Phase review completed: ${JSON.stringify(r)}`);
  }
} else {
  console.log("eval cell: OMP eval-kernel helpers unavailable; skipped.");
}
```

> **See also:** [`docs/eval-kernel.md`](https://github.com/evilbuck/buck-workflow-pi/blob/master/docs/eval-kernel.md)
> for the current helper API, handle semantics, schemas, failure behavior, and
> session-job boundary. The eval cell is OMP-only; plain Python performs the
> explicit no-op branch above.

Historical eval cells under `.context/` record the API available when they
were written and are not templates. Generate new cells from this section and
the current eval-kernel reference. **`b-plan` writes this file** when the
recommendation table above yields `workflow`; the user must still fill the
`PHASES` list and tailor `build_prompt()` before invoking it. If a JavaScript
variant is requested, author it against the current JavaScript eval prelude
rather than translating the obsolete historical cells.

## Recommended Plan Structure

The closure sections below are optional and appear **only when the Decision Closure check is triggered**. Routine plans keep their existing shape. Follow the [Decision Closure](#decision-closure-full-and-mini-workflows) instructions and shared protocol; do not treat this outline as a second schema.

```markdown
# Plan: <title>

## User Goal
<who benefits and what changes for them, or: Technical chore — <reason>>

## Goal
...

## Context used / assumptions
- User-provided context: ...
- Session context: ...
- Artifacts used: ...
- Assumptions / open questions: ...

## Decision Closure
<!-- Conditional: selected course, evidence, excluded scope, next bounded action. -->

## Assumptions Ledger
<!-- Conditional: shared-protocol fields; only when closure is triggered. -->

## Material Risks
<!-- Conditional: shared-protocol fields; only when closure is triggered. -->

## Scope
...

## Out of scope
...

## Affected files
...

## Implementation steps
1. ...


## Acceptance criteria
- [ ] ...

## Verification
- ...

## Execution Instructions
<!-- Full mode only. Optional when the user wants an automated execution session on a non-phased plan. -->

## Risks
- ...
```

## Output

If you need clarification first:

```text
Clarification needed
What is ambiguous
Question(s) for the user
```

After saving a plan, always report:

```text
Goal
Scope / out of scope
Affected files
Implementation steps
Verification
Inputs used: [user context, session context, brainstorm: X, research: Y, spec: Z]
Subject folder used: .context/YYYY-MM-DD.<subject>/
Plan saved: plan-<topic>.md
Buck capability: <full|partial|standalone|unknown>
Probe source: <loader-native source or unavailable>
Missing sentinels: <names, none, or unknown>
Recommended next step
```

For `partial`, `standalone`, or `unknown`, replace unavailable Buck handoffs
with the relevant Installation and Repair Handoff plus the reload-and-reprobe
verification. For `full`, preserve the existing downstream recommendations.

