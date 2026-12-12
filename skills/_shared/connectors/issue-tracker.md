# Issue tracker adapter

Resolve `issue_tracker` using [config](config-keys.md). Repo guidance (`docs/agents/issue-tracker.md` and `triage-labels.md` if present) supplies the destination/project, whether PRs are a request surface, and label vocabulary. It does not override backend selection. If guidance is missing for ordinary GitHub filing, use the verified GitHub repository from the current checkout; triage may still require its label vocabulary. Fail closed on conflicting or ambiguous destinations. See [shared rules](README.md) for auth and mutation reconciliation.

| Operation | Contract |
|---|---|
| `issue-list` | Return canonical identities with requested state/label/search criteria. Account for pagination before claiming absence, uniqueness, or complete coverage. |
| `issue-view` | Return the identity, title, body, state, labels and relevant conversation; a partial result does not prove full history. |
| `issue-create` | Submit only the authorized destination, title, body and labels; return a canonical URL. Do not retry when creation is ambiguous. |
| `issue-comment` | Post the authorized body to the verified issue and return a comment identity. |
| `issue-label` | Inspect available labels, then apply/remove only named labels against the intended issue; read back the final labels. |

## GitHub

Prefer OMP `issue://OWNER/REPO/N` (or `issue://N` only for the verified current repo) for `issue-view`; use a registered native action for a write only if it takes the exact approved target and data. For missing capabilities use the following `gh` argument shapes with `GH_HOST=github.com` and `GH_PROMPT_DISABLED=1`:

| Operation | CLI fallback |
|---|---|
| `issue-list` | `gh issue list --repo github.com/OWNER/REPO --state STATE --json number,url,title,state,labels,updatedAt` with appropriate label/search filters; use paginated issue data when claiming completeness. |
| `issue-view` | `gh issue view N --repo github.com/OWNER/REPO --json number,url,title,body,state,labels,author,createdAt,updatedAt,comments` (paginate separately when verifying full conversation). |
| `issue-create` | `gh issue create --repo github.com/OWNER/REPO --title TITLE --body-file FILE` plus `--label LABEL` once per authorized existing label. |
| `issue-comment` | `gh issue comment N --repo github.com/OWNER/REPO --body-file FILE` |
| `issue-label` | `gh label list --repo github.com/OWNER/REPO`; then `gh issue edit N --repo github.com/OWNER/REPO --add-label LABEL --remove-label LABEL` with only the applicable options. |
| `issue-close` | `gh issue close N --repo github.com/OWNER/REPO` |

GitHub uses the same number space for PRs and issues. If an explicitly named target is a PR, use the [code host](code-host.md) after confirming its type. For `b-backlog --issue`, choose the creation operation **before** claiming a send and use exactly that operation once. Keep the existing GitHub attempt format so pending and acknowledged records remain reconcilable. Do not claim a send if the configured tracker lacks a matching durable receipt adapter.

## Local and other backends

`local` selects the Buck backlog through the configured workflow adapter, not a remote tracker. List/read the queue and linked artifacts there; create using [local backlog capture](../../b-backlog/SKILL.md). `.context/backlog/` is only the repo-files projection, never a fallback store. Local does not support remote comment/label/close operations or `--issue`. An unavailable remote tracker never silently turns a requested external issue into a local item.

`gitlab`, `linear` and `jira` select an already available tool for the corresponding project. Require the operation contract above, including destination, identity, approval and reconciliation. Missing prerequisite, operation or validated destination means stop; a different connector is never a substitute.
