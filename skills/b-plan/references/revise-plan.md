# Revise an existing plan in place

Apply this only after the parent `b-plan` has resolved a single plan. Keep its subject, kind, logical name and original contents unless a specific change is approved. A standalone local-file plan uses native file edits to the same path. Neither route creates a replacement plan, touches source or updates phase files.

For a retained plan, use the adapter's `correct` operation with the read plan token, its exact revision as `predecessorRevision`, and the complete revised body. This is the same compare-and-swap for a branch-local or inherited published plan: a correction creates a branch-local revision of the same logical artifact and leaves the published predecessor intact. Use `revise-plan:<predecessorRevision>:<sha256-of-revised-UTF8-body>` as `idempotencyKey`. Retry only the exact same request after an uncertain response; read back the returned token and confirm it is still current by logical reference. If the predecessor changed, reread, reconcile the edit against the new contents, and obtain any newly required approval before submitting a new correction. Never switch to a null-CAS write to bypass the conflict.

For an explicitly selected completed subject, obtain confirmation before reopening with the lifecycle authority; record that reopen in the revision log. Never infer authorization from `status:` in a plan or silently reopen.

## Input Intake

Three input channels, used together:

1. **Explicit instructions** from the current request and `$ARGUMENTS` — the user's stated edits, additions, removals, and clarifications.
2. **Established session context** — prior decisions, constraints, and discussion already in the conversation or in session memory.
3. **New artifacts** the user provides — mockups, screenshots, design briefs, research notes, screenshots of error states, etc.

**Artifact placement rule:**

- For repo-files, copy a relevant supplied asset into the subject (`assets/<descriptive-name>` for binaries; subject root for Markdown/text) and reference it by relative path. For another adapter, retain shareable evidence as a logical `attachment` or reference its existing revision/URL; do not mirror into `.context/`.
- Artifacts already inside the subject folder are referenced in place.
- **Unfetchable URLs** (network blocked, link broken): reference the URL and note it in `## Revision Log` under `Inputs:` so a future session can resolve it.

Do not block on a missing artifact — proceed with what is available and note the gap.

## Update Protocol

This is the core procedure. Follow in order:

### 1. Read fully before editing

- Read the target plan end-to-end (no partial reads — section boundaries matter).
- Reuse the lifecycle inspection result for subject state. Read the subject `index.md` frontmatter only for non-lifecycle metadata such as the subject name; never interpret `status` or canonical `lifecycle_*` fields directly.
- Read any artifact listed under `research:` in the plan's frontmatter that the user has just superseded or amended.
- If `spec:` is set, read that spec before preparing changes. Flag conflicts, preserve the affected scope, and resolve them at the spec level before applying the conflicting plan change. Do not edit the spec here.

### 2. Build the change set

Classify every change into one of four buckets:

- **Additions** — new sections, new implementation steps, new acceptance criteria, new artifacts being referenced.
- **Modifications** — rewordings, acceptance criteria sharpening, step re-orderings; a change that drops an existing promise must also pass the removal rule.
- **Explicit removals** — the user directly said "drop X", "remove Y", or equivalent. Remove immediately, log under `## Revision Log` as `Removed: … (explicit)`.
- **Implicit removals** — new evidence would obsolete a feature, criterion, or section, including a narrowing or replacement that drops an existing promise. Present a numbered list naming each item, consequences and evidence, with choices to confirm all, confirm selected items, reject or defer. Only explicit confirmation removes it. Apply independent changes that do not contradict retained content; if incompatible, defer that dependent change too.

Record each outcome: `Removed: … (reviewed: confirmed)` when removed; `Removed: … (reviewed: rejected — kept; tension recorded)` when rejected; `Removed: … (reviewed: deferred — flagged inline)` when deferred or unanswered. In the latter case keep the original text and add `⚠️ pending removal review — <reason>` alongside it. Record rejected or conflicting scope in assumptions/open questions. No inferred approval.

### 3. Apply edits by interweaving

- **Interweave** Additions and Modifications into the plan's existing sections — never append a separate "delta" or "changes" section.
- Match the plan's heading style (it may use `# Plan:`, `## User Goal`, `## Goal`, `## Scope`, `## Out of scope`, `## Affected files`, `## Implementation steps`, `## Acceptance criteria`, `## Verification`, `## Risks`, `## Context used / assumptions`, etc.). Preserve casing, level, and emoji-free style.
- **Renumber implementation steps** when insertions land mid-sequence. Steps added mid-sequence take the next free numbering after renumber.
- Acceptance criteria, verification items, and affected-files entries follow their parent step's numbering.
- Preserve all formatting (lists, code fences, tables) of existing content you keep.

### 4. Structural consistency pass

Remove or repair acceptance items, verification and affected-file entries tied to **approved** removals in the same revision. Recheck renumbered steps and inline references. Before writing, compare against the original and confirm pending/rejected items and unrelated text still exist.

### 5. Frontmatter updates

- Set `updated: YYYY-MM-DD` (today).
- Keep the plan's original `date` and plan `status`; subject reopen is a separate lifecycle operation and never changes plan frontmatter implicitly.
- Append new entries to `research:` and `iterations:` when new artifacts informed the update.
- Back-fill `informs:` on newly referenced research files (mirror b-plan's Cross-Reference Stitching rules, including its full-mode-only applicability: if b-plan would not have stitched the back-link in non-full mode, do not stitch it here either).

### 6. Revision Log

Append to `## Revision Log` at the end of the plan body (create the section if absent). Each update produces exactly one entry. Use this shape:

```markdown
### YYYY-MM-DD — <one-line summary>
- Added: <…>
- Modified: <…>
- Removed: <…> (explicit | reviewed: confirmed | reviewed: rejected | reviewed: deferred)
- Inputs: <comma-separated list — e.g. "session context, request prompt, assets/mockup-v2.png">
```

The summary line should be terse — one sentence capturing the change's nature (e.g. "mockup-driven flow replaces step 2; error states added").

If the subject was reopened (status guard override), add an extra bullet at the top of the entry:
`- Subject reopened from completed to active for this update.`

### 7. User Goal handling

- If the update changes the user goal, rewrite `## User Goal` and log the rewrite under `Modified:`.
- If the plan lacks `## User Goal`, ask once: "This plan has no `## User Goal` section. Should I draft one based on the current plan content?" On refusal, flag it in the output block as a gap. Soft, non-blocking — mirror b-build's flag pattern; do not block the update.

## Phase Drift

If `plan-*-phases.md` or `phase-N-*.md` exist in the subject folder:

- **Never edit them.** They are owned by `b-phase`.
- After completing the plan update, emit a prominent output warning that phases are stale relative to the updated plan.
- Recommend re-running `/skill:b-phase` (phrased conditionally on the active loader's discoverability — if the loader exposes `/skill:b-phase`, say so directly; otherwise say "if your loader exposes the `b-phase` skill, re-run it").

If no phase files exist, the drift warning is skipped silently.

## Output

After updating, always report this block exactly (substituting the bracketed values):

```text
Plan updated: .context/<subject>/plan-<topic>.md
Changes: N added, M modified, K removed (a explicit, b reviewed-confirmed, c reviewed-rejected, d reviewed-deferred)
Inputs used: [request, session context, <artifact list>]
Revision log: appended YYYY-MM-DD entry
Phase drift: stale phases detected — re-run /skill:b-phase | none
Spec conflict: none | flagged: <…>
User goal gap: none | flagged: <…> (plan lacked ## User Goal)
Subject status: active | reopened from completed
Recommended next step
```

**Recommended next step defaults:**

- Default: `/b-build` against the updated plan.
- If the update added ambiguity or risk → `/b-build-hard` against the updated plan.
- If phase drift was flagged → `/skill:b-phase` re-run (conditional on loader discoverability).
- Always conditional on the active loader's slash-command catalog — never assume.

Read back the exact saved revision (same subject, kind and name), confirm the preserved content and appended log, and verify that any phase files were not changed. Report the artifact reference and revision with the summary above. Do not save session memory or commit on behalf of this route.
