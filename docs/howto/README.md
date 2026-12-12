# How-to guides

Everyday tasks this project is set up for. Each how-to is numbered
steps, then **Eat** — the check that it worked.

## Installation

1. [Install optional skills](install-optional-skills.md)

## OMP commands

1. [Run the /code-review command](run-code-review.md)
2. [Configure and activate a Buck model profile](configure-buck-model-profiles.md)
3. [Prune retained /code-review runtime](prune-code-review-runtime.md)
4. [Inspect project token use](inspect-project-token-use.md)
5. [Recall project memories](recall-project-memories.md)
6. [Turn automatic memory capture off](toggle-turn-memory.md)
7. [Create a pull request with /b-pr](create-pull-request.md)

## Review and handoff

1. [Run a portable code review with a chosen lens](run-portable-code-review.md)
2. [Turn PR feedback into a plan](plan-from-pr-feedback.md)
3. [Hand off an approved plan as a tracker issue](hand-off-a-tracker-issue.md)
4. [Select a connector for a checkout](select-a-connector.md)

## Durable workflow state

1. [Read a workflow artifact by token](read-workflow-artifact-by-token.md)
2. [Install Bubblewrap for restricted stages](install-bubblewrap-for-restricted-stages.md)
3. [Restore auto-fix evidence](restore-auto-fix-evidence.md)
4. [Restore pinned PR evidence](restore-pinned-pr-evidence.md)
5. [Enable checkpoint publication](enable-checkpoint-publication.md)
6. [Inspect sealed checkpoints](inspect-sealed-checkpoints.md)
7. [Map a rewritten checkpoint](map-rewritten-checkpoint.md)
8. [Revoke a checkpoint mapping](revoke-checkpoint-mapping.md)
9. [Resolve a publication conflict](resolve-publication-conflict.md)
10. [Export an orphan scope](export-orphan-scope.md)
11. [Rebind an orphan scope](rebind-orphan-scope.md)

## Storage configuration and recovery

1. [Configure a storage backend](configure-storage-backend.md)
2. [Export a storage snapshot](export-storage-snapshot.md)
3. [Import a storage snapshot](import-storage-snapshot.md)
4. [Switch storage backend](switch-storage-backend.md)
5. [Resume a storage cutover](resume-storage-cutover.md)
6. [Roll back a storage cutover](rollback-storage-cutover.md)
7. [Quarantine legacy memory](quarantine-legacy-memory.md)

## Git housekeeping

1. [Inspect local Git cleanup candidates](inspect-git-cleanup-candidates.md)
2. [Clean up landed local Git work](clean-up-landed-git-work.md)

## Why

- [Local-only isolated code-review loop](../adr/0001-local-only-isolated-code-review-loop.md)
- [Observably invoked happy-path loop](../adr/0002-observably-invoked-happy-path-loop.md)
- [Checkpoint trusts durable artifacts](../adr/0003-checkpoint-trusts-durable-artifacts.md)
- [Model access uses workflow_state](../adr/0004-workflow-state-trusted-access.md)
- [Publication is a versioned integration view](../adr/0005-versioned-integration-view.md)
- [Backend cutover is an offline verified switch](../adr/0006-offline-verified-storage-cutover.md)

## Artifact store

1. [Use an external artifact store](use-external-artifact-store.md)
