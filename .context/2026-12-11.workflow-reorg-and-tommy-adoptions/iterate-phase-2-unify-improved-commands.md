---
status: completed
date: 2026-12-11
updated: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
completed: 2026-12-11
addresses: phase-2-unify-improved-commands.md
from_review: review-phase-2-cycle-2.md
---
# Phase 2 iteration

## Critical Issues

### 1. Plain `/b-pr` crosses the former no-push boundary
- **File**: `extensions/b-pr-improved/index.ts`, `skills/b-pr/SKILL.md`, Codex mirror.
- **Problem**: canonical invocation now implicitly publishes a branch and can lease-force-update it after rebase; `gh pr create` without an explicit head can offer to push or fork.
- **Fix**: the supervisor decided to preserve canonical no-push by default. Require published current head before creation. Add explicit `--push` without relaxing the existing lease/rebase guard; use explicit `--head` in both paths. Clear actionable failure when the head is missing, ahead, or cannot be verified. No push or gh mutation against any real remote in this run.

### 2. First-base retry drops operator intent
- **File**: `extensions/b-pr-improved/index.ts`.
- **Problem**: the printed retry drops preview, draft, model, cache bypass and push policy.
- **Fix**: preserve all valid options in the generated first-base retry, including preview and the new explicit push opt-in. Prove on real Pi/OMP dry runs.

### 3. Preview may write Git remote metadata
- **File**: `skills/b-pr/scripts/pr-preflight.ts`, bundled mirror.
- **Problem**: preflight unconditionally fetches and can write refs and `FETCH_HEAD`, even with `--dry-run`.
- **Fix**: use local refs without fetching or persisting state on preview, including `--push --dry-run`; prove it with an isolated fixture whose remote is newer.

### 4. Input routing exceeds the required complexity threshold
- **File**: `extensions/interactive-model-switch.ts`.
- **Problem**: callback CCN 12 exceeds 10, causing required guardrail failure.
- **Fix**: separate the pure input-to-routed-skill decision from the host callback; preserve bare checkpoint handling and explicit skill model routing. No gate changes.

### 5. Keep configured fork-to-upstream PRs safe and compatible
- **File**: `skills/b-pr/scripts/pr-publication.ts`, preflight, runtime, portable skill and Codex mirrors.
- **Problem**: the new helper rejects an explicitly configured upstream (`GH_REPO` or `gh repo set-default`), and runtime has already rebased and cached a base when it notices. Git transport refs also cannot prove the selected GitHub API repository has the exact head. Pinned evidence: review cycle 2 revision `8f011702-4361-4de1-8c3b-e7b5c0bf85d8`.
- **Fix**: resolve configured base repository + origin head repository before mutating preflight. Preserve an explicitly configured valid fork/upstream flow with published head and explicit gh repo and `owner:branch`; fail closed early for an unknown/mismatched target. Verify exact current head via authenticated *read-only* GitHub API lookup in the intended head repo before creation, not Git transport alone. Validate fork/base identity; validate opt-in push destination and reject ambiguous transport before writing, retaining the existing rebase/lease condition. Tests only offline stubs/local fixtures.

### 6. Redact subprocess failure details
- **File**: `extensions/b-pr-improved/index.ts` and directly affected shared helper/portable error paths.
- **Problem**: raw Git and gh output can display credential URLs, demonstrated with an isolated fake pre-push hook.
- **Fix**: use bounded safe operator diagnostics, not verbatim stderr/stdout. Test the report with synthetic credential text only.

### 7. Test callback exceeds the required complexity threshold
- **File**: `extensions/b-pr-improved/__tests__/wire.test.ts` input table callback.
- **Problem**: actual durable gate emits CCN 13; threshold is 10.
- **Fix**: factor fixture setup/assertions, preserve negative tests and add an exact published no-flag case. No baseline or gate changes.

## Recommended Workflow

`/b-build-hard` — target isolation, side-effect authority and compatibility require careful remediation across preflight, extension and portable script. Then fresh independent `/b-review`. Review one and two, plus the retained no-default-push decision, remain the source of scope.

## Resolution

Independent cycle 3 review `b7b55db6-405e-4628-ba03-c84ca0ab2cd0` found no open in-plan defects. Its implementation hashed `8b0da805f060c7ef0a549c8cea0d6b137e53e8d78ec6ec76e11b9e8f0c159809`; the subsequent delta is limited to the six reviewed-documentation paths. No guardrail or baseline was weakened. Phase acceptance and commit remain separate gates.
