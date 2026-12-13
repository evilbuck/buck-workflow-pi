---
status: active
date: 2026-12-11
subject: 2026-12-11.workflow-reorg-and-tommy-adoptions
plan: plan-workflow-reorg-and-tommy-adoptions.md
phases_overview: plan-workflow-reorg-and-tommy-adoptions-phases.md
---

# Contract & Rules: Buck Workflow Reorganization & Tommy Adoptions

> Authoritative contract for all 7 phases of `2026-12-11.workflow-reorg-and-tommy-adoptions`. Every phase agent reads this file before making edits. When code or a review finding disagrees with a rule below, stop and ask — never silently edit a rule or weaken a test to make a phase pass.

---

## 1. Skill Taxonomy & Output Contract

- **Flat discovery, explicit tiers:** Harnesses (OMP, Pi, Claude Code, Codex, Antigravity) discover skills at `skills/<name>/SKILL.md`. Keep flat paths; declare structure in `skills/manifest.json`:
  - `composite` — orchestrates one or more atomic skills or stages (e.g., `code-review`, `b-pr`, `fix-pr`, `b-full-orchestration`).
  - `atomic` — single-purpose reusable skill with a sharp job (e.g., `teach-me`, `plain-english`, `review-simplicity`, `b-walk-ui`, `b-qa`).
  - `supporting` — shared internal library/partials (`_shared`).
- **Opt-in `extras/`:** Personal or non-SDLC skills (`manage-herdr-panes`, `product-tour`) live under `extras/skills/` (and `extras/prompts/` if applicable). Default `scripts/install.ts` excludes `extras/`; `--extras` opts in.
- **One command per verb:**
  - User-invoked workflows get **one** canonical prompt in `prompts/<name>.md` + symlink in `commands/<name>.md`.
  - No `-improved` duplicate commands (`/b-commit`, `/b-pr`, `/b-save` each run their deterministic extension transparently when loaded and fall back to the portable skill otherwise).
  - Model-invoked contracts (`b-proof-of-done`, `_shared`, `codebase-design`, `writing-for-agents`) stay skill-only (no `prompts/` wrapper).
- **Explicit skill output & side-effect boundary:**
  - Every `SKILL.md` states clearly what it reads, what it writes (`.context/`, repo files, external tracker, or strictly read-only), and what proof it emits (`b-proof-of-done`).
  - Keep `SKILL.md` focused and readable; extract repeated cross-skill boilerplate into `skills/_shared/` partials rather than copy-pasting.
  - Once Phase 5 lands, connector-using skills (`b-pr`, `fix-pr`, `b-triage`, merged backlog/issue, `b-qa`, `b-walk-ui`) keep vendor CLI/API syntax in `skills/_shared/connectors/`, not in `SKILL.md`.

---

## 2. OMP-First & Multi-Harness Invariants (Never Break)

- **Protected live extensions:** `extensions/sql-memory/` and `extensions/turn-memory/` are actively used in OMP. Never delete, unwire, or break their imports or tests. Also preserve `workflow-state`, `buck-models`, `token-attribution`, `code-review-iteration`, `fix-pr-feedback`, `jev-tool`, `b-save`, `b-commit-improved`, `b-pr-improved`, `state_machine`, and `typed-output`.
- **Zero-config GitHub defaults:** With no `.buck/config.json`, GitHub workflows work out of the box using OMP's `issue://`/`pr://` URLs (falling back to `gh` CLI on non-OMP harnesses). Never gate basic usage behind a mandatory setup wizard.
- **Codex plugin parity:** `plugins/buck-workflow/` must stay in 1:1 sync with `skills/` at the end of every phase (`scripts/codex-plugin.test.ts` green).
- **Installer integrity:** `bun scripts/install.ts --verify` must pass on every phase.
- **Credentials safety:** Connector auth checks verify env-var presence only and never print secrets or write tokens into `.buck/config.json`.

---

## 3. Consolidation & No-Sprawl Rules

- **No second way to do one thing:** When a skill, prompt, command, or extension is removed or merged into another, delete the replaced artifact and update **every** active reference (`skills/`, `prompts/`, `commands/`, `extensions/`, `docs/`, `AGENTS.md`, `GLOBAL_OR_PROJECT-AGENTS.md`, `README.md`, `plugins/buck-workflow/`) in the **same phase commit**. Historical `.context/` archives are left untouched.
- **Each fact lives in one place:** Shared protocols, tone guides, connectors, and UI capture helpers live in `skills/_shared/` and are referenced by path, not duplicated across skills.
- **Explicit scope discipline:**
  - Tommy #5 (Feature Rules, 10-Item Readiness, Product Handoff Hold Gate) is **out of scope** (backlogged in `.context/backlog/items/tommy-feature-rules-readiness-handoff.md`).
  - Tommy #4 (`/b-logs`, `/b-console-trace`) is **gated** pending user approval (Phase 5 prepares the `logs` connector seam only).

---

## 4. Verification, Scenarios & Proof Contract

Every phase must pass **both** automated gates and plain-language behavioral scenarios before `status: completed` is stamped:

1. **Automated gates:**
   - `bun run test` using the latest stable Bun configured in `mise.toml` and CI (100% green, explicitly covering `extensions/sql-memory/`, `extensions/turn-memory/`, `extensions/index.test.ts`, `scripts/codex-plugin.test.ts`, and `scripts/manifest.test.ts` from Phase 4 onward). Use `bun --bun vitest run <paths>` for focused Vitest suites; raw `bun test` is only for the explicitly selected Bun-native suites.
   - `bun run guardrails:check` (all required gates green)
   - `bun scripts/install.ts --verify`
   - `rg` sweep confirming zero dangling active references to removed/renamed items
2. **Plain-language scenarios (checked per `b-proof-of-done`):**
   - *Phase 1:* None of the 12 removed items exist in active `skills/`, `prompts/`, `commands/`, `extensions/`, or `plugins/buck-workflow/`; `manage-herdr-panes` and `product-tour` live under `extras/`; `sql-memory` and `turn-memory` tests pass untouched.
   - *Phase 2:* `/b-commit`, `/b-pr`, and `/b-save` each invoke their deterministic extension in Pi/OMP and fall back to their portable skill without extensions; no `-improved` prompts/commands remain.
   - *Phase 3:* `code-review` handles `universal`, `adversarial`, and `release` modes; `fix-pr --plan-only` replaces `b-pr-review-2-issues`; `b-plan` updates an existing plan in place; backlog + issue creation live in one skill; `b-brainstorm` and `b-arch-qa` stay distinct.
   - *Phase 4:* `skills/manifest.json` accounts for 100% of `skills/` and `extras/` with zero broken `uses` edges; `scripts/install.ts --dry-run` excludes `extras/`, while `--dry-run --extras` includes them.
   - *Phase 5:* With no `.buck/config.json`, GitHub operations resolve with zero setup; with a custom `.buck/config.json` + `.buck/config.local.json`, local overrides win without leaking secrets.
   - *Phase 6:* `/b-pr` uses `teach-me` structure; `/b-diagnose` supports `plain-english` RCA summaries; `code-review --mode=simplicity` runs the Challenger/Defender/Judge court.
   - *Phase 7:* A live smoke run of `/b-walk-ui` and `/b-qa` against a local test page captures screenshots and renders a filterable HTML verdict doc (`Pass` / `Pass with observations` / `Fail` / `Not run`), and `b-proof-of-done` recognizes `/b-qa` verdicts as direct UI proof.
3. **Commit invariant:** One completed phase = one commit (`/b-review` → `/b-docs` if needed → `/b-save` → `/b-commit`).

---

## 5. Calls & Escalation Boundary

- **Reversible calls:** If a phase requires a local implementation choice not covered by these rules (e.g., helper filename, internal JSON key name, phrasing of a prompt template), make the simplest reversible call and record it in the phase's save/review notes with its **way out** (how to undo it).
- **One-way doors (stop and ask):** Never silently:
  - Delete or unwire any extension with live OMP usage (`sql-memory`, `turn-memory`, `workflow-state`, `buck-models`, etc.)
  - Change the invocation signature of a daily-driver command (`/b-commit`, `/b-pr`, `/b-build`, `/b-review`, `/b-plan`, `/b-phase`, `/b-save`, `/b-iterate`, `fix-pr`) in a breaking way
  - Weaken a test, lower a guardrail threshold, or edit a rule in this file to make a failing check pass.
