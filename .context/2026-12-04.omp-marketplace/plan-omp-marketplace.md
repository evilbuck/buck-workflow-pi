---
status: completed
date: 2026-12-04
subject: 2026-12-04.omp-marketplace
topics: [omp, marketplace, plugins, install, docs, packaging]
research: []
iterations: []
spec: []
memory: [omp-marketplace-2026-12-04.md]
---

# Plan: OMP marketplace publishing for buck-workflow-pi

## User Goal

Maintainers and OMP users can add this repository as a marketplace and install
Buck Workflow as a first-class plugin — without cloning or memorizing a custom
git URL — using the same flow as other OMP/Claude Code marketplaces. The README
and install docs should make that path obvious at a glance.

## Goal

Ship an OMP-compatible marketplace catalog in the repo so these commands work
against the published GitHub repository:

```bash
omp plugin marketplace add evilbuck/buck-workflow-pi
omp plugin install buck-workflow-pi@evilbuck
```

Update `README.md`, `agent-install_instructions.md`, and OMP-focused docs so
marketplace install is the **recommended OMP path**, with direct `omp install
git:…` documented as an alternative (local dev and pre-marketplace fallback).

## Capability probe

| Field | Value |
|---|---|
| `probe_source` | Injected available-skills catalog (session) |
| Mode | **Full** Buck workflow (`b-build`, `b-review`, `b-save` all present) |

## Current state (scout, 2026-12-04)

### What already works without a marketplace

| Path | Mechanism | Delivers |
|---|---|---|
| Root `package.json` | `pi` + `omp` keys (`extensions`, `prompts`/`commands`, `skills`) | Full package: extensions, 64 skills, slash commands |
| `omp install git:github.com/evilbuck/buck-workflow-pi` | Git package install (documented today) | Same root package into OMP plugin store |
| `pi install git:…` | Pi package install | Pi-native load |
| `commands/` (49 symlinks) | Mirror of `prompts/` | OMP slash-command discovery; enforced by `scripts/commands-mirror.test.ts` |
| `scripts/install.ts --harness omp` | Bootstrap only | `GLOBAL_OR_PROJECT-AGENTS.md` → `~/.omp/agent/AGENTS.md` (no skills/commands — avoids double-load per `docs/extension-loading.md`) |

Runtime wiring for marketplace install is **already at repo root**; the missing
piece is only the **marketplace catalog file** OMP/claude-plugin loaders expect.

### What exists for other harnesses (not OMP marketplace)

| Artifact | Purpose |
|---|---|
| `.agents/plugins/marketplace.json` | **Codex** “Personal” marketplace; plugin `buck-workflow` → `./plugins/buck-workflow` (curated **skills-only** bundle, 31 skills) |
| `plugins/buck-workflow/.codex-plugin/plugin.json` | Codex plugin manifest; no extensions |
| `scripts/codex-plugin.test.ts` | Tests Codex catalog + bundle parity only |
| `agent-install_instructions.md` § Claude Code | **Future** `/plugin marketplace add evilbuck/buck-workflow-pi` + `buck-workflow@evilbuck` (Claude TUI syntax) |

### What is absent for OMP marketplace

| Expected by OMP | Present in repo |
|---|---|
| `.omp-plugin/marketplace.json` or `.claude-plugin/marketplace.json` | **No** — `omp plugin marketplace add <this-repo>` fails with catalog-not-found |
| Root `.claude-plugin/plugin.json` | **No** (likely optional; root uses `package.json#omp` per `.context/memory/omp-account-status-plugin-2026-06-15.md` and `docs/extension-loading.md`) |
| Vitest for OMP catalog | **No** (only Codex marketplace test) |

### Stale or conflicting doc strings to fix in the same pass

| Location | Current text | Issue |
|---|---|---|
| `agent-install_instructions.md` OMP § | `omp install buck-workflow@buck-workflow` | Wrong marketplace/plugin id; “if/when” deferral |
| `agent-install_instructions.md` OMP verify | `omp list` | Prefer `omp plugin list` for marketplace-managed plugins (per session memory on marketplace vs link installs) |
| `README.md` OMP | Only `omp install git:…` | No `omp plugin marketplace` path |
| `docs/oh-my-pi.md` | Generic `omp plugin install <package-name>` | No marketplace add/install for this repo |
| `docs/extension-loading.md` | Codex marketplace note at end | No OMP marketplace catalog location |

### Naming map (avoid catalog drift)

| Identifier | Value today | Notes |
|---|---|---|
| `package.json` `"name"` | `buck-workflow` | npm/git package identity |
| Codex marketplace plugin | `buck-workflow` | Skills subset under `plugins/buck-workflow/` |
| User-requested OMP plugin id | `buck-workflow-pi@evilbuck` | Catalog `name` + marketplace `name` |
| Claude install doc (future) | `buck-workflow@evilbuck` | **Conflict** with user OMP id — one shared `.claude-plugin/marketplace.json` forces a single plugin `name`; pick one and update Claude section to match |

## Context used / assumptions

- **User request:** marketplace add `evilbuck/buck-workflow-pi`, install
  `buck-workflow-pi@evilbuck`; docs and README must reflect this clearly.
- **CLI grammar:** OMP plugin IDs are `name@marketplace` (see oh-my-pi
  `buildPluginId`). The install command is a **single** target:
  `omp plugin install buck-workflow-pi@evilbuck`, not a two-argument form.
- **Verified locally (2026-12-04):** `omp plugin marketplace add
  <this-repo>` fails today with:
  `Marketplace catalog not found at …/.omp-plugin/marketplace.json or
  …/.claude-plugin/marketplace.json`. The gap is missing catalog files, not
  OMP CLI support.
- **Existing packaging:** Root `package.json` already declares `omp.extensions`,
  `omp.commands`, and `omp.skills`; `commands/` symlinks mirror `prompts/` for
  slash-command discovery (`.context/2026-06-05.cross-platform-extension-loading/`).
- **Codex vs OMP:** `.agents/plugins/marketplace.json` serves **Codex only**
  (`scripts/codex-plugin.test.ts`). OMP reads `.omp-plugin/marketplace.json`
  or `.claude-plugin/marketplace.json` at the marketplace repo root — a
  separate catalog is required; do not repurpose the Codex file for OMP.
- **Reference marketplace:** `mattpocock/skills` — catalog name `mattpocock`,
  plugin `mattpocock-skills`, `source: "./"`, plus root
  `.claude-plugin/plugin.json` for Agent Plugins skill paths.
- **Prior plan scope flip:** `.context/2026-06-10.agent-install-instructions/`
  explicitly deferred marketplace publishing; this plan implements that hook for
  OMP only.

## Decision closure

**Selected course:** Add a Claude Code–compatible OMP marketplace catalog at
`.claude-plugin/marketplace.json` (with optional `.omp-plugin/` mirror only if
OMP-specific fields are ever needed). Point the sole plugin entry at repo root
(`source: "./"`) so marketplace installs load the full Pi/OMP package
(`extensions/`, `skills/`, `commands/`) via existing `package.json#omp`. Keep
Codex’s `.agents/plugins/marketplace.json` unchanged. Document marketplace
install as the primary OMP path in README and `agent-install_instructions.md`.

**Evidence:** OMP `fetchMarketplace` catalog paths; local `omp plugin
marketplace add` error on current tree; mattpocock and employ-hal catalog
shapes; root `package.json` `omp` manifest already complete for plugin install.

**Excluded scope:** Publishing to Claude Code’s official marketplace; npm
registry publish; changing Codex bundle inventory; rewriting
`scripts/install.ts` bootstrap (remain a separate optional step);
Windows symlink portability for `commands/` (pre-existing deferral).

**Next action:** Implement catalog + tests, then verify end-to-end with local
path marketplace add/install before doc updates.

## Assumptions ledger

| id | statement | status | blocking | evidence / validation_path |
|---|---|---|---|---|
| A-1 | Marketplace catalog `name` must be `evilbuck` so installs use `@evilbuck` | deferred | yes | Confirm with user if they intended a different marketplace slug; default matches GitHub org and user examples |
| A-2 | Plugin catalog entry `name` must be `buck-workflow-pi` (not `buck-workflow`) | deferred | yes | User specified `buck-workflow-pi@evilbuck`; mismatched name breaks their install command |
| A-3 | Root `source: "./"` + `package.json#omp` is sufficient without a root `plugin.json` | deferred | yes | After catalog lands: `omp plugin marketplace add .` + `omp plugin install buck-workflow-pi@evilbuck --dry-run` (if supported) or real install in throwaway OMP config; if slash commands/skills/extensions missing, add minimal `.claude-plugin/plugin.json` mirroring mattpocock skill paths |
| A-4 | `omp plugin marketplace add evilbuck/buck-workflow-pi` resolves GitHub repo after push | validated | no | OMP CLI accepts `owner/repo` shorthand (same as mattpocock list output) |

## Material risks

| failure_mode | impact | mitigation | rollback_or_fallback | validation_path |
|---|---|---|---|---|
| Catalog/plugin name typo | User commands fail; bad first impression | Unit test asserts `name`, plugin id, and `source`; copy-paste verify block in docs | Fix catalog + `omp plugin marketplace update` | Vitest + manual `omp plugin discover` after local add |
| Marketplace install skips bootstrap `AGENTS.md` | Durability conventions not global until `install.ts` | Docs: explicit optional `bun …/scripts/install.ts --harness omp` after plugin install | User runs git install path | README “Important” callout |
| Plugin name ≠ package.json `name` (`buck-workflow`) | Confusion in `omp plugin list` | Document both: marketplace id `buck-workflow-pi@evilbuck`, npm-style name `buck-workflow` in troubleshooting | N/A | `omp plugin list` after install |

## Scope

**In scope**

1. **Marketplace catalog** — `.claude-plugin/marketplace.json`:
   - `name`: `evilbuck`
   - `owner.name`: Evil Buck / repository owner (consistent with GitHub)
   - `metadata.description`: Buck Workflow for OMP
   - One plugin entry:
     - `name`: `buck-workflow-pi`
     - `source`: `./`
     - `description`, `keywords`, `category` (Productivity / engineering)
     - Optional `version` aligned with `package.json` version when useful for
       `omp plugin upgrade` (OMP prefers `.claude-plugin/plugin.json` version
       when present — add only if upgrade story matters in v1)
2. **Optional root `.claude-plugin/plugin.json`** — only if A-3 fails
   verification; otherwise defer to avoid duplicating `package.json#omp`
   surfaces.
3. **Tests** — extend or add Vitest coverage (e.g.
   `scripts/omp-marketplace.test.ts` or a case in an existing install test):
   - Catalog file exists and parses
   - `name` === `evilbuck`
   - Contains plugin `buck-workflow-pi` with `source` `./`
   - Root `package.json` has non-empty `omp.extensions` and resolvable paths
4. **Documentation**
   - `README.md`: OMP subsection with marketplace commands **first** (copy-paste
     block), then `omp install git:github.com/evilbuck/buck-workflow-pi` as
     alternate; link to `agent-install_instructions.md`
   - `agent-install_instructions.md`: replace “future marketplace” wording; full
     marketplace + verify steps (`omp plugin marketplace list`, `omp plugin
     list`, `/b-` completion, `omp -p '/extensions'`)
   - `docs/oh-my-pi.md`: add **Plugins / marketplace** section with same
     commands and pointer to extension-loading doc
   - `docs/extension-loading.md` (if it claims no OMP marketplace): short note
     that OMP marketplace catalog lives under `.claude-plugin/`, distinct from
     Codex `.agents/plugins/`
5. **End-to-end verification** (implementation phase): from repo root after
   catalog commit:
   - `omp plugin marketplace add .` (or temp clone path)
   - `omp plugin install buck-workflow-pi@evilbuck`
   - Confirm extensions, skills, and `/b-plan` (or equivalent) resolve

**Out of scope**

- Codex marketplace or `.agents/plugins/marketplace.json` changes
- `plugins/buck-workflow` curated Codex bundle changes
- CI job that pings live GitHub marketplace (optional follow-up)
- Automating `omp plugin marketplace add evilbuck/buck-workflow-pi` in CI

## Affected files

| File | Change |
|---|---|
| `.claude-plugin/marketplace.json` | **New** — OMP marketplace catalog |
| `.claude-plugin/plugin.json` | **Maybe new** — only if A-3 requires Agent Plugins manifest |
| `scripts/omp-marketplace.test.ts` (or similar) | **New** — catalog contract tests |
| `README.md` | Marketplace-first OMP install |
| `agent-install_instructions.md` | OMP marketplace section |
| `docs/oh-my-pi.md` | Marketplace install + verify |
| `docs/extension-loading.md` | Note OMP vs Codex marketplace locations (if contradictory today) |

## Implementation steps

1. **Author `.claude-plugin/marketplace.json`** using mattpocock/employ-hal
   shape; set marketplace `name` to `evilbuck` and plugin `name` to
   `buck-workflow-pi`; `source: "./"`.
2. **Add Vitest contract test** for the catalog and `package.json#omp`
   path resolution (mirror `scripts/codex-plugin.test.ts` style).
3. **Verify locally:** `omp plugin marketplace add <repo>` →
   `omp plugin install buck-workflow-pi@evilbuck` → `omp plugin list` and
   session smoke (`/b-plan` or `omp -p '/extensions'`). If discovery gaps,
   add minimal `.claude-plugin/plugin.json` and re-verify (resolve A-3).
4. **Update README** — above-the-fold OMP install: marketplace block in Install
   section (not buried in harness table).
5. **Update `agent-install_instructions.md`** — OMP section: marketplace as
   recommended; git install + `-l` project scope + bootstrap as subsections.
6. **Update `docs/oh-my-pi.md` and `docs/extension-loading.md`** as scoped.
7. **`/b-review`** against this plan; **`/b-build`** only if review finds
   catalog/doc gaps.

## Acceptance criteria

- [x] Repository contains a valid `.claude-plugin/marketplace.json` (or
      `.omp-plugin/marketplace.json`) with marketplace name `evilbuck` and
      plugin `buck-workflow-pi` sourcing repo root.
- [x] Local verification: `omp plugin marketplace add <path>` succeeds;
      `omp plugin install buck-workflow-pi@evilbuck` installs the plugin.
- [x] Vitest includes an automated check for catalog shape and required fields.
- [x] README Install section shows marketplace commands prominently for OMP.
- [x] `agent-install_instructions.md` documents the same commands without
      “future” deferral language.
- [x] After pushing to `evilbuck/buck-workflow-pi` on GitHub, a fresh machine
      can run `omp plugin marketplace add evilbuck/buck-workflow-pi` and install
      without a local clone (documented as release checklist; manual or maintainer
      smoke).

## Verification

| Check | Command / action |
|---|---|
| Catalog parse | Vitest marketplace test file |
| Local marketplace add | `omp plugin marketplace add .` from repo root |
| Local plugin install | `omp plugin install buck-workflow-pi@evilbuck` |
| Plugin surfaces | `omp plugin list`; `omp -p '/extensions'` in new session |
| Docs grep | No stale “future marketplace” for OMP in README / install doc |
| Guardrails | `bun run guardrails:check` after any code/test touch |

## Execution Instructions

Non-phased, bounded docs + packaging work. Suggested cycle:

1. Run `/b-build` against this plan (catalog, tests, docs).
2. Run `/b-review` against this plan.
3. If in-plan issues → `/b-iterate` → re-review.
4. If doc conventions changed → `/b-docs`.
5. `/b-save` → `/b-commit`.

`omp_execution`: omit (default single-session build).

## Recommended next step

Run `/b-build` to add the marketplace catalog, contract test, and documentation
updates, then verify with local `omp plugin marketplace add` / `install` before
claiming GitHub-remote readiness.

## Open questions

1. Confirm marketplace slug **`evilbuck`** and plugin id **`buck-workflow-pi`**
   (vs shorter `buck-workflow@evilbuck`) — plan follows the user’s literal
   install id unless they choose otherwise.
2. Should v1 include root `.claude-plugin/plugin.json` proactively (mattpocock
   style) for upgrade/version display, or only if package-only install fails?