---
date: 2026-12-11
domains: [tooling, testing, installation]
topics: [workflow-reorg, skill-catalog, manifest-parity, extras, multi-harness]
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
artifacts: [phase-4-manifest-and-extras-installer.md, plan-workflow-reorg-and-tommy-adoptions-phases.md, acceptance-phase-4.json, review-phase-4-final.md, iterate-phase-4-manifest-and-extras-installer.md, iterate-phase-4-cycle-2.md]
related: [workflow-reorg-phase-3-2026-12-11.md]
priority: high
status: completed
---

# Workflow reorganization Phase 4: two-tier catalog and opt-in extras

## Reusable decisions

- Keep harness discovery flat at `skills/<name>/SKILL.md`. `skills/manifest.json` describes three kinds (composite, atomic, supporting), stage, direct `uses`, prompt presence and connector expectations. Add or retire a skill in the inventory, its wrappers, and curated Codex copies together. Do not treat an intentionally plugin-only alias or a Pi/OMP wrapper overlay as a missing portable mirror.
- Maintain exact inventory and surface parity through `scripts/manifest.test.ts`, not an installer-side scan or inference about skill kind. Unknown skill directories, broken uses or prompt targets, wrong command symlinks, and missing or unexpected Codex files should fail the suite. The existing separately managed bundled storage files remain outside this cutover.
- Default installation excludes personal extras. Use `bun scripts/install.ts --extras` to opt in and `bun scripts/install.ts --verify --extras` for matching verification. The flag covers both extra skills and eligible prompts and ships the sources for packed installs. Default reruns do not prune previously opted-in links; verifying opt-in mode must report missing sources or links.

## Evidence

Parent `4a309697555f9e3b4ba90aeefc1a5c41620ec818`; final source fingerprint `3b3c36625b40822ed88887f19ba9bda08f7c012d7d07997c8648f8a66372a5a9`. [Completed Phase 4](../2026-12-11.workflow-reorg-and-tommy-adoptions/phase-4-manifest-and-extras-installer.md) `c620e9ad-ab10-4de7-9ae1-8af1d1ff39ab`, [acceptance](../2026-12-11.workflow-reorg-and-tommy-adoptions/acceptance-phase-4.json) `a18c0c8d-c0ea-4de7-bdf3-66e091852cbb`, and [final review](../2026-12-11.workflow-reorg-and-tommy-adoptions/review-phase-4-final.md) `5628f642-4d13-4eca-9146-a6992f94bed7` were read back. The [phased overview](../2026-12-11.workflow-reorg-and-tommy-adoptions/plan-workflow-reorg-and-tommy-adoptions-phases.md) lists Phase 4 complete and Phases 5–7 pending; its pre-save finalization revision was `31291209-c865-4ea9-a053-ebdb41ca069b`. This intermediate save did not change the parent plan or subject lifecycle.

On Bun 1.4.5, the final evidence records 48 core skills, two extras and 72 valid edges. Six independent negative mutations were rejected. Fresh and repeated default/opt-in installs and verify, missing extra source/link checks, and packed CLI install/verify passed in isolated HOME. The full test command passed (1,721 main Vitest, 62 bundled, 102 Bun-native, SQLite smoke); required guardrails passed (85% coverage vs. the unchanged 84% baseline; no new complexity violations).
