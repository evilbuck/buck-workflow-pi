# Oh My Pi (omp)

> Fork of Pi by Mario Zechner, rewritten as a coding-first surface with LSP, DAP, hashline edits, and native Rust performance.  
> <https://omp.sh> · <https://github.com/can1357/oh-my-pi>

## Context Files

OMP inherits Pi's context file system exactly:

| File | Scope | Purpose |
|---|---|---|
| `AGENTS.md` | Global: `~/.omp/agent/AGENTS.md`; Project: `AGENTS.md` walking up from cwd | Project-specific instructions. All found files concatenated. |
| `SYSTEM.md` | Global: `~/.omp/agent/SYSTEM.md`; Project: `.omp/SYSTEM.md` | Replaces the default system prompt. |
| `APPEND_SYSTEM.md` | Global: `~/.omp/agent/APPEND_SYSTEM.md`; Project: `.omp/APPEND_SYSTEM.md` | Appends to the system prompt. |
| `CLAUDE.md` | Project root | OMP reads `CLAUDE.md` on first launch — settings and plugins transfer from Claude Code. |

**Note:** OMP uses `~/.omp/` as its config root (not `~/.pi/`). Project config lives in `.omp/` (not `.pi/`).

## Skills

OMP inherits Pi's skill system. Same SKILL.md format, same Agent Skills standard.

### Locations

| Scope | Path |
|---|---|
| Global | `~/.omp/agent/skills/` |
| Global (shared) | `~/.agents/skills/` |
| Project | `.omp/skills/` |
| Project (shared) | `.agents/skills/` |

### Cross-Harness Compatibility

> "Your rules, MCP servers, skills, and project context transfer over without rewriting anything."

OMP loads:
- `.claude/skills/` (Claude Code skills)
- `.agents/skills/` (Codex shared skills)
- `~/.claude/` settings on first launch

## Extensions

Same TypeScript extension system as Pi, but under `~/.omp/`:

| Scope | Path |
|---|---|
| Global | `~/.omp/agent/extensions/*.ts` |
| Project | `.omp/extensions/*.ts` |

### Extension activity convention (bundled with buck-workflow)

Long-running slash commands surface work-in-progress through non-modal status/widget surfaces rather than `pi.sendMessage` or `ctx.ui.custom()`. `/b-pr-improved`, `/b-commit-improved`, `/b-save-improved`, and `/b-kamal-release` use the shared activity handle below; historical unwired `extensions/buck-loop/` (`/buck-loop`) used the legacy component card described after it, while active `/b-loop <subject>` runs use OMP `eval` `phase()` and `log()`.

- **Footer spinner** — `ctx.ui.setStatus(key, "<frame> <phase>")`. Frames advance on a small bounded interval; the status **key** identifies the owning command (`<command>:activity`), while the rendered text carries only the spinner frame and the current semantic phase. `setWorkingMessage` does not animate during nested work, so it is not the surface to drive.
- **Live activity widget** — `ctx.ui.setWidget(key, lines, { placement: "aboveEditor" })`. Reserved for a short transient window above the editor. One header line plus at most eight activity lines by default (well under OMP's 10-line string-widget cap). Use `setWidget(key, undefined, ...)` to clear it.

Both surfaces go through `extensions/extension-activity.ts`'s `createActivity({ ui, command })` handle. The handle owns lifecycle, animation, throttling, sanitization, and idempotent cleanup:

| Method | When |
|---|---|
| `phase(label)` | Start or replace the current phase; starts the spinner. |
| `ingest(event)` | Accept a normalized `ActivityEvent` (`text` / `toolStart` / `toolEnd` / `retry` / `complete`). Callers describe work; the module renders. |
| `succeed(label)` | Stop animation, publish a single terminal notification, clear both status and widget. |
| `fail(label)` | Same as `succeed` but `warning` notification. |
| `dispose()` | Idempotent cleanup — call from the outermost `finally`. |

The `Activity` interface hides timer cadence, frame selection, render throttling, line coalescing, bounds, sanitization, and feature detection. **New long-running commands must use this module** — do not introduce per-command progress renderers. The historical unwired `extensions/buck-loop/` `/buck-loop` prototype is the explicit component-card exception below (active `/b-loop <subject>` runs use OMP `eval` `phase()`/`log()`; see [the `/b-loop` contract](buck-loop.md)), not a second shared activity convention. The shared module is OMP-first; Pi/print/RPC adapters that omit `setStatus`/`setWidget` are handled structurally without crashing.

For model calls, `runOmpModelSession({ cwd, tools, prompt, modelOverride, timeoutMs, onActivity })` translates the raw OMP `AgentSessionEvent` stream into normalized `ActivityEvent`s before forwarding them to `activity.ingest`. Historical unwired `extensions/buck-loop/` (`run-step.ts`) did the same for nested `/buck-loop` work sessions via `AgentSession.subscribe()`. Tool arguments are untrusted: only allowlisted display metadata (repo-relative `path`/`filePath`/`command`/`query`/`pattern`) is forwarded; raw prompts, edit contents, environments, and result bodies never reach the widget.

Legacy `/buck-loop` (historical unwired `extensions/buck-loop/activity-widget.ts`) owned a stacked activity card through `createActivityCard()`, registering an above-editor `setWidget` component factory instead of the shared footer spinner. Active `/b-loop <subject>` runs replace that prototype with OMP `eval` `phase()` and `log()` progress milestones (`starting`, `working`, `finished`, `verified`); see [the `/b-loop` runner contract](buck-loop.md) and [historical activity density notes](howto/change-buck-loop-density.md). Other commands retain the shared eight-row activity surface.

### `plan-artifact` (bundled with buck-workflow, opt-in)

OMP plan mode has **no exit hook** (no `mode_change` event, no `plan_approved`;
goal mode got `goal_updated`, plan mode got nothing — verified against
pi-coding-agent 18.0.4). The bundled `extensions/plan-artifact.ts` infers the
exit instead: on each `turn_end` it scans session entries for a
`mode_change → "none"` transition whose preceding active mode was `plan`,
then copies the plan the agent wrote at `local://<slug>-plan.md` into the
buck-workflow subject convention `.context/<date>.<slug>/plan-<slug>.md`
(b-plan frontmatter included, so `/b-build` subject resolution finds it).

Disabled by default. Enable via project `.omp/settings.json` (or `.pi/`, or
the global `~/{.pi,.omp}/agent/settings.json`):

```json
{ "buckPlanArtifact": { "enabled": true } }
```

`BUCK_PLAN_ARTIFACT=1|0` overrides all files. Fires at the first `turn_end`
after the exit — abort exits with no follow-up turn are skipped. Dedupes via a
`plan-artifact` session entry, so it is reload-safe and never double-writes.

### `code-review-iteration` (bundled with buck-workflow)

`/code-review` (`extensions/code-review-iteration/`) runs an isolated Reviewer → Fixer → fresh-Reviewer loop without filling the user's main agent context. Each Reviewer pass uses a disposable detached worktree and a policy-gated `review_exec` trust boundary for reproduction evidence (no `edit`, `write`, or general `bash`); the Fixer verifies then edits the mutable checkout. `extensions/index.ts` calls `wire()` from `extensions/code-review-iteration/index.ts`.

File layout: `loop.ts`, `policy.ts`, `catalog.ts`, `prompts.ts`, `report.ts`, `run-state.ts`, `git-ops.ts`, `findings.ts`, `rubric.ts`, `frontmatter.ts`, `__tests__/`, plus editable markdown (`prompts/`, `personas/`, `models/`, `review-exec-policy.md`).

Run state, immutable pass evidence, and terminal reports persist on the configured workflow adapter in checkout/run-private scope. `<git-common-dir>/code-review-iteration/<branch-key>/<run-id>/` contains optional exports, not resume authority; missing exports do not lose retained state. Creation and terminal reports are awaited, and a report-retention failure cannot mark the run clean. Historical rationale: `.context/2026-09-12.code-review-iteration-extension/brainstorm-code-review-iteration-extension.md` and `docs/adr/0001-local-only-isolated-code-review-loop.md`; the configured adapter supersedes that ADR's local-file persistence location.

If rebasing encounters conflicts, the loop chooses an available hard-capability Fixer from the catalog, falling back to the hard-tier role mapping when none qualifies; an explicit Fixer takes precedence. Before continuing, Git checks the staged resolutions for leftover conflict markers; unresolved markers cause the rebase to abort. If fetching, rebasing, or Fixer selection fails, the terminal report and retained run state record the failing preparation step and its error; failed conflict resolution also names the affected paths. URL userinfo, bearer tokens, and common secret assignments in those error details are redacted, but other secret formats may remain; inspect reports before sharing them. The loop stops before review and retains the run for inspection.

### `token-attribution` (bundled with buck-workflow)

`extensions/token-attribution/` records completed assistant turns through the configured workflow adapter. Row read-back uses `checkSchema` (`extensions/typebox-check.ts`) so an OMP typebox shim schema is not checked with a foreign `Value.Check`. Rows, delivery aliases, dedupe and reports are private to the trusted checkout/workspace/branch run, including after merge; local SQL rows are never a read or outage fallback. The package entry in `extensions/index.ts` wires it automatically. `message_end` records the current process; `message_end` and `agent_end` also scan the current session's nested JSONL artifact directory for subagent and advisor usage. `(session_file, entry_key)` remains the delivery identity, so retries and live-to-JSONL reconciliation do not double-count a turn.

Project identity is the Git `origin` URL when available, otherwise the absolute Git common directory. Linked worktrees therefore share a project key while retaining the branch observed at each turn. Detached work is labeled `detached/<short-sha>`; a non-Git session uses its cwd as the project key and has no branch. The ledger stores provider, model, API, token buckets, and OMP's normalized `usage.cost.total` when present. Reported dollars are estimates, not invoice or subscription-quota reconciliation.

There is no default writer to `~/.omp/stats.db`. An explicitly configured SQLite projection writes only `buck_token_attribution` after durable success; host `attribution`, `messages` and their indexes remain untouched. Delivery handlers await retention and warn on persistence failure without interrupting the host response; shutdown observes pending writes. `/tokens` groups visible current-scope usage by branch and provider/model; if another extension owns that command, Buck registers `/token-use`. Other checkouts' private rows are not aggregated. See [Inspect project token use](howto/inspect-project-token-use.md).

### `workflow-state` (bundled with buck-workflow)

`extensions/workflow-state/` registers native `workflow_state` on every load. Callers address artifacts by token or subject/kind/logical name and cannot pass project or visibility scope. `extensions/sql-memory/` `wire()` does not register `sql_memory`. See [ADR 0004](adr/0004-workflow-state-trusted-access.md).

## Settings

Global: `~/.omp/agent/settings.json`  
Project: `.omp/settings.json`

OMP adds to Pi's settings:
- **Role-based model routing**: assign different models to PLAN, TASK, VISION, COMMIT roles
- **Hashline edits**: content-hash anchors instead of line numbers for token-efficient edits
- **LSP integration**: native in-process LSP for structural refactoring
- **DAP debugger**: real debugger support (dlv, debugpy, lldb-dap)
- **Status line customization**: `StatusLineSegmentId` options (token_total, cost, context_pct)
- **Bash interceptor rules**: `BashInterceptorRule` patterns to redirect shell commands

## Key Differences from Pi

| Feature | Pi | OMP |
|---|---|---|
| Config root | `~/.pi/` | `~/.omp/` |
| LSP | Via extensions | Built-in, in-process |
| DAP Debugger | Not built-in | Built-in (dlv, debugpy, lldb-dap) |
| Edit format | Standard | Hashline edits (content-hash anchors) |
| Model routing | Single model | Role-based (PLAN, TASK, VISION, COMMIT) |
| Claude Code compat | Manual config | Auto-imports CLAUDE.md, settings, plugins |
| Performance | TypeScript | Rust native layer for heavy lifting |

## Plugins / marketplace

Buck Workflow publishes an OMP-compatible catalog at
`.claude-plugin/marketplace.json` (marketplace name `evilbuck`, plugin
`buck-workflow-pi` at repo root via `package.json#omp`).

```bash
omp plugin marketplace add evilbuck/buck-workflow-pi
omp plugin install buck-workflow-pi@evilbuck
omp plugin marketplace list
omp plugin list
```

Git package install remains supported for local development:
`omp install git:github.com/evilbuck/buck-workflow-pi`. See
[`extension-loading.md`](./extension-loading.md) and
[`agent-install_instructions.md`](../agent-install_instructions.md#omp-oh-my-pi-ompsh).

## Other Customization

| Feature | Location |
|---|---|
| Plugins | `omp plugin marketplace add …` then `omp plugin install <name>@<marketplace>` |
| MCP integration | Via extensions |
| Hindsight / mnemopi memory | `memory.backend` in `~/.omp/agent/config.yml` — exposes `retain` / `recall` / `reflect` (and optional `learn`) |
| Subagents | Parallel task delegation |
| GitHub as filesystem | Read issues, PRs, diffs natively |

## Buck workflow × OMP memory

Buck keeps **two layers**:

1. **`.context/memory`** — git-portable session records written by `/b-save` (all harnesses).
2. **OMP LTM** — local/Mnemopi backends use `ctx.memory.save()`. Hindsight delivery is `unsupported` on OMP 18.1.17. Durable `.context` apply still succeeds.

**Prior-work search** (bootstrap, conditional): if OMP → `recall`/`reflect`; else → configured memory skill; fallback → `.context/memory/index.md`.

**Bulk backfill** of an existing markdown tree into Hindsight: `skills/b-memory-import` (`bun …/import-context-memory.ts`). Routine sessions do not run the importer.
