---
name: review-simplicity
description: Run an adversarial Challenger vs. Defender vs. Judge simplicity court on a diff, PR, plan, or module. Burden of proof sits on complexity; always asks whether something in the app already does this; cuts mechanisms, never requirements. Read-only by default; pass --apply standalone to implement Judge rulings.
---

# review-simplicity: Adversarial Simplicity Court

Put unnecessary complexity on trial through a structured three-role court:
**Challenger → Defender → Judge**.

## Core Invariants

1. **Burden of proof sits on complexity.** Every abstraction, wrapper, layer,
   config flag, cache, indirection, or new dependency starts presumed
   unnecessary until concrete present-day evidence earns its keep.
2. **Always ask first: *"Does something in the app already do this?"*** Search
   the codebase for existing helpers, conventions, patterns, and runtime/stdlib
   capabilities before accepting any new mechanism.
3. **Cut mechanisms, never requirements.** Simplification removes machinery,
   never user-facing behavior, edge cases, safety checks, or contract
   guarantees. Any proposed cut that drops a requirement is overturned.

## Read, Write, and Proof Boundary

- **Default (read-only):** reads the target diff, files, callers, and adjacent
  code to inspect existing mechanisms. Never edits product code, commits, or
  pushes. When invoked inside a review workflow (including
  `code-review --mode=simplicity`), retains the report through
  [../_shared/workflow-state-access.md](../_shared/workflow-state-access.md)
  with kind `review`.
- **`--apply` mode (standalone `/review-simplicity --apply` only):** implements
  only the Judge's `CUT` and `TRIM` rulings in the current worktree, keeping
  every requirement intact, and verifies the result with current tests/checks
  per [../b-proof-of-done/SKILL.md](../b-proof-of-done/SKILL.md). Does not
  commit or push.
- **Portable `code-review` boundary:** when invoked via
  `code-review --mode=simplicity`, stay strictly read-only — refuse `--apply`
  and direct the user to run standalone `/review-simplicity --apply <target>`.
- **Proof:** every Challenger claim cites exact paths/symbols (including any
  existing app mechanism that already does the job); every `--apply` run emits
  direct post-edit verification output proving requirements still hold.

## Procedure

### 1. Scope & Existing-Mechanism Sweep

Inspect the target (local diff, path, PR diff, or plan) and list each distinct
mechanism introduced or retained (new module, wrapper, abstraction, flag,
adapter, state layer, helper, or dependency).

For every item on the list, search the repository to answer:
**"Does something in the app already do this?"** Record exact paths and symbols
for any overlap.

**Done when:** every non-trivial mechanism in the target is listed with its
file/symbol location and codebase-overlap findings.

### 2. Round 1 — Challenger (Prosecution)

Attack each listed mechanism from first principles. For each candidate, state:
- **Mechanism on trial:** exact file and symbol/lines.
- **Already in app?** cite the existing helper, pattern, or runtime primitive if
  one exists; otherwise state `no`.
- **Simpler replacement:** inline it, reuse the existing mechanism, collapse
  the wrapper, or delete the speculative branch.
- **Requirements preserved:** explicitly confirm every behavior, error path,
  and safety guarantee still holds under the simpler replacement.

### 3. Round 2 — Defender (Defense)

Defend each challenged mechanism using **present-day concrete evidence only**:
- a real second caller or distinct consumer already in the codebase,
- a real trust, security, or failure-isolation boundary,
- a concrete test seam or invariant that breaks if collapsed, or
- a specific requirement the Challenger's replacement would drop.

Reject speculative defenses ("future flexibility", "cleaner separation", "might
need it later"). When no concrete defense holds, concede explicitly.

### 4. Round 3 — Judge (Ruling)

Weigh Challenger and Defender under the core invariants and issue exactly one
verdict per mechanism:

| Verdict | Meaning |
|---|---|
| `CUT` | Complexity failed the burden of proof; replace with the simpler mechanism (state exact change and requirements preserved). |
| `TRIM` | Core mechanism earned its keep, but part of it is speculative; specify the exact piece to remove and what stays. |
| `KEEP` | Concrete present-day evidence earned the complexity (state the exact constraint). |

**Requirements veto:** before finalizing any `CUT` or `TRIM`, verify zero
requirements are lost. If a cut drops a requirement, overturn it to `KEEP`.

### 5. Deliver Verdict (and Optional `--apply`)

Output a compact verdict table first:

```markdown
| Mechanism | Location | Already in app? | Verdict | Ruling |
|---|---|---|---|---|
```

Follow with concise Challenger → Defender → Judge notes for each item (focusing
detail on `CUT` and `TRIM` rulings).

- **Without `--apply`** (or when run as `code-review --mode=simplicity`): stop
  here and report the retained review revision (if retained). Offer standalone
  `/review-simplicity --apply <target>` when actionable `CUT`/`TRIM` rulings
  exist.
- **With standalone `--apply`:** apply only the approved `CUT` and `TRIM`
  rulings, run targeted tests and project checks, and report direct proof per
  [../b-proof-of-done/SKILL.md](../b-proof-of-done/SKILL.md). Never weaken a
  test or drop a requirement to make a cut fit.
