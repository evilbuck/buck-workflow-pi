import { assertEmptyOrReplay, emptySnapshot, quarantineMappedLegacy, revisionRow, rowRevision, rowKey, scopeSnapshot, validateSnapshot, type MigrationInstallOptions, type MigrationSnapshot } from "./migration.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { ArtifactKey, ArtifactQuery, ArtifactRevision, CheckpointSeal, LifecycleRecord, LifecycleTransition, RunReceipt, ScopedCorrection, StorageStore } from "./contract.js";
import { cloneRevision, keyId, searchableText, validateRevision, visible } from "./adapter-utils.js";
import { assertCorrectionPredecessor, assertReceiptComplete, assertReceiptIdentity, assertReceiptReadback, correctionDecision, correctionQuery, inspectStoredLifecycle, lifecycleRevision, receiptRevisionReadable, selectPage, tombstoneRevision, TOMBSTONE_SOURCE, type KeyedPageItem, type StoredCorrection } from "./domain.js";
import { overlayPublishedRevisions } from "./visibility.js";
import { validateArtifactKey } from "./identity.js";
import { checkpointBinding, reconcileStore, validateCheckpointSeal, type CheckpointRecord } from "./publication.js";

interface ManifestRecord {
  key: ArtifactKey;
  revision: string;
  sha256: string;
  author: string;
  source: string;
  createdAt: string;
  links: readonly ArtifactKey[];
  blob: string;
  searchText?: string;
}

interface Manifest {
  generation: number;
  current: Record<string, string>;
  revisions: Record<string, ManifestRecord>;
  lifecycle: Record<string, { revision: string; state: string; evidence: readonly string[] }>;
  lifecycleScope: Record<string, { revision: string; state: string; evidence: readonly string[]; provenance: LifecycleRecord["provenance"] }>;
  corrections: Record<string, StoredCorrection>;
  receipts: Record<string, RunReceipt>;
  checkpoints: Record<string, CheckpointSeal & { id: string; boundCommit?: string }>;
  migrationExtras?: Partial<MigrationSnapshot["tables"]>;
  migrationImported?: Record<string, true>;
}

interface ProjectionStamp {
  projected: Record<string, { revision: string; sha256: string }>;
  owners: Record<string, string>;
}

const EMPTY: Manifest = { generation: 0, current: {}, revisions: {}, lifecycle: {}, lifecycleScope: {}, corrections: {}, receipts: {}, checkpoints: {} };

/** Lock queues shared by every store instance over one root in this process; an entry is dropped as soon as it is idle. */
const LOCK_LANES = new Map<string, { tail: Promise<void>; active: number }>();

/** The minimal synchronous surface shared by `node:sqlite` DatabaseSync and `bun:sqlite` Database. */
interface LockDatabase {
  exec(sql: string): void;
  close(): void;
}

type LockDatabaseConstructor = new (path: string) => LockDatabase;

let lockDatabaseModule: Promise<LockDatabaseConstructor> | undefined;

/**
 * Resolves the crash-safe lock driver once. `node:sqlite` is preferred; `bun:sqlite` is imported through a
 * non-literal specifier so the bundler and type-checker do not require it. Fails closed with a named error.
 */
function loadLockDatabase(): Promise<LockDatabaseConstructor> {
  lockDatabaseModule ??= (async () => {
    try {
      const sqlite = await import("node:sqlite") as { DatabaseSync?: LockDatabaseConstructor };
      if (typeof sqlite.DatabaseSync === "function") return sqlite.DatabaseSync;
    } catch {
      // Fall through to the Bun driver.
    }
    try {
      const specifier = `bun${":sqlite"}`;
      const sqlite = await import(specifier) as { Database?: LockDatabaseConstructor };
      if (typeof sqlite.Database === "function") return sqlite.Database;
    } catch {
      // Both drivers unavailable: fail closed below.
    }
    throw new Error("file storage requires node:sqlite or bun:sqlite for a crash-safe lock");
  })();
  return lockDatabaseModule;
}

function lockBusy(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errcode = "errcode" in error && typeof error.errcode === "number" ? error.errcode : undefined;
  const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
  return errcode === 5 || errcode === 6 || code === "SQLITE_BUSY" || code === "SQLITE_LOCKED";
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM means the process exists but belongs to another user: treat it as live and fail closed.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function correctionStorageKey(correction: ScopedCorrection): string {
  return `${correction.key.projectId}\0${correction.key.branchId ?? ""}\0${keyId(correction.key)}\0${correction.idempotencyKey}`;
}

function listedItem(record: ManifestRecord, revision: string): KeyedPageItem {
  return { key: record.key, revision, createdAt: record.createdAt, logicalName: record.key.logicalName, source: record.source, searchText: record.searchText ?? "" };
}

function matchesListQuery(record: ManifestRecord, revision: string, query: ArtifactQuery): boolean {
  if (record.key.projectId !== query.projectId) return false;
  if (query.subjectId !== undefined && record.key.subjectId !== query.subjectId) return false;
  if (query.kind !== undefined && record.key.kind !== query.kind) return false;
  if (query.logicalNamePrefix !== undefined && !record.key.logicalName.startsWith(query.logicalNamePrefix)) return false;
  return visible({ ...record, revision, bytes: new Uint8Array() } as ArtifactRevision, query);
}

export interface FileStoreOptions {
  root: string;
  editableRoot?: string;
  lockTimeoutMs?: number;
  externalNamespace?: boolean;
  subjectNamespace?: boolean;
  projectKey?: string;
  migrationBranchId?: string;
}

export class FileStorageStore implements StorageStore {
  readonly #root: string;
  readonly #editableRoot: string;
  readonly #timeout: number;
  readonly #externalNamespace: boolean;
  readonly #subjectNamespace: boolean;
  readonly #migrationBranchId: string | undefined;
  #lockDb: LockDatabase | undefined;
  #lockActive = false;
  #legacyMigrated = false;
  #operations = 0;
  #closeRequested = false;
  #touched: string[] = [];

  constructor(options: FileStoreOptions) {
    this.#root = resolve(options.root);
    this.#editableRoot = resolve(options.editableRoot ?? options.root);
    this.#timeout = options.lockTimeoutMs ?? 10_000;
    this.#externalNamespace = options.externalNamespace ?? false;
    this.#subjectNamespace = options.subjectNamespace ?? false;
    this.#migrationBranchId = options.migrationBranchId;
  }

  /**
   * Ends an active transaction and closes the lock connection. Idempotent, and deferred while an operation is
   * in flight so a close cannot roll back a transaction mid-write or release the mutex under the writer.
   */
  close(): void {
    if (this.#operations > 0) {
      this.#closeRequested = true;
      return;
    }
    this.#finishClose();
  }

  #finishClose(): void {
    this.#closeRequested = false;
    const database = this.#lockDb;
    if (!database) return;
    this.#lockDb = undefined;
    if (this.#lockActive) {
      this.#lockActive = false;
      try { database.exec("ROLLBACK"); }
      catch { /* the connection is closing; the kernel releases the transaction regardless */ }
    }
    try { database.close(); }
    catch { /* idempotent teardown */ }
  }

  async read(key: ArtifactKey, revision?: string): Promise<ArtifactRevision | null> {
    return this.#locked(() => this.#readLocked(key, revision, true));
  }

  /** Head revision only. Does not import checkout bytes as a direct edit. */
  async readCanonical(key: ArtifactKey): Promise<ArtifactRevision | null> {
    return this.#locked(() => this.#readLocked(key, undefined, false));
  }

  async #readLocked(key: ArtifactKey, revision: string | undefined, reconcile: boolean): Promise<ArtifactRevision | null> {
    validateArtifactKey(key);
    await this.#discardInterrupted();
    const manifest = await this.#load();
    const id = keyId(key);
    const revisionId = revision ?? manifest.current[id];
    if (!revisionId) return null;
    const record = manifest.revisions[this.#recordId(id, revisionId)];
    if (!record) return null;
    if (revision === undefined && record.source === TOMBSTONE_SOURCE) return null;
    const bytes = new Uint8Array(await readFile(this.#blobPath(record.blob)));
    if (!reconcile || revision !== undefined) return this.#materialize(record, revisionId, bytes);
    return this.#readCurrent(key, id, revisionId, record, bytes);
  }

  async #readCurrent(key: ArtifactKey, id: string, revisionId: string, record: ManifestRecord, bytes: Uint8Array): Promise<ArtifactRevision> {
    const projection = await this.#readEditable(key);
    if (!projection || projection.equals(Buffer.from(bytes))) return this.#materialize(record, revisionId, bytes);
    const stamp = await this.#loadStamp();
    if (this.#isUserEdit(stamp, id, revisionId, record.sha256, key)) return this.#storeDirectEdit(key, record, revisionId, projection);
    if (this.#ownsProjection(stamp, id, key)) await this.#projectRecord(record, bytes);
    return this.#materialize(record, revisionId, bytes);
  }

  async #storeDirectEdit(key: ArtifactKey, record: ManifestRecord, revisionId: string, projection: Buffer): Promise<ArtifactRevision> {
    const edited = new Uint8Array(projection);
    const [reconciled] = await this.#mutateLocked(async (manifest) => {
      const item: ArtifactRevision = {
        key: { ...key },
        revision: randomUUID(),
        bytes: edited,
        sha256: createHash("sha256").update(edited).digest("hex"),
        author: record.author,
        source: "direct-file-edit",
        createdAt: new Date().toISOString(),
        links: record.links,
        expectedRevision: revisionId,
      };
      await this.#stageRevision(manifest, item);
      return [cloneRevision(item)];
    });
    if (!reconciled) throw new Error("direct file edit was not stored");
    return reconciled;
  }

  async list(query: ArtifactQuery): Promise<readonly ArtifactRevision[]> {
    return this.#queryPage(query);
  }

  async search(query: ArtifactQuery & { text: string }): Promise<readonly ArtifactRevision[]> {
    return this.#queryPage(query);
  }

  async #queryPage(query: ArtifactQuery & { text?: string }): Promise<ArtifactRevision[]> {
    const page = await this.#locked(async () => {
      await this.#discardInterrupted();
      let manifest = await this.#load();
      for (const [id, revision] of Object.entries(manifest.current)) {
        const record = manifest.revisions[this.#recordId(id, revision)];
        if (record?.source === TOMBSTONE_SOURCE || record?.key.branchId !== query.branchId || !matchesListQuery(record, revision, query)) continue;
        const bytes = new Uint8Array(await readFile(this.#blobPath(record.blob)));
        const current = await this.#readCurrent(record.key, id, revision, record, bytes);
        if (current.revision !== revision) manifest = await this.#load();
      }
      return selectPage(this.#pageItems(manifest, query), query);
    });
    return this.#loadPage(page);
  }

  /** Reconcile a discovered set in one locked manifest transaction. */
  async importProjections(keys: readonly ArtifactKey[], eligible: (key: ArtifactKey) => boolean): Promise<void> {
    await this.#locked(async () => {
      await this.#discardInterrupted();
      let manifest = await this.#load();
      const missing: ArtifactKey[] = [];
      for (const key of keys) {
        validateArtifactKey(key);
        const id = keyId(key);
        const revision = manifest.current[id];
        const record = revision && manifest.revisions[this.#recordId(id, revision)];
        if (!revision || !record || record.source === TOMBSTONE_SOURCE) {
          missing.push(key);
          continue;
        }
        const bytes = new Uint8Array(await readFile(this.#blobPath(record.blob)));
        const current = await this.#readCurrent(key, id, revision, record, bytes);
        if (current.revision !== revision) manifest = await this.#load();
      }
      this.#touched = [];
      await this.#stageMissingProjections(manifest, missing, eligible);
      const touched = this.#touched;
      this.#touched = [];
      if (touched.length) await this.#publish(manifest, touched);
    });
  }

  async #stageMissingProjections(manifest: Manifest, missing: readonly ArtifactKey[], eligible: (key: ArtifactKey) => boolean): Promise<void> {
    for (const key of missing) {
      if (!eligible(key)) continue;
      const bytes = await this.#readEditable(key);
      if (!bytes) continue;
      const item: ArtifactRevision = { key, revision: randomUUID(), bytes, sha256: createHash("sha256").update(bytes).digest("hex"), author: "workflow-state", source: "projection-import", createdAt: new Date().toISOString(), links: [], expectedRevision: null };
      await this.#stageRevision(manifest, item);
    }
  }

  async writeBatch(revisions: readonly ArtifactRevision[], guardEditable = false): Promise<readonly ArtifactRevision[]> {
    return this.#mutate(async (manifest) => {
      for (const item of revisions) await this.#stageRevision(manifest, item, guardEditable);
      return revisions.map(cloneRevision);
    });
  }

  async correct(correction: ScopedCorrection, guardEditable = false): Promise<ArtifactRevision | null> {
    return this.#mutate((manifest) => this.#applyCorrection(manifest, correction, guardEditable));
  }

  async #applyCorrection(manifest: Manifest, correction: ScopedCorrection, guardEditable: boolean): Promise<ArtifactRevision | null> {
    const storedKey = correctionStorageKey(correction);
    const existing = manifest.corrections[storedKey] ?? null;
    if (correctionDecision(existing, correction) === "replay") return this.#replayCorrection(manifest, correction, existing!);
    const key = correction.key;
    const visible = this.#pageItems(manifest, { ...correctionQuery(correction), subjectId: key.subjectId, kind: key.kind, logicalNamePrefix: key.logicalName })
      .filter(({ key: candidate }) => candidate.logicalName === key.logicalName && candidate.worktreeId === key.worktreeId && candidate.runId === key.runId);
    const expected = assertCorrectionPredecessor(visible, correction);
    const item = correction.replacement ?? tombstoneRevision(correction.key, correction.predecessorRevision);
    await this.#stageRevision(manifest, { ...item, expectedRevision: expected }, guardEditable, correction.replacement !== null);
    manifest.corrections[storedKey] = { predecessorRevision: correction.predecessorRevision, resultRevision: item.revision, replacementSha256: correction.replacement?.sha256 ?? null };
    return correction.replacement ? cloneRevision(item) : null;
  }


  async #replayCorrection(manifest: Manifest, correction: ScopedCorrection, stored: StoredCorrection): Promise<ArtifactRevision | null> {
    if (!stored.resultRevision || stored.replacementSha256 === null) return null;
    const record = manifest.revisions[this.#recordId(keyId(correction.key), stored.resultRevision)];
    if (!record) throw new Error("uncertain persistence blocks save");
    return this.#materialize(record, stored.resultRevision, new Uint8Array(await readFile(this.#blobPath(record.blob))));
  }


  async transition(input: LifecycleTransition): Promise<string> {
    await this.#queryPage({ projectId: input.projectId, branchId: input.branchId, subjectId: input.subjectId, publishedRevisionIds: input.publishedRevisionIds ?? [] });
    return this.#mutate(async (manifest) => {
      const items = await this.#evidenceBodies(manifest, input);
      const item = lifecycleRevision(items, input);
      await this.#stageRevision(manifest, item);
      return item.revision;
    });
  }

  async inspectLifecycle(projectId: string, branchId: string, subjectId: string, publishedRevisionIds: readonly string[] = []): Promise<LifecycleRecord | null> {
    return inspectStoredLifecycle(await this.list({ projectId, branchId, subjectId, publishedRevisionIds }), projectId, branchId, subjectId);
  }

  async writeReceipt(receipt: RunReceipt): Promise<void> {
    await this.#mutate(async (manifest) => { await this.#persistReceipt(manifest, receipt); });
  }

  async #persistReceipt(manifest: Manifest, receipt: RunReceipt): Promise<void> {
    const key = `${receipt.projectId}\0${receipt.runId}`;
    const current = manifest.receipts[key] ?? null;
    assertReceiptIdentity(current, receipt);
    assertReceiptComplete(current, receipt, await this.#readableRevisionIds(manifest, receipt));
    const stored = { ...receipt, artifactRevisions: [...receipt.artifactRevisions], metadataDuties: receipt.metadataDuties ? [...receipt.metadataDuties] : undefined };
    manifest.receipts[key] = stored;
    assertReceiptReadback(stored, receipt);
  }

  async readReceipt(projectId: string, runId: string): Promise<RunReceipt | null> {
    const receipt = (await this.#load()).receipts[`${projectId}\0${runId}`];
    return receipt ? { ...receipt, artifactRevisions: [...receipt.artifactRevisions], metadataDuties: receipt.metadataDuties ? [...receipt.metadataDuties] : undefined } : null;
  }

  #pageItems(manifest: Manifest, query: ArtifactQuery): KeyedPageItem[] {
    const records = [];
    for (const record of Object.values(manifest.revisions)) {
      const revision = record.revision;
      const current = manifest.current[keyId(record.key)] === revision;
      if ((current || (record.key.branchId !== query.branchId && query.publishedRevisionIds.includes(revision))) && matchesListQuery(record, revision, query)) records.push(listedItem(record, revision));
    }
    return overlayPublishedRevisions(records, query.branchId);
  }

  async #loadPage(page: readonly KeyedPageItem[]): Promise<ArtifactRevision[]> {
    const results: ArtifactRevision[] = [];
    for (const item of page) {
      const loaded = await this.read(item.key, item.revision);
      if (loaded) results.push(loaded);
    }
    return results;
  }

  async #evidenceBodies(manifest: Manifest, input: LifecycleTransition): Promise<ArtifactRevision[]> {
    const query: ArtifactQuery = { projectId: input.projectId, branchId: input.branchId, subjectId: input.subjectId, publishedRevisionIds: input.publishedRevisionIds ?? [] };
    const bodies: ArtifactRevision[] = [];
    for (const item of selectPage(this.#pageItems(manifest, query), {})) {
      const record = manifest.revisions[this.#recordId(keyId(item.key), item.revision)];
      if (!record) throw new Error("uncertain persistence blocks save");
      bodies.push(this.#materialize(record, item.revision, new Uint8Array(await readFile(this.#blobPath(record.blob)))));
    }
    return bodies;
  }

  async #readableRevisionIds(manifest: Manifest, receipt: RunReceipt): Promise<Set<string>> {
    const readable = new Set<string>();
    for (const record of Object.values(manifest.revisions)) {
      if (!receipt.artifactRevisions.includes(record.revision)) continue;
      const item = this.#materialize(record, record.revision, new Uint8Array(await readFile(this.#blobPath(record.blob))));
      if (receiptRevisionReadable(item, receipt)) readable.add(record.revision);
    }
    return readable;
  }

  async sealCheckpoint(checkpoint: CheckpointSeal): Promise<string> {
    const current = await this.#load();
    await validateCheckpointSeal(checkpoint, async (revision) => {
      const record = Object.values(current.revisions).find((item) =>
        item.revision === revision && item.key.projectId === checkpoint.projectId && item.key.branchId === checkpoint.branchId);
      return record ? this.read(record.key, revision) : null;
    });
    for (const [id, revisionId] of Object.entries(current.current)) {
      const record = current.revisions[this.#recordId(id, revisionId)];
      if (record) await this.read(record.key);
    }
    return this.#mutate((manifest) => {
      const id = randomUUID();
      manifest.checkpoints[id] = { ...checkpoint, revisionSet: checkpoint.revisionSet.map((revision) => ({ ...revision })), id };
      return id;
    });
  }

  async bindCheckpoint(checkpointId: string, commit: string, cwd: string): Promise<void> {
    await this.#mutate((manifest) => {
      const checkpoint = manifest.checkpoints[checkpointId];
      if (!checkpoint) throw new Error("unknown checkpoint");
      checkpoint.boundCommit = checkpointBinding(cwd, checkpoint, commit);
    });
  }

  async listCheckpoints(projectId: string): Promise<readonly CheckpointRecord[]> {
    return Object.values((await this.#load()).checkpoints).filter(x => x.projectId === projectId);
  }

  async correctionLineage(projectId: string): Promise<ReadonlyMap<string, string>> {
    const parents = new Map<string, string>();
    for (const [key, record] of Object.entries((await this.#load()).corrections)) {
      if (key.startsWith(`${projectId}\0`) && record.resultRevision) parents.set(record.resultRevision, record.predecessorRevision);
    }
    return parents;
  }

  async listScopes(projectId: string): Promise<readonly Pick<ArtifactKey, "branchId" | "worktreeId" | "runId">[]> {
    const scopes = new Map<string, Pick<ArtifactKey, "branchId" | "worktreeId" | "runId">>();
    for (const record of Object.values((await this.#load()).revisions)) {
      if (record.key.projectId !== projectId) continue;
      const { branchId, worktreeId, runId } = record.key;
      const scope = { branchId, worktreeId, runId };
      scopes.set(JSON.stringify(scope), scope);
    }
    return [...scopes.values()];
  }

  async checkpointSnapshot(projectId: string, branchId: string): Promise<readonly ArtifactRevision[]> {
    const manifest = await this.#load();
    const results: ArtifactRevision[] = [];
    for (const [id, revision] of Object.entries(manifest.current)) {
      const record = manifest.revisions[this.#recordId(id, revision)];
      if (!record || record.key.projectId !== projectId || record.key.branchId !== branchId || record.key.worktreeId || record.key.runId) continue;
      const current = await this.read(record.key);
      const item = current ?? await this.read(record.key, revision);
      if (item) results.push(item);
    }
    return results;
  }

  async readCheckpointRevision(projectId: string, branchId: string, revision: string): Promise<ArtifactRevision | null> {
    const record = Object.values((await this.#load()).revisions).find(x => x.key.projectId === projectId && x.key.branchId === branchId && x.revision === revision);
    return record ? this.read(record.key, revision) : null;
  }

  async reconcile(integrationTip: string, cwd: string, projectId: string): Promise<readonly string[]> {
    return reconcileStore(this, cwd, projectId, integrationTip);
  }

  /** Read the immutable generation only: no discovery, reconciliation, or projection. */
  async migrationSnapshot(projectId: string): Promise<MigrationSnapshot> {
    return quarantineMappedLegacy(await this.#snapshot(await this.#load(), projectId));
  }

  async #snapshot(manifest: Manifest, projectId: string): Promise<MigrationSnapshot> {
    const snapshot = emptySnapshot(projectId);
    for (const [table, rows] of Object.entries(manifest.migrationExtras ?? {})) snapshot.tables[table as keyof MigrationSnapshot["tables"]] = [...rows];
    for (const record of Object.values(manifest.revisions)) {
      if (record.key.projectId !== projectId) continue;
      const bytes = new Uint8Array(await readFile(this.#blobPath(record.blob)));
      snapshot.tables.artifact_revisions.push(revisionRow(this.#materialize(record, record.revision, bytes)));
    }
    for (const [id, revision] of Object.entries(manifest.current)) {
      const record = manifest.revisions[this.#recordId(id, revision)];
      if (!record || record.key.projectId !== projectId) continue;
      const row = revisionRow(this.#materialize(record, revision, new Uint8Array()));
      snapshot.tables.artifact_pointers.push(Object.fromEntries(["project_id", "subject_id", "kind", "logical_name", "branch_id", "worktree_id", "run_id", "revision"].map(k => [k, row[k]])));
    }
    for (const [id, correction] of Object.entries(manifest.corrections)) {
      const [project, branch, artifactKey, ...idempotency] = id.split("\0");
      // keyId is JSON, so it contains no literal NULs.
      if (project === projectId) snapshot.tables.artifact_corrections.push({ project_id: project, branch_id: branch, artifact_key: artifactKey, idempotency_key: idempotency.join("\0"), predecessor_revision: correction.predecessorRevision, result_revision: correction.resultRevision, replacement_sha256: correction.replacementSha256 });
    }
    for (const receipt of Object.values(manifest.receipts)) {
      if (receipt.projectId !== projectId) continue;
      snapshot.tables.artifact_runs.push({ project_id: projectId, run_id: receipt.runId, branch_id: receipt.branchId, worktree_id: receipt.worktreeId, attempt_id: receipt.attemptId, status: receipt.status, artifact_revisions: receipt.artifactRevisions });
      if (receipt.kind !== undefined || receipt.metadataDuties !== undefined) snapshot.tables.artifact_run_duties.push({ project_id: projectId, run_id: receipt.runId, receipt_kind: receipt.kind ?? "rows", metadata_duties: receipt.metadataDuties ?? [] });
    }
    for (const cp of Object.values(manifest.checkpoints)) if (cp.projectId === projectId) snapshot.tables.artifact_checkpoints.push({ id: cp.id, project_id: projectId, branch_id: cp.branchId, commit_sha: cp.commit, integration_tip: cp.integrationTip, revision_set: cp.revisionSet, bound_commit: cp.boundCommit ?? null });
    for (const row of snapshot.tables.artifact_revisions) {
      if (!manifest.migrationImported?.[`${projectId}\0${row.revision}`]) snapshot.tables.artifact_search_text.push({ project_id: projectId, revision: row.revision, search_text: searchableText(Buffer.from(String(row.bytes), "base64")) });
    }
    for (const [subject, value] of Object.entries(manifest.lifecycle)) snapshot.tables.artifact_lifecycle.push({ subject_id: subject, revision: value.revision, state: value.state, evidence: value.evidence });
    for (const value of Object.values(manifest.lifecycleScope)) {
      const record = snapshot.tables.artifact_revisions.find(row => row.revision === value.revision && row.kind === "subject-index");
      if (record) snapshot.tables.artifact_lifecycle_scope.push({ project_id: projectId, branch_id: record.branch_id, subject_id: record.subject_id, revision: value.revision, state: value.state, evidence: value.evidence, provenance: value.provenance });
    }
    return scopeSnapshot(snapshot);
  }

  async installSnapshot(snapshot: MigrationSnapshot, options?: MigrationInstallOptions): Promise<void> {
    if (options?.merge) throw new Error("Merge install is not supported on this adapter");
    validateSnapshot(snapshot);
    await this.#locked(async () => {
      if (assertEmptyOrReplay(await this.#snapshot(await this.#load(), snapshot.projectId), snapshot)) return;
      await this.#mutateLocked(async manifest => {
        for (const row of snapshot.tables.artifact_revisions) await this.#stageRevision(manifest, rowRevision(row));
        for (const row of snapshot.tables.artifact_revisions) delete manifest.current[keyId(rowKey(row))];
        for (const row of snapshot.tables.artifact_pointers) manifest.current[keyId(rowKey(row))] = String(row.revision);
        for (const row of snapshot.tables.artifact_corrections) manifest.corrections[`${row.project_id}\0${row.branch_id}\0${row.artifact_key}\0${row.idempotency_key}`] = { predecessorRevision: String(row.predecessor_revision), resultRevision: row.result_revision as string | null, replacementSha256: row.replacement_sha256 as string | null };
        this.#installMigrationDomain(manifest, snapshot);
        this.#installMigrationExtras(manifest, snapshot);
        this.#touched = this.#migrationProjectionIds(snapshot);
      });
    });
  }

  #installMigrationDomain(manifest: Manifest, snapshot: MigrationSnapshot): void {
    for (const row of snapshot.tables.artifact_runs) {
      const duties = snapshot.tables.artifact_run_duties.find(d => d.run_id === row.run_id);
      const receipt: RunReceipt = { projectId: String(row.project_id), branchId: String(row.branch_id), worktreeId: String(row.worktree_id), runId: String(row.run_id), attemptId: String(row.attempt_id), status: row.status as RunReceipt["status"], artifactRevisions: row.artifact_revisions as string[], kind: duties?.receipt_kind as RunReceipt["kind"], metadataDuties: duties?.metadata_duties as string[] };
      manifest.receipts[`${receipt.projectId}\0${receipt.runId}`] = receipt;
    }
    for (const row of snapshot.tables.artifact_checkpoints) manifest.checkpoints[String(row.id)] = { id: String(row.id), projectId: String(row.project_id), branchId: String(row.branch_id), commit: String(row.commit_sha), integrationTip: String(row.integration_tip), revisionSet: row.revision_set as CheckpointSeal["revisionSet"], ...(row.bound_commit ? { boundCommit: String(row.bound_commit) } : {}) };
  }

  #installMigrationExtras(manifest: Manifest, snapshot: MigrationSnapshot): void {
    const extras = manifest.migrationExtras ?? {};
    for (const table of ["artifact_lifecycle", "artifact_lifecycle_scope", "artifact_publications", "artifact_attachments", "artifact_import_provenance", "artifact_search_text"] as const) extras[table] = [...(extras[table] ?? []), ...snapshot.tables[table]];
    manifest.migrationExtras = extras;
    manifest.migrationImported ??= {};
    for (const row of snapshot.tables.artifact_revisions) manifest.migrationImported[`${snapshot.projectId}\0${row.revision}`] = true;
  }

  #migrationProjectionIds(snapshot: MigrationSnapshot): string[] {
    const pointers = snapshot.tables.artifact_pointers;
    if (this.#externalNamespace) return pointers.map(row => keyId(rowKey(row)));
    if (!this.#migrationBranchId) return [];
    return pointers.filter(row => row.branch_id === this.#migrationBranchId && !row.worktree_id && !row.run_id).map(row => keyId(rowKey(row)));
  }


  #validateProjectionRevision(item: ArtifactRevision): void {
    validateRevision(item);
    validateArtifactKey(item.key);
    for (const link of item.links) validateArtifactKey(link);
    this.#editablePath(item.key.logicalName, item.key);
  }

  async #stageRevision(manifest: Manifest, item: ArtifactRevision, guardEditable = false, correcting = false): Promise<void> {
    this.#validateProjectionRevision(item);
    const id = keyId(item.key);
    const current = manifest.current[id] ?? null;
    if (item.expectedRevision !== undefined && item.expectedRevision !== current) throw new Error(`stale revision rejected for ${item.key.logicalName}`);
    if (guardEditable) await this.#protectEditableProjection(manifest, item, current, correcting);
    const recordId = this.#recordId(id, item.revision);
    if (manifest.revisions[recordId]) throw new Error(`immutable revision already exists: ${item.revision}`);
    const blob = `${item.sha256}.bin`;
    await this.#writeRevisionBlob(blob, item);

    if (!this.#touched.includes(id)) this.#touched.push(id);
    manifest.revisions[recordId] = { key: { ...item.key }, revision: item.revision, sha256: item.sha256, author: item.author, source: item.source, createdAt: item.createdAt, links: item.links.map((link) => ({ ...link })), blob, searchText: searchableText(item.bytes) };
    manifest.current[id] = item.revision;
  }

  async #writeRevisionBlob(blob: string, item: ArtifactRevision): Promise<void> {
    const blobPath = this.#blobPath(blob);
    await mkdir(dirname(blobPath), { recursive: true, mode: 0o700 });
    try { await writeFile(blobPath, item.bytes, { flag: "wx", mode: 0o600 }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const existing = await readFile(blobPath);
      if (createHash("sha256").update(existing).digest("hex") !== item.sha256) throw new Error("content-addressed blob hash collision");
    }
  }

  #projectionGuard({ subjectId, kind, logicalName, runId }: ArtifactKey, correcting: boolean): "plan" | "backlog" | null {
    if (!this.#subjectNamespace || this.#externalNamespace || runId !== undefined) return null;
    if (kind === "plan" && correcting) return "plan";
    if (subjectId === "backlog" && kind === "backlog" && (logicalName === "todo.md" || logicalName.startsWith("items/"))) return "backlog";
    return null;
  }

  async #protectEditableProjection(manifest: Manifest, item: ArtifactRevision, current: string | null, correcting: boolean): Promise<void> {
    const guard = this.#projectionGuard(item.key, correcting);
    if (guard === null) return;
    const editable = await this.#readEditable(item.key);
    const firstBacklogWrite = guard === "backlog" && current === null && !correcting;
    if (!editable) {
      if (firstBacklogWrite && item.key.logicalName === "todo.md") await this.#guardLegacyQueue();
      return;
    }
    await this.#assertExistingProjection(manifest, item, editable, firstBacklogWrite && item.expectedRevision === null);
  }

  async #assertExistingProjection(manifest: Manifest, item: ArtifactRevision, editable: Buffer, adopt: boolean): Promise<void> {
    const stamp = await this.#loadStamp();
    const owner = stamp.owners[this.#editableRelative(item.key)];
    const hash = createHash("sha256").update(editable).digest("hex");
    // Explicit first-write CAS may adopt an unowned backlog file, without changing its bytes.
    if (owner === undefined && adopt && hash === item.sha256) return;
    if (owner !== undefined && await this.#matchesStampedProjection(manifest, stamp, owner, item.key, hash, editable)) return;
    throw new Error(`editable projection differs for ${item.key.logicalName}; retain the existing bytes or reconcile before retrying`);
  }

  async #matchesStampedProjection(manifest: Manifest, stamp: ProjectionStamp, owner: string, key: ArtifactKey, hash: string, editable: Buffer): Promise<boolean> {
    const marked = stamp.projected[owner];
    if (!marked || marked.revision !== manifest.current[owner] || marked.sha256 !== hash) return false;
    const record = manifest.revisions[this.#recordId(owner, marked.revision)];
    if (!record || record.revision !== marked.revision || record.sha256 !== hash) return false;
    // A branch may have projected an independent candidate into the same checkout file.
    // The artifact identity must match in every dimension except branch.
    if (record.source === TOMBSTONE_SOURCE || !this.#matchesProjectionScope(record, key, owner)) return false;
    return record.blob === `${hash}.bin` && editable.equals(await readFile(this.#blobPath(record.blob)));
  }

  #matchesProjectionScope(record: ManifestRecord, key: ArtifactKey, owner: string): boolean {
    return keyId(record.key) === owner && keyId({ ...key, branchId: record.key.branchId }) === owner;
  }

  async #guardLegacyQueue(): Promise<void> {
    try {
      await stat(join(this.#editableRoot, "backlog.md"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    throw new Error("legacy .context/backlog.md exists; migrate the legacy queue before creating backlog/todo.md");
  }

  async #load(): Promise<Manifest> {
    try {
      const parsed = JSON.parse(await readFile(join(this.#root, "manifest.json"), "utf8")) as Partial<Manifest>;
      return { ...structuredClone(EMPTY), ...parsed, lifecycleScope: parsed.lifecycleScope ?? {}, corrections: parsed.corrections ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
      throw error;
    }
  }

  #recordId(id: string, revision: string): string { return `${id}\0${revision}`; }
  #blobPath(blob: string): string { return join(this.#root, "revisions", blob); }
  #stampPath(): string { return join(this.#root, "projections.json"); }

  async #readEditable(key: ArtifactKey): Promise<Buffer | null> {
    const path = this.#editablePath(key.logicalName, key);
    try { return await readFile(path); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async #writeEditable(revision: ArtifactRevision): Promise<void> {
    const path = this.#editablePath(revision.key.logicalName, revision.key);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, revision.bytes, { mode: 0o600 });
  }

  #editablePath(relative: string, key: ArtifactKey): string {
    if (relative.startsWith("/") || relative.split(/[\\/]/u).includes("..")) throw new Error("unsafe editable artifact path");
    const privateRun = key.runId !== undefined;
    const root = privateRun && !this.#externalNamespace ? join(this.#root, "private") : this.#editableRoot;
    const path = resolve(root, this.#editableRelative(key));
    if (!path.startsWith(`${root}/`)) throw new Error("editable artifact escapes its root");
    return path;
  }

  async #mutate<T>(operation: (manifest: Manifest) => Promise<T> | T): Promise<T> {
    return this.#locked(() => this.#mutateLocked(operation));
  }

  async #mutateLocked<T>(operation: (manifest: Manifest) => Promise<T> | T): Promise<T> {
    await this.#discardInterrupted();
    const manifest = await this.#load();
    this.#touched = [];
    const result = await operation(manifest);
    const touched = this.#touched;
    this.#touched = [];
    await this.#publish(manifest, touched);
    return result;
  }

  async #publish(manifest: Manifest, touched: readonly string[]): Promise<void> {
    manifest.generation += 1;
    const staging = join(this.#root, "manifest.next");
    await writeFile(staging, `${JSON.stringify(manifest)}\n`, { mode: 0o600 });
    const pending = join(this.#root, "projection.pending");
    const pendingNext = join(this.#root, ".projection.next");
    await writeFile(pendingNext, JSON.stringify({ generation: manifest.generation, ids: touched }), { mode: 0o600 });
    // The transaction is the lock: a live holder cannot be displaced, so staging writes and renames need no identity re-check.
    await rename(pendingNext, pending);
    await rename(staging, join(this.#root, "manifest.json"));
    try {
      await this.#projectIds(manifest, touched, await this.#loadStamp());
      await rm(join(this.#root, "projection.pending"), { force: true });
    } catch (cause) {
      throw new Error(`generation ${manifest.generation} committed; editable projection pending recovery`, { cause });
    }
  }

  async #projectIds(manifest: Manifest, ids: readonly string[], stamp: ProjectionStamp): Promise<void> {
    let projected = false;
    for (const id of ids) {
      const revisionId = manifest.current[id];
      if (!revisionId) continue;
      const record = manifest.revisions[this.#recordId(id, revisionId)];
      if (!record || record.source === TOMBSTONE_SOURCE) continue;
      const bytes = new Uint8Array(await readFile(this.#blobPath(record.blob)));
      await this.#projectRecord(record, bytes);
      projected = true;
      stamp.projected[id] = { revision: revisionId, sha256: record.sha256 };
      stamp.owners[this.#editableRelative(record.key)] = id;
    }
    // An unchanged stamp is not rewritten: serializing a large stamp only to replace it with itself is pure cost.
    if (!projected) return;
    const temporary = join(this.#root, ".projections.tmp");
    await writeFile(temporary, `${JSON.stringify(stamp)}\n`, { mode: 0o600 });
    await rename(temporary, this.#stampPath());
  }

  async #projectRecord(record: ManifestRecord, bytes: Uint8Array): Promise<void> {
    await this.#writeEditable({
      key: record.key,
      revision: record.revision,
      bytes,
      sha256: record.sha256,
      author: record.author,
      source: record.source,
      createdAt: record.createdAt,
      links: record.links,
    });
  }

  async #discardInterrupted(): Promise<void> {
    await this.#recoverProjection();
    await rm(join(this.#root, ".projection.next"), { force: true });
    const staging = await this.#stagingNames();
    if (staging.length === 0) return;
    const manifest = await this.#load();
    // One stamp read for every head: parsing it per head dominated recovery on stores with thousands of them.
    const stamp = await this.#loadStamp();
    const owned = [];
    for (const [id, revisionId] of Object.entries(manifest.current)) {
      const record = manifest.revisions[this.#recordId(id, revisionId)];
      if (record && this.#ownsProjection(stamp, id, record.key)) owned.push(id);
    }
    await this.#projectIds(manifest, owned, stamp);
    await Promise.all(staging.map((name) => rm(join(this.#root, name), { force: true })));
  }

  async #recoverProjection(): Promise<void> {
    const path = join(this.#root, "projection.pending");
    let pending: { generation: number; ids: string[] };
    try { pending = JSON.parse(await readFile(path, "utf8")); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    const manifest = await this.#load();
    if (manifest.generation === pending.generation) await this.#projectIds(manifest, pending.ids, await this.#loadStamp());
    await rm(path, { force: true });
  }

  async #stagingNames(): Promise<string[]> {
    try {
      const names = await readdir(this.#root);
      return names.filter((name) => name === "manifest.next" || name.startsWith(".manifest-"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  #isUserEdit(stamp: ProjectionStamp, id: string, revisionId: string, sha256: string, key: ArtifactKey): boolean {
    const marked = stamp.projected[id];
    return stamp.owners[this.#editableRelative(key)] === id && marked?.revision === revisionId && marked.sha256 === sha256;
  }

  #ownsProjection(stamp: ProjectionStamp, id: string, key: ArtifactKey): boolean {
    const owner = stamp.owners[this.#editableRelative(key)];
    return owner === undefined || owner === id;
  }

  #editableRelative(key: ArtifactKey): string {
    const scoped = this.#externalNamespace || key.runId !== undefined;
    const parts = scoped ? [key.branchId, key.worktreeId, key.runId] : [];
    if (this.#subjectNamespace || key.runId !== undefined) parts.push(key.subjectId);
    return [...parts.filter((part): part is string => part !== undefined), key.logicalName].join("/");
  }

  async #loadStamp(): Promise<ProjectionStamp> {
    try {
      const stamp = JSON.parse(await readFile(this.#stampPath(), "utf8")) as ProjectionStamp;
      return { projected: stamp.projected ?? {}, owners: stamp.owners ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { projected: {}, owners: {} };
      throw error;
    }
  }

  async #locked<T>(operation: () => Promise<T>): Promise<T> {
    const lane = LOCK_LANES.get(this.#root) ?? { tail: Promise.resolve(), active: 0 };
    LOCK_LANES.set(this.#root, lane);
    const predecessor = lane.tail;
    const { promise, resolve: release } = Promise.withResolvers<void>();
    lane.tail = promise;
    lane.active += 1;
    // Count from entry so a close during acquisition or while queued behind another writer is deferred, not missed.
    this.#operations += 1;
    try {
      await predecessor;
      try {
        await this.#acquireLock();
        try { return await operation(); }
        finally { await this.#releaseLock(); }
      } finally { release(); }
    } finally {
      this.#operations -= 1;
      if (this.#operations === 0 && this.#closeRequested) this.#finishClose();
      if ((lane.active -= 1) === 0 && LOCK_LANES.get(this.#root) === lane) LOCK_LANES.delete(this.#root);
    }
  }

  async #acquireLock(): Promise<void> {
    await mkdir(this.#root, { recursive: true, mode: 0o700 });
    const database = await this.#openLockDatabase();
    if (!this.#legacyMigrated) {
      await this.#migrateLegacyLock();
      this.#legacyMigrated = true;
    }
    const deadline = Date.now() + this.#timeout;
    for (;;) {
      try {
        database.exec("BEGIN IMMEDIATE");
        this.#lockActive = true;
        return;
      } catch (error) {
        if (!lockBusy(error)) throw error;
        if (Date.now() >= deadline) throw new Error("file storage lock timeout; another writer holds the store");
        await new Promise((resolveWait) => setTimeout(resolveWait, 15));
      }
    }
  }

  /** Opens the sidecar lock database lazily and keeps the connection until close(). */
  async #openLockDatabase(): Promise<LockDatabase> {
    if (this.#lockDb) return this.#lockDb;
    const Database = await loadLockDatabase();
    let database: LockDatabase | undefined;
    try {
      database = new Database(join(this.#root, ".lock.sqlite"));
      database.exec("PRAGMA busy_timeout = 0");
      this.#lockDb = database;
      return database;
    } catch (error) {
      database?.close();
      const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : undefined;
      const errcode = error && typeof error === "object" && "errcode" in error && typeof error.errcode === "number" ? error.errcode : undefined;
      // EACCES/EPERM/EROFS and SQLITE_CANTOPEN mean the root is not writable; keep every other cause visible.
      // node:sqlite reports CANTOPEN as errcode 14; bun:sqlite reports it as the SQLITE_CANTOPEN code.
      if (code === "EACCES" || code === "EPERM" || code === "EROFS" || code === "SQLITE_CANTOPEN" || errcode === 14) {
        throw new Error("file storage requires a writable state root for its lock database", { cause: error });
      }
      throw new Error(`file storage could not open its lock database: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }

  /**
   * One-time upgrade boundary for the retired lock-file protocol. This is the only PID read left in the store; it
   * fails closed on a live or unreadable lock instead of deleting a name another process may hold.
   */
  async #migrateLegacyLock(): Promise<void> {
    const lockPath = join(this.#root, ".lock");
    let raw: string;
    try {
      raw = await readFile(lockPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      await this.#discardUnreadableLegacyLock(lockPath);
      return;
    }
    const pid = Number(raw.trim());
    if (!Number.isInteger(pid) || pid <= 0) {
      await this.#discardUnreadableLegacyLock(lockPath);
      return;
    }
    if (pidAlive(pid)) throw new Error(`legacy lock held by pid ${pid}; stop the other buck-workflow process before upgrading`);
    await rm(lockPath, { force: true });
  }

  async #discardUnreadableLegacyLock(lockPath: string): Promise<void> {
    let mtimeMs: number;
    try { mtimeMs = (await stat(lockPath)).mtimeMs; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    if (mtimeMs + Math.max(this.#timeout, 2_000) < Date.now()) {
      await rm(lockPath, { force: true });
      return;
    }
    throw new Error("legacy lock unreadable; stop the other buck-workflow process before upgrading");
  }

  async #releaseLock(): Promise<void> {
    if (!this.#lockActive) return;
    const database = this.#lockDb;
    this.#lockActive = false;
    if (!database) return;
    const deadline = Date.now() + this.#timeout;
    for (;;) {
      try {
        database.exec("COMMIT");
        return;
      } catch (error) {
        // A contending writer can hold a read lock long enough for COMMIT to report busy; retry within the budget.
        if (lockBusy(error) && Date.now() < deadline) {
          await new Promise((resolveWait) => setTimeout(resolveWait, 15));
          continue;
        }
        // The transaction is only the mutex; the manifest is already published, so a failed release must not fail the write.
        try { database.exec("ROLLBACK"); }
        catch {
          this.#lockDb = undefined;
          try { database.close(); } catch { /* reopen lazily on the next acquisition */ }
        }
        return;
      }
    }
  }

  #materialize(record: ManifestRecord, revisionId: string, bytes: Uint8Array): ArtifactRevision {
    return { ...record, key: { ...record.key }, revision: revisionId, bytes, links: record.links.map((link) => ({ ...link })) };
  }
}

export class RepoFilesStorageStore extends FileStorageStore {
  constructor(options: { contextRoot: string; manifestRoot: string; lockTimeoutMs?: number; migrationBranchId?: string }) {
    super({ root: options.manifestRoot, editableRoot: options.contextRoot, subjectNamespace: true, lockTimeoutMs: options.lockTimeoutMs, migrationBranchId: options.migrationBranchId });
  }
}

const SAFE_PROJECT_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function storageProjectSegment(projectKey: string): string {
  return SAFE_PROJECT_SEGMENT.test(projectKey) ? projectKey : `h-${createHash("sha256").update(projectKey).digest("hex")}`;
}

export class ExternalFilesStorageStore extends FileStorageStore {
  constructor(options: { projectKey: string; root?: string; lockTimeoutMs?: number }) {
    const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
    const template = options.root ?? join(base, "buck-workflow", "{project}", ".context");
    const root = template.replaceAll("{project}", storageProjectSegment(options.projectKey));
    super({ root, editableRoot: root, externalNamespace: true, subjectNamespace: true, lockTimeoutMs: options.lockTimeoutMs, projectKey: options.projectKey });
  }
}
