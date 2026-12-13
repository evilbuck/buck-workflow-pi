# Code host adapter

Resolve `code_host` using [config](config-keys.md). Pass the intended repository and either a PR ID or an exact base/head pair; do not infer a push destination from the base repository. Return the canonical PR URL, repository, refs and OIDs as needed for the operation. See the [shared rules](README.md) for auth and fail-closed behavior.

## GitHub

Use explicit `OWNER/REPO` or `github.com/OWNER/REPO` for the repository in every operation. OMP reads use `pr://OWNER/REPO/N` (or `pr://N` only after verifying it resolves to the intended current repository). CLI examples are argument shapes, not strings to interpolate into a shell. Pin GitHub CLI fallback to `GH_HOST=github.com` and `GH_PROMPT_DISABLED=1`.

| Operation | Native / built-in fallback |
|---|---|
| `pr-view` | OMP `pr://` for orientation; `gh pr view [N] --repo github.com/OWNER/REPO --json number,title,state,url,headRefName,headRefOid,headRepository,headRepositoryOwner,isCrossRepository,baseRefName,baseRefOid` for pinned coordinates. Omit `N` to resolve the current branch, without checkout. |
| `pr-comments` | OMP `pr://` supports targeted inspection only. For `fix-pr` and online plan-only, use the exhaustive feedback path below. |
| `branch-diff` | OMP `pr://OWNER/REPO/N/diff`, or `gh pr diff N --repo github.com/OWNER/REPO`. For a single path, use `git diff BASE_OID...HEAD_OID -- PATH` on pinned objects, or the GitHub contents API pinned at `HEAD_OID`. The CLI diff has no path argument. |
| `pr-create` | `/b-pr` uses its `pr-publication.ts` and the shared [GitHub adapter](github.ts). An explicit repo and head, exact published SHA and local-HEAD check, no implicit push/fork, and a verified URL are mandatory. Do not substitute a native create helper that pushes or does not prove publication. |
| `pr-review` | Use a native review operation that supports the requested disposition and required head pin; for a conversation-level review only, `gh pr review N --repo github.com/OWNER/REPO --body-file FILE` with exactly one of `--comment`, `--approve` or `--request-changes`. Use a pinned review API for inline/pinned reviews, never substitute a conversation review when a head pin is required. No duplicate submission on ambiguous failure. |

Auxiliary operations for external PR triage: list via `gh pr list --repo github.com/OWNER/REPO`, comment via `gh pr comment N --repo github.com/OWNER/REPO --body-file FILE`, manage labels via `gh pr edit N --repo github.com/OWNER/REPO --add-label LABEL --remove-label LABEL` (only supply applicable options), close via `gh pr close N --repo github.com/OWNER/REPO` without deleting its branch. For fix worktrees, verify the actual head repository, fetch its named branch with Git and add/reuse the exact local branch. Never use a detached or synthetic PR branch as the mutation target.

The built-in `/b-pr` base is `origin`. `GH_REPO` overrides a single remote selected via `gh repo set-default`; an upstream must be proven a fork parent/source by the API. Preview reads local refs only. Only the deterministic `/b-pr --push` path can publish a branch, using its verified transport and existing lease checks.

### PR triage reads

Use `pr-view` with the same repository and PR pin. For triage only, also require
the body, author identity, creation/update dates and all labels. A native tool
can supply these if it covers them fully; otherwise add
`body,author,createdAt,updatedAt,labels` to the CLI field list. If labels may be
truncated, use `gh api --hostname github.com --paginate repos/OWNER/REPO/issues/N/labels`.

Read the PR conversation separately for prior triage notes and reporter
replies. Use a complete native read or
`gh api --hostname github.com --paginate repos/OWNER/REPO/issues/N/comments`,
preserving comment bodies, authors and timestamps. When resuming triage or
deciding whether a `needs-info` PR has new reporter activity, require every
page. An incomplete read cannot prove that a note or reply is absent; report
the gap rather than advancing state on it.

### GitHub exhaustive feedback

Select the registered `fix_pr_feedback` tool if available. Otherwise, verify
locally that Bun, `gh`, and the fetcher beside the loaded `fix-pr` skill are
available. Run `bun <absolute-fix-pr-dir>/scripts/fetch-feedback.ts OWNER/REPO N`
from the owning checkout. Pass `{ "repo": "OWNER/REPO", "number": N }` to the
registered tool. Pass previous IDs as `seenIds` (tool) or `--seen-ids-file`
(CLI, one ID per line in a file outside the worktree).

Both routes use the same fetcher. Accept structured tool success or CLI exit
0 with a summary; any tool error or nonzero exit stops ingestion. Report only
the safe tool error or CLI `error:` diagnostic, never the progress stream.
In particular, CLI exit 5 means incomplete feedback: do not evaluate
settlement or substitute a preview.

## Exhaustive feedback contract

Select the read-only `pr-comments` collector from the owning checkout's
configured backend before any Git mutation, including fetch, worktree creation
or fast-forward. Verify local capability without fetching a second inventory.
A registered native tool for that backend qualifies only if it scopes the
read to the exact repository and PR, pins the current `headRefOid`, and
exhausts pagination for reviews, inline and conversation comments, thread
resolution, and relevant checks. If none qualifies and there is no matching
built-in path, stop.

Use the selected collector once per pass or poll from the owning checkout.
Require a compact summary with PR identity, pinned `headRefOid`, and candidate
IDs, plus a single private `inventoryPath` with stable source IDs, seen flags
and thread resolution. For online plan-only it must also support the
[plan evidence contract](../../fix-pr/references/plan-from-feedback.md). Partial,
failed, or mismatched results are not inventory or settlement evidence; never
combine them with a preview or a second collector.


## Non-GitHub hooks

`gitlab` and `bitbucket` select their merge/pull-request tool, not GitHub.
An installed tool can provide the same operations if it supplies canonical
identities, exact refs/OIDs and the required read/mutation guarantees. An
exhaustive collector must meet the contract above; native metadata alone is
not enough. The wired `/b-pr` and built-in exhaustive feedback transport ship
only GitHub implementations. Use matching native operations where supported;
otherwise stop on the missing capability. Never fall back to GitHub or feed
another vendor's output to a GitHub-specific parser.
