import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { RepoFilesStorageStore } from "../storage/file-store.js";
import { artifactToken, executeWorkflowState, parseArtifactToken, resolveTrustedContext, type TrustedWorkflowContext } from "./workflow-state.js";

const roots: string[] = [];
const previousConfig = process.env.BUCK_WORKFLOW_CONFIG;
afterEach(() => {
  if (previousConfig === undefined) delete process.env.BUCK_WORKFLOW_CONFIG;
  else process.env.BUCK_WORKFLOW_CONFIG = previousConfig;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  return root;
}
function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}
function repo(): string {
  const cwd = temp("wf-repo-");
  git(cwd, ["init", "-b", "topic"]);
  git(cwd, ["config", "user.email", "wf@example.test"]);
  git(cwd, ["config", "user.name", "wf"]);
  writeFileSync(join(cwd, "README.md"), "topic\n");
  git(cwd, ["add", "README.md"]);
  git(cwd, ["commit", "-m", "init"]);
  git(cwd, ["remote", "add", "origin", "git@github.com:example/work.git"]);
  return cwd;
}
function context(over: Partial<TrustedWorkflowContext> = {}): TrustedWorkflowContext {
  return { projectId: "project-1", branchId: "branch-1", publishedRevisionIds: [], ...over };
}
function storeFor(cwd: string): RepoFilesStorageStore {
  const manifest = join(cwd, ".context", "workflow", "storage");
  return new RepoFilesStorageStore({ contextRoot: join(cwd, ".context"), manifestRoot: manifest });
}
function breakProjectionProof(cwd: string, ref: { subjectId: string; logicalName: string }, fault: string): void {
  const root = join(cwd, ".context", "workflow", "storage");
  const path = join(root, "projections.json");
  if (fault === "missing stamp") return rmSync(path);
  const stamp = JSON.parse(readFileSync(path, "utf8"));
  const relative = `${ref.subjectId}/${ref.logicalName}`;
  const owner = stamp.owners[relative];
  const marked = stamp.projected[owner];
  if (fault === "corrupt blob") return writeFileSync(join(root, "revisions", `${marked.sha256}.bin`), "different immutable bytes");
  if (fault === "wrong hash") marked.sha256 = "0".repeat(64);
  if (fault === "wrong revision") marked.revision = "not-current";
  writeFileSync(path, JSON.stringify(stamp));
}
function config(dir: string, yaml: string): void {
  const path = join(dir, "config.yaml");
  writeFileSync(path, yaml);
  process.env.BUCK_WORKFLOW_CONFIG = path;
}
const RUN = { worktreeId: "worktree-11111111-1111-4111-8111-111111111111", runId: "run-11111111-1111-4111-8111-111111111111" };

describe("workflow artifact tokens", () => {
  it("round-trips a logical reference and rejects caller scope inside the token", () => {
    const token = artifactToken({ subjectId: "2026-10-12.demo", kind: "plan", logicalName: "plan-demo.md", revision: "rev-1" });
    expect(parseArtifactToken(token)).toEqual({ subjectId: "2026-10-12.demo", kind: "plan", logicalName: "plan-demo.md", revision: "rev-1" });
    const scoped = `workflow-artifact:${Buffer.from(JSON.stringify({ subjectId: "s", kind: "plan", logicalName: "a.md", projectId: "other" })).toString("base64url")}`;
    expect(() => parseArtifactToken(scoped)).toThrow(/cannot supply projectId/);
  });
});

describe("workflow_state trusted operations", () => {
  it("imports multiple projections and retains direct edits across repeated searches", async () => {
    const cwd = temp("wf-projection-batch-");
    for (const subject of ["one", "two"]) {
      mkdirSync(join(cwd, ".context", subject), { recursive: true });
      writeFileSync(join(cwd, ".context", subject, `plan-${subject}.md`), `needle ${subject}\n`);
    }
    const store = storeFor(cwd);
    const bound = { cwd, store, context: context(), role: "read" as const };
    const search = () => executeWorkflowState({ ...bound, request: { operation: "search", text: "needle" } }) as Promise<Array<{ subjectId: string; text: string; revision: string }>>;
    const initial = await search();
    expect(initial.map(item => item.subjectId).sort()).toEqual(["one", "two"]);
    writeFileSync(join(cwd, ".context", "one", "plan-one.md"), "needle changed\n");
    const changed = await search();
    expect(changed.find(item => item.subjectId === "one")).toMatchObject({ text: "needle changed\n" });
    expect(changed.find(item => item.subjectId === "one")?.revision).not.toBe(initial.find(item => item.subjectId === "one")?.revision);
    expect(changed.find(item => item.subjectId === "two")?.revision).toBe(initial.find(item => item.subjectId === "two")?.revision);
    store.close();
  });

  it("does not overwrite a projection when importing from another branch", async () => {
    const cwd = temp("wf-projection-branch-");
    const folder = join(cwd, ".context", "one");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "plan-one.md"), "original\n");
    const store = storeFor(cwd);
    const list = (branchId: string) => executeWorkflowState({ cwd, store, context: context({ branchId }), role: "read", request: { operation: "list" } });
    await list("branch-1");
    await list("branch-2");
    writeFileSync(join(folder, "plan-one.md"), "branch two edit\n");
    await list("branch-1");
    expect(readFileSync(join(folder, "plan-one.md"), "utf8")).toBe("branch two edit\n");
    store.close();
  });

  it("writes and reads by token without a physical path and refuses caller scope", async () => {
    const cwd = temp("wf-exec-");
    const store = storeFor(cwd);
    const written = await executeWorkflowState({
      cwd, store, context: context(), role: "write",
      request: { operation: "write", ref: { subjectId: "2026-10-12.demo", kind: "research", logicalName: "research-demo.md" }, body: "visible fact\n" },
    }) as { token: string; revision: string };
    expect(written.token.startsWith("workflow-artifact:")).toBe(true);
    expect(written).not.toHaveProperty("path");
    const read = await executeWorkflowState({ cwd, store, context: context(), role: "read", request: { operation: "read", token: written.token } }) as { text: string; revision: string };
    expect(read).toMatchObject({ text: "visible fact\n", revision: written.revision });
    await expect(executeWorkflowState({
      cwd, store, context: context(), role: "admin",
      request: { operation: "list", projectId: "other-project" } as never,
    })).rejects.toThrow(/cannot supply projectId/);
  });

  it("denies writes to read roles, corrections to write roles, and cross-branch inspect to children", async () => {
    const cwd = temp("wf-role-");
    const bound = { cwd, store: storeFor(cwd), context: context() };
    await expect(executeWorkflowState({ ...bound, role: "read", request: { operation: "write", ref: { subjectId: "s", kind: "plan", logicalName: "plan.md" }, body: "no" } })).rejects.toThrow(/read role/);
    await expect(executeWorkflowState({ ...bound, role: "write", request: { operation: "correct", ref: { subjectId: "s", kind: "plan", logicalName: "plan.md" }, predecessorRevision: "r", body: null, idempotencyKey: "k" } })).rejects.toThrow(/write role/);
    await expect(executeWorkflowState({ ...bound, role: "write", request: { operation: "inspect", branchRef: "refs/heads/other" } })).rejects.toThrow(/write role/);
  });

  it("completes a save receipt only after readback matches the trusted scope", async () => {
    const cwd = temp("wf-receipt-");
    const bound = { cwd, store: storeFor(cwd), context: context(RUN), role: "save" as const };
    const written = await executeWorkflowState({
      ...bound,
      request: { operation: "write", ref: { subjectId: "2026-10-12.demo", kind: "memory", logicalName: "fact.md" }, body: "fact\n" },
    }) as { revision: string };
    const attempt = { operation: "write-receipt" as const, attemptId: "attempt-1", status: "attempted" as const, artifactRevisions: [written.revision], metadataDuties: ["readback"], kind: "rows" as const };
    await executeWorkflowState({ ...bound, request: attempt });
    const complete = await executeWorkflowState({
      ...bound,
      request: { ...attempt, status: "complete" },
    }) as { status: string; attemptId: string; branchId: string };
    expect(complete).toMatchObject({ status: "complete", attemptId: "attempt-1", branchId: "branch-1" });
    await expect(executeWorkflowState({
      ...bound,
      context: context({ ...RUN, branchId: "branch-other" }),
      request: { ...attempt, status: "complete" },
    })).rejects.toThrow(/receipt/);
    await expect(executeWorkflowState({
      ...bound,
      context: context({ ...RUN, branchId: "branch-other" }),
      request: { operation: "read-receipt" },
    })).rejects.toThrow(/bound context/);
  });

  it("searches only the bound branch and returns rank metadata", async () => {
    const cwd = temp("wf-search-");
    const store = storeFor(cwd);
    await executeWorkflowState({ cwd, store, context: context(), role: "write", request: { operation: "write", ref: { subjectId: "2026-10-12.demo", kind: "memory", logicalName: "a.md" }, body: "---\nvalue_score: 4\n---\nneedle alpha\n" } });
    await executeWorkflowState({ cwd, store, context: context({ branchId: "branch-other" }), role: "write", request: { operation: "write", ref: { subjectId: "2026-10-12.demo", kind: "memory", logicalName: "b.md" }, body: "needle private\n" } });
    const found = await executeWorkflowState({ cwd, store, context: context(), role: "read", request: { operation: "search", text: "needle" } }) as Array<{ logicalName: string; rank: number; valueScore?: number }>;
    expect(found.map((item) => item.logicalName)).toEqual(["a.md"]);
    expect(found[0]).toMatchObject({ rank: 1, valueScore: 4 });
  });

  it("keeps unadopted backlog projections, then registers by CAS without dropping rows or duplicating a retry", async () => {
    const cwd = temp("wf-backlog-projection-");
    const folder = join(cwd, ".context", "backlog");
    mkdirSync(join(folder, "items"), { recursive: true });
    const queue = { subjectId: "backlog", kind: "backlog" as const, logicalName: "todo.md" };
    const item = { ...queue, logicalName: "items/existing.md" };
    const existing = "# Existing\n";
    const initial = "# Queue\n- [ ] [Existing](items/existing.md)\n";
    writeFileSync(join(folder, "todo.md"), initial);
    writeFileSync(join(folder, item.logicalName), existing);
    const bound = { cwd, store: storeFor(cwd), context: context(), role: "save" as const };
    const call = (request: Parameters<typeof executeWorkflowState>[0]["request"]) => executeWorkflowState({ ...bound, request });
    const write = (ref: typeof queue, body: string, expectedRevision: string | null) =>
      call({ operation: "write", ref, body, expectedRevision }) as Promise<{ revision: string; token: string }>;
    await expect(write(queue, "# Empty replacement\n", null)).rejects.toThrow(/editable projection differs/);
    await expect(write(item, "# Unrelated same-name item\n", null)).rejects.toThrow(/editable projection differs/);
    expect(readFileSync(join(folder, "todo.md"), "utf8")).toBe(initial);
    expect(readFileSync(join(folder, item.logicalName), "utf8")).toBe(existing);
    const retainedItem = await write(item, existing, null);
    const retainedQueue = await write(queue, initial, null);
    await expect(write(item, existing, null)).rejects.toThrow(/stale revision/);
    expect(await call({ operation: "read", ref: item })).toMatchObject({ revision: retainedItem.revision, text: existing });

    const concurrent = `${initial}- [ ] [Other](items/other.md)\n`;
    const newerQueue = await write(queue, concurrent, retainedQueue.revision);
    const appended = "- [ ] [New](items/new.md)\n";
    const update = { operation: "correct" as const, ref: queue, body: `${concurrent}${appended}`,
      predecessorRevision: newerQueue.revision, idempotencyKey: `register-backlog:new:${newerQueue.revision}` };
    await expect(call({ ...update, predecessorRevision: retainedQueue.revision })).rejects.toThrow(/stale correction/);
    expect(await call(update)).toMatchObject({ text: `${concurrent}${appended}` });
    const result = await call(update);
    expect(await call({ operation: "read", ref: queue })).toEqual(result);
    expect(readFileSync(join(folder, "todo.md"), "utf8")).toBe(`${concurrent}${appended}`);
  });

  it("refuses to shadow the flat legacy queue and creates a fresh queue with zero config", async () => {
    const cwd = temp("wf-backlog-legacy-");
    const ref = { subjectId: "backlog", kind: "backlog" as const, logicalName: "todo.md" };
    const contextDirectory = join(cwd, ".context");
    mkdirSync(contextDirectory);
    writeFileSync(join(contextDirectory, "backlog.md"), "# Legacy tasks\n");
    const env = { ...process.env, BUCK_WORKFLOW_CONFIG: undefined, XDG_CONFIG_HOME: temp("wf-noconfig-") };
    const script = resolve("skills/_shared/scripts/workflow-state-cli.ts");
    const write = (root: string) => execFileSync("bun", [script, "write", "--subject", "backlog",
      JSON.stringify({ ...ref, body: "# New queue\n", expectedRevision: null })],
      { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    expect(() => write(cwd)).toThrow(/legacy .context\/backlog.md exists/);
    expect(readFileSync(join(contextDirectory, "backlog.md"), "utf8")).toBe("# Legacy tasks\n");
    expect(existsSync(join(contextDirectory, "backlog", "todo.md"))).toBe(false);
    const fresh = temp("wf-backlog-fresh-");
    expect(JSON.parse(write(fresh))).toMatchObject({ text: "# New queue\n" });
    expect(readFileSync(join(fresh, ".context", "backlog", "todo.md"), "utf8")).toBe("# New queue\n");
  });
});

describe("visible reference resolution", () => {
  it("reads published tokens, prefers current overlays, and denies unlisted private tokens", async () => {
    const cwd = temp("wf-published-");
    const store = storeFor(cwd);
    const ref = { subjectId: "s", kind: "memory" as const, logicalName: "fact.md" };
    const write = (branchId: string, body: string) => executeWorkflowState({ cwd, store, context: context({ branchId }), role: "write", request: { operation: "write", ref, body } }) as Promise<{ revision: string; token: string }>;
    const published = await write("branch-published", "published fact");
    const privateRow = await write("branch-private", "PRIVATE BODY");
    const bound = { cwd, store, role: "read" as const, context: context({ publishedRevisionIds: [published.revision] }) };
    const listed = await executeWorkflowState({ ...bound, request: { operation: "list" } }) as Array<{ token: string }>;
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", token: listed[0]!.token } })).toMatchObject({ text: "published fact" });
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", token: privateRow.token } })).toBeNull();
    await write("branch-1", "overlay fact");
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", ref } })).toMatchObject({ text: "overlay fact" });
  });

  it("corrects an inherited plan at the same logical ref without overwriting publication or concurrent edits", async () => {
    const cwd = temp("wf-plan-correction-");
    const store = storeFor(cwd);
    const ref = { subjectId: "demo", kind: "plan" as const, logicalName: "plan-demo.md" };
    const link = { subjectId: "demo", kind: "research" as const, logicalName: "research-demo.md" };
    const newer = (branchId: string) => ({ cwd, store, role: "save" as const, context: context({ branchId }) });
    const baseline = await executeWorkflowState({ ...newer("published"), request: {
      operation: "write", ref, links: [link], expectedRevision: null, body: "# Published plan\n",
    } }) as { revision: string; token: string };
    const bound = { cwd, store, role: "save" as const, context: context({ publishedRevisionIds: [baseline.revision] }) };
    const inherited = await executeWorkflowState({ ...bound, request: { operation: "read", ref } });
    expect(inherited).toMatchObject({ revision: baseline.revision, text: "# Published plan\n" });
    const update = { operation: "correct" as const, token: baseline.token, predecessorRevision: baseline.revision,
      body: "# Revised locally\n", idempotencyKey: `revise-plan:${baseline.revision}:fixture-update` };
    const corrected = await executeWorkflowState({ ...bound, request: update }) as { revision: string; token: string };
    expect(corrected).toMatchObject({ ...ref, text: "# Revised locally\n" });
    expect(await executeWorkflowState({ ...bound, request: update })).toEqual(corrected);
    const branchKey = { ...ref, projectId: bound.context.projectId, branchId: bound.context.branchId };
    expect((await store.read(branchKey))?.links).toMatchObject([link]);
    await expect(executeWorkflowState({ ...bound, request: {
      ...update, body: "# Another incompatible revision\n", idempotencyKey: "different-request",
    } })).rejects.toThrow(/stale correction/);
    writeFileSync(join(cwd, ".context", ref.subjectId, ref.logicalName), "# Concurrent file edit\n");
    await expect(executeWorkflowState({ ...bound, request: {
      ...update, token: corrected.token, predecessorRevision: corrected.revision, idempotencyKey: "file-race",
    } })).rejects.toThrow(/stale correction|editable projection differs/);
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", ref } })).toMatchObject({ text: "# Concurrent file edit\n" });
    const reader = { ...bound, context: context({ branchId: "another-reader", publishedRevisionIds: [baseline.revision] }) };
    expect(await executeWorkflowState({ ...reader, request: { operation: "read", ref } }))
      .toMatchObject({ revision: baseline.revision, text: "# Published plan\n" });
  });

  it("refuses a first inherited plan correction over a projection edited after read", async () => {
    const cwd = temp("wf-plan-first-correction-");
    const store = storeFor(cwd);
    const ref = { subjectId: "demo", kind: "plan" as const, logicalName: "plan-demo.md" };
    const file = join(cwd, ".context", ref.subjectId, ref.logicalName);
    const baseline = await executeWorkflowState({ cwd, store, role: "write", context: context({ branchId: "published" }),
      request: { operation: "write", ref, body: "# Published plan\n" } }) as { revision: string; token: string };
    const bound = { cwd, store, role: "save" as const, context: context({ publishedRevisionIds: [baseline.revision] }) };
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", ref } })).toMatchObject(baseline);

    const changed = "# Unretained local edit\n";
    writeFileSync(file, changed);
    const correction = { operation: "correct" as const, token: baseline.token, predecessorRevision: baseline.revision,
      body: "# Revised plan\n", idempotencyKey: "first-correction" };
    await expect(executeWorkflowState({ ...bound, request: correction })).rejects.toThrow(/editable projection differs/);
    await expect(executeWorkflowState({ ...bound, request: {
      ...correction, body: changed, idempotencyKey: "same-as-unretained-edit",
    } })).rejects.toThrow(/editable projection differs/);
    expect(readFileSync(file, "utf8")).toBe(changed);
    expect(await executeWorkflowState({ ...bound, request: { operation: "read", ref } })).toMatchObject(baseline);

    rmSync(file);
    expect(await executeWorkflowState({ ...bound, request: correction })).toMatchObject({ text: correction.body });
    expect(readFileSync(file, "utf8")).toBe(correction.body);
  });

  it.each(["missing stamp", "wrong owner", "wrong hash", "wrong revision", "corrupt blob"])(
    "refuses a first inherited correction when unchanged-looking bytes lack valid projection proof: %s", async fault => {
      const cwd = temp("wf-plan-projection-proof-");
      const store = storeFor(cwd);
      const ref = { subjectId: "demo", kind: "plan" as const, logicalName: "plan-demo.md" };
      const baseline = await executeWorkflowState({
        cwd, store, role: "write", context: context({ branchId: "published" }),
        request: { operation: "write", ref, body: "# Published\n" },
      }) as { revision: string };
      if (fault === "wrong owner") {
        await executeWorkflowState({ cwd, store, role: "write", context: context({ projectId: "another-project" }),
          request: { operation: "write", ref, body: "# Published\n" } });
      } else {
        breakProjectionProof(cwd, ref, fault);
      }
      const bound = { cwd, store, role: "save" as const, context: context({ publishedRevisionIds: [baseline.revision] }) };
      await expect(executeWorkflowState({ ...bound, request: {
        operation: "correct", ref, predecessorRevision: baseline.revision, body: "# Replacement\n", idempotencyKey: fault,
      } })).rejects.toThrow(/editable projection differs/);
      expect(readFileSync(join(cwd, ".context", ref.subjectId, ref.logicalName), "utf8")).toBe("# Published\n");
    },
  );
});

describe("portable executable access", () => {
  it("honors a project override and round-trips lifecycle, correction, tokens and receipts on a named branch", async () => {
    const cwd = repo();
    const home = temp("wf-cli-home-");
    const configPath = join(home, "config.yaml");
    writeFileSync(configPath, `version: 1\nstorage:\n  adapter: repo-files\nprojects:\n  review-project:\n    origins: [git@github.com:example/work.git]\n    storage:\n      adapter: external-files\n      root: ${join(home, "external")}\n`);
    const env = { ...process.env, XDG_CONFIG_HOME: home, BUCK_WORKFLOW_CONFIG: configPath };
    const cli = resolve("skills/_shared/scripts/workflow-state-cli.ts");
    const call = (op: string, input: unknown, subject = "2026-10-12.cli") => JSON.parse(execFileSync("bun", [cli, op, ...(subject ? ["--subject", subject] : []), JSON.stringify(input)], { cwd, env, encoding: "utf8" }));
    const draft = call("transition", { fromRevision: null, expectedState: "missing", intent: { kind: "initialize" }, evidence: [] });
    call("transition", { fromRevision: draft, expectedState: "draft", intent: { kind: "activate" }, evidence: [] });
    expect(call("inspect-lifecycle", {})).toMatchObject({ state: "active" });
    const written = call("write", { kind: "memory", logicalName: "fact.md", body: "first fact" });
    expect(call("read", { token: written.token }, "")).toMatchObject({ text: "first fact" });
    const corrected = call("correct", { token: written.token, predecessorRevision: written.revision, body: "corrected fact", idempotencyKey: "correction-1" });
    expect(call("read", { token: corrected.token }, "")).toMatchObject({ text: "corrected fact" });
    const receipt = { attemptId: "attempt-cli", artifactRevisions: [corrected.revision], kind: "rows", metadataDuties: ["readback"] };
    call("write-receipt", { ...receipt, status: "attempted" }, "");
    call("write-receipt", { ...receipt, status: "complete" }, "");
    expect(call("read-receipt", {}, "")).toMatchObject({ attemptId: "attempt-cli", status: "complete", artifactRevisions: [corrected.revision] });
    expect(existsSync(join(cwd, ".context"))).toBe(false);
  });

  it("keeps one branch and all workspace registrations under concurrent processes", async () => {
    const cwd = repo();
    const home = temp("wf-concurrent-");
    const path = join(home, "identities.json");
    const configPath = join(home, "config.yaml");
    writeFileSync(configPath, "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    const module = resolve("skills/_shared/scripts/workflow-state.ts");
    const code = `import { resolveTrustedContext } from ${JSON.stringify(module)}; console.log(JSON.stringify(await resolveTrustedContext(process.cwd(), ${JSON.stringify({ identityPath: path, configPath })})));`;
    const execute = promisify(execFile);
    const results = await Promise.all(Array.from({ length: 8 }, () => execute("bun", ["-e", code], { cwd })));
    const contexts = results.map(item => JSON.parse(item.stdout));
    expect(new Set(contexts.map(item => item.branchId)).size).toBe(1);
    expect(new Set(contexts.map(item => item.worktreeId)).size).toBe(1);
    expect((await resolveTrustedContext(cwd, { identityPath: path, configPath })).branchId).toBe(contexts[0].branchId);
    // Rendezvous all Git observers before the identity transaction:
    // competing workspace registrations must not overwrite one another.
    const workspaces = Array.from({ length: 8 }, () => temp("wf-workspace-"));
    const barrier = join(home, "barrier");
    mkdirSync(barrier);
    const racingCode = `import { execFileSync } from "node:child_process"; import { writeFileSync, readdirSync } from "node:fs"; import { resolveTrustedContext } from ${JSON.stringify(module)}; const git = (_cwd, args) => { if (args.includes("--git-common-dir")) { writeFileSync(${JSON.stringify(barrier)} + "/" + process.pid, "ready"); const deadline = Date.now() + 10000; while (readdirSync(${JSON.stringify(barrier)}).length < 8) { if (Date.now() > deadline) throw new Error("rendezvous timeout"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1); } } return { status: 0, stdout: execFileSync("git", args, {cwd: ${JSON.stringify(cwd)}, encoding: "utf8"}).trim() }; }; console.log(JSON.stringify(await resolveTrustedContext(process.cwd(), { ...${JSON.stringify({ identityPath: path, configPath })}, git })));`;
    await Promise.all(workspaces.map(workspace => execute("bun", ["-e", racingCode], { cwd: workspace })));
    const registry = JSON.parse(readFileSync(path, "utf8"));
    expect(Object.keys(registry.projects[contexts[0].projectId].workspaces).sort()).toEqual([cwd, ...workspaces].sort());
  });
});

describe("receipt run binding at the CLI boundary", () => {
  it("completes independent saves and does not resume another branch", () => {
    const cwd = repo();
    const home = temp("wf-runs-");
    const configPath = join(home, "config.yaml");
    writeFileSync(configPath, "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    const env = { ...process.env, XDG_CONFIG_HOME: home, BUCK_WORKFLOW_CONFIG: configPath };
    const cli = resolve("skills/_shared/scripts/workflow-state-cli.ts");
    const call = (input: Record<string, unknown>) => {
      try {
        return { status: 0, stdout: execFileSync("bun", [cli, "write-receipt", JSON.stringify(input)], { cwd, env, encoding: "utf8" }), stderr: "" };
      } catch (error) {
        const failed = error as { status?: number; stdout?: string; stderr?: string };
        return { status: failed.status ?? 1, stdout: failed.stdout ?? "", stderr: failed.stderr ?? "" };
      }
    };
    const read = () => {
      try {
        return { status: 0, stdout: execFileSync("bun", [cli, "read-receipt", "{}"], { cwd, env, encoding: "utf8" }), stderr: "" };
      } catch (error) {
        const failed = error as { status?: number; stdout?: string; stderr?: string };
        return { status: failed.status ?? 1, stdout: failed.stdout ?? "", stderr: failed.stderr ?? "" };
      }
    };
    const receipt = { artifactRevisions: [], kind: "no-fact", metadataDuties: ["probe"] };
    const first = JSON.parse(call({ ...receipt, attemptId: "attempt-1", status: "attempted" }).stdout) as { runId: string; branchId: string };
    const firstComplete = JSON.parse(call({ ...receipt, attemptId: "attempt-1", status: "complete" }).stdout) as { runId: string };
    expect(firstComplete.runId).toBe(first.runId);
    const second = JSON.parse(call({ ...receipt, attemptId: "attempt-2", status: "attempted" }).stdout) as { runId: string };
    const secondComplete = JSON.parse(call({ ...receipt, attemptId: "attempt-2", status: "complete" }).stdout) as { runId: string };
    expect(second.runId).not.toBe(first.runId);
    expect(secondComplete.runId).toBe(second.runId);
    expect(JSON.parse(read().stdout)).toMatchObject({ attemptId: "attempt-2", status: "complete", runId: second.runId, branchId: first.branchId });
    const repeated = call({ ...receipt, attemptId: "attempt-1", status: "attempted" });
    expect(repeated.status).not.toBe(0);
    expect(repeated.stderr).toMatch(/already complete/);
    git(cwd, ["checkout", "-b", "other"]);
    const foreign = read();
    expect(foreign.status).not.toBe(0);
    expect(foreign.stdout).not.toContain(first.runId);
    expect(foreign.stdout).not.toContain(first.branchId);
    const otherAttempt = JSON.parse(call({ ...receipt, attemptId: "attempt-1", status: "attempted" }).stdout) as { runId: string; branchId: string };
    expect(otherAttempt.runId).not.toBe(first.runId);
    expect(otherAttempt.branchId).not.toBe(first.branchId);
    git(cwd, ["checkout", "topic"]);
    expect(JSON.parse(read().stdout)).toMatchObject({ attemptId: "attempt-2", runId: second.runId, branchId: first.branchId });
    const open = JSON.parse(call({ ...receipt, attemptId: "attempt-3", status: "attempted" }).stdout) as { runId: string };
    git(cwd, ["checkout", "other"]);
    git(cwd, ["checkout", "topic"]);
    const resumed = JSON.parse(call({ ...receipt, attemptId: "attempt-3", status: "complete" }).stdout) as { runId: string; status: string };
    expect(resumed).toMatchObject({ runId: open.runId, status: "complete" });
  });
});

describe("repo-files machine authority", () => {
  it("projects editable bodies without putting the immutable store inside Git", async () => {
    const cwd = repo();
    const home = temp("wf-manifest-");
    const configPath = join(home, "config.yaml");
    writeFileSync(configPath, "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    const context = await resolveTrustedContext(cwd, { configPath, identityPath: join(home, "identity.json") });
    const written = await executeWorkflowState({ cwd, context, role: "write", request: { operation: "write", ref: { subjectId: "subject", kind: "plan", logicalName: "plan.md" }, body: "editable plan" } }) as { token: string };
    expect(readFileSync(join(cwd, ".context", "subject", "plan.md"), "utf8")).toBe("editable plan");
    expect(existsSync(join(cwd, ".context", "workflow", "storage"))).toBe(false);
    expect(existsSync(join(context.manifestRoot!, "manifest.json"))).toBe(true);
    expect(await executeWorkflowState({ cwd, context, role: "read", request: { operation: "read", token: written.token } })).toMatchObject({ text: "editable plan" });
  });
});

describe("trusted context binding", () => {
  it("reuses a branch incarnation while HEAD descends from the initial tip and mints a new one after rewrite", async () => {
    const cwd = repo();
    config(temp("wf-cfg-"), "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    const identityPath = join(temp("wf-id-"), "branch-identity.json");
    const options = { identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG };
    const first = await resolveTrustedContext(cwd, options);
    expect((await resolveTrustedContext(cwd, options)).branchId).toBe(first.branchId);
    expect(first.projectId).toMatch(/^origin-/);
    writeFileSync(join(cwd, "next.md"), "next\n");
    git(cwd, ["add", "next.md"]);
    git(cwd, ["commit", "-m", "next"]);
    expect((await resolveTrustedContext(cwd, options)).branchId).toBe(first.branchId);
    git(cwd, ["checkout", "--orphan", "unrelated"]);
    git(cwd, ["commit", "-m", "unrelated"]);
    const unrelated = git(cwd, ["rev-parse", "HEAD"]);
    git(cwd, ["checkout", "topic"]);
    git(cwd, ["reset", "--hard", unrelated]);
    expect((await resolveTrustedContext(cwd, options)).branchId).not.toBe(first.branchId);
  });

  it("keeps unborn knowledge through the first commit but hides it from other refs and rewritten lineage", async () => {
    const cwd = temp("wf-unborn-");
    git(cwd, ["init", "-b", "topic"]);
    git(cwd, ["config", "user.email", "wf@example.test"]);
    git(cwd, ["config", "user.name", "wf"]);
    config(temp("wf-unborn-config-"), "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    const options = { identityPath: join(temp("wf-unborn-identity-"), "branch-identity.json") };
    const first = await resolveTrustedContext(cwd, options);
    const ref = { subjectId: "unborn-proof", kind: "plan" as const, logicalName: "plan-proof.md" };
    await executeWorkflowState({ cwd, context: first, role: "write", request: { operation: "write", ref, body: "retained before the first commit", expectedRevision: null } });
    const read = async () => executeWorkflowState({ cwd, context: await resolveTrustedContext(cwd, options), role: "read", request: { operation: "read", ref } });
    writeFileSync(join(cwd, "seed"), "first\n");
    git(cwd, ["add", "seed"]);
    git(cwd, ["commit", "-m", "first"]);
    expect(await read()).toMatchObject({ text: "retained before the first commit" });
    git(cwd, ["checkout", "-b", "other"]);
    expect(await read()).toBeNull();
    git(cwd, ["checkout", "topic"]);
    expect(await read()).toMatchObject({ text: "retained before the first commit" });
    git(cwd, ["checkout", "--orphan", "replacement"]);
    git(cwd, ["commit", "-m", "replacement"]);
    const replacement = git(cwd, ["rev-parse", "HEAD"]);
    git(cwd, ["checkout", "topic"]);
    git(cwd, ["reset", "--hard", replacement]);
    expect(await read()).toBeNull();
  });

  it("does not materialize canonical .context bodies for sqlite or external-files writes", async () => {
    const cwd = repo();
    const home = temp("wf-home-");
    const identityPath = join(home, "branch-identity.json");
    config(home, "version: 1\nstorage:\n  adapter: repo-files\nprojects: {}\n");
    config(home, `version: 1\nstorage:\n  adapter: sqlite\n  database: ${join(home, "state.sqlite")}\n`);
    const sqliteContext = await resolveTrustedContext(cwd, { identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG });
    const ref = { subjectId: "2026-10-12.demo", kind: "plan" as const, logicalName: "plan-demo.md" };
    await executeWorkflowState({
      cwd, identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG, context: sqliteContext, role: "write",
      request: { operation: "write", ref, body: "sqlite body\n" },
    });
    expect(existsSync(join(cwd, ".context", "2026-10-12.demo", "plan-demo.md"))).toBe(false);
    config(home, `version: 1\nstorage:\n  adapter: external-files\n  root: ${join(home, "external")}\n`);
    const externalContext = await resolveTrustedContext(cwd, { identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG });
    await executeWorkflowState({
      cwd, identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG, context: externalContext, role: "write",
      request: { operation: "write", ref, body: "external body\n" },
    });
    expect(existsSync(join(cwd, ".context", "2026-10-12.demo", "plan-demo.md"))).toBe(false);
    const read = await executeWorkflowState({
      cwd, identityPath, configPath: process.env.BUCK_WORKFLOW_CONFIG, context: externalContext, role: "read",
      request: { operation: "read", ref },
    }) as { text: string };
    expect(read.text).toBe("external body\n");
  });
});

describe("postgres opener", () => {
  it("requires the configured connection env and does not read SQL_MEMORY_URL", async () => {
    const home = temp("wf-pg-");
    config(home, "version: 1\nstorage:\n  adapter: postgres\n  connection_env: BUCK_WORKFLOW_DATABASE_URL\n");
    const previous = process.env.SQL_MEMORY_URL;
    const previousDb = process.env.BUCK_WORKFLOW_DATABASE_URL;
    process.env.SQL_MEMORY_URL = "postgres://should-not-be-used";
    delete process.env.BUCK_WORKFLOW_DATABASE_URL;
    try {
      await expect(executeWorkflowState({
        cwd: temp("wf-pg-cwd-"), identityPath: join(home, "identity.json"),
        configPath: process.env.BUCK_WORKFLOW_CONFIG, context: context(), role: "read", request: { operation: "list" },
      })).rejects.toThrow(/BUCK_WORKFLOW_DATABASE_URL/);
    } finally {
      if (previous === undefined) delete process.env.SQL_MEMORY_URL;
      else process.env.SQL_MEMORY_URL = previous;
      if (previousDb === undefined) delete process.env.BUCK_WORKFLOW_DATABASE_URL;
      else process.env.BUCK_WORKFLOW_DATABASE_URL = previousDb;
    }
  });
});
