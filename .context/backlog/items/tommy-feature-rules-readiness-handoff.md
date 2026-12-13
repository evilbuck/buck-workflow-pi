---
title: Evaluate Tommy's Feature Rules, 10-Item Readiness & Product Handoff Hold Gate
status: active
priority: low
created: 2026-12-11
updated: 2026-12-11
completed: null
related:
  - .context/2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions.md
---

# Evaluate Tommy's Feature Rules, 10-Item Readiness & Product Handoff Hold Gate

## Context

From the comparison with `tommy-employ-product-skills` (item #5):
- `/create-feature-rules`: Top-down interview that quotes the user verbatim into `rules.md`, explicitly tags AI-filled gaps with undo costs in `calls.md`, and generates a plain-language test suite + 3–4 slices.
- `readiness-and-handoff.md`: 10-question checklist answered before coding and again at PR/handoff.
- `/product-handoff`: Branded PM sign-off page with a hold gate that refuses to post while required fields are blank (unless explicitly overridden with a visible gap banner).

## Open Question

Not yet clear how this stricter, PM-oriented readiness/hold-gate flow fits with Buck Workflow's looser, ad-hoc engineering style (where stages are optional and users jump straight into `/b-plan` or `/b-build`).

## Trigger to Pick Up

Revisit after the core workflow reorganization, Visual QA (`/b-walk-ui` + `/b-qa`), and voice filters (`/teach-me`, `/plain-english`) are in daily use — decide whether to adopt lightweight pieces (e.g., verbatim-quote rule tagging inside `b-grill`/`b-plan`, or an optional `--pm-handoff` template) without enforcing a rigid gate on ad-hoc tasks.
