#!/usr/bin/env bun
/** Durable GitHub filing intent and acknowledgement. This script never calls the tracker. */
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { resolveConsumerContext, withBoundStore, type TrustedWorkflowContext } from "../../_shared/scripts/workflow-state.js";
import { revisionHash } from "../../_shared/storage/adapter-utils.js";
import { consumerKey, readCanonicalArtifact } from "../../_shared/storage/consumers.js";
import type { ArtifactKey, ArtifactRevision, StorageStore } from "../../_shared/storage/contract.js";
import { validateArtifactKey } from "../../_shared/storage/identity.js";
import { requireGitHubConnector } from "../../_shared/connectors/github.js";

type Pending = { state: "pending"; draftRevision: string; repo: string; approvalRevision?: string };
type Acknowledged = Omit<Pending, "state"> & { state: "acknowledged"; pendingRevision: string; issueNumber: number; issueUrl: string };
type Attempt = Pending | Acknowledged;
type Scope = { store: StorageStore; context: TrustedWorkflowContext; attempt: ArtifactKey; draft: ArtifactKey; approval: ArtifactKey };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REPO = /^[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9_.-]+$/i;

function issueIdentity(repo: string, url: string): { issueNumber: number; issueUrl: string } {
  const match = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/([1-9]\d*)$/i.exec(url);
  const issueNumber = Number(match?.[2]);
  if (!match || match[1]!.toLowerCase() !== repo || !Number.isSafeInteger(issueNumber)) {
    throw new Error("issue URL does not identify an issue in the approved repository");
  }
  return { issueNumber, issueUrl: url };
}

function verifiedText(item: ArtifactRevision): string {
  if (revisionHash(item.bytes) !== item.sha256) throw new Error("tracker artifact bytes do not match the retained hash");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(item.bytes);
}

function record(text: string): Attempt {
  const value = JSON.parse(text) as Attempt;
  if (!value || !["pending", "acknowledged"].includes(value.state) || !REPO.test(value.repo) || !value.draftRevision) {
    throw new Error("invalid tracker attempt; reconcile before continuing");
  }
  if (value.state === "acknowledged" && (!value.pendingRevision || issueIdentity(value.repo, value.issueUrl).issueNumber !== value.issueNumber)) {
    throw new Error("invalid tracker acknowledgement; reconcile before continuing");
  }
  return value;
}

function revision(key: ArtifactKey, bytes: Uint8Array, source: string, expectedRevision: string | null): ArtifactRevision {
  return { key, bytes, sha256: revisionHash(bytes), revision: randomUUID(), expectedRevision,
    author: "buck-tracker", source, createdAt: new Date().toISOString(), links: [] };
}

async function readDraft({ store, context, draft }: Scope, draftRevision: string): Promise<ArtifactRevision | undefined> {
  const items = await store.list({ projectId: context.projectId, branchId: context.branchId,
    publishedRevisionIds: context.publishedRevisionIds, subjectId: draft.subjectId, kind: draft.kind, logicalNamePrefix: draft.logicalName });
  return items.find(item => item.key.logicalName === draft.logicalName && item.revision === draftRevision);
}

async function assertCurrent({ store, attempt }: Scope, expected: ArtifactRevision): Promise<void> {
  const current = await readCanonicalArtifact(store, attempt);
  if (current?.revision !== expected.revision || revisionHash(current.bytes) !== expected.sha256) {
    throw new Error("tracker attempt did not read back as current; reconcile, do not create again");
  }
}

async function approvalText(scope: Scope, value: Attempt): Promise<string | null> {
  const { approvalRevision, draftRevision } = value;
  if (approvalRevision === undefined) {
    // Old claims can only see the originally approved draft while it remains visible.
    const legacy = await readDraft(scope, draftRevision);
    return legacy ? verifiedText(legacy) : null;
  }
  if (typeof approvalRevision !== "string" || !approvalRevision) throw new Error("invalid approval revision; reconcile before continuing");
  const snapshot = await scope.store.read(scope.approval, approvalRevision);
  if (!snapshot || snapshot.source !== `tracker-approval:${draftRevision}`) {
    throw new Error("approval snapshot is unavailable in this checkout; reconcile, do not create again");
  }
  return verifiedText(snapshot);
}

async function begin(scope: Scope, repo: string, draftRevision: string) {
  if (!REPO.test(repo) || !draftRevision) throw new Error("begin requires an approved repository and exact draft revision");
  if (await readCanonicalArtifact(scope.store, scope.attempt)) throw new Error("tracker attempt already exists; use status and reconcile, do not create again");
  const approved = await readDraft(scope, draftRevision);
  if (!approved) throw new Error("approved draft is no longer current");
  const approvedDraft = verifiedText(approved);
  const destination = /^---\r?\ntracker_repo: ([^\r\n]+)\r?\n/.exec(approvedDraft)?.[1]?.toLowerCase();
  if (destination !== repo.toLowerCase()) throw new Error("receiving repository does not match the approved draft");
  const snapshot = revision(scope.approval, approved.bytes, `tracker-approval:${draftRevision}`, null);
  const input: Pending = { state: "pending", draftRevision, repo: destination, approvalRevision: snapshot.revision };
  const pending = revision(scope.attempt, new TextEncoder().encode(JSON.stringify(input)), "tracker-attempt", null);
  // Keep branch-wide creation CAS and checkout-private approval in the same commit.
  await scope.store.writeBatch([pending, snapshot]);
  if (await approvalText(scope, input) !== approvedDraft) throw new Error("approval snapshot did not read back; do not create");
  if (!await readDraft(scope, draftRevision)) throw new Error("draft changed after claiming the attempt; do not create");
  await assertCurrent(scope, pending);
  return { ...input, revision: pending.revision, approvedDraft, action: "send-once" as const };
}

async function acknowledge(scope: Scope, pendingRevision: string, url: string) {
  const previous = await readCanonicalArtifact(scope.store, scope.attempt);
  if (!previous) throw new Error("no retained tracker attempt; do not create again");
  const value = record(verifiedText(previous));
  if (value.approvalRevision !== undefined) await approvalText(scope, value);
  const issue = issueIdentity(value.repo, url);
  if (value.state === "acknowledged") {
    if (value.pendingRevision !== pendingRevision || value.issueNumber !== issue.issueNumber) throw new Error("conflicting tracker acknowledgement");
    return { ...value, revision: previous.revision };
  }
  if (previous.revision !== pendingRevision) throw new Error("tracker attempt revision changed; reconcile before linking");
  const acknowledged: Acknowledged = { ...value, ...issue, state: "acknowledged", pendingRevision };
  const next = revision(scope.attempt, new TextEncoder().encode(JSON.stringify(acknowledged)), "tracker-attempt", pendingRevision);
  await scope.store.writeBatch([next]);
  await assertCurrent(scope, next);
  return { ...acknowledged, revision: next.revision };
}

async function main([operation, subjectId, slug, ...args]: string[]): Promise<unknown> {
  if (!subjectId || !slug || !SLUG.test(slug)) throw new Error("expected <status|begin|ack> <subject> <slug>");
  if (args.length !== (operation === "status" ? 0 : 2)) throw new Error("invalid tracker attempt arguments");
  const cwd = resolve(process.cwd());
  // Existing claims can still be reconciled after a config change; only issue a new claim for the selected backend.
  if (operation === "begin") requireGitHubConnector(cwd, "issue_tracker");
  const context = await resolveConsumerContext(cwd);
  if (!context.worktreeId || !context.runId) throw new Error("tracker attempt requires the owning checkout");
  const branch = { projectId: context.projectId, branchId: context.branchId, subjectId };
  const attempt = validateArtifactKey({ ...branch, kind: "audit", logicalName: `tracker-attempt-${slug}.json` });
  const draft = { ...branch, kind: "backlog" as const, logicalName: `github-issue-${slug}.md` };
  const approval = consumerKey({ ...branch, worktreeId: context.worktreeId, runId: context.runId }, "audit", subjectId, `tracker-approval-${slug}.md`);
  return withBoundStore(cwd, context, (store, bound) => runAttempt({ store, context: bound, attempt, draft, approval }, operation, args));
}

async function runAttempt(scope: Scope, operation: string | undefined, args: readonly string[]) {
  if (operation === "begin") return begin(scope, args[0]!, args[1]!);
  if (operation === "ack") return acknowledge(scope, args[0]!, args[1]!);
  if (operation !== "status") throw new Error("invalid tracker attempt operation");
  const current = await readCanonicalArtifact(scope.store, scope.attempt);
  if (!current) return null;
  const value = record(verifiedText(current));
  const approvedDraft = await approvalText(scope, value);
  return { ...value, revision: current.revision, approvedDraft };
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2))));
} catch (error) {
  console.error(`tracker-attempt: ${error instanceof Error ? error.message : "adapter operation failed"}`);
  process.exitCode = 1;
}
