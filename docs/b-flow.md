# b-flow (removed)

XState `/b-flow` was unwired on 2026-06-01 and deleted on 2026-09-20.

Phased plans execute stage-by-stage in OMP (`/b-phase` writes phase files; `/b-build` runs one phase; `/b-full-orchestration` composes one run). `b-plan` recommends `omp_execution`. Do not restore `extensions/b-flow/` or add `xstate`.

Deprecation record: `.context/2026-06-01.deprecate-b-flow/`. Source lived in git history under `extensions/b-flow/`.
