import { execFile, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArtifactKey, ArtifactRevision } from "../storage/contract.js";
import { defineStorageConformance } from "../storage/conformance.js";
import { ExternalFilesStorageStore, FileStorageStore, RepoFilesStorageStore } from "../storage/file-store.js";

const roots: string[] = [];
const stores: FileStorageStore[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const store of stores.splice(0)) {
    try { store.close(); }
    catch { /* idempotent close; a fixture failure must not mask the test result */ }
  }
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function fileStore(options: ConstructorParameters<typeof FileStorageStore>[0]): FileStorageStore {
  const store = new FileStorageStore(options);
  stores.push(store);
  return store;
}

defineStorageConformance({
  name: "repo-files adapter",
  async create() {
    const root = await mkdtemp(join(tmpdir(), "buck-repo-files-"));
    roots.push(root);
    const store = new RepoFilesStorageStore({ contextRoot: join(root, ".context"), manifestRoot: join(root, "state") });
    stores.push(store);
    return { store, dispose() { store.close(); } };
  },
});

defineStorageConformance({
  name: "external-files adapter",
  async create() {
    const root = await mkdtemp(join(tmpdir(), "buck-external-files-"));
    roots.push(root);
    const store = new ExternalFilesStorageStore({ projectKey: "fixture-project", root: join(root, "state") });
    stores.push(store);
    return { store, dispose() { store.close(); } };
  },
});

async function fixture(): Promise<{ store: FileStorageStore; root: string }> {
  const root = await mkdtemp(join(tmpdir(), "buck-storage-"));
  roots.push(root);
  return { store: fileStore({ root: join(root, "state"), editableRoot: join(root, "context") }), root };
}

function revision(key: ArtifactKey, body: Uint8Array, expectedRevision: string | null): ArtifactRevision {
  return { key, revision: randomUUID(), bytes: body, sha256: createHash("sha256").update(body).digest("hex"), author: "test", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision };
}

function busyError(error: unknown): boolean {
  const detail = error as { errcode?: number; code?: string };
  return detail?.errcode === 5 || detail?.errcode === 6 || detail?.code === "SQLITE_BUSY" || detail?.code === "SQLITE_LOCKED";
}

function lockPath(root: string): string {
  return join(root, "state", ".lock.sqlite");
}

/** Opens the sidecar database and reports whether a transaction can begin right now. */
function canBeginImmediately(path: string): boolean {
  const database = new DatabaseSync(path);
  try {
    database.exec("PRAGMA busy_timeout = 0");
    database.exec("BEGIN IMMEDIATE");
    database.exec("ROLLBACK");
    return true;
  } catch (error) {
    if (busyError(error)) return false;
    throw error;
  } finally {
    database.close();
  }
}

/** Resolves when the writer acquires its SQLite transaction, before its asynchronous work finishes. */
function waitForLockHolder(_root: string): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  const exec = DatabaseSync.prototype.exec;
  const spy = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
    const result = exec.call(this, sql);
    if (sql === "BEGIN IMMEDIATE") {
      spy.mockRestore();
      resolve();
    }
    return result;
  });
  return promise;
}

/** Spawned children import the store adjacent to this test, so the bundled copy tests the bundled store. */
const storeModule = resolve(dirname(fileURLToPath(import.meta.url)), "../storage/file-store.ts");

interface ChildCapture {
  out: string;
  err: string;
  exited: boolean;
  exitCode?: number | null;
  exitSignal?: string | null;
  waiters: Array<() => void>;
}

const childCaptures = new WeakMap<ChildProcess, ChildCapture>();

function spawnBun(code: string, options: { preload?: string } = {}): ChildProcess {
  const args = options.preload ? ["--preload", options.preload, "-e", code] : ["-e", code];
  const child = execFile("bun", args, { cwd: process.cwd() });
  // Both pipes stay flowing from spawn: an unconsumed piped stream can defer the child's exit event under Bun.
  const capture: ChildCapture = { out: "", err: "", exited: false, waiters: [] };
  childCaptures.set(child, capture);
  const wake = () => { for (const waiter of capture.waiters.splice(0)) waiter(); };
  const append = (field: "out" | "err", chunk: Buffer) => { capture[field] += chunk.toString(); wake(); };
  child.stdout?.on("data", (chunk: Buffer) => append("out", chunk));
  child.stderr?.on("data", (chunk: Buffer) => append("err", chunk));
  child.on("exit", (code, signal) => { capture.exited = true; capture.exitCode = code; capture.exitSignal = signal; wake(); });
  child.on("error", (error) => {
    capture.err += error instanceof Error ? error.message : String(error);
    capture.exited = true;
    capture.exitCode = -1;
    wake();
  });
  return child;
}

async function waitForOutput(child: ChildProcess, needle: string): Promise<void> {
  const capture = childCaptures.get(child);
  if (!capture) throw new Error("child was not spawned by spawnBun");
  for (;;) {
    if (capture.out.includes(needle)) return;
    if (capture.exited) throw new Error(`child exited before ${needle}: ${capture.err || capture.out}`);
    await new Promise<void>((resolveWait) => capture.waiters.push(resolveWait));
  }
}

async function waitForExit(child: ChildProcess): Promise<number | null> {
  const capture = childCaptures.get(child);
  if (!capture) throw new Error("child was not spawned by spawnBun");
  while (!capture.exited) await new Promise<void>((resolveWait) => capture.waiters.push(resolveWait));
  return capture.exitCode ?? null;
}

describe("file storage adapter", () => {
  it("serializes overlapping disjoint batches on one instance without losing either generation", async () => {
    const { store, root } = await fixture();
    const batch = Array.from({ length: 100 }, (_, index) => revision(
      { projectId: "p", subjectId: "s", kind: "plan", logicalName: `plan-${index}.md`, branchId: "branch-a" },
      new TextEncoder().encode(`body-${index}`), null,
    ));
    const extra = revision({ ...batch[0]!.key, logicalName: "extra.md" }, new TextEncoder().encode("extra"), null);
    const firstWrite = store.writeBatch(batch);
    await waitForLockHolder(root);
    await Promise.all([firstWrite, store.writeBatch([extra])]);
    for (const item of [...batch, extra]) expect(await store.read(item.key)).toMatchObject({ revision: item.revision, bytes: item.bytes });
  });

  it("rejects only the stale overlapping writer and keeps its revision out of history", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("first"), null);
    await store.writeBatch([first]);
    const left = revision(key, new TextEncoder().encode("left"), first.revision);
    const right = revision(key, new TextEncoder().encode("right"), first.revision);
    const filler = Array.from({ length: 100 }, (_, index) => revision({ ...key, logicalName: `filler-${index}.md` }, new Uint8Array([index]), null));
    const firstWrite = store.writeBatch([left, ...filler]);
    await waitForLockHolder(root);
    const outcomes = await Promise.allSettled([firstWrite, store.writeBatch([right])]);
    expect(outcomes[0]?.status).toBe("fulfilled");
    expect(outcomes[1]).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: expect.stringMatching(/stale/) }) });
    expect((await store.read(key))?.revision).toBe(left.revision);
    expect(await store.read(key, right.revision)).toBeNull();
  });

  it.each([
    { logicalName: "../escape.md" },
    { branchId: "../escape" },
    { worktreeId: "../escape", runId: "run-invalid" },
    { projectId: "../escape" },
  ])("refuses unsafe identity %j before committing any batch revision", async (unsafe) => {
    const { store } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("original"), null);
    await store.writeBatch([first]);
    const next = revision(key, new TextEncoder().encode("uncommitted"), first.revision);
    const invalid = revision({ ...key, ...unsafe }, new TextEncoder().encode("unsafe"), null);
    await expect(store.writeBatch([next, invalid])).rejects.toThrow(/identity|logicalName|unsafe/);
    expect((await store.read(key))?.revision).toBe(first.revision);
    expect(await store.read(key, next.revision)).toBeNull();
    expect((await store.read(key, first.revision))?.bytes).toEqual(first.bytes);
  });

  it("reports a committed projection failure and recovers the exact revision without inventing a user edit", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    await mkdir(join(root, "context", "plan.md"), { recursive: true });
    const item = revision(key, new TextEncoder().encode("committed"), null);
    await expect(store.writeBatch([item])).rejects.toThrow(/generation 1 committed; editable projection pending recovery/);
    await rm(join(root, "context", "plan.md"), { recursive: true });
    await writeFile(join(root, "context", "plan.md"), "partially projected");
    const recovered = fileStore({ root: join(root, "state"), editableRoot: join(root, "context") });
    expect(await recovered.read(key)).toMatchObject({ revision: item.revision, bytes: item.bytes, source: "fixture" });
    expect(await readFile(join(root, "context", "plan.md"), "utf8")).toBe("committed");
    await expect(readFile(join(root, "state", "projection.pending"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("keeps binary immutable revisions and rejects a stale generation without advancing its pointer", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "attachment", logicalName: "asset.bin", branchId: "branch-a" };
    const bytes = new Uint8Array([0, 255, 4, 0]);
    const first = revision(key, bytes, null);
    await store.writeBatch([first]);
    const second = revision(key, new Uint8Array([9]), first.revision);
    await store.writeBatch([second]);
    await expect(store.writeBatch([revision(key, new Uint8Array([8]), first.revision)])).rejects.toThrow(/stale/i);
    expect((await store.read(key, first.revision))?.bytes).toEqual(bytes);
    expect((await store.read(key))?.revision).toBe(second.revision);
    expect(new Uint8Array(await readFile(join(root, "context", "asset.bin")))).toEqual(new Uint8Array([9]));
  });

  it("turns direct edits into a new private revision before read returns", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("sealed"), null);
    await store.writeBatch([first]);
    await writeFile(join(root, "context", "plan.md"), "edited outside the store");
    const reconciled = await store.read(key);
    expect(reconciled?.revision).not.toBe(first.revision);
    expect(new TextDecoder().decode(reconciled?.bytes)).toBe("edited outside the store");
    expect(reconciled?.source).toBe("direct-file-edit");
  });

  it.each(["repo-files", "external-files"])("keeps %s direct edits private while retaining the exact published bytes", async (adapter) => {
    const root = await mkdtemp(join(tmpdir(), "buck-edit-visibility-"));
    roots.push(root);
    const store = adapter === "repo-files"
      ? new RepoFilesStorageStore({ contextRoot: join(root, "context"), manifestRoot: join(root, "state") })
      : new ExternalFilesStorageStore({ projectKey: "p", root: join(root, "context") });
    stores.push(store);
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "memory", logicalName: "note.md", branchId: "main" };
    const first = revision(key, new TextEncoder().encode("published needle"), null);
    await store.writeBatch([first]);
    await writeFile(join(root, "context", ...(adapter === "external-files" ? ["main"] : []), key.subjectId, key.logicalName), "PRIVATE needle edit");
    const query = { projectId: "p", branchId: "branch-b", publishedRevisionIds: [first.revision], limit: 1 };
    const published = await store.search({ ...query, text: "needle" });
    expect(published.map((item) => item.revision)).toEqual([first.revision]);
    expect(new TextDecoder().decode(published[0]!.bytes)).toBe("published needle");
    const privateView = await store.search({ ...query, branchId: "main", text: "needle" });
    expect(new TextDecoder().decode(privateView[0]!.bytes)).toBe("PRIVATE needle edit");
    expect(privateView[0]!.source).toBe("direct-file-edit");
    const retained = await store.list(query);
    expect(retained.map((item) => item.revision)).toEqual([first.revision]);
    expect(new TextDecoder().decode(retained[0]!.bytes)).toBe("published needle");
  });

  it("does not expose another branch's pointer in ordinary listing", async () => {
    const { store } = await fixture();
    const shared: ArtifactKey = { projectId: "p", subjectId: "s", kind: "memory", logicalName: "note.md", branchId: "branch-b" };
    await store.writeBatch([revision(shared, new TextEncoder().encode("private"), null)]);
    expect(await store.list({ projectId: "p", branchId: "branch-a", publishedRevisionIds: [] })).toEqual([]);
  });

  it("discards an interrupted generation and keeps the committed revision readable", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("committed"), null);
    await store.writeBatch([first]);
    await writeFile(join(root, "state", "manifest.next"), "{\"generation\":99,\"current\":{}}\n");
    await writeFile(join(root, "state", ".lock"), "999999\n");
    await writeFile(join(root, "context", "plan.md"), "staged-but-not-committed");
    const recovered = fileStore({ root: join(root, "state"), editableRoot: join(root, "context"), lockTimeoutMs: 200 });
    const current = await recovered.read(key);
    expect(current?.revision).toBe(first.revision);
    expect(new TextDecoder().decode(current?.bytes)).toBe("committed");
    expect(new TextDecoder().decode(new Uint8Array(await readFile(join(root, "context", "plan.md"))))).toBe("committed");
    expect(existsSync(join(root, "state", ".lock"))).toBe(false);
    const next = revision(key, new TextEncoder().encode("after-recovery"), first.revision);
    await recovered.writeBatch([next]);
    expect((await recovered.read(key))?.revision).toBe(next.revision);
  });

  it("lines a sibling instance in one process up behind a held lock instead of contending for the lock database", async () => {
    const { store, root } = await fixture();
    const batch = Array.from({ length: 100 }, (_, index) => revision(
      { projectId: "p", subjectId: "s", kind: "plan", logicalName: `held-${index}.md`, branchId: "branch-a" }, new TextEncoder().encode(`held-${index}`), null,
    ));
    const held = store.writeBatch(batch);
    await waitForLockHolder(root);
    // A zero budget never waits for the lock database, so only the in-process queue shared with the holder lets this write through.
    const sibling = fileStore({ root: join(root, "state"), editableRoot: join(root, "context"), lockTimeoutMs: 0 });
    const extra = revision({ ...batch[0]!.key, logicalName: "sibling.md" }, new TextEncoder().encode("sibling"), null);
    await Promise.all([held, sibling.writeBatch([extra])]);
    expect(new TextDecoder().decode((await sibling.read(extra.key))?.bytes)).toBe("sibling");
    expect(canBeginImmediately(lockPath(root))).toBe(true);
  });

  it("leaves the projection stamp untouched when interrupted-generation recovery owns nothing to project", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    await store.writeBatch([revision(key, new TextEncoder().encode("committed"), null)]);
    // The editable path belongs to another key, so recovery re-projects nothing and has no change to persist.
    const stamp = '{"owners":{"plan.md":"another-key"}}\n';
    await writeFile(join(root, "state", "projections.json"), stamp);
    await writeFile(join(root, "state", "manifest.next"), "{\"generation\":99,\"current\":{}}\n");
    await fileStore({ root: join(root, "state"), editableRoot: join(root, "context") }).read(key);
    expect(await readFile(join(root, "state", "projections.json"), "utf8")).toBe(stamp);
  });

  it("restores a committed projection instead of treating an unfinished projection as a user edit", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("committed-v1"), null);
    await store.writeBatch([first]);
    const second = revision(key, new TextEncoder().encode("committed-v2"), first.revision);
    await store.writeBatch([second]);
    await writeFile(join(root, "context", "plan.md"), "committed-v1");
    const stamp = JSON.parse(await readFile(join(root, "state", "projections.json"), "utf8")) as { projected: Record<string, { revision: string; sha256: string }> };
    const id = Object.keys(stamp.projected)[0]!;
    stamp.projected[id] = { revision: first.revision, sha256: first.sha256 };
    await writeFile(join(root, "state", "projections.json"), `${JSON.stringify(stamp)}\n`);
    const current = await store.read(key);
    expect(current?.revision).toBe(second.revision);
    expect(new TextDecoder().decode(current?.bytes)).toBe("committed-v2");
    expect(await readFile(join(root, "context", "plan.md"), "utf8")).toBe("committed-v2");
  });

  it("reconciles a direct edit into a private revision before sealing", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("sealed"), null);
    await store.writeBatch([first]);
    await writeFile(join(root, "context", "plan.md"), "edited before seal");
    await store.sealCheckpoint({ projectId: "p", branchId: "branch-a", commit: "abc123", integrationTip: "def456", revisionSet: [{ revision: first.revision, sha256: first.sha256 }] });
    const manifest = JSON.parse(await readFile(join(root, "state", "manifest.json"), "utf8")) as { revisions: Record<string, { source: string }> };
    expect(Object.values(manifest.revisions).some((record) => record.source === "direct-file-edit")).toBe(true);
  });

  it("refuses to seal a revision unless its scoped immutable hash matches", async () => {
    const { store } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const item = revision(key, new TextEncoder().encode("immutable v1"), null);
    await store.writeBatch([item]);
    await expect(store.sealCheckpoint({
      projectId: "p", branchId: "branch-a", commit: "source", integrationTip: "baseline",
      revisionSet: [{ revision: item.revision, sha256: "0".repeat(64) }],
    })).rejects.toThrow(/hash-mismatched/);
    await expect(store.sealCheckpoint({
      projectId: "p", branchId: "branch-a", commit: "source", integrationTip: "baseline",
      revisionSet: [{ revision: item.revision, sha256: item.sha256 }],
    })).resolves.toEqual(expect.any(String));
  });

  it("excludes a second connection while a store holds the lock database", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const batch = Array.from({ length: 100 }, (_, index) => revision(
      { ...key, logicalName: `excluded-${index}.md` }, new TextEncoder().encode(`excluded-${index}`), null,
    ));
    const pending = store.writeBatch(batch);
    await waitForLockHolder(root);
    expect(canBeginImmediately(lockPath(root))).toBe(false);
    await pending;
    expect(canBeginImmediately(lockPath(root))).toBe(true);
  });

  it("times out against a live cross-process holder and acquires after SIGKILL", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-holder-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    await mkdir(state, { recursive: true });
    const holder = spawnBun(`
import { DatabaseSync } from "node:sqlite";
const database = new DatabaseSync(${JSON.stringify(join(state, ".lock.sqlite"))});
database.exec("PRAGMA busy_timeout = 0");
database.exec("BEGIN IMMEDIATE");
console.log("held");
// Keep both the event loop and the SQLite handle alive until SIGKILL (unsettled top-level await exits with 13 in Bun 1.5, and an unreferenced handle can be GC'd).
setInterval(() => { if (!database.isTransaction) process.exit(1); }, 60_000);
`);
    await waitForOutput(holder, "held");
    const store = fileStore({ root: state, editableRoot: context, lockTimeoutMs: 200 });
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const item = revision(key, new TextEncoder().encode("after-kill"), null);
    try {
      await expect(store.writeBatch([item])).rejects.toThrow("file storage lock timeout; another writer holds the store");
      await expect(stat(join(state, "manifest.json"))).rejects.toMatchObject({ code: "ENOENT" });
      expect(existsSync(join(state, ".lock"))).toBe(false);
    } finally {
      holder.kill("SIGKILL");
      await waitForExit(holder);
    }
    await store.writeBatch([item]);
    expect((await store.read(key))?.revision).toBe(item.revision);
  }, 30_000);

  it("discards a child store's interrupted generation after SIGKILL and commits", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-crash-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    const staging = join(state, "manifest.next");
    const preload = join(root, "pause-staging.ts");
    await writeFile(preload, `
Bun.plugin({
  name: "pause-manifest-rename",
  setup(build) {
    build.onLoad({ filter: /file-store\\.ts$/ }, async (args) => {
      const marker = 'await rename(staging, join(this.#root, "manifest.json"));';
      const source = await Bun.file(args.path).text();
      if (!source.includes(marker)) throw new Error("expected manifest commit point");
      const pause = 'console.log("STAGED"); process.stdin.resume(); await Promise.withResolvers().promise; ';
      return { contents: source.replace(marker, pause + marker), loader: "ts" };
    });
  },
});
`);
    const child = spawnBun(`
import { createHash, randomUUID } from "node:crypto";
import { FileStorageStore } from ${JSON.stringify(storeModule)};
const store = new FileStorageStore({ root: ${JSON.stringify(state)}, editableRoot: ${JSON.stringify(context)} });
const bytes = new TextEncoder().encode("child-body");
await store.writeBatch([{
  key: { projectId: "p", subjectId: "s", kind: "plan", logicalName: "child.md", branchId: "branch-a" },
  revision: randomUUID(), bytes, sha256: createHash("sha256").update(bytes).digest("hex"),
  author: "child", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision: null,
}]);
`, { preload });
    try {
      await waitForOutput(child, "STAGED");
      expect(existsSync(staging)).toBe(true);
    } finally {
      child.kill("SIGKILL");
      await waitForExit(child);
    }
    expect(existsSync(staging)).toBe(true);
    const store = fileStore({ root: state, editableRoot: context, lockTimeoutMs: 5_000 });
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "recovered.md", branchId: "branch-a" };
    const item = revision(key, new TextEncoder().encode("recovered"), null);
    await store.writeBatch([item]);
    expect((await store.read(key))?.revision).toBe(item.revision);
    expect(existsSync(staging)).toBe(false);
    const manifest = JSON.parse(await readFile(join(state, "manifest.json"), "utf8")) as { generation: number; revisions: Record<string, unknown> };
    expect(manifest.generation).toBe(1);
    expect(Object.keys(manifest.revisions).length).toBe(1);
  }, 60_000);

  it("serializes two spawned stores released from a barrier", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-two-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    const barrier = join(root, "barrier");
    await mkdir(barrier, { recursive: true });
    const code = (name: string) => `
import { readdirSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { FileStorageStore } from ${JSON.stringify(storeModule)};
const barrier = ${JSON.stringify(barrier)};
writeFileSync(barrier + "/" + ${JSON.stringify(name)}, "ready");
const deadline = Date.now() + 10_000;
while (readdirSync(barrier).length < 2) {
  if (Date.now() > deadline) throw new Error("rendezvous timeout");
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1);
}
const bytes = new TextEncoder().encode("child-" + process.pid);
const store = new FileStorageStore({ root: ${JSON.stringify(state)}, editableRoot: ${JSON.stringify(context)}, lockTimeoutMs: 10_000 });
await store.writeBatch([{
  key: { projectId: "p", subjectId: "s", kind: "plan", logicalName: "child-" + process.pid + ".md", branchId: "branch-a" },
  revision: randomUUID(), bytes, sha256: createHash("sha256").update(bytes).digest("hex"),
  author: "child", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision: null,
}]);
store.close();
console.log("done");
`;
    const first = spawnBun(code("first"));
    const second = spawnBun(code("second"));
    expect(await waitForExit(first), `signal=${childCaptures.get(first)?.exitSignal} err=${childCaptures.get(first)?.err}`).toBe(0);
    expect(await waitForExit(second), `signal=${childCaptures.get(second)?.exitSignal} err=${childCaptures.get(second)?.err}`).toBe(0);
    const manifest = JSON.parse(await readFile(join(state, "manifest.json"), "utf8")) as { generation: number };
    expect(manifest.generation).toBe(2);
    const store = fileStore({ root: state, editableRoot: context });
    for (const pid of [first.pid, second.pid]) {
      const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: `child-${pid}.md`, branchId: "branch-a" };
      expect(await store.read(key)).toMatchObject({ bytes: new TextEncoder().encode(`child-${pid}`) });
    }
  }, 30_000);

  it("serializes four spawned stores writing five batches each", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-many-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    const code = `
import { createHash, randomUUID } from "node:crypto";
import { FileStorageStore } from ${JSON.stringify(storeModule)};
const store = new FileStorageStore({ root: ${JSON.stringify(state)}, editableRoot: ${JSON.stringify(context)}, lockTimeoutMs: 20_000 });
for (let index = 0; index < 5; index++) {
  const bytes = new TextEncoder().encode("batch-" + index);
  await store.writeBatch([{
    key: { projectId: "p", subjectId: "s", kind: "plan", logicalName: "child-" + process.pid + "-" + index + ".md", branchId: "branch-a" },
    revision: randomUUID(), bytes, sha256: createHash("sha256").update(bytes).digest("hex"),
    author: "child", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision: null,
  }]);
}
store.close();
console.log("done");
`;
    const children = Array.from({ length: 4 }, () => spawnBun(code));
    for (const child of children) expect(await waitForExit(child), `signal=${childCaptures.get(child)?.exitSignal} err=${childCaptures.get(child)?.err}`).toBe(0);
    const manifest = JSON.parse(await readFile(join(state, "manifest.json"), "utf8")) as { generation: number };
    expect(manifest.generation).toBe(20);
    const store = fileStore({ root: state, editableRoot: context });
    for (const child of children) {
      for (let index = 0; index < 5; index++) {
        const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: `child-${child.pid}-${index}.md`, branchId: "branch-a" };
        expect(await store.read(key)).not.toBeNull();
      }
    }
  }, 60_000);

  it("migrates a dead legacy lock, refuses a live one, and discards an old unreadable one", async () => {
    const dead = await fixture();
    await mkdir(join(dead.root, "state"), { recursive: true });
    const deadKey: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "dead.md", branchId: "branch-a" };
    await writeFile(join(dead.root, "state", ".lock"), "999999\n");
    await dead.store.writeBatch([revision(deadKey, new TextEncoder().encode("dead"), null)]);
    expect(existsSync(join(dead.root, "state", ".lock"))).toBe(false);

    const live = await fixture();
    await mkdir(join(live.root, "state"), { recursive: true });
    const liveKey: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "live.md", branchId: "branch-a" };
    await writeFile(join(live.root, "state", ".lock"), `${process.pid}\n`);
    await expect(live.store.writeBatch([revision(liveKey, new TextEncoder().encode("live"), null)]))
      .rejects.toThrow(new RegExp(`legacy lock held by pid ${process.pid}; stop the other buck-workflow process before upgrading`));
    await expect(stat(join(live.root, "state", "manifest.json"))).rejects.toMatchObject({ code: "ENOENT" });

    const unreadable = await fixture();
    await mkdir(join(unreadable.root, "state"), { recursive: true });
    const unreadableKey: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "unreadable.md", branchId: "branch-a" };
    const legacy = join(unreadable.root, "state", ".lock");
    await writeFile(legacy, "not-a-pid\n");
    const old = new Date(Date.now() - 60_000);
    await utimes(legacy, old, old);
    await unreadable.store.writeBatch([revision(unreadableKey, new TextEncoder().encode("unreadable"), null)]);
    expect(existsSync(legacy)).toBe(false);
  });

  it("releases the lock on close and is idempotent", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-close-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    const first = fileStore({ root: state, editableRoot: context });
    const firstKey: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "first.md", branchId: "branch-a" };
    await first.writeBatch([revision(firstKey, new TextEncoder().encode("first"), null)]);
    const close = vi.spyOn(DatabaseSync.prototype, "close");
    first.close();
    first.close();
    expect(close).toHaveBeenCalledTimes(1);
    close.mockRestore();
    const second = fileStore({ root: state, editableRoot: context, lockTimeoutMs: 0 });
    const secondKey: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "second.md", branchId: "branch-a" };
    await second.writeBatch([revision(secondKey, new TextEncoder().encode("second"), null)]);
    expect((await second.read(secondKey))?.bytes).toEqual(new TextEncoder().encode("second"));
  });

  it("defers close until an in-flight write finishes and then releases the lock", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-deferred-close-"));
    roots.push(root);
    const state = join(root, "state");
    const context = join(root, "context");
    const store = fileStore({ root: state, editableRoot: context });
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const batch = Array.from({ length: 100 }, (_, index) => revision(
      { ...key, logicalName: `deferred-${index}.md` }, new TextEncoder().encode(`deferred-${index}`), null,
    ));
    const pending = store.writeBatch(batch);
    await waitForLockHolder(root);
    store.close();
    // The close is deferred: the in-flight writer keeps the transaction until it finishes.
    expect(canBeginImmediately(lockPath(root))).toBe(false);
    await pending;
    expect(canBeginImmediately(lockPath(root))).toBe(true);
    for (const item of batch) expect((await store.read(item.key))?.revision).toBe(item.revision);
    const second = fileStore({ root: state, editableRoot: context, lockTimeoutMs: 0 });
    const secondKey: ArtifactKey = { ...key, logicalName: "after-deferred-close.md" };
    await second.writeBatch([revision(secondKey, new TextEncoder().encode("after"), null)]);
    expect((await second.read(secondKey))?.bytes).toEqual(new TextEncoder().encode("after"));
  });

  it.skipIf(process.platform === "win32" || (typeof process.getuid === "function" && process.getuid() === 0))("fails closed when the state root is not writable", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-readonly-"));
    roots.push(root);
    const state = join(root, "state");
    await mkdir(state, { recursive: true });
    await chmod(state, 0o500);
    try {
      const store = fileStore({ root: state, editableRoot: join(root, "context") });
      const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
      await expect(store.writeBatch([revision(key, new TextEncoder().encode("blocked"), null)]))
        .rejects.toThrow("file storage requires a writable state root for its lock database");
    } finally {
      await chmod(state, 0o700);
    }
  });

  it.skipIf(process.platform === "win32" || (typeof process.getuid === "function" && process.getuid() === 0))("maps Bun's SQLITE_CANTOPEN lock-open failure to the writable-root error", async () => {
    const root = await mkdtemp(join(tmpdir(), "buck-lock-cantopen-"));
    roots.push(root);
    const state = join(root, "state");
    await mkdir(state, { recursive: true });
    await chmod(state, 0o500);
    // bun:sqlite is only reachable when node:sqlite is absent; this child preload removes that driver without touching the store.
    const preload = join(root, "preload.ts");
    await writeFile(preload, `
Bun.plugin({
  name: "probe-block-node-sqlite",
  setup(build) {
    build.onLoad({ filter: /file-store\\.ts$/ }, async (args) => {
      const marker = '"node:sqlite"';
      const source = await Bun.file(args.path).text();
      if (!source.includes(marker)) throw new Error("probe expected file-store to import the node:sqlite specifier literally");
      return { contents: source.replace(marker, '"probe-blocked-node-sqlite"'), loader: "ts" };
    });
    build.onResolve({ filter: /^probe-blocked-node-sqlite$/ }, () => ({ path: "empty", namespace: "probe" }));
    build.onLoad({ filter: /.*/, namespace: "probe" }, () => ({ contents: "export const DatabaseSync = undefined;", loader: "js" }));
  },
});
`);
    try {
      const child = spawnBun(`
import { FileStorageStore } from ${JSON.stringify(storeModule)};
const store = new FileStorageStore({ root: ${JSON.stringify(state)}, editableRoot: ${JSON.stringify(join(root, "context"))} });
const bytes = new TextEncoder().encode("blocked");
let outcome;
try {
  await store.writeBatch([{
    key: { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" },
    revision: "cantopen", bytes, sha256: "00", author: "test", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision: null,
  }]);
  outcome = { message: "UNEXPECTED_SUCCESS" };
} catch (error) {
  const cause = error && typeof error === "object" && "cause" in error ? error.cause : undefined;
  outcome = {
    message: error instanceof Error ? error.message : String(error),
    causeCode: cause && typeof cause === "object" && "code" in cause ? cause.code : undefined,
  };
} finally {
  store.close();
}
console.log("PROBE " + JSON.stringify(outcome));
`, { preload });
      expect(await waitForExit(child)).toBe(0);
      const line = (childCaptures.get(child)?.out ?? "").split("\n").find((entry) => entry.startsWith("PROBE "));
      expect(line).toBeDefined();
      expect(JSON.parse(line!.slice("PROBE ".length))).toEqual({
        message: "file storage requires a writable state root for its lock database",
        causeCode: "SQLITE_CANTOPEN",
      });
    } finally {
      await chmod(state, 0o700);
    }
  }, 30_000);

  it("keeps the lock database across interrupted-generation recovery and never treats it as staging", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const item = revision(key, new TextEncoder().encode("kept"), null);
    await store.writeBatch([item]);
    await writeFile(join(root, "state", "manifest.next"), "{\"generation\":99,\"current\":{}}\n");
    const recovered = fileStore({ root: join(root, "state"), editableRoot: join(root, "context") });
    expect((await recovered.read(key))?.revision).toBe(item.revision);
    expect(existsSync(join(root, "state", "manifest.next"))).toBe(false);
    expect(existsSync(join(root, "state", ".lock.sqlite"))).toBe(true);
    expect((await readFile(join(root, "state", "manifest.json"), "utf8")).includes("manifest.next")).toBe(false);
  });
});

describe("external file adapter", () => {
  it("defaults to a traversal-safe project root and keeps worktree projections apart", async () => {
    const configHome = await mkdtemp(join(tmpdir(), "buck-xdg-"));
    roots.push(configHome);
    const previous = process.env.XDG_CONFIG_HOME;
    process.env.XDG_CONFIG_HOME = configHome;
    try {
      const projectKey = "git@github.com:evilbuck/buck-workflow-pi.git";
      const store = new ExternalFilesStorageStore({ projectKey });
      stores.push(store);
      const base: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a", worktreeId: `worktree-${randomUUID()}`, runId: `run-${randomUUID()}` };
      const other = { ...base, worktreeId: `worktree-${randomUUID()}`, runId: `run-${randomUUID()}` };
      await store.writeBatch([revision(base, new TextEncoder().encode("worktree-one"), null), revision(other, new TextEncoder().encode("worktree-two"), null)]);
      expect(new TextDecoder().decode((await store.read(base))!.bytes)).toBe("worktree-one");
      expect(new TextDecoder().decode((await store.read(other))!.bytes)).toBe("worktree-two");
      const sibling = { ...base, subjectId: "another-subject" };
      await store.writeBatch([revision(sibling, new TextEncoder().encode("same run, different subject"), null)]);
      expect(new TextDecoder().decode((await store.read(base))!.bytes)).toBe("worktree-one");
      expect(new TextDecoder().decode((await store.read(sibling))!.bytes)).toBe("same run, different subject");
      const escaped = new ExternalFilesStorageStore({ projectKey: "../escape", root: join(configHome, "buck-workflow", "{project}", ".context") });
      stores.push(escaped);
      await escaped.writeBatch([revision({ ...base, logicalName: "escape.md" }, new TextEncoder().encode("contained"), null)]);
      expect(new TextDecoder().decode((await escaped.read({ ...base, logicalName: "escape.md" }))!.bytes)).toBe("contained");
      await expect(stat(join(configHome, "escape"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = previous;
    }
  });

});
