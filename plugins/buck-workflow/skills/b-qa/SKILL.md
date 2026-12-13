---
name: b-qa
description: Interactively pressure-test a live UI against criteria, tickets, or smoke lists; retry Fails twice from a fresh start; never call Pass without screenshot/log proof; produce a self-contained filterable HTML QA verdict doc (Pass / Pass with observations / Fail / Not run).
---

# b-qa: Interactive Live Visual QA & Verdict Report

Pressure-test a live UI against acceptance criteria, a ticket/PR, or a smoke
list and emit one self-contained, filterable HTML verdict report backed by
direct visual and runtime evidence.

## Core Invariants

1. **Never edits product code or auto-files tickets.** Strictly read-only on
   source files and external trackers.
2. **Never calls `Pass` without proof.** Every `Pass` or
   `Pass with observations` check requires direct, current screenshot/GIF or
   console/network log evidence captured after the last edit.
3. **Retry `Fail` twice from a fresh start.** Before assigning `Fail`, tear
   down page/session state and re-run the exact reproduction twice
   (`retries >= 2`) from a fresh start to separate real defects from flakes.
4. **Four exact verdicts only:** `Pass`, `Pass with observations`, `Fail`, or
   `Not run`. Never invent softer labels or silently drop checks.
5. **Fail closed on missing browser tooling:** never skip visual QA or mark
   criteria `Pass` from code inspection. Report `Blocked` per
   [../b-proof-of-done/SKILL.md](../b-proof-of-done/SKILL.md) with exact setup
   steps from [../_shared/ui/setup.md](../_shared/ui/setup.md).

## Read, Write, and Proof Boundary

- **Reads:** live app URL or isolated local boot, criteria text/file, or
  ticket/PR details fetched through the configured
  [issue_tracker](../_shared/connectors/issue-tracker.md) or
  [code_host](../_shared/connectors/code-host.md) connector (keep all vendor
  CLI/API syntax in `skills/_shared/connectors/`).
- **Writes:** captured PNG/GIF frames, redacted console/network logs,
  `qa-manifest.json`, and one self-contained filterable HTML verdict doc
  rendered by `skills/_shared/ui/scripts/render-qa-html.ts`. Never edits
  product code, commits, pushes, or creates remote issues.
- **Proof:** the validated `qa-manifest.json` + rendered HTML verdict doc
  satisfies [../b-proof-of-done/SKILL.md](../b-proof-of-done/SKILL.md) as
  direct UI proof for checks marked `Pass` / `Pass with observations`; any
  `Fail` or `Not run` leaves the corresponding outcome unproven.

## Modes

| Flag | Behavior |
|---|---|
| `--criteria=<ticket\|file\|'text'>` | Load acceptance criteria from a ticket/PR (via configured connector), a local Markdown/plan file, or inline text, and test each criterion interactively. |
| `--smoke` | Pressure-test core routes, primary forms/controls, navigation, responsive viewports, and zero console/network error invariants. |
| `--before-after` | Boot the base branch in a temporary detached worktree and the current branch on separate ephemeral ports per [boot.md](../_shared/ui/boot.md), verifying changed behavior side-by-side. |

## Procedure

### 1. Browser Preflight & Criteria Intake

1. Run the provider check in [../_shared/ui/setup.md](../_shared/ui/setup.md)
   (OMP-native browser/computer tools → `agent-browser` CLI → local Playwright
   Chromium). If none is available, stop and report `Blocked` with the exact
   unblock command.
2. Collect the check list from `--criteria`, `--smoke`, or `--before-after`.
   When `--criteria` names a ticket or PR, read it through the configured
   [issue_tracker](../_shared/connectors/issue-tracker.md) or
   [code_host](../_shared/connectors/code-host.md) adapter.

### 2. Boot Target(s) & Guarantee Teardown

Follow [../_shared/ui/boot.md](../_shared/ui/boot.md) for ephemeral ports,
PID tracking, health polling, and guaranteed `finally` / `trap` cleanup (plus
detached base worktree cleanup for `--before-after`).

### 3. Execute Checks & Capture Proof

For each check, follow [../_shared/ui/capture.md](../_shared/ui/capture.md):
- Drive the real UI interactions and capture screenshots/GIFs plus console and
  network error logs (redacting any secrets to `<REDACTED>`).
- Inspect the captured frames directly before assigning a verdict.
- **Passing check:** assign `Pass` (or `Pass with observations` when minor
  non-blocking issues appear, listing them in `observations[]`) **only** with
  attached screenshot/GIF or log evidence.
- **Failing check:** reset session/page state and re-run from a fresh start
  twice (`retries >= 2`). Record `Fail` only if the defect reproduces; if it
  was transient, record what happened accurately in `notes` and `observations`.
- **Blocked / skipped check:** assign `Not run` with the exact blocker in
  `notes`.

### 4. Validate & Render Self-Contained Filterable HTML Verdict Doc

Write `qa-manifest.json` in the capture directory and render the self-contained
HTML report (which validates every invariant — rejecting unproved `Pass` and
unretried `Fail` — and embeds local screenshots as base64 data URIs):

```bash
bun skills/_shared/ui/scripts/render-qa-html.ts <capture-dir>/qa-manifest.json <capture-dir>/qa-report.html
```

Resolve the script relative to the loaded skill directory (`../_shared/ui/scripts/render-qa-html.ts`).

**Done when:** all spawned dev servers and temporary worktrees are cleaned up,
`render-qa-html.ts` exits `0` with the JSON verdict summary, and the output
HTML path plus verdict counts (`Pass` / `Pass with observations` / `Fail` /
`Not run`) are reported to the user.
