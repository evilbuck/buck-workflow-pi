# Restore pinned PR evidence

Recover the original retained PR context and raw diff without refetching GitHub metadata or resolving a new SHA pair.

## Steps

1. Open a terminal in the checkout that captured the PR evidence. Keep its configured workflow store and machine identity available. Set `PR` to the original `owner/repo#number`; use the installed script's absolute path if this checkout does not contain Buck Workflow's `skills/` directory.
2. List the retained pins:

   ```bash
   bun skills/code-review/scripts/pr-context.ts --list "$PR"
   ```

3. Set `PIN_ID` to the exact `pin_id` of the desired pin. Restore that pin:

   ```bash
   bun skills/code-review/scripts/pr-context.ts --restore "$PR" --pin "$PIN_ID"
   ```

4. **Eat:** the JSON result says `restored_from: "configured-adapter"` and `posting_eligible: false`, names the exact `pin_id`, `base_sha`, and `head_sha`, and includes both revision IDs and SHA-256 hashes. Its `context_path` and `diff_path` point to the restored `pr-context.json` and byte-preserved `pr.diff`.

The default directory is `.worktrees/<owner>/<repo>/pr-<number>/<pin_id>-evidence`. `--out` selects another directory, separate from the live capture worktree. Restore preserves the pinned bytes without recreating the source checkout. Verify a separate checkout at `head_sha` before inspecting code; use a live capture for submission. Both list and restore work without `gh` but require the owning checkout and configured service. Historical and current pins can share a SHA pair. `--head-sha` still works when it selects exactly one pin; use `--pin` when it does not.

For unversioned pins, restore checks the diff against pinned Git objects when they are available, never fetching missing objects. `source_verification: "legacy-objects-missing"` records that this check could not run.
