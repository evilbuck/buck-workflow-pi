---
date: 2026-12-28
domains: [storage, performance]
topics: [workflow-state, repo-files, projection-import]
related: []
priority: medium
status: active
---
# Workflow-state projection performance

Repo-files projection discovery previously reloaded and rewrote a large manifest per artifact. Batch reconciliation under the existing store lock and snapshot-based page selection avoid repeated manifest loads while preserving immutable page reads. Focused storage and workflow tests: 129 passed. In this checkout, the CLI subject list completed in 1.1 seconds and search in 3.0 seconds; the already-loaded native workflow_state tool remained slow and requires the updated runtime to be loaded. Do not manually prune manifest revisions: receipts, checkpoints, corrections, and publication can reference historical revisions.
