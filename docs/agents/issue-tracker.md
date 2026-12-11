# Issue Tracker

Tracker: **GitHub Issues** on `evilbuck/buck-workflow-pi`.

## Addressing issues

- CLI: `gh issue view|create|comment|close <N>` (add `--repo evilbuck/buck-workflow-pi` when running out-of-tree).
- Internal references: `issue://<N>` — e.g. `read issue://<N>` to confirm body, labels, and open state.
- Auth required: `gh auth status` must pass before any issue operation.

## Repo conventions

- Every handoff/tracking issue identifies a reachable **branch or commit** and links shareable supporting artifacts (plan, research, memory, presentation) so another agent can start cold.
- Follow [`/b-backlog --issue`](../../skills/b-backlog/references/tracker-handoff.md) for draft, registration, authorized publication and link-back.
- Verify after creating: `read issue://<N>` shows the expected body, labels, and open state.

## Labels

Triage/category vocabulary lives in `triage-labels.md` (same directory). Inspect repo labels (`gh label list`) before applying any of them — existence is not guaranteed.
