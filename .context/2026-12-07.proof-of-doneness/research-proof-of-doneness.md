---
status: active
date: 2026-12-07
subject: 2026-12-07.proof-of-doneness
topics: [acceptance, verification, agent-stop]
informs: [plan-proof-of-doneness.md]
---
# Proof of doneness: what Buck should borrow

## User goal
Before an agent ends a task as done, it must show that the requested outcome happened. If the outcome is still within reach, it must continue working rather than hand the user a checklist. This is scouting, not a shipped skill.

## Finding
Borrow **the distinction between a claim and an observation**, not the example project's CI stack. Buck already has acceptance criteria, review and guardrails. The gap is a shared rule for ordinary tasks and a reliable way for the parent or host to check the evidence before accepting success. Ending a turn and completing a task are different events.

| Boundary | What actually happens | What it does not prove |
|---|---|---|
| [agent-proof local Stop](https://github.com/tym83/agent-proof/blob/b32fffba03c160817285a0df5601d7257b0b3134/plugin/hooks/stop.sh) | Reads report status; returns blocking findings with repair instructions. After three blocks for the same findings it attempts to mark the report unresolved and lets the agent stop. | Local stopping is not success. Verifier errors and missing tools also permit stopping on the assumption CI follows. Standalone Buck tasks may have no CI. |
| [agent-proof PR verdict](https://github.com/tym83/agent-proof/blob/b32fffba03c160817285a0df5601d7257b0b3134/.github/workflows/acceptance.yml) | Separate job checks out the PR head, verifies the released CLI, supplies base/head and optionally independently produced Go test results. | PR enforcement is later than a turn; whether it prevents merge depends on policy and required checks. |
| Buck build and review | `skills/b-build/SKILL.md:354–364` requires project guardrails for code and evidence per open criterion. `extensions/buck-loop/acceptance-stamp.ts:43–80` asks Jev about the tail of the builder's report. `skills/b-review/SKILL.md:124–127` distinguishes complete, partial, missing and not-verifiable. | Judging a report is not observing the underlying event. Boxes already checked are not revalidated by this stamp. `phase-completion.ts:27–31` falls back to status if a phase has no criteria. |
| Buck orchestration | `skills/b-full-orchestration/references/run.md:13–35` requires retained evidence to be read back. A [recorded fixture](../2026-11-23.full-orchestration-review/verify-fixture-exercise.md) caught a worker claiming four artifacts when only the index existed in the target checkout. | A persuasive worker summary or successful tool exit in the wrong checkout is not proof of delivery. |

## Proposed contract: `b-proof-of-done` (working name)

1. At task intake, identify the observable outcomes in the request or existing plan, including named edge cases. For a one-line task this can be one line; do not require a new plan. Do not replace a difficult outcome with a weaker check after seeing the results.
2. Before claiming completion, map each outcome to **the target, the check, and what was observed** after the last relevant change. Choose a check that could have failed if the requested behavior were absent. For delegated work, follow the evidence back to the actual target. A relevant existing observation is enough; do not rerun unrelated work or force a shell command for research.
3. **Proven:** every required outcome has current direct evidence and applicable mandatory gates passed. Show a compact receipt in the final reply. **Still actionable:** repair or obtain the missing evidence and recheck; do not finalize. **Blocked:** if no authorized, useful next action remains, identify the exact missing proof, what was tried, and what would unblock it. Stop without marking success. A pause, cancellation, missing judge, or exhausted retry allowance never means proven.
4. Leave Buck's current owners in place: build/supervisor stamps boxes, review audits, guardrails measures, lifecycle closes subjects. This skill supplies evidence to those surfaces; it does not edit all their state, commit, install hooks, or add another orchestrator. Prefer tool observations over opinions; where a semantic match is needed on OMP, native judgment can assess *relevance*, not manufacture an observation.

**Example receipt (illustrative, not a test run):** “Expired reset links are rejected: the focused expired-link test observed HTTP 410 and no password change. A fresh link returned 200 and changed the password.” Merely saying “two tests passed” would hide what was actually demonstrated. For this research task the analogous proof is readable source-linked notes in the intended subject, not a green code suite.

## What could really prevent a turn ending?

Portable skill text can require evidence as a matter of procedure, but cannot intercept its own omission. Start with that contract and call it **instruction-based**. If mechanical prevention on ordinary OMP tasks is required, prototype the existing host stop/continue hook against the same contract. Use task state and trusted tool observations, not a regex for “done.” Do not silently start work on a new task, override user cancellation, or equate a host-enforced stop with acceptance. Claude has a documented [Stop decision](https://code.claude.com/docs/en/hooks#stop). OMP's [normal-settle test](https://github.com/can1357/oh-my-pi/blob/main/packages/coding-agent/test/agent-session-session-stop-will-continue.test.ts) exercises `session_stop` requesting a continuation. [Open upstream PR #20917](https://github.com/can1357/oh-my-pi/pull/20917) documents gaps on other termination paths. These are source findings, not a compatibility claim for the installed host or every Buck target.

## First experiment to run before implementation

Give an agent a two-outcome task; seed one real pass and one convincing but stale or wrong-target result. A useful gate names the unproven outcome, sends the agent back, and accepts once fresh evidence shows both outcomes. Repeat with a genuinely unavailable verifier: it should return blocked without success or an infinite loop. Include a normal progress reply and user interruption: neither should be forced into a completion claim. Run this in a standalone host session and a delegated Buck stage separately before advertising either guarantee.

[Scouting notes](research/notes-proof.md) · [Source ledger](research/sources-proof.md). Static source and historical fixture review only; no external code installed, no host hook or CI exercised.