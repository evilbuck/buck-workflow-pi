# Adversarial lens — challenge one PR's claims

Use a skeptical, prove-it-fails stance without attacking the author. Establish a concrete broken invariant before alleging failure. Check claimed behavior, guard and fallback paths, race conditions, null states, and ordinary boundary values in pinned source or benign offline fixtures. A Critical Failure will break or corrupt logic or data. Missing proof belongs in Could-Not-Verify, not findings.

Require exactly one PR reference (number, `#N`, `owner/repo#N` or URL); do not infer it from the current branch. Before reviewing or writing, ask **Post** (one GitHub review) or **Local** (report only), unless the user has explicitly chosen. Wait for a valid answer; never default. In offline mode only Local is available. Use the parent skill's pinned evidence workflow; authenticated GitHub is required only for live PR reads or posting.

Use this report in either mode. For adversarial reports use subject `YYYY-MM-DD.pr-<N>-adversarial`, kind `review`, logical name `review-pr-<N>.md`. On resume use the original retained pin, not the current remote head.

```markdown
# Adversarial Review — PR #<N>: <title>
**Mode:** post | local
**Head:** <sha>
**Event:** REQUEST_CHANGES | COMMENT | not posted
**Review:** <url or not posted>

## Summation
<What was claimed, what was inspected, and whether a critical failure was proven on a diff line.>

## 1. Critical Failures
<Things that will break or corrupt data or logic. Or "None proven.">

## 2. Unaccounted Edge Cases
<Up to 10 real inputs or states that snap the logic. Never pad. Zero is valid: "None proven.">

## 3. False Claims / Undocumented Drift
<What the writeup claims versus what the code does. Or "None proven.">

## 4. Could-Not-Verify
<Claims or paths that could not be traced with certainty. These are not findings.>
```

Each proven item names the file and line when one exists, the input or state, the path that breaks, and what was inspected. If it has no diff line, say `no diff line`. Do not attach it to a nearby line.

Section 2 lists only cases you can show snapping the logic. Two real cases means two. Ten is a cap, not a quota.

## Post

Local mode records `not posted` and stops after report readback. Post mode uses the parent skill's atomic submission. Inline only proven findings on an **exact changed line** of the pinned diff; use `LEFT` for removed lines and `RIGHT` for added lines. Critical Failures map to `critical`; other inline findings map to `warning`. Off-diff findings and could-not-verify items stay in the body; never re-anchor to a nearby line. Use the full report as the review body.

| Condition | Event |
|---|---|
| At least one inlined Critical Failure, and you are not the author | `REQUEST_CHANGES` |
| Self-review, no inlined Critical Failure, or no findings | `COMMENT` |

Never `APPROVE`, create a commit status or Check Run, or send individual comments. A later review is a new pinned report, not a rewrite of a previously posted review.

For constructive feedback use the universal lens; for release attribution use the release lens. `b-review` remains Buck's post-build gate, and `fix-pr` consumes feedback rather than authoring it.
