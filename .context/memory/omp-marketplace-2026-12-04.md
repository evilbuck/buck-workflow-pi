---
date: 2026-12-04
domains: [packaging, omp, docs]
topics: [marketplace, claude-plugin, evilbuck]
related: [.context/2026-12-04.omp-marketplace/plan-omp-marketplace.md]
priority: medium
status: completed
subject: 2026-12-04.omp-marketplace
artifacts:
  - .claude-plugin/marketplace.json
  - scripts/omp-marketplace.test.ts
---

# OMP marketplace catalog shipped

Added `.claude-plugin/marketplace.json` with marketplace `evilbuck`, plugin
`buck-workflow-pi`, `source: "./"` for full `package.json#omp` surfaces.
Vitest: `scripts/omp-marketplace.test.ts`. OMP local add needs an absolute
path (`omp plugin marketplace add "$(pwd)"`); bare `.` is rejected. Claude
Code install doc aligned on `buck-workflow-pi@evilbuck`. Codex
`.agents/plugins/marketplace.json` unchanged.

Same branch (`chore/prepare-for-omp-marketplace`): guardrails runner merges unit +
coverage into one PID-scoped `vitest run --coverage` when `coverage_tool` extends
`test_runner` (`cc5c568`–`09de4b2`); avoids parallel coverage kills (exit 143)
and satisfies CCN gate after `measureTestSuite` extract.