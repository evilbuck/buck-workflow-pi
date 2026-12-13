# Hand off an approved plan as a tracker issue

File one issue another agent can pick up from an approved plan or spec. If filing was interrupted, resume from the retained attempt instead of creating another issue.

## Steps

1. In the owning checkout, give `/b-backlog --issue` the approved plan or spec. Use the same subject and slug on a retry so the skill checks the original attempt before drafting. Ask for draft-only if you are not ready to file; draft-only and offline runs do not claim a filing attempt.
2. Review the draft and check that the receiving agent can read the referenced material. If the handoff needs a Git checkpoint or push, separately authorize the exact files and remote/ref. Do not include unrelated changes or force-push. Stop at the draft if the handoff is not reachable or shareable.
3. Explicitly approve the exact tracker destination, title, body, and labels from the retained draft revision. File only when this invocation's `begin` returns `action: "send-once"`, using its `approvedDraft`, not the editable draft. Acknowledge the returned issue URL immediately with the attempt revision.
4. On interruption or uncertainty, check the attempt from the original checkout (`SUBJECT` and `SLUG` are the original handoff identifiers; use the installed script path if needed):

   ```bash
   bun skills/b-backlog/scripts/tracker-attempt.ts status "$SUBJECT" "$SLUG"
   ```

   If create returned a URL but acknowledgment failed, retry only acknowledgment for that URL and attempt revision. Otherwise, for `pending`, use a read-only lookup against the exact `approvedDraft`. Acknowledge only a single verified match; no match, multiple matches, or a missing approval snapshot requires operator reconciliation. Never create again for a pending attempt. For `acknowledged`, skip creation and finish verification and link-back. If the adapter read fails, stop.
5. **Eat:** the tracker issue matches the approved draft and the acknowledged URL. That same URL is linked in the exact retained handoff, global backlog item, and subject index revisions. A draft or pending attempt is not proof of creation.

Use `/b-backlog --local` to park work with no tracker contact. See the [tracker handoff procedure](../../skills/b-backlog/references/tracker-handoff.md) for the exact attempt and acknowledgment commands.
