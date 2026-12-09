import { createHash, randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ArtifactKey, ArtifactRevision } from "../storage/contract.js";
import { defineStorageConformance } from "../storage/conformance.js";
import { ExternalFilesStorageStore, FileStorageStore, RepoFilesStorageStore } from "../storage/file-store.js";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

defineStorageConformance({
  name: "repo-files adapter",
  async create() {
    const root = await mkdtemp(join(tmpdir(), "buck-repo-files-"));
    roots.push(root);
    return { store: new RepoFilesStorageStore({ contextRoot: join(root, ".context"), manifestRoot: join(root, "state") }), dispose() {} };
  },
});

defineStorageConformance({
  name: "external-files adapter",
  async create() {
    const root = await mkdtemp(join(tmpdir(), "buck-external-files-"));
    roots.push(root);
    return { store: new ExternalFilesStorageStore({ projectKey: "fixture-project", root: join(root, "state") }), dispose() {} };
  },
});

async function fixture(): Promise<{ store: FileStorageStore; root: string }> {
  const root = await mkdtemp(join(tmpdir(), "buck-storage-"));
  roots.push(root);
  return { store: new FileStorageStore({ root: join(root, "state"), editableRoot: join(root, "context") }), root };
}

function revision(key: ArtifactKey, body: Uint8Array, expectedRevision: string | null): ArtifactRevision {
  return { key, revision: randomUUID(), bytes: body, sha256: createHash("sha256").update(body).digest("hex"), author: "test", source: "fixture", createdAt: new Date(0).toISOString(), links: [], expectedRevision };
}
async function waitForWriter(root: string): Promise<void> {
  for (let attempt = 0; attempt < 1000; attempt++) {
    try { await readFile(join(root, "state", ".lock")); return; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  throw new Error("writer did not acquire its file lock");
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
    await waitForWriter(root);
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
    await waitForWriter(root);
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
    const recovered = new FileStorageStore({ root: join(root, "state"), editableRoot: join(root, "context") });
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
    const recovered = new FileStorageStore({ root: join(root, "state"), editableRoot: join(root, "context"), lockTimeoutMs: 200 });
    const current = await recovered.read(key);
    expect(current?.revision).toBe(first.revision);
    expect(new TextDecoder().decode(current?.bytes)).toBe("committed");
    expect(new TextDecoder().decode(new Uint8Array(await readFile(join(root, "context", "plan.md"))))).toBe("committed");
    const next = revision(key, new TextEncoder().encode("after-recovery"), first.revision);
    await recovered.writeBatch([next]);
    expect((await recovered.read(key))?.revision).toBe(next.revision);
  });
  it("lines a sibling instance in one process up behind a held lock instead of contending for the lock file", async () => {
    const { store, root } = await fixture();
    const batch = Array.from({ length: 20 }, (_, index) => revision(
      { projectId: "p", subjectId: "s", kind: "plan", logicalName: `held-${index}.md`, branchId: "branch-a" }, new TextEncoder().encode(`held-${index}`), null,
    ));
    const held = store.writeBatch(batch);
    await waitForWriter(root);
    // A zero budget never waits for the lock file, so only the in-process queue shared with the holder lets this write through.
    const sibling = new FileStorageStore({ root: join(root, "state"), editableRoot: join(root, "context"), lockTimeoutMs: 0 });
    const extra = revision({ ...batch[0]!.key, logicalName: "sibling.md" }, new TextEncoder().encode("sibling"), null);
    await Promise.all([held, sibling.writeBatch([extra])]);
    expect(new TextDecoder().decode((await sibling.read(extra.key))?.bytes)).toBe("sibling");
    await expect(readFile(join(root, "state", ".lock"))).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("refuses to commit and keeps the replacement lock when its own lock is replaced mid-write", async () => {
    const { store, root } = await fixture();
    const lockPath = join(root, "state", ".lock");
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    const first = revision(key, new TextEncoder().encode("first"), null);
    await store.writeBatch([first]);
    const next = revision(key, new TextEncoder().encode("uncommitted"), first.revision);
    // Swaps the lock while the store is inside its critical section, the state an evicted live holder is left in.
    let replaced = false;
    const item = { ...next, get source() { if (!replaced) { replaced = true; rmSync(lockPath, { force: true }); writeFileSync(lockPath, "999999\n"); } return next.source; } };
    await expect(store.writeBatch([item])).rejects.toThrow(/lock lost/);
    expect(replaced).toBe(true);
    expect(await readFile(lockPath, "utf8")).toBe("999999\n");
    expect((await store.read(key))?.revision).toBe(first.revision);
  });
  it("leaves the projection stamp untouched when interrupted-generation recovery owns nothing to project", async () => {
    const { store, root } = await fixture();
    const key: ArtifactKey = { projectId: "p", subjectId: "s", kind: "plan", logicalName: "plan.md", branchId: "branch-a" };
    await store.writeBatch([revision(key, new TextEncoder().encode("committed"), null)]);
    // The editable path belongs to another key, so recovery re-projects nothing and has no change to persist.
    const stamp = '{"owners":{"plan.md":"another-key"}}\n';
    await writeFile(join(root, "state", "projections.json"), stamp);
    await writeFile(join(root, "state", "manifest.next"), "{\"generation\":99,\"current\":{}}\n");
    await new FileStorageStore({ root: join(root, "state"), editableRoot: join(root, "context") }).read(key);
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
      await escaped.writeBatch([revision({ ...base, logicalName: "escape.md" }, new TextEncoder().encode("contained"), null)]);
      expect(new TextDecoder().decode((await escaped.read({ ...base, logicalName: "escape.md" }))!.bytes)).toBe("contained");
      await expect(stat(join(configHome, "escape"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = previous;
    }
  });

});
