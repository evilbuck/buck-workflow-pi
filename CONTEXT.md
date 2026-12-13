# Buck Workflow Context

The **Presentation Package** domain language that previously lived here described the `b-present` skill and its generated Presentation Packages. `b-present` and `/buck-loop` were retired in the 2026-12-11 workflow reorg (Phase 1 of `2026-12-11.workflow-reorg-and-tommy-adoptions`), so that context is no longer active domain language.

Presentation artifacts are still produced for humans, but by **`b-blueprint`** (single overview page) using `skills/b-blueprint/scripts/retain-package.ts`; `scripts/serve-presentations.ts` remains only to serve `package.json`'s `presentations:serve` / `site:serve` targets.

Active domain language lives in the per-context files:

- `docs/CONTEXT.md` — Code Review Iteration (`/code-review`)
- `docs/storage/CONTEXT.md` — Durable Storage
