# Turn PR feedback into a plan without changing Git or the tracker

Group existing review feedback into a Buck plan without switching or creating a worktree, changing source or Git state, replying to reviews, resolving threads, or filing issues.

## Steps

1. In OMP chat, run `/skill:fix-pr owner/repo#42 --plan-only` with your PR reference, or supply an exhaustive offline inventory. Do not combine `--plan-only` with `--issues-only`, `--dry-run`, or `--max-loop`. Other harnesses can load the [fix-pr skill](../../skills/fix-pr/SKILL.md) with the same arguments.
2. Check the pinned PR head and the proposed groups of actionable comments and questions. Require counts, source links, and redacted paraphrases from one exhaustive inventory; a PR preview is not enough. Flag disagreements or missing decisions before approving.
3. Confirm the groups to retain, or explicitly approve a no-follow-up result. Stop at the plan or disposition record; this invocation does not implement anything.
4. **Eat:** open the exact retained revisions for `plan-pr-solutions.md` and its redacted `comment-<N>.md` attachments. The plan names the pinned head and approved groups, with source links and any unresolved questions. If you approved zero follow-up, check the retained dispositions instead; there is no work plan for that outcome.

Rerunning for the same subject updates the plan in place and preserves comment numbers by source and ID. See the [plan-only procedure](../../skills/fix-pr/references/plan-from-feedback.md).
