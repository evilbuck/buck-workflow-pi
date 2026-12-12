---
name: b-backlog
description: Track deferred work as a local Buck backlog item, or turn an approved plan into an AFK-ready external tracker issue. Use --local (default) for parking work and --issue for external handoff.
triggers:
  - /b-backlog
  - add to backlog
  - backlog this
  - create backlog item
  - track this as backlog
---

# b-backlog: Track work locally or hand it to a tracker

Read a description, review finding, or existing plan/spec and related artifacts. Choose one target before writing:

| Target | Outcome |
|---|---|
| `--local` (default) | Write one backlog item and register it in `todo.md` using the procedure below. No tracker reads/writes, commits or pushes. |
| `--issue` | Follow [External issue handoff](references/tracker-handoff.md) for an approved plan/spec, using the configured [issue tracker](../_shared/connectors/issue-tracker.md). Retain the local item as well; external issue creation and any required push require explicit authorization. |

Reject conflicting target flags. An unambiguous request to file externally selects `--issue`; otherwise use the local default. Work happening now does not belong in the backlog; unclear work belongs in `b-brainstorm` or `b-plan` first. Architecture discussion belongs in `b-arch-qa`; memory of completed work is `b-save`.

Use the configured [workflow adapter](../_shared/workflow-state-access.md), never SQL or a second file store. One item is `{ subjectId: "backlog", kind: "backlog", logicalName: "items/<slug>.md" }`; the queue is the same subject/kind with `logicalName: "todo.md"`. In repo-files these project into `.context/backlog/`. Read visible related artifacts to propose `related:` links. Neither route edits application code.

## Approved Item Schema

### Frontmatter (required)

```yaml
---
title: <Human-readable title, imperative or noun phrase>
status: active
priority: high | medium | low
created: YYYY-MM-DD
updated: YYYY-MM-DD
completed: null
related:
  - <repo-root-relative paths to plans, specs, memory files, subjects, skills>
---
```

Enums: `priority ∈ {high, medium, low}`, `status ∈ {active, completed}`. A new item is always `status: active` with `completed: null`.

### Body (minimal approved shape)

The body has two required elements and nothing else is mandated:

1. **H1 title** — matches or restates the frontmatter title
2. **Acceptance criteria** — a bulleted checklist of observable outcomes

The subagent MAY add sections (Problem, Desired outcome, Out of scope, Notes, Follow-ups) when they would materially help a future agent or the user understand the item. It MUST NOT pad with boilerplate. Default to shorter.

Example minimal item:

```markdown
---
title: Add retry budget to HTTP client
status: active
priority: medium
created: 2026-07-06
updated: 2026-07-06
completed: null
related:
  - .context/backlog/items/http-client-refactor.md
---

# Add retry budget to HTTP client

## Acceptance criteria

- [ ] Retry logic caps aggregate retries per request at a configurable budget
- [ ] Budget exhaustion surfaces as a distinct error, not an infinite loop
- [ ] Unit tests cover budget exhaustion and normal retry paths
- [ ] Document the budget knob in the HTTP client README section
```

### Slug rules

- Kebab-case, short, descriptive
- Derived from the title; drop articles and filler
- Must be unique within `.context/backlog/items/` — if a collision exists, append a disambiguator (e.g. `-2`, or the distinguishing noun)

## Local capture and registration (both targets)

1. Read the queue and proposed item by logical reference. Ask one question only if the work would otherwise be untrackable. A missing adapter row is not proof that its repo-files projection is absent: in repo-files mode check `.context/backlog/todo.md`, the legacy `.context/backlog.md` if the canonical queue is absent, and the proposed `.context/backlog/items/<slug>.md` before any capture write. Never use checkout files as a fallback on another adapter.
2. If a canonical queue or same-name item exists but is not retained, adopt it first: `write` its **exact bytes** using `bytesBase64` and `expectedRevision: null`, then read back and reconcile the result. Repo-files refuses to replace differing projection bytes; if adoption races, reread the winner rather than retrying a blind create. If only `.context/backlog.md` exists, stop before capture and have the operator migrate the flat queue with its links intact; do not start a second empty queue. A truly new project can use `expectedRevision: null` to create the queue.
3. Reuse a verified existing item for the same outcome (including a retry after partial registration); otherwise disambiguate the slug. Draft and retain only a new item with `expectedRevision: null`; read that exact revision. If another writer has claimed it, compare the retained scope before deciding to reuse or disambiguate. Never update someone else's item to make a retry fit.
4. Append one `- [ ] [<Title>](items/<slug>.md)` to the current queue, preserving its contents, only when that exact item link is missing. Use `correct` with the queue token, its exact `predecessorRevision`, and `register-backlog:<slug>:<predecessorRevision>` as the idempotency key; for a new queue only, use null-CAS `write`. On stale CAS, reread and reapply only the missing link. A lost result retries the same correction or reads the link back; never append it twice.
5. Read back the exact queue revision and confirm the link resolves to the item. Report both refs/revisions, priority and related links following `b-proof-of-done`. If either write/readback fails, name the partial state; do not claim it is registered.

The local route stops there; the external route returns through the tracker procedure above.

## Output

```
Backlog item: <artifact ref and revision; projection path if applicable>
Registered in: <queue artifact ref and revision>
Priority: <high|medium|low>
Related: <comma-separated list, or "none identified">
```

## Recommended Next Steps

- `/b-plan` — when the item is ready to be worked and needs a bounded plan
- `/b-brainstorm` — when the item is still vague and needs scoping before planning
- Nothing — when the item is intentionally parked for a future session

