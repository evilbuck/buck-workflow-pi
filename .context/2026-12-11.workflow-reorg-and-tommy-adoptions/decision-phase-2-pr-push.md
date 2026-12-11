---
status: active
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
updated: 2026-12-11
---

Phase 2 preserves canonical `/b-pr` behavior: no push by default, including via `gh`; additive `--push` opts into extension publishing under its existing lease rules. `--dry-run` remains read-only and first-use retry guidance preserves invocation flags. No actual push or PR is authorized by this decision.

Evidence: canonical portable skill at parent `1dc3b4d` surfaced a required push rather than executing it; deterministic extension at that parent pushed missing/ahead refs and allowed a lease-protected push after a rebase. The decision preserves the canonical command instead of importing that side effect silently.