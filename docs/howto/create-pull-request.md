# Create a pull request with `/b-pr`

Preview the target for your feature branch, then open a GitHub pull request from its published commit.

## Steps

1. Start on the committed feature branch. Make sure `origin` points to the GitHub repository that will host the head branch (your fork for a fork-to-upstream PR). Have `git`, `bun`, and authenticated `gh` available.
2. Choose the base repository. With no override or configured default, `/b-pr` targets `origin`. To target an upstream, start your harness with `GH_REPO=OWNER/REPO` in its environment, or use `gh repo set-default` to select a single configured upstream Git remote. `GH_REPO` takes precedence. On creation, GitHub must identify the upstream as `origin`'s fork parent or source.
3. Run `/b-pr --dry-run`. If there is no cached base, choose a branch from the candidates and retry with `--base <branch>`, keeping `--dry-run` and your other flags. If you know the base, supply it from the start (for example, `/b-pr --dry-run --base main`). Use `--no-cache` to bypass a remembered choice.
4. Check the proposed head and base. The preview uses only local refs; it may report that a rebase is needed and does not verify the remote head. It does not fetch, write the base cache, rebase, push, or create a PR, even with `--push`. For an upstream preview, have a matching Git remote with the intended base ref already available locally.
5. When ready to create, run `/b-pr --base <branch>` with the base you previewed; add `--draft` if needed. The command fetches the selected base and rebases if needed. By default it never pushes: GitHub must report that the same-named branch on `origin` points to the exact local HEAD after any rebase. If the branch is missing or stale, publish the intended commit yourself and retry. To let the Pi/OMP extension publish for you, explicitly add `--push`. It publishes only to a verified `origin`; a divergent head may be replaced only after a rebase and with a Git lease. The portable skill never pushes, even if given `--push`.
6. **Eat:** `/b-pr` reports a GitHub PR URL. Open it and confirm the base repository and branch, head repository and branch, and draft status match your intent.
