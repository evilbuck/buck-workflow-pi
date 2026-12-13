---
name: b-walk-ui
description: Perform a non-judgmental visual tour or branch-vs-main before/after UI capture with screenshots/GIFs and plain objective notes (no Pass/Fail verdicts). Use for UI walkthroughs, branch visual diffs (--changes), or compact before/after PR screenshots (--changes --light).
---

# b-walk-ui: Objective Visual Tour & Before/After UI Capture

Capture and describe what a live UI actually renders — plainly, objectively,
and without grading it.

## Core Invariants

1. **Strictly non-judgmental.** Describe visible layout, text, states, and
   changes objectively. Never declare `Pass`, `Fail`, or approval verdicts.
2. **Frames before prose.** Inspect every captured screenshot or GIF directly
   *before* reading PR descriptions, plans, or ticket text so expectations
   never mask what is actually on screen.
3. **Flag oddities as "Worth a look" → `/b-qa`.** When something looks clipped,
   misaligned, blank, or unexpected, record it objectively under
   **Worth a look** and point to [../b-qa/SKILL.md](../b-qa/SKILL.md) for
   interactive verification.
4. **Never edit code or file tickets.**

## Read, Write, and Proof Boundary

- **Reads:** live UI URL or local branch/base checkout, shared UI toolkit docs
  ([setup](../_shared/ui/setup.md), [boot](../_shared/ui/boot.md),
  [capture](../_shared/ui/capture.md)), and (only *after* inspecting frames)
  optional PR/branch context via
  [../_shared/connectors/code-host.md](../_shared/connectors/code-host.md).
- **Writes:** captured PNG/GIF frames, a non-judgmental `walk-manifest.json`
  validated by `skills/_shared/ui/scripts/qa-manifest.ts`, and an objective
  Markdown walkthrough (`renderWalkMarkdown`). Never edits product code,
  commits, pushes, or mutates external trackers.
- **Proof:** every frame path cited in the walkthrough exists on disk and was
  inspected directly; if no browser provider is available, fail closed as
  `Blocked` with exact setup instructions from
  [../_shared/ui/setup.md](../_shared/ui/setup.md).

## Modes

| Invocation | Mode | Behavior |
|---|---|---|
| `/b-walk-ui <url>` | `tour` | Visit key routes and interactive states on `<url>`, capture screenshots/GIFs, and write objective per-frame notes. |
| `/b-walk-ui --changes` | `changes` | Boot the base branch in a detached temporary worktree and the current branch on separate ephemeral ports per [boot.md](../_shared/ui/boot.md), capture identical before/after frames, and render a side-by-side table. |
| `/b-walk-ui --changes --light` | `light` | Compact before/after capture of the primary changed views (1–4 frames) formatted as a drop-in Markdown table for `/b-pr` human descriptions. |

## Procedure

### 1. Browser Preflight

Run the provider check in [../_shared/ui/setup.md](../_shared/ui/setup.md)
(OMP-native browser/computer tools → `agent-browser` CLI → local Playwright
Chromium). If none is available, stop and report `Blocked` with the exact
setup command.

### 2. Boot Target(s) & Guarantee Teardown

Follow [../_shared/ui/boot.md](../_shared/ui/boot.md):
- For an explicit live URL, confirm reachability without restarting or stopping
  the operator's server.
- For `--changes` or `--light`, boot the base commit in a detached temporary
  worktree on ephemeral port `P1` and the current checkout on `P2`, with
  guaranteed cleanup (`finally` / `trap`) of both PIDs and the temporary
  worktree.

### 3. Capture & Inspect Frames Before Reading Prose

Follow [../_shared/ui/capture.md](../_shared/ui/capture.md):
- Capture settled desktop (`1440×900`) frames (plus mobile `390×844` when
  responsive layout changed) using deterministic filenames (`01-*.png` or
  `before-*.png` / `after-*.png`).
- Open and visually inspect every captured frame **before** reading PR or
  ticket descriptions. Draft plain objective descriptions of what appears on
  screen and note any visual oddities under `worthALook`.

### 4. Validate Manifest & Emit Walkthrough

Write `walk-manifest.json` matching `WalkManifest` in
`skills/_shared/ui/scripts/qa-manifest.ts` (no `verdict` / `Pass` / `Fail`
fields) and render the objective Markdown summary via the shared CLI:

```bash
bun skills/_shared/ui/scripts/render-qa-html.ts --walk <capture-dir>/walk-manifest.json <capture-dir>/walk-summary.md
```

Resolve the script relative to the loaded skill directory (`../_shared/ui/scripts/render-qa-html.ts`).
- For `tour`: per-frame headings, images, and objective notes.
- For `changes` / `light`: a `Before | After | Objective Notes` table ready for
  human review or `/b-pr` attachment.
- For any `worthALook` entries: append a `Worth a look (run /b-qa to verify)`
  list pointing to [../b-qa/SKILL.md](../b-qa/SKILL.md).

**Done when:** all spawned servers and temporary worktrees are cleaned up,
every cited frame exists and was inspected, and the objective walkthrough (with
zero Pass/Fail verdicts) is returned.
