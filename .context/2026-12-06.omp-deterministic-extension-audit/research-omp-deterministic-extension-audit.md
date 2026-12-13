---
status: active
date: 2026-12-06
subject: 2026-12-06.omp-deterministic-extension-audit
topics: [omp, extensions, workflow-state, project-memory, b-loop]
informs: []
---

# OMP deterministic extension audit

## User goal

Keep Buck's deterministic OMP commands and native `workflow_state` memory access. Retire only the old `/buck-loop` runtime entrypoint, not the shared extension bundle. Identify what the relevant merges actually removed and why autocomplete shows only the `/b-pr-improved` prompt.

## Findings

**The loop cutover did not remove `workflow_state` or any other runtime registration. The installed bundle is disabled by a separate host setting.** `~/.omp/agent/config.yml:169–170` lists `extension-module:extensions` under `disabledExtensions`. The comment in `~/.omp/agent/config.local.yml:35–37` explicitly describes the intent of that setting: leave Buck skills and commands enabled, disable the extension module. Both enabled Buck plugin names (`@buckleyrobinson/buck-workflow` and `buck-workflow`) resolve to the same checkout. The visible `/b-pr-improved` fallback is the plugin's `commands/b-pr-improved.md` symlink to `prompts/b-pr-improved.md`, not a command under `~/.omp/agent/commands/`.

| Change | What actually landed (merge compared with first parent) |
| --- | --- |
| [PR #71: cleanup](https://github.com/evilbuck/buck-workflow-pi/pull/71), `fda3ed9` | Removed or consolidated skills and the deprecated save prompt/command. Changed internal commit-preflight/save-apply paths and preserved existing commit drafts on dry run. Did not touch the bundle entrypoint, manifest, or `workflow_state`. |
| [PR #72: loop cutover](https://github.com/evilbuck/buck-workflow-pi/pull/72), `1f02867` | The only deletion from `extensions/index.ts` was the import and invocation of `wireBuckLoop`. No paths were deleted in this merge; the old `extensions/buck-loop/` code stayed on disk. Added prompt-backed `/b-loop`, eval runner, and a subagent model-routing hook. No manifest or memory-tool changes. The PR body repeats the preceding #71 cleanup; those deletions are not in #72's first-parent diff. |
| [PR #73: loop repair](https://github.com/evilbuck/buck-workflow-pi/pull/73), `e7e6f0e` | Reworked the eval runner and its stage boundaries. Removed runner-side judgment/ranking and old status/bridge helper exports; introduced named-subject/discrete-plan and repo-files checks, private checkpoints/recovery, restricted stages, and scoped commit handling. No paths were deleted; no changes to the bundle entrypoint, manifest, or memory tool. |

**Impact of the host setting is wider than the loop.** `package.json:59–62` declares one extension entry, `extensions/index.ts`. Its current registrations (`extensions/index.ts:18–36`) include deterministic `/b-pr-improved`, `/b-commit-improved`, `/b-save`, `/b-kamal-release`, the local `/code-review` iteration, `/buck-models`, token attribution, Jev, PR-feedback tooling, interactive model routing, and the optional plan-artifact bridge. Blocking that entry blocks all of these registrations from this bundle; a similarly named Markdown command can still appear and is not evidence of runtime wiring.

**Native memory access is unavailable in the audited session; deletion of stored memory was not observed.** A read-only `tool.workflow_state` search returned `Unknown tool from js runtime: workflow_state`. Checking `typeof tool.workflow_state` was not a valid test: the eval proxy returns a function even for unknown names. The code still registers it at `extensions/workflow-state/index.ts:85–86`. It reads/searches/writes Buck's durable artifacts through the configured adapter and its trusted project/branch context. The repaired `/b-loop` also resolves the plan via `bridges.tool.workflow_state` (`skills/b-loop/scripts/eval-buck-loop.ts:152–173`), so the prompt's presence alone does not establish that it can run. For ordinary artifact access, the documented fallback is the shared `workflow-state-cli.ts`, not raw SQL or `sql_memory`. The audit's CLI recall attempt timed out; neither the stored contents nor usable CLI access were verified here.

## Cleanup inventory from #71

- Removed skill entrypoints: `b-create-ux-guide`, `b-grill-me`, `b-grill-with-docs`, `b-hindsight-import-projects`, `b-save-improved`, `crawl4ai`, `deprecated-b-save`, `design-brief`, `git-clean-orphans`, `git-commit-improved`, `node5-code-review`, `thought-dump-writer`, and the `cross-platform-pi-omp-loading/slash-command-mirror` skill. The loading guidance moved to `docs/cross-platform-pi-omp-loading.md`. Matching shipped plugin copies changed where present.
- Removed the `deprecated-b-save` prompt and slash mirror. Canonical `b-save`, `git-commit`, and `b-grill` absorbed scripts or material; the separate `/b-commit-improved` runtime was not removed. The standalone `b-save-improved` skill removal is distinct from disabling the native `/b-save` handler.

## Recommended recovery

1. **Land the OMP 19 compatibility fix first.** The unmodified checkout (`accc720`) failed a trusted-entrypoint launch on OMP 19.4.7: `extensions/sql-memory/index.ts` imports `@mariozechner/pi-tui`, which OMP no longer provides. Although the SQL memory wire is a no-op, the eager import takes down the whole bundle, including `workflow_state`. Applying the source changes from [open PR #78](https://github.com/evilbuck/buck-workflow-pi/pull/78) (`157679b`) to a scratch copy of `accc720` fixed that launch. Land the PR or equivalent tested change and sync the linked checkout and its locked dependencies. The historical reason for the disable remains unproved.
2. **Restore one OMP bundle.** Both existing plugin links resolve to this checkout, so no new installation is needed. Leave one enabled registration, remove only `extension-module:extensions` from `~/.omp/agent/config.yml`'s `disabledExtensions`, and restart OMP. Leave other disables and the storage backend unchanged.
3. **Verify the real session.** Confirm `/b-pr-improved`, `/b-commit-improved`, and `/b-save` come from the extension; don't run a mutating command as a smoke test. Run a bounded, read-only `workflow_state` search against the existing project. Expect prompt-backed `/b-loop` and no legacy `/buck-loop` registration.

Isolated proof: on patched `accc720`, OMP RPC reported the PR, commit, save, release, and model commands as `extension`, `/b-loop` as `file`, and no `/buck-loop`. An in-process extension witness confirmed the native `workflow_state` registration and found a known memory fixture through the actual tool handler. No model call, live store access, or host config change was part of the probe.

See [source pins and checks](research/sources-omp-deterministic-extension-audit.md) and [evidence notes](research/notes-omp-deterministic-extension-audit.md).
