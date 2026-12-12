# Connector configuration

All keys are optional. Buck uses the current Git checkout root (including linked worktrees), or the current directory outside Git. It overlays defaults → `.buck/config.json` → `.buck/config.local.json`. A local key replaces the shared key; omitted local keys inherit. Keep the local file gitignored in your project and put **no secrets in either file**.

| Key | Values | Default |
|---|---|---|
| `code_host` | `github`, `gitlab`, `bitbucket` | `github` |
| `issue_tracker` | `github`, `gitlab`, `linear`, `jira`, `local` | `github` |
| `logs` | `null`, `datadog`, `grafana`, `sentry` (contract only) | `null` |

For example, a project can set `{ "issue_tracker": "linear" }` while a personal checkout can set `{ "issue_tracker": "jira" }` locally. The code host remains GitHub. Backend selection does not install or configure the corresponding tool. Unknown keys or values, non-objects, malformed/unreadable files and symlinks fail closed. Both layers must independently validate; a valid override cannot mask an invalid shared file.

```sh
bun <shared-dir>/scripts/config.ts get issue_tracker
bun <shared-dir>/scripts/config.ts auth issue_tracker
```

`get <dotted.key>` returns a JSON value. The current schema has three top-level leaves, so nested or unknown keys fail. `auth` returns only a JSON boolean for presence of a known non-empty environment variable for the selected backend:

| Backend | Env presence hints |
|---|---|
| GitHub | `GH_TOKEN` or `GITHUB_TOKEN` |
| GitLab | `GITLAB_TOKEN` or `GLAB_TOKEN` |
| Bitbucket | `BITBUCKET_TOKEN` |
| Linear | `LINEAR_API_KEY` |
| Jira | `JIRA_API_TOKEN` |
| Datadog / Grafana / Sentry | `DD_API_KEY` / `GRAFANA_TOKEN` / `SENTRY_AUTH_TOKEN` |
| Local / disabled | None |

A `true` is not proof of account, scope, or access; `false` does not rule out a native integration or saved CLI login. Do not run an auth command to inspect credentials. Report access failures from the requested operation with a safe message. Config does not supply environment names, shell snippets, arguments, endpoints, keys, or tokens.
