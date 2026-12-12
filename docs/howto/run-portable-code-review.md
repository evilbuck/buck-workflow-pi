# Run a portable code review with a chosen lens

Review a diff or PR without running the local Reviewer/Fixer loop. The portable review does not edit product code, commit, or push.

## Steps

1. In Pi/OMP, run one of these in agent chat. Substitute your path, PR, or range:
   - `/skill:code-review --mode=universal extensions/` — constructive review of a local diff or path, a patch, or one PR.
   - `/skill:code-review --mode=adversarial owner/repo#42` — challenge the claims of exactly one PR.
   - `/skill:code-review --mode=release BASE..HEAD` — review a local range or release PR and trace findings to their originating PRs where possible.
   - `/skill:code-review --mode=simplicity BASE..HEAD` — run the read-only Challenger vs. Defender vs. Judge simplicity court (burden of proof on complexity; cuts mechanisms, never requirements). Use standalone `/review-simplicity --apply <target>` to implement Judge rulings.
2. For an adversarial review, choose **Local** (report only) or **Post** before work starts; there is no default. Choose **Local** for offline evidence. For a universal PR review, request a local report unless you intend to authorize posting. Release and simplicity never post.
3. If you want to post, explicitly authorize the review for that PR. Require a dry-run with no diagnostics against the original live capture before one atomic review on the pinned head. [Restored evidence](restore-pinned-pr-evidence.md) is for inspection only, not submission.
4. **Eat:** open the exact retained report revision(s). Check the selected lens, reviewed target and pin or range, findings, and posting status. A posted review has a returned GitHub review URL; a dry-run does not.

With the Pi/OMP extension loaded, bare [`/code-review`](run-code-review.md) runs the wired local loop and does not accept portable lens flags. Without the extension, the `/code-review` prompt loads the portable skill; its default lens is `release`. See the [portable review procedure](../../skills/code-review/SKILL.md).
