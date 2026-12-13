---
status: completed
date: 2026-12-11
updated: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [review, iteration, manifest, codex]
informs: []
addresses: plan-workflow-reorg-and-tommy-adoptions.md
completed: 2026-12-11
from_review: b-review
---

# Iteration: Phase 4 manifest and extras installer, cycle 2

## Source
- Reviewed after: `/b-iterate`; Phase: `phase-4-manifest-and-extras-installer.md`, revision `b305be1e-49ac-45be-8ac0-57be98f1db77`, relative to parent `4a309697555f9e3b4ba90aeefc1a5c41620ec818`.
- Cycle 1 retained review `e451c5e4-dc24-4613-a7d7-54ac7b0c2ecc`; completed iterate `bda33444-9f3b-42dd-9ad9-fff23ff820ac`. Preserve them. Reviewed manifest/test blobs `8175c2da7949e7c17b87491ea83f588c102cf88b` / `8514db6299f6e3111a34a2d7a8adb1bcdf905c03` and installer blob `cca2ebf803bb9a43c9e63dc67e4e8882d3a38595`.

## Critical Issues

### 1. The new manifest omits active `b-review` dependency edges
- **File**: `skills/manifest.json:37`; source contract `skills/b-review/SKILL.md:64-74`; validator `scripts/manifest.test.ts:123-131`.
- **Problem**: The standard `b-review` standards pass requires the guides in `skills/code-review/references/` and a diff-scoped subset of the `code-smells` catalog. Neither `code-review` nor `code-smells` is in `b-review.uses`. These are inputs to the current review, not recommendations for later work. Both focused taxonomy/dependency tests pass with the edges missing because the dependency check only visits Markdown links in the form `](../<id>/...)`. The three example edges named in cycle 1 are now present; the incomplete new catalog is still in plan scope.
- **Proposed fix**: Declare these two direct dependencies; reconcile other direct load/apply/resource inputs without counting downstream recommendations. Exercise the identified contract with a focused discriminator that fails if either required edge is removed; do not try to parse arbitrary prose or widen Codex's curated skill selection. Confirm the focused test is green on the corrected tree and red for each missing edge.

### 2. Codex portable-asset parity accepts stale files after removal from canonical skills
- **File**: `scripts/manifest.test.ts:87-106,164-172`.
- **Problem**: `checkCodexAssets` walks the canonical tree only. It rejects a removed bundled `code-review/references/release.md` (the cycle-1 repro is fixed), but never visits a file present only in a bundled canonical-copy directory. In a temporary copy, adding `plugins/buck-workflow/skills/code-review/references/removed-lens.md` with no matching canonical file leaves `bun --bun vitest run scripts/manifest.test.ts -t 'matches the intentional Codex subset'` green (1 passed). The phase explicitly requires a failing test for an out-of-sync bundle; deleting an ordinary runtime asset from canonical sources can leave it silently shipped.
- **Proposed fix**: Compare portable-asset membership in both directions within the manifest's existing canonical-copy selection, using the existing exclusion policy and preserving plugin-only aliases and pre-existing bundled storage/runtime exceptions. Demonstrate that both a missing required asset and an unexpected bundled asset fail. Keep the renderer copy at the exact canonical bytes already observed.

## Focused verification
- Bun 1.4.5: six targeted installer CLI cases passed with temporary HOME/targets: default/opt-in preview, link preservation, missing destination, wrong target, repeated repair, missing/non-file payload, manifest missing, bootstrap-only, and supported collision behavior. Original bad prompt prefix and deleted bundled release lens now fail for the expected paths. Focused registration and inventory tests passed. Renderer `cmp` matches; scoped Lizard printed no violations. Full named suites, guardrails and final installer checks remain supervisor-owned.
- Documentation and how-to impact (non-blocking in review): document flat discovery and the editable taxonomy in `AGENTS.md` and `README.md`; add the opt-in preview/install/verify procedure and its harness coverage. No docs or implementation changes in this review.

## Cycle 2 completion evidence

- Verified parent `4a309697555f9e3b4ba90aeefc1a5c41620ec818` and the reviewed manifest/test/installer blobs at entry.
- Declared `b-review` standards guides/catalog dependencies and `code-smells`’ conditional `b-blueprint` rendering step. Six independent edge-removal mutants failed on the intended edge in scratch.
- Codex parity uses the same portable-file filter on both trees. In scratch, a missing bundle `release.md` and an unexpected `removed-lens.md` each failed by exact path; excluded files passed. `rg --files` and tracked inventories showed no extras in canonical-copy directories at entry. Curated aliases, storage/runtime exceptions, and canonical renderer bytes were preserved.
- Bun 1.4.5 `bun --bun vitest run scripts/manifest.test.ts scripts/codex-plugin.test.ts`: 19 passed. Scoped strict TypeScript, Lizard, and renderer `cmp` passed. Whole-project gates remain supervisor-owned.

## Recommended Workflow
Run `/b-iterate` on these two items and re-review the exact Phase 4 slice.