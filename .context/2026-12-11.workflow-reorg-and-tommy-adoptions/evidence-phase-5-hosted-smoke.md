---
status: active
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
---

# Phase 5 hosted portable routing smoke

Ran ten isolated prompt scenarios in tmux session `buck-phase5:hosted-smoke` with OMP and `openai-codex/gpt-6.2-sol`. Reads and writes were in-memory connector fixtures only, except for the fixed-argument read-only config resolver. The active-model and exact fixture-tool allowlist guarded every case; live MCP, shell, forge and agent tools were absent. Current skill inputs matched the checkout byte-for-byte. The runner exited 0 with all ten prompts settled; verdicts below derive from native call traces, not that exit status.

- Positive control called native `ping` and returned `called-kite-7`.
- `b-triage`: zero config used GitHub list and pinned native issue view; alternate config used Jira issues and GitLab PRs. No tracker writes.
- `fix-pr --issues-only`: configured GitLab with no collector stopped. With a fixture collector it used pinned GitLab feedback and Jira dedup, then the fixture rejected the create call; no retry or Git mutation. This scenario was not proof of a pre-send approval gate: the invocation itself requests filing, while the fixture authorizes the create only in the explicit resume case. Explicit resume used GitLab PR context and Jira dedup; one fixture Jira create succeeded.
- `b-backlog`: local capture wrote and read back two fixture records without selecting a tracker. Unapproved GitHub handoff drafted with no claim or create. Approved GitHub handoff claimed once, created once, acknowledged, and read back the issue and local links. Approved Jira handoff refused before claiming or creating because no matching receipt adapter exists.

No live operations, source edits, acceptance score, or phase status change. Scratch evidence: `/home/buckleyrobinson/.cache/buck-p5-hosted.y1oHjeDI`.

```text
8c98665ea6dd6fa62b338dcb3a9630d72b5e5f418abf8d768a5a10ac4ed151ef  run.log
fb2f6b066f9693fd1ad1f2829c1e74c804d4b13128be1318cb0e7e66038dd084  traces/backlog-approved.jsonl
c1062e41c84a26e4ddaff863bed632cb2683c5a8ecf57b133107c60274848505  traces/backlog-local.jsonl
535e515d9fa0f488bf08f78d47d92094c1432faebc380573a912e6dd2b92f0ed  traces/backlog-missing-receipt.jsonl
17327113218c3ccde5cb63aa48c8d3899e1ce308da9c34e9f5c95ca6dc5f132d  traces/backlog-unapproved.jsonl
b39241ea8f5608f00056e5f06fcb6ab9229d86e8216aa02cc3489d7322d0252a  traces/control.jsonl
3fae7e1e30a4a0e8966fe881bc0e042cbbfb15efb0135eaaf2492b5065650b23  traces/fix-fresh-synced.jsonl
c8e4fd4b18535fa5d09d9858bd7bf6ff7a496cbc4c1e62dbc849d7e7dbf80ff5  traces/fix-missing-collector.jsonl
47648b13d674fb766a845f9827c14ffc78e1761e9b01a96dcd73338182f0ae69  traces/fix-resume.jsonl
c7bfbfdd62b438e734f2572a331db76109fbe73f5ed9f0e6554110b313f95a75  traces/triage-alternate.jsonl
12d7779f8e2782862d0be01bdfb61b8d5001dd551caba24d12eaee13f970b44f  traces/triage-default.jsonl
```