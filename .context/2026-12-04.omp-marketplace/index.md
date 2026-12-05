---
status: completed
date: 2026-12-04
subject: 2026-12-04.omp-marketplace
topics: [omp, marketplace, plugins, install, docs]
informs: [plan-omp-marketplace.md]
artifacts: [plan-omp-marketplace.md, review-omp-marketplace.md, orchestration.md]
lifecycle_schema: 1
lifecycle_revision: 1
lifecycle_last_transition: close-verified
---

# OMP marketplace publishing

Prepare `evilbuck/buck-workflow-pi` for OMP marketplace add/install and make
that path obvious in README and install docs.

## Artifacts

- [plan-omp-marketplace.md](plan-omp-marketplace.md) — implementation plan (completed)
- [review-omp-marketplace.md](review-omp-marketplace.md) — review pass
- [orchestration.md](orchestration.md) — full-orchestration trace

## Evidence (planning)

- **Gap is catalog-only:** root `package.json#omp`, `commands/` mirror, and
  `extensions/index.ts` are already shipping-quality for a marketplace install
  at `source: "./"`.
- Local `omp plugin marketplace add <repo>` fails until
  `.claude-plugin/marketplace.json` or `.omp-plugin/marketplace.json` exists.
- Codex uses `.agents/plugins/marketplace.json` → `plugins/buck-workflow/`
  (skills-only subset); OMP marketplace should target **repo root**, not that bundle.
- Stale placeholders: `omp install buck-workflow@buck-workflow` (OMP install doc),
  Claude `buck-workflow@evilbuck` vs user `buck-workflow-pi@evilbuck` — align on
  one plugin id when authoring the shared Claude-compatible catalog.