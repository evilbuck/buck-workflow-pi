#!/usr/bin/env bun
// skills/code-review/scripts/pr-context.ts
//
// PR code-review context: parse arg, resolve PR, create worktree,
// emit pr-context.json + pr.diff, and retain the pinned evidence on the
// configured run-private adapter. Zero deps. Requires bun, git, gh.
//
// Usage:
//   bun skills/code-review/scripts/pr-context.ts <pr-url|owner/repo#N|#N|N>
//   bun skills/code-review/scripts/pr-context.ts --restore <pr-url|owner/repo#N|#N|N> [--head-sha <sha>] [--pin <pin-id>] [--out <dir>]
//   bun skills/code-review/scripts/pr-context.ts --list <pr-url|owner/repo#N|#N|N>
//
// Restore reads only the retained pinned artifacts of this run/checkout. It
// never refetches `gh`/git inputs and never falls back to the local exports.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { matchPrRef } from "./pr-ref.js";
import {
  commitConsumerBatch, consumerKey, readCanonicalArtifact, type ConsumerScope, type ConsumerWrite,
} from "../../_shared/storage/consumers.js";
import { keyId, revisionHash } from "../../_shared/storage/adapter-utils.js";
import { resolveConsumerContext, withBoundStore, type TrustedWorkflowContext } from "../../_shared/scripts/workflow-state.js";
import type { ArtifactKey, ArtifactRevision, StorageStore } from "../../_shared/storage/contract.js";
import { createRunId } from "../../_shared/storage/identity.js";

// ---------- pinned evidence identity ----------

/** Pinned PR evidence is Buck-owned run-private audit input, never user source. */
const PIN_KIND = "audit" as const;
const PIN_SUBJECT = "code-review-pr" as const;
const PIN_AUTHOR = "buck-code-review";
const PIN_SOURCE = "pr-context";

const OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const REPO_SEGMENT = /^(?!\.{1,2}$)[A-Za-z0-9_.-]+$/;

function isOid(value: unknown): value is string {
  return typeof value === "string" && OID.test(value);
}

type ParsedPr = { owner: string; repo: string; number: number };

type PrView = {
  number: number;
  title: string;
  state: string;
  url: string;
  isDraft: boolean;
  isCrossRepository: boolean;
  headRefName: string;
  headRefOid: string;
  headRepositoryOwner: { login: string };
  headRepository: { name: string };
  baseRefName: string;
  baseRefOid: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  files: ChangedFile[];
};

type ChangedFile = {
  path: string;
  additions: number;
  deletions: number;
  // `gh` < 2.50 uses `status` ("added" | "modified" | "removed").
  // `gh` >= 2.50 uses `changeType` ("ADDED" | "MODIFIED" | "DELETED").
  // Both optional in our shape; the value is unused downstream.
  status?: string;
  changeType?: string;
};

type RepoView = { nameWithOwner: string };

type PrContextFile = {
  pr: {
    number: number;
    title: string;
    url: string;
    state: string;
    is_draft: boolean;
    is_fork: boolean;
    head_ref: string;
    base_ref: string;
    additions: number;
    deletions: number;
    changed_files: number;
  };
  owner: string;
  repo: string;
  head_sha: string;
  base_sha: string;
  pin_version: 3;
  merge_base_sha: string;
  worktree: string;
  base_remote: string;
  fetched_at: string;
  changed_files_detail: ChangedFile[];
};

type ExecError = Error & {
  status?: number | null;
  stdout?: Buffer | string;
  stderr?: Buffer | string;
};

/** The SHA pair and the comparison semantics together identify an immutable pin. */
type PinIdentity = { pin_id: string; base_sha: string; head_sha: string };

type PinnedNames = { prefix: string; context: string; diff: string };
type RetainedPin = RetainedListing & {
  merge_base_sha?: string;
  receipt_run?: string;
  reused_existing: boolean;
  /** Re-capture produced the same immutable diff bytes as the pinned snapshot. */
  diff_matches_pinned: boolean;
};

// ---------- small utilities ----------

function die(msg: string, code = 1): never {
  console.error(`pr-context: ${msg}`);
  process.exit(code);
}

function formatExecError(e: unknown): string {
  if (e instanceof Error) {
    const ee = e as ExecError;
    if (ee.stderr) {
      const s = typeof ee.stderr === "string" ? ee.stderr : ee.stderr.toString();
      const trimmed = s.trim();
      if (trimmed) return trimmed;
    }
    return e.message;
  }
  return String(e);
}

function execGh(args: readonly string[]): string {
  try {
    return execFileSync("gh", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  } catch (e: unknown) {
    const subcommand = args[1] ?? "";
    die(`gh ${args[0]} ${subcommand} failed: ${formatExecError(e)}`.trim());
  }
}

function execGit(args: readonly string[]): string {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  } catch (e: unknown) {
    die(`git ${args[0]} failed: ${formatExecError(e)}`);
  }
}

// tryGit runs a git command that may legitimately fail (e.g. a fallback fetch).
// Returns true on success, false on failure. The error is logged to stderr so
// the user can see what was tried, but execution continues.
function tryGit(args: readonly string[]): boolean {
  try {
    execFileSync("git", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    return true;
  } catch (e: unknown) {
    console.error(`pr-context: git ${args.join(" ")} failed: ${formatExecError(e)}`);
    return false;
  }
}

// ---------- type guards ----------

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function hasStringProp(o: object, key: string): o is Record<string, string> {
  return typeof (o as Record<string, unknown>)[key] === "string";
}

function hasNumberProp(o: object, key: string): o is Record<string, number> {
  return typeof (o as Record<string, unknown>)[key] === "number";
}

function hasBooleanProp(o: object, key: string): o is Record<string, boolean> {
  return typeof (o as Record<string, unknown>)[key] === "boolean";
}
type FieldKind = "string" | "number" | "boolean";

/**
 * Check that every listed key exists on the object with the listed
 * primitive type. Single source for the flat-field half of a shape
 * guard so new required fields are a one-line table edit.
 */
function hasFields(
  o: object,
  spec: ReadonlyArray<readonly [string, FieldKind]>,
): boolean {
  const record = o as Record<string, unknown>;
  return spec.every(([key, kind]) => typeof record[key] === kind);
}


function isOwner(v: unknown): v is { login: string } {
  return isObject(v) && hasStringProp(v, "login");
}

function isHeadRepository(v: unknown): v is { name: string } {
  return isObject(v) && hasStringProp(v, "name");
}

function isChangedFile(v: unknown): v is ChangedFile {
  if (!isObject(v)) return false;
  if (!hasStringProp(v, "path")) return false;
  if (!hasNumberProp(v, "additions")) return false;
  if (!hasNumberProp(v, "deletions")) return false;
  // status/changeType both optional
  return true;
}

function isChangedFileArray(v: unknown): v is ChangedFile[] {
  return Array.isArray(v) && v.every(isChangedFile);
}

function isRepoView(v: unknown): v is RepoView {
  return isObject(v) && hasStringProp(v, "nameWithOwner");
}

const PR_VIEW_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ["number", "number"],
  ["title", "string"],
  ["state", "string"],
  ["url", "string"],
  ["isDraft", "boolean"],
  ["isCrossRepository", "boolean"],
  ["headRefName", "string"],
  ["headRefOid", "string"],
  ["baseRefName", "string"],
  ["baseRefOid", "string"],
  ["additions", "number"],
  ["deletions", "number"],
  ["changedFiles", "number"],
];

function isPrView(v: unknown): v is PrView {
  return (
    isObject(v) &&
    hasFields(v, PR_VIEW_FIELDS) &&
    isOwner(v["headRepositoryOwner"]) &&
    isHeadRepository(v["headRepository"]) &&
    isChangedFileArray(v["files"])
  );
}

function parseJson<T>(raw: string, guard: (v: unknown) => v is T, label: string): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e: unknown) {
    die(`failed to parse ${label} JSON: ${formatExecError(e)}`);
  }
  if (!guard(parsed)) {
    die(`${label} JSON did not match expected shape`);
  }
  return parsed;
}

// ---------- pinned evidence names ----------

// Version-qualified captures must not collide with the historical SHA-pair names.
function pinPrefix(owner: string, repo: string, number: number): string {
  return `pull/${owner}/${repo}/pr-${number}/`;
}

function pinNames(pr: ParsedPr, pinId: string): PinnedNames {
  const prefix = `${pinPrefix(pr.owner, pr.repo, pr.number)}${pinId}/`;
  return { prefix, context: `${prefix}pr-context.json`, diff: `${prefix}pr.diff` };
}

function parsePinName(logicalName: string, prefix: string): { pin: PinIdentity; file: string } | null {
  const [pin_id, file, extra] = logicalName.slice(prefix.length).split("/");
  if (!pin_id || extra !== undefined || (file !== "pr-context.json" && file !== "pr.diff")) return null;
  const [base_sha, head_sha, extraSha] = pin_id.replace(/^v3-/, "").split("..");
  if (extraSha !== undefined || !isOid(base_sha) || !isOid(head_sha)) return null;
  return { pin: { pin_id, base_sha, head_sha }, file };
}

function checkedPr(pr: ParsedPr): ParsedPr {
  if (!REPO_SEGMENT.test(pr.owner) || !REPO_SEGMENT.test(pr.repo) || !Number.isSafeInteger(pr.number) || pr.number < 1) {
    die("invalid GitHub repository or PR number");
  }
  return pr;
}

function githubRepo(pr: Pick<ParsedPr, "owner" | "repo">): string {
  return `${pr.owner}/${pr.repo}`.toLowerCase();
}

function matchesPr(pr: ParsedPr, number: unknown, url: unknown): boolean {
  return number === pr.number && typeof url === "string" &&
    url.toLowerCase() === `https://github.com/${githubRepo(pr)}/pull/${pr.number}`;
}

type VerifiedPin = { version: "legacy" | "tip" } | { version: "merge-base"; mergeBaseSha: string };

function verifyPin(input: ParsedPr, pin: RetainedListing, context: Uint8Array, diff: Uint8Array): VerifiedPin {
  assertPinnedHashes(revisionHash(context), revisionHash(diff), { context: pin.context_sha256, diff: pin.diff_sha256 });
  const data: unknown = JSON.parse(new TextDecoder().decode(context));
  if (!isPinnedContext(data)) die("retained PR context is missing its identity");
  if (githubRepo(data) !== githubRepo(input) || !matchesPr(input, data.pr.number, data.pr.url) ||
      data.head_sha !== pin.head_sha || data.base_sha !== pin.base_sha) {
    die("retained PR context does not match the requested identity and SHA pin");
  }
  if (data.pin_version === 3) return { version: "merge-base", mergeBaseSha: checkedMergeBase(data.merge_base_sha) };
  if (pin.pin_id.startsWith("v3-")) die("retained context version does not match its pin ID");
  if (data.pin_version === 2) return { version: "tip" };
  if (data.pin_version === undefined) return { version: "legacy" };
  die("retained PR context uses an unknown pin version");
}

function isPinnedContext(data: unknown): data is { owner: string; repo: string; pr: Record<string, unknown> } & Record<string, unknown> {
  return isObject(data) && isObject(data.pr) && typeof data.owner === "string" && typeof data.repo === "string";
}

// ---------- trusted adapter retention ----------

/**
 * Bind the owning source checkout, never the temporary review worktree: the
 * review worktree is a different git worktree and would mint a foreign
 * worktree/run identity for the pinned evidence.
 */
function owningCheckout(): string {
  return execGit(["rev-parse", "--show-toplevel"]).trim();
}

type PinBinding = { context: TrustedWorkflowContext; scope: ConsumerScope };

async function boundScope(cwd: string): Promise<PinBinding> {
  const context = await resolveConsumerContext(cwd);
  if (!context.worktreeId || !context.runId) die("owning checkout is not bound to a trusted worktree/run identity");
  const scope: ConsumerScope = {
    projectId: context.projectId,
    branchId: context.branchId,
    worktreeId: context.worktreeId,
    runId: context.runId,
    publishedRevisionIds: context.publishedRevisionIds ?? [],
  };
  return { context, scope };
}

/** Retain the exact pinned metadata and diff bytes as one atomic, receipted batch. */
async function retainPinnedEvidence(input: {
  cwd: string;
  binding: PinBinding;
  pin: PinIdentity;
  pr: ParsedPr;
  mergeBaseSha: string;
  contextBytes: Uint8Array;
  diffBytes: Uint8Array;
}): Promise<RetainedPin> {
  const { context, scope } = input.binding;
  const names = pinNames(input.pr, input.pin.pin_id);
  const contextKey = consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.context);
  const diffKey = consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.diff);
  const expectedSha = { context: revisionHash(input.contextBytes), diff: revisionHash(input.diffBytes) };

  return withBoundStore(input.cwd, context, async (store) => {
    const existingContext = await readCanonicalArtifact(store, contextKey);
    const existingDiff = await readCanonicalArtifact(store, diffKey);
    if (existingContext && existingDiff) {
      // The pinned identity already exists: the first retained snapshot stays
      // authoritative. Re-capturing the same SHAs never rewrites it.
      const retained = {
        ...input.pin,
        context_revision: existingContext.revision,
        diff_revision: existingDiff.revision,
        context_sha256: existingContext.sha256,
        diff_sha256: existingDiff.sha256,
        reused_existing: true,
        diff_matches_pinned: true,
      } satisfies RetainedPin;
      const verified = verifyPin(input.pr, retained, existingContext.bytes, existingDiff.bytes);
      assertSameCapture(retained, expectedSha.diff, verified, input.mergeBaseSha);
      if (verified.version === "merge-base") return { ...retained, merge_base_sha: verified.mergeBaseSha };
      return retained;
    }
    if (existingContext || existingDiff) {
      die(`retained pinned evidence for ${names.prefix} is incomplete; refusing a partial overwrite`);
    }

    const receiptRun = createRunId();
    const writes: ConsumerWrite[] = [
      {
        kind: PIN_KIND, subjectId: PIN_SUBJECT, logicalName: names.context, bytes: input.contextBytes,
        author: PIN_AUTHOR, source: PIN_SOURCE, expectedRevision: null,
        links: [diffKey],
      },
      {
        kind: PIN_KIND, subjectId: PIN_SUBJECT, logicalName: names.diff, bytes: input.diffBytes,
        author: PIN_AUTHOR, source: PIN_SOURCE, expectedRevision: null,
        links: [contextKey],
      },
    ];
    const committed = await commitConsumerBatch(store, scope, writes, {
      attemptId: receiptRun, runId: receiptRun, status: "attempted", kind: "rows",
      metadataDuties: ["pr-context", "pr-diff"],
    });

    const readbackContext = await readCanonicalArtifact(store, contextKey);
    const readbackDiff = await readCanonicalArtifact(store, diffKey);
    if (!readbackContext || !readbackDiff) die("retained pinned evidence did not read back");
    assertPinnedHashes(readbackContext.sha256, readbackDiff.sha256, expectedSha);
    return {
      ...input.pin,
      merge_base_sha: input.mergeBaseSha,
      context_revision: committed.revisions[0]!,
      diff_revision: committed.revisions[1]!,
      context_sha256: readbackContext.sha256,
      diff_sha256: readbackDiff.sha256,
      receipt_run: committed.receipt.runId,
      reused_existing: false,
      diff_matches_pinned: true,
    } satisfies RetainedPin;
  });
}

function assertSameCapture(retained: RetainedPin, diffSha: string, verified: VerifiedPin, mergeBaseSha: string): void {
  if (retained.diff_sha256 !== diffSha) die("retained diff does not match the captured SHA pair");
  if (verified.version === "merge-base" && verified.mergeBaseSha !== mergeBaseSha) {
    die("retained merge base does not match the captured SHA pair");
  }
}

function assertPinnedHashes(contextSha: string, diffSha: string, expected: { context: string; diff: string }): void {
  if (contextSha !== expected.context || diffSha !== expected.diff) {
    die("retained pinned evidence does not match the captured pinned bytes");
  }
}

type RetainedListing = PinIdentity & {
  context_revision: string;
  diff_revision: string;
  context_sha256: string;
  diff_sha256: string;
};

// Both the missing-object probe and the legacy diff must be strictly local.
const LOCAL_GIT_ENV = { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "", GIT_NO_REPLACE_OBJECTS: "1", LC_ALL: "C" };

function diffAt(path: string, fromSha: string, headSha: string): Buffer {
  return execFileSync("git", ["-C", path, "diff", "--no-ext-diff", "--no-textconv", `${fromSha}..${headSha}`, "--"], {
    env: LOCAL_GIT_ENV, stdio: ["ignore", "pipe", "pipe"],
  });
}

function checkedMergeBase(oid: unknown): string {
  if (!isOid(oid)) die("expected one exact merge base for the pinned PR");
  return oid;
}

function mergeBaseAt(path: string, baseSha: string, headSha: string): string {
  const result = execFileSync("git", ["-C", path, "merge-base", "--all", baseSha, headSha], {
    env: LOCAL_GIT_ENV, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  return checkedMergeBase(result);
}

function missingLocalObject(cwd: string, oids: readonly string[], type: RegExp): boolean {
  const result = spawnSync("git", ["-C", cwd, "cat-file", "--batch-check"], {
    env: LOCAL_GIT_ENV, encoding: "utf8", input: `${oids.join("\n")}\n`,
  });
  if (result.status !== 0 || result.stderr) die("cannot verify local objects for the legacy pin");
  const rows = result.stdout.trimEnd().split("\n");
  let missing = false;
  for (const [i, oid] of oids.entries()) {
    if (rows[i] === `${oid} missing`) missing = true;
    else if (!rows[i]?.startsWith(`${oid} `) || !type.test(rows[i]!.slice(oid.length + 1))) {
      die("unexpected local object type for the legacy pin");
    }
  }
  return missing;
}

type SourceVerification = "not-checked" | "legacy-local-diff" | "legacy-objects-missing";

function verifyLegacySource(cwd: string, pin: RetainedListing): SourceVerification {
  if (missingLocalObject(cwd, [pin.base_sha, pin.head_sha], /^commit \d+$/)) return "legacy-objects-missing";
  let diff: Buffer;
  try {
    diff = diffAt(cwd, pin.base_sha, pin.head_sha);
  } catch (error) {
    // A partial clone can have the commits but lack a tree or blob the diff needs.
    const oid = /^fatal: (?:unable to read |bad tree object )([a-f0-9]{40,64})$/m.exec(formatExecError(error))?.[1];
    if (oid && OID.test(oid) && missingLocalObject(cwd, [oid], /^(?:tree|blob) \d+$/)) return "legacy-objects-missing";
    throw error;
  }
  if (revisionHash(diff) !== pin.diff_sha256) die("legacy retained diff does not match the local pinned Git objects");
  return "legacy-local-diff";
}

/** Enumerate the retained pinned snapshots of this run/checkout for one PR. */
async function listPinnedEvidence(input: { cwd: string; binding: PinBinding; owner: string; repo: string; number: number }): Promise<RetainedListing[]> {
  const { context, scope } = input.binding;
  return withBoundStore(input.cwd, context, async (store) => {
    const prefix = pinPrefix(input.owner, input.repo, input.number);
    const listed = await store.list({
      projectId: scope.projectId,
      branchId: scope.branchId,
      publishedRevisionIds: scope.publishedRevisionIds ?? [],
      worktreeId: scope.worktreeId,
      runId: scope.runId,
      subjectId: PIN_SUBJECT,
      kind: PIN_KIND,
      logicalNamePrefix: prefix,
    });
    const pins = new Map<string, RetainedListing>();
    for (const item of listed) {
      const parsed = parsePinName(item.key.logicalName, prefix);
      if (!parsed) continue;
      const entry = pins.get(parsed.pin.pin_id) ?? {
        ...parsed.pin,
        context_revision: "",
        diff_revision: "",
        context_sha256: "",
        diff_sha256: "",
      };
      if (parsed.file === "pr-context.json") {
        entry.context_revision = item.revision;
        entry.context_sha256 = item.sha256;
      } else {
        entry.diff_revision = item.revision;
        entry.diff_sha256 = item.sha256;
      }
      pins.set(parsed.pin.pin_id, entry);
    }
    return [...pins.values()].sort((a, b) => a.pin_id.localeCompare(b.pin_id));
  });
}

/** The exact retained pinned bytes for one selected pin. */
type RestoredPinnedEvidence = {
  pin: RetainedListing;
  sourceVerification: SourceVerification;
  mergeBaseSha?: string;
  contextBytes: Uint8Array;
  diffBytes: Uint8Array;
};

/** Read the exact retained pinned bytes; never refetches and never falls back locally. */
async function readPinnedEvidence(input: {
  cwd: string;
  binding: PinBinding;
  owner: string;
  repo: string;
  number: number;
  headSha?: string;
  pinId?: string;
}): Promise<RestoredPinnedEvidence> {
  const { context, scope } = input.binding;
  const pins = await listPinnedEvidence(input);
  const pin = selectPin(pins, input);

  return withBoundStore(input.cwd, context, async (store) => {
    const names = pinNames(input, pin.pin_id);
    const contextArtifact = await store.read(consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.context), pin.context_revision);
    const diffArtifact = await store.read(consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.diff), pin.diff_revision);
    if (!contextArtifact || !diffArtifact) die(`retained pin ${pin.pin_id} could not be read from the configured service`);
    const verified = verifyPin(input, pin, contextArtifact.bytes, diffArtifact.bytes);
    return {
      pin,
      sourceVerification: verified.version === "legacy" ? verifyLegacySource(input.cwd, pin) : "not-checked",
      ...(verified.version === "merge-base" ? { mergeBaseSha: verified.mergeBaseSha } : {}),
      contextBytes: contextArtifact.bytes,
      diffBytes: diffArtifact.bytes,
    };
  });
}

function selectPin(pins: RetainedListing[], input: ParsedPr & { headSha?: string; pinId?: string }): RetainedListing {
  const selected = pins.filter((pin) => !input.headSha || pin.head_sha === input.headSha)
    .filter((pin) => !input.pinId || pin.pin_id === input.pinId);
  if (selected.length === 0) die(`no retained pinned evidence matches for ${pinPrefix(input.owner, input.repo, input.number)}`);
  if (selected.length > 1) {
    die(`multiple retained pins match; pass --head-sha or the exact --pin ID (${selected.map((pin) => pin.pin_id).join(", ")})`);
  }
  const pin = selected[0]!;
  if (!pin.context_revision || !pin.diff_revision) die(`retained pin ${pin.pin_id} is incomplete`);
  return pin;
}

// ---------- argument parsing ----------

function parsePrArg(arg: string): ParsedPr | null {
  const ref = matchPrRef(arg);
  if (!ref) return null;

  if (ref.kind !== "num") {
    return checkedPr(ref);
  }

  // "#N" and bare "N": resolve owner/repo from the current checkout.
  const repoRaw = execGh(["repo", "view", "--json", "nameWithOwner"]);
  const repo = parseJson(repoRaw, isRepoView, "gh repo view");
  const [owner, name] = repo.nameWithOwner.split("/");
  if (!owner || !name) die(`unexpected nameWithOwner: ${repo.nameWithOwner}`);
  return checkedPr({ owner, repo: name, number: ref.number });
}

/** Restore/list never call `gh`: the owning checkout's origin names the repo. */
function ownerRepoFromOrigin(): { owner: string; repo: string } {
  let remote: string;
  try {
    remote = execFileSync("git", ["config", "--get", "remote.origin.url"], {
      encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (e: unknown) {
    die(`cannot read the owning checkout origin: ${formatExecError(e)}`);
  }
  const cleaned = remote.replace(/\.git$/, "").replace(/\/+$/, "");
  const segments = cleaned.split(/[/:]/).filter(Boolean);
  const repo = segments[segments.length - 1];
  const owner = segments[segments.length - 2];
  if (!owner || !repo) die(`cannot derive owner/repo from origin '${remote}'`);
  return { owner, repo };
}

function parsePrArgOffline(arg: string): ParsedPr {
  const ref = matchPrRef(arg);
  if (!ref) die(`unrecognized PR argument: ${arg}`);
  if (ref.kind === "num") {
    const { owner, repo } = ownerRepoFromOrigin();
    return checkedPr({ owner, repo, number: ref.number });
  }
  return checkedPr(ref);
}

interface Flags {
  positional: string[];
  headSha?: string;
  pinId?: string;
  out?: string;
}

function optionValue(argv: readonly string[], index: number): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("-")) die(`${argv[index]} requires a value`);
  return value;
}

function parseFlags(argv: readonly string[]): Flags {
  const flags: Flags = { positional: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    if (token === "--help" || token === "-h") return { positional: ["--help"] };
    if (token === "--head-sha" || token === "--pin" || token === "--out") {
      const value = optionValue(argv, index++);
      if (token === "--head-sha") flags.headSha = value;
      else if (token === "--pin") flags.pinId = value;
      else flags.out = value;
    } else {
      if (token.startsWith("-")) die(`unrecognized option: ${token}`);
      flags.positional.push(token);
    }
  }
  return flags;
}

const USAGE = [
  "usage: pr-context <pr-url|owner/repo#N|#N|N>",
  "       pr-context --restore <pr-url|owner/repo#N|#N|N> [--head-sha <sha>] [--pin <pin-id>] [--out <dir>]",
  "       pr-context --list <pr-url|owner/repo#N|#N|N>",
].join("\n");

// ---------- capture ----------

function pinDirectory(root: string, pr: ParsedPr, baseSha: string, headSha: string): string {
  return join(root, ".worktrees", githubRepo(pr), `pr-${pr.number}`, `${baseSha}..${headSha}`);
}

function capturedHeadRef(pr: ParsedPr): string {
  return `refs/remotes/_pr/${githubRepo(pr)}/${pr.number}/head`;
}

function historicalCaptureDirectory(root: string, pr: ParsedPr): string {
  return join(root, ".worktrees", `pr-${pr.number}`);
}

function postingGit(path: string, ...args: string[]): string {
  return execFileSync("git", ["-C", path, ...args], { env: LOCAL_GIT_ENV, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function postingIdentity(data: unknown) {
  if (!isPinnedContext(data) || (data.pin_version !== 2 && data.pin_version !== 3)) {
    throw new Error("unversioned PR context is evidence only; submission requires a live capture");
  }
  const { base_sha: base, head_sha: head, worktree, pin_version: version } = data;
  if (!isOid(base) || !isOid(head) || typeof worktree !== "string") {
    throw new Error("posting requires the exact captured worktree and base/head SHAs");
  }
  if (typeof data.pr.number !== "number") throw new Error("posting requires an exact PR number");
  const pr = checkedPr({ owner: data.owner, repo: data.repo, number: data.pr.number });
  if (!matchesPr(pr, data.pr.number, data.pr.url)) throw new Error("posting requires the exact captured GitHub PR identity");
  return { pr, base, head, worktree, version, mergeBase: data.merge_base_sha };
}

function liveCaptureLocation(pr: ParsedPr, base: string, head: string, version: number, worktree: string) {
  const root = resolve(worktree, "../../../../..");
  if (worktree === pinDirectory(root, pr, base, head)) return { root, ref: capturedHeadRef(pr) };
  const historicalRoot = resolve(worktree, "../..");
  if (version === 2 && worktree === historicalCaptureDirectory(historicalRoot, pr)) {
    return { root: historicalRoot, ref: `refs/remotes/_pr/${pr.number}/head` };
  }
  throw new Error("restored or copied PR evidence is evidence only; use the original live capture worktree");
}

function assertLinkedSource(root: string, worktree: string, head: string, ref: string): void {
  const registered = postingGit(root, "worktree", "list", "--porcelain", "-z").split("\0");
  if (!registered.includes(`worktree ${worktree}`) ||
      postingGit(worktree, "rev-parse", "--show-toplevel") !== worktree ||
      postingGit(worktree, "rev-parse", "--path-format=absolute", "--git-common-dir") !==
        postingGit(root, "rev-parse", "--path-format=absolute", "--git-common-dir")) {
    throw new Error("submission requires the original Git-linked capture worktree");
  }
  if (postingGit(worktree, "rev-parse", "HEAD") !== head || postingGit(root, "rev-parse", "--verify", ref) !== head) {
    throw new Error("captured head SHA drifted; capture the PR again");
  }
  if (postingGit(worktree, "status", "--porcelain", "--untracked-files=no")) {
    throw new Error("review worktree has tracked changes; capture the PR again");
  }
}

function matchesCaptureArtifact(artifact: ArtifactRevision | null, link: ArtifactKey, sha: string): boolean {
  return artifact !== null && artifact.author === PIN_AUTHOR && artifact.source === PIN_SOURCE &&
    artifact.sha256 === sha && revisionHash(artifact.bytes) === sha &&
    artifact.links.length === 1 && keyId(artifact.links[0]!) === keyId(link);
}

async function hasCapturePair(store: StorageStore, scope: ConsumerScope, names: PinnedNames, contextSha: string, diffSha: string): Promise<boolean> {
  const contextKey = consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.context);
  const diffKey = consumerKey(scope, PIN_KIND, PIN_SUBJECT, names.diff);
  const context = await readCanonicalArtifact(store, contextKey);
  if (!matchesCaptureArtifact(context, diffKey, contextSha)) return false;
  const diff = await readCanonicalArtifact(store, diffKey);
  return matchesCaptureArtifact(diff, contextKey, diffSha);
}

/** A local export is postable only in its original live worktree with reciprocal retained capture evidence. */
export async function verifyPostingCapture(directory: string, contextBytes: Uint8Array, data: unknown): Promise<void> {
  const { pr, base, head, worktree, version, mergeBase } = postingIdentity(data);
  if (realpathSync(directory) !== worktree) throw new Error("restored or copied PR evidence is evidence only; use the original live capture worktree");
  const { root, ref } = liveCaptureLocation(pr, base, head, version, worktree);
  assertLinkedSource(root, worktree, head, ref);
  const ancestor = mergeBaseAt(worktree, base, head);
  if (version === 3 && ancestor !== mergeBase) throw new Error("captured merge base SHA drifted; capture the PR again");
  const diff = readFileSync(join(worktree, "pr.diff"));
  if (!diff.equals(diffAt(worktree, ancestor, head))) throw new Error("captured diff does not match the exact pinned Git objects");

  const binding = await boundScope(root);
  const contextSha = revisionHash(contextBytes);
  const diffSha = revisionHash(diff);
  const pair = `${base}..${head}`;
  const linked = await withBoundStore(root, binding.context, async (store) =>
    (version === 3 && await hasCapturePair(store, binding.scope, pinNames(pr, `v3-${pair}`), contextSha, diffSha)) ||
    await hasCapturePair(store, binding.scope, pinNames(pr, pair), contextSha, diffSha));
  if (!linked) throw new Error("local context and diff do not match linked retained capture evidence; capture the PR again");
}

function fetchPinnedSource(target: ParsedPr, pr: PrView): string {
  const baseRemote = `https://github.com/${githubRepo(target)}.git`;
  const ref = capturedHeadRef(target);
  if (!tryGit(["fetch", "--no-tags", baseRemote, `+refs/pull/${target.number}/head:${ref}`])) {
    const headRepo = checkedPr({ owner: pr.headRepositoryOwner.login, repo: pr.headRepository.name, number: target.number });
    if (!pr.isCrossRepository && githubRepo(headRepo) !== githubRepo(target)) die("PR head repository does not match the requested repository");
    const headRemote = `https://github.com/${githubRepo(headRepo)}.git`;
    if (!tryGit(["fetch", "--no-tags", headRemote, `+refs/heads/${pr.headRefName}:${ref}`])) {
      die(`failed to fetch PR #${target.number} head`);
    }
  }
  if (execGit(["rev-parse", "--verify", `${ref}^{commit}`]).trim() !== pr.headRefOid) {
    die("fetched head does not match the PR metadata pin; capture again");
  }
  if (!tryGit(["cat-file", "-e", `${pr.baseRefOid}^{commit}`])) {
    execGit(["fetch", "--no-tags", baseRemote, pr.baseRefOid]);
    execGit(["cat-file", "-e", `${pr.baseRefOid}^{commit}`]);
  }
  return baseRemote;
}

function pinnedWorktree(root: string, target: ParsedPr, pr: PrView): string {
  const path = pinDirectory(root, target, pr.baseRefOid, pr.headRefOid);
  if (!existsSync(path)) {
    execGit(["worktree", "add", "--detach", path, pr.headRefOid]);
  }
  if (execGit(["-C", path, "rev-parse", "--show-toplevel"]).trim() !== path ||
      execGit(["-C", path, "rev-parse", "HEAD"]).trim() !== pr.headRefOid) {
    die("review worktree HEAD does not match the pinned source; inspect it before retrying");
  }
  if (execGit(["-C", path, "status", "--porcelain", "--untracked-files=no"]).trim()) {
    die("review worktree has tracked changes; use clean pinned source");
  }
  return path;
}

async function capture(arg: string): Promise<void> {
  // 1. Preflight
  execGit(["rev-parse", "--is-inside-work-tree"]);
  execGh(["auth", "status"]);

  const parsed = parsePrArg(arg);
  if (!parsed) die(`unrecognized PR argument: ${arg}`);

  // 2. Resolve PR via gh
  const prViewRaw = execGh([
    "pr", "view", String(parsed.number), "--repo", `${parsed.owner}/${parsed.repo}`,
    "--json",
    "number,title,state,url,isDraft,isCrossRepository,headRefName,headRefOid,headRepositoryOwner,headRepository,baseRefName,baseRefOid,additions,deletions,changedFiles,files",
  ]);
  const pr = parseJson(prViewRaw, isPrView, "gh pr view");
  if (!matchesPr(parsed, pr.number, pr.url)) die("PR identity does not match the requested repository and number");
  if (!OID.test(pr.headRefOid) || !OID.test(pr.baseRefOid)) die("PR metadata lacks exact base and head SHAs");

  if (pr.state !== "OPEN") {
    console.error(`pr-context: warning: PR #${pr.number} is ${pr.state}; reviewing anyway`);
  }

  const baseRemote = fetchPinnedSource(parsed, pr);
  const repoRoot = owningCheckout();
  const worktreePath = pinnedWorktree(repoRoot, parsed, pr);

  // GitHub's LEFT anchors start at the common ancestor, not the base branch tip.
  const mergeBaseSha = mergeBaseAt(worktreePath, pr.baseRefOid, pr.headRefOid);
  const diffBytes = diffAt(worktreePath, mergeBaseSha, pr.headRefOid);

  const changedFiles = pr.files;

  // 9. Build the context blob and the exact diff bytes
  const context: PrContextFile = {
    pr: {
      number: pr.number,
      title: pr.title,
      url: pr.url,
      state: pr.state,
      is_draft: pr.isDraft,
      is_fork: pr.isCrossRepository,
      head_ref: pr.headRefName,
      base_ref: pr.baseRefName,
      additions: pr.additions,
      deletions: pr.deletions,
      changed_files: pr.changedFiles,
    },
    owner: parsed.owner,
    repo: parsed.repo,
    head_sha: pr.headRefOid,
    base_sha: pr.baseRefOid,
    pin_version: 3,
    merge_base_sha: mergeBaseSha,
    worktree: worktreePath,
    base_remote: baseRemote,
    fetched_at: new Date().toISOString(),
    changed_files_detail: changedFiles,
  };
  const contextBytes = new TextEncoder().encode(JSON.stringify(context, null, 2));

  // 10. Retain the pinned evidence on the configured run-private adapter.
  const pin = { pin_id: `v3-${pr.baseRefOid}..${pr.headRefOid}`, base_sha: pr.baseRefOid, head_sha: pr.headRefOid };
  const names = pinNames(parsed, pin.pin_id);
  let retained: RetainedPin;
  let binding: PinBinding;
  try {
    binding = await boundScope(repoRoot);
    retained = await retainPinnedEvidence({ cwd: repoRoot, binding, pin, pr: parsed, mergeBaseSha, contextBytes, diffBytes });
  } catch (e: unknown) {
    die(`retaining pinned evidence on the configured service failed: ${formatExecError(e)}`);
  }

  // Export the retained bytes, including when this pin already existed.
  await withBoundStore(repoRoot, binding.context, async (store) => {
    const pinnedContext = await store.read(consumerKey(binding.scope, PIN_KIND, PIN_SUBJECT, names.context), retained.context_revision);
    const pinnedDiff = await store.read(consumerKey(binding.scope, PIN_KIND, PIN_SUBJECT, names.diff), retained.diff_revision);
    if (!pinnedContext || !pinnedDiff) die("retained pinned evidence could not be exported");
    verifyPin(parsed, retained, pinnedContext.bytes, pinnedDiff.bytes);
    writeFileSync(join(worktreePath, "pr-context.json"), pinnedContext.bytes);
    writeFileSync(join(worktreePath, "pr.diff"), pinnedDiff.bytes);
  });

  // 12. Tight stdout summary — the LLM `jq`s pr-context.json for details
  const tight = {
    pr_number: pr.number,
    pr_title: pr.title,
    pr_url: pr.url,
    pr_state: pr.state,
    is_fork: pr.isCrossRepository,
    worktree: worktreePath,
    head_sha: pr.headRefOid,
    base_sha: pr.baseRefOid,
    ...(retained.merge_base_sha ? { merge_base_sha: retained.merge_base_sha } : {}),
    base_remote: baseRemote,
    changed_files_count: changedFiles.length,
    context_path: join(worktreePath, "pr-context.json"),
    diff_path: join(worktreePath, "pr.diff"),
    retained: {
      subject_id: PIN_SUBJECT,
      kind: PIN_KIND,
      context_logical_name: names.context,
      diff_logical_name: names.diff,
      ...retained,
    },
  };
  console.log(JSON.stringify(tight, null, 2));
}

// ---------- restore / list ----------

async function restore(argv: readonly string[]): Promise<void> {
  execGit(["rev-parse", "--is-inside-work-tree"]);
  const flags = parseFlags(argv);
  const arg = flags.positional[0];
  if (!arg) die(`--restore requires a PR argument\n${USAGE}`);
  const parsed = parsePrArgOffline(arg);
  const repoRoot = owningCheckout();

  let restored: RestoredPinnedEvidence;
  try {
    restored = await readPinnedEvidence({
      cwd: repoRoot, binding: await boundScope(repoRoot), ...parsed, headSha: flags.headSha, pinId: flags.pinId,
    });
  } catch (e: unknown) {
    // No local fallback: a service outage must not silently refetch or reuse exports.
    die(`reading retained pinned evidence from the configured service failed: ${formatExecError(e)}`);
  }

  const outDir = flags.out ?? join(repoRoot, ".worktrees", githubRepo(parsed), `pr-${parsed.number}`, `${restored.pin.pin_id}-evidence`);
  const liveDir = pinDirectory(repoRoot, parsed, restored.pin.base_sha, restored.pin.head_sha);
  const historicalDir = historicalCaptureDirectory(repoRoot, parsed);
  assertEvidenceDestination(resolve(outDir), liveDir, historicalDir);
  mkdirSync(outDir, { recursive: true });
  assertEvidenceDestination(realpathSync(outDir), liveDir, historicalDir);
  const contextPath = join(outDir, "pr-context.json");
  const diffPath = join(outDir, "pr.diff");
  writeFileSync(contextPath, restored.contextBytes);
  writeFileSync(diffPath, restored.diffBytes);

  const summary = {
    pr_number: parsed.number,
    owner: parsed.owner,
    repo: parsed.repo,
    pin_id: restored.pin.pin_id,
    base_sha: restored.pin.base_sha,
    head_sha: restored.pin.head_sha,
    restored_from: "configured-adapter",
    source_verification: restored.sourceVerification,
    posting_eligible: false,
    ...(restored.mergeBaseSha ? { merge_base_sha: restored.mergeBaseSha } : {}),
    context_revision: restored.pin.context_revision,
    diff_revision: restored.pin.diff_revision,
    context_sha256: restored.pin.context_sha256,
    diff_sha256: restored.pin.diff_sha256,
    context_path: contextPath,
    diff_path: diffPath,
  };
  console.log(JSON.stringify(summary, null, 2));
}

function assertEvidenceDestination(out: string, liveDir: string, historicalDir: string): void {
  if (out === liveDir || out === historicalDir) die("restored pins are evidence only; choose an output separate from the live capture worktree");
}

async function list(argv: readonly string[]): Promise<void> {
  execGit(["rev-parse", "--is-inside-work-tree"]);
  const flags = parseFlags(argv);
  const arg = flags.positional[0];
  if (!arg) die(`--list requires a PR argument\n${USAGE}`);
  const parsed = parsePrArgOffline(arg);
  const repoRoot = owningCheckout();
  let pins: RetainedListing[];
  try {
    pins = await listPinnedEvidence({ cwd: repoRoot, binding: await boundScope(repoRoot), owner: parsed.owner, repo: parsed.repo, number: parsed.number });
  } catch (e: unknown) {
    die(`listing retained pinned evidence from the configured service failed: ${formatExecError(e)}`);
  }
  console.log(JSON.stringify({
    pr_number: parsed.number,
    owner: parsed.owner,
    repo: parsed.repo,
    listed_from: "configured-adapter",
    pins,
  }, null, 2));
}

// ---------- main ----------

async function main(argv: readonly string[]): Promise<void> {
  const mode = argv[0];
  if (mode === "--restore" || mode === "--list") {
    // The adapter's Git-based identity/publication reads must not fetch either.
    process.env.GIT_NO_LAZY_FETCH = "1";
    process.env.GIT_ALLOW_PROTOCOL = "";
  }
  if (mode === "--restore") return restore(argv.slice(1));
  if (mode === "--list") return list(argv.slice(1));
  const flags = parseFlags(argv);
  if (flags.positional.length === 1 && flags.positional[0] === "--help") {
    console.error(USAGE);
    process.exit(0);
  }
  if (flags.positional.length !== 1) {
    console.error(USAGE);
    process.exit(flags.positional.length === 0 ? 2 : 1);
  }
  await capture(flags.positional[0]!);
}

if (import.meta.main) {
  await main(process.argv.slice(2));
}