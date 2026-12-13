# Extension Loading: Pi vs Oh My Pi

## Terminology

| Concept | Pi | Oh My Pi |
|---------|----|-----------|
| Config file | `$PI_CODING_AGENT_DIR/settings.json` *(default `~/.pi/agent/settings.json`, or profile dir like `~/.pi/profiles/<name>/settings.json`)* | `~/.omp/agent/config.yml` *(or `~/.omp/accounts/<account>/config.yml`)* |
| Config key | `packages: [...]` | `extensions: [...]` |
| Unit of install | Package | Plugin |
| Install command | `pi install <source>` | `omp plugin install <target>` |
| Install state files (user / `-l` project) | `$PI_CODING_AGENT_DIR/settings.json` / `.pi/settings.json` | `~/.omp/plugins/{package.json,omp-plugins.lock.json,installed_plugins.json}` / `.omp/plugins/` |
| Package manifest inside repo | `package.json` → `"pi"` block | `package.json` → `"omp"` block *(falls back to `"pi"`)* |
| Managed by chezmoi | `dot_pi/agent/settings.local.jsonc` | `dot_omp/private_agent/config.local.yml` |

**Packages (Pi) and plugins (OMP) are the same concept, with separate install state and one shared package manifest:**
- **Install state is isolated.** `pi install` only writes to Pi's `settings.json` (`"packages"`). `omp plugin install` only writes to `~/.omp/plugins/` (or `.omp/plugins/` with `-l`). Neither harness reads or modifies the other's install files.
- **The package manifest is shared (`package.json`).** Both harnesses read the package's single root `package.json` using their own top-level key (`"pi"` vs `"omp"`), while sharing `"dependencies"` and `"peerDependencies"`. Host-provided packages (`@sinclair/typebox`, `@mariozechner/pi-coding-agent`, `@oh-my-pi/pi-coding-agent`) must be declared in `peerDependencies` (`"*"` for Pi host packages like `@sinclair/typebox`), not `dependencies`, or Pi reports an extension warning.
- OMP's `extensions` list in `config.yml` can also load Pi packages directly by path — it's a superset of the Pi package resolution logic.

## How Pi Loads Packages

Pi reads `settings.json` → `packages`. Each entry is a source string or a filter object:

```jsonc
"packages": [
  "npm:pi-mcp-adapter",                          // npm package
  "git:github.com/tmustier/pi-extensions",       // git repo
  "../../projects/development_tools/buck-workflow-pi",  // local path
  {
    // Filter object — load only specific resources
    "source": "../../projects/development_tools/buck-workflow-pi",
    "extensions": ["+extensions/index.ts"],
    "skills": ["+skills/b-build/", "+skills/b-plan/"],
    "prompts": ["+prompts/b-build.md"]
  }
]
```

Pi auto-discovers from each package path:

| Directory | What it provides |
|-----------|-----------------|
| `extensions/` | Runtime extensions (commands, hooks, tools) |
| `skills/` | Skills (`skills/<name>/SKILL.md`) |
| `prompts/` | Prompt templates (`prompts/<name>.md`) |
| `themes/` | Theme files |

Filter objects use `+` to include and `-` to exclude specific paths. Without a filter object, Pi loads everything it discovers.

## How OMP Loads Packages/Plugins

OMP reads `config.yml` → `extensions`. Each entry is a path (string):

```yaml
extensions:
  - ~/.pi/agent/extensions/omarchy-system-theme.ts  # single .ts file
  - ~/.pi/agent/git/github.com/tmustier/pi-extensions/agent-guidance  # directory
  - ~/projects/development_tools/buck-workflow-pi  # local project package
```

OMP resolves each path using the same rules as Pi:

| Path type | Resolution |
|-----------|-----------|
| Single file (`*.ts`, `*.js`) | Loaded as one extension module |
| Directory with `plugin.json` | Reads manifest for entry points (OMP plugin format) |
| Directory with `package.json` | Reads `omp.extensions` / `pi.extensions` manifest key |
| Directory with `index.ts` | Loaded as the package entry |
| Directory with `extensions/`, `skills/`, `prompts/`, `themes/` subdirs | Auto-discovers each |

## The `commands/` vs `prompts/` Discrepancy

OMP's `omp-plugins` provider reads `commands/` for **slash commands** (`/foo`) and `prompts/` for **reusable prompt templates** (invoked via tool). Pi inverts this: it reads `prompts/*.md` and exposes them as slash commands. The two runtimes use the same physical content for two different registration surfaces.

```
my-plugin/                       my-package/
  plugin.json                      package.json
  commands/<name>.md  ←slash       prompts/<name>.md  ←slash
  prompts/<name>.md  ←template     (no `commands/`)
```

For OMP-installed plugins with a `plugin.json`, the manifest can list `commands` as a path or glob. OMP's `omp.commands` manifest entry resolves directories only via `index.{ts,js,mjs,cjs}` — a directory of `*.md` files is **not** resolvable through that key. For Pi-style packages, `commands/` is auto-discovered from the package root.

**This package resolves the discrepancy with a `commands/` mirror.** `prompts/*.md` is the single source of truth. Every `commands/*.md` entry is a symlink (`commands/b-plan.md` → `../prompts/b-plan.md`) so OMP's `omp-plugins` provider picks them up as slash commands without duplicating content. The mirror is test-enforced (`scripts/commands-mirror.test.ts`) with **zero physical-file exceptions** — adding a new prompt is one `ln -s` away, and forgetting it fails CI.

### Cross-Platform Slash Command Pattern

```
buck-workflow-pi/
  prompts/                       # source of truth (Pi reads these as slash commands)
    b-plan.md
    b-build.md
    ...
  commands/                      # symlink mirror (OMP reads these as slash commands)
    b-plan.md    -> ../prompts/b-plan.md
    b-build.md   -> ../prompts/b-build.md
    ...
```

To add a new slash command for both runtimes:

```bash
# 1. Write the prompt body in prompts/ (Pi auto-discovers)
$EDITOR prompts/b-newcommand.md

# 2. Mirror it into commands/ for OMP discovery
ln -s ../prompts/b-newcommand.md commands/b-newcommand.md
```

**Mirror contract (healed 2026-09-18):** every `commands/*.md` entry is a symlink to `../prompts/<name>.md`; there are no physical-file exceptions.

The wired Pi/OMP handlers take precedence for `/b-commit`, `/b-pr`, and `/b-save`. Each name has one fallback prompt that loads its portable skill when the handler is absent.

Drift is now mechanically prevented: `scripts/commands-mirror.test.ts` (part of `npm test`) derives the expected mirror from `prompts/` and fails on any missing symlink, physical twin, or undeclared extra.

## Current State of buck-workflow-pi

```
buck-workflow-pi/
  package.json              # buck-workflow
                            # `pi` and `omp` manifest surfaces
  extensions/
    index.ts                # Entry — default export wires everything marked (wired)
    tps-tracker.ts          # (wired) Token-per-second tracking
    omp-models.ts           # (wired, library) named buckModels profiles + stage resolution; legacy OMP role→model catalog
    buck-models/            # (wired) /buck-models profile editor (create, edit, activate)
    interactive-model-switch.ts # (wired) stage-based model switch for mapped interactive Buck commands
    plan-artifact.ts        # (wired) opt-in plan-mode → .context/ bridge (turn_end hook)
    extension-activity.ts   # (wired, library) shared live-activity progress helper
    subprocess.ts           # (library) shared subprocess helpers
    b-pr-improved/          # (wired) deterministic /b-pr command
    b-commit-improved/      # (wired) deterministic /b-commit command
    b-save/                 # (wired) deterministic /b-save command
    code-review-iteration/   # (wired) local Reviewer → Fixer → fresh-Reviewer /code-review loop
    token-attribution/      # (wired) project/branch token ledger + /tokens report
    workflow-state/         # (wired) workflow_state tool; sql-memory wire does not register a tool
    *.test.ts               # Tests for extension behavior
  skills/
    b-build/SKILL.md
    b-plan/SKILL.md
    b-research/SKILL.md
    b-save/SKILL.md         # canonical /b-save procedure; extension command is extensions/b-save/
    ... (53 skill directories total)
  prompts/                  # source of truth for slash command bodies
    b-build.md
    b-plan.md
    b-save.md               # thin loader for canonical skills/b-save/SKILL.md
    b-commit.md             # b-commit prompt (git-commit skill wrapper)
    ...
  commands/                 # symlink mirror so OMP discovers slash commands
    b-build.md    -> ../prompts/b-build.md
    b-save.md     -> ../prompts/b-save.md
    b-commit.md   -> ../prompts/b-commit.md
    ... (one symlink per prompts/*.md entry — 1:1, test-enforced)
```

`package.json` declares both `pi` and `omp` keys. The `pi` key lists `extensions`, `prompts`, and `skills`; the `omp` key lists `extensions`, `commands`, and `skills`. OMP also auto-discovers supported sibling directories from the package root, but the explicit manifest arrays are the published package contract.

### Extension contents

OMP loads `extensions/index.ts`; Pi loads `extensions/pi-entry.ts`. Both use the same command and hook registration. Only the Pi entry imports Pi's TUI helpers.

1. **Named Buck model routing** (`interactive-model-switch.ts`, `omp-models.ts`) — resolves the active `buckModels` profile stage for mapped interactive Buck commands, picks an available configured id via Jev (uniform random on no answer), applies the stage thinking level, restores on `agent_end`, and refuses instead of using the host model. `/buck-models` (`buck-models/`) edits the profiles.
2. **TPS tracker** (`tps-tracker.ts`) — Token-per-second tracking during model generation.
3. **`/b-pr`** (`b-pr-improved/`) — deterministic PR creation from an exact published `origin` head; only `--push` opts into publication. See [Create a pull request with `/b-pr`](howto/create-pull-request.md).
4. **`/b-commit`** (`b-commit-improved/`) — deterministic Conventional Commit.
5. **`/b-save`** (`b-save/`) — deterministic session checkpoint (snapshot → scribe/auditor/goal → journaled apply).
6. **Plan-artifact bridge** (`plan-artifact.ts`) — opt-in (`buckPlanArtifact.enabled` / `BUCK_PLAN_ARTIFACT=1`) `turn_end` hook that persists an exited OMP plan-mode plan into the `.context/` subject-folder convention.
7. **`/code-review` local iteration** (`code-review-iteration/`) — bounded local Reviewer → optional Fixer → fresh-Reviewer passes. Reviewer work runs in disposable detached worktrees; checks cross the `review_exec` allowlist boundary and pass artifacts are retained by the workflow adapter. For portable `universal`, `adversarial`, `release`, or `simplicity` lenses, use `/skill:code-review --mode=<name>` instead.
8. **Token attribution** (`token-attribution/`) — records assistant and current-session nested usage in a plugin-owned `~/.omp/stats.db` table, keyed by Git origin/common directory plus branch, and exposes estimated project totals through `/tokens` (or `/token-use` on command collision). It never modifies OMP-owned stats tables. See `docs/oh-my-pi.md` and `docs/howto/inspect-project-token-use.md`.
9. **Workflow state** (`workflow-state/`) — registers native `workflow_state` on every load. `sql-memory/` `wire()` does not register `sql_memory` and does not load `pg` at registration. Administration is the shared CLI `migrate` operation.

`extension-activity.ts` (live progress UI) and `subprocess.ts` are shared runtime libraries. `/b-pr`, `/b-commit`, and `/b-save` fall back to their prompt/skill counterparts when the extension is not loaded. For orchestration, use `/b-full-orchestration` for a linear subject or `/b-graph` for parallel dependency-ordered work. `/skill:b-auto-fix` wraps the pipeline for a single issue. No extension hosts a background workflow supervisor.

The retired loop supervisor, b-mode, b-restrict, plan mode write guard, b-flow, the auto-grill extension command, the session state machine, and tmux status were unwired or removed. Auto grilling is `/skill:b-grill --mode auto`.


## Sub-directory auto-discovery in OMP

OMP's `omp-plugins` provider (`packages/coding-agent/src/discovery/omp-plugins.ts`) walks each registered package root and reads these sibling directories unconditionally:

| Sibling | Loaded as | Notes |
|---------|-----------|-------|
| `skills/` | `Skill` items | `skills/<name>/SKILL.md` |
| `commands/` | `SlashCommand` items | `commands/<name>.md` — registers `/foo` |
| `prompts/` | `Prompt` items | `prompts/<name>.md` — reusable prompt template, not a slash command |
| `rules/` | `Rule` items | `rules/<name>.md` |
| `hooks/pre/` | Pre-run hooks | `hooks/pre/<name>.{ts,js}` |
| `hooks/post/` | Post-run hooks | `hooks/post/<name>.{ts,js}` |
| `tools/` | `Tool` items | `tools/<name>.{ts,js}` |
| `.mcp.json` / `mcp.json` | MCP server config | JSON manifest of `mcpServers` |

Auto-discovery supplements the explicit `omp` manifest arrays. This package declares `extensions`, `commands`, `skills`, and `hooks`, and keeps the root sibling directories aligned with those entries for directory-based installs. `hooks/post/turn-memory.ts` is the only post hook. It is not also registered from `extensions/index.ts`. The installed `agent_end` payload has `messages` and no source field, so an extension-triggered loop that emits `agent_end` is counted; this hook does not call `sendUserMessage` or `sendMessage`.

## Loading in Each Environment

### Pi (`~/.pi/agent/settings.json`)

```jsonc
{
  "source": "../../projects/development_tools/buck-workflow-pi",
  "extensions": ["+extensions/index.ts"],
  "skills": [
    "+skills/b-blueprint/", "+skills/b-brainstorm/", "+skills/b-build/",
    "+skills/b-explore/", "+skills/b-grill/", "+skills/b-iterate/",
    "+skills/b-phase/", "+skills/b-plan/",
    "+skills/b-research/", "+skills/b-review/",
    "+skills/git-commit/",
    "+skills/_shared/"
  ],
  "prompts": [
    "+prompts/b-brainstorm.md", "+prompts/b-build-hard.md",
    "+prompts/b-build.md", "+prompts/b-explore.md",
    "+prompts/b-grill-me.md",
    "+prompts/b-iterate.md", "+prompts/b-plan.md",
    "+prompts/b-research.md",
    "+prompts/b-review.md", "+prompts/b-commit.md"
  ]
}
```

Pi requires explicit filter objects because its `packages` config supports `+`/`-` filtering.

> The lists above are an **excerpted example**, not the current inventory — the package ships 60+ skills and 40 prompts. List only what you actually want loaded, or drop the filter keys to load everything.
>
> **Silencing the `_shared` skill warning in Pi:** `skills/_shared/SKILL.md` is an OMP-only registration shim for `skill://_shared/<file>.md` URLs (Pi has no `skill://` protocol, and warns on the leading underscore under the Agent Skills spec). To load everything except `_shared` in Pi without affecting OMP, use:
> ```json
> {
>   "source": "../../projects/development_tools/buck-workflow-pi",
>   "skills": ["-skills/_shared/SKILL.md"]
> }
> ```

### OMP (`~/.omp/agent/config.yml`)

```yaml
extensions:
  - ~/projects/development_tools/buck-workflow-pi
```

OMP auto-discovers `extensions/`, `skills/`, `prompts/`, and `commands/` from the path. No filtering needed — it loads everything it finds. The `commands/` mirror makes this package's slash commands visible to OMP the same way `prompts/` makes them visible to Pi.

## Debugging Load Failures

### Check what loaded

```
omp list                              # installed plugins
omp -p '/extensions'                  # every surface that resolved this session
pi list                               # Pi equivalent
```

### Check logs

```
omp logs                              # OMP session logs
pi logs                               # Pi session logs
```

### Common failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| Extension not in `omp list` | Path wrong or not in `config.yml` | Verify path, run `chezmoi apply` |
| Extension listed but commands missing | Missing `plugin.json` or wrong dir layout | Add manifest or restructure |
| `getModel` not found | OMP API shim gap | See broken list in `config.local.yml` |
| Skills load in Pi but not OMP | `~/.omp/agent/skills` symlink broken | `ls -la ~/.omp/agent/skills` |
| Slash commands missing in OMP | `commands/` mirror absent or symlinks broken | `ls -la commands/` — each entry should resolve to `../prompts/<name>.md`; recreate with `ln -s` |

## Applying Config Changes

```bash
# Edit the chezmoi source
# For Pi:  ~/.local/share/chezmoi/dot_pi/agent/settings.local.jsonc
# For OMP: ~/.local/share/chezmoi/dot_omp/private_agent/config.local.yml

chezmoi apply                          # Deploy config changes
pi update --extensions                 # Reload Pi packages
omp update                             # Reload OMP plugins
```

Restart the agent after updating for changes to take effect.

## See also

- `docs/cross-platform-pi-omp-loading.md` — package authoring pattern for shipping one package that works in both runtimes (manifest keys, directory layout, `prompts/` ↔ `commands/` symlink mirror, and OMP API shim gaps).

## Multi-Harness Installer (`buck-workflow install`)

The installer (`scripts/install.ts`) handles the **external fan-out** that the package system cannot: symlinking bootstrap instructions and skill/command trees into harness directories that don't use Pi or OMP's package loading.

### How it relates to package loading

For **Pi and OMP**, the installer symlinks **bootstrap only** (`GLOBAL_OR_PROJECT-AGENTS.md` → harness AGENTS.md). Skills and commands are already loaded by the package system (`pi install` / OMP auto-discovery). Duplicating them via installer symlinks would cause double-loading.

For **Claude Code** and **OpenCode**, the installer symlinks bootstrap +
commands + skills because these harnesses do not use Pi/OMP's package system.
For **Codex**, it symlinks bootstrap instructions only; Buck Workflow skills
are installed from this repository's Codex plugin marketplace.

**Cursor** is project-scoped only — the installer detects it but does not create global symlinks.

### Idempotency

The installer is idempotent: re-running it skips symlinks that already point to the correct target, replaces stale ones, and warns about conflicts (real files at the destination). Use `--force` to overwrite conflicts. This makes `git pull && buck-workflow install` safe as a sync workflow.

### Chezmoi interaction

If harness config files are managed by chezmoi, they'll appear as real files (not symlinks). The installer detects this and reports a conflict rather than clobbering. Use `--force` to replace, or manage the symlink through chezmoi's `dot_*` source files instead.
