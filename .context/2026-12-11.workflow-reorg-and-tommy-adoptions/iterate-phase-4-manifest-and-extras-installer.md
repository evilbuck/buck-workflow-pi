---
status: completed
date: 2026-12-11
updated: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
topics: [review, iteration, manifest, installer]
informs: []
addresses: plan-workflow-reorg-and-tommy-adoptions.md
completed: 2026-12-11
from_review: b-review
---

# Iteration: Phase 4 manifest and extras installer

## Source
- Reviewed after: `/b-build`; branch `t3/workflow-reorg-tommy-adoptions`, parent `4a309697555f9e3b4ba90aeefc1a5c41620ec818`, scoped seven-file worktree delta.
- Phase: `phase-4-manifest-and-extras-installer.md`; plan: `plan-workflow-reorg-and-tommy-adoptions.md`.
- Bun 1.4.5 focused Vitest: 5 files / 120 tests passed. Full suite and guardrails are supervisor-owned. Mutation and installer defect probes ran in temporary copies with no changes to checkout sources.

## Critical Issues

### 1. Broken prompt paths can pass manifest parity
- **File**: `scripts/manifest.test.ts:53-72`
- **Problem**: The unanchored match drops a path prefix and resolves only the recognized suffix. In a temporary copy change `prompts/b-build.md` from `skills/b-build/SKILL.md` to `typo/skills/b-build/SKILL.md`. The focused prompt parity test exits 0 though the only fallback path is nonexistent. This misses a specifically required discriminator; an unknown skill ID and a misdirected command symlink correctly fail.
- **Proposed fix**: Extract complete path tokens for declared skill references, resolve the complete path using the existing repo-relative or prompt-relative conventions, and reject unresolvable or non-canonical targets. Preserve valid aliases, repeated mentions, and extension overlays. Demonstrate that the bad-prefix mutation fails.

### 2. Codex parity ignores assets required by the copied entrypoints
- **File**: `scripts/manifest.test.ts:120-134`
- **Problem**: The check compares directory names and `SKILL.md` only. Removing `plugins/buck-workflow/skills/code-review/references/release.md` in a temporary copy passes the Codex manifest check even though the bundled entrypoint advertises and links to the missing release lens. Changing the entrypoint itself correctly fails. Phase 4 explicitly requires the parity gate to catch an out-of-sync bundle.
- **Proposed fix**: Check shipped portable runtime assets referenced by curated skills as well as entrypoints; keep the same curated skill IDs and alias exceptions. Reuse established bundle sync boundaries; do not infer that every canonical skill, test or development-only file must be shipped. Demonstrate that deleting the release lens fails.

### 3. Opt-in verification passes when its expected source payload is missing
- **File**: `scripts/install.ts:517-574,698-749`
- **Problem**: Install and verify enumerate the same surviving extras source paths. After a successful isolated `--extras` install, removing the source `extras/prompts/product-tour.md` leaves the installed command dangling but `--verify --extras` exits 0 and prints `OK`. Removing `extras/skills/product-tour/SKILL.md` while leaving its directory also exits 0. The exact-target check never sees an undiscovered command or validates a skill entrypoint. The failure hint also recommends a plain reinstall, which does not repair an extra.
- **Proposed fix**: Validate expected opt-in payloads on the selected supported surfaces independently of what survived in the source tree; the manifest already enumerates the shipped extras and prompt. Treat missing declared sources/entrypoints as opt-in failures without touching target links; preserve compatibility for default mode and bootstrap-only harnesses. Verify the missing-source, missing-destination, same-checkout wrong-target and healthy-rerun cases. Give an opt-in recovery command on opt-in failures.

## Warnings

### 4. Manifest omits direct uses edges called by registered skills
- **File**: `skills/manifest.json:6,10,14,15`
- **Problem**: For example, `b-capture` runs `_shared` subject resolution and lifecycle (`skills/b-capture/SKILL.md:54-58`) but declares no edge. `b-docs` requires the `b-grill` context-format file (`skills/b-docs/SKILL.md:138-140`), and `b-backlog` explicitly applies `b-proof-of-done` (`skills/b-backlog/SKILL.md:83-89`) without declaring either edge. The validator checks whether listed edges resolve, not whether active dependencies are listed.
- **Suggested approach**: Reconcile direct required or conditional skill/partial use against source, starting with these examples; exclude recommendations about subsequent work and incidental prose. Keep the schema small.

## Recommended Workflow

Run `/b-iterate` on these findings, then re-review the exact Phase 4 file. No phase state, docs, save or commit actions are part of this review stage.
