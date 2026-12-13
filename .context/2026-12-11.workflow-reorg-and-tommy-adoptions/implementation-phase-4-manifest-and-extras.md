---
status: completed
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
phase: 4
---

# Phase 4 implementation — skill manifest and opt-in installer extras

Branch: `t3/workflow-reorg-tommy-adoptions`. Parent HEAD observed before edits: `4a309697555f9e3b4ba90aeefc1a5c41620ec818`. Implementation stage only; no phase acceptance/status updates, docs edits, save, commit, or push.

## Changed files

- `skills/manifest.json` — core and extras taxonomy, direct uses, required/optional connectors, prompt targets and their runtime overlays, Codex copy markers and plugin-only aliases.
- `scripts/manifest.test.ts` — exact inventory, edges, connector validity, prompt/command and runtime registration parity, and intentional Codex bundle parity including entrypoint content.
- `scripts/codex-plugin.test.ts` — remove the duplicate hard-coded inventory and duplicate copy-presence checks now covered by the manifest test; keep marketplace, plugin metadata, and runtime checks.
- `scripts/install.ts` — opt-in discovery of extras on the existing supported surfaces; add exact opt-in link verification without changing missing-core behavior. Core entries and Antigravity aliases take precedence. A later default run neither enumerates nor prunes installed extras.
- `scripts/install.test.ts` — isolated CLI coverage and packed tarball assertions; isolate the existing package test's HOME and disable package install lifecycle scripts.
- `package.json` — include `extras/` in the distributed CLI package without changing package discovery defaults.
- `tsconfig.json` — include the new manifest test in the project's TypeScript check.

## Installer blast radius

Audited `scripts/install.ts` from `main` through harness selection, shared enumeration, `ensureSymlink`, `relink`, `runVerify`, and the separate `hooks` branch. A plain install selects every detected harness; explicit `--harness` selects only the named harnesses, including undetected ones. Write targets for regular install are the Pi/OMP/Codex bootstrap files, Claude/OpenCode/Grok bootstrap and per-item skill/command links, and Antigravity bootstrap and per-item skill links (including the two existing aliases). Cursor writes nothing. `--extras` adds entries to those existing per-item surfaces only; there are no package registrations or new config files. Install can create missing parent directories and replace stale symlinks; without `--force` it does not replace real files, and it does not prune removed entries. Links store absolute checkout paths; reinstall from the new source if moved. The separate `hooks` command would write or remove a managed `pre-push` launcher and was not invoked. `--dry-run` and `--verify` are read-only. All installer tests and smoke commands used temporary HOME/targets, with the package manager install prefix and cache isolated; no host configuration was modified by the installer.

## Acceptance evidence

All Bun commands used `PATH="$(mise where bun@latest)/bin:$PATH"` (Bun `1.4.5`).

- “skills/manifest.json classifies every directory under skills/ as composite, atomic, or supporting, with stage, uses edges, prompt/command surface, and required/optional connectors.” → `bun --bun vitest run scripts/manifest.test.ts scripts/install.test.ts scripts/codex-plugin.test.ts scripts/commands-mirror.test.ts extensions/index.test.ts` exited 0, **5 files / 120 tests passed**. The inventory contains 48 core entries (including `_shared`), 2 extras, 57 declared uses edges, 36 core prompts and 1 extra prompt; parity tests checked valid stages/types/connectors and exact `has_prompt` membership.
- “scripts/manifest.test.ts fails if any skill is unregistered, any uses edge points to a missing skill, any prompt/command points to a missing skill, or plugins/buck-workflow/ is out of sync.” → Same focused Vitest command passed; Pi and OMP each registered the four overlapping runtime commands against the package entrypoints (`b-commit`, `b-pr`, `b-save`, `code-review`); the Codex surface matched 25 canonical copies and 2 plugin-only aliases. In an isolated temp copy, `bun --bun "$repo/node_modules/vitest/vitest.mjs" run scripts/manifest.test.ts -t "$title"` rejected each independently applied mutation: undeclared `phase4-undeclared` directory, `_shared` edge to `phase4-no-such-skill`, prompt target `skills/phase4-no-such-skill/SKILL.md`, and edited Codex copy of `b-plan`.
- “scripts/install.ts supports an opt-in --extras flag that links extras/skills/ (and leaves extras/ excluded on default install); --verify passes.” → In temporary HOME, `bun "$source/scripts/install.ts" --source "$source" --harness claude,opencode,grok,agy,omp,pi,codex` ran with `--dry-run` (0 extras), `--dry-run --extras` (11 extras; HOME still empty), no flags (core install), `--verify` (exit 0), `--extras` (11 linked, 0 relinked, 309 unchanged), `--verify --extras` (exit 0), and `--extras` again (0 linked, 0 relinked, 320 unchanged). `readlink` checked Claude's `product-tour.md` and Antigravity's unchanged `b-commit` alias. The installer test also proved the opt-in verifier rejects a missing extra and a wrong same-checkout target without repairing either; default verification ignores extras. The packed-package test inspected `bun pm pack --ignore-scripts` output with `tar -tzf` and found the manifest, both extra skills, and the extra prompt.
- “bun run test and bun run guardrails:check pass.” → Not run in this stage; the assigned supervisor owns these two gates. Focused tests above are not a substitute.

Additional scoped checks: `bun node_modules/typescript/bin/tsc --ignoreConfig --noEmit --strict --target es2022 --module nodenext --skipLibCheck --types node scripts/install.ts scripts/install.test.ts scripts/manifest.test.ts scripts/codex-plugin.test.ts` exited 0; `lizard -l typescript -C 10 -w scripts/install.ts scripts/manifest.test.ts` exited 0 with no warnings.

## Draft commit (for the parent only)

`feat(installer): add a skill manifest and opt-in extras`

- Validate the flat skill catalog, prompt routing, and curated Codex bundle.
- Ship extra skills and prompts without adding them to default install surfaces.
