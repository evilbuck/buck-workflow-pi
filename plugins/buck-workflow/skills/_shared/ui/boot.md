# Isolated Local Dev Server Boot & Teardown

Keep visual QA runs isolated from the operator's working server and clean up
every spawned process and temporary worktree on exit.

## Single-Target Boot

1. **Reuse only when given an explicit live URL.** If the user supplies a URL
   (for example `http://127.0.0.1:3000`), verify it responds before capturing;
   never stop a server you did not start.
2. **Allocate an ephemeral free port** when booting the app locally (for
   example binding port `0` or probing an unused high port). Never kill
   unrelated processes on default ports (`3000`, `5173`, `8080`).
3. **Track PID and register cleanup** (`try / finally` or shell `trap` on
   `EXIT INT TERM`) immediately after spawning the dev server so failures or
   interruptions never leak background processes.
4. **Health-poll with a hard timeout** (default 30s). If the server fails to
   become reachable, stop, clean up the process, and report the redacted stderr
   tail as `Blocked`.

## Branch-vs-Main Isolated Boot (`--changes` / `--before-after`)

Never run `git checkout` in the user's active working tree to capture the base
branch:

1. Resolve the base commit (`git merge-base HEAD <base>` or `<base>` tip).
2. Create a detached temporary worktree outside the repo (under disk-backed
   scratch/temp space):
   ```bash
   git worktree add --detach "$BEFORE_WT" "$BASE_REF"
   ```
3. Boot the base app from `$BEFORE_WT` on ephemeral port `P1`, and boot the
   current checkout on ephemeral port `P2`.
4. Capture identical routes, viewports, and interaction steps against `P1`
   (`before-*.png`) and `P2` (`after-*.png`).
5. In `finally`, terminate both spawned server PIDs and remove `$BEFORE_WT`
   (`git worktree remove --force "$BEFORE_WT"`).
