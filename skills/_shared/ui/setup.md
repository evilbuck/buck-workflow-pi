# UI Capture Setup & Browser Provider Preflight

Run preflight **before** attempting any capture. Resolve the first available
browser provider in priority order:

| Priority | Provider | Detection | Notes |
|---|---|---|---|
| 1 | **OMP-native browser / computer tools** | Harness exposes browser/computer tools in the active session | Preferred on OMP. Supports live DOM snapshots, clicks, console inspection, and screenshots directly. |
| 2 | **`agent-browser` CLI** | `command -v agent-browser` exits `0` | Portable CLI fallback across Pi, Claude Code, Codex, and OpenCode. |
| 3 | **Local Playwright Chromium** | Project has `playwright` / `@playwright/test` and an installed Chromium binary | Deterministic fallback for local headless verification and smoke captures. |

## Fail-Closed Rule (Never Silently Skip)

If **none** of the providers above is available:

1. Stop immediately — never fabricate screenshots, infer visual appearance from
   source code, or mark visual criteria `Pass`.
2. Report `Blocked` per [`b-proof-of-done`](../../b-proof-of-done/SKILL.md) and
   record affected QA checks as `Not run`.
3. Surface the concrete unblock action for the user's harness:
   - **OMP:** enable OMP's browser/computer capability in the session settings.
   - **Portable CLI (`agent-browser`):** install `agent-browser` (`npm install -g agent-browser` or project package manager) and verify `agent-browser --help`.
   - **Local Playwright fallback:** run `bunx playwright install chromium` (or `npx playwright install chromium`).
