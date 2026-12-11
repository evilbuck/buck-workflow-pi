# Run

You are the run worker for one slice. Load this file and the run machine in [`stage-map.md`](stage-map.md). Do not load `SKILL.md`. Do not sequence other phases.

The brief names the subject, the slice, a start-stage hint, whether this is the final run, and the caps with their reconstructed counts. The hint loses when evidence disagrees. Take the run machine's first true row. This file is the effect of those edges, not a second route.

## Effects

Dispatch one stage subagent at a time. Resolve every dispatch target through the stage map's resolution table and use its canonical stage brief in [`stage-map.md`](stage-map.md). You are not that stage's worker.

Stage workers implement only this slice. Review workers stay read-only except the review artifacts their skill writes. If source files changed under a review worker, reject the result and re-dispatch.

**Review retention effect.** When re-reviewing an interrupted repair, give the reviewer the exact iterate reference and findings from the recorded dispatch. Before retaining a pass, independently verify each disposition. Read the iterate artifact by its logical identity. If it is still the dispatched active revision, complete it using the repair effect below. Accept an already-verified completion only if `completed_from` matches the dispatched revision. If another active revision has replaced it, re-review that revision. Do not advance on a pass that leaves the interrupted findings unverified.

After every verdict, retain a `review` artifact through `workflow_state` and read back its exact revision. Record the subject, slice, cycle, baseline commit, implementation fingerprint, verdict, gate evidence, docs and how-to impact, out-of-plan findings, and the exact iterate revision and its `recommended_workflow` when there are in-plan issues. Verify the iterate revision and its route before using it. Independently recheck the cited gates and implementation. Missing or mismatched proof cannot advance the run.

Compute the implementation fingerprint from a sorted, unambiguous manifest of in-scope paths, Git modes, and object IDs for the current candidate. Include untracked additions and an explicit marker for tracked deletions. Use the Git mode that would be committed (including executable mode), hash a symlink's target text without following it, and use the commit ID for a gitlink. For regular files hash the bytes Git would stage for that path. A temporary index seeded from the review baseline and populated with only the selected implementation can supply these entries without writing to the live index. Exclude review artifacts and generated bookkeeping. Use the same recipe before and after review and on resume.

**Repair effect.** Before dispatch, retain the failing review revision, typed iterate reference, and in-plan findings. Pass them to the repair worker. Once the findings are verified, require a completed iterate revision with `completed_from` equal to the dispatched revision ID. If the worker does not own this write, apply it through `workflow_state`, conditioned on the dispatched revision. Preserve findings and metadata, set `status: completed` and `completed_from`, set `completed` and `updated` to the completion date, and read back the resulting revision. Then re-review the current candidate.

**Finalize effect.** Read the canonical acceptance result. Set an unphased plan to `status: completed` only for a non-empty, fully verified checklist; never check a box on the builder's behalf. Finalize phase status before the phase's commit. Save. On a final plan-backed run, inspect the lifecycle and run `close-verified` if closure is pending, then reinspect and require `effectiveState: completed`, `verifiedClosed: true`, and an empty blocker list before preparing the commit — a saved artifact is not closure proof:

```bash
bun skills/_shared/scripts/subject-lifecycle.ts inspect --subject .context/<folder> --json
bun skills/_shared/scripts/subject-lifecycle.ts close-verified --subject .context/<folder> --json
```

Pass the `.context/<folder>` path; a bare folder name does not resolve. Do not edit the subject index yourself. Intermediate phases leave the subject open; quick-fix runs have no closeout edge. Return actual blockers, never a successful completion with a blocker list.

**Retire an unpublished checkpoint.** When the stage map returns to review, verify the checkpoint and recheck that its target branch still points at the expected parent. Conditionally retain and read back a retired checkpoint revision with the reason. Preserve the scratch checkout and any candidate SHA for recovery; leave the target branch and live index untouched. Re-review, then require save and any closure evidence for the new candidate. A retired checkpoint cannot authorize promotion or completion. A moved branch or unverifiable checkpoint blocks; an already-promoted checkpoint resumes reconciliation instead.

**Record a commit failure.** While the target branch is still at the expected parent, conditionally write and read back a checkpoint revision marking the candidate rejected. Record the failed check, its location (scratch or live repository), and any candidate SHA as rejected evidence, never as a verified SHA. A local fetch may have copied objects but does not publish the candidate. Leave the target ref and index unchanged.

For a scratch tree mismatch only, compare the candidate with the prepared tree. Apply attributable, intended, in-scope hook changes only where the working files still match the reviewed bytes. Leave staging alone, then return to `enter` so the stale fingerprint routes to review. Otherwise block with the failed check. Once the operator has corrected the failure and requested retry, retire the failed unpublished checkpoint and re-review before preparing a replacement. After promotion, a verification failure blocks reconciliation instead of retiring the checkpoint.

**Commit effect.** Every entry to `commit` uses this effect. Look up the exact slice's unfinished, non-retired checkpoint. Treat a checkpoint that cannot be verified as a blocker, not permission to create another.

1. **Reuse or prepare.** Verify retained acceptance, save, and any required closure evidence. With an unfinished checkpoint, reuse its scratch checkout and captured tree and paths; skip to step 2. Otherwise, select the exact attributable source and required repo-projected records (on other adapters, use retained references). Stop before staging if ownership is ambiguous. Prepare the candidate tree, including deletions and modes, in a detached disposable worktree at the expected parent. If normal hooks require a named branch, use a separate local scratch repository with the target-named branch at that parent and reproduce the normal hook configuration there. Never check out or advance the live target ref for scratch work. Retain and read back the checkpoint with this checkout identity and mode, evidence revisions, expected parent and tree, and candidate paths and captured live index entries. A live candidate path may have the parent's or candidate's index entry; any other staged entry blocks. Leave unrelated entries alone.
2. **Verify the commit.** Reuse the checkpoint's verified SHA if present and recheck it in the live object store. Otherwise verify the scratch checkout identity and mode. Dispatch `b-commit` only when the scratch tip is the expected parent; verify any existing candidate without repeating hooks. Verify the candidate's single parent, exact tree, and final message against the [scoped commit procedure](../../git-commit/SKILL.md#scoped-orchestration-commit).
   - **Failure:** a failed scratch check, import, or live check terminates this attempt. Use the commit-failure effect above; never continue to step 3. A rejected scratch candidate is not imported.
   - **Success:** import the scratch object if necessary (local fetch with no branch destination and no tags), then verify the same parent, tree, and message in the live repository. Only after live verification passes, retain and read back the verified SHA and proceed to step 3. A failure after import takes the failure path, even if the object is already in the live repository.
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
