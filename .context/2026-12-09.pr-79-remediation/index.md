---
status: active
lifecycle_schema: 1
lifecycle_revision: 2
lifecycle_last_transition: activate
date: 2026-12-09
subject: 2026-12-09.pr-79-remediation
topics: [b-proof-of-done, b-build, b-review, bundle-parity, pr-79, turn-memory]
memory: [pr-79-remediation-2026-12-09.md]
---

# PR #79 remediation — Phase 1 skill text consistency

## User Goal

PR #79 merges with the proof-of-done skill binding every agent that loads it, and with no known lost-update or stuck-lock path in the storage code it ships.

## What shipped

- Phase 1 of the PR #79 remediation (Markdown only): the `b-proof-of-done` skill now names a failed required gate with an authorized fix under **Still actionable**, and the **Proven** route records an explicit user override — the receipt shows that gate as failed and overridden and never as passed.

## Verification

- AC-1: read-back of `skills/b-proof-of-done/SKILL.md:57-59,63` — both routes carry the new cases and the never-a-pass sentence survives at `:81`.

## Related

Memory: `.context/memory/pr-79-remediation-2026-12-09.md`
