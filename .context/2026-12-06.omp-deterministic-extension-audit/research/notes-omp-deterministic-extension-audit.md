---
status: active
date: 2026-12-06
---

# Evidence notes

- **High confidence — merge provenance:** #72's PR description includes the #71 cleanup, but `1f02867^1` is already #71 (`fda3ed9`). First-parent comparison shows no deletes/renames in #72 or #73. Use first-parent comparisons when answering what landed, not narrative or a branch-wide compare.
- **High confidence — native memory is still wired:** exact registration survives before and after the merges; the current bundle still declares `./extensions/index.ts`. `workflow_state` is the intended trusted artifact surface; `sql_memory` is not a replacement.
- **High confidence — this session cannot call native memory:** the eval dispatch rejected the tool name. The local config explicitly disables the extension module while keeping prompts. That does not establish storage corruption, only missing native access.
- **Confirmed compatibility blocker, unresolved historical cause:** OMP 19.4.7 rejects the current bundle's eager legacy TUI import. PR #78's patch fixed that in isolation. Neither the local config comment nor the probe establishes when or why the host disable was originally added.
- **Correction:** an earlier answer misidentified the prompt as global `~/.omp/agent/commands/` content and recommended applying via chezmoi. The plugin link and direct `chezmoi source-path` results supersede those claims. `omp -p '/extensions'` produced a model response, not a loaded-extension inventory; it is not runtime evidence.
