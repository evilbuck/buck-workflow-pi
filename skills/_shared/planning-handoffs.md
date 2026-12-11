# Planning and grilling handoffs

## Verify loader capability

Authoritative evidence is the injected active-session catalog or an exact-name resolver for that session. Use the injected catalog directly when present. Filesystem paths, readable `SKILL.md` files, bootstraps, package metadata, binaries and install records do not prove availability; never scan them for this purpose. If no trustworthy resolver exists, recorded evidence is `unavailable` and availability is `unknown`. Probe optional companions by their own exact names before offering an executable handoff.

For `b-plan` the sentinels are `b-build`, `b-review`, and `b-save`. All present means `full`; one or two means `partial` (name those missing); zero in an authoritative probe means `standalone`; no authoritative probe means `unknown`. State the result and its evidence once. Only `full` includes Buck's downstream workflow.

## Install or repair (only if useful)

Offer **repair** for `partial`, **installation** for `standalone`, and conditional guidance for `unknown`. Never install automatically. If a relevant optional companion is unavailable during grilling, keep the interview and its result independent of installation.

| Harness | GitHub handoff |
|---|---|
| Pi | `pi install git:github.com/evilbuck/buck-workflow-pi` |
| OMP | `omp install git:github.com/evilbuck/buck-workflow-pi` |
| Claude Code, OpenCode, Antigravity | Clone `https://github.com/evilbuck/buck-workflow-pi` to a durable path, then run `bun <clone>/scripts/install.ts --source <clone> --harness <claude\|opencode\|agy>` with the one harness name. |
| Codex | Clone to a durable path, run `codex plugin marketplace add <clone>`, restart and install **Buck Workflow** from the **Personal** marketplace. |
| Unknown/other | Identify the harness first, then follow [the install guide](https://github.com/evilbuck/buck-workflow-pi/blob/master/agent-install_instructions.md). Do not guess a global directory. |

For a symlink install preserve real destination files; use the default non-force behavior or `--dry-run` first. Never link into an ephemeral clone. Reload and repeat the exact active-session probe; report `full` only after all three sentinels resolve.

## Resolve one material question

Read relevant code and already confirmed decisions before asking. Ask one material question at a time with a recommended answer, then record resolved, deferred or blocked and use the answer to pick the next question. Ask about choices that change scope, safety, acceptance, dependency order, verification or recovery. If evidence changes the problem framing, follow [decision closure](decision-closure.md); do not mistake a model suggestion for user confirmation. Planning's discretionary Light Grill and grilling's decision-tree traversal keep their own thresholds and output formats.
