---
status: active
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
updated: 2026-12-11
---

| Run | Slice | Stage | Evidence |
|---|---|---|---|
| 1 | Prune and move extras | verification unblocked | Review cycle 2 passed at `b2a4ee27-d0d6-468d-a0bb-0a3577848011`. With latest stable Bun 1.4.5 on PATH for the parent and subprocesses, both `bun run test` and `bun run guardrails:check` exited 0. Coverage: 85.5% against the unchanged 84% baseline; unit and complexity gates passed. |

The original shell used Bun 1.4.0, including for child processes launched under mise. A two-suite coverage comparison reproduced the collector crash on 1.4.0 and emitted LCOV on 1.4.4. The project and CI now track latest stable Bun. Raw `bun test` is not the full-project test runner; the task contract names `bun run test` and focused Vitest invocations. No coverage gate or threshold changed and no override was applied.

Phase 1 source remains uncommitted. Review currency must be checked against any post-review changes before save/commit.

Phase 1 closeout resumed. Independently rehashed the prior review manifest: the only non-context deltas are four b-docs paths and the two Bun latest configuration paths. Closeout delegates the bounded re-review, save, and scoped commit; Phase 2 waits for the verified commit.

Phase 1 independent delta review passed (review `5d872eea-afd2-43b4-af27-cd81e469284f`). Native acceptance evidence `437c8665-0784-48e0-9c39-7deb37fe6b07` cleared all four criteria. Phase and overview read back as `c68782e7-0b3a-4f2d-acb5-a293931e14e4` and `87755980-f3d0-4c82-ba3f-54ffa013093a`; subject remains active. The isolated installer recheck with Bun 1.4.5 verified 22 shipped storage files and 347 links with no extras installed. The checkpoint must match the verified Phase 1 source fingerprint `bba81944a64bdb41de36ac39ec69320382c4cf9d797da482a74e7d4a09b2cdaa`.
