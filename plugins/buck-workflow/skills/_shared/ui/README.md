# Shared Visual QA & UI Capture Toolkit

Reusable browser preflight, isolated dev-server boot, capture hygiene, and
self-contained HTML verdict report helpers shared by
[`b-walk-ui`](../../b-walk-ui/SKILL.md) and [`b-qa`](../../b-qa/SKILL.md).

| File | Role |
|---|---|
| `setup.md` | Browser provider priority (OMP-native browser/computer tools → `agent-browser` CLI → local Playwright Chromium) and fail-closed `Blocked` guidance |
| `boot.md` | Isolated ephemeral-port dev server boot, temporary detached worktree boot for branch-vs-main diffs, and guaranteed teardown |
| `capture.md` | Deterministic frame naming, viewport standards, frames-before-prose discipline, console/network capture, and secret redaction |
| `scripts/qa-manifest.ts` | Schema + invariant validator for `/b-qa` verdicts (proof required for `Pass`, 2 fresh retries required for `Fail`) and `/b-walk-ui` non-judgmental manifests |
| `scripts/render-qa-html.ts` | CLI & library rendering one self-contained, zero-network filterable HTML QA verdict doc (`Pass` / `Pass with observations` / `Fail` / `Not run`) and objective `/b-walk-ui` Markdown tables |
