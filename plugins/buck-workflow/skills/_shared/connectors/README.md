# Buck connectors

Resolve the checkout's backend with [config.ts](../scripts/config.ts) before using a connector. Use the matching contract:

| Connector | Operations | Default |
|---|---|---|
| [code_host](code-host.md) | `pr-create`, `pr-view`, `pr-comments`, `pr-review`, `branch-diff` | GitHub |
| [issue_tracker](issue-tracker.md) | `issue-list`, `issue-view`, `issue-create`, `issue-comment`, `issue-label` | GitHub |
| [logs](logs.md) | `errors-since`, `tail`, `query`, `trace-request` | Disabled |

See [config keys](config-keys.md) for selectors, merge order and presence-only auth hints. An adapter is an already-available, trusted harness tool or the documented built-in path. Configuration selects a backend; it cannot register tools, run a command, set a URL/credential, or authorize any action.

Resolve an explicit repository/project and stable object identity before reads or writes. Prefer the selected backend's native tool when the current harness actually exposes it and it meets the operation's guarantees. The built-in GitHub paths prefer OMP `pr://` and `issue://` for reads those views cover, and use the pinned CLI path for unavailable or insufficient capabilities. A read error is not absence; a partial view is not an exhaustive list. Never retry an ambiguous mutation through another tool. Report the missing capability/configuration and stop rather than guessing a destination, falling through to another vendor, or broadening authority.

Verify mutations by the returned destination/identity and, when the workflow requires it, read back that same object. Suppress raw auth and subprocess errors; record only the safe diagnostic and the operation/target needed to reconcile. Do not print config contents or secret values, pass secret values as arguments, or ask an agent to obtain them.
