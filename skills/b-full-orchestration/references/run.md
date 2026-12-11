# Run

You are the run worker for one slice. Load this file and the run machine in [`stage-map.md`](stage-map.md). Do not load `SKILL.md`. Do not sequence other phases.

The brief names the subject, the slice, a start-stage hint, whether this is the final run, and the caps with their reconstructed counts. The hint loses when evidence disagrees. Take the run machine's first true row. This file is the effect of those edges, not a second route.

## Effects

Dispatch one stage subagent at a time. Resolve every dispatch target through the stage map's resolution table and use its canonical stage brief in [`stage-map.md`](stage-map.md). You are not that stage's worker.

Stage workers implement only this slice. Review workers stay read-only except the review artifacts their skill writes. If source files changed under a review worker, reject the result and re-dispatch.

**Review retention effect.** When re-reviewing an interrupted repair, give the reviewer the exact iterate revision from the recorded dispatch and require evidence for each finding. Before retaining a passing verdict, independently verify that evidence and complete the iterate artifact if it is still the current active revision. Write conditionally against that revision, preserve findings and metadata, set `status: completed`, `completed`, and `updated`, and read back the result. Accept an already-verified completion of those same findings, or re-review if a newer revision has replaced them. Do not advance on a pass that leaves the interrupted findings unverified.

After every verdict, retain a `review` artifact through `workflow_state` and read back its exact revision. Record the subject, slice, cycle, baseline commit, implementation fingerprint, verdict, gate evidence, docs and how-to impact, out-of-plan findings, and the exact iterate revision and its `recommended_workflow` when there are in-plan issues. Verify the iterate revision and its route before using it. Independently recheck the cited gates and implementation. Missing or mismatched proof cannot advance the run.

Compute the implementation fingerprint from a sorted, unambiguous manifest of in-scope paths, Git modes, and object IDs for the current candidate. Include untracked additions and an explicit marker for tracked deletions. Use the Git mode that would be committed (including executable mode), hash a symlink's target text without following it, and use the commit ID for a gitlink. For regular files hash the bytes Git would stage for that path. A temporary index seeded from the review baseline and populated with only the selected implementation can supply these entries without writing to the live index. Exclude review artifacts and generated bookkeeping. Use the same recipe before and after review and on resume.

**Repair effect.** Record the dispatch keyed by the failing review revision before running the repair worker. Pass the exact review and iterate revisions and the in-plan findings to all three repair routes. On verified repair, confirm the referred iterate artifact is completed (or complete it through the adapter for build routes), then re-review the current candidate. A current passing review takes precedence over any older active iterate artifact.

**Finalize effect.** Read the canonical acceptance result. Set an unphased plan to `status: completed` only for a non-empty, fully verified checklist; never check a box on the builder's behalf. Finalize phase status before the phase's commit. Save. On a final plan-backed run, inspect the lifecycle and run `close-verified` if closure is pending, then reinspect and require `effectiveState: completed`, `verifiedClosed: true`, and an empty blocker list before preparing the commit — a saved artifact is not closure proof:

```bash
bun skills/_shared/scripts/subject-lifecycle.ts inspect --subject .context/<folder> --json
bun skills/_shared/scripts/subject-lifecycle.ts close-verified --subject .context/<folder> --json
```

Pass the `.context/<folder>` path; a bare folder name does not resolve. Do not edit the subject index yourself. Intermediate phases leave the subject open; quick-fix runs have no closeout edge. Return actual blockers, never a successful completion with a blocker list.

**Commit effect.** Every entry to `commit` uses this effect. Look up the exact slice's unfinished checkpoint before preparing anything. Treat a checkpoint that cannot be verified as a blocker, not permission to start another commit.

1. **Prepare or resume.** Verify the retained acceptance, save, and any required closure evidence. When no checkpoint exists, select the exact attributable source and required repo-projected records (on other adapters, use retained references for records). A declared path does not confer ownership of every hunk; stop before staging if ownership is ambiguous. Prepare its tree in a disposable detached worktree at the expected parent, including deletions and modes. Capture the target branch, candidate paths, and live index entries at those paths. A candidate path may have the parent's or candidate's index entry; any other staged entry blocks. Leave unrelated entries alone. Before dispatch, retain and read back the slice checkpoint with the scratch checkout locator, subject, slice, applicable review/acceptance/save/closure revisions, branch, parent, tree, paths, and captured entries.
2. **Verify the commit.** If the checkpoint already has a verified SHA, verify that object without dispatching another worker. Otherwise, require the checkpoint's detached scratch checkout. If its tip is still the expected parent, dispatch `b-commit` with the checkpoint and scratch checkout. If its tip has advanced, verify that candidate without invoking hooks again. In either case independently require the single parent, tree, and final message specified by the [scoped commit procedure](../../git-commit/SKILL.md#scoped-orchestration-commit); report mismatches while still detached. Retain and read back the verified SHA before promotion.
3. **Promote or detect promotion.** Keep the original checkout under the supervisor's exclusive control during promotion and reconciliation. Verify the checked-out branch. If its tip is the expected parent, require the review to still be current and the candidate paths' index entries to still match the capture. Advance the branch from the expected parent to the verified SHA with a compare-and-swap ref update. If its tip is already the verified SHA, continue to reconciliation only. Any other tip blocks.
4. **Reconcile.** Require each live index entry at a candidate path to match either its captured entry or the verified tree entry. If any differs from both, leave the index intact and report the conflicting paths. For entries that still differ from the tree, run `git --literal-pathspecs restore --staged --no-overlay --source=<verified-sha> -- <paths>` using only those paths. This removes committed deletions and leaves worktree bytes and unrelated staged entries intact. Skip the command when all entries match, including paths already absent from both the index and tree. Verify the result, then retain and read back checkpoint completion. Only after reconciliation may a later run start; the exact commit remains valid anywhere in reachable history.

## Verify before return

- The retained `review` revision reads back and its fingerprint still matches the slice.
- In-plan issues are gone, or the run is blocked at a reconstructed cap.
- The save evidence the save skill names was re-read.
- Acceptance and phase status were finalized per the finalize effect, with closure verified on a final plan-backed run.
- `git` shows the new commit as the current tip with the prepared parent and tree, and the retained checkpoint confirms live-index reconciliation.
- Return the commit SHA, retained revision ids, artifact paths, out-of-plan findings, and any blocker.

A subagent summary is not evidence. A blocked run does not commit.
